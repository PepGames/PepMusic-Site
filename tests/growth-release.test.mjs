import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

// Evaluate each static build setting in isolation, even when tests run during a rehearsal.
function load(released, uploads, previewPlaylist) {
  const env = { ...process.env };
  delete env.PEPMUSIC_GROWTH_RELEASED;
  delete env.PEPMUSIC_GROWTH_YOUTUBE;
  delete env.PEPMUSIC_PREVIEW_PLAYLIST;
  if (previewPlaylist !== undefined) env.PEPMUSIC_PREVIEW_PLAYLIST = previewPlaylist;
  if (released !== undefined) env.PEPMUSIC_GROWTH_RELEASED = released;
  if (uploads !== undefined) env.PEPMUSIC_GROWTH_YOUTUBE = uploads;
  const url = new URL("../data/catalog.ts", import.meta.url);
  const source = `
    import { growth, growthDescription, publicCatalog } from ${JSON.stringify(url.href)};
    const others = publicCatalog.filter(item => item.slug !== growth.slug);
    console.log(JSON.stringify({ growth, growthDescription, others }));
  `;
  return JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", source], {
    env, encoding: "utf8", stdio: "pipe",
  }));
}

// Only used inside the test process, never supplied to a site build.
const fixture = "_".repeat(11);

test("the Growth playlist needs all confirmed audio uploads outside preview", () => {
  assert.equal(load("0").growth.youtubePlaylist, undefined);
  const preview = load("0", undefined, "1").growth;
  assert.equal(preview.youtubePlaylist, "PLQmWy_9zKL2E");
  assert.equal(preview.status, "upcoming");
  assert.equal(load("1").growth.youtubePlaylist, undefined);
  const ids = Object.fromEntries(preview.tracks.map(({ slug }, i) => [slug, String(i).padStart(11, "_")]));
  assert.equal(load("0", JSON.stringify(ids)).growth.youtubePlaylist, undefined);
  assert.equal(load("1", JSON.stringify(ids)).growth.youtubePlaylist, preview.youtubePlaylist);
});

test("Growth stays upcoming by default and the release switch changes only status and metadata", () => {
  const initial = load();
  assert.equal(initial.growth.status, "upcoming");
  assert.equal(initial.growth.releaseDate, "2026-12-24");
  assert.match(initial.growthDescription, /coming December 24, 2026/);
  assert.equal(initial.growth.tracks.length, 10);
  assert.ok(initial.growth.tracks.every(track => !track.video && track.lyricsFile));
  const rehearsal = load("1");
  assert.deepEqual(rehearsal.growth, { ...initial.growth, status: "released" });
  assert.match(rehearsal.growthDescription, /\(December 24, 2026\)/);
  assert.deepEqual(rehearsal.others, initial.others);
  assert.deepEqual(load("0", JSON.stringify({ light: fixture })), initial);
});

test("only supplied Growth recordings get watch links and only in the released build", () => {
  const staged = JSON.stringify({ hml: fixture });
  const initial = load(undefined, staged);
  assert.ok(!JSON.stringify(initial.growth).includes(fixture));
  const released = load("1", staged);
  assert.equal(released.growth.youtubePlaylist, undefined);
  const withAudio = released.growth.tracks.filter(track => track.video);
  assert.deepEqual(withAudio.map(track => track.slug), ["hml"]);
  assert.deepEqual(withAudio[0].video, { id: fixture, title: "HML by Pep" });
  assert.equal(withAudio[0].sources[0].url, "https://www.youtube.com/watch?v=" + fixture);
  assert.deepEqual(released.others, initial.others);
});

test("invalid release settings, unknown tracks, malformed and reused IDs stop the build", () => {
  assert.throws(() => load("yes"), /must be 0 or 1/);
  for (const raw of ["{", "null", "[]"]) assert.throws(() => load("1", raw), /JSON object/);
  const check = (uploads, pattern) => assert.throws(() => load("1", JSON.stringify(uploads)), pattern);
  check({ unknown: fixture }, /Unknown Growth track/);
  check({ light: "short" }, /Invalid YouTube ID/);
  check({ light: 12345678901 }, /Invalid YouTube ID/);
  check({ light: fixture, hml: fixture }, /Duplicate YouTube ID/);
  check({ hml: "6Q34aHte16s" }, /Duplicate YouTube ID/);
});
