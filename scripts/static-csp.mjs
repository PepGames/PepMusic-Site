import { createHash } from "node:crypto";
import { copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import htmlParser from "next/dist/compiled/node-html-parser/index.js";

const generatedPolicy = /^<meta data-pepmusic-csp http-equiv="Content-Security-Policy" content="[^"]*">/;
const turnstileOrigin = "https://challenges.cloudflare.com";

// Next can reach Terms without a document reload, so every entry point needs
// the same permissions. Only the explicitly enabled contact form loads the API.
export function protectHeaders(headers, siteKey = process.env.NEXT_PUBLIC_PEPMUSIC_CONTACT_SITE_KEY) {
  const expected = new Set(["script-src", "frame-src"]);
  const result = headers.replace(/^([ \t]*Content-Security-Policy:[ \t]*)(.+)$/gm, (_, prefix, policy) => {
    const directives = policy.split(";").map(directive => {
      const [name] = directive.trim().split(/\s+/);
      if (name !== "script-src" && name !== "frame-src") return directive;
      if (!expected.delete(name)) throw new Error("Duplicate HTTP CSP directive: " + name);
      const base = directive.split(" ").filter(value => value !== turnstileOrigin).join(" ");
      return siteKey?.trim() ? base + " " + turnstileOrigin : base;
    });
    return prefix + directives.join(";");
  });
  if (expected.size) throw new Error("Missing HTTP CSP directives in _headers");
  return result;
}

// Only process trusted Next exports. Parse to inspect markup, but never reserialize:
// the exact inline text (including whitespace) must match what the browser hashes.
export function protectPage(html, siteKey = process.env.NEXT_PUBLIC_PEPMUSIC_CONTACT_SITE_KEY) {
  const document = htmlParser.parse(html);
  const charset = document.querySelector("head > meta[charset]");
  if (charset?.getAttribute("charset")?.toLowerCase() !== "utf-8" ||
      !/<head\b[^>]*>\s*$/i.test(html.slice(0, charset.range[0]))) {
    throw new Error("Expected UTF-8 charset at the start of the page head");
  }
  const offset = charset.range[1];
  for (const element of document.querySelectorAll("*")) {
    const handler = Object.keys(element.attributes).find(name => /^on[a-z]/i.test(name));
    if (handler) throw new Error("Inline event handler: " + handler);
  }

  const sources = new Set(["'self'"]);
  const scripts = document.querySelectorAll("script");
  if (scripts.length !== (html.match(/<script(?=[\s/>])/gi) ?? []).length) {
    throw new Error("Could not reliably parse every script");
  }
  for (const script of scripts) {
    if (script.range[0] < offset) throw new Error("Script before the policy");
    if (script.hasAttribute("src")) {
      const src = script.getAttribute("src");
      if (!/^\/(?![\\/])/.test(src)) throw new Error("Expected a local script path");
      continue;
    }
    // The HTML tokenizer normalizes CR and CRLF before executing inline scripts.
    const text = script.rawText.replace(/\r\n?/g, "\n");
    const digest = createHash("sha256").update(text).digest("base64");
    sources.add("'sha256-" + digest + "'");
  }

  // This second policy intersects with the shared HTTP policy in out/_headers.
  // Leave frame, style and other restrictions there. Only the hashes vary by page.
  if (siteKey?.trim()) sources.add(turnstileOrigin);
  const policy = "script-src " + [...sources].join(" ") + "; script-src-attr 'none'";
  const meta = '<meta data-pepmusic-csp http-equiv="Content-Security-Policy" content="' + policy + '">';
  return html.slice(0, offset) + meta + html.slice(offset).replace(generatedPolicy, "");
}

// Some Next exports nest a route's segment files. The browser requests
// dotted names on every host, including raw static hosting without rewrites.
export async function addPrefetchAliases(root, files) {
  const existing = new Set(files);
  const aliases = new Set();
  for (const file of files) {
    const parts = file.split(sep);
    const first = parts.findIndex(part => part.startsWith("__next."));
    if (first < 0 || first === parts.length - 1 || !file.endsWith(".txt")) continue;
    const alias = join(...parts.slice(0, first), parts.slice(first).join("."));
    if (existing.has(alias) || aliases.has(alias)) {
      if (!(await readFile(join(root, file))).equals(await readFile(join(root, alias)))) {
        throw new Error("Conflicting route payload: " + alias);
      }
      continue;
    }
    await copyFile(join(root, file), join(root, alias));
    aliases.add(alias);
  }
  return aliases.size;
}

async function protectExport(root) {
  const paths = await readdir(root, { recursive: true });
  const files = paths.filter(file => /\.html$/i.test(file));
  if (!files.includes("index.html")) throw new Error("Missing exported home page");
  const aliases = await addPrefetchAliases(root, paths);
  if (aliases) console.log("Added " + aliases + " static navigation aliases.");
  const path = join(root, "_headers");
  const headers = await readFile(path, "utf8");
  const protectedHeaders = protectHeaders(headers);
  if (protectedHeaders !== headers) await writeFile(path, protectedHeaders);
  for (const file of files) {
    const path = join(root, file);
    try {
      const html = await readFile(path, "utf8");
      const protectedPage = protectPage(html);
      if (protectedPage !== html) await writeFile(path, protectedPage);
    } catch (cause) {
      throw new Error("Failed to protect " + file, { cause });
    }
  }
  console.log("Applied per-page script policies to " + files.length + " HTML files.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await protectExport(fileURLToPath(new URL("../out/", import.meta.url)));
}
