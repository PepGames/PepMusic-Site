import { watchPlayback } from "./play-count";

export type Recording = {
  slug: string;
  seconds: number;
  rate: number;
  bits: number;
  starts: number[];
};

export const mime = 'audio/mp4; codecs="flac"';

export function clock(seconds: number) {
  const value = Math.round(seconds);
  return Math.floor(value / 60) + ":" + String(value % 60).padStart(2, "0");
}

export function supportsLossless() {
  return Boolean(window.MediaSource?.isTypeSupported(mime) && window.crypto?.subtle);
}

// Only the active track gets a playback session. The original file is never
// served. This deters casual saving, but a listener still has access to audio.
export function openStream(audio: HTMLAudioElement, track: Recording, fail: () => void) {
  const source = new MediaSource();
  const url = URL.createObjectURL(source);
  const controller = new AbortController();
  const { signal } = controller;
  let buffer: SourceBuffer;
  let key: CryptoKey;
  let busy = false;

  async function fetchBytes(part: string) {
    const response = await fetch("/__listen/" + track.slug + "/" + part, { cache: "no-store", signal });
    if (!response.ok) throw new Error("Playback unavailable");
    const receipt = part === "key" && response.headers.get("X-Play-Receipt");
    if (receipt && !signal.aborted) {
      watchPlayback(audio, signal, () => {
        // Let a qualified play finish reporting across track changes.
        // Losing a count must never interrupt the music.
        void fetch("/__listen/play", {
          method: "POST", headers: { "X-Play-Receipt": receipt },
          cache: "no-store", keepalive: true,
        }).catch(() => {});
      });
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
    const now = audio.currentTime;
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
    busy = true;
    key = await crypto.subtle.importKey("raw", await fetchBytes("key"), "AES-GCM", false, ["decrypt"]);
    await append("init");
    busy = false;
  }

  source.addEventListener("sourceopen", () => { start().catch(failed); }, { once: true, signal });
  audio.addEventListener("error", failed, { signal });
  audio.addEventListener("timeupdate", pump, { signal });
  audio.addEventListener("seeking", pump, { signal });
  audio.src = url;
  return () => {
    controller.abort();
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
  };
}
