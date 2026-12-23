import { prepareMessage } from "../components/contact/message.ts";

const limit = 24 * 1024;
const json = /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i;

function reply(status, preview) {
  return Response.json(preview ? { ok: true, preview } : { ok: false }, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
      ...(status === 405 && { Allow: "POST" }),
    },
  });
}

function sameOrigin(headers, url) {
  const site = headers.get("sec-fetch-site");
  const mode = headers.get("sec-fetch-mode");
  const dest = headers.get("sec-fetch-dest");
  return headers.get("origin") === url.origin &&
    (!headers.has("host") || headers.get("host") === url.host) &&
    (site === null || site === "same-origin") &&
    (mode === null || mode === "cors" || mode === "same-origin") &&
    (dest === null || dest === "empty") && !headers.has("sec-fetch-user");
}

// The rehearsal Worker authenticates the request first. This endpoint has no
// delivery bindings and never verifies tokens, persists drafts or sends mail.
export async function previewContact(request, origin) {
  const url = new URL(request.url);
  if (url.protocol !== "https:" || url.origin !== origin || request.url !== origin + "/__contact/") return reply(404);
  if (request.method !== "POST") return reply(405);
  const { headers } = request;
  if (!sameOrigin(headers, url)) return reply(403);
  if (!json.test(headers.get("content-type") ?? "") || headers.has("content-encoding")) return reply(415);

  const length = headers.get("content-length");
  if (length !== null && !/^\d+$/.test(length)) return reply(400);
  if (Number(length) > limit) return reply(413);
  if (!request.body) return reply(400);
  try {
    // Bound chunked requests too, before parsing or decoding any visitor text.
    const reader = request.body.getReader();
    const bytes = new Uint8Array(limit);
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > limit) {
        await reader.cancel();
        return reply(413);
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    if (length !== null && Number(length) !== size) return reply(400);

    const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
    if (!data || !Object.hasOwn(data, "message") ||
        (Object.hasOwn(data, "token") && data.token !== "") ||
        Object.keys(data).some(key => key !== "message" && key !== "token")) return reply(400);
    const preview = prepareMessage(data.message);
    if (!preview) return reply(400);
    const { subject, text, replyTo } = preview;
    return reply(200, { subject, text, replyTo });
  } catch {
    return reply(400);
  }
}
