import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import worker, { createListener } from "../delivery/listen.mjs";
import { writeEncryptedCatalog } from "../scripts/encrypted-catalog.mjs";

const schema = await readFile(new URL("../delivery/counts.sql", import.meta.url), "utf8");
const origin = "https://music.pepuniverse.com";
const light = {
  slug: "growth/light", seconds: 9, rate: 48000, bits: 24, starts: [0, 6],
  init: Buffer.from("init"), chunks: [Buffer.from("first"), Buffer.from("second")],
};
const other = { ...light, slug: "lift-off/may" };

function memoryD1(db) {
  return {
    prepare(sql) {
      return { bind: (...values) => () => db.prepare(sql).run(...values) };
    },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map(run => ({ success: true, meta: { changes: run().changes } }));
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

async function setup(t, listener = worker, site = origin) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(schema);
  const objects = new Map();
  await writeEncryptedCatalog([light, other], {
    revision: "test",
    put: async (key, bytes) => objects.set(key, bytes),
  });
  const env = {
    PEPMUSIC_ENABLED: "1", PEPMUSIC_REVISION: "test", SESSION_SECRET: "a".repeat(64),
    PEPMUSIC_APPROVED: "growth/light, lift-off/may",
    COUNTS: memoryD1(db),
    AUDIO: {
      async get(key) {
        const bytes = objects.get(key);
        return bytes ? { body: new Response(bytes).body, json: async () => JSON.parse(bytes) } : null;
      },
    },
    LIMITER: { limit: async () => ({ success: true }) },
  };
  function request(path, headers = {}, body, target = site) {
    const post = path === "play";
    const req = new Request(target + "/__listen/" + path, {
      method: post ? "POST" : "GET",
      body,
      headers: {
        "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors",
        "CF-Connecting-IP": "192.0.2.1", ...(post && { Origin: site }), ...headers,
      },
    });
    if (headers.Origin === null) req.headers.delete("Origin");
    return listener.fetch(req, env);
  }
  async function session() {
    const response = await request("catalog.json");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/i);
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /;\s*Secure\b/i);
    assert.match(cookie, /;\s*HttpOnly\b/i);
    assert.match(cookie, /;\s*SameSite=Strict\b/i);
    const headers = { Cookie: cookie.split(";")[0] };
    return {
      cookie: headers.Cookie,
      catalog: await response.json(),
      get: path => request(path, headers),
      play: (receipt, extra, body) => request("play", { ...headers, "X-Play-Receipt": receipt, ...extra }, body),
    };
  }
  return { env, db, request, session, objects };
}

test("the player can read the catalog and recover the exact packaged bytes for a selected song", async t => {
  const { session } = await setup(t);
  const { catalog, get } = await session();
  assert.deepEqual(catalog.tracks, [light, other].map(({ slug, seconds, rate, bits, starts }) =>
    ({ slug, seconds, rate, bits, starts })));
  const response = await get("growth/light/key");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/i);
  assert.ok(response.headers.get("x-play-receipt"));
  const key = await crypto.subtle.importKey("raw", await response.arrayBuffer(), "AES-GCM", false, ["decrypt"]);
  for (const [part, original] of [["init", light.init], ...light.chunks.entries()]) {
    const fragment = await get("growth/light/" + part);
    assert.equal(fragment.status, 200);
    assert.ok(!fragment.headers.has("x-play-receipt"));
    const bytes = await fragment.arrayBuffer();
    const result = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    assert.deepEqual(Buffer.from(result), original);
  }
  assert.equal((await get("growth/light/2")).status, 404);
});

test("catalog requests require a same-origin fetch and audio also requires a valid session", async t => {
  const { request } = await setup(t);
  assert.equal((await request("catalog.json", { "Sec-Fetch-Site": "cross-site" })).status, 403);
  const navigation = { "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" };
  assert.equal((await request("catalog.json", navigation)).status, 403);
  for (const part of ["key", "init", "0"]) {
    const path = "growth/light/" + part;
    assert.equal((await request(path)).status, 403);
    assert.equal((await request(path, { Cookie: "__Host-pepListen=invalid" })).status, 403);
  }
});

test("listeners require one canonical HTTPS origin without wildcard, credentials, port or path", () => {
  for (const invalid of [
    undefined, "", "*", "http://test.example", "https://*.example", "https://foo*.example",
    "https://user@test.example", "https://test.example:8443", "https://test.example/",
    "https://test.example/path", "https://test.example?query", "https://test.example#fragment",
    "https://test..example", "https://test.example.", new URL(origin),
  ]) assert.throws(() => createListener(invalid), TypeError);
});

test("production and rehearsal isolate origins, sessions and reports even with identical fixture secrets", async t => {
  let now = Date.UTC(2026, 11, 24);
  t.mock.method(Date, "now", () => now);
  const rehearsal = "https://private-test.example.workers.dev";
  const live = await setup(t);
  const stage = await setup(t, createListener(rehearsal), rehearsal);
  const first = await live.session();
  const second = await stage.session();
  const liveReceipt = (await first.get(light.slug + "/key")).headers.get("x-play-receipt");
  const stageReceipt = (await second.get(light.slug + "/key")).headers.get("x-play-receipt");
  now += 5000;
  for (const [app, local, receipt, foreign, otherSite, otherReceipt] of [
    [live, first, liveReceipt, second, rehearsal, stageReceipt],
    [stage, second, stageReceipt, first, origin, liveReceipt],
  ]) {
    assert.equal((await app.request("catalog.json", {}, undefined, otherSite)).status, 403);
    assert.equal((await app.request("catalog.json", { Origin: otherSite })).status, 403);
    assert.equal((await app.request(light.slug + "/key", { Cookie: foreign.cookie })).status, 403);
    for (const part of ["init", "0"]) {
      const response = await local.get(light.slug + "/" + part);
      assert.equal(response.status, 200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), app.objects.get("test/" + light.slug + "/" + part));
    }
    assert.equal((await local.play(receipt, { Origin: null })).status, 403);
    assert.equal((await local.play(receipt, { Origin: otherSite })).status, 403);
    assert.equal((await local.play(otherReceipt)).status, 403);
    assert.equal((await local.play(receipt)).status, 204);
    assert.equal(app.db.prepare("SELECT plays FROM play_counts").get().plays, 1);
  }
});

test("a receipt counts once after five seconds and another stream can count separately", async t => {
  let now = Date.UTC(2026, 11, 24);
  t.mock.method(Date, "now", () => now);
  const { db, session } = await setup(t);
  const { get, play } = await session();
  const receipt = (await get("growth/light/key")).headers.get("x-play-receipt");
  const totals = () => db.prepare("SELECT track, day, plays FROM play_counts").all().map(row => ({ ...row }));
  now += 4999;
  assert.equal((await play(receipt)).status, 403);
  assert.deepEqual(totals(), []);
  now += 1;
  const attempts = await Promise.all([play(receipt), play(receipt)]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [204, 403]);
  assert.deepEqual(totals(), [{ track: "growth/light", day: "2026-12-24", plays: 1 }]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM spent_receipts").get().n, 1);
  const next = (await get("growth/light/key")).headers.get("x-play-receipt");
  now += 5000;
  assert.equal((await play(next)).status, 204);
  assert.deepEqual(totals(), [{ track: "growth/light", day: "2026-12-24", plays: 2 }]);
});

test("receipt cleanup is bounded, oldest first, and never removes live replay protection", async t => {
  let now = Date.UTC(2026, 11, 24);
  t.mock.method(Date, "now", () => now);
  const { db, session } = await setup(t);
  const { get, play } = await session();
  const issue = async () => (await get(light.slug + "/key")).headers.get("x-play-receipt");
  const first = await issue();
  const next = await issue();
  now += 5000;
  const add = db.prepare("INSERT INTO spent_receipts (nonce, expires) VALUES (?, ?)");
  for (let i = 0; i <= 64; i++) add.run("old-" + i, now - i);
  add.run("valid", now + 1);

  const remaining = () => db.prepare("SELECT nonce FROM spent_receipts WHERE expires <= ?").all(now).map(r => r.nonce);
  assert.equal((await play(first)).status, 204);
  assert.deepEqual(remaining(), ["old-0"]);
  assert.equal((await play(first)).status, 403);
  assert.deepEqual(remaining(), ["old-0"]);
  assert.equal((await play(next)).status, 204);
  assert.deepEqual(remaining(), []);
  assert.equal((await play(first)).status, 403);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM spent_receipts").get().n, 3);
  assert.equal(db.prepare("SELECT SUM(plays) AS n FROM play_counts").get().n, 2);
});

test("an empty Worker POST stream counts while a nonempty report is rejected", async t => {
  let now = Date.UTC(2026, 11, 24);
  t.mock.method(Date, "now", () => now);
  const { session } = await setup(t);
  const { get, play } = await session();
  const receipt = (await get("growth/light/key")).headers.get("x-play-receipt");
  now += 5000;
  assert.equal((await play(receipt, {}, "unexpected")).status, 403);
  assert.equal((await play(receipt, { "Content-Length": "0" }, new Uint8Array(0))).status, 204);
});

test("play reports require the same origin and listening session, and expired sessions cannot fetch audio", async t => {
  let now = Date.UTC(2026, 11, 24);
  t.mock.method(Date, "now", () => now);
  const { db, session } = await setup(t);
  const first = await session();
  const second = await session();
  const receipt = (await first.get("growth/light/key")).headers.get("x-play-receipt");
  now += 5000;
  assert.equal((await first.play(receipt, { Origin: "https://example.org" })).status, 403);
  assert.equal((await second.play(receipt)).status, 403);
  now += 6 * 60 * 60 * 1000;
  assert.equal((await first.get("growth/light/0")).status, 403);
  assert.equal((await first.play(receipt)).status, 403);
  assert.deepEqual(db.prepare("SELECT * FROM play_counts").all(), []);
  assert.equal((await first.get("catalog.json")).status, 200);
});

test("pausing a song immediately withdraws its metadata, audio and counting while the rest still works", async t => {
  const { env, session, request } = await setup(t);
  const { get, play } = await session();
  const receipt = (await get("growth/light/key")).headers.get("x-play-receipt");
  env.PEPMUSIC_PAUSED = "growth/light";
  const { catalog } = await session();
  assert.deepEqual(catalog.tracks.map(track => track.slug), [other.slug]);
  for (const part of ["key", "init", "0"]) assert.equal((await get("growth/light/" + part)).status, 404);
  assert.equal((await play(receipt)).status, 404);
  assert.equal((await get("lift-off/may/key")).status, 200);
  env.PEPMUSIC_ENABLED = "0";
  assert.equal((await request("catalog.json")).status, 404);
  assert.equal((await get("lift-off/may/key")).status, 404);
});

test("a release can withdraw approval mid-session and keep a packaged track paused outside the selection", async t => {
  let now = Date.UTC(2026, 11, 24);
  t.mock.method(Date, "now", () => now);
  const { env, db, session } = await setup(t);
  const { get, play } = await session();
  const receipt = (await get("growth/light/key")).headers.get("x-play-receipt");
  now += 5000;
  env.PEPMUSIC_APPROVED = other.slug;
  const storage = t.mock.method(env.AUDIO, "get");
  assert.deepEqual((await session()).catalog.tracks.map(t => t.slug), [other.slug]);
  for (const part of ["key", "init", "0", "1"]) assert.equal((await get(light.slug + "/" + part)).status, 404);
  assert.equal((await play(receipt)).status, 404);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM play_counts").get().n, 0);
  assert.equal(storage.mock.callCount(), 0);

  env.PEPMUSIC_PAUSED = light.slug;
  assert.equal((await get(other.slug + "/key")).status, 200);
  env.PEPMUSIC_PAUSED += "," + other.slug;
  assert.deepEqual((await session()).catalog.tracks, []);
  assert.equal((await get(other.slug + "/key")).status, 404);
});

test("missing approval or a malformed, duplicate or unknown selection closes all delivery paths", async t => {
  const { env, session, request } = await setup(t);
  const { get, play } = await session();
  const receipt = (await get("growth/light/key")).headers.get("x-play-receipt");
  const storage = t.mock.method(env.AUDIO, "get");
  const invalid = [null, true, " ", "*", "growth/*", "growth/lgiht", "growth/light,", "growth/light, growth/light"];
  for (const name of ["PEPMUSIC_APPROVED", "PEPMUSIC_PAUSED"]) {
    const prior = env[name];
    for (const value of name === "PEPMUSIC_APPROVED" ? [...invalid, undefined, ""] : invalid) {
      env[name] = value;
      const discovery = await request("catalog.json");
      assert.equal(discovery.status, 503);
      assert.equal(discovery.headers.has("set-cookie"), false);
      for (const part of ["key", "init", "0"]) assert.equal((await get(other.slug + "/" + part)).status, 503);
      assert.equal((await play(receipt)).status, 503);
    }
    env[name] = prior;
  }
  assert.equal(storage.mock.callCount(), 0);
});

test("only indexed fragments are read and a warm binding reuses the immutable revision's index", async t => {
  const { env, session, objects, request } = await setup(t);
  const orphan = "growth/extra";
  const extras = [orphan + "/key", orphan + "/init", orphan + "/0", light.slug + "/2"];
  for (const path of extras) objects.set("test/" + path, Buffer.from("extra"));
  const storage = t.mock.method(env.AUDIO, "get");
  const { get } = await session();
  for (const path of extras) assert.equal((await get(path)).status, 404);
  env.PEPMUSIC_APPROVED += "," + orphan;
  assert.equal((await request("catalog.json")).status, 503);
  assert.equal((await get(orphan + "/key")).status, 503);
  env.PEPMUSIC_APPROVED = light.slug;
  assert.equal((await get("growth/light/1")).status, 200);
  assert.deepEqual(storage.mock.calls.map(call => call.arguments[0]), ["test/catalog.json", "test/growth/light/1"]);

  await writeEncryptedCatalog([other], {
    revision: "next",
    put: async (key, bytes) => objects.set(key, bytes),
  });
  env.PEPMUSIC_REVISION = "next";
  assert.equal((await get("growth/light/1")).status, 403);
  assert.equal((await request("catalog.json")).status, 503);
  env.PEPMUSIC_APPROVED = other.slug;
  assert.deepEqual((await session()).catalog.tracks.map(track => track.slug), [other.slug]);
});

test("invalid or missing package metadata fails closed without caching a failed read", async t => {
  const { objects, request, session } = await setup(t);
  const path = "test/catalog.json";
  const manifest = JSON.parse(objects.get(path));
  const [track, second] = manifest.tracks;
  objects.delete(path);
  assert.equal((await request("catalog.json")).status, 503);
  const bad = [{ starts: [] }, { starts: [0, 0] }, { starts: [0, 9] }, { rate: 0 }, { bits: 8 }];
  for (const invalid of [null, {}, [track, track, second], ...bad.map(patch => [{ ...track, ...patch }, second])]) {
    objects.set(path, Buffer.from(JSON.stringify({ tracks: invalid })));
    assert.equal((await request("catalog.json")).status, 503);
  }
  objects.set(path, Buffer.from(JSON.stringify({ tracks: manifest.tracks.map(t => ({ ...t, path: "private" })) })));
  assert.deepEqual((await session()).catalog, manifest);
});

test("the rate limit can stop a request before storage access", async t => {
  const { env, request, session } = await setup(t);
  const { get } = await session();
  const storage = t.mock.method(env.AUDIO, "get");
  env.LIMITER.limit = async () => ({ success: false });
  assert.equal((await request("catalog.json")).status, 429);
  assert.equal((await get("growth/light/key")).status, 429);
  assert.equal(storage.mock.callCount(), 0);
});

test("key and receipt issuance share a source limit across sessions while active playback can continue", async t => {
  const { env, session, request } = await setup(t);
  const groups = new Set();
  env.LIMITER.limit = async ({ key }) => {
    if (!key.startsWith("key:")) return { success: true };
    if (groups.has(key)) return { success: false };
    groups.add(key);
    return { success: true };
  };
  const first = await session();
  const second = await session();
  assert.equal((await first.get(light.slug + "/key")).status, 200);
  const storage = t.mock.method(env.AUDIO, "get");
  const denied = await second.get(other.slug + "/key");
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.has("x-play-receipt"), false);
  assert.equal(storage.mock.callCount(), 0);
  assert.equal((await first.get(light.slug + "/0")).status, 200);
  const separate = await request(other.slug + "/key", { Cookie: second.cookie, "CF-Connecting-IP": "192.0.2.2" });
  assert.equal(separate.status, 200);
});

test("listening works without a counts binding and does not issue unused play receipts", async t => {
  const { env, session } = await setup(t);
  delete env.COUNTS;
  const { get } = await session();
  const key = await get("growth/light/key");
  assert.equal(key.status, 200);
  assert.ok(!key.headers.has("x-play-receipt"));
  assert.equal((await get("growth/light/0")).status, 200);
});

test("revision rollback preserves a hold and rotating the secret retires old sessions", async t => {
  const { env, session, objects } = await setup(t);
  env.PEPMUSIC_PAUSED = light.slug;
  const prior = await session();
  await writeEncryptedCatalog([light, other], {
    revision: "candidate", put: (name, bytes) => objects.set(name, bytes),
  });
  env.PEPMUSIC_REVISION = "candidate";
  assert.equal((await prior.get(other.slug + "/key")).status, 403);
  const next = await session();
  assert.equal((await next.get(light.slug + "/0")).status, 404);
  objects.delete("candidate/" + other.slug + "/0");
  assert.equal((await next.get(other.slug + "/0")).status, 404);
  env.PEPMUSIC_REVISION = "test";
  env.SESSION_SECRET = "b".repeat(64);
  for (const attempt of [prior, next]) assert.equal((await attempt.get(other.slug + "/key")).status, 403);
  const restored = await session();
  assert.deepEqual(restored.catalog.tracks.map(item => item.slug), [other.slug]);
  assert.equal((await restored.get(other.slug + "/0")).status, 200);
  for (const part of ["key", "init", "0"]) assert.equal((await restored.get(light.slug + "/" + part)).status, 404);
});

test("a count outage leaves playback up and the original receipt can be retried only once successfully", async t => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const { db, session } = await setup(t);
  const { get, play } = await session();
  const receipt = (await get(light.slug + "/key")).headers.get("x-play-receipt");
  now += 5000;
  db.exec("ALTER TABLE play_counts RENAME TO unavailable");
  assert.equal((await play(receipt)).status, 503);
  assert.equal((await get(light.slug + "/0")).status, 200);
  db.exec("ALTER TABLE unavailable RENAME TO play_counts");
  assert.equal((await play(receipt)).status, 204);
  assert.equal((await play(receipt)).status, 403);
  assert.equal(db.prepare("SELECT SUM(plays) AS n FROM play_counts").get().n, 1);
});
