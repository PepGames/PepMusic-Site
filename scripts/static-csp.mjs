import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import htmlParser from "next/dist/compiled/node-html-parser/index.js";

const generatedPolicy = /^<meta data-pepmusic-csp http-equiv="Content-Security-Policy" content="[^"]*">/;

// Only process trusted Next exports. Parse to inspect markup, but never reserialize:
// the exact inline text (including whitespace) must match what the browser hashes.
export function protectPage(html) {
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

  // This second policy intersects with the shared HTTP policy in public/_headers.
  // Leave frame, style and other restrictions there. Only the hashes vary by page.
  const policy = "script-src " + [...sources].join(" ") + "; script-src-attr 'none'";
  const meta = '<meta data-pepmusic-csp http-equiv="Content-Security-Policy" content="' + policy + '">';
  return html.slice(0, offset) + meta + html.slice(offset).replace(generatedPolicy, "");
}

async function protectExport(root) {
  const files = (await readdir(root, { recursive: true })).filter(file => /\.html$/i.test(file));
  if (!files.includes("index.html")) throw new Error("Missing exported home page");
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
