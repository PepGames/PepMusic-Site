// Local playback preview only. Reload the server after rebuilding the static export.
import { randomBytes, createCipheriv } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, isAbsolute, join, relative, sep } from "node:path";
import { growth } from "../data/catalog.ts";
import { packGrowth } from "./pack-growth.mjs";
import { openPlayCounts } from "./play-counts.mjs";
import { playReceipts } from "./play-receipts.mjs";

const root = realpathSync(join(import.meta.dirname, ".."));
const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid preview PORT.");
const host = "127.0.0.1";
const endpoint = new URL(`http://${host}:${port}`);
const cookie = `pepPreview${port}=${randomBytes(32).toString("base64url")}`;
const binary = "application/octet-stream";

function privateFile(path, extension) {
  const local = (p) => typeof p === "string" && isAbsolute(p) && !/^[\\/]{2}/.test(p);
  if (!local(path)) throw new Error("Expected an absolute local path.");
  const file = realpathSync(path);
  const fromRoot = relative(root, file);
  if (!local(file) || (!isAbsolute(fromRoot) && !fromRoot.startsWith(".." + sep)) ||
      extname(file).toLowerCase() !== extension || !statSync(file).isFile()) {
    throw new Error("Expected a private file outside the repository.");
  }
  return file;
}

function readSources() {
  const localConfig = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "PepMusic", "growth-sources.json");
  const manifest = privateFile(process.env.PEPMUSIC_SOURCES || localConfig, ".json");
  const entries = JSON.parse(readFileSync(manifest, "utf8").replace(/^\uFEFF/, ""));
  if (!Array.isArray(entries) || entries.length !== 10 || entries.length !== growth.tracks.length) throw new Error("Invalid track count.");
  return entries.map(({ slug, path }, index) => {
    if (slug !== growth.tracks[index].slug) throw new Error("Invalid track order.");
    return { slug, path: privateFile(path, ".wav") };
  });
}

// WebCrypto expects the tag after the ciphertext. Each fragment has its own IV.
function encrypt(key, bytes) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  return Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
}

async function prepareAudio() {
  const audio = new Map();
  const tracks = [];
  for (const { slug, seconds, rate, bits, starts, init, chunks } of await packGrowth(readSources())) {
    const path = `/__listen/${slug}/`;
    const key = randomBytes(32);
    audio.set(path + "key", key);
    audio.set(path + "init", encrypt(key, init));
    chunks.forEach((bytes, i) => audio.set(path + i, encrypt(key, bytes)));
    tracks.push({ slug, seconds, rate, bits, starts });
  }
  audio.set("/__listen/growth.json", Buffer.from(JSON.stringify({ tracks })));
  return audio;
}

const types = new Map(Object.entries({
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".txt": "text/x-component", ".xml": "application/xml", ".json": "application/json",
  ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2",
}));

// Snapshot the small export. Requests never become host filesystem paths.
function loadExport() {
  const out = join(root, "out");
  const pages = new Map();
  function walk(folder, prefix) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const file = join(folder, entry.name);
      const url = prefix + entry.name;
      if (entry.isDirectory()) {
        walk(file, url + "/");
      } else if (entry.isFile() && types.has(extname(entry.name))) {
        const type = url === "/robots.txt" ? "text/plain" : types.get(extname(entry.name));
        const asset = { type, data: readFileSync(file) };
        pages.set(url, asset);
        // The Windows export nests route segments, while the Next router
        // prefetches them under a single dot-separated filename.
        const rsc = url.indexOf("/__next.");
        if (rsc !== -1 && type === "text/x-component") {
          pages.set(url.slice(0, rsc + 1) + url.slice(rsc + 1).replaceAll("/", "."), asset);
        }
        if (entry.name === "index.html") pages.set(prefix, asset);
      }
    }
  }
  if (!lstatSync(out).isDirectory()) throw new Error("Missing static export.");
  walk(out, "/");
  if (!pages.has("/growth/")) throw new Error("Missing Growth page.");
  return pages;
}

function preview(pages, audio, receipts) {
  return (req, res) => {
    const { host: authority, origin: source, cookie: cookies, "sec-fetch-site": site } = req.headers;
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
    const navigation = req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document";
    if (authority !== endpoint.host || (source && source !== endpoint.origin) ||
        (site && site !== "same-origin" && site !== "none" && !navigation)) {
      return res.writeHead(403).end();
    }
    let path;
    try {
      path = decodeURIComponent(req.url.split("?")[0]);
    } catch {
      return res.writeHead(400).end();
    }
    const listen = path.startsWith("/__listen/");
    if (path === "/__listen/play") {
      if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
      if (source !== endpoint.origin || navigation || !cookies?.split(/;\s*/).includes(cookie)) {
        return res.writeHead(403).end();
      }
      if (req.headers["transfer-encoding"] || Number(req.headers["content-length"] ?? 0) !== 0) {
        return res.writeHead(400).end();
      }
      if (!receipts) return res.writeHead(503).end();
      try {
        const counted = receipts.accept(req.headers["x-play-receipt"]);
        return res.writeHead(counted ? 204 : 403).end();
      } catch {
        return res.writeHead(503).end();
      }
    }
    if (req.method !== "GET" && (listen || req.method !== "HEAD")) {
      return res.writeHead(405, { Allow: listen ? "GET" : "GET, HEAD" }).end();
    }
    if (listen) {
      if (navigation || !cookies?.split(/;\s*/).includes(cookie)) return res.writeHead(403).end();
      const bytes = audio.get(path);
      if (!bytes) return res.writeHead(404).end();
      if (receipts && path.endsWith("/key")) {
        res.setHeader("X-Play-Receipt", receipts.issue("growth/" + path.split("/")[2]));
      }
      return res.writeHead(200, {
        "Content-Type": path.endsWith(".json") ? "application/json" : binary,
        "Content-Length": bytes.length,
      }).end(bytes);
    }
    if (pages.has(path + "/")) return res.writeHead(308, { Location: path + "/" }).end();
    const asset = pages.get(path);
    if (!asset) return res.writeHead(404).end();
    if (asset.type === "text/html") {
      res.setHeader("Set-Cookie", cookie + "; Path=/__listen/; HttpOnly; SameSite=Strict");
    }
    res.writeHead(200, { "Content-Type": asset.type, "Content-Length": asset.data.length }).end(asset.data);
  };
}

try {
  const pages = loadExport();
  const audio = await prepareAudio();
  let counts;
  try {
    counts = openPlayCounts();
  } catch {
    console.warn("Private preview counts unavailable. Check the local PepMusic data folder.");
  }
  const server = createServer(preview(pages, audio, counts && playReceipts(counts)));
  server.on("close", () => counts?.close());
  server.on("error", (error) => {
    console.error("Cannot start loopback preview.", error.code);
    process.exitCode = 1;
  });
  server.listen(port, host, () => console.log(`Growth preview ready at ${endpoint.origin}/growth/`));
} catch {
  console.error("Check PORT, the out/ build, PEPMUSIC_SOURCES and the local WAV files in catalog order.");
  process.exitCode = 1;
}
