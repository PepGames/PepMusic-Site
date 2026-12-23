import { reportPlay, watchPlayback, type Listen } from "./play-count";
import { watchBookmark } from "./bookmark";
import { audioSource, mime } from "./capabilities";

export type Recording = {
  slug: string;
  seconds: number;
  rate: number;
  bits: number;
  starts: number[];
};

export function clock(seconds: number) {
  const value = Math.round(seconds);
  return Math.floor(value / 60) + ":" + String(value % 60).padStart(2, "0");
}

// Only the active track gets a playback session. The original file is never
// served. This deters casual saving, but a listener still has access to audio.
export function openStream(audio: HTMLAudioElement, track: Recording, fail: () => void, all: boolean, listen: Listen) {
  const { Source, managed } = audioSource(window)!;
  const source = new Source();
  // Safari requires this when ManagedMediaSource has no AirPlay alternative.
  if (managed) audio.disableRemotePlayback = true;
  const url = URL.createObjectURL(source);
  const controller = new AbortController();
  const { signal } = controller;
  const markCounted = watchBookmark(audio, signal, track.slug, all, listen.counted);
  const offset = listen.offset;
  let buffer: SourceBuffer;
  let key: CryptoKey;
  let busy = false;
  let renewed = false;

  async function fetchBytes(part: string) {
    const url = "/__listen/" + track.slug + "/" + part;
    let response = await fetch(url, { cache: "no-store", signal });
    // A tab may have slept past the playback session. Refresh it once, without
    // changing the public song URL or silently retrying denied recordings.
    if (response.status === 403 && !renewed) {
      renewed = true;
      const refresh = await fetch("/__listen/catalog.json", { cache: "no-store", signal });
      if (refresh.ok) response = await fetch(url, { cache: "no-store", signal });
    }
    if (!response.ok) throw new Error("Playback unavailable");
    const receipt = part === "key" && response.headers.get("X-Play-Receipt");
    if (receipt && !signal.aborted && !listen.counted) {
      // Keep the first receipt across a retry so its age covers both parts
      // of the listen. A newly signed session requires a fresh receipt.
      if (renewed) {
        listen.playedMs = 0;
        listen.receipt = receipt;
      }
      const original = listen.receipt ??= receipt;
      watchPlayback(audio, signal, () => {
        markCounted();
        void reportPlay(original);
      }, undefined, listen);
    }
    return response.arrayBuffer();
  }

  async function append(part: string) {
    const bytes = await fetchBytes(part);
    const data = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12)
    );
    if (signal.aborted) return;
    buffer.appendBuffer(data);
  }

  function failed() {
    if (signal.aborted) return;
    controller.abort();
    fail();
  }

  function loaded(index: number) {
    const middle = (track.starts[index] + (track.starts[index + 1] ?? track.seconds)) / 2;
    const ranges = buffer.buffered;
    for (let i = 0; i < ranges.length; i++) {
      if (ranges.start(i) <= middle && middle < ranges.end(i)) return true;
    }
    return false;
  }

  // Use the player's current time on every pass so a seek during a pending
  // request does not force every intervening segment to load.
  function pump() {
    if (signal.aborted || busy || !buffer || buffer.updating || source.readyState === "closed") return;
    if (managed && "streaming" in source && !source.streaming && !audio.seeking) return;
    if (audio.paused && !audio.seeking && audio.readyState >= 2) return;
    const now = audio.readyState === 0 ? offset : audio.currentTime;
    const starts = track.starts;
    let current = 0;
    while (current + 1 < starts.length && starts[current + 1] <= now) current++;
    if (current > 3 && buffer.buffered.length && buffer.buffered.start(0) < starts[current - 3]) {
      buffer.remove(0, starts[current - 2]);
      return;
    }
    for (let i = current; i < Math.min(current + 4, starts.length); i++) {
      if (loaded(i)) continue;
      busy = true;
      append(String(i)).then(() => { busy = false; }, failed);
      return;
    }
    if (current + 4 >= starts.length && source.readyState === "open") source.endOfStream();
  }

  async function start() {
    buffer = source.addSourceBuffer(mime);
    source.duration = track.seconds;
    buffer.addEventListener("error", failed, { signal });
    buffer.addEventListener("updateend", pump, { signal });
    if (managed) buffer.addEventListener("bufferedchange", pump, { signal });
    busy = true;
    key = await crypto.subtle.importKey("raw", await fetchBytes("key"), "AES-GCM", false, ["decrypt"]);
    await append("init");
    busy = false;
  }

  source.addEventListener("sourceopen", () => { start().catch(failed); }, { once: true, signal });
  if (managed) source.addEventListener("startstreaming", pump, { signal });
  audio.addEventListener("error", failed, { signal });
  audio.addEventListener("play", pump, { signal });
  audio.addEventListener("timeupdate", pump, { signal });
  audio.addEventListener("seeking", pump, { signal });
  if (offset > 0) {
    audio.addEventListener("loadedmetadata", () => {
      audio.currentTime = offset;
    }, { signal, once: true });
  }
  audio.src = url;
  return () => {
    controller.abort();
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
  };
}
