import assert from "node:assert/strict";
import test from "node:test";
import { submitContact } from "../components/contact/submit.ts";

const message = Object.freeze({ kind: "general", email: "visitor@example.org", description: "Hello" });
const live = { message, local: false, retry: "none", token: "first-check" };
const local = { ...live, local: true, token: "" };

test("a timeout requires deliberate retry and preserves a single copy of the draft payload", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const attempts = [];
  const request = async (url, options) => {
    attempts.push({ url, options });
    if (attempts.length === 1) {
      return new Promise((resolve, reject) => {
        options.signal.addEventListener("abort", () => reject(options.signal.reason));
      });
    }
    return Response.json({ ok: true });
  };
  const first = submitContact(live, request);
  t.mock.timers.tick(20000);
  assert.deepEqual(await first, { kind: "unknown" });
  assert.deepEqual(await submitContact({ ...live, retry: "confirm" }, request), { kind: "unknown" });
  assert.equal(attempts.length, 1);

  const approved = { ...live, token: "fresh-check", retry: "approved" };
  assert.deepEqual(await submitContact(approved, request), { kind: "sent" });
  assert.equal(attempts.length, 2);
  for (const [index, { url, options }] of attempts.entries()) {
    assert.equal(url, "/__contact/");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "omit");
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), { message, token: index ? approved.token : live.token });
  }
});

test("live submissions stay unconfirmed when the response is lost, malformed or ambiguous", async () => {
  for (const request of [
    () => { throw new Error("offline"); },
    () => new Response("unavailable", { status: 504 }),
    () => new Response("<html>Wrong route</html>"),
    () => Response.json({ ok: false }, { status: 503 }),
    () => Response.json({ ok: false, delivery: "unknown" }, { status: 503 }),
    () => Response.json({ ok: true, preview: { subject: "Preview", text: "Local" } }),
  ]) {
    assert.deepEqual(await submitContact(live, request), { kind: "unknown" });
  }
});

test("rejections provide actionable feedback without showing provider details", async () => {
  for (const [status, hint] of [
    [400, /required fields/], [403, /verify again/], [413, /shorten/i],
    [429, /wait a minute/], [503, /temporarily unavailable/],
  ]) {
    const request = () => Response.json({ ok: false, delivery: "not-sent", detail: "private" }, { status });
    const outcome = await submitContact(live, request);
    assert.equal(outcome.kind, "rejected");
    assert.match(outcome.error, hint);
    assert.doesNotMatch(outcome.error, /private/);
  }
});

test("a local preview can never report delivery or prompt a duplicate email warning", async () => {
  const preview = { subject: "Preview", text: "Local message" };
  const success = await submitContact(local, () => Response.json({ ok: true, preview }));
  assert.deepEqual(success, { kind: "preview", preview });
  for (const request of [
    () => { throw new Error("offline"); },
    () => Response.json({ ok: true }),
    () => Response.json({ ok: false, delivery: "unknown" }, { status: 503 }),
  ]) {
    const outcome = await submitContact(local, request);
    assert.equal(outcome.kind, "rejected");
    assert.match(outcome.error, /Preview unavailable/);
  }
});
