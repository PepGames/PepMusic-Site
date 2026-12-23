import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { rehearsal } from "../delivery/rehearsal.mjs";
import { isRehearsal } from "../components/rehearsal.ts";
import { submitContact } from "../components/contact/submit.ts";

const origin = "https://r-1234567890abcdef.example.workers.dev";
const code = "x".repeat(32);
function setup() {
  const env = {
    REHEARSAL_ORIGIN: origin,
    REHEARSAL_END: new Date(Date.now() + 60000).toISOString(),
    PREVIEW_SESSION: "a".repeat(64),
    ENTRY_DIGEST: createHash("sha256").update(code).digest("hex"),
    LIMITER: { limit: async () => ({ success: true }) },
    ASSETS: { fetch: async url => new Response("file " + new URL(url).pathname) },
  };
  const app = rehearsal(["/index.html", "/growth/index.html", "/_next/code.js"], "script-src 'self'");
  const request = (path, init, host = origin) => app.fetch(new Request(host + path, init), env);
  const login = (value = code, site = "null") => request("/enter", {
    method: "POST", body: "code=" + value, headers: {
      Origin: site, "Content-Type": "application/x-www-form-urlencoded", "Content-Length": String(5 + value.length),
    },
  });
  return { env, request, login };
}

test("only the exact private build origin enables rehearsal features", () => {
  assert.ok(isRehearsal(origin, origin));
  for (const url of ["https://music.pepuniverse.com", origin + ".example.org", origin + "/", "http://127.0.0.1"]) {
    assert.equal(isRehearsal(url, url), false);
    assert.equal(isRehearsal(url, origin), false);
  }
  assert.equal(isRehearsal(origin, ""), false);
});

test("signed-out requests cannot read pages, static files, audio or the form", async () => {
  const { env, request } = setup();
  let accesses = 0;
  env.ASSETS.fetch = () => { accesses++; };
  for (const path of ["/", "/growth/", "/index.html", "/_next/code.js", "/__listen/catalog.json", "/__contact/"]) {
    const r = await request(path);
    assert.equal(r.status, 404);
    assert.match(r.headers.get("cache-control"), /no-store/);
    assert.match(r.headers.get("x-robots-tag"), /noindex/);
    assert.equal(await r.text(), "");
  }
  assert.equal(accesses, 0);
});

test("host-only login, failed attempts, logout, expiry and alternate hosts", async () => {
  const { env, request, login } = setup();
  assert.equal((await login("y".repeat(32))).status, 403);
  assert.equal((await login(code, "https://example.org")).status, 403);
  const res = await login();
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/");
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /^__Host-rehearsal=.*; Path=\/; HttpOnly; Secure; SameSite=Lax;/);
  assert.ok(!cookie.includes(code));
  const headers = { cookie: cookie.split(";")[0] };
  const site = await request("/growth/", { headers });
  assert.equal(await site.text(), "file /growth/index.html");
  assert.equal(site.headers.get("content-security-policy"), "script-src 'self'");
  assert.equal((await request("/growth", { headers })).status, 308);
  assert.equal((await request("/_next/code.js?v=1", { headers })).status, 200);
  assert.equal((await request("/unlisted", { headers })).status, 404);
  assert.equal((await request("/", { headers }, "https://other.example.org")).status, 404);
  assert.match((await request("/leave", { headers })).headers.get("set-cookie"), /Max-Age=0/);
  env.LIMITER.limit = async () => ({ success: false });
  assert.equal((await login()).status, 429);
  for (const end of ["2021-01-01", "invalid"]) {
    env.REHEARSAL_END = end;
    assert.equal((await request("/", { headers })).status, 404);
    assert.equal((await request("/enter")).status, 404);
  }
});

test("rehearsal contact preview supplies the gate cookie only to its own origin", async () => {
  const result = await submitContact({ message: {}, token: "", rehearsal: true, local: true, retry: "none" },
    async (path, options) => {
      assert.equal(path, "/__contact/");
      assert.equal(options.credentials, "same-origin");
      return Response.json({ ok: true, preview: { subject: "Test", text: "Message" } });
    });
  assert.equal(result.kind, "preview");
});
