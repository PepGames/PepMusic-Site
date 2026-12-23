import assert from "node:assert/strict";
import test from "node:test";
import { createContactWorker } from "../delivery/contact.mjs";

const origin = "https://music.pepuniverse.com";
const endpoint = origin + "/__contact/";
const general = { kind: "general", email: "test@example.org", description: "Good morning." };
const takedown = {
  ...general, kind: "takedown", description: "Here is my request.", song: "growth/light",
  name: "Test Owner", owner: "Myself", work: "My original song and the composition rights.",
  signature: "Test Owner", goodFaith: true, authority: true, documents: true,
};
const submission = { message: general, token: "example-token" };
const verified = { success: true, hostname: "music.pepuniverse.com", action: "contact" };

function fixture(verify = () => Response.json(verified)) {
  const checks = [];
  const mail = [];
  const env = {
    ENABLE_CONTACT: "1", TURNSTILE_SECRET: "example-secret", CONTACT_FROM: "contact@example.org",
    LIMITER: { limit: async () => ({ success: true }) },
    MAILER: { async send(message) {
      mail.push(message);
      return { messageId: "accepted" };
    } },
  };
  const worker = createContactWorker(async (url, options) => {
    checks.push({ url, options });
    return verify();
  });
  async function send({ url = endpoint, method = "POST", headers, body = JSON.stringify(submission), delivery = "not-sent" } = {}) {
    const request = new Request(url, {
      method, headers: {
        Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.1", ...headers,
      },
      body: method === "POST" ? body : null, duplex: "half",
    });
    const response = await worker.fetch(request, env);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.ok(!response.headers.has("set-cookie"));
    assert.ok(!response.headers.has("access-control-allow-origin"));
    assert.deepEqual(await response.json(), response.status === 503 ? { ok: false, delivery } : { ok: response.status === 200 });
    return response.status;
  }
  return { env, checks, mail, send };
}

test("the contact Worker checks only the token and sends plain text to just the fixed inbox", async () => {
  const { send, mail, checks, env } = fixture();
  assert.equal(await send({ headers: {
    "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty",
    "Content-Type": "application/json; charset=utf-8", Cookie: "unrelated=value",
  } }), 200);
  assert.equal(await send({ body: JSON.stringify({ ...submission, message: takedown, token: "second" }) }), 200);
  assert.equal(checks.length, 2);
  const { url, options } = checks[0];
  assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(options.method, "POST");
  assert.equal(options.redirect, "manual");
  assert.deepEqual(options.headers, { "Content-Type": "application/json" });
  assert.deepEqual(JSON.parse(options.body), { secret: env.TURNSTILE_SECRET, response: submission.token });
  assert.equal(mail.length, 2);
  for (const message of mail) {
    assert.deepEqual(Object.keys(message).sort(), ["from", "replyTo", "subject", "text", "to"]);
    assert.equal(message.to, "pepmusicuniverse@gmail.com");
    assert.equal(message.from, env.CONTACT_FROM);
    assert.equal(message.replyTo, general.email);
    assert.doesNotMatch(message.subject, /[\r\n]/);
    assert.doesNotMatch(message.text, /unrelated=value|example-token|192\.0\.2\.1/);
  }
  assert.notEqual(mail[0].subject, mail[1].subject);
  assert.ok(mail[0].text.includes(general.description));
  assert.ok(mail[1].text.includes(takedown.work));
});

test("markup and SQL examples remain literal text only in the message body", async () => {
  const { send, mail, env } = fixture();
  const description = "My playlist labels it <em>Light</em>.\nMy query is SELECT title FROM songs ORDER BY title.";
  const body = JSON.stringify({ ...submission, message: { ...general, description } });
  assert.equal(await send({ body }), 200);
  assert.deepEqual(mail, [{
    from: env.CONTACT_FROM, to: "pepmusicuniverse@gmail.com", replyTo: general.email,
    subject: "PepMusic · General contact",
    text: ["General contact", "Reply email — " + general.email, description].join("\n\n"),
  }]);
});

test("only same-origin JSON POST submissions on the enabled contact endpoint are eligible", async () => {
  const { send, mail, checks, env } = fixture();
  for (const url of [endpoint + "?extra", origin + "/__listen/", "https://example.org/__contact/"]) {
    assert.equal(await send({ url }), 404);
  }
  for (const method of ["GET", "OPTIONS"]) assert.equal(await send({ method }), 405);
  for (const headers of [
    { Origin: "null" }, { Origin: "" }, { Origin: "https://pepuniverse.com" }, { Host: "example.org" },
    { "Sec-Fetch-Site": "same-site" }, { "Sec-Fetch-User": "?1" },
    { "Sec-Fetch-Mode": "navigate" }, { "Sec-Fetch-Dest": "document" },
  ]) assert.equal(await send({ headers }), 403);
  for (const headers of [
    { "Content-Type": "text/plain" }, { "Content-Type": "application/json; charset=utf-16" },
    { "Content-Encoding": "gzip" },
  ]) assert.equal(await send({ headers }), 415);
  delete env.ENABLE_CONTACT;
  assert.equal(await send(), 404);
  assert.deepEqual([checks, mail], [[], []]);
});

test("invalid messages, invalid tokens and malformed bodies do not reach external services", async () => {
  const { send, mail, checks } = fixture();
  for (const input of [
    null, {}, { message: general }, { ...submission, token: "" }, { ...submission, token: "x".repeat(2049) },
    { ...submission, message: { ...general, email: "not-an-address" } },
    { ...submission, message: { ...general, email: "test@example.org\nsecond@example.org" } },
    { ...submission, message: { ...takedown, authority: false } },
    { ...submission, to: "another@example.org" },
  ]) assert.equal(await send({ body: JSON.stringify(input) }), 400);
  for (const body of ["", "{", new Uint8Array([255])]) assert.equal(await send({ body }), 400);
  assert.deepEqual([checks, mail], [[], []]);
});

test("the 24 KiB limit applies to declared and streamed byte lengths", async () => {
  const { send, checks, mail } = fixture();
  const exact = JSON.stringify(submission).padEnd(24 * 1024);
  assert.equal(await send({ body: exact, headers: { "Content-Length": String(exact.length) } }), 200);
  assert.equal(await send({ headers: { "Content-Length": String(exact.length + 1) } }), 413);
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(exact));
      controller.enqueue(new Uint8Array([32]));
      controller.close();
    },
  });
  assert.equal(await send({ body }), 413);
  assert.equal(checks.length, 1);
  assert.equal(mail.length, 1);
});

test("rate limits and missing configuration stop submissions before verification", async () => {
  const { env, send, checks, mail } = fixture();
  env.LIMITER.limit = async () => ({ success: false });
  assert.equal(await send(), 429);
  env.LIMITER.limit = async () => ({ success: true });
  for (const key of ["CONTACT_FROM", "TURNSTILE_SECRET", "MAILER", "LIMITER"]) {
    const saved = env[key];
    delete env[key];
    assert.equal(await send(), 503);
    env[key] = saved;
  }
  env.CONTACT_FROM = "invalid";
  assert.equal(await send(), 503);
  assert.deepEqual([checks, mail], [[], []]);
});

test("only a successful Turnstile result for this hostname and action permits delivery", async () => {
  for (const result of [{ success: false }, { ...verified, hostname: "example.org" }, { ...verified, action: "other" }]) {
    const { send, mail } = fixture(() => Response.json(result));
    assert.equal(await send(), 403);
    assert.deepEqual(mail, []);
  }
  for (const verify of [
    () => new Response(null, { status: 503 }),
    () => Response.json({ success: false, "error-codes": ["invalid-input-secret"] }),
    () => { throw new Error("offline"); },
  ]) {
    const { send, mail } = fixture(verify);
    assert.equal(await send(), 503);
    assert.deepEqual(mail, []);
  }
});

test("a redirect cannot receive the verification secret or approve a message", async () => {
  const { send, checks, mail } = fixture(() => Response.json(verified, {
    status: 307, headers: { Location: "https://example.org/" },
  }));
  assert.equal(await send(), 503);
  assert.equal(checks.length, 1);
  assert.equal(checks[0].options.redirect, "manual");
  assert.deepEqual(mail, []);
});

test("missing or lost mail acknowledgements mark delivery unknown and never trigger an automatic retry", async () => {
  const { send, env } = fixture();
  let attempts = 0;
  env.MAILER.send = async () => { attempts++; return {}; };
  assert.equal(await send({ delivery: "unknown" }), 503);
  assert.equal(attempts, 1);
  env.MAILER.send = async () => { attempts++; throw new Error("private service error"); };
  assert.equal(await send({ delivery: "unknown" }), 503);
  assert.equal(attempts, 2);
});
