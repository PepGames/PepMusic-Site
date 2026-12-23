import { reportPlay, watchPlayback, type Listen } from "./play-count.ts";
import { watchBookmark } from "./bookmark.ts";
import { audioSource } from "./capabilities.ts";
import { requestPart } from "./request.ts";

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
export function openStream(audio: HTMLAudioElement, track: Recording, fail: (reason: string) => void, all: boolean, listen: Listen) {
  const { Source, managed, mime } = audioSource(window)!;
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
  let constrained = false;
  let pending: { index: number; data: ArrayBuffer; blockedAt?: number } | undefined;
  let stage = "Audio";

  async function fetchBytes(part: string) {
    const url = "/__listen/" + track.slug + "/" + part;
    stage = "Connection";
    let response = await requestPart(url, signal);
    // A tab may have slept past the playback session. Refresh it once, without
    // changing the public song URL or silently retrying denied recordings.
    if (response.status === 403 && !renewed) {
      renewed = true;
      const refresh = await requestPart("/__listen/catalog.json", signal);
      if (refresh.status === 200) response = await requestPart(url, signal);
    }
    if (response.status !== 200) {
      stage = "Server " + response.status;
      throw new Error("Playback unavailable");
    }
    const receipt = part === "key" && response.receipt;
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
    stage = "Audio data";
    return response.bytes;
  }

  async function read(part: string) {
    const bytes = await fetchBytes(part);
    return crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12)
    );
  }

  function failed(reason = stage) {
    if (signal.aborted) return;
    controller.abort();
    pending = undefined;
    fail(reason);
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
    try {
      fill();
    } catch {
      failed("Buffer");
    }
  }

  function fill() {
    const now = audio.readyState === 0 ? offset : audio.currentTime;
    const starts = track.starts;
    let current = 0;
    while (current + 1 < starts.length && starts[current + 1] <= now) current++;
    const ranges = buffer.buffered;
    const last = ranges.length - 1;
    // Safari can stop requesting data as the last append completes. Finish
    // the stream even then, but never close over a hole left by a seek.
    if (last >= 0 && ranges.start(last) <= now + 0.05 && ranges.end(last) >= track.seconds - 0.05) {
      if (source.readyState === "open") source.endOfStream();
      return;
    }
    if (managed && "streaming" in source && !source.streaming && !audio.seeking) return;
    if (audio.paused && !audio.seeking && audio.readyState >= 2) return;

    // Allow a managed source to reach its 30s high watermark while it asks
    // for data. Evict spent audio at fragment boundaries to bound memory.
    const ahead = constrained ? 2 : managed ? 6 : 4;
    const stop = Math.min(current + ahead, starts.length);
    const trim = managed || constrained ? starts[current] - 0.15 : starts[Math.max(0, current - 2)];
    if (last >= 0 && trim > 0 && ranges.start(0) < trim - 0.25) {
      buffer.remove(0, trim);
      return;
    }
    // A backwards seek can leave a large unused future range in memory.
    const far = starts[current + (managed ? 6 : 4)];
    if (last >= 0 && far !== undefined && ranges.end(last) > far + 0.25) {
      buffer.remove(starts[stop], track.seconds + 1);
      return;
    }
    for (let i = current; i < stop; i++) {
      if (loaded(i)) continue;
      if (pending?.index === i) {
        if (pending.blockedAt === current) return;
        try {
          buffer.appendBuffer(pending.data);
        } catch (error) {
          if (!(error instanceof DOMException && error.name === "QuotaExceededError")) throw error;
          // Preserve the fetched part. Wait for playback to free space instead
          // of failing the song or downloading the same part in a tight loop.
          if (i === current) return failed("Buffer full");
          constrained = true;
          pending.blockedAt = current;
          return;
        }
        pending = undefined;
        return;
      }
      pending = undefined;
      busy = true;
      read(String(i)).then(data => {
        if (signal.aborted) return;
        pending = { index: i, data };
        busy = false;
        pump();
      }, () => failed());
      return;
    }
  }

  async function start() {
    buffer = source.addSourceBuffer(mime);
    source.duration = track.seconds;
    buffer.addEventListener("error", () => failed("Audio format"), { signal });
    buffer.addEventListener("updateend", pump, { signal });
    if (managed) buffer.addEventListener("bufferedchange", pump, { signal });
    busy = true;
    key = await crypto.subtle.importKey("raw", await fetchBytes("key"), "AES-GCM", false, ["decrypt"]);
    const init = await read("init");
    if (signal.aborted) return;
    buffer.appendBuffer(init);
    busy = false;
  }

  source.addEventListener("sourceopen", () => { start().catch(() => failed()); }, { once: true, signal });
  if (managed) source.addEventListener("startstreaming", pump, { signal });
  audio.addEventListener("error", () => failed("Audio " + (audio.error?.code ?? "")), { signal });
  audio.addEventListener("waiting", pump, { signal });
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
    pending = undefined;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
  };
}
