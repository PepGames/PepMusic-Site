// Shared by package rehearsal and the Worker. Public lyrics and release dates
// do not authorize audio. Only the immutable package defines possible tracks.
const slugFormat = /^[a-z0-9-]+\/[a-z0-9-]+$/;

export function recordingIndex(manifest) {
  if (!Array.isArray(manifest?.tracks)) throw new Error("Missing recording list");
  const index = new Map();
  for (const { slug, seconds, rate, bits, starts } of manifest.tracks) {
    if (typeof slug !== "string" || !slugFormat.test(slug) || index.has(slug) ||
        !Number.isFinite(seconds) || seconds <= 0 || !Number.isSafeInteger(rate) || rate <= 0 ||
        ![16, 24].includes(bits) || !Array.isArray(starts) || starts.length > 100000 || starts[0] !== 0 ||
        starts.some((start, i) => !Number.isFinite(start) || start >= seconds || (i > 0 && start <= starts[i - 1]))) {
      throw new Error("Invalid or duplicate recording metadata");
    }
    index.set(slug, { slug, seconds, rate, bits, starts });
  }
  return index;
}

function selection(index, value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error("Missing " + name);
  const tracks = new Set();
  for (const item of value.split(",")) {
    const slug = item.trim();
    if (!index.has(slug) || tracks.has(slug)) throw new Error("Unknown or duplicate track in " + name);
    tracks.add(slug);
  }
  return tracks;
}

export function selectRecordings(index, approved, paused = "") {
  const allowed = selection(index, approved, "PEPMUSIC_APPROVED");
  const excluded = paused === "" ? new Set() : selection(index, paused, "PEPMUSIC_PAUSED");
  const visible = new Map();
  for (const [slug, recording] of index) {
    if (allowed.has(slug) && !excluded.has(slug)) visible.set(slug, recording);
  }
  return visible;
}
