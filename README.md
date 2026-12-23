# PepMusic Site

The static, data-driven official site for PepMusic and the music of Pep.

## Local development

- `npm install`
- `npm run dev`
- `npm test`

The release catalog lives in `data/catalog.ts`. Only entries with `visibility: "public"` generate pages. Approved public lyric files live in `data/lyrics`. Album-track lyric pages are generated only when a public track has a `lyricsFile`. Keep unpublished lyrics and alternate versions in the private infrastructure repository. Pep approved the ten Growth lyrics for publication ahead of the album, including the original G.O.A.T.

PepMusic hosts the local listening preview. The only external listening destination is Pep’s [YouTube channel](https://www.youtube.com/@PepMusicUniverse). Historical research timestamps remain in `publishedAt`, separate from confirmed `releaseDate` values.

If Pep decides to restore any services, local commit `78d7f6e` contains the previous catalog, link components, icons and tests. Inspect the old URLs with `git show 78d7f6e:data/catalog.ts` and verify each destination before reusing it.

## Music, Videos and Lyrics

Album and EP panels use the [PepMusicUniverse playlists](https://www.youtube.com/@PepMusicUniverse/playlists) in `data/catalog.ts`. A link opens the regular YouTube playlist in a new tab without loading a remote thumbnail or player. The three older links are independent of streaming. Pep supplied the [Growth playlist](https://www.youtube.com/playlist?list=PLQmWy_9zKL2E). It appears in production after the album is released on PepMusic and all ten verified audio IDs are supplied. To see all four links in a loopback preview, set `PEPMUSIC_PREVIEW_PLAYLIST=1` for the preview build only. Leave this variable unset on Pages.

Music keeps the `/archive/` URL and shows the newest public year and release first, including upcoming releases. Year links such as `/archive/#2017` still select a specific year. Check both a direct visit and the return link from a release. Opening Music again should reset the year without interrupting playback.

The homepage and Music both link to [All songs](http://127.0.0.1:4173/songs/). Search by song, release or guest. The list includes songs without recordings. Play all and Shuffle all use the available recordings in release order across the catalog. The player shares a permanent song page. May links to the bonus track on Lift Off. No playback credentials go in a shared URL.

PepMusic starts in dark mode unless the listener has selected light mode in the header. The browser stores that choice and one listening position locally. Resume, Start over and Clear saved position appear on the homepage and All songs on return. The player never starts on page load. Resuming a qualified stream keeps it counted. An unqualified stream needs five new seconds after a reload.

The [local Videos page](http://127.0.0.1:4173/videos/) and corresponding lyric readers share the official music video IDs in `data/music-videos.ts`. The readers pair each video with its separate official audio upload from `data/catalog.ts`. When adding a video, verify the watch ID, duration and channel, match both public lyric and release slugs, and save the official thumbnail as `public/assets/videos/<track-slug>.jpg`. Update the video expectations in `tests/static-site.test.mjs`.

Verify no YouTube connection occurs before a click. Play two videos in succession and check that only one iframe remains. Starting a video should pause PepMusic audio, and resuming the audio should close the video. The direct YouTube links are available if embedded playback fails.

Production deployment, DNS, and the PepUniverse Cloudflare Worker are intentionally managed separately.

## Private catalog player

Run `npm run preview:catalog` from this checkout, then open the [archive on this computer](http://127.0.0.1:4173/archive/) in desktop Chrome after the verification message. The old `npm run preview:growth` command works too. Keep the terminal open. Ctrl+C stops the preview. A restart reloads the static export and verifies the audio. The normal static build works without the preview tools or recordings.

The preview needs Node 22.13+, FFmpeg and ffprobe on PATH. The private map defaults to `%LOCALAPPDATA%\PepMusic\catalog-sources.json` on Windows. To use another location, set `PEPMUSIC_SOURCES` to its absolute path. Keep both the map and recordings outside the checkout. The server listens on IPv4 loopback only. Use the numeric address above.

The map is a JSON array with one object per available recording. Each object pairs a `slug` such as `growth/light` or `mistakes/mistakes` with a `path` to an absolute local WAV or AIFF file. For singles, use the release slug on both sides of the slash. If the catalog map is absent, the original ten-song `growth-sources.json` map still works. The public catalog determines track order and lyrics links. Missing recordings retain their existing pages without playback controls.

The server packages each master into lossless FLAC fragments in memory. It compares decoded PCM checksums, channel count, sample count, bit depth and sample rate with the source before serving. No gain, normalization, limiting or resampling is applied. The browser and audio device control final output. Encrypted fragments play through Media Source Extensions. Browsers without support retain the lyrics and show a compatibility message. No lossy fallback is used.

This is a local listening test. The session cookie and per-track keys are for the lifetime of the local server. Any local visitor can request a session. Keep this server off the public network. The player avoids a direct file URL, but a listener's browser has everything needed for playback.

Each release has its own queue. Opening lyrics or browsing the archive keeps playback going. Starting a different release switches the queue and cover. Run `npm run test:lossless` for an independent PCM comparison using generated WAV and AIFF fixtures, including 88.2 kHz stereo and embedded artwork. Test pause, seeking in both directions, queue selection, shuffle, repeat, and navigation from a song to the album and back. Real-device playback and public delivery are separate work.

### Private preview play totals

Retry restores the current playback position and queue from memory, even with browser storage disabled. In the same session, partially played seconds and the original receipt survive a failed segment. After five seconds, a transient reporting error gets one retry using the same single-use receipt. A fresh playback session needs a fresh receipt for an unqualified listen. A deliberate replay starts a new listen. Finishing the queue restores Play album or Play all.

Run `npm run plays:dashboard` to refresh the private, offline snapshot at `%LOCALAPPDATA%\PepMusic\play-dashboard.html`. Open it from disk. The command reads the preview database without writing to it. Charts and filters work offline. `npm run plays:local` prints the same daily and all-time totals in the terminal. The database lives at `%LOCALAPPDATA%\PepMusic\preview-plays.sqlite`. Keep the snapshot and database out of Git, public files and any future public counts. The server exposes no read endpoint for counts.

A stream counts once after five cumulative seconds of actual playback. Pausing, buffering, seeking and opening lyrics keep the same play. Skipped time earns no credit. Starting another stream resets the clock, including repeat, replay after the end, and switching tracks and returning. The counter does not identify individual listeners.

The preview issues a random one-use code with the audio key. The server accepts that code from the local player after at least five seconds. It discards the code after use and caps pending codes at 512 with a six-hour lifetime. The database stores only the song identifier (such as `growth/light`), UTC day and play count. Failed reports, very long pauses and closing the page near the cutoff may miss a play. Playback takes priority. These counts are estimates for local listening tests.

## Contact

Run the catalog preview and open [Contact](http://127.0.0.1:4173/terms/#contact). The previous `#takedown` link still works. On loopback, Preview email posts JSON to the local server and shows the plain-text message. The local handler has no delivery binding, persistence or external verification. Use sample data. Clear removes the draft and preview. The static export alone does not deliver mail.

Check both the ordinary form and the takedown checkbox. A takedown requires one catalog selection or Other Material with a PepMusic link. The server requires the name, represented party, original work, reason, signature and all three confirmations. It constructs the subject, canonical song link and declaration text. The general and takedown subjects allow separate inbox filters. Treat both queues as correspondence for human review. A declaration alone does not verify ownership. No message can disable a recording.

The [delivery template](delivery/contact.example.jsonc) is intentionally separate from the audio Worker. Only the contact handler can send mail. Keep any real configuration and operational records in private Infrastructure. The following steps apply once a rollout is authorized.

1. Verify the Gmail destination and approve a sending domain and fixed sender with [Cloudflare Email Service](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/). Restrict [MAILER](https://developers.cloudflare.com/email-service/configuration/send-bindings/) to the same single recipient as `delivery/contact.mjs`. Use the validated visitor address only for Reply-To. Replying directly may expose your Gmail address.
2. Reserve a contact-only rate limit namespace. The template starts at five attempts per minute per source address. Keep request bodies, tokens and addresses out of application logs. Give this Worker no database, storage or music bindings.
3. Configure [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) for the music hostname. Store `TURNSTILE_SECRET` only as a Worker secret. Use action `contact`. Provide `NEXT_PUBLIC_PEPMUSIC_CONTACT_SITE_KEY` to the build shell so both Next and postbuild receive the public key. The static policy permits the widget only on enabled builds. The component mounts only on the exact public origin. Keep the local preview free of third-party verification.
4. After approval, bind only `music.pepuniverse.com/__contact/*`, set the verified `CONTACT_FROM` and enable `ENABLE_CONTACT=1`. Verify acceptance, actual inbox delivery, replies, failures and retry with approved test messages. Never publish a form with unavailable delivery. For rollback, disable the Worker and restore the last functioning contact method.

The Worker accepts only validated JSON up to 24 KiB. It does not process attachments, execute text, follow submitted links or return private details. Plain-text emails can still contain misleading claims or links. Inspect them cautiously. Run `node --experimental-strip-types --test tests/contact-*.test.mjs` after a build to check the preview, mail adapter, required fields and public export without sending anything.

## Growth launch

The December 23 launch covers the 34 earlier tracks. Keep all ten Growth recordings off the streaming allowlist and paused until Pep explicitly approves them. Keep the December 24, 2026 announcement and lyrics visible. The date never unlocks playback. When authorized, update the listener selection and holds together, then rebuild the site with the release flag.

1. Use `PEPMUSIC_GROWTH_RELEASED=1` for the PepMusic release and leave `PEPMUSIC_GROWTH_YOUTUBE` unset until uploads are public. Unset the release flag or use `0` and rebuild to restore the announcement and hide staged IDs. Streaming requires its separate configuration.
2. Verify the playlist and each official audio upload on [Pep’s channel](https://www.youtube.com/@PepMusicUniverse/videos) while signed out. Supply `PEPMUSIC_GROWTH_YOUTUBE` to the build as a JSON object mapping confirmed track slugs to their 11-character YouTube IDs. Leave missing uploads out. Reused or malformed IDs fail validation. Preserve the confirmed values across future builds. The filmed videos remain separate.
3. With the intended flags, run `npm test` and `npm run lint`. Restart the preview and check the homepage, Music, album, lyrics, video links and share metadata. Follow the private Infrastructure runbook when publication is authorized.

## Release checks

Run `npm run test:delivery -- --all-local` for the offline Worker check. The static postbuild also emits equivalent dotted paths for nested Next route files. A mismatch stops the build. Check navigation from a playing album to its lyrics in the raw export.

Test contact recovery with a synthetic response before testing real mail. A delayed or missing acknowledgement leaves the form intact. A visitor must confirm a potential duplicate and complete verification before submitting again. No draft or mail receipt is saved to browser storage.

Use `npm run build` to export. The postbuild step hashes the exact scripts on each HTML page. Its policy applies alongside the HTTP headers. A bare `next build` skips the script checks. Verify that Pages serves the unmodified HTML and headers, that navigation and player controls work, and that the browser reports no blocked scripts.

To pause a recording locally, set `PEPMUSIC_PAUSED` to a comma-separated list of exact release/track pairs and restart the preview. For example, `growth/light` hides that recording and skips packaging it. Lyrics and YouTube links stay separate. The Terms page and footer link to the rights contact. Confirm mail delivery before launch.

See [delivery readiness](delivery/README.md) for the separate, disabled Worker, measured usage and physical-device checks.

## YouTube icon

The local `public/assets/platforms/youtube.svg` comes from [Simple Icons 16.0.0](https://github.com/simple-icons/simple-icons/tree/16.0.0/icons). See its [CC0 license](https://github.com/simple-icons/simple-icons/blob/16.0.0/LICENSE.md) and [brand disclaimer](https://github.com/simple-icons/simple-icons/blob/16.0.0/DISCLAIMER.md). The text beside the icon names the destination.
