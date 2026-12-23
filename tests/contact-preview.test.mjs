import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, request } from "node:http";
import test from "node:test";
import { createContactPreview } from "../scripts/contact-preview.mjs";

const message = { kind: "general", email: "test@example.org", description: "Good morning." };
const valid = JSON.stringify({ message, token: "" });
const preview = { subject: "general", text: message.description, replyTo: message.email };

async function fixture(t) {
  let now = 0;
  let handler;
  const server = createServer((req, res) => handler(req, res));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const endpoint = new URL("http://127.0.0.1:" + server.address().port);
  const validate = input => input?.kind === "general" && input.description ? {
    subject: input.kind, text: input.description, replyTo: input.email, internal: "must not leak",
  } : null;
  handler = createContactPreview(endpoint, validate, () => now);
  async function send({ method = "POST", path = "/__contact/", body = valid, headers = {}, chunked = false } = {}) {
    const payload = Buffer.from(body);
    const opts = { method, path, agent: false, headers: {
      "Content-Type": "application/json", Origin: endpoint.origin,
      ...chunked ? {} : { "Content-Length": payload.length },
      ...headers,
    } };
    const client = request(endpoint, opts);
    const response = once(client, "response");
    if (chunked) client.write(payload.subarray(0, 512));
    client.end(chunked ? payload.subarray(512) : payload);
    const [res] = await response;
    const chunks = [];
    for await (const chunk of res) chunks.push(chunk);
    assert.match(res.headers["cache-control"], /no-store/);
    assert.match(res.headers["content-type"], /^application\/json/);
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (res.statusCode !== 200) assert.deepEqual(data, { ok: false });
    return { status: res.statusCode, data, headers: res.headers };
  }
  return { send, advance: ms => { now += ms; } };
}

test("the loopback contact endpoint previews only the selected fields", async t => {
  const { send } = await fixture(t);
  const result = await send({ headers: {
    "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors",
    "Content-Type": "application/json; charset=UTF-8",
  } });
  assert.equal(result.status, 200);
  assert.deepEqual(result.data, { ok: true, preview });
  assert.equal((await send({ body: JSON.stringify({ message }) })).status, 200);
  const get = await send({ method: "GET", body: "" });
  assert.equal(get.status, 405);
  assert.equal(get.headers.allow, "POST");
  assert.equal((await send({ path: "/__contact/?ignored" })).status, 404);
});

test("exact loopback origin, host and fetch metadata are required", async t => {
  assert.throws(() => createContactPreview(new URL("https://music.pepuniverse.com/")), /Loopback/);
  const { send } = await fixture(t);
  for (const headers of [
    { Origin: "" }, { Origin: "null" }, { Origin: "https://example.org" }, { Host: "localhost" },
    { "Sec-Fetch-Site": "cross-site" }, { "Sec-Fetch-Site": "same-site" },
    { "Sec-Fetch-Mode": "navigate" }, { "Sec-Fetch-Dest": "document" }, { "Sec-Fetch-User": "?1" },
  ]) assert.equal((await send({ headers })).status, 403);
});

test("invalid data, non-JSON media, nonempty delivery tokens and oversized streams fail closed", async t => {
  const { send } = await fixture(t);
  for (const body of ["", "null", "{", "{}", "[]", Buffer.from([0xff]),
    JSON.stringify({ message: {} }), JSON.stringify({ message, token: "real" }),
    JSON.stringify({ message, extra: true }),
  ]) assert.equal((await send({ body })).status, 400);
  for (const headers of [
    { "Content-Type": "text/plain" }, { "Content-Type": "application/json; charset=utf-16" },
    { "Content-Encoding": "gzip" },
  ]) assert.equal((await send({ headers })).status, 415);
  const exact = valid.padEnd(24 * 1024);
  assert.equal((await send({ body: exact, chunked: true })).status, 200);
  for (const chunked of [true, false]) {
    assert.equal((await send({ body: exact + " ", chunked })).status, 413);
  }
});

test("the anonymous preview budget resets after a minute", async t => {
  const { send, advance } = await fixture(t);
  for (let i = 0; i < 20; i++) assert.equal((await send()).status, 200);
  const blocked = await send();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers["retry-after"], "60");
  advance(60_000);
  assert.equal((await send()).status, 200);
});
