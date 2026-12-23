import assert from "node:assert/strict";
import test from "node:test";
import { watchPlayback } from "../components/player/play-count.ts";
import { playReceipts } from "../scripts/play-receipts.mjs";

function playback() {
  const audio = Object.assign(new EventTarget(), { currentTime: 0, paused: false, seeking: false });
  let now = 0;
  let plays = 0;
  let controller;
  const fire = name => audio.dispatchEvent(new Event(name));

  function start() {
    controller?.abort();
    controller = new AbortController();
    audio.currentTime = 0;
    watchPlayback(audio, controller.signal, () => plays++, () => now);
    fire("playing");
  }

  start();
  return {
    audio, start, fire,
    get plays() { return plays; },
    advance(ms, progress = ms) {
      now += ms;
      audio.currentTime += progress / 1000;
      fire("timeupdate");
    },
    seek(seconds) {
      audio.seeking = true;
      audio.currentTime = seconds;
      fire("seeking");
      fire("timeupdate");
      audio.seeking = false;
      fire("seeked");
    },
  };
}

test("five seconds of progress count once, even after pause, seek and resume", () => {
  const run = playback();
  run.advance(4999);
  assert.equal(run.plays, 0);
  run.advance(1);
  assert.equal(run.plays, 1);
  run.fire("pause");
  run.fire("playing");
  run.seek(0);
  run.advance(8000);
  run.fire("ended");
  assert.equal(run.plays, 1);
});

test("pause, stalls, buffering and jumps in either direction add no time", () => {
  const run = playback();
  run.advance(3000);
  run.audio.paused = true;
  run.fire("pause");
  run.seek(90);
  run.advance(20000, 0);
  run.audio.paused = false;
  run.fire("playing");
  run.advance(1000);
  run.fire("waiting");
  run.advance(30000, 0);
  run.fire("playing");
  run.advance(20000, 0);
  run.seek(0);
  run.seek(60);
  run.advance(900);
  assert.equal(run.plays, 0);
  run.advance(100);
  assert.equal(run.plays, 1);
});

test("each replay or track change starts fresh and drops short skips", () => {
  const run = playback();
  run.advance(4000);
  run.start();
  run.advance(3000);
  assert.equal(run.plays, 0);
  run.advance(2000);
  run.fire("ended");
  run.start();
  run.advance(4000);
  assert.equal(run.plays, 1);
  run.advance(1000);
  assert.equal(run.plays, 2);
});

test("a moving playhead cannot credit more time than elapsed", () => {
  const run = playback();
  run.advance(2000, 7000);
  assert.equal(run.plays, 0);
  run.advance(3000);
  assert.equal(run.plays, 1);
});

test("receipt must be issued, old enough, unexpired and used once for its server-selected song", () => {
  let now = 0;
  const rows = [];
  const receipts = playReceipts({ increment: track => rows.push(track) }, () => now);
  const a = receipts.issue("growth/light");
  const b = receipts.issue("growth/light");
  const c = receipts.issue("growth/hml");
  now = 4999;
  assert.equal(receipts.accept(a), false);
  now++;
  assert.equal(receipts.accept("growth/hml"), false);
  assert.equal(receipts.accept(undefined), false);
  assert.equal(receipts.accept(a), true);
  assert.equal(receipts.accept(a), false);
  assert.equal(receipts.accept(b), true);
  now += 6 * 60 * 60 * 1000;
  assert.equal(receipts.accept(c), false);
  assert.deepEqual(rows, ["growth/light", "growth/light"]);
});
