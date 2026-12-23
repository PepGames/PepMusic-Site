import { randomBytes } from "node:crypto";
import { playThresholdMs } from "../components/player/play-count.ts";

// A receipt identifies one stream, never a listener. Only aggregate counts
// reach disk. Expire unused receipts even if the server becomes idle.
const lifetime = 6 * 60 * 60 * 1000;
const limit = 512;

export function playReceipts(counts, now = () => performance.now()) {
  const pending = new Map();

  function forget(token) {
    clearTimeout(pending.get(token)?.timer);
    pending.delete(token);
  }

  return {
    issue(track) {
      if (pending.size >= limit) forget(pending.keys().next().value);
      const token = randomBytes(24).toString("base64url");
      const timer = setTimeout(() => forget(token), lifetime).unref();
      pending.set(token, { track, issued: now(), timer });
      return token;
    },
    accept(token) {
      const play = pending.get(token);
      if (!play) return false;
      const elapsed = now() - play.issued;
      if (elapsed < playThresholdMs || elapsed >= lifetime) return false;
      counts.increment(play.track);
      forget(token);
      return true;
    },
  };
}
