import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { protectPage } from "../scripts/static-csp.mjs";

const head = '<!DOCTYPE html><html><head><meta charSet="utf-8"/>';
const end = "</body></html>";
const meta = /<meta data-pepmusic-csp http-equiv="Content-Security-Policy" content="([^"]*)">/g;

function digest(text) {
  return "'sha256-" + createHash("sha256").update(text).digest("base64") + "'";
}

test("per-page hashes preserve inline text, cover theme and hydration, and refresh on rerun", () => {
  const theme = " if (dark && ready) setTheme('🌙'); ";
  const flight = 'self.__next_f.push([1, "&amp; onclick=example"]);';
  const markup = head + '<script src="/_next/chunk.js"></script><script>' + theme +
    '</script></head><body><script>' + flight + "\r\n</script><script>" + theme + "</script>" + end;
  const result = protectPage(markup);
  const [policy] = result.matchAll(meta);
  assert.equal(policy.index, head.length);
  assert.equal(policy[1], "script-src 'self' " + digest(theme) + " " + digest(flight + "\n") + "; script-src-attr 'none'");
  assert.equal(result.replace(meta, ""), markup);
  assert.equal(protectPage(result), result);
  const updated = protectPage(result.replace(flight, "render()"));
  assert.equal(Array.from(updated.matchAll(meta)).length, 1);
  assert.ok(updated.includes(digest("render()\n")));
  assert.ok(!updated.includes(digest(flight + "\n")));
});

test("pages without inline scripts allow only local script sources", () => {
  const markup = head + '<script src="/app.js"></script></head><body>' + end;
  const [policy] = protectPage(markup).matchAll(meta);
  assert.equal(policy[1], "script-src 'self'; script-src-attr 'none'");
});

test("unexpected markup fails the build instead of relaxing script permissions", () => {
  assert.throws(() => protectPage("<html><head></head></html>"), /charset/);
  assert.throws(() => protectPage("<script>early()</script>" + head + "</head></html>"), /before the policy/);
  assert.throws(() => protectPage(head + "</head><body><script>incomplete()"), /parse every script/);
  for (const attribute of ['onLoad="ready()"', "ONCLICK=run()"]) {
    assert.throws(() => protectPage(head + "</head><body " + attribute + ">" + end), /Inline event handler/);
  }
  for (const src of ["https://example.org/script.js", "//example.org/app.js"]) {
    assert.throws(() => protectPage(head + '<script src="' + src + '"></script></head></html>'), /local script/);
  }
});

test("every exported document enforces exactly its own script hashes before the first script", async () => {
  const root = new URL("../out/", import.meta.url);
  const files = (await readdir(root, { recursive: true })).filter(file => /\.html$/i.test(file));
  assert.ok(files.includes("index.html") && files.includes("404.html"));
  for (const file of files) {
    const html = await readFile(new URL(file.replaceAll("\\", "/"), root), "utf8");
    const policies = [...html.matchAll(meta)];
    assert.equal(policies.length, 1, file);
    const [policy] = policies;
    assert.match(html.slice(0, policy.index), /<head>\s*<meta charset="utf-8"\s*\/?>$/i, file);
    // Check actual emitted markup independently of the postprocessor's HTML parser.
    const hashes = new Set();
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      assert.ok(match.index > policy.index, file);
      if (!/\ssrc\s*=/i.test(match[1])) hashes.add(digest(match[2].replace(/\r\n?/g, "\n")));
    }
    assert.equal(policy[1], ["script-src 'self'", ...hashes].join(" ") + "; script-src-attr 'none'", file);
  }
});
