import { randomUUID } from "node:crypto";
import {
  closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, renameSync, unlinkSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { playerSongs } from "../components/player/library.ts";
import { publicCatalog } from "../data/catalog.ts";
import { countFile } from "./play-counts.mjs";
import { renderDashboard } from "./play-dashboard-view.mjs";

const signature = "<!doctype html>\n<!-- PepMusic private play dashboard -->\n";

function readRows(file) {
  if (!existsSync(file)) return [];
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare("SELECT track, day, plays FROM play_counts ORDER BY day, track").all();
  } finally {
    db.close();
  }
}

export function snapshot(rows, now) {
  const catalog = new Map(playerSongs(publicCatalog).map(song => [song.slug, song]));
  const totals = new Map();
  const songs = new Map();
  const covers = {};
  let allTime = 0;
  for (const { track, day, plays } of rows) {
    if (typeof track !== "string" || track.length > 128 || !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(track) ||
        typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0, 10) !== day || !Number.isSafeInteger(plays) || plays <= 0 ||
        !Number.isSafeInteger(allTime + plays)) {
      throw new Error("Invalid play count record.");
    }
    if (!songs.has(track)) {
      const song = catalog.get(track);
      const [release, slug] = track.split("/");
      // Preserve historical totals if a recording leaves the public catalog.
      songs.set(track, {
        title: song?.title ?? slug, release: song?.releaseTitle ?? release,
        cover: song?.release, total: 0, days: {},
      });
      if (song?.cover && !covers[song.release]) {
        const image = readFileSync(new URL(`../public${song.cover}`, import.meta.url));
        covers[song.release] = "data:image/webp;base64," + image.toString("base64");
      }
    }
    const song = songs.get(track);
    song.days[day] = (song.days[day] ?? 0) + plays;
    song.total += plays;
    totals.set(day, (totals.get(day) ?? 0) + plays);
    allTime += plays;
  }
  return {
    at: now.toISOString(), allTime, totals: Object.fromEntries(totals), songs: Array.from(songs.values()), covers,
  };
}

function checkTarget(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isFile() || stat.nlink !== 1) throw new Error("Invalid dashboard file.");
  const fd = openSync(path, "r");
  try {
    const header = Buffer.alloc(signature.length);
    readSync(fd, header);
    if (header.toString() !== signature) throw new Error("Refusing to replace an unrelated file.");
  } finally {
    closeSync(fd);
  }
}

export function writeDashboard({ localAppData = process.env.LOCALAPPDATA, now = new Date() } = {}) {
  // Share the counter's local-path and checkout guards, without opening a writer.
  const file = countFile(localAppData);
  const directory = dirname(file);
  const target = join(directory, "play-dashboard.html");
  const report = signature + renderDashboard(snapshot(readRows(file), now));
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, `.play-dashboard-${randomUUID()}.tmp`);
  const fd = openSync(temporary, "wx", 0o600);
  try {
    try {
      writeFileSync(fd, report);
    } finally {
      closeSync(fd);
    }
    checkTarget(target);
    renameSync(temporary, target);
  } catch (error) {
    unlinkSync(temporary);
    throw error;
  }
  return target;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log("Open your private preview report", pathToFileURL(writeDashboard()).href);
  } catch {
    console.error("Could not refresh the private dashboard. Check the local PepMusic folder and play database.");
    process.exitCode = 1;
  }
}
