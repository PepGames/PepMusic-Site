import assert from "node:assert/strict";
import test from "node:test";
import { publicCatalog } from "../data/catalog.ts";
import { saveBookmark, readBookmark, watchBookmark } from "../components/player/bookmark.ts";
import { canDiscover, audioSource, playbackIssue } from "../components/player/capabilities.ts";
import { buildLibrary, playerSongs, shareUrl } from "../components/player/library.ts";
import { makeQueue, advance } from "../components/player/queue.ts";

const recordings = ["mistakes/mistakes", "lift-off/may", "growth/light", "growth/hml"]
  .map(slug => ({ slug, bits: 16, rate: 44100, seconds: 60, starts: [0] }));
const library = buildLibrary(playerSongs(publicCatalog), recordings);
const tracks = Object.values(library).flat();

test("catalog queues cross album boundaries while album queues stay on their release", () => {
  const album = makeQueue(library.growth.length, 1, false);
  assert.equal(advance(album, 1, true), null);
  const all = makeQueue(tracks.length, 1, false);
  const next = advance(all, 1, true);
  assert.equal(tracks[next.order[next.position]].slug, "lift-off/may");
  const shuffled = makeQueue(tracks.length, 3, true);
  assert.equal(tracks[shuffled.order[0]].slug, "mistakes/mistakes");
  assert.equal(new Set(shuffled.order).size, tracks.length);
});

test("shares use public pages and a track anchor when lyrics are unavailable", () => {
  assert.deepEqual(tracks.map(shareUrl), [
    "https://music.pepuniverse.com/growth/light/",
    "https://music.pepuniverse.com/growth/hml/",
    "https://music.pepuniverse.com/lift-off/#may",
    "https://music.pepuniverse.com/mistakes/",
  ]);
});

test("a single device bookmark restores playback by slug and can be cleared", () => {
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
  const saved = { slug: tracks[1].slug, offset: 42.5, all: true, counted: true };
  saveBookmark({ ...saved, slug: tracks[0].slug }, storage);
  saveBookmark(saved, storage);
  assert.equal(entries.size, 1);
  assert.deepEqual(JSON.parse([...entries.values()][0]), saved);
  assert.deepEqual(readBookmark([...tracks].reverse(), storage), {
    track: tracks[1], offset: 42.5, all: true, counted: true,
  });
  saveBookmark(null, storage);
  assert.equal(readBookmark(tracks, storage), null);
  assert.equal(entries.size, 0);
  for (const change of [{ offset: -1 }, { offset: 60 }, { offset: "41" }, { slug: "missing" }, { counted: 1 }]) {
    saveBookmark({ ...saved, ...change }, storage);
    assert.equal(readBookmark(tracks, storage), null);
    assert.equal(entries.size, 0);
  }
  saveBookmark(saved, storage);
  entries.set([...entries.keys()][0], "{");
  assert.equal(readBookmark(tracks, storage), null);
  assert.equal(entries.size, 0);
});

test("playback saves a qualified position, never a seek in progress, and clears after the end", t => {
  let value = null;
  globalThis.window = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: () => value,
      setItem: (_, text) => { value = text; },
      removeItem: () => { value = null; },
    },
  });
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const stream = new AbortController();
  const audio = Object.assign(new EventTarget(), { currentTime: 0, seeking: false, ended: false });
  const counted = watchBookmark(audio, stream.signal, tracks[0].slug, true, false);
  audio.dispatchEvent(new Event("playing"));
  audio.currentTime = 5.2;
  counted();
  audio.seeking = true;
  audio.currentTime = 41;
  window.dispatchEvent(new Event("pagehide"));
  assert.equal(readBookmark(tracks).offset, 5.2);
  audio.seeking = false;
  audio.dispatchEvent(new Event("seeked"));
  assert.deepEqual(readBookmark(tracks), { track: tracks[0], all: true, counted: true, offset: 41 });
  audio.ended = true;
  audio.dispatchEvent(new Event("ended"));
  assert.equal(value, null);
  stream.abort();
  audio.ended = false;
  window.dispatchEvent(new Event("pagehide"));
  assert.equal(value, null);
});

test("blocked or full browser storage leaves playback available", () => {
  function blocked() { throw new Error("Storage unavailable"); }
  const storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  assert.doesNotThrow(() => saveBookmark({ slug: "growth/light", offset: 3, all: true, counted: false }, storage));
  assert.doesNotThrow(() => saveBookmark(null, storage));
  assert.equal(readBookmark(tracks, storage), null);
});

test("discovery is local unless an opted-in build runs at the production HTTPS origin", () => {
  assert.equal(canDiscover(new URL("http://127.0.0.1:4173/")), true);
  const live = new URL("https://music.pepuniverse.com/growth/");
  for (const flag of [undefined, "", "0", "true"]) assert.equal(canDiscover(live, flag), false);
  assert.equal(canDiscover(live, "1"), true);
  for (const url of ["http://music.pepuniverse.com", "https://pepuniverse.com", "https://music.pepuniverse.com:8443",
    "https://music.pepuniverse.com.example.org", "https://pepmusic-site.pages.dev"]) {
    assert.equal(canDiscover(new URL(url), "1"), false);
  }
});

test("native and managed sources require FLAC in MP4 and Web Crypto", () => {
  const crypto = { subtle: {} };
  const supported = { isTypeSupported: type => type === 'audio/mp4; codecs="flac"' };
  const unsupported = { isTypeSupported: () => false };
  const native = { crypto, MediaSource: supported, ManagedMediaSource: supported };
  assert.equal(audioSource(native).managed, false);
  assert.equal(audioSource(native).mime, 'audio/mp4; codecs="flac"');
  assert.equal(audioSource({ ...native, MediaSource: unsupported }).managed, true);
  assert.equal(audioSource({ crypto, ManagedMediaSource: supported }).Source, supported);
  assert.equal(audioSource({ crypto, ManagedMediaSource: unsupported }), null);
  assert.equal(audioSource({ MediaSource: supported }), null);
});

test("iPhone probes and opens the registered FLAC type before any lowercase probe", () => {
  const mime = 'audio/mp4; codecs="fLaC"';
  const probes = [];
  const safari = {
    crypto: { subtle: {} },
    ManagedMediaSource: {
      isTypeSupported(type) {
        probes.push(type);
        return probes[0] === mime && type === mime;
      },
    },
  };
  const selected = { Source: safari.ManagedMediaSource, managed: true, mime };
  assert.deepEqual(audioSource(safari), selected);
  assert.deepEqual(probes, [mime]);
  const native = { isTypeSupported: type => type !== mime };
  assert.deepEqual(audioSource({ ...safari, MediaSource: native }), selected);
  assert.deepEqual(probes, [mime, mime]);
});

test("unsupported phones distinguish missing streaming, codec, and secure context", () => {
  const crypto = { subtle: {} };
  assert.match(playbackIssue({}), /HTTPS/);
  assert.match(playbackIssue({ crypto }), /iOS 17\.1/);
  assert.match(playbackIssue({ crypto, ManagedMediaSource: { isTypeSupported: () => false } }), /FLAC in MP4/);
});
