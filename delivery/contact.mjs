import { prepareMessage } from "../components/contact/message.ts";
import { validEmail } from "../components/contact/wording.ts";

const origin = "https://music.pepuniverse.com";
const destination = "pepmusicuniverse@gmail.com";
const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const maximumBytes = 24 * 1024;

function result(status, delivery = "not-sent") {
  const body = status === 503 ? { ok: false, delivery } : { ok: status === 200 };
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
    ...(status === 405 && { Allow: "POST" }),
  } });
}

function sameOriginRequest(headers) {
  const site = headers.get("sec-fetch-site");
  const mode = headers.get("sec-fetch-mode");
  const dest = headers.get("sec-fetch-dest");
  return headers.get("origin") === origin && !headers.has("sec-fetch-user") &&
    (!headers.has("host") || headers.get("host") === new URL(origin).host) &&
    (site === null || site === "same-origin") &&
    (mode === null || mode === "same-origin" || mode === "cors") &&
    (dest === null || dest === "empty");
}

// Count bytes while reading. Content-Length is optional on streaming requests.
async function readSubmission(request) {
  const length = request.headers.get("content-length");
  if (!request.body || (length !== null && !/^\d+$/.test(length))) return { status: 400 };
  if (Number(length) > maximumBytes) return { status: 413 };
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maximumBytes);
  let position = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (position + value.byteLength > maximumBytes) {
      await reader.cancel();
      return { status: 413 };
    }
    bytes.set(value, position);
    position += value.byteLength;
  }
  if (length !== null && Number(length) !== position) return { status: 400 };

  let body;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, position)));
  } catch {
    return { status: 400 };
  }
  if (!body || !Object.hasOwn(body, "message") || typeof body.token !== "string" || !body.token || body.token.length > 2048 ||
      /\s/.test(body.token) || Object.keys(body).length !== 2) return { status: 400 };
  const message = prepareMessage(body.message);
  return message ? { message, token: body.token } : { status: 400 };
}

async function verifyToken(verifyFetch, secret, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    // Workers supports manual redirects. Reject every redirect without
    // forwarding the verification token or secret to another location.
    const response = await verifyFetch(siteverify, {
      method: "POST", redirect: "manual", signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
    });
    if (!response.ok || response.redirected) return 503;
    const check = await response.json();
    if (check.success !== true) {
      const codes = check["error-codes"];
      if (Array.isArray(codes) && codes.some(code =>
        ["internal-error", "missing-input-secret", "invalid-input-secret"].includes(code))) return 503;
      return 403;
    }
    return check.hostname === "music.pepuniverse.com" && check.action === "contact" ? 200 : 403;
  } finally {
    clearTimeout(timer);
  }
}

async function handle(request, env, verifyFetch) {
  if (env.ENABLE_CONTACT !== "1" || request.url !== origin + "/__contact/") return result(404);
  if (request.method !== "POST") return result(405);
  if (!sameOriginRequest(request.headers)) return result(403);
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i.test(type) ||
      request.headers.has("content-encoding")) return result(415);

  const from = env.CONTACT_FROM;
  if (typeof from !== "string" || !validEmail(from) ||
      typeof env.TURNSTILE_SECRET !== "string" || !env.TURNSTILE_SECRET.trim() ||
      typeof env.MAILER?.send !== "function") return result(503);
  const key = "contact:" + (request.headers.get("cf-connecting-ip") || "unknown");
  const limit = await env.LIMITER.limit({ key });
  if (limit.success !== true) return result(limit.success === false ? 429 : 503);

  const { status, message, token } = await readSubmission(request);
  if (status) return result(status);
  const verified = await verifyToken(verifyFetch, env.TURNSTILE_SECRET, token);
  if (verified !== 200) return result(verified);

  // Once handed to the mail provider, a lost acknowledgement cannot establish
  // that the message was rejected. Don't encourage automatic resubmission.
  try {
    const accepted = await env.MAILER.send({
      from, to: destination, replyTo: message.replyTo, subject: message.subject, text: message.text,
    });
    if (typeof accepted?.messageId === "string" && accepted.messageId.trim()) return result(200);
  } catch {
    // Keep provider details out of responses and logs.
  }
  return result(503, "unknown");
}

export function createContactWorker(verifyFetch) {
  return {
    async fetch(request, env) {
      try {
        return await handle(request, env, verifyFetch);
      } catch {
        // Provider errors can include personal details. Do not echo or log them.
        return result(503);
      }
    },
  };
}

export default createContactWorker((url, options) => fetch(url, options));
