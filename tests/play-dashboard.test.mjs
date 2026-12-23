import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Script } from "node:vm";
import { openPlayCounts } from "../scripts/play-counts.mjs";
import { snapshot, writeDashboard } from "../scripts/play-dashboard.mjs";
import { renderDashboard, week } from "../scripts/play-dashboard-view.mjs";

const cli = fileURLToPath(new URL("../scripts/play-dashboard.mjs", import.meta.url));
const now = new Date("2026-12-24T05:00:00Z");

function isolated(t) {
  const localAppData = mkdtempSync(join(tmpdir(), "pepmusic-report-"));
  t.after(() => rmSync(localAppData, { recursive: true, force: true }));
  const directory = join(localAppData, "PepMusic");
  const target = join(directory, "play-dashboard.html");
  return {
    directory, target, localAppData, file: join(directory, "preview-plays.sqlite"),
    refresh: () => writeDashboard({ localAppData, now }),
    read: () => {
      const html = readFileSync(target, "utf8");
      return JSON.parse(html.match(/<script type="application\/json" id="snapshot">([^<]+)<\/script>/)[1]);
    },
  };
}

test("dashboard opens a snapshot of UTC daily and all-time totals without altering the preview database", t => {
  const { localAppData, file, target, read, refresh } = isolated(t);
  let clock = new Date("2026-12-23T18:59:59-05:00");
  const counter = openPlayCounts({ localAppData, now: () => clock });
  try {
    counter.increment("growth/hml");
    counter.increment("growth/hml");
    clock = new Date("2026-12-23T19:00:00-05:00");
    counter.increment("growth/hml");
    counter.increment("achievement/achievement");
    const before = readFileSync(file);
    const output = execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--experimental-strip-types", cli], {
      env: { ...process.env, LOCALAPPDATA: localAppData }, encoding: "utf8",
    });
    assert.equal(output.trim(), "Open your private preview report " + pathToFileURL(target).href);
    assert.deepEqual(readFileSync(file), before);
    const data = read();
    assert.equal(data.allTime, 4);
    assert.deepEqual(data.totals, { "2026-12-23": 2, "2026-12-24": 2 });
    assert.deepEqual(data.songs.map(({ title, release, total }) => [title, release, total]),
      [["HML", "Growth", 3], ["Achievement", "Achievement", 1]]);
    assert.deepEqual(data.songs[0].days, { "2026-12-23": 2, "2026-12-24": 1 });
    assert.match(data.covers.growth, /^data:image\/webp;base64,/);
    counter.increment("growth/light");
    assert.equal(read().allTime, 4);
    assert.equal(refresh(), target);
    assert.equal(read().allTime, 5);
  } finally {
    counter.close();
  }
});

test("missing and empty stores produce a useful empty report without creating any play data", t => {
  const { localAppData, file, target, read, refresh } = isolated(t);
  refresh();
  assert.ok(!existsSync(file));
  assert.deepEqual(read(), { at: now.toISOString(), allTime: 0, totals: {}, songs: [], covers: {} });
  assert.match(readFileSync(target, "utf8"), /No plays yet/);
  openPlayCounts({ localAppData }).close();
  refresh();
  assert.equal(read().allTime, 0);
});

test("rolling totals cover exactly two UTC weeks with missing days, even across a leap day", () => {
  const result = week({
    "2024-02-16": 99, "2024-02-17": 4, "2024-02-23": 1,
    "2024-02-24": 3, "2024-02-29": 2, "2024-03-01": 1, "2024-03-02": 99,
  }, "2024-03-01");
  assert.equal(result.previous, 5);
  assert.equal(result.total, 6);
  assert.deepEqual(result.days.map(item => item.plays), [3, 0, 0, 0, 0, 2, 1]);
});

test("offline report permits only its own code and styles, embeds no remote resources and escapes data", () => {
  const page = renderDashboard({ ...snapshot([], now), title: "</script><img src=x>" });
  assert.doesNotMatch(page, /<img src=x>|https?:\/\/|fetch\(|localStorage|innerHTML|unsafe-inline|preview-plays.sqlite/);
  assert.match(page, /default-src 'none'/);
  for (const tag of ["script", "style"]) {
    const source = page.match(new RegExp(`<${tag}>([\\s\\S]+?)</${tag}>`))[1];
    const digest = createHash("sha256").update(source).digest("base64");
    assert.ok(page.includes(`${tag}-src 'sha256-${digest}'`));
    if (tag === "script") {
      const fields = { snapshot: { textContent: JSON.stringify(snapshot([], now)) } };
      const document = { getElementById: id => fields[id] ??= {} };
      new Script(source).runInNewContext({ document });
      assert.match(fields.stamp.textContent, /Dec 24, 2026.*5:00 AM UTC/);
      assert.equal(fields.all.textContent, "0");
      assert.equal(fields.empty.hidden, false);
    }
  }
});

test("rejected paths and foreign or linked files stay untouched", t => {
  const { localAppData, directory, target, refresh } = isolated(t);
  assert.throws(() => writeDashboard({ localAppData: "." }), /local application data/);
  assert.throws(() => writeDashboard({ localAppData: "//server/share" }), /local application data/);
  mkdirSync(directory);
  writeFileSync(target, "owner file");
  assert.throws(refresh, /unrelated/);
  assert.equal(readFileSync(target, "utf8"), "owner file");
  assert.deepEqual(readdirSync(directory), ["play-dashboard.html"]);
  linkSync(target, join(directory, "another.html"));
  assert.throws(refresh, /Invalid dashboard file/);
  mkdirSync(join(localAppData, ".git"));
  assert.throws(refresh, /outside repositories/);
});

test("historical tracks retain totals while invalid data is rejected", () => {
  const row = { day: "2026-12-23", track: "older/song", plays: 2 };
  assert.equal(snapshot([row], now).songs[0].title, "song");
  for (const change of [{ day: "2026-02-30" }, { plays: -1 }, { track: "private/path.wav" }]) {
    assert.throws(() => snapshot([{ ...row, ...change }], now), /Invalid play count/);
  }
});
