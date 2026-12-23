// Optional local regression check: node --experimental-strip-types scripts/check-lossless.mjs
// Uses generated stereo PCM only. No user map, server or play counter is opened.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packCatalog } from "./pack-growth.mjs";

const seconds = 7; // Cross a fragment boundary.
const fixtures = [
  { slug: "growth/light", ext: "wav", rate: 44100, bits: 16 },
  { slug: "growth/hml", ext: "wav", rate: 48000, bits: 24 },
  { slug: "two-halves-and-two-paths/work", ext: "wav", rate: 88200, bits: 24 },
  { slug: "lift-off/interstellar", ext: "aif", rate: 44100, bits: 16 },
  { slug: "lift-off/may", ext: "aiff", rate: 48000, bits: 24 },
];

function ffmpeg(args, input) {
  return execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-xerror", ...args], {
    input, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
  });
}

function stereo({ rate, bits }) {
  const bytes = bits / 8;
  const pcm = Buffer.alloc(rate * seconds * 2 * bytes);
  const peak = 2 ** (bits - 1);
  // Exercise both signed limits, the quietest detail and distinct channels.
  const values = [peak - 1, -peak, -1, 0, 1, -257, 303];
  for (let i = 0; i < pcm.length / bytes; i++) {
    pcm.writeIntLE(values[i % values.length], i * bytes, bytes);
  }
  return pcm;
}

const dir = mkdtempSync(join(tmpdir(), "pepmusic-lossless-"));
try {
  const sources = fixtures.map((fixture, index) => {
    const { slug, ext, rate, bits } = fixture;
    const path = join(dir, index + "." + ext);
    const codec = "pcm_s" + bits + (ext === "wav" ? "le" : "be");
    // Exercise the embedded album artwork present in the Lift Off masters.
    const cover = ext === "aif" ? ["-f", "lavfi", "-i", "color=black:s=16x16:d=0.04",
      "-map", "0:a", "-map", "1:v", "-c:v", "mjpeg",
      "-disposition:v", "attached_pic", "-write_id3v2", "1"] : [];
    ffmpeg(["-f", "s" + bits + "le", "-ar", String(rate), "-ac", "2",
      "-i", "pipe:0", ...cover, "-c:a", codec, path], stereo(fixture));
    if (cover.length) {
      const image = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v",
        "-show_entries", "stream=codec_name", "-of", "csv=p=0", path], { windowsHide: true });
      assert.match(image.toString(), /mjpeg/);
    }
    return { slug, path };
  });
  const manifest = join(dir, "test.json");
  writeFileSync(manifest, JSON.stringify(sources));
  const remaining = new Map(fixtures.map(f => [f.slug, f]));
  for await (const track of packCatalog(manifest)) {
    const fixture = remaining.get(track.slug);
    assert.ok(fixture, "Unexpected or duplicate fixture");
    assert.equal(track.rate, fixture.rate);
    assert.equal(track.bits, fixture.bits);
    assert.equal(track.seconds, seconds);
    assert.ok(track.chunks.length > 1, "Expected multiple fragments");
    const encoded = Buffer.concat([track.init, ...track.chunks]);
    const decoded = ffmpeg(["-i", "pipe:0", "-map", "0:a:0", "-f", "s" + fixture.bits + "le", "pipe:1"], encoded);
    assert.ok(decoded.equals(stereo(fixture)), "Decoded PCM differs from the generated samples");
    remaining.delete(track.slug);
    console.log(`Verified .${fixture.ext}, ${track.bits}-bit, ${track.rate} Hz, ${track.chunks.length} fragments`);
  }
  assert.equal(remaining.size, 0, "Missing fixture");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
