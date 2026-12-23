import assert from "node:assert/strict";
import test from "node:test";
import { requestPart } from "../components/player/request.ts";

const url = "/__listen/growth/hml/8";
const success = () => new Response(new Uint8Array([7]), { headers: { "X-Play-Receipt": "test" } });

test("playback GETs recover from temporary HTTP errors without caching", async t => {
  const { signal } = new AbortController();
  const replies = [new Response(null, { status: 408 }), new Response(null, { status: 503 }), success()];
  const fetch = t.mock.method(globalThis, "fetch", async () => replies.shift());
  const result = await requestPart(url, signal);
  assert.deepEqual(result, { status: 200, bytes: new Uint8Array([7]).buffer, receipt: "test" });
  assert.equal(fetch.mock.callCount(), 3);
  for (const call of fetch.mock.calls) assert.deepEqual(call.arguments, [url, { cache: "no-store", signal }]);
});

test("an interrupted body and an empty response both retry before returning bytes", async t => {
  const broken = new Response(new ReadableStream({ start(c) { c.error(new Error("interrupted")); } }));
  const replies = [broken, new Response(null), success()];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  assert.equal((await requestPart(url, new AbortController().signal)).bytes.byteLength, 1);
  assert.equal(replies.length, 0);
});

test("denials and rate limits return immediately without data or receipts", async t => {
  const statuses = [403, 404, 429, 400];
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    new Response("denied", { status: statuses.shift(), headers: { "X-Play-Receipt": "ignored" } }));
  for (const status of [...statuses]) {
    assert.deepEqual(await requestPart(url, new AbortController().signal),
      { status, bytes: new ArrayBuffer(0), receipt: null });
  }
  assert.equal(fetch.mock.callCount(), 4);
});

test("changing tracks cancels backoff and prevents further fetches", async t => {
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  const pending = requestPart(url, controller.signal);
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  await assert.rejects(requestPart(url, controller.signal), { name: "AbortError" });
  assert.equal(fetch.mock.callCount(), 1);
});

test("three failures return the final HTTP status or propagate the last network error", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async path => {
    if (path === url) throw new Error("offline");
    return new Response(null, { status: 502 });
  });
  const { signal } = new AbortController();
  const [network, http] = await Promise.allSettled([requestPart(url, signal), requestPart(url + "0", signal)]);
  assert.equal(network.reason.message, "offline");
  assert.equal(http.value.status, 502);
  assert.equal(fetch.mock.callCount(), 6);
});
