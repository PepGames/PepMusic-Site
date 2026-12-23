import { getPublicTrack, publicCatalog } from "./catalog";

const audioIds = new Set(publicCatalog.flatMap(release =>
  [release.video?.id, ...(release.tracks ?? []).map(track => track.video?.id)]));

// These are Pep's filmed videos, separate from the audio uploads on lyric pages.
function musicVideo(releaseSlug: string, slug: string, id: string, duration: string) {
  const song = getPublicTrack(releaseSlug, slug);
  if (!song || !/^[\w-]{11}$/.test(id) || audioIds.has(id)) {
    throw new Error(`Invalid music video for ${releaseSlug}/${slug}`);
  }
  return {
    id, slug, duration, releaseSlug,
    title: song.track.title,
    release: song.release.title,
    poster: `/assets/videos/${slug}.jpg`,
  };
}

export const musicVideos = [
  musicVideo("two-halves-and-two-paths", "rock-bottom", "varybqAcVnA", "3:13"),
  musicVideo("two-halves-and-two-paths", "devils-love-song", "EzK3dRoOWZI", "3:29"),
  musicVideo("the-descent", "diamonds", "FICz_6dtr48", "3:56"),
  musicVideo("the-descent", "i-know", "E4pAaR6yLWM", "3:02"),
];

export type MusicVideo = (typeof musicVideos)[number];
