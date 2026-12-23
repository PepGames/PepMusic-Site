// In-memory release rehearsal. Uses the production Worker directly with
// isolated bindings. No credentials, remote fetches, mail or database writes.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import worker from "../delivery/listen.mjs";
import { recordingIndex, selectRecordings } from "../delivery/release.mjs";
import { publicCatalog } from "../data/catalog.ts";
import { packCatalog, sourceMap } from "./pack-growth.mjs";
import { writeEncryptedCatalog } from "./encrypted-catalog.mjs";

const catalog = new Map(publicCatalog.flatMap(release =>
  (release.tracks ?? [release]).map(track => [release.slug + "/" + track.slug, track])));

// Exclude everything outside the explicit selection before opening a master.
// The sink only receives an index after each requested track has been verified.
export async function prepareRelease({ manifest, revision, approved, put }) {
  const selected = selectRecordings(catalog, approved);
  const skipped = new Set([...catalog.keys()].filter(slug => !selected.has(slug)));
  async function* recordings() {
    for await (const track of packCatalog(manifest, skipped)) {
      if (!selected.delete(track.slug)) throw new Error("Unexpected recording");
      yield track;
    }
    if (selected.size) throw new Error("Missing approved recordings");
  }
  return writeEncryptedCatalog(recordings(), { revision, put });
}

const digest = bytes => createHash("sha256").update(bytes).digest("hex");

// Read back every private object through the same code the browser will use.
// Hashes for ordering and completeness stay in process with the test package.
async function checkDelivery(approved) {
  const revision = "dry-run";
  const objects = new Map();
  const hashes = new Map();
  const stats = await prepareRelease({
    manifest: sourceMap(), revision, approved,
    put(key, bytes) {
      if (objects.has(key) || objects.has(revision + "/catalog.json")) throw new Error("Unexpected write");
      objects.set(key, bytes);
      hashes.set(key, digest(bytes));
    },
  });
  const index = recordingIndex(JSON.parse(objects.get(revision + "/catalog.json")));
  const expected = [...selectRecordings(catalog, approved).keys()];
  assert.deepEqual([...index.keys()], expected);
  assert.equal(objects.size, stats.objects);
  const env = {
    PEPMUSIC_ENABLED: "1", PEPMUSIC_REVISION: revision, PEPMUSIC_APPROVED: approved,
    SESSION_SECRET: randomBytes(32).toString("hex"),
    LIMITER: { limit: async () => ({ success: true }) },
    AUDIO: { async get(key) {
      const bytes = objects.get(key);
      return bytes && { body: bytes, json: async () => JSON.parse(bytes) };
    } },
  };
  let cookie = "";
  const get = path => worker.fetch(new Request("https://music.pepuniverse.com/__listen/" + path, {
    headers: { "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors", Cookie: cookie },
  }), env);
  const discovery = await get("catalog.json");
  assert.equal(discovery.status, 200);
  cookie = discovery.headers.get("set-cookie").split(";")[0];
  assert.deepEqual((await discovery.json()).tracks, [...index.values()]);
  hashes.delete(revision + "/catalog.json");

  async function read(path) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const key = revision + "/" + path;
    assert.equal(digest(bytes), hashes.get(key));
    hashes.delete(key);
    return bytes;
  }
  for (const [slug, track] of index) {
    const key = await crypto.subtle.importKey("raw", await read(slug + "/key"), "AES-GCM", false, ["decrypt"]);
    for (const part of ["init", ...track.starts.keys()]) {
      const bytes = await read(slug + "/" + part);
      const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
      assert.ok(data.byteLength);
    }
  }
  assert.equal(hashes.size, 0);
  const first = expected[0];
  env.PEPMUSIC_PAUSED = first;
  assert.deepEqual((await (await get("catalog.json")).json()).tracks.map(t => t.slug), expected.slice(1));
  for (const part of ["key", "init", "0"]) assert.equal((await get(first + "/" + part)).status, 404);
  env.PEPMUSIC_ENABLED = "0";
  assert.equal((await get("catalog.json")).status, 404);
  assert.equal((await get(first + "/key")).status, 404);
  return { recordings: expected, objects: stats.objects, bytes: stats.totalBytes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const requested = process.argv.slice(2);
  const approved = requested.length === 1 && requested[0] === "--all-local"
    ? [...catalog.keys()].join(",") : requested.join(",");
  try {
    if (!approved) throw new Error("Choose a test selection");
    console.log("Offline rehearsal passed", await checkDelivery(approved));
  } catch {
    console.error("Offline delivery check failed. Check the exact release/track selection, local source map, FFmpeg and package integrity.");
    process.exitCode = 1;
  }
}
