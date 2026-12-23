# Private playback delivery

This is an offline implementation for staging. No cloud resources, routes, credentials or paid plans are configured here. Production operations belong in the private Infrastructure runbook. Keep the preview on loopback. Do not deploy the Node preview server.

## Delivery contract

Serve static pages independently. Only the exact HTTPS music host and the path `/__listen/*` are intended for this Worker. Disable public development URLs and public access to the bucket. No hostname-wide rewrite is needed. Keep keys, audio, databases, master paths and statistics out of Pages.

| Binding | Purpose |
| --- | --- |
| `AUDIO` | Dedicated private R2 Standard bucket, read by the Worker |
| `PEPMUSIC_REVISION` | One immutable, fully checked package prefix |
| `PEPMUSIC_ENABLED` | Only `1` accepts playback requests |
| `PEPMUSIC_APPROVED` | Required comma-separated list of exact release/track slugs approved to stream from this package |
| `PEPMUSIC_PAUSED` | Optional comma-separated list of exact packaged slugs. Pauses override approvals on all requests |
| `SESSION_SECRET` | Worker secret consisting of 32 independently random bytes encoded as 64 hexadecimal characters |
| `LIMITER` | Workers rate limiting binding. Start a staging trial at 120 requests per 60 seconds per key. Review multi-tab and shared-network behavior. |
| `COUNTS` | Optional isolated D1 database initialized from [counts.sql](counts.sql). Without it playback works and no receipts are issued. |

The client checks only loopback by default. A separate static build with `NEXT_PUBLIC_PEPMUSIC_STREAMING=1` opts the exact public HTTPS music origin into discovery. Keep the Worker disabled until the selected recordings can go public. The static switch controls discovery only. Growth's announcement date, release flag, YouTube links and public lyrics never authorize audio. The 44-song loopback preview is independent of Worker approval.

## Selecting a release

Use the [disabled listening template](listen.example.jsonc) as a reference. Replace all placeholders in private Infrastructure, reserve a separate rate limit namespace, and set the session secret outside the file. Neither template creates routes. The real private bucket, upload binding and configuration remain part of the hosted rehearsal.

Run `npm run test:delivery -- growth/light lift-off/may` for a specific test selection, or `npm run test:delivery -- --all-local` for an offline check of every public song. The latter is a test option only. It cannot authorize the Worker. The check verifies the original audio, keeps objects in memory, reads back keys and parts through the Worker, checks their digests and decrypts each part, then exercises suspension and shutdown. The output lists the slugs and package totals. It never uploads or changes play totals.

The private `catalog.json` defines the possible songs and fragment numbers. Use exact pairs such as `growth/light` in the two lists. An approval may cover a subset. A pause may cover any member of that package, even outside the approved subset. A missing approval, an unknown song, a repeated entry within one list, a wildcard or an empty comma-separated item stops delivery with HTTP 503. Omit the pause setting or use an empty string for no pauses. A fully paused selection returns an empty catalog. Unselected songs, paused songs and fragments beyond the index return 404, including for existing sessions. Play reports for withdrawn songs cannot increment totals.

Before activation, compare the full output of `selectRecordings(recordingIndex(manifest), approved, paused)` in [release.mjs](release.mjs) with the intended track list. Use the exact package JSON and Worker settings. A valid name for a different song still requires human review. Check the actual objects separately. Run `node --experimental-strip-types --test tests/delivery.test.mjs tests/encrypted-catalog.test.mjs` to exercise the release rules with local fixtures.

1. Once an upload is authorized, supply the exact approved slugs, private source manifest, fresh revision and private write callback to `prepareRelease` in `scripts/check-delivery.mjs`. Excluded recordings are skipped before opening a master. The function checks for missing selections before writing the index last. The callback must await each successful write and reject overwrites. No uploader credentials belong in the player.
2. Validate the complete object count, decrypt and check staged playback, then switch the revision and its validated approval and pause lists together. A partial prefix must stay unreferenced. Keep the last good prefix for rollback. Never modify an existing prefix. The Worker can reuse its validated index across requests to the same binding and revision. Every request reapplies approvals and pauses. A revision change invalidates sessions and may require a reload.
3. Test per-track suspension, key rotation, a missing object, invalid sessions, a slow connection and unavailable counting before enabling the client. A paused recording stops receiving new data. A listener may have previously buffered audio. If a request covers other assets, review the lyric, artwork and video separately.
4. For rollback disable delivery and revert the streaming build flag. To reverse a bad package, restore the previous verified revision and revalidate its selection. Preserve every active suspension for tracks present there. An absent track cannot stream from that package. Keep private local play totals separate from any public counters.

Requests use a signed six-hour, HTTP-only cookie. Shared song links stay permanent. The browser receives the means to play encrypted fragments. This discourages casual saving and prevents the release of master files. It cannot prevent a determined listener from capturing playable audio. No DRM provider is involved.

The client measures five seconds of advancing playback. The Worker checks the receipt, session and elapsed time. A D1 transaction rejects duplicates and increments the UTC song total. Spent random identifiers contain no user or song data and are pruned on subsequent successful reports after expiration. Counts are estimates. Do not log credentials, headers or individual plays.

## Capacity measured locally on December 23, 2026

| Selection | Songs | Packaged audio | Full-play requests | Average MB per song |
| --- | ---: | ---: | ---: | ---: |
| Growth | 10 | 238.22 MB | 382 | 23.82 |
| Whole catalog | 44 | 1,279.88 MB | 1,753 | 29.09 |

The full package used 1,710 objects and 1,279,915,543 bytes including the index. Count one catalog request per discovery. A full play uses one request each for a key, initialization and counting, plus one per audio fragment. At 1,000 complete plays per day with one discovery each and a representative mix, budget about 40,841 Worker requests and 29.1 GB of audio per day. Over 30 days this needs about 1.17 million R2 media reads plus one index read per cold binding or revision. Even if every request needs its own index read, this scenario totals about 2.39 million reads. These estimates exclude other traffic, early skips, retries, seeks and abusive requests.

The [Workers Free allowance](https://developers.cloudflare.com/workers/platform/pricing/) is 100,000 requests per day and 10 ms CPU per invocation. [R2 Standard](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-month, one million writes and ten million reads monthly with free internet egress. [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) includes 100,000 rows written and five million read per day. Account-wide usage, actual CPU time, service availability, D1 indexes and traffic patterns still need checking. This estimate assumes spare capacity. Stop and reassess before buying a plan or incurring charges.

## Device acceptance

On an authorized HTTPS staging host test iPhone Safari and Android Chrome with screen lock, headphones, Bluetooth play/pause/skip, interruptions, switching apps, seeking, end-of-track advance, album changes, song sharing and resuming a saved position. Try both Wi-Fi and mobile data, including a recording at each source rate. Check errors and recovery after a session expires. Confirm a missing codec leaves the lyrics and YouTube options usable. Do not infer device support from desktop touch emulation.
