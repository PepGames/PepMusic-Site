import assert from "node:assert/strict";
import test from "node:test";
import { publicCatalog } from "../data/catalog.ts";
import { buildLibrary, playerSongs } from "../components/player/library.ts";

const songs = playerSongs(publicCatalog);
const version = slug => ({ slug, bits: 16, rate: 44100, seconds: 60, starts: [0] });

test("an out-of-order selection stays in release order and excludes missing singles", () => {
  const keys = ["mistakes/mistakes", "growth/hml", "lift-off/may", "growth/light", "lift-off/alone"];
  const library = buildLibrary(songs, keys.map(version));
  assert.deepEqual(Object.keys(library), ["growth", "lift-off", "mistakes"]);
  assert.deepEqual(library.growth.map(song => song.title), ["Light", "HML"]);
  assert.equal(library.growth[1].lyrics, "/growth/hml/");
  assert.equal(library["lift-off"][0].lyrics, "/lift-off/alone/");
  assert.equal(library["lift-off"][1].lyrics, undefined);
  assert.equal(library.mistakes[0].lyrics, "/mistakes/");
  assert.equal(library.mistakes[0].single, true);
  assert.equal(library.mistakes[0].releaseTitle, "Mistakes!");
  assert.notEqual(library.mistakes[0].cover, library.growth[0].cover);
});

test("preview metadata cannot add private tracks, duplicate IDs or change song names", () => {
  const hidden = { ...publicCatalog[0], slug: "secret", visibility: "hidden-review" };
  assert.deepEqual(playerSongs([hidden]), []);
  const first = version(songs[0].slug);
  assert.throws(() => buildLibrary(songs, [version("secret/test")]), /Unrecognized/);
  assert.throws(() => buildLibrary(songs, [first, first]), /Duplicate/);
  const library = buildLibrary(songs, [{ ...first, title: "Unexpected" }]);
  assert.equal(library.growth[0].title, "Light");
});
