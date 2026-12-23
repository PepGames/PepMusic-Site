import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { growth } from "../data/catalog.ts";
import { readSources } from "../scripts/pack-growth.mjs";

test("the static export contains no masters, preview source map, media keys or segments", async () => {
  const root = new URL("../out/", import.meta.url);
  for (const file of await readdir(root, { recursive: true })) {
    assert.doesNotMatch(file, /(?:\.(?:wav|aiff?|flac|mp[34]|m4[as]|aac|m3u8|key|ts|sqlite(?:-\w+)?)|(?:growth|catalog)-sources\.json)$/i);
    if (/\.(?:js|html|txt|json)$/.test(file)) {
      const text = await readFile(new URL(file.replaceAll("\\", "/"), root), "utf8");
      assert.ok(!/PEPMUSIC_SOURCES|(?:growth|catalog)-sources\.json|PepMusic Masters|preview-plays\.sqlite|play_counts/i.test(text), file);
    }
  }
});

test("the privacy notice covers visitor data without disclosing preview internals", async () => {
  const page = await readFile(new URL("../out/privacy/index.html", import.meta.url), "utf8");
  assert.match(page, /hosting and security providers/);
  assert.match(page, /IP address/);
  assert.match(page, /session cookie/);
  assert.match(page, /aggregate play counts/);
  assert.match(page, /YouTube only when you press play/);
  assert.ok(page.includes('href="https://policies.google.com/privacy"'));
  assert.doesNotMatch(page, /five seconds|local preview|preview computer|one-time code|six hours|business email|private daily totals|\bUTC\b/i);
});

test("private maps select only public, distinct recordings in catalog order", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pep-catalog-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const manifest = join(dir, "sources.json");
  const load = async entries => {
    await writeFile(manifest, JSON.stringify(entries));
    return readSources(manifest);
  };
  const a = { slug: "mistakes/mistakes", path: join(dir, "single.wav") };
  const b = { slug: "lift-off/may", path: join(dir, "bonus.AIF") };
  await writeFile(a.path, "");
  await writeFile(b.path, "");
  assert.deepEqual((await load([a, b])).map(s => [s.slug, s.format]), [[b.slug, "aiff"], [a.slug, "wav"]]);
  await assert.rejects(load([]), /count/);
  await assert.rejects(load([{ ...a, slug: "done/done" }]), /recording/);
  await assert.rejects(load([{ ...a, slug: "growth/../other" }]), /recording/);
  await assert.rejects(load([a, a]), /duplicate recording/);
  await assert.rejects(load([a, { ...b, path: a.path }]), /duplicate master/);
  await assert.rejects(load([{ ...a, path: "relative.wav" }]), /local path/);
  await assert.rejects(load([{ ...a, path: "//host/share/file.wav" }]), /local path/);
  await assert.rejects(load([{ ...a, path: manifest }]), /Unsupported/);
  assert.throws(() => readSources(fileURLToPath(new URL("../package.json", import.meta.url))), /outside/);

  const legacy = growth.tracks.map(({ slug }) => ({ slug, path: join(dir, slug + ".wav") }));
  await Promise.all(legacy.map(s => writeFile(s.path, "")));
  assert.deepEqual((await load(legacy)).map(s => s.slug), legacy.map(s => "growth/" + s.slug));
  await assert.rejects(load(legacy.slice(1)), /complete/);
  await assert.rejects(load(legacy.reverse()), /track order/);
});
