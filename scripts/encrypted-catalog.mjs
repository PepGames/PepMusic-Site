import { createCipheriv, randomBytes } from "node:crypto";

const trackName = /^[a-z0-9-]+\/[a-z0-9-]+$/;

export function parsePaused(value = "") {
  const names = value.trim() ? value.split(",").map(name => name.trim()) : [];
  if (names.some(name => !trackName.test(name))) throw new Error("Expected paused release/track identifiers");
  return new Set(names);
}

// WebCrypto reads each object as a 12-byte IV, ciphertext and a 16-byte tag.
function encrypt(key, bytes) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  return Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
}

function totals() {
  return { tracks: 0, fragments: 0, seconds: 0, encryptedBytes: 0, playBytes: 0, requests: 0 };
}

function summarize(group) {
  // Discovery is shared across songs. One full play reads a key, an init
  // and each fragment once, plus one request for the qualified play.
  return {
    ...group,
    averageMB: group.tracks ? group.playBytes / group.tracks / 1e6 : 0,
    averageRequests: group.tracks ? group.requests / group.tracks : 0,
  };
}

// Use a fresh revision for each independent package. Write the index last,
// after the private sink has confirmed all of the objects it references.
export async function writeEncryptedCatalog(tracks, { revision, put, paused = new Set() }) {
  if (typeof revision !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(revision)) {
    throw new Error("Invalid catalog revision");
  }
  const manifest = [];
  const seen = new Set();
  const catalog = totals();
  const growth = totals();
  for await (const { slug, seconds, rate, bits, starts, init, chunks } of tracks) {
    if (typeof slug !== "string" || !trackName.test(slug) || seen.has(slug)) throw new Error("Invalid or duplicate track");
    if (paused.has(slug)) continue;
    seen.add(slug);

    const path = revision + "/" + slug + "/";
    const key = randomBytes(32);
    await put(path + "key", key);
    let encryptedBytes = 0;
    async function writePart(name, bytes) {
      const encrypted = encrypt(key, bytes);
      await put(path + name, encrypted);
      encryptedBytes += encrypted.byteLength;
    }
    await writePart("init", init);
    for (const [index, chunk] of chunks.entries()) await writePart(index, chunk);
    manifest.push({ slug, seconds, rate, bits, starts });

    for (const group of slug.startsWith("growth/") ? [catalog, growth] : [catalog]) {
      group.tracks++;
      group.seconds += seconds;
      group.fragments += chunks.length;
      group.encryptedBytes += encryptedBytes;
      group.playBytes += encryptedBytes + key.byteLength;
      group.requests += chunks.length + 3;
    }
  }
  const index = Buffer.from(JSON.stringify({ tracks: manifest }));
  await put(revision + "/catalog.json", index);
  return {
    catalog: summarize(catalog),
    growth: summarize(growth),
    totalBytes: catalog.playBytes + index.byteLength,
    objects: catalog.fragments + 2 * catalog.tracks + 1,
  };
}
