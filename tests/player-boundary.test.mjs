import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { packGrowth } from "../scripts/pack-growth.mjs";

test("the static export contains no masters, preview source map, media keys or segments", async () => {
  const root = new URL("../out/", import.meta.url);
  for (const file of await readdir(root, { recursive: true })) {
    assert.doesNotMatch(file, /(?:\.(?:wav|aiff?|flac|mp[34]|m4[as]|aac|m3u8|key|ts|sqlite(?:-\w+)?)|growth-sources\.json)$/i);
    if (/\.(?:js|html|txt|json)$/.test(file)) {
      const text = await readFile(new URL(file.replaceAll("\\", "/"), root), "utf8");
      assert.ok(!/PEPMUSIC_SOURCES|growth-sources\.json|PepMusic Masters|preview-plays\.sqlite|play_counts/i.test(text), file);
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

test("the packer rejects incomplete, relative and duplicate input maps before launching FFmpeg", async () => {
  const input = Array.from({ length: 10 }, (_, i) => ({ slug: "song-" + i, path: "/local/track.wav" }));
  await assert.rejects(packGrowth(input.slice(1)), /Expected ten/);
  await assert.rejects(packGrowth(input.map(t => ({ ...t, path: "relative.wav" }))), /Expected ten/);
  await assert.rejects(packGrowth(input.map(t => ({ ...t, slug: "same" }))), /Expected ten/);
});
