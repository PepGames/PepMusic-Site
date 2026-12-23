import { execFile } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, isAbsolute, join, relative, sep } from "node:path";
import { growth, publicCatalog } from "../data/catalog.ts";

const root = realpathSync(join(import.meta.dirname, ".."));
const formats = new Map([[".wav", "wav"], [".aif", "aiff"], [".aiff", "aiff"]]);
const catalog = publicCatalog.flatMap(release =>
  (release.tracks ?? [release]).map(track => release.slug + "/" + track.slug));

export function sourceMap() {
  if (process.env.PEPMUSIC_SOURCES) return process.env.PEPMUSIC_SOURCES;
  if (!process.env.LOCALAPPDATA) throw new Error("No local configuration");
  const dir = join(process.env.LOCALAPPDATA, "PepMusic");
  const catalog = join(dir, "catalog-sources.json");
  return existsSync(catalog) ? catalog : join(dir, "growth-sources.json");
}

function privateFile(path) {
  const local = p => typeof p === "string" && isAbsolute(p) && !/^[\\/]{2}/.test(p);
  if (!local(path)) throw new Error("Expected an absolute local path");
  const file = realpathSync(path);
  const fromRoot = relative(root, file);
  if (!local(file) || (!isAbsolute(fromRoot) && !fromRoot.startsWith(".." + sep)) || !statSync(file).isFile()) {
    throw new Error("Expected a private file outside the repository");
  }
  return file;
}

// A private map selects available recordings. The public catalog controls
// their identifiers and order, even if the map is partial or out of order.
export function readSources(path, paused = new Set()) {
  for (const slug of paused) {
    if (!catalog.includes(slug)) throw new Error("Unknown paused recording");
  }
  const manifest = privateFile(path);
  if (extname(manifest).toLowerCase() !== ".json") throw new Error("Expected a JSON track map");
  const entries = JSON.parse(readFileSync(manifest, "utf8").replace(/^\uFEFF/, ""));
  if (!Array.isArray(entries) || !entries.length || entries.length > catalog.length) {
    throw new Error("Invalid track count");
  }
  const legacy = typeof entries[0]?.slug === "string" && !entries[0].slug.includes("/");
  if (legacy && (entries.length !== growth.tracks.length ||
      entries.some((entry, i) => entry?.slug !== growth.tracks[i].slug))) {
    throw new Error("Expected the complete original Growth map in track order");
  }
  const selected = new Map();
  const files = new Set();
  for (const entry of entries) {
    const slug = legacy ? "growth/" + entry.slug : entry?.slug;
    if (!catalog.includes(slug) || selected.has(slug)) throw new Error("Invalid or duplicate recording");
    // A suspended recording may already have been removed from disk.
    if (paused.has(slug)) {
      selected.set(slug, null);
      continue;
    }
    const file = privateFile(entry.path);
    const format = formats.get(extname(file).toLowerCase());
    if (!format || files.has(file)) throw new Error("Unsupported or duplicate master");
    files.add(file);
    selected.set(slug, { slug, path: file, format });
  }
  return catalog.map(slug => selected.get(slug)).filter(Boolean);
}

// Keep the media in memory. Do not include tool diagnostics or private file
// paths in errors that the caller might display or log.
function run(tool, args, input) {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error(`${tool} failed during lossless packaging`));
    const child = execFile(tool, ["-v", "error", "-protocol_whitelist", "file,pipe", ...args], {
      encoding: "buffer", windowsHide: true, maxBuffer: 128 * 1024 * 1024,
    }, (error, output, stderr) => {
      if (error || stderr.length || !output.length) failed();
      else resolve(output);
    });
    child.stdin.on("error", failed);
    child.stdin.end(input);
  });
}

async function probe(file, format, input) {
  const result = await run("ffprobe", [
    // Ignore embedded artwork while requiring exactly one audio stream.
    "-select_streams", "a", "-count_packets", "-show_entries",
    "stream=codec_name,sample_rate,channels,bits_per_sample,bits_per_raw_sample,time_base,duration_ts",
    "-of", "json", "-f", format, "-i", file,
  ], input);
  const { streams } = JSON.parse(result.toString());
  if (streams.length !== 1) throw new Error("Expected one audio stream");
  const stream = streams[0];
  const rate = Number(stream.sample_rate);
  const bits = stream.bits_per_sample || Number(stream.bits_per_raw_sample);
  const samples = stream.duration_ts;
  if (stream.channels !== 2 || ![16, 24].includes(bits) || !Number.isSafeInteger(rate) || rate <= 0 ||
      stream.time_base !== `1/${rate}` || !Number.isSafeInteger(samples) || samples <= 0) {
    throw new Error("Expected stereo 16-bit or 24-bit audio with an exact sample count");
  }
  return { codec: stream.codec_name, rate, bits, samples };
}

async function pcmHash(file, format, codec, input) {
  const output = await run("ffmpeg", [
    "-nostdin", "-xerror", "-f", format, "-i", file, "-map", "0:a:0",
    "-c:a", codec, "-f", "hash", "-hash", "sha256", "pipe:1",
  ], input);
  const hash = output.toString().trim();
  if (!/^SHA256=[a-f0-9]{64}$/.test(hash)) throw new Error("Missing decoded PCM hash");
  return hash;
}

// Accept only the small, explicitly sized boxes produced by the muxer below.
function boxes(data) {
  const entries = [];
  for (let start = 0; start < data.length;) {
    const end = start + data.readUInt32BE(start);
    if (end < start + 8 || end > data.length) throw new Error("Invalid MP4 box");
    entries.push({ type: data.toString("ascii", start + 4, start + 8), start, end,
      payload: data.subarray(start + 8, end) });
    start = end;
  }
  return entries;
}

function splitFragments(data, rate, samples) {
  const [ftyp, moov, ...media] = boxes(data);
  if (ftyp?.type !== "ftyp" || moov?.type !== "moov" || !media.length || media.length % 2) {
    throw new Error("Unexpected MP4 layout");
  }
  const init = data.subarray(0, moov.end);
  const starts = [];
  const chunks = [];
  for (let i = 0; i < media.length; i += 2) {
    const moof = media[i];
    const mdat = media[i + 1];
    if (moof.type !== "moof" || mdat.type !== "mdat" || !mdat.payload.length) {
      throw new Error("Invalid audio fragment");
    }
    // Segment boundaries follow complete FLAC frames, not exact six-second intervals.
    const traf = boxes(moof.payload).find(box => box.type === "traf");
    const tfdt = traf && boxes(traf.payload).find(box => box.type === "tfdt")?.payload;
    if (!tfdt || tfdt[0] > 1) throw new Error("Missing audio decode time");
    const tick = tfdt[0] === 1 ? Number(tfdt.readBigUInt64BE(4)) : tfdt.readUInt32BE(4);
    const seconds = tick / rate;
    if (tick >= samples || (i === 0 ? tick !== 0 : seconds <= starts.at(-1))) {
      throw new Error("Invalid audio decode time");
    }
    starts.push(seconds);
    chunks.push(data.subarray(moof.start, mdat.end));
  }
  return { init, chunks, starts };
}

async function packTrack({ slug, path, format }) {
  const { codec, rate, bits, samples } = await probe(path, format);
  if (codec !== `pcm_s${bits}le` && codec !== `pcm_s${bits}be`) throw new Error("Expected integer PCM input");
  const [data, original] = await Promise.all([
    run("ffmpeg", [
      "-nostdin", "-xerror", "-f", format, "-i", path, "-map", "0:a:0",
      "-map_metadata", "-1", "-map_metadata:s:a", "-1", "-map_chapters", "-1",
      "-c:a", "flac", "-strict", "experimental", "-fflags", "+bitexact",
      "-movflags", "+empty_moov+default_base_moof+skip_trailer",
      "-frag_duration", "6000000", "-f", "mp4", "pipe:1",
    ]),
    pcmHash(path, format, codec),
  ]);
  const [packed, decoded] = await Promise.all([
    probe("pipe:0", "mov", data),
    pcmHash("pipe:0", "mov", codec, data),
  ]);
  if (packed.codec !== "flac" || packed.rate !== rate || packed.bits !== bits ||
      packed.samples !== samples || decoded !== original) {
    throw new Error("Lossless audio verification failed");
  }
  return { slug, seconds: samples / rate, rate, bits, ...splitFragments(data, rate, samples) };
}

// Give the server one verified track at a time so only the encrypted
// fragments of previous songs remain resident.
export async function* packCatalog(manifest, paused) {
  for (const source of readSources(manifest, paused)) {
    try {
      yield await packTrack(source);
    } catch (error) {
      throw new Error(`Packaging ${source.slug} failed: ${error.message}`);
    }
  }
}
