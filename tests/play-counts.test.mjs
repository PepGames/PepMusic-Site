import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { openPlayCounts } from "../scripts/play-counts.mjs";

const cli = fileURLToPath(new URL("../scripts/play-counts.mjs", import.meta.url));

function isolated(t) {
  const localAppData = mkdtempSync(join(tmpdir(), "pepmusic-counts-"));
  t.after(() => rmSync(localAppData, { recursive: true, force: true }));
  return {
    localAppData,
    file: join(localAppData, "PepMusic", "preview-plays.sqlite"),
    report: () => execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", cli], {
      env: { ...process.env, LOCALAPPDATA: localAppData }, encoding: "utf8",
    }),
  };
}

test("play counts survive restart and store only daily totals per track in UTC", (t) => {
  const { localAppData, file, report } = isolated(t);
  let clock = new Date("2026-12-23T18:59:59-05:00");
  const options = { localAppData, now: () => clock };
  const first = openPlayCounts(options);
  first.increment("growth/light");
  first.increment("growth/light");
  first.increment("growth/hml");
  first.close();

  const reopened = openPlayCounts(options);
  reopened.increment("growth/light");
  clock = new Date("2026-12-23T19:00:00-05:00");
  reopened.increment("growth/light");
  assert.throws(() => reopened.increment("growth/light?visitor=1"), /slug/);
  reopened.close();

  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.deepEqual(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all()
      .map(row => row.name), ["play_counts"]);
    assert.deepEqual(db.prepare("PRAGMA table_info(play_counts)").all()
      .map(row => row.name), ["track", "day", "plays"]);
    assert.deepEqual(db.prepare("SELECT * FROM play_counts ORDER BY day, track").all()
      .map(row => ({ ...row })), [
      { track: "growth/hml", day: "2026-12-23", plays: 1 },
      { track: "growth/light", day: "2026-12-23", plays: 3 },
      { track: "growth/light", day: "2026-12-24", plays: 1 },
    ]);
  } finally {
    db.close();
  }
  const before = readFileSync(file);
  const output = report();
  assert.match(output, /2026-12-23\s+3\s+growth\/light/);
  assert.match(output, /^4\s+growth\/light$/m);
  assert.deepEqual(readFileSync(file), before);
});

test("the CLI handles missing and empty databases without creating a store", (t) => {
  const { localAppData, file, report } = isolated(t);
  assert.match(report(), /No preview plays/);
  assert.equal(existsSync(file), false);
  openPlayCounts({ localAppData }).close();
  assert.match(report(), /No preview plays/);
});

test("a play count database cannot be created in a checkout", (t) => {
  const { localAppData, file } = isolated(t);
  mkdirSync(join(localAppData, ".git"));
  assert.throws(() => openPlayCounts({ localAppData }), /outside repositories/);
  assert.equal(existsSync(file), false);
});
