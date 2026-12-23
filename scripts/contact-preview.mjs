const limit = 24 * 1024;
const json = /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i;

function reply(req, res, status, preview) {
  if (!req.complete) res.setHeader("Connection", "close");
  res.writeHead(status, {
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  res.end(JSON.stringify(preview ? { ok: true, preview } : { ok: false }));
}

function sameOrigin(req, endpoint) {
  const h = req.headers;
  return req.socket.localAddress === "127.0.0.1" && req.socket.remoteAddress === "127.0.0.1" &&
    req.headersDistinct.host?.length === 1 && h.host === endpoint.host &&
    h.origin === endpoint.origin &&
    (h["sec-fetch-site"] === undefined || h["sec-fetch-site"] === "same-origin") &&
    (h["sec-fetch-mode"] === undefined || ["cors", "same-origin"].includes(h["sec-fetch-mode"])) &&
    (h["sec-fetch-dest"] === undefined || h["sec-fetch-dest"] === "empty") &&
    h["sec-fetch-user"] === undefined;
}

// A single budget for the local process. No per-user keys or message history.
export function createContactPreview(endpoint, prepareMessage, now = () => performance.now()) {
  if (endpoint.hostname !== "127.0.0.1" || endpoint.protocol !== "http:") throw new Error("Loopback only");
  const windowMs = 60_000;
  let remaining = 20;
  let reset = now() + windowMs;

  return async (req, res) => {
    if (req.url !== "/__contact/") return reply(req, res, 404);
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return reply(req, res, 405);
    }
    if (!sameOrigin(req, endpoint)) return reply(req, res, 403);

    const time = now();
    if (time >= reset) {
      remaining = 20;
      reset = time + windowMs;
    }
    if (!remaining) {
      res.setHeader("Retry-After", String(Math.ceil((reset - time) / 1000)));
      return reply(req, res, 429);
    }
    remaining--;

    if (req.headersDistinct["content-type"]?.length !== 1 || !json.test(req.headers["content-type"]) ||
        req.headers["content-encoding"] !== undefined) return reply(req, res, 415);
    if (Number(req.headers["content-length"]) > limit) return reply(req, res, 413);

    try {
      const chunks = [];
      let size = 0;
      // Preserve the socket long enough to send 413 on oversize chunked input.
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > limit) return reply(req, res, 413);
        chunks.push(chunk);
      }
      const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)));
      if (!data || !Object.hasOwn(data, "message") ||
          (Object.hasOwn(data, "token") && data.token !== "") ||
          Object.keys(data).some(key => key !== "message" && key !== "token")) return reply(req, res, 400);
      const preview = prepareMessage(data.message);
      if (!preview) return reply(req, res, 400);
      const { subject, text, replyTo } = preview;
      return reply(req, res, 200, { subject, text, replyTo });
    } catch {
      if (!res.destroyed && !res.headersSent) return reply(req, res, 400);
    }
  };
}
