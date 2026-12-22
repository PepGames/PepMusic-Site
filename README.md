# PepMusic Site

The static, data-driven official site for PepMusic and the music of Pep.

## Local development

- `npm install`
- `npm run dev`
- `npm test`

The release catalog lives in `data/catalog.ts`. Only entries with `visibility: "public"` generate pages. Approved public lyric files live in `data/lyrics`. Album-track lyric pages are generated only when a public track has a `lyricsFile`. Keep unpublished lyrics and alternate versions in the private infrastructure repository. Pep approved the ten Growth lyrics for publication ahead of the album, including the original G.O.A.T.

SoundCloud is a listening destination only for *Lift Off* and its tracks. Historical research timestamps remain in `publishedAt`, separate from confirmed `releaseDate` values. Artist and release destinations use stable platform URLs without optional sharing parameters.

Production deployment, DNS, and the PepUniverse Cloudflare Worker are intentionally managed separately.

## Growth launch

The album is due December 24, 2026. The static site does not change on a timer.

1. Verify each album URL against Pep’s artist identity and track list. In `data/catalog.ts`, update the matching `growthPlatforms` entries to `live` with canonical URLs. Keep pending services marked `coming-soon` and omit unavailable ones.
2. When the album is live, change Growth’s status to `released`. The homepage listening strip switches from the featured EP when Growth is released and has a live destination. Readers show clearly labeled album links until song-specific destinations are supplied.
3. Replace the upcoming and pending assertions in `tests/static-site.test.mjs` with checks for the verified URLs and released state. Run `npm test` and `npm run lint`, then check the homepage, archive, album, lyric links and share metadata on the preview. Follow the Infrastructure deployment runbook for production.

## Platform marks

The five local SVGs in `public/assets/platforms` come from [Simple Icons 16.0.0](https://github.com/simple-icons/simple-icons/tree/16.0.0/icons). See its [CC0 license](https://github.com/simple-icons/simple-icons/blob/16.0.0/LICENSE.md) and [brand disclaimer](https://github.com/simple-icons/simple-icons/blob/16.0.0/DISCLAIMER.md). The text beside each icon names the destination.
