import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import worker from "../delivery/listen.mjs";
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

async function setup(t) {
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
    COUNTS: memoryD1(db),
    AUDIO: {
      async get(key) {
        const bytes = objects.get(key);
        return bytes ? { body: new Response(bytes).body, json: async () => JSON.parse(bytes) } : null;
      },
    },
    LIMITER: { limit: async () => ({ success: true }) },
  };
  function request(path, headers = {}, body) {
    const post = path === "play";
    const req = new Request(origin + "/__listen/" + path, {
      method: post ? "POST" : "GET",
      body,
      headers: {
        "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors",
        "CF-Connecting-IP": "192.0.2.1", ...(post && { Origin: origin }), ...headers,
      },
    });
    return worker.fetch(req, env);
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
      catalog: await response.json(),
      get: path => request(path, headers),
      play: (receipt, extra, body) => request("play", { ...headers, "X-Play-Receipt": receipt, ...extra }, body),
    };
  }
  return { env, db, request, session };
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

test("the rate limit can stop a request before storage access", async t => {
  const { env, request, session } = await setup(t);
  const { get } = await session();
  const storage = t.mock.method(env.AUDIO, "get");
  env.LIMITER.limit = async () => ({ success: false });
  assert.equal((await request("catalog.json")).status, 429);
  assert.equal((await get("growth/light/key")).status, 429);
  assert.equal(storage.mock.callCount(), 0);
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
