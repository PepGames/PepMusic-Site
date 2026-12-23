export type ReleaseKind =
  | "album"
  | "ep"
  | "single"
  | "cover"
  | "remix"
  | "feature"
  | "production"
  | "snippet";
export type ReleaseVisibility = "public" | "draft" | "hidden-review";
export type ReleaseStatus = "upcoming" | "released" | "archive";

export type CatalogSource = {
  provider: "owner" | "SoundCloud" | "official-channel";
  url?: string;
  retrievedOn?: string;
  note: string;
};

export type Track = {
  slug: string;
  title: string;
  featuredArtists?: string[];
  duration?: string;
  lyricsFile?: string;
  releaseDate?: string;
  publishedAt?: string;
  description?: string;
  video?: YouTubeVideo;
  sources?: CatalogSource[];
  credits?: Credit[];
};

export type YouTubeVideo = {
  id: string;
  title: string;
};

export type Credit = {
  role: string;
  name: string;
};

export type CatalogItem = {
  slug: string;
  title: string;
  artist: "Pep";
  kind: ReleaseKind;
  visibility: ReleaseVisibility;
  status: ReleaseStatus;
  year: number;
  releaseDate?: string;
  publishedAt?: string;
  artwork?: string;
  artworkAlt?: string;
  theme: string;
  summary: string;
  description?: string;
  story?: string[];
  tracks?: Track[];
  credits?: Credit[];
  notes?: string[];
  youtubePlaylist?: string;
  lyricsFile?: string;
  video?: YouTubeVideo;
  sources: CatalogSource[];
  featured?: boolean;
  catalogOrder: number;
};

const researchedOn = "2026-08-11";

function youtubeSource(id: string): CatalogSource {
  return {
    provider: "official-channel",
    url: `https://www.youtube.com/watch?v=${id}`,
    retrievedOn: "2026-12-23",
    note: "Title, channel and embed ID verified against Pep’s @PepMusicUniverse uploads.",
  };
}

type VerifiedTrackInput = Omit<Track, "video" | "sources"> & { youtubeId?: string };

function verifiedTrack({ youtubeId, ...track }: VerifiedTrackInput): Track {
  const sources: CatalogSource[] = [
    {
      provider: "SoundCloud",
      retrievedOn: researchedOn,
      note: "Release date and publication timestamp verified on Pep's profile in August 2026.",
    },
    ...(youtubeId ? [youtubeSource(youtubeId)] : []),
  ];

  return {
    ...track,
    video: youtubeId ? { id: youtubeId, title: `${track.title} by Pep` } : undefined,
    sources,
  };
}

function songCredits(beatProducer: string | string[], mixingAndMastering: string | string[], additionalLyrics?: string): Credit[] {
  return [
    { role: "Lyrics", name: "Pep" },
    ...(additionalLyrics ? [{ role: "Additional lyrics", name: additionalLyrics }] : []),
    ...[beatProducer].flat().map(name => ({ role: "Beat production", name })),
    ...[mixingAndMastering].flat().map(name => ({ role: "Mixing & mastering", name })),
  ];
}

const pepLyricsCredit: Credit[] = [{ role: "Lyrics", name: "Pep" }];

const growthReleaseDate = "2026-12-24";
const growthPlaylist = "PLQmWy_9zKL2E";
// Static exports never change on a timer. Only an explicit build can switch the copy.
// The isolated contact Worker also uses public song IDs. It has no Node environment.
const releaseEnv = typeof process === "undefined" ? undefined : process.env;
const growthReleaseFlag = releaseEnv?.PEPMUSIC_GROWTH_RELEASED ?? "0";
if (growthReleaseFlag !== "0" && growthReleaseFlag !== "1") {
  throw new Error("PEPMUSIC_GROWTH_RELEASED must be 0 or 1.");
}

function growthTrack(
  slug: string,
  title: string,
  producer: string | string[],
  { guest, mixingAndMastering = "Full Tilt Productions" }: { guest?: string; mixingAndMastering?: string | string[] } = {},
): Track {
  return {
    slug, title,
    releaseDate: growthReleaseDate,
    lyricsFile: `growth/${slug}.txt`,
    featuredArtists: guest ? [guest] : undefined,
    credits: songCredits(producer, mixingAndMastering, guest),
  };
}

export const catalog: CatalogItem[] = [
  {
    slug: "growth",
    youtubePlaylist: releaseEnv?.PEPMUSIC_PREVIEW_PLAYLIST === "1" ? growthPlaylist : undefined,
    title: "Growth",
    artist: "Pep",
    kind: "album",
    visibility: "public",
    status: growthReleaseFlag === "1" ? "released" : "upcoming",
    year: 2026,
    releaseDate: growthReleaseDate,
    artwork: "/assets/releases/growth/cover.webp",
    artworkAlt: "Growth album artwork: a vivid green tree standing in a snowy blue forest",
    theme: "growth",
    summary: "A new chapter takes root in 2026.",
    story: [
      "INITIALIZING... ~Pep Iteration 001~ “FINAL MESSAGE”...",
      "A single tree grows in a frozen wasteland. The wasteland symbolizes the death of Pep’s ego, mindset, and worldview; the tree sprout symbolizes a chance for new beginnings, hope, and knowledge. The tree grows from the decay left behind by the winter storm, creating new, stronger roots and healthy soil.",
      "Growth was written during a time of metamorphosis, when Pep unlocked his true abilities. Life begins anew, closing out the old cycle and starting a new one.",
      "END “FINAL MESSAGE”...",
    ],
    tracks: [
      growthTrack("light", "Light", "Ioannis"),
      growthTrack("wambam", "WamBam", "Ioannis"),
      growthTrack("timepiece", "Timepiece", "Ioannis"),
      growthTrack("tale-or-maid", "Tale or Maid", "CJTheSmoke"),
      growthTrack("hml", "HML", ["Ioannis", "Pep"], { mixingAndMastering: ["Full Tilt Productions", "Pep"] }),
      growthTrack("shoot-me-down", "Shoot Me Down", "Ioannis"),
      growthTrack("had-enough", "Had Enough", "Pep"),
      growthTrack("luck", "Luck", "Ioannis", { guest: "Matty Schreff" }),
      growthTrack("much-to-lose", "Much to Lose", "Ioannis"),
      growthTrack("goat", "G.O.A.T.", "Ioannis"),
    ],
    sources: [
      {
        provider: "owner",
        note: "Pep confirmed December 24, 2026 and approved all ten lyrics for publication on December 22, 2026.",
      },
    ],
    featured: true,
    catalogOrder: 1,
  },
  {
    slug: "two-halves-and-two-paths",
    youtubePlaylist: "PLIQ4GUdPOHjs",
    title: "Two Halves and Two Paths",
    artist: "Pep",
    kind: "ep",
    visibility: "public",
    status: "archive",
    year: 2018,
    artwork: "/assets/releases/two-halves-and-two-paths/cover.webp",
    artworkAlt: "Two Halves and Two Paths EP cover artwork",
    theme: "halves",
    summary: "A 2018 EP from the Pep archive.",
    story: [
      "Everything changed in a year. Pep’s third mixtape, Two Halves and Two Paths, symbolizes the multitude of opportunities and choices ahead of him. The duality of the universe is reflected within him as he separates his good and evil sides and comes to grips with their eternal struggle.",
      "This leads Pep to a crossroads, where he must make the ultimate decision. All beats on this tape were produced by @airavata_beats. Check out his music—it’s lit!",
    ],
    releaseDate: "2018-06-27",
    tracks: [
      verifiedTrack({ slug: "work", title: "Work", lyricsFile: "twohalves/work.txt", credits: songCredits("Airavata", "Pep"), releaseDate: "2018-06-27", publishedAt: "2018-06-28T16:54:07Z", youtubeId: "6Q34aHte16s" }),
      verifiedTrack({ slug: "my-crew", title: "My Crew", lyricsFile: "twohalves/mycrew.txt", credits: songCredits("Airavata", "Pep"), releaseDate: "2018-06-27", publishedAt: "2018-06-28T16:54:05Z", youtubeId: "MRyhGIYrpSA" }),
      verifiedTrack({ slug: "until-i-die", title: "Until I Die", lyricsFile: "twohalves/untilidie.txt", credits: songCredits("Airavata", "Pep"), releaseDate: "2018-06-27", publishedAt: "2018-06-28T16:54:02Z", youtubeId: "NItcW523QXI" }),
      verifiedTrack({ slug: "prayers", title: "Prayers", lyricsFile: "twohalves/prayers.txt", credits: songCredits("Airavata", "Pep"), releaseDate: "2018-06-27", publishedAt: "2018-06-28T16:54:00Z", youtubeId: "BAU4DC0cu4E" }),
      verifiedTrack({ slug: "devils-love-song", title: "Devil's Love Song", lyricsFile: "twohalves/devilslovesong.txt", credits: songCredits("Airavata", "Pep"), releaseDate: "2018-06-27", publishedAt: "2018-06-28T16:53:57Z", youtubeId: "vz18MK_xNC4" }),
      verifiedTrack({ slug: "rock-bottom", title: "Rock Bottom", lyricsFile: "twohalves/rockbottom.txt", credits: songCredits("Airavata", "Pep"), releaseDate: "2018-06-28", publishedAt: "2018-06-28T16:53:55Z", youtubeId: "LmyR9O-7cLU" }),
    ],
    sources: [
      { provider: "owner", note: "Pep confirmed the title, format, and 2018 release year." },
      {
        provider: "SoundCloud",
        retrievedOn: researchedOn,
        note: "Direct official playlist verifies the description, six-track sequence, production credit, and June 27, 2018 release date.",
      },
    ],
    catalogOrder: 2,
  },
  {
    slug: "the-descent",
    youtubePlaylist: "PLWc9gxuEXO84",
    title: "The Descent",
    artist: "Pep",
    kind: "album",
    visibility: "public",
    status: "archive",
    year: 2017,
    artwork: "/assets/releases/the-descent/cover.webp",
    artworkAlt: "The Descent album cover artwork",
    theme: "descent",
    summary: "A 2017 album from the Pep archive.",
    story: [
      "The Descent is Pep’s second mixtape and the first half of a two-part project: The Descent / Into Madness. The tape symbolizes the re-entry of Pep’s mindset into the atmosphere.",
      "As he moves forward in life, he decides to let his past burn away into ash, leaving old friends and relationships behind in a quest for success and fortune. As fame and stardom become a larger part of his life, he descends further into Hell.",
    ],
    releaseDate: "2017-12-24",
    tracks: [
      verifiedTrack({ slug: "i-will-rejoice", title: "I Will Rejoice", lyricsFile: "descent/iwillrejoice.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-12-24", publishedAt: "2017-12-25T16:25:34Z", youtubeId: "zd5U69yYwFc" }),
      verifiedTrack({ slug: "i-know", title: "I Know", lyricsFile: "descent/iknow.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-12-25", publishedAt: "2017-12-25T16:25:30Z", youtubeId: "68D8M8prE6I" }),
      verifiedTrack({ slug: "product-of-everything", title: "Product of Everything", lyricsFile: "descent/productofeverything.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-12-25", publishedAt: "2017-12-25T16:25:27Z", youtubeId: "_iuBAzhLNBA" }),
      verifiedTrack({ slug: "diamonds", title: "Diamonds", lyricsFile: "descent/diamonds.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-11-28", publishedAt: "2017-11-28T23:16:31Z", description: "\"Diamonds\" off the upcoming mixtape \"The Descent\" dropping this Christmas.", youtubeId: "oieq5NcybXE" }),
      verifiedTrack({ slug: "bandsonit", title: "bandsonit", lyricsFile: "descent/bandsonit.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-12-24", publishedAt: "2017-12-25T16:25:20Z", youtubeId: "_qXB20eab10" }),
      verifiedTrack({ slug: "fuck-everybody", title: "Fuck Everybody", lyricsFile: "descent/fuckeverybody.txt", credits: songCredits("BriggityBrax", "Full Tilt Productions"), releaseDate: "2017-12-24", publishedAt: "2017-12-25T16:25:16Z", youtubeId: "uhZFvvYxFYk" }),
      verifiedTrack({ slug: "my-turn", title: "My Turn", lyricsFile: "descent/myturn.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-12-24", publishedAt: "2017-12-25T16:25:13Z", youtubeId: "ra0swoIatn4" }),
      verifiedTrack({ slug: "missed-opportunities", title: "Missed Opportunities", lyricsFile: "descent/missedopportunities.txt", credits: songCredits("BriggityBrax", "Full Tilt Productions"), releaseDate: "2017-12-24", publishedAt: "2017-12-25T16:25:08Z", youtubeId: "HMzG9O2LRUA" }),
      verifiedTrack({ slug: "the-struggle", title: "The Struggle", lyricsFile: "descent/thestruggle.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-12-24", publishedAt: "2017-12-25T16:25:04Z", youtubeId: "HwcVVDSx_vg" }),
      verifiedTrack({ slug: "gone", title: "Gone", lyricsFile: "descent/gone.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-12-25", publishedAt: "2017-12-25T16:25:00Z", youtubeId: "xBeVdVNlQhU" }),
    ],
    sources: [
      { provider: "owner", note: "Pep confirmed the title, format, and 2017 release year." },
      {
        provider: "SoundCloud",
        retrievedOn: researchedOn,
        note: "Direct official playlist verifies the description, ten-track sequence, and December 24, 2017 release date. SoundCloud labels it an EP; owner-confirmed album classification remains authoritative.",
      },
    ],
    catalogOrder: 3,
  },
  {
    slug: "lift-off",
    youtubePlaylist: "PLfIYPxmI-_WY",
    title: "Lift Off",
    artist: "Pep",
    kind: "album",
    visibility: "public",
    status: "archive",
    year: 2017,
    releaseDate: "2017-05-04",
    artwork: "/assets/releases/lift-off/cover.webp",
    artworkAlt: "Lift Off album cover artwork",
    theme: "lift",
    summary: "Pep's 2017 debut mixtape.",
    story: [
      "Lift Off is Pep’s first mixtape. Its 14 songs center on Pep’s life up to that point and his dreams for the future.",
    ],
    tracks: [
      verifiedTrack({ slug: "interstellar", title: "Interstellar", lyricsFile: "liftoff/interstellar.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-04", publishedAt: "2017-05-04T15:41:40Z", youtubeId: "UbyU1UfcF94" }),
      verifiedTrack({ slug: "keep-your-head-up", title: "Keep Your Head Up", lyricsFile: "liftoff/keepyourheadup.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:38Z", youtubeId: "rQHF0dwT3kE" }),
      verifiedTrack({ slug: "unapproachable", title: "Unapproachable", lyricsFile: "liftoff/unapproachable.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-04", publishedAt: "2017-05-04T15:41:35Z", youtubeId: "ZJbI6j4Hpx8" }),
      verifiedTrack({ slug: "the-best", title: "The Best", featuredArtists: ["$uicide Kent"], lyricsFile: "liftoff/thebest.txt", credits: songCredits("Syndrome", "Full Tilt Productions", "$uicide Kent"), releaseDate: "2017-05-04", publishedAt: "2017-05-04T15:41:34Z", youtubeId: "Rgvr1hGZk2A" }),
      verifiedTrack({ slug: "soothe-my-soul", title: "Soothe My Soul", lyricsFile: "liftoff/soothemysoul.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:33Z", youtubeId: "ZYsne6yeakE" }),
      verifiedTrack({ slug: "dreams", title: "Dreams", lyricsFile: "liftoff/dreams.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:31Z", youtubeId: "Mt1eflpPtf4" }),
      verifiedTrack({ slug: "no-pressure", title: "No Pressure", lyricsFile: "liftoff/nopressure.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:29Z", youtubeId: "4RTOpJsmmvU" }),
      verifiedTrack({ slug: "take-me-away", title: "Take Me Away", lyricsFile: "liftoff/takemeaway.txt", credits: songCredits("BriggityBrax", "Full Tilt Productions", "$uicide Kent"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:28Z", youtubeId: "NVOzgUGuAy4" }),
      verifiedTrack({ slug: "the-fool", title: "The Fool", lyricsFile: "liftoff/thefool.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:27Z", youtubeId: "tzurx0yIVko" }),
      verifiedTrack({ slug: "alone", title: "Alone", lyricsFile: "liftoff/alone.txt", credits: songCredits("Airavata", "Full Tilt Productions"), releaseDate: "2017-05-04", publishedAt: "2017-05-04T15:41:26Z", youtubeId: "sGYuRmKjaAU" }),
      verifiedTrack({ slug: "phenomenon", title: "Phenomenon", lyricsFile: "liftoff/phenomenon.txt", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:24Z", youtubeId: "cu9wm3U9wDc" }),
      verifiedTrack({ slug: "me", title: "Me", lyricsFile: "liftoff/me.txt", credits: songCredits("Airavata", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:24Z", youtubeId: "KIboTpvde98" }),
      verifiedTrack({ slug: "circles", title: "Circles", featuredArtists: ["$uicide Kent"], lyricsFile: "liftoff/circles.txt", credits: songCredits("Pep", "Full Tilt Productions", "$uicide Kent"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:22Z", youtubeId: "4CtODm7vc9Q" }),
      verifiedTrack({ slug: "may", title: "May (Bonus Track)", credits: songCredits("Pep", "Full Tilt Productions"), releaseDate: "2017-05-03", publishedAt: "2017-05-04T15:41:21Z" }),
    ],
    sources: [
      { provider: "owner", note: "Pep confirmed the title, format, and SoundCloud availability, and authorized SoundCloud dates as the official catalog dates." },
      {
        provider: "SoundCloud",
        retrievedOn: researchedOn,
        note: "Direct official playlist verifies the description, fourteen-track sequence, and May 4, 2017 release date. Owner-confirmed album classification remains authoritative.",
      },
    ],
    catalogOrder: 4,
  },
  {
    slug: "achievement",
    title: "Achievement",
    artist: "Pep",
    kind: "single",
    visibility: "public",
    status: "archive",
    year: 2022,
    releaseDate: "2022-07-06",
    publishedAt: "2022-07-06T21:17:11Z",
    artwork: "/assets/releases/achievement/cover.webp",
    artworkAlt: "Achievement single cover artwork",
    theme: "achievement",
    summary: "Thank you G.",
    description: "Thank you G.",
    lyricsFile: "singles/achievement.txt",
    credits: pepLyricsCredit,
    video: { id: "13D4Hh8bMhI", title: "Achievement by Pep" },
    sources: [
      {
        provider: "SoundCloud",
        retrievedOn: researchedOn,
        note: "Track, exact description, release date, and SoundCloud publication timestamp verified through Pep's official profile.",
      },
      youtubeSource("13D4Hh8bMhI"),
    ],
    featured: true,
    catalogOrder: 5,
  },
  {
    slug: "mistakes",
    title: "Mistakes!",
    artist: "Pep",
    kind: "single",
    visibility: "public",
    status: "archive",
    year: 2022,
    releaseDate: "2022-05-09",
    publishedAt: "2022-05-09T21:14:36Z",
    artwork: "/assets/releases/mistakes/cover.webp",
    artworkAlt: "Mistakes single cover artwork",
    theme: "mistakes",
    summary: "I've made a lot of mistakes. But it's all part of the journey.",
    description: "I've made a lot of mistakes. But it's all part of the journey.",
    lyricsFile: "singles/mistakes.txt",
    credits: pepLyricsCredit,
    video: { id: "vzQYjhxiA1c", title: "Mistakes! by Pep" },
    sources: [
      {
        provider: "SoundCloud",
        retrievedOn: researchedOn,
        note: "Track, exact description, release date, and SoundCloud publication timestamp verified through Pep's official profile.",
      },
      youtubeSource("vzQYjhxiA1c"),
    ],
    featured: true,
    catalogOrder: 6,
  },
  {
    slug: "gho5t",
    title: "GHO5T",
    artist: "Pep",
    kind: "single",
    visibility: "public",
    status: "archive",
    year: 2022,
    releaseDate: "2022-10-13",
    publishedAt: "2022-10-13T19:57:08Z",
    artwork: "/assets/releases/gho5t/cover.webp",
    artworkAlt: "GHO5T single artwork featuring a glowing illustrated ghost on a dark background",
    theme: "archive",
    summary: "Spooky SZN",
    description: "Spooky SZN",
    lyricsFile: "singles/gho5t.txt",
    credits: pepLyricsCredit,
    video: { id: "tpZKFNqpAgc", title: "GHO5T by Pep" },
    sources: [
      { provider: "official-channel", retrievedOn: researchedOn, note: "Apple Music verifies the official release date and supplies the release artwork." },
      { provider: "SoundCloud", retrievedOn: researchedOn, note: "Direct destination, exact description, release date, and SoundCloud publication timestamp verified on Pep's official profile." },
      youtubeSource("tpZKFNqpAgc"),
    ],
    featured: true,
    catalogOrder: 7,
  },
  {
    slug: "fumble",
    title: "Fumble",
    artist: "Pep",
    kind: "single",
    visibility: "public",
    status: "archive",
    year: 2022,
    releaseDate: "2022-09-08",
    publishedAt: "2022-09-07T23:55:09Z",
    artwork: "/assets/releases/fumble/cover.webp",
    artworkAlt: "Fumble single artwork featuring a dark armored fantasy warrior holding a shield",
    theme: "archive",
    summary: "A 2022 single from Pep.",
    lyricsFile: "singles/fumble.txt",
    credits: pepLyricsCredit,
    video: { id: "pqerlrBTEs8", title: "Fumble by Pep" },
    sources: [
      { provider: "official-channel", retrievedOn: researchedOn, note: "Apple Music verifies the official release date and supplies the release artwork." },
      { provider: "SoundCloud", retrievedOn: researchedOn, note: "Direct remix destination, release date, and SoundCloud publication timestamp verified on Pep's official profile; no public description is present." },
      youtubeSource("pqerlrBTEs8"),
    ],
    featured: true,
    catalogOrder: 8,
  },
  ...[
    ["righteous-hearts-prod-pep", "Trippie Redd x Mo Beats - Righteous Hearts (Prod Pep)", "production", 2023, "2023-02-03T04:25:58Z"],
    ["less-than-zero-cover", "Less Than Zero (The Weeknd Cover)", "cover", 2023, "2023-01-30T20:47:35Z"],
    ["nonchalant", "Nonchalant (Feat. $uicide Kent)", "feature", 2022, "2022-06-07T19:23:04Z"],
    ["how-u-feel-snippet", "how u feel (snippet)", "snippet", 2022, "2022-01-25T07:56:20Z"],
    ["work", "Work", "single", 2018, "2018-06-28T16:54:07Z"],
    ["my-crew", "My Crew", "single", 2018, "2018-06-28T16:54:05Z"],
  ].map(([slug, title, kind, year, publishedAt], index) => ({
    slug: String(slug),
    title: String(title),
    artist: "Pep" as const,
    kind: kind as ReleaseKind,
    visibility: "hidden-review" as const,
    status: "archive" as const,
    year: Number(year),
    publishedAt: String(publishedAt),
    theme: "archive",
    summary: "Hidden pending editorial review.",
    sources: [
      {
        provider: "SoundCloud" as const,
        retrievedOn: researchedOn,
        note: "Title and publication timestamp verified in August 2026.",
      },
    ],
    catalogOrder: 100 + index,
  })),
];

// This optional server-side setting maps track slugs to confirmed official audio IDs.
// Keep staged uploads out of every public export until the release switch is on.
function addGrowthAudio(raw: string | undefined) {
  if (!raw) return;
  let uploads: unknown;
  try {
    uploads = JSON.parse(raw);
  } catch {
    throw new Error("PEPMUSIC_GROWTH_YOUTUBE must be a JSON object.");
  }
  if (!uploads || typeof uploads !== "object" || Array.isArray(uploads)) {
    throw new Error("PEPMUSIC_GROWTH_YOUTUBE must be a JSON object.");
  }
  const album = catalog.find(item => item.slug === "growth")!;
  const used = new Set<string>();
  for (const item of catalog) {
    if (item.video) used.add(item.video.id);
    for (const track of item.tracks ?? []) if (track.video) used.add(track.video.id);
  }
  for (const [slug, id] of Object.entries(uploads)) {
    const track = album.tracks?.find(track => track.slug === slug);
    if (!track) throw new Error("Unknown Growth track in PEPMUSIC_GROWTH_YOUTUBE.");
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(id)) {
      throw new Error(`Invalid YouTube ID for growth/${slug}.`);
    }
    if (used.has(id)) throw new Error(`Duplicate YouTube ID for growth/${slug}.`);
    used.add(id);
    if (album.status === "released") {
      track.video = { id, title: `${track.title} by Pep` };
      track.sources = [{ provider: "official-channel", url: `https://www.youtube.com/watch?v=${id}`, note: "PepMusicUniverse official audio." }];
    }
  }
  // PepMusic can launch before the scheduled YouTube uploads are public.
  if (album.status === "released" && album.tracks?.every(track => track.video)) {
    album.youtubePlaylist = growthPlaylist;
  }
}

function validateCatalog(items: CatalogItem[]) {
  const errors: string[] = [];
  const slugs = new Set<string>();
  const playlists = new Set<string>();

  const validateCredits = (owner: string, credits?: Credit[]) => {
    if (!credits?.length) {
      errors.push(`${owner}: published lyrics require song-level credits`);
      return;
    }
    if (!credits.some((credit) => credit.role === "Lyrics" && credit.name === "Pep")) {
      errors.push(`${owner}: lyrics credit must identify Pep`);
    }
    for (const credit of credits) {
      if (!credit.role.trim() || !credit.name.trim()) errors.push(`${owner}: credits require a role and name`);
    }
  };

  for (const item of items) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)) errors.push(`${item.title}: invalid slug`);
    if (slugs.has(item.slug)) errors.push(`${item.title}: duplicate slug`);
    slugs.add(item.slug);
    if (item.youtubePlaylist !== undefined) {
      const id = item.youtubePlaylist;
      if (!/^PL[\w-]{11,62}$/.test(id) || playlists.has(id) || !["album", "ep"].includes(item.kind)) {
        errors.push(`${item.title}: invalid or duplicate YouTube playlist ID`);
      }
      playlists.add(id);
    }

    if (item.visibility === "public" && (!item.artwork || !item.artworkAlt)) {
      errors.push(`${item.title}: public releases require artwork and alternative text`);
    }
    if (item.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(item.releaseDate)) {
      errors.push(`${item.title}: releaseDate must be a confirmed YYYY-MM-DD date`);
    }
    if (item.publishedAt && Number.isNaN(Date.parse(item.publishedAt))) {
      errors.push(`${item.title}: publishedAt must be a valid source timestamp`);
    }
    if (item.lyricsFile) validateCredits(item.title, item.credits);
    if ((item.kind === "album" || item.kind === "ep") && item.credits?.length) {
      errors.push(`${item.title}: project credits must be assigned to individual tracks`);
    }
    if (item.video && !/^[A-Za-z0-9_-]{11}$/.test(item.video.id)) errors.push(`${item.title}: invalid YouTube video ID`);
    const trackSlugs = new Set<string>();
    for (const track of item.tracks ?? []) {
      const trackOwner = `${item.title} / ${track.title}`;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(track.slug)) errors.push(`${item.title} / ${track.title}: invalid track slug`);
      if (trackSlugs.has(track.slug)) errors.push(`${item.title}: duplicate track slug ${track.slug}`);
      trackSlugs.add(track.slug);
      if (item.visibility !== "public" && track.lyricsFile) errors.push(`${item.title}: non-public release cannot publish lyric files`);
      if (track.lyricsFile) validateCredits(trackOwner, track.credits);
      if (track.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(track.releaseDate)) errors.push(`${trackOwner}: invalid release date`);
      if (track.publishedAt && Number.isNaN(Date.parse(track.publishedAt))) errors.push(`${trackOwner}: invalid publication timestamp`);
      if (item.visibility === "public" && item.status === "archive" && !track.releaseDate) errors.push(`${trackOwner}: archived public tracks require an exact release date`);
      if (track.video && !/^[A-Za-z0-9_-]{11}$/.test(track.video.id)) errors.push(`${trackOwner}: invalid YouTube video ID`);
    }
  }

  if (errors.length) throw new Error(`Invalid PepMusic catalog:\n${errors.join("\n")}`);
}

addGrowthAudio(releaseEnv?.PEPMUSIC_GROWTH_YOUTUBE);
validateCatalog(catalog);

export const publicCatalog = catalog
  .filter((item) => item.visibility === "public")
  .sort((a, b) => a.catalogOrder - b.catalogOrder);

export const publicProjects = publicCatalog.filter((item) => item.kind === "album" || item.kind === "ep");
export const growth = publicProjects.find((item) => item.slug === "growth")!;
export const growthDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" })
  .format(new Date(growthReleaseDate));
export const growthDescription = `${growth.title} by ${growth.artist}${growth.status === "upcoming" ? `, coming ${growthDate}` : ` (${growthDate})`}. Read the official lyrics, credits and album notes for all ten tracks.`;
export const publicSingles = publicCatalog.filter((item) => item.kind === "single");
export const archiveCatalog = publicCatalog.filter((item) => item.status === "archive");
export const publicLyricTracks = publicCatalog.flatMap((release) =>
  (release.tracks ?? [])
    .filter((track) => Boolean(track.lyricsFile))
    .map((track) => ({ release, track })),
);

export function getPublicRelease(slug: string) {
  return publicCatalog.find((item) => item.slug === slug);
}

export function getReleaseNeighbors(slug: string) {
  const index = publicCatalog.findIndex((item) => item.slug === slug);
  return {
    previous: index > 0 ? publicCatalog[index - 1] : undefined,
    next: index >= 0 && index < publicCatalog.length - 1 ? publicCatalog[index + 1] : undefined,
  };
}

export function getPublicTrack(releaseSlug: string, trackSlug: string) {
  const release = getPublicRelease(releaseSlug);
  const track = release?.tracks?.find((candidate) => candidate.slug === trackSlug && candidate.lyricsFile);
  return release && track ? { release, track } : undefined;
}

export function getTrackNeighbors(releaseSlug: string, trackSlug: string) {
  const release = getPublicRelease(releaseSlug);
  const tracks = (release?.tracks ?? []).filter((track) => track.lyricsFile);
  const index = tracks.findIndex((track) => track.slug === trackSlug);
  return {
    previous: index > 0 ? tracks[index - 1] : undefined,
    next: index >= 0 && index < tracks.length - 1 ? tracks[index + 1] : undefined,
  };
}

export function formatKind(kind: ReleaseKind) {
  if (kind === "ep") return "EP";
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}
