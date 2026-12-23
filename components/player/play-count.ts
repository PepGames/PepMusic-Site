export const playThresholdMs = 5000;

// A retry can replace the media source several times during one listen.
// Never persist the receipt or share it with a replay or another track.
export type Listen = {
  offset: number;
  counted: boolean;
  playedMs: number;
  receipt?: string;
};

export function newListen(saved?: Pick<Listen, "offset" | "counted">): Listen {
  return { offset: saved?.offset ?? 0, counted: saved?.counted ?? false, playedMs: 0 };
}

// Reuse the same single-use receipt if the response was lost. The server
// rejects a second credit, even if the first transaction completed.
export async function reportPlay(receipt: string, send = fetch) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await send("/__listen/play", {
        method: "POST", headers: { "X-Play-Receipt": receipt },
        cache: "no-store", keepalive: true,
      });
      if (response.status < 500) return;
    } catch { /* Counting must never interrupt playback. */ }
  }
}

// Only credit time while the media clock advances.
// At each seek, keep the progress already observed and ignore the jump.
export function watchPlayback(
  audio: HTMLAudioElement,
  signal: AbortSignal,
  report: () => void,
  now = () => performance.now(),
  listen = newListen(),
) {
  let span: { position: number; start: number; progress: number } | undefined;

  function begin() {
    if (listen.counted || span || audio.paused || audio.seeking) return;
    span = { position: audio.currentTime, start: now(), progress: 0 };
  }

  function sample() {
    if (!span || listen.counted || audio.seeking) return;
    const played = (audio.currentTime - span.position) * 1000;
    span.progress = Math.max(span.progress, Math.min(played, now() - span.start));
    if (listen.playedMs + span.progress >= playThresholdMs) {
      listen.counted = true;
      report();
    }
  }

  function stop() {
    if (!span) return;
    sample();
    listen.playedMs += span.progress;
    span = undefined;
  }

  audio.addEventListener("playing", begin, { signal });
  audio.addEventListener("timeupdate", sample, { signal });
  for (const event of ["waiting", "pause", "ended", "error"]) {
    audio.addEventListener(event, stop, { signal });
  }
  audio.addEventListener("seeking", () => {
    if (span) listen.playedMs += span.progress;
    span = undefined;
  }, { signal });
  audio.addEventListener("seeked", begin, { signal });
  signal.addEventListener("abort", stop, { once: true });
}
