// Server only. Build the subject, declarations and canonical links here.
// The browser controls neither the mailbox nor any mail headers.
import { publicCatalog } from "../../data/catalog.ts";
import { playerSongs, shareUrl } from "../player/library.ts";
import { limits, statements, validEmail, validPage } from "./wording.ts";

const recordings = new Map(playerSongs(publicCatalog).map(song => [song.slug, song]));
const general = ["kind", "email", "description"];
const rights = [...general, "name", "owner", "work", "song", "signature", ...Object.keys(statements)];

function readText(value: unknown, max: number, lines = false) {
  if (typeof value !== "string" || value.length > max) return "";
  const normalized = value.replace(/\r\n?/g, "\n");
  if ((!lines && /[\n\t\u2028\u2029]/u.test(normalized)) ||
      /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(normalized.replace(/[\n\t]/g, ""))) return "";
  return normalized.trim();
}

export function prepareMessage(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const removal = raw.kind === "takedown";
  if (!removal && raw.kind !== "general") return null;
  const allowed = !removal ? general : raw.song === "other" ? [...rights, "page"] : rights;
  if (Object.keys(raw).some(key => !allowed.includes(key))) return null;
  const replyTo = readText(raw.email, limits.email);
  const message = readText(raw.description, limits.description, true);
  if (!message || !validEmail(replyTo)) return null;
  if (!removal) return {
    replyTo, subject: "PepMusic · General contact",
    text: ["General contact", "Reply email — " + replyTo, message].join("\n\n"),
  };

  if (Object.keys(statements).some(field => raw[field] !== true)) return null;
  const name = readText(raw.name, limits.name);
  const owner = readText(raw.owner, limits.owner);
  const work = readText(raw.work, limits.work, true);
  const signature = readText(raw.signature, limits.signature);
  if (!name || !owner || !work || !signature || typeof raw.song !== "string") return null;
  const song = recordings.get(raw.song);
  const page = song ? shareUrl(song) : readText(raw.page, limits.page);
  if (!song && (raw.song !== "other" || !validPage(page))) return null;
  const title = song ? song.title + (song.single ? "" : " (" + song.releaseTitle + ")") : "Other Material";
  return {
    replyTo, subject: "PepMusic · Takedown request · " + title,
    text: [
      "Takedown request — " + title, page,
      "Name — " + name, "Reply email — " + replyTo, "Representing — " + owner,
      "Original work and rights\n" + work, "Reason for removal\n" + message,
      ...Object.values(statements), "Electronic signature — " + signature,
    ].join("\n\n"),
  };
}
