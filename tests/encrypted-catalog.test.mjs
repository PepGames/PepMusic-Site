import { prepareRelease } from "../scripts/check-delivery.mjs";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parsePaused, writeEncryptedCatalog } from "../scripts/encrypted-catalog.mjs";
import { packCatalog } from "../scripts/pack-growth.mjs";

const one = {
  slug: "growth/light", seconds: 9, bits: 24, rate: 48000, starts: [0, 6],
  init: Buffer.from("init"), chunks: [Buffer.from("a"), Buffer.from("bb")], path: "private",
};
const two = {
  ...one, slug: "lift-off/may", seconds: 4, starts: [0], chunks: [Buffer.from("ccc")],
};

async function pack(tracks, paused) {
  const objects = new Map();
  const stats = await writeEncryptedCatalog(tracks, {
    revision: "test-1", paused,
    async put(name, bytes) {
      await Promise.resolve();
      objects.set(name, bytes);
    },
  });
  return { objects, stats };
}

test("each revision writes independent encrypted tracks followed by public metadata", async () => {
  const { objects, stats } = await pack([one, two]);
  assert.deepEqual([...objects.keys()], [
    "test-1/growth/light/key", "test-1/growth/light/init", "test-1/growth/light/0", "test-1/growth/light/1",
    "test-1/lift-off/may/key", "test-1/lift-off/may/init", "test-1/lift-off/may/0", "test-1/catalog.json",
  ]);
  const manifest = JSON.parse(objects.get("test-1/catalog.json"));
  assert.deepEqual(manifest.tracks, [one, two].map(({ slug, seconds, rate, bits, starts }) =>
    ({ slug, seconds, rate, bits, starts })));
  assert.notDeepEqual(objects.get("test-1/growth/light/key"), objects.get("test-1/lift-off/may/key"));
  for (const track of [one, two]) {
    const get = name => objects.get("test-1/" + track.slug + "/" + name);
    const key = await webcrypto.subtle.importKey("raw", get("key"), "AES-GCM", false, ["decrypt"]);
    for (const [name, expected] of [["init", track.init], ...track.chunks.entries()]) {
      const bytes = get(name);
      const decrypted = await webcrypto.subtle.decrypt(
        { name: "AES-GCM", iv: bytes.subarray(0, 12) }, key, bytes.subarray(12),
      );
      assert.deepEqual(Buffer.from(decrypted), expected);
    }
  }
  assert.equal(stats.totalBytes, [...objects.values()].reduce((sum, bytes) => sum + bytes.length, 0));
  assert.equal(stats.objects, objects.size);
  assert.deepEqual(stats.growth, {
    tracks: 1, seconds: 9, fragments: 2, encryptedBytes: 91, playBytes: 123, requests: 5,
    averageMB: 123 / 1e6, averageRequests: 5,
  });
  assert.deepEqual(stats.catalog, {
    tracks: 2, seconds: 13, fragments: 3, encryptedBytes: 154, playBytes: 218, requests: 9,
    averageMB: 109 / 1e6, averageRequests: 4.5,
  });
});

test("a paused track produces no keys, fragments, counts or metadata, even if its master is absent", async t => {
  const paused = parsePaused("growth/light, lift-off/may");
  const { objects, stats } = await pack([one, two], paused);
  assert.deepEqual([...objects.keys()], ["test-1/catalog.json"]);
  assert.deepEqual(JSON.parse(objects.get("test-1/catalog.json")), { tracks: [] });
  assert.equal(stats.catalog.averageRequests, 0);
  assert.equal(stats.growth.averageMB, 0);
  const partial = await pack([one, two], parsePaused("growth/light"));
  assert.equal(partial.stats.catalog.tracks, 1);
  assert.equal(partial.stats.growth.tracks, 0);
  assert.ok([...partial.objects.keys()].every(name => !name.includes("/growth/")));

  const dir = await mkdtemp(join(tmpdir(), "pep-paused-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const manifest = join(dir, "map.json");
  await writeFile(manifest, JSON.stringify([{ slug: one.slug, path: join(dir, "removed.wav") }]));
  assert.deepEqual(await packCatalog(manifest, paused).next(), { value: undefined, done: true });
  await assert.rejects(packCatalog(manifest, parsePaused("growth/typo")).next(), /Unknown paused/);
});

test("a candidate requires an explicit matching selection before writing an index", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pep-rehearsal-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const manifest = join(dir, "map.json");
  await writeFile(manifest, JSON.stringify([{ slug: "growth/light", path: join(dir, "withheld.wav") }]));
  const written = [];
  const build = approved => prepareRelease({ revision: "test", manifest, approved, put: name => written.push(name) });
  for (const bad of [undefined, "", "*", "growth/lgiht", "growth/light,growth/light"]) {
    await assert.rejects(build(bad), /PEPMUSIC_APPROVED/);
  }
  await assert.rejects(build("lift-off/may"), /Missing approved/);
  assert.deepEqual(written, []);
});

test("invalid names and failed writes never publish an incomplete index", async () => {
  for (const value of ["growth", "growth/*", "../light", "growth/light,"]) {
    assert.throws(() => parsePaused(value), /Expected paused/);
  }
  await assert.rejects(pack([{ ...one, slug: "../light" }]), /Invalid/);
  await assert.rejects(pack([one, one]), /duplicate/);
  await assert.rejects(writeEncryptedCatalog([one], { revision: "../v" }), /revision/);
  const sent = [];
  await assert.rejects(writeEncryptedCatalog([one], {
    revision: "version",
    async put(name) {
      if (name.endsWith("/0")) throw new Error("Write failed");
      sent.push(name);
    },
  }), /Write failed/);
  assert.deepEqual(sent, ["version/growth/light/key", "version/growth/light/init"]);
});
