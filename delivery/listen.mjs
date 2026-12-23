// Standalone Worker for the music host's /__listen/ route only. No public R2
// URLs, redirects, credentials in links or endpoints for querying play counts.
import { playThresholdMs } from "../components/player/play-count.ts";
import { recordingIndex, selectRecordings } from "./release.mjs";

const root = "/__listen/";
const cookie = "__Host-pepListen";
const lifetime = 6 * 60 * 60 * 1000;
const encode = new TextEncoder();
// A revision is immutable. Cache only parsed metadata, never request-bound
// streams or promises. Reapply current approvals and pauses on every request.
const indexes = new WeakMap();

async function packageIndex(bucket, revision) {
  const cached = indexes.get(bucket);
  if (cached?.revision === revision) return cached.index;
  const object = await bucket.get(revision + "/catalog.json");
  if (!object) throw new Error("Missing audio catalog");
  const index = recordingIndex(await object.json());
  indexes.set(bucket, { revision, index });
  return index;
}

function response(status, body = null, extra = {}) {
  return new Response(body, { status, headers: {
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
    ...extra,
  } });
}

async function signer(secret, revision, site) {
  if (typeof secret !== "string" || !/^[a-f0-9]{64}$/i.test(secret)) throw new Error("Missing session secret");
  const key = await crypto.subtle.importKey("raw", encode.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  // Bind sessions and receipts to one host even if two environments happen
  // to use the same revision and signing secret.
  const input = (context, value) => encode.encode([site, revision, context, value].join(":"));
  return {
    async sign(context, value) {
      const mac = await crypto.subtle.sign("HMAC", key, input(context, value));
      return value + "." + btoa(String.fromCharCode(...new Uint8Array(mac)));
    },
    async verify(context, token) {
      if (!token || token.length > 256) return;
      const index = token.lastIndexOf(".");
      const signature = token.slice(index + 1);
      if (index < 1 || !/^[A-Za-z0-9+/]{43}=$/.test(signature)) return;
      const value = token.slice(0, index);
      const mac = Uint8Array.from(atob(signature), char => char.charCodeAt(0));
      if (await crypto.subtle.verify("HMAC", key, mac, input(context, value))) return value;
    },
  };
}

async function report(request, db, auth, session, now, visible) {
  // workerd can expose a zero-length POST as an empty stream. Require a
  // header-only report without assuming the stream itself is null.
  if ((request.headers.get("content-length") ?? "0") !== "0" ||
      (request.body && !(await request.body.getReader().read()).done)) return response(403);
  const receipt = await auth.verify("play:" + session, request.headers.get("x-play-receipt"));
  if (!receipt) return response(403);
  const [track, stamp, nonce] = receipt.split(".");
  const issued = Number(stamp);
  if (!visible.has(track)) return response(404);
  if (!nonce || !Number.isSafeInteger(issued) ||
      now - issued < playThresholdMs || now - issued >= lifetime) return response(403);

  // D1 rolls the whole batch back on a duplicate nonce, including concurrent retries.
  try {
    await db.batch([
      db.prepare("INSERT INTO spent_receipts (nonce, expires) VALUES (?, ?)").bind(nonce, issued + lifetime),
      db.prepare("INSERT INTO play_counts (track, day, plays) VALUES (?, ?, 1) " +
        "ON CONFLICT(track, day) DO UPDATE SET plays = plays + 1").bind(track, new Date(now).toISOString().slice(0, 10)),
      // Keep the first listen after a quiet period from paying for an entire
      // backlog of expired rows. A duplicate aborts before any cleanup.
      db.prepare("DELETE FROM spent_receipts WHERE nonce IN " +
        "(SELECT nonce FROM spent_receipts WHERE expires <= ? ORDER BY expires LIMIT 64)").bind(now),
    ]);
    return response(204);
  } catch (error) {
    return response(/UNIQUE constraint failed: spent_receipts\.nonce/i.test(error.message) ? 403 : 503);
  }
}

async function serve(request, env, site) {
  const url = new URL(request.url);
  if (env.PEPMUSIC_ENABLED !== "1" || !url.pathname.startsWith(root) || url.search) return response(404);
  const headers = request.headers;
  const requireOrigin = request.method === "POST" || headers.has("origin");
  if (url.origin !== site || (requireOrigin && headers.get("origin") !== site) ||
      headers.get("sec-fetch-site") !== "same-origin" || headers.get("sec-fetch-dest") !== "empty" ||
      !["same-origin", "cors"].includes(headers.get("sec-fetch-mode")) || headers.has("range")) return response(403);

  const path = url.pathname.slice(root.length);
  if (request.method !== (path === "play" ? "POST" : "GET")) return response(405);
  const revision = env.PEPMUSIC_REVISION;
  if (typeof revision !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(revision)) return response(503);

  const now = Date.now();
  const auth = await signer(env.SESSION_SECRET, revision, site);
  const token = headers.get("cookie")?.split(/;\s*/).find(pair => pair.startsWith(cookie + "="))?.slice(cookie.length + 1);
  const session = await auth.verify("session", token);
  const elapsed = now - Number(session?.split(".")[0]);
  const valid = session && elapsed >= 0 && elapsed < lifetime;
  const catalog = path === "catalog.json";
  if (!valid && !catalog) return response(403);

  // The rate binding uses transient keys. Never put addresses into the plays DB.
  const source = headers.get("cf-connecting-ip") ?? "unknown";
  const group = catalog ? "catalog:" + source : "stream:" + session;
  if (!(await env.LIMITER.limit({ key: group })).success) return response(429);
  const index = await packageIndex(env.AUDIO, revision);
  const visible = selectRecordings(index, env.PEPMUSIC_APPROVED, env.PEPMUSIC_PAUSED);
  if (path === "play") return report(request, env.COUNTS, auth, session, now, visible);

  if (catalog) {
    const result = { "Content-Type": "application/json" };
    if (!valid) {
      const value = await auth.sign("session", now + "." + crypto.randomUUID());
      result["Set-Cookie"] = cookie + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Strict";
    }
    return response(200, JSON.stringify({ tracks: [...visible.values()] }), result);
  }

  const match = /^([a-z0-9-]+\/[a-z0-9-]+)\/(key|init|0|[1-9]\d{0,4})$/.exec(path);
  if (!match || !visible.has(match[1])) return response(404);
  if (match[2] !== "key" && match[2] !== "init" &&
      Number(match[2]) >= visible.get(match[1]).starts.length) return response(404);
  // Starting a fresh session must not reset the source's key and play receipt
  // budget. Keep the regular audio fragments on the per-session limit.
  if (match[2] === "key" && !(await env.LIMITER.limit({ key: "key:" + source })).success) return response(429);
  const object = await env.AUDIO.get(revision + "/" + path);
  if (!object) return response(404);
  const extra = { "Content-Type": "application/octet-stream" };
  if (match[2] === "key" && env.COUNTS) {
    extra["X-Play-Receipt"] = await auth.sign("play:" + session, [match[1], now, crypto.randomUUID()].join("."));
  }
  return response(200, object.body, extra);
}

// Set once from trusted configuration. Never derive the origin from a request.
export function createListener(origin) {
  const url = new URL(origin);
  if (url.protocol !== "https:" || url.origin !== origin || url.port || url.hostname.length > 253 ||
      url.hostname.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    throw new TypeError("Expected one exact HTTPS origin");
  }
  return {
    async fetch(request, env) {
      try { return await serve(request, env, origin); }
      catch { return response(503); }
    },
  };
}

export default createListener("https://music.pepuniverse.com");
