// All static files and both APIs enter here before any asset or database read.
// The public Worker has no preview aliases, production routes or mail bindings.
const name = "__Host-rehearsal";
const encoder = new TextEncoder();
const policy = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=31536000",
};
const empty = (status = 404) => new Response(null, { status, headers: policy });

async function checkCode(code, digest) {
  if (!/^[\w-]{32}$/.test(code) || !/^[a-f0-9]{64}$/.test(digest)) return false;
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(code));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("") === digest;
}

async function authorize(request, env, url, until) {
  const headers = new Headers(policy);
  headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  headers.set("Content-Type", "text/html; charset=utf-8");
  if (request.method === "GET") {
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1"><title>Private preview</title>
      <style>body{background:#121313;color:#f7f8f6;font:1rem system-ui;margin:18vh auto;padding:0 6vw;max-width:22rem}
      input,button{display:block;box-sizing:border-box;font:inherit;border-radius:.5rem;padding:.8rem;margin-top:.7rem;width:100%}
      input{background:#1d2823;border:1px solid #73847c;color:inherit}button{border:0;background:#7ae8a0;color:#112016;font-weight:600;cursor:pointer}</style>
      <main><h1>Private preview</h1><form method="post" action="/enter">
      <label>Access code<input name="code" type="password" required autocomplete="off" autocapitalize="none" spellcheck="false"></label>
      <button>Open preview</button></form></main></html>`, { headers });
  }
  if (request.method !== "POST" || request.headers.get("content-type") !== "application/x-www-form-urlencoded" ||
      !/^[1-9]\d?$/.test(request.headers.get("content-length") || "")) return empty(403);
  // A local launch file submits from an opaque origin. No secrets in URLs.
  if (!["null", url.origin].includes(request.headers.get("origin"))) return empty(403);
  const ip = request.headers.get("cf-connecting-ip") || "local";
  if (!(await env.LIMITER.limit({ key: "login:" + ip })).success) return empty(429);
  const code = new URLSearchParams(await request.text()).get("code") ?? "";
  if (!await checkCode(code, env.ENTRY_DIGEST)) return empty(403);
  const ttl = Math.min(43200, Math.floor((until - Date.now()) / 1000));
  headers.set("Set-Cookie", name + "=" + env.PREVIEW_SESSION + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + ttl);
  headers.set("Location", "/");
  return new Response(null, { status: 303, headers });
}

export function protect(handler) {
  return {
    async fetch(request, env) {
      try {
        const url = new URL(request.url);
        const until = Date.parse(env.REHEARSAL_END);
        if (url.protocol !== "https:" || url.origin !== env.REHEARSAL_ORIGIN ||
            !Number.isFinite(until) || Date.now() >= until ||
            !/^[a-f0-9]{64}$/.test(env.PREVIEW_SESSION) ||
            !/^[a-f0-9]{64}$/.test(env.ENTRY_DIGEST)) return empty();
        if (url.pathname === "/enter" && !url.search) return await authorize(request, env, url, until);
        const cookies = (request.headers.get("cookie") || "").split(/;\s*/);
        if (!cookies.includes(name + "=" + env.PREVIEW_SESSION)) return empty();
        if (url.pathname === "/leave") {
          return new Response(null, { status: 303, headers: { ...policy, Location: "/enter",
            "Set-Cookie": name + "=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0" } });
        }
        const response = await handler(request, env, url);
        const headers = new Headers(response.headers);
        for (const [key, value] of Object.entries(policy)) headers.set(key, value);
        return new Response(response.body, { status: response.status, headers });
      } catch {
        return empty(503);
      }
    },
  };
}
