import type { Track } from "./library";

const key = "pepmusic:resume:v1";
type Bookmark = {
  slug: string;
  offset: number;
  all: boolean;
  counted: boolean;
};
export type SavedSong = Omit<Bookmark, "slug"> & { track: Track };

export function saveBookmark(value: Bookmark | null, storage?: Storage) {
  try {
    const local = storage ?? window.localStorage;
    if (value) local.setItem(key, JSON.stringify(value));
    else local.removeItem(key);
  } catch { /* Playback also works with storage blocked or full. */ }
}

export function readBookmark(tracks: Track[], storage?: Storage): SavedSong | null {
  try {
    const raw = (storage ?? window.localStorage).getItem(key);
    if (raw === null) return null;
    const { slug, offset, all, counted } = JSON.parse(raw);
    const track = tracks.find(song => song.slug === slug);
    if (track && Number.isFinite(offset) && offset > 0 && offset < track.seconds &&
        typeof all === "boolean" && typeof counted === "boolean") {
      return { track, offset, all, counted };
    }
  } catch { /* A stale or unreadable entry cannot block a new stream. */ }
  saveBookmark(null, storage);
  return null;
}

// Only the latest position lives on this device. Preserve a qualified play
// across a reload without saving any credentials or playback receipts.
export function watchBookmark(audio: HTMLAudioElement, signal: AbortSignal, slug: string, all: boolean, counted: boolean) {
  let started = false;
  let last = 0;
  function save() {
    if (!started || audio.seeking || signal.aborted) return;
    last = audio.currentTime;
    saveBookmark(audio.ended || last <= 0 ? null : { slug, offset: last, all, counted });
  }
  audio.addEventListener("playing", () => { started = true; }, { signal });
  audio.addEventListener("timeupdate", () => {
    if (Math.abs(audio.currentTime - last) >= 4) save();
  }, { signal });
  for (const event of ["pause", "seeked", "ended"]) audio.addEventListener(event, save, { signal });
  window.addEventListener("pagehide", save, { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save();
  }, { signal });
  return () => {
    counted = true;
    save();
  };
}
