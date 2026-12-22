import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../out/", import.meta.url);
const platforms = { Spotify: "open.spotify.com", "Apple Music": "music.apple.com", "YouTube Music": "music.youtube.com" };
const publicSlugs = ["growth", "lift-off", "the-descent", "two-halves-and-two-paths", "achievement", "mistakes", "gho5t", "fumble"];
const hiddenSlugs = ["done", "jaded", "gh05t", "fumble-remix", "work", "my-crew", "how-u-feel-snippet"];
const growthTracks = ["light", "wambam", "timepiece", "tale-or-maid", "hml", "shoot-me-down", "had-enough", "luck", "much-to-lose", "goat"];
const lyricRoutes = {
  growth: Object.fromEntries(growthTracks.map((slug) => [slug, `growth/${slug}.txt`])),
  "lift-off": {
    interstellar: "liftoff/interstellar.txt", "keep-your-head-up": "liftoff/keepyourheadup.txt", unapproachable: "liftoff/unapproachable.txt",
    "the-best": "liftoff/thebest.txt", "soothe-my-soul": "liftoff/soothemysoul.txt", dreams: "liftoff/dreams.txt", "no-pressure": "liftoff/nopressure.txt",
    "take-me-away": "liftoff/takemeaway.txt", "the-fool": "liftoff/thefool.txt", alone: "liftoff/alone.txt", phenomenon: "liftoff/phenomenon.txt",
    me: "liftoff/me.txt", circles: "liftoff/circles.txt",
  },
  "the-descent": {
    "i-will-rejoice": "descent/iwillrejoice.txt", "i-know": "descent/iknow.txt", "product-of-everything": "descent/productofeverything.txt",
    diamonds: "descent/diamonds.txt", bandsonit: "descent/bandsonit.txt", "fuck-everybody": "descent/fuckeverybody.txt", "my-turn": "descent/myturn.txt",
    "missed-opportunities": "descent/missedopportunities.txt", "the-struggle": "descent/thestruggle.txt", gone: "descent/gone.txt",
  },
  "two-halves-and-two-paths": {
    work: "twohalves/work.txt", "my-crew": "twohalves/mycrew.txt", "until-i-die": "twohalves/untilidie.txt", prayers: "twohalves/prayers.txt",
    "devils-love-song": "twohalves/devilslovesong.txt", "rock-bottom": "twohalves/rockbottom.txt",
  },
};
const albumLyrics = Object.entries(lyricRoutes).flatMap(([release, tracks]) =>
  Object.entries(tracks).map(([track, file]) => [`${release}/${track}`, file]),
);
const singleLyrics = { achievement: "singles/achievement.txt", mistakes: "singles/mistakes.txt", gho5t: "singles/gho5t.txt", fumble: "singles/fumble.txt" };
const archiveTrackDates = {
  "lift-off/interstellar": "2017-05-04",
  "lift-off/keep-your-head-up": "2017-05-03",
  "lift-off/unapproachable": "2017-05-04",
  "lift-off/the-best": "2017-05-04",
  "lift-off/soothe-my-soul": "2017-05-03",
  "lift-off/dreams": "2017-05-03",
  "lift-off/no-pressure": "2017-05-03",
  "lift-off/take-me-away": "2017-05-03",
  "lift-off/the-fool": "2017-05-03",
  "lift-off/alone": "2017-05-04",
  "lift-off/phenomenon": "2017-05-03",
  "lift-off/me": "2017-05-03",
  "lift-off/circles": "2017-05-03",
  "the-descent/i-will-rejoice": "2017-12-24",
  "the-descent/i-know": "2017-12-25",
  "the-descent/product-of-everything": "2017-12-25",
  "the-descent/diamonds": "2017-11-28",
  "the-descent/bandsonit": "2017-12-24",
  "the-descent/fuck-everybody": "2017-12-24",
  "the-descent/my-turn": "2017-12-24",
  "the-descent/missed-opportunities": "2017-12-24",
  "the-descent/the-struggle": "2017-12-24",
  "the-descent/gone": "2017-12-25",
  "two-halves-and-two-paths/work": "2018-06-27",
  "two-halves-and-two-paths/my-crew": "2018-06-27",
  "two-halves-and-two-paths/until-i-die": "2018-06-27",
  "two-halves-and-two-paths/prayers": "2018-06-27",
  "two-halves-and-two-paths/devils-love-song": "2018-06-27",
  "two-halves-and-two-paths/rock-bottom": "2018-06-28",
};

async function html(path) {
  return readFile(new URL(path, root), "utf8");
}

function checkListeningLinks(page, route) {
  for (const [name, host] of Object.entries(platforms)) {
    assert.ok(page.includes(`href="https://${host}/`), `${route} is missing its ${name} destination`);
  }
}

test("exports every approved release and legal route", async () => {
  await Promise.all(publicSlugs.map((slug) => access(new URL(`${slug}/index.html`, root))));
  await access(new URL("privacy/index.html", root));
  await access(new URL("terms/index.html", root));
  await access(new URL("archive/index.html", root));
  await access(new URL("lyrics/index.html", root));
  await access(new URL("404.html", root));
});

test("exports and indexes all 39 approved album tracks and excludes hidden routes", async () => {
  assert.equal(albumLyrics.length, 39);
  const sitemap = await html("sitemap.xml");
  const paths = new Set(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => new URL(url).pathname.replace(/\/$/, "")));
  for (const [route] of albumLyrics) {
    await access(new URL(`${route}/index.html`, root));
    assert.ok(paths.has(`/${route}`), `Missing sitemap entry for ${route}`);
  }
  for (const slug of hiddenSlugs) {
    await assert.rejects(access(new URL(`${slug}/index.html`, root)));
    assert.ok(!paths.has(`/${slug}`), `Unexpected sitemap entry for ${slug}`);
  }
});

test("homepage is catalog-driven and links every public release", async () => {
  const page = await html("index.html");
  for (const slug of publicSlugs) assert.match(page, new RegExp(`href=["']/${slug}`));
  assert.match(page, /PepUniverse/);
  assert.match(page, /PepMedia/);
  assert.match(page, /href=["']\/archive/);
  assert.match(page, /href=["']\/#find-pep/);
  assert.match(page, /id="find-pep"/);
  for (const removed of ["From lift off", "Selected releases from the archive", "Every project is a marker", "Visit the album page"]) assert.doesNotMatch(page, new RegExp(removed));
  assert.doesNotMatch(page, /Hear the archive/);
});

test("archive lists every released public entry and labels Growth as upcoming", async () => {
  const page = await html("archive/index.html");
  for (const slug of publicSlugs.filter((slug) => slug !== "growth")) assert.match(page, new RegExp(`href=["']/${slug}`));
  assert.match(page, /<h3>Upcoming<\/h3>[\s\S]*?href=["']\/growth\/?["']/);
  checkListeningLinks(page, "archive");
});

test("announces Growth and links to all ten approved songs in album order", async () => {
  const home = await html("index.html");
  const album = await html("growth/index.html");
  for (const page of [home, album]) {
    const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
    assert.match(main, /December 24, 2026/);
    assert.doesNotMatch(page, /Coming 2026/i);
    const links = main.matchAll(/<a [^>]*href="\/growth\/([^/#"]+)\/?"/g);
    assert.deepEqual(Array.from(links, ([, slug]) => slug), growthTracks);
  }
  assert.match(album, /id="tracks"/);
  for (const page of [home, await html("lyrics/index.html")]) assert.match(page, /href="\/growth\/?#tracks"/);
});

test("Growth listening destinations are pending while its lyrics are public", async () => {
  const page = await html("growth/index.html");
  const pending = page.match(/<ul aria-labelledby="pending-title">([\s\S]*?)<\/ul>/)?.[1] ?? "";
  assert.deepEqual(Array.from(pending.matchAll(/<li>([\s\S]*?)<\/li>/g), ([, item]) => visibleText(item).trim()), Object.keys(platforms));
  assert.doesNotMatch(pending, /<(?:a|button)\b/);
  assert.match(page, /Listening links coming soon/);
  for (const route of ["growth", ...growthTracks.map((slug) => `growth/${slug}`)]) {
    const markup = await html(`${route}/index.html`);
    assert.ok(!/href="https:\/\/(?:open\.spotify|music\.apple|music\.youtube|www\.youtube)\.com\//.test(markup), `${route} has a listening destination before release`);
    assert.doesNotMatch(markup.split("</head>")[0], /released December 24, 2026|Coming 2026/i);
  }
});

test("publishes complete artist and release destinations without tracking parameters", async () => {
  const home = await html("index.html");
  for (const destination of ["open.spotify.com/artist/", "music.apple.com/us/artist/", "music.youtube.com/channel/"]) {
    assert.ok(home.includes(`href="https://${destination}`), `Missing profile on ${destination}`);
  }
  for (const slug of ["the-descent", "two-halves-and-two-paths", ...Object.keys(singleLyrics)]) {
    const page = await html(`${slug}/index.html`);
    checkListeningLinks(page, slug);
    assert.doesNotMatch(page, /[?&]si=/);
  }
});

test("platform links pair readable labels with local, decorative icons", async () => {
  const icons = {
    "open.spotify.com": "spotify", "music.apple.com": "applemusic", "music.youtube.com": "youtubemusic",
    "soundcloud.com": "soundcloud", "www.youtube.com": "youtube",
  };
  const seen = new Set();
  for (const route of ["index.html", "archive/index.html", "lyrics/index.html", "lift-off/index.html", "lift-off/alone/index.html", "two-halves-and-two-paths/index.html", "two-halves-and-two-paths/work/index.html"]) {
    const page = await html(route);
    for (const [link, host] of page.matchAll(/<a [^>]*href="https:\/\/([^/"]+)[^>]*>[\s\S]*?<\/a>/g)) {
      const icon = icons[host];
      if (!icon) continue;
      seen.add(icon);
      const image = link.match(/<img [^>]*>/)?.[0] ?? "";
      assert.ok(image.includes(`src="/assets/platforms/${icon}.svg"`), `${route} needs the ${icon} icon`);
      assert.match(image, /alt=""/);
      assert.match(image, /width="\d+"/);
      assert.match(image, /height="\d+"/);
      assert.ok(visibleText(link).trim(), `${route} needs a visible ${icon} label`);
    }
  }
  assert.deepEqual(seen, new Set(Object.values(icons)));
  for (const icon of seen) await access(new URL(`assets/platforms/${icon}.svg`, root));
});

function visibleText(markup) {
  return markup
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#x27;", "'");
}

test("renders the exact lines and stanzas of all 43 approved lyric files", async () => {
  const pairs = [...albumLyrics, ...Object.entries(singleLyrics)];
  assert.equal(pairs.length, 43);
  for (const [route, file] of pairs) {
    const source = (await readFile(new URL(`../data/lyrics/${file}`, import.meta.url), "utf8")).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trimEnd();
    const page = await html(`${route}/index.html`);
    const copy = page.match(/<div class="lyrics-copy">([\s\S]*?)<\/div>/)?.[1];
    assert.ok(copy && visibleText(copy).trimEnd() === source, `${route} differs from its approved lyric file`);
  }
});

test("places complete song credits after lyrics and keeps album pages uncluttered", async () => {
  for (const [route] of albumLyrics) {
    const page = await html(`${route}/index.html`);
    assert.match(page, />CREDITS</);
    assert.match(page, />Lyrics</);
    assert.match(page, />Pep</);
    assert.match(page, />Beat production</);
    assert.match(page, />Mixing &amp; mastering</);
    assert.ok(page.indexOf("OFFICIAL LYRICS") < page.indexOf(">CREDITS"), `${route} must place credits after lyrics`);
  }

  for (const slug of Object.keys(singleLyrics)) {
    const page = await html(`${slug}/index.html`);
    assert.match(page, />CREDITS</);
    assert.match(page, />Lyrics</);
    assert.match(page, />Pep</);
    assert.ok(page.indexOf("OFFICIAL LYRICS") < page.indexOf(">CREDITS"), `${slug} must place credits after lyrics`);
  }

  for (const slug of Object.keys(lyricRoutes)) {
    assert.doesNotMatch(await html(`${slug}/index.html`), />CREDITS</);
  }

  const luck = await html("growth/luck/index.html");
  assert.match(luck, />Additional lyrics</);
  assert.match(luck, />Matty Schreff</);
  const theBest = await html("lift-off/the-best/index.html");
  assert.match(theBest, />Syndrome</);
  assert.match(theBest, />\$uicide Kent</);
  const work = await html("two-halves-and-two-paths/work/index.html");
  assert.match(work, />Airavata</);
  assert.match(work, />Pep</);
});

test("HML credits both producers and both mixing and mastering contributors on separate lines", async () => {
  const page = await html("growth/hml/index.html");
  const rows = Array.from(page.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g), ([, role, name]) => [visibleText(role), name]);
  assert.deepEqual(rows, [
    ["Lyrics", "Pep"],
    ["Beat production", "Ioannis"],
    ["Beat production", "Pep"],
    ["Mixing & mastering", "Full Tilt Productions"],
    ["Mixing & mastering", "Pep"],
  ]);
});

test("public lyric data contains only the 43 approved files", async () => {
  const lyricRoot = new URL("../data/lyrics/", import.meta.url);
  const groups = await readdir(lyricRoot);
  assert.deepEqual(groups.sort(), ["descent", "growth", "liftoff", "singles", "twohalves"]);
  const files = await Promise.all(groups.map(async (group) => (await readdir(new URL(`${group}/`, lyricRoot))).map((file) => `${group}/${file}`)));
  assert.deepEqual(files.flat().sort(), [...Object.values(singleLyrics), ...Object.values(lyricRoutes).flatMap(Object.values)].sort());
});

test("preserves exact historical track dates and available song destinations", async () => {
  assert.equal(Object.keys(archiveTrackDates).length, 29);
  for (const [route, releaseDate] of Object.entries(archiveTrackDates)) {
    const page = await html(`${route}/index.html`);
    const formattedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${releaseDate}T00:00:00Z`));
    assert.match(page, new RegExp(formattedDate), `${route} is missing its exact release date`);
    if (route.startsWith("lift-off/")) {
      assert.doesNotMatch(page, /Open on YouTube|Spotify|Apple Music|YouTube Music/);
    } else {
      checkListeningLinks(page, route);
      assert.match(page, /Open on YouTube/);
      assert.match(page, /Play .* by Pep/);
      assert.doesNotMatch(page, /youtube-nocookie\.com\/embed/);
    }
  }
});

test("uses exact public single descriptions without archive filler", async () => {
  assert.match(await html("achievement/index.html"), /Thank you G\./);
  assert.match(await html("mistakes/index.html"), /I(?:&#x27;|')ve made a lot of mistakes\. But it(?:&#x27;|')s all part of the journey\./);
  assert.match(await html("gho5t/index.html"), /Spooky SZN/);
  const fumble = await html("fumble/index.html");
  assert.doesNotMatch(fumble, /ABOUT THE RELEASE|ARCHIVE STATUS|Details in progress|Tilekid\/Sace remix/);
  for (const slug of publicSlugs) {
    const page = await html(`${slug}/index.html`);
    assert.doesNotMatch(page, /A marker on the path|Details in progress/);
    if (Object.hasOwn(singleLyrics, slug)) assert.doesNotMatch(page, /Track list/);
    else assert.match(page, /<h2 id="tracks-title">Track list<\/h2>\s*<ol><li>/);
  }
});

test("only Lift Off keeps its SoundCloud album and 14 track links", async () => {
  const profile = "https://soundcloud.com/pepmusicuniverse/";
  const tracks = {
    interstellar: "interstellar", "keep-your-head-up": "keep-your-head-up", unapproachable: "unapproachable",
    "the-best": "the-best-feat-suicide-kent", "soothe-my-soul": "soothe-my-soul", dreams: "dreams-1",
    "no-pressure": "no-pressure-1", "take-me-away": "take-me-away", "the-fool": "the-fool",
    alone: "alone-prod-airavata", phenomenon: "phenomenon-1", me: "me-prod-airavata", circles: "circles-feat-suicide-kent",
  };
  const expected = {
    "archive/index.html": [profile + "sets/lift-off"],
    "lyrics/index.html": [profile + tracks.alone],
    // May is a bonus track without a separate lyric page.
    "lift-off/index.html": [profile + "sets/lift-off", profile + "may-bonus-track"],
  };
  for (const [slug, track] of Object.entries(tracks)) expected[`lift-off/${slug}/index.html`] = [profile + track];
  const actual = {};
  for (const path of await readdir(root, { recursive: true })) {
    if (!path.endsWith(".html")) continue;
    const file = path.replaceAll("\\", "/");
    const links = Array.from((await html(file)).matchAll(/<a\b[^>]*href="([^"]+)"/g), ([, href]) => href);
    const soundCloud = links.filter((href) => /soundcloud\.com|snd\.sc\//i.test(href));
    if (soundCloud.length) actual[file] = soundCloud;
  }
  assert.deepEqual(actual, expected);
});

test("publishes page-specific canonicals and keeps 404s out of search", async () => {
  assert.match(await html("index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/"/);
  assert.match(await html("privacy/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/privacy\/"/);
  assert.match(await html("terms/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/terms\/"/);
  assert.match(await html("archive/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/archive\/"/);
  assert.match(await html("the-descent/diamonds/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/the-descent\/diamonds\/"/);
  const missing = await html("404.html");
  assert.doesNotMatch(missing, /rel="canonical"/);
  assert.match(missing, /name="robots" content="noindex, nofollow"/);
});

test("ships static security headers", async () => {
  const headers = await readFile(new URL("../public/_headers", import.meta.url), "utf8");
  assert.match(headers, /Content-Security-Policy/);
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers, /X-Frame-Options: DENY/);
  assert.match(headers, /Permissions-Policy/);
  assert.match(headers, /frame-src https:\/\/www\.youtube-nocookie\.com/);
  assert.match(headers, /https:\/\/:preview\.pepmusic-site\.pages\.dev\/\*/);
});
