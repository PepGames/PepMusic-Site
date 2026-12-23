import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { openStream } from "../components/player/stream.ts";
import { newListen } from "../components/player/play-count.ts";

test("managed playback holds a rejected part, frees space and finishes without a restart", async t => {
  const starts = Array.from({ length: 11 }, (_, i) => i * 6);
  const track = { slug: "growth/hml", starts, seconds: 65, bits: 24, rate: 48000 };
  const audio = Object.assign(new EventTarget(), {
    currentTime: 0, readyState: 2, paused: false, seeking: false,
    pause() {}, removeAttribute() {}, load() {},
  });
  const requests = [], errors = [], accepted = [];
  let blocked = false, from = 0, until = 0, source;
  const buffered = {
    get length() { return until > from ? 1 : 0; },
    start: () => from, end: () => until,
  };
  class Buffer extends EventTarget {
    buffered = buffered;
    update() {
      this.updating = true;
      queueMicrotask(() => {
        this.updating = false;
        this.dispatchEvent(new Event("updateend"));
      });
    }
    appendBuffer(data) {
      const i = new Uint8Array(data)[0];
      if (i !== 255) {
        if (i === 7 && !blocked) {
          blocked = true;
          throw new DOMException("Full", "QuotaExceededError");
        }
        until = starts[i + 1] ?? track.seconds;
        accepted.push(i);
        if (until === track.seconds) source.streaming = false;
      }
      this.update();
    }
    remove(start, end) {
      if (start === 0) from = end;
      else until = start;
      this.update();
    }
  }
  class Managed extends EventTarget {
    static isTypeSupported = type => type === 'audio/mp4; codecs="fLaC"';
    streaming = true;
    readyState = "open";
    addSourceBuffer() { return new Buffer(); }
    endOfStream() { this.readyState = "ended"; }
  }
  globalThis.window = Object.assign(new EventTarget(), { crypto, ManagedMediaSource: Managed });
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  t.mock.method(URL, "createObjectURL", item => { source = item; return "blob:local"; });
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  t.mock.method(globalThis, "fetch", async url => {
    const part = url.split("/").pop();
    requests.push(part);
    if (part === "key") return new Response(raw);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key,
      Uint8Array.of(part === "init" ? 255 : Number(part)));
    return new Response(Uint8Array.of(...iv, ...new Uint8Array(data)));
  });
  const close = openStream(audio, track, reason => errors.push(reason), false, newListen());
  t.after(close);
  const tick = time => {
    audio.currentTime = time;
    audio.dispatchEvent(new Event("timeupdate"));
  };
  async function waitFor(done) {
    for (let i = 0; i < 100 && !done() && !errors.length; ++i) await delay(5);
    assert.deepEqual(errors, []);
    assert.ok(done());
  }
  source.dispatchEvent(new Event("sourceopen"));
  await waitFor(() => accepted.length === 6);
  source.streaming = false;
  tick(24.2);
  assert.equal(requests.at(-1), "5");
  source.streaming = true;
  source.dispatchEvent(new Event("startstreaming"));
  await waitFor(() => blocked);
  for (let i = 0; i < 20; i++) tick(24.3);
  assert.ok(from > 0 && from < audio.currentTime);
  for (const i of [5, 6, 7, 8, 9]) {
    tick(starts[i] + 0.2);
    await waitFor(() => accepted.length >= i + 2);
  }
  await waitFor(() => source.readyState === "ended");
  assert.deepEqual(accepted, starts.map((_, i) => i));
  assert.deepEqual(requests, ["key", "init", ...accepted.map(String)]);
});
