import { existsSync, lstatSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

export function countFile(base) {
  if (!base || !isAbsolute(base) || /^[\\/]{2}/.test(base)) {
    throw new Error("Expected a local application data directory.");
  }
  const directory = join(realpathSync(base), "PepMusic");
  const folder = lstatSync(directory, { throwIfNoEntry: false });
  if (folder && !folder.isDirectory()) throw new Error("Invalid play count directory.");

  // Keep even a redirected LOCALAPPDATA out of checkouts and static exports.
  const project = realpathSync(join(import.meta.dirname, ".."));
  for (let path = directory; ; path = dirname(path)) {
    if (path === project || existsSync(join(path, ".git"))) {
      throw new Error("Play counts must stay outside repositories.");
    }
    if (dirname(path) === path) break;
  }
  const file = join(directory, "preview-plays.sqlite");
  const entry = lstatSync(file, { throwIfNoEntry: false });
  if (entry && (!entry.isFile() || entry.nlink !== 1)) throw new Error("Invalid play count file.");
  return file;
}

export function openPlayCounts({ localAppData = process.env.LOCALAPPDATA, now = () => new Date() } = {}) {
  const file = countFile(localAppData);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS play_counts (
        track TEXT NOT NULL,
        day TEXT NOT NULL,
        plays INTEGER NOT NULL CHECK (plays > 0),
        PRIMARY KEY (track, day)
      ) STRICT, WITHOUT ROWID
    `);
    const add = db.prepare(`
      INSERT INTO play_counts (track, day, plays) VALUES (?, ?, 1)
      ON CONFLICT (track, day) DO UPDATE SET plays = plays + 1
    `);
    return {
      increment(track) {
        if (typeof track !== "string" || track.length > 128 ||
            !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(track)) {
          throw new Error("Expected a release and track slug.");
        }
        add.run(track, now().toISOString().slice(0, 10));
      },
      close() { db.close(); },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}

function printCounts() {
  const file = countFile(process.env.LOCALAPPDATA);
  const empty = "No preview plays recorded yet.";
  if (!existsSync(file)) return console.log(empty);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const rows = db.prepare("SELECT day, track, plays FROM play_counts ORDER BY day DESC, track").all();
    if (!rows.length) return console.log(empty);
    console.log("UTC day\t\tPlays\tTrack");
    const totals = new Map();
    for (const { track, day, plays } of rows) {
      console.log(`${day}\t${plays}\t${track}`);
      totals.set(track, (totals.get(track) ?? 0) + plays);
    }
    console.log("\nTotal plays by track");
    for (const [track, plays] of totals) console.log(`${plays}\t${track}`);
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    printCounts();
  } catch {
    console.error("Could not read local preview play counts.");
    process.exitCode = 1;
  }
}
