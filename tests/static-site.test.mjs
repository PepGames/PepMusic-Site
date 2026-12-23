import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { catalog, growth } from "../data/catalog.ts";

const root = new URL("../out/", import.meta.url);
const publicTitles = {
  growth: "Growth", "lift-off": "Lift Off", "the-descent": "The Descent", "two-halves-and-two-paths": "Two Halves and Two Paths",
  achievement: "Achievement", mistakes: "Mistakes!", gho5t: "GHO5T", fumble: "Fumble",
};
const publicSlugs = Object.keys(publicTitles);
const retiredAliases = ["done", "jaded", "gh05t", "fumble-remix"];
const privateSlugs = catalog.filter(item => item.visibility !== "public").map(item => item.slug);
const deniedRoots = new Set([...privateSlugs, ...retiredAliases]);
const upcoming = growth.status === "upcoming";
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

test("exports every approved release and legal route", async () => {
  await Promise.all(publicSlugs.map((slug) => access(new URL(`${slug}/index.html`, root))));
  await access(new URL("privacy/index.html", root));
  await access(new URL("terms/index.html", root));
  await access(new URL("archive/index.html", root));
  await access(new URL("songs/index.html", root));
  await access(new URL("videos/index.html", root));
  await access(new URL("lyrics/index.html", root));
  await access(new URL("404.html", root));
});

test("exports and indexes all 39 approved album tracks and excludes hidden routes", async () => {
  assert.equal(albumLyrics.length, 39);
  const sitemap = await html("sitemap.xml");
  const paths = new Set(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => new URL(url).pathname.replace(/\/$/, "")));
  for (const page of ["videos", "songs", ...publicSlugs]) assert.ok(paths.has(`/${page}`), `Missing sitemap entry for ${page}`);
  for (const [route] of albumLyrics) {
    await access(new URL(`${route}/index.html`, root));
    assert.ok(paths.has(`/${route}`), `Missing sitemap entry for ${route}`);
  }
  for (const path of paths) {
    assert.ok(!deniedRoots.has(decodeURIComponent(path).split("/")[1]), `Unexpected sitemap entry for ${path}`);
  }
});

test("private releases and retired aliases stay out of exported routes, assets and text payloads", async () => {
  // Work and My Crew have approved lyric pages nested under their EP. Only their
  // standalone paths and standalone artwork are private.
  const names = [...deniedRoots].join("|");
  const artifact = new RegExp(`^(?:assets/releases/)?(?:${names})(?:[/.]|$)`, "i");
  const route = new RegExp(String.raw`(?:^|["'\s(<>=])(?:(?:https?:)?//music\.pepuniverse\.com)?/(?:assets/releases/)?(?:${names})(?=$|[/#?."'\\\s<>])`, "i");
  const trackNames = new Set(albumLyrics.map(([path]) => path.split("/")[1]));
  const privateOnly = privateSlugs.filter(slug => !trackNames.has(slug));
  for (const file of await readdir(root, { recursive: true })) {
    const path = file.replaceAll("\\", "/");
    assert.ok(!artifact.test(path), `Unexpected exported artifact ${path}`);
    if (!/\.(?:html|js|json|txt|xml|css|rsc)$/i.test(path)) continue;
    const text = (await html(path)).replace(/\\(?:\/|u002f)/gi, "/");
    assert.ok(!route.test(text), `${path} references a private or retired release route`);
    assert.ok(!text.includes("hidden-review"), `${path} contains private catalog data`);
    for (const slug of privateOnly) {
      assert.ok(!text.includes(`"${slug}"`) && !text.includes(`\\"${slug}\\"`), `${path} contains private release data for ${slug}`);
    }
  }
});

test("the header links to Music, Videos and Lyrics in order across the site", async () => {
  for (const path of ["index.html", "archive/index.html", "songs/index.html", "videos/index.html", "lyrics/index.html", "growth/index.html", "mistakes/index.html"]) {
    const page = await html(path);
    const head = page.split("</head>")[0];
    assert.match(head, /<html\b[^>]*data-theme="dark"/, path);
    assert.match(head, /<script>[^<]*pepmusic\.theme[^<]*<\/script>/, path);
    assert.doesNotMatch(head, /prefers-color-scheme/, path);
    const nav = page.match(/<header\b[^>]*>[\s\S]*?<nav\b[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? "";
    const links = Array.from(nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
      ([, href, label]) => [visibleText(label).trim(), href]);
    assert.deepEqual(links, [["Music", "/archive/"], ["Videos", "/videos/"], ["Lyrics", "/lyrics/"]], path);
  }
});

test("homepage features Growth and links each release title and cover together", async () => {
  const page = await html("index.html");
  const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
  const spotlight = main.match(/<div\b[^>]*class="album-spotlight"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";
  const album = spotlight.match(/<a\b[^>]*href="\/growth\/?"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
  assert.match(album, />\s*Featured\s*</);
  assert.match(visibleText(album), /Growth/);
  assert.match(visibleText(album), upcoming ? /Coming December 24, 2026/ : /New album/);
  assert.doesNotMatch(main, /Featured EP|class="listening"|id="listen-title"/i);
  const library = main.match(/<section\b[^>]*class="home-library"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";
  const tools = library.split("<nav")[0];
  assert.match(tools, /class="library-tools"/);
  assert.match(tools, /<a\b[^>]*href="\/archive\/"[^>]*>Music<\/a>/);
  assert.match(tools, /<a\b[^>]*href="\/songs\/"[^>]*>All songs/);
  for (const [slug, title] of Object.entries(publicTitles)) {
    const link = library.match(new RegExp(`<a\\b[^>]*href="/${slug}/"[^>]*>([\\s\\S]*?)</a>`))?.[1] ?? "";
    const [beforeCover, cover] = link.split(/(<img\b[^>]*>)/);
    assert.equal(visibleText(beforeCover).replace(/\s+/g, " ").trim(), title, `Expected ${title} above its cover`);
    if (slug === "two-halves-and-two-paths") {
      assert.match(beforeCover, /Two Halves\s*<br\s*\/?\s*>\s*and Two Paths/);
    }
    assert.ok(cover?.includes(`src="/assets/releases/${slug}/cover.webp"`), `Wrong or missing cover for ${title}`);
  }
  assert.match(page, /PepUniverse/);
  assert.match(page, /PepMedia/);
  assert.match(page, /href=["']\/archive/);
  assert.match(page, /href=["']\/lyrics\/?["']/);
  for (const removed of ["From lift off", "Selected releases from the archive", "Every project is a marker", "Visit the album page"]) assert.doesNotMatch(page, new RegExp(removed));
  assert.doesNotMatch(page, /Hear the archive/);
});

test("Music opens on Growth and lists the newest releases first within each year", async () => {
  const page = await html("archive/index.html");
  assert.match(page, /<h1>Through the years<\/h1>\s*<a\b[^>]*href="\/songs\/"[^>]*>All songs/);
  const years = Array.from(page.matchAll(/<section\b[^>]*\bid="(\d{4})"[^>]*>([\s\S]*?)<\/section>/g));
  const releases = {
    2026: ["growth"],
    2022: ["gho5t", "fumble", "achievement", "mistakes"],
    2018: ["two-halves-and-two-paths"],
    2017: ["the-descent", "lift-off"],
  };
  assert.deepEqual(years.map(([, year]) => year), ["2026", "2022", "2018", "2017"]);
  assert.match(years[0][2], upcoming ? /<h3>Upcoming<\/h3>/ : /<h3>The releases<\/h3>/);
  for (const [, year, content] of years) {
    for (const option of Object.keys(releases)) assert.ok(content.includes(`href="#${option}"`));
    const list = content.match(/<ul\b[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? "";
    const links = Array.from(list.matchAll(/<a\b[^>]*href="\/([^/]+)\/"/g), ([, slug]) => slug);
    assert.deepEqual(links, releases[year], year);
    const featured = content.match(/<a\b[^>]*href="\/([^/]+)\/"/)?.[1];
    assert.equal(featured, releases[year][0], `Unexpected featured release for ${year}`);
  }
  assert.deepEqual(new Set(Object.values(releases).flat()), new Set(publicSlugs));
});

test("All songs lists every song, including the bonus track without a lyric page", async () => {
  const page = await html("songs/index.html");
  const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
  assert.match(main, /<h1>All songs<\/h1>/);
  assert.match(main, /<input\b[^>]*type="search"[^>]*aria-label="Search songs, releases or guests"/);
  const expected = [...albumLyrics, ...Object.entries(singleLyrics)].map(([route]) => `/${route}/`);
  const titles = Array.from(main.matchAll(/<div class="song-info"><a\b[^>]*href="([^"]+)"/g), ([, href]) => href);
  const lyrics = Array.from(main.matchAll(/<a\b(?=[^>]*class="song-lyrics")[^>]*href="([^"]+)"/g), ([, href]) => href);
  assert.deepEqual(titles.sort(), [...expected, "/lift-off/#may"].sort());
  assert.deepEqual(lyrics.sort(), expected.sort());
});

test("official music videos have local posters, click-to-play buttons and matching song links", async () => {
  const videos = {
    "two-halves-and-two-paths/rock-bottom": "varybqAcVnA",
    "two-halves-and-two-paths/devils-love-song": "EzK3dRoOWZI",
    "the-descent/diamonds": "FICz_6dtr48",
    "the-descent/i-know": "E4pAaR6yLWM",
  };
  const page = await html("videos/index.html");
  assert.doesNotMatch(page, /<iframe\b|youtube-nocookie\.com\/embed|(?:i\.ytimg|img\.youtube)\.com/);
  const cards = Array.from(page.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g), ([, card]) => card);
  assert.equal(cards.length, Object.keys(videos).length);
  for (const [route, id] of Object.entries(videos)) {
    const [release, slug] = route.split("/");
    const poster = `assets/videos/${slug}.jpg`;
    const card = cards.find(item => item.includes(`href="/${route}/"`));
    assert.ok(card, `Missing music video and lyrics link for ${route}`);
    assert.ok(card.includes(`href="/${release}/"`), `Missing release link for ${route}`);
    assert.ok(card.includes(`href="https://www.youtube.com/watch?v=${id}"`), `Wrong music video for ${route}`);
    assert.match(card, /<button\b/);
    assert.ok(card.includes(`src="/${poster}"`), `Missing local poster for ${route}`);
    const image = await readFile(new URL(poster, root));
    assert.equal(image.toString("hex", 0, 3), "ffd8ff", `Expected a JPEG poster for ${route}`);
  }
  for (const [route] of [...albumLyrics, ...Object.entries(singleLyrics)]) {
    const song = await html(`${route}/index.html`);
    const main = song.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
    assert.doesNotMatch(song, /<iframe\b|youtube-nocookie\.com\/embed/, route);
    const watchIds = Array.from(main.matchAll(/<a\b[^>]*href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]+)"/g), ([, id]) => id);
    if (!videos[route]) {
      assert.doesNotMatch(main, /\/assets\/videos\//, route);
      assert.ok(watchIds.length <= 1 && !watchIds.some(id => Object.values(videos).includes(id)), `Unexpected music video on ${route}`);
      continue;
    }
    assert.equal(watchIds.length, 2, `Expected audio and music video links on ${route}`);
    assert.equal(watchIds[1], videos[route], `Wrong music video after the audio on ${route}`);
    const buttons = Array.from(main.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g), ([button]) => button);
    const audioButton = buttons.find(button => /official audio/i.test(button));
    const poster = `src="/assets/videos/${route.split("/")[1]}.jpg"`;
    const videoButton = buttons.find(button => button.includes(poster));
    assert.ok(audioButton && videoButton && audioButton !== videoButton, `Expected separate audio and video buttons on ${route}`);
  }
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

test("Growth metadata matches the release status without promising external releases", async () => {
  for (const route of ["growth", ...growthTracks.map((slug) => `growth/${slug}`)]) {
    const markup = await html(`${route}/index.html`);
    assert.doesNotMatch(markup, /Listening links coming soon|id="pending-title"/i);
    const head = markup.split("</head>")[0];
    assert.doesNotMatch(head, /Coming 2026/i);
    assert.doesNotMatch(head, /released December 24, 2026/i);
    assert.match(head, upcoming ? /coming December 24, 2026/i : /\(December 24, 2026\)/);
    if (!upcoming) assert.doesNotMatch(head, /coming December 24, 2026/i);
  }
});

test("songbook and release pages lead directly to the available lyrics", async () => {
  const songbook = await html("lyrics/index.html");
  for (const route of ["fumble", "achievement", "lift-off/alone"]) {
    assert.ok(songbook.includes(`href="/${route}/"`), `Missing songbook link to ${route}`);
  }
  for (const [release, tracks] of Object.entries(lyricRoutes)) {
    const page = await html(`${release}/index.html`);
    for (const slug of Object.keys(tracks)) {
      assert.ok(page.includes(`href="/${release}/${slug}/"`), `Missing lyric link to ${release}/${slug}`);
    }
  }
  const liftOff = await html("lift-off/index.html");
  assert.match(liftOff, /May \(Bonus Track\)/);
  assert.doesNotMatch(liftOff, /href="\/lift-off\/may\/?"/);
});

test("release panels link to the matching PepMusicUniverse playlist below the artwork", async () => {
  const ids = { "two-halves-and-two-paths": "PLIQ4GUdPOHjs", "the-descent": "PLWc9gxuEXO84",
    "lift-off": "PLfIYPxmI-_WY", growth: growth.youtubePlaylist };
  for (const slug of publicSlugs) {
    const page = await html(slug + "/index.html");
    const links = page.match(/<a [^>]*href="https:\/\/www\.youtube\.com\/playlist\?list=[^"]+"[^>]*>[\s\S]*?<\/a>/g) ?? [];
    assert.equal(links.length, ids[slug] ? 1 : 0, slug);
    if (!ids[slug]) continue;
    const [link] = links;
    const cover = page.indexOf('class="tl-record-cover"');
    assert.ok(cover >= 0 && page.indexOf(link) > cover && page.indexOf(link) < page.indexOf("</header>", cover));
    assert.ok(link.includes(`href="https://www.youtube.com/playlist?list=${ids[slug]}"`));
    assert.match(link, /rel="noopener noreferrer"/);
    assert.match(link, /youtube\.svg/);
    assert.match(visibleText(link), /YouTube playlist/);
  }
});

test("YouTube videos keep their play buttons and labeled watch links with decorative icons", async () => {
  const channelUploads = {
    "lift-off/interstellar": "UbyU1UfcF94",
    "lift-off/keep-your-head-up": "rQHF0dwT3kE",
    "lift-off/unapproachable": "ZJbI6j4Hpx8",
    "lift-off/the-best": "Rgvr1hGZk2A",
    "lift-off/soothe-my-soul": "ZYsne6yeakE",
    "lift-off/dreams": "Mt1eflpPtf4",
    "lift-off/no-pressure": "4RTOpJsmmvU",
    "lift-off/take-me-away": "NVOzgUGuAy4",
    "lift-off/the-fool": "tzurx0yIVko",
    "lift-off/alone": "sGYuRmKjaAU",
    "lift-off/phenomenon": "cu9wm3U9wDc",
    "lift-off/me": "KIboTpvde98",
    "lift-off/circles": "4CtODm7vc9Q",
    "two-halves-and-two-paths/work": "6Q34aHte16s",
    "two-halves-and-two-paths/my-crew": "MRyhGIYrpSA",
    "two-halves-and-two-paths/until-i-die": "NItcW523QXI",
    "two-halves-and-two-paths/prayers": "BAU4DC0cu4E",
    "two-halves-and-two-paths/devils-love-song": "vz18MK_xNC4",
    "two-halves-and-two-paths/rock-bottom": "LmyR9O-7cLU",
    "the-descent/i-will-rejoice": "zd5U69yYwFc",
    "the-descent/i-know": "68D8M8prE6I",
    "the-descent/product-of-everything": "_iuBAzhLNBA",
    "the-descent/diamonds": "oieq5NcybXE",
    "the-descent/bandsonit": "_qXB20eab10",
    "the-descent/fuck-everybody": "uhZFvvYxFYk",
    "the-descent/my-turn": "ra0swoIatn4",
    "the-descent/missed-opportunities": "HMzG9O2LRUA",
    "the-descent/the-struggle": "HwcVVDSx_vg",
    "the-descent/gone": "xBeVdVNlQhU",
    achievement: "13D4Hh8bMhI",
    mistakes: "vzQYjhxiA1c",
    gho5t: "tpZKFNqpAgc",
    fumble: "pqerlrBTEs8",
  };
  const songs = [...Object.keys(archiveTrackDates), ...Object.keys(singleLyrics)];
  assert.equal(songs.length, 33);
  assert.deepEqual(new Set(Object.keys(channelUploads)), new Set(songs));
  for (const track of growth.tracks) {
    const route = `growth/${track.slug}`;
    if (track.video) {
      channelUploads[route] = track.video.id;
      songs.push(route);
    } else {
      const page = await html(`${route}/index.html`);
      assert.doesNotMatch(page, /href="https:\/\/www\.youtube\.com\/watch\?v=/, route);
    }
  }
  await access(new URL("assets/platforms/youtube.svg", root));
  for (const route of songs) {
    const page = await html(`${route}/index.html`);
    assert.match(page, /Play .* by Pep/);
    assert.doesNotMatch(page, /<iframe\b|youtube-nocookie\.com\/embed/);
    const link = page.match(/<a [^>]*href="https:\/\/www\.youtube\.com\/watch\?v=[\w-]+"[^>]*>[\s\S]*?<\/a>/)?.[0];
    assert.ok(link, `${route} is missing its regular YouTube video`);
    assert.ok(link.includes(`href="https://www.youtube.com/watch?v=${channelUploads[route]}"`),
      `${route} must link to the corresponding @PepMusicUniverse upload`);
    assert.match(visibleText(link), /Open on YouTube/);
    const image = link.match(/<img [^>]*>/)?.[0] ?? "";
    assert.match(image, /src="\/assets\/platforms\/youtube\.svg"/);
    assert.match(image, /alt=""/);
    assert.match(image, /width="\d+"/);
    assert.match(image, /height="\d+"/);
  }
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

test("preserves exact historical track dates", async () => {
  assert.equal(Object.keys(archiveTrackDates).length, 29);
  for (const [route, releaseDate] of Object.entries(archiveTrackDates)) {
    const page = await html(`${route}/index.html`);
    const formattedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${releaseDate}T00:00:00Z`));
    assert.match(page, new RegExp(formattedDate), `${route} is missing its exact release date`);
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
    else assert.match(page, /<h2 id="tracks-title">Track list<\/h2>\s*<ol><li\b[^>]*>/);
  }
});

test("streaming links, removed icons and Find Pep stay out of the entire export", async () => {
  const removedHost = /(?:spotify\.com|spotify\.link|apple\.com\/(?:[a-z]{2}\/)?(?:album|artist|song)|music\.apple\.com|music\.youtube\.com|soundcloud\.com|snd\.sc)\b/i;
  const removedIcon = /\/assets\/platforms\/(?:applemusic|spotify|youtubemusic|soundcloud)\.svg/i;
  for (const path of await readdir(root, { recursive: true })) {
    if (!/\.(?:html|js|json|txt|xml|css)$/i.test(path)) continue;
    const text = await html(path.replaceAll("\\", "/"));
    assert.ok(!removedHost.test(text), `${path} includes a removed streaming destination`);
    assert.ok(!removedIcon.test(text), `${path} references a removed service icon`);
    assert.ok(!/\bfind(?:-|\s+)pep\b/i.test(text), `${path} includes retired Find Pep text, IDs or links`);
    if (path.endsWith(".html")) {
      assert.ok(!/Listening links coming soon|Listen to the album|class="listening-links\b/i.test(text), `${path} includes old listening controls`);
    }
  }
});

test("publishes page-specific canonicals and keeps 404s out of search", async () => {
  assert.match(await html("index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/"/);
  assert.match(await html("privacy/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/privacy\/"/);
  assert.match(await html("terms/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/terms\/"/);
  assert.match(await html("archive/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/archive\/"/);
  assert.match(await html("songs/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/songs\/"/);
  assert.match(await html("videos/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/videos\/"/);
  assert.match(await html("the-descent/diamonds/index.html"), /rel="canonical" href="https:\/\/music\.pepuniverse\.com\/the-descent\/diamonds\/"/);
  const missing = await html("404.html");
  assert.doesNotMatch(missing, /rel="canonical"/);
  assert.match(missing, /name="robots" content="noindex, nofollow"/);
});

test("privacy and terms cover local preferences, streaming and removal requests", async () => {
  const privacy = await html("privacy/index.html");
  assert.match(privacy, /color theme and last listening position/);
  assert.match(privacy, /Clear the saved position/);
  const terms = await html("terms/index.html");
  assert.match(terms, /does not offer downloads/);
  assert.match(terms, /id="takedown"[\s\S]*?<h2 id="contact">Contact<\/h2>/);
  assert.match(privacy, /email providers help prevent spam/);
  assert.match(terms, /I would like to issue a takedown/);
  assert.match(terms, /action="\/__contact\/"/);
  assert.doesNotMatch(terms, /mailto:|type="file"|pepmusicuniverse@gmail/i);
  assert.match(await html("index.html"), /href="\/terms\/#contact"[^>]*>Contact<\/a>/);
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
