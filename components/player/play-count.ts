export const playThresholdMs = 5000;

// One observer per stream. Only credit time while the media clock advances.
// At each seek, keep the progress already observed and ignore the jump.
export function watchPlayback(
  audio: HTMLAudioElement,
  signal: AbortSignal,
  report: () => void,
  now = () => performance.now(),
) {
  let total = 0;
  let span: { position: number; start: number; progress: number } | undefined;
  let counted = false;

  function begin() {
    if (counted || span || audio.paused || audio.seeking) return;
    span = { position: audio.currentTime, start: now(), progress: 0 };
  }

  function sample() {
    if (!span || counted || audio.seeking) return;
    const played = (audio.currentTime - span.position) * 1000;
    span.progress = Math.max(span.progress, Math.min(played, now() - span.start));
    if (total + span.progress >= playThresholdMs) {
      counted = true;
      report();
    }
  }

  function stop() {
    if (!span) return;
    sample();
    total += span.progress;
    span = undefined;
  }

  audio.addEventListener("playing", begin, { signal });
  audio.addEventListener("timeupdate", sample, { signal });
  for (const event of ["waiting", "pause", "ended", "error"]) {
    audio.addEventListener(event, stop, { signal });
  }
  audio.addEventListener("seeking", () => {
    if (span) total += span.progress;
    span = undefined;
  }, { signal });
  audio.addEventListener("seeked", begin, { signal });
  signal.addEventListener("abort", stop, { once: true });
}
