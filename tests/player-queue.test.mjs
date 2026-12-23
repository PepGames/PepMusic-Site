import assert from "node:assert/strict";
import test from "node:test";
import { advance, makeQueue, setShuffle } from "../components/player/queue.ts";

test("automatic playback stops at the end while manual navigation wraps", () => {
  const first = makeQueue(3, 0, false);
  const last = advance(first, -1);
  assert.equal(last.position, 2);
  assert.deepEqual(advance(last, 1), first);
  assert.equal(advance(last, 1, true), null);
  assert.equal(advance(first, 1, true).position, 1);
  assert.equal(first.position, 0);
});

test("repeat all wraps and repeat one permits manual skips in either direction", () => {
  const last = makeQueue(3, 2, false);
  const one = { ...last, repeat: "one" };
  assert.equal(advance({ ...last, repeat: "all" }, 1, true).position, 0);
  assert.deepEqual(advance(one, 1, true), one);
  assert.equal(advance(one, 1).position, 0);
  assert.equal(advance(one, -1).position, 1);
});

test("a fresh shuffle starts at the selected song and plays every track once", () => {
  for (const first of [0, 4, 9]) {
    let queue = makeQueue(10, first, true);
    assert.equal(queue.order[queue.position], first);
    const played = [];
    for (let i = 0; i < 10; i++) {
      played.push(queue.order[queue.position]);
      queue = advance(queue, 1, true);
    }
    assert.equal(queue, null);
    assert.deepEqual(played.sort((a, b) => a - b), makeQueue(10, 0, false).order);
  }
});

test("shuffle preserves history and unshuffle restores catalog order at the current track", (t) => {
  t.mock.method(Math, "random", () => 0);
  const queue = { ...makeQueue(6, 2, false), repeat: "all" };
  Object.freeze(queue.order);
  Object.freeze(queue);
  const shuffled = setShuffle(queue, true);
  assert.equal(shuffled.shuffle, true);
  assert.deepEqual(shuffled.order.slice(0, 3), [0, 1, 2]);
  assert.notDeepEqual(shuffled.order, queue.order);
  assert.deepEqual(setShuffle(shuffled, true), shuffled);
  const next = advance(shuffled, 1);
  assert.deepEqual(advance(next, -1), shuffled);
  assert.deepEqual(setShuffle(next, false), { ...queue, position: next.order[next.position] });
});

test("empty and single-track queues handle boundaries without invalid positions", () => {
  for (const shuffle of [false, true]) {
    const empty = makeQueue(0, 0, shuffle);
    assert.equal(advance(empty, 1), null);
    assert.equal(advance(empty, -1), null);
    const only = makeQueue(1, 0, shuffle);
    assert.deepEqual(advance(only, 1), only);
    assert.equal(advance(only, 1, true), null);
    assert.equal(advance({ ...only, repeat: "all" }, 1, true).position, 0);
  }
});
