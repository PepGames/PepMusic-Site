// Private rehearsal only. The deployment generates this exact file inventory
// from the clean static export. It contains no mailer or production resources.
import { createListener } from "./listen.mjs";
import { previewContact } from "./rehearsal-contact.mjs";
import { protect } from "./rehearsal-gate.mjs";

export function rehearsal(files, policy) {
  const paths = new Set(files);
  return protect(async (request, env, url) => {
    const origin = env.REHEARSAL_ORIGIN;
    if (url.pathname.startsWith("/__listen/")) {
      return createListener(origin).fetch(request, env);
    }
    if (url.pathname.startsWith("/__contact/")) {
      const key = "form:" + (request.headers.get("cf-connecting-ip") || "local");
      if (!(await env.LIMITER.limit({ key })).success) return new Response(null, { status: 429 });
      return previewContact(request, origin);
    }
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
    const file = url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname;
    if (!paths.has(file)) {
      if (paths.has(file + "/index.html")) {
        return new Response(null, { status: 308, headers: { Location: url.origin + file + "/" + url.search } });
      }
      return new Response(null, { status: 404 });
    }
    // Never pass the visitor's headers, credentials or query to the asset store.
    const asset = await env.ASSETS.fetch(origin + file, { method: request.method });
    if (asset.status !== 200) return new Response(null, { status: 404 });
    const headers = new Headers(asset.headers);
    headers.set("Content-Security-Policy", policy);
    return new Response(asset.body, { headers });
  });
}
