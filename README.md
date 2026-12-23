# PepMusic Site

The static, data-driven official site for PepMusic and the music of Pep.

## Local development

- `npm install`
- `npm run dev`
- `npm test`

The release catalog lives in `data/catalog.ts`. Only entries with `visibility: "public"` generate pages. Approved public lyric files live in `data/lyrics`. Album-track lyric pages are generated only when a public track has a `lyricsFile`. Keep unpublished lyrics and alternate versions in the private infrastructure repository. Pep approved the ten Growth lyrics for publication ahead of the album, including the original G.O.A.T.

SoundCloud is a listening destination only for *Lift Off* and its tracks. Historical research timestamps remain in `publishedAt`, separate from confirmed `releaseDate` values. Artist and release destinations use stable platform URLs without optional sharing parameters.

Production deployment, DNS, and the PepUniverse Cloudflare Worker are intentionally managed separately.

## Private catalog player

Run `npm run preview:catalog` from this checkout, then open the [archive on this computer](http://127.0.0.1:4173/archive/) in desktop Chrome after the verification message. The old `npm run preview:growth` command works too. Keep the terminal open. Ctrl+C stops the preview. A restart reloads the static export and verifies the audio. The normal static build works without the preview tools or recordings.

The preview needs Node 22.13+, FFmpeg and ffprobe on PATH. The private map defaults to `%LOCALAPPDATA%\PepMusic\catalog-sources.json` on Windows. To use another location, set `PEPMUSIC_SOURCES` to its absolute path. Keep both the map and recordings outside the checkout. The server listens on IPv4 loopback only. Use the numeric address above.

The map is a JSON array with one object per available recording. Each object pairs a `slug` such as `growth/light` or `mistakes/mistakes` with a `path` to an absolute local WAV or AIFF file. For singles, use the release slug on both sides of the slash. If the catalog map is absent, the original ten-song `growth-sources.json` map still works. The public catalog determines track order and lyrics links. Missing recordings retain their existing pages without playback controls.

The server packages each master into lossless FLAC fragments in memory. It compares decoded PCM checksums, channel count, sample count, bit depth and sample rate with the source before serving. No gain, normalization, limiting or resampling is applied. The browser and audio device control final output. Encrypted fragments play through Media Source Extensions. Browsers without support retain the lyrics and show a compatibility message. No lossy fallback is used.

This is a local listening test. The session cookie and per-track keys are for the lifetime of the local server. Any local visitor can request a session. Keep this server off the public network. The player avoids a direct file URL, but a listener's browser has everything needed for playback.

Each release has its own queue. Opening lyrics or browsing the archive keeps playback going. Starting a different release switches the queue and cover. Run `npm run test:lossless` for an independent PCM comparison using generated WAV and AIFF fixtures, including 88.2 kHz stereo and embedded artwork. Test pause, seeking in both directions, queue selection, shuffle, repeat, and navigation from a song to the album and back. Real-device playback and public delivery are separate work.

### Private preview play totals

Run `npm run plays:local` in this checkout to see daily and all-time totals per song. It reads the local preview database even after the server stops. The database lives at `%LOCALAPPDATA%\PepMusic\preview-plays.sqlite`. Keep these test totals outside Git, the static export and any future public reporting system. There is no web page or HTTP read endpoint for counts.

A stream counts once after five cumulative seconds of actual playback. Pausing, buffering, seeking and opening lyrics keep the same play. Skipped time earns no credit. Starting another stream resets the clock, including repeat, replay after the end, and switching tracks and returning. The counter does not identify individual listeners.

The preview issues a random one-use code with the audio key. The server accepts that code from the local player after at least five seconds. It discards the code after use and caps pending codes at 512 with a six-hour lifetime. The database stores only the song identifier (such as `growth/light`), UTC day and play count. Failed reports, very long pauses and closing the page near the cutoff may miss a play. Playback takes priority. These counts are estimates for local listening tests.

## Growth launch

The album is due December 24, 2026. The static site does not change on a timer.

1. Verify each album URL against Pep’s artist identity and track list. In `data/catalog.ts`, update the matching `growthPlatforms` entries to `live` with canonical URLs. Keep pending services marked `coming-soon` and omit unavailable ones.
2. When the album is live, change Growth’s status to `released`. The homepage listening strip switches from the featured EP when Growth is released and has a live destination. Readers show clearly labeled album links until song-specific destinations are supplied.
3. Replace the upcoming and pending assertions in `tests/static-site.test.mjs` with checks for the verified URLs and released state. Run `npm test` and `npm run lint`, then check the homepage, archive, album, lyric links and share metadata on the preview. Follow the Infrastructure deployment runbook for production.

## Platform marks

The five local SVGs in `public/assets/platforms` come from [Simple Icons 16.0.0](https://github.com/simple-icons/simple-icons/tree/16.0.0/icons). See its [CC0 license](https://github.com/simple-icons/simple-icons/blob/16.0.0/LICENSE.md) and [brand disclaimer](https://github.com/simple-icons/simple-icons/blob/16.0.0/DISCLAIMER.md). The text beside each icon names the destination.
