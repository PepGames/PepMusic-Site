import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { prepareMessage } from "../components/contact/message.ts";
import { statements } from "../components/contact/wording.ts";
import { publicCatalog } from "../data/catalog.ts";
import { playerSongs, shareUrl } from "../components/player/library.ts";

const general = { kind: "general", email: "listener+contact@example.org", description: "Hello." };
const rights = {
  ...general, kind: "takedown", name: "Test Author", owner: "Myself", song: "growth/hml",
  work: "An original composition.", signature: "Test Author", goodFaith: true, authority: true, documents: true,
};

test("one catalog choice resolves to its official page, including May and the singles", () => {
  const songs = playerSongs(publicCatalog);
  assert.equal(songs.length, 44);
  for (const song of songs) {
    const prepared = prepareMessage({ ...rights, song: song.slug });
    assert.ok(prepared.subject.includes(song.title));
    assert.ok(prepared.text.includes(shareUrl(song)));
    for (const statement of Object.values(statements)) assert.ok(prepared.text.includes(statement));
    assert.match(prepared.text, /valid legal documentation/);
  }
  for (const song of ["other", "multiple", "unpublished/example", ["growth/hml"], null, "growth/hml\n"]) {
    assert.equal(prepareMessage({ ...rights, song }), null);
  }
});

test("Other Material requires a PepMusic link, with no server lookup", () => {
  const other = { ...rights, song: "other" };
  const page = "https://music.pepuniverse.com/videos/";
  assert.ok(prepareMessage({ ...other, page }).text.includes(page));
  for (const bad of [
    "", "test", "https://example.org/", "https://user@music.pepuniverse.com/", "http://music.pepuniverse.com",
    "blob:https://music.pepuniverse.com/example", page + " https://example.org/", "https:music.pepuniverse.com",
  ]) {
    assert.equal(prepareMessage({ ...other, page: bad }), null);
  }
  assert.equal(prepareMessage({ ...rights, page }), null);
});

test("each required field and declaration is checked by the server, independently of the UI", () => {
  for (const field of Object.keys(rights)) {
    const copy = { ...rights };
    delete copy[field];
    assert.equal(prepareMessage(copy), null, field);
  }
  for (const field of Object.keys(statements)) {
    for (const invalid of [false, 1, "true", "on", null, []]) {
      assert.equal(prepareMessage({ ...rights, [field]: invalid }), null);
    }
  }
  for (const name of ["name", "owner", "work", "signature", "description"]) {
    assert.equal(prepareMessage({ ...rights, [name]: "   " }), null);
  }
});

test("no alternate destination, mail fields, structured data, controls or extra inputs", () => {
  for (const field of ["to", "subject", "headers", "cc", "bcc", "html", "attachment", "file", "replyTo", "documents", "__proto__"]) {
    assert.equal(prepareMessage({ ...general, [field]: "value" }), null, field);
  }
  for (const email of ["invalid", "a@example.org, b@example.org", "a@example.org\r\nBcc: b@example.org", "a@b", ".a@example.org"]) {
    assert.equal(prepareMessage({ ...general, email }), null);
  }
  for (const description of ["", "   ", "a".repeat(3001), 12, {}, ["a"], "Hello\u0000", "Hello\u202e"]) {
    assert.equal(prepareMessage({ ...general, description }), null);
  }
  const input = "My playlist labels it <em>Light</em>.\nMy query is SELECT title FROM songs ORDER BY title.";
  const output = prepareMessage({ ...general, description: input });
  assert.deepEqual(Object.keys(output).sort(), ["replyTo", "subject", "text"]);
  assert.ok(output.text.endsWith(input));
});

test("the public export has no inbox address, server bindings or upload fields", async () => {
  const root = new URL("../out/", import.meta.url);
  for (const file of await readdir(root, { recursive: true })) {
    if (!/\.(js|html|txt|json|xml)$/i.test(file)) continue;
    const text = await readFile(new URL(file.replaceAll("\\", "/"), root), "utf8");
    assert.ok(!/pepmusicuniverse@gmail|CONTACT_FROM|TURNSTILE_SECRET|type="file"/i.test(text), file);
  }
});
