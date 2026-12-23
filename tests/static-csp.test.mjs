import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { addPrefetchAliases, protectHeaders, protectPage } from "../scripts/static-csp.mjs";

test("bare static hosting resolves nested Next payloads without overwriting conflicting paths", async t => {
  const root = await mkdtemp(join(tmpdir(), "pep-routes-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "growth", "__next.$d$slug", "$d$track");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "__PAGE__.txt"), "route");
  await writeFile(join(dir, "private.json"), "{}");
  const alias = join(root, "growth", "__next.$d$slug.$d$track.__PAGE__.txt");
  const run = async () => addPrefetchAliases(root, await readdir(root, { recursive: true }));
  assert.equal(await run(), 1);
  assert.equal(await readFile(alias, "utf8"), "route");
  assert.equal(await run(), 0);
  await writeFile(alias, "different");
  await assert.rejects(run(), /Conflicting route/);
  assert.equal(await readFile(alias, "utf8"), "different");
});

const turnstileOrigin = "https://challenges.cloudflare.com";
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
  const result = protectPage(markup, "");
  const [policy] = result.matchAll(meta);
  assert.equal(policy.index, head.length);
  assert.equal(policy[1], "script-src 'self' " + digest(theme) + " " + digest(flight + "\n") + "; script-src-attr 'none'");
  assert.equal(result.replace(meta, ""), markup);
  assert.equal(protectPage(result, ""), result);
  const updated = protectPage(result.replace(flight, "render()"), "");
  assert.equal(Array.from(updated.matchAll(meta)).length, 1);
  assert.ok(updated.includes(digest("render()\n")));
  assert.ok(!updated.includes(digest(flight + "\n")));
});

test("pages without inline scripts allow only local script sources", () => {
  const markup = head + '<script src="/app.js"></script></head><body>' + end;
  const [policy] = protectPage(markup, "").matchAll(meta);
  assert.equal(policy[1], "script-src 'self'; script-src-attr 'none'");
});

test("Turnstile is opt-in, reversible and leaves every existing script hash intact", async () => {
  const markup = head + "<script>start()</script></head><body>" + end;
  const clean = protectPage(markup, "");
  const enabled = protectPage(clean, "test-site-key");
  const [policy] = enabled.matchAll(meta);
  assert.equal(policy[1], ["script-src 'self'", digest("start()"), turnstileOrigin].join(" ") + "; script-src-attr 'none'");
  assert.equal(protectPage(enabled, "another-key"), enabled);
  assert.equal(protectPage(enabled, "  "), clean);
  assert.equal(enabled.replace(meta, ""), markup);
  assert.throws(() => protectPage(head + '<script src="' + turnstileOrigin + '/api.js"></script></head></html>', "test"), /local script/);

  const original = await readFile(new URL("../public/_headers", import.meta.url), "utf8");
  assert.ok(!original.includes(turnstileOrigin));
  const live = protectHeaders(original, "test-site-key");
  assert.equal(live, original.replace(/(script-src [^;]+|frame-src [^;]+);/g, "$1 " + turnstileOrigin + ";"));
  assert.equal(protectHeaders(live, "another-key"), live);
  assert.equal(protectHeaders(live, ""), original);
  assert.equal(protectHeaders(original, "  "), original);
  assert.throws(() => protectHeaders(original.replace("frame-src", "other"), "test"), /Missing/);
  assert.throws(() => protectHeaders(original.replace("frame-src", "script-src"), "test"), /Duplicate/);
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
  const original = await readFile(new URL("../public/_headers", import.meta.url), "utf8");
  const headers = await readFile(new URL("_headers", root), "utf8");
  const enabled = Boolean(process.env.NEXT_PUBLIC_PEPMUSIC_CONTACT_SITE_KEY?.trim());
  assert.equal(headers, enabled ? original.replace(/(script-src [^;]+|frame-src [^;]+);/g, "$1 " + turnstileOrigin + ";") : original);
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
    const sources = ["script-src 'self'", ...hashes];
    if (enabled) sources.push(turnstileOrigin);
    assert.equal(policy[1], sources.join(" ") + "; script-src-attr 'none'", file);
  }
});
