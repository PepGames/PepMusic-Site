import assert from "node:assert/strict";
import test from "node:test";
import { previewContact } from "../delivery/rehearsal-contact.mjs";

const origin = "https://rehearsal.example.org";
const endpoint = origin + "/__contact/";
const message = { kind: "general", email: "visitor@example.org", description: "A <b>plain text</b> question." };
const valid = JSON.stringify({ message, token: "" });
const rights = {
  ...message, kind: "takedown", name: "Example Author", owner: "Myself", song: "growth/hml",
  work: "Example work", signature: "Example Author", goodFaith: true, authority: true, documents: true,
};

async function check(status, { url = endpoint, expectedOrigin = origin, method = "POST", headers, body = valid } = {}) {
  const request = new Request(url, {
    method, headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    body: method === "POST" ? body : undefined, duplex: "half",
  });
  const response = await previewContact(request, expectedOrigin);
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
  assert.match(response.headers.get("content-type"), /^application\/json/);
  assert.ok(!response.headers.has("set-cookie") && !response.headers.has("access-control-allow-origin"));
  if (status === 405) assert.equal(response.headers.get("allow"), "POST");
  const data = await response.json();
  if (status !== 200) assert.deepEqual(data, { ok: false });
  return data;
}

test("rehearsal returns a plain-text preview for general and rights requests without contacting another service", async t => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected outbound request"); });
  const general = await check(200, { headers: {
    Host: new URL(origin).host, "Content-Type": "application/json; charset=UTF-8",
    "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty",
    Cookie: "example=session",
  } });
  assert.deepEqual(general, { ok: true, preview: {
    subject: "PepMusic · General contact", replyTo: message.email,
    text: "General contact\n\nReply email — " + message.email + "\n\n" + message.description,
  } });
  const removal = await check(200, { body: JSON.stringify({ message: rights }) });
  assert.deepEqual(Object.keys(removal.preview).sort(), ["replyTo", "subject", "text"]);
  assert.equal(removal.ok, true);
  assert.equal(removal.preview.replyTo, rights.email);
  assert.match(removal.preview.subject, /Takedown request · HML \(Growth\)/);
  assert.ok(removal.preview.text.includes("https://music.pepuniverse.com/growth/hml/"));
  assert.ok(removal.preview.text.includes("Electronic signature — Example Author"));
  assert.equal(network.mock.callCount(), 0);
});

test("only the exact HTTPS rehearsal endpoint accepts same-origin JSON posts", async () => {
  for (const url of [endpoint + "?query", endpoint + "extra", origin + "/__contact", "https://other.example.org/__contact/"]) {
    await check(404, { url });
  }
  const insecure = "http://rehearsal.example.org";
  await check(404, { url: insecure + "/__contact/", expectedOrigin: insecure, headers: { Origin: insecure } });
  for (const method of ["GET", "OPTIONS", "PUT"]) await check(405, { method });
  for (const headers of [
    { Origin: "" }, { Origin: "null" }, { Origin: "https://other.example.org" }, { Host: "other.example.org" },
    { "Sec-Fetch-Site": "cross-site" }, { "Sec-Fetch-Site": "same-site" }, { "Sec-Fetch-User": "?1" },
    { "Sec-Fetch-Mode": "navigate" }, { "Sec-Fetch-Dest": "document" },
  ]) await check(403, { headers });
  for (const headers of [
    { "Content-Type": "text/plain" }, { "Content-Type": "application/json; charset=utf-16" },
    { "Content-Type": "application/json, application/json" }, { "Content-Encoding": "gzip" },
  ]) await check(415, { headers });
});

test("invalid submissions, live tokens and incomplete declarations return only generic errors", async () => {
  for (const input of [
    null, {}, { message: {} }, { message, token: "real-token" }, { message, token: null },
    { message, extra: true }, { message: { ...message, email: "bad" } },
    { message: { ...rights, authority: false } }, { message: { ...rights, song: "unknown" } },
  ]) await check(400, { body: JSON.stringify(input) });
  for (const body of ["", "{", new Uint8Array([255])]) await check(400, { body });
  for (const length of ["bad", "1"]) await check(400, { headers: { "Content-Length": length } });
});

test("both declared and streamed bodies are bounded at 24 KiB", async () => {
  const limit = 24 * 1024;
  await check(413, { headers: { "Content-Length": String(limit + 1) } });
  const bytes = new TextEncoder().encode(valid.padEnd(limit));
  await check(200, { body: bytes, headers: { "Content-Length": String(limit) } });
  for (const oversized of [false, true]) {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.subarray(0, 512));
        controller.enqueue(bytes.subarray(512));
        if (oversized) controller.enqueue(new Uint8Array([32]));
        controller.close();
      },
    });
    await check(oversized ? 413 : 200, { body });
  }
});
