import type { CatalogItem } from "../../data/catalog";
import type { Recording } from "./stream";

export type Song = {
  slug: string;
  title: string;
  guest?: string;
  release: string;
  releaseTitle: string;
  cover: string;
  lyrics?: string;
  single: boolean;
};

export type Track = Song & Recording;
export type Library = Record<string, Track[]>;

export function songPath(track: Song) {
  return track.lyrics ?? "/" + track.release + "/#" + track.slug.split("/")[1];
}

export function shareUrl(track: Song) {
  return "https://music.pepuniverse.com" + songPath(track);
}

// Only public display data goes to the player. The server's master map stays private.
export function playerSongs(catalog: CatalogItem[]): Song[] {
  return catalog.filter(release => release.visibility === "public").flatMap(release => {
    const single = release.kind === "single";
    const songs = single ? [release] : release.tracks ?? [];
    const root = "/" + release.slug + "/";
    return songs.map(song => ({
      slug: release.slug + "/" + song.slug,
      title: song.title,
      guest: "featuredArtists" in song ? song.featuredArtists?.join(", ") : undefined,
      release: release.slug,
      releaseTitle: release.title,
      cover: release.artwork ?? "",
      lyrics: song.lyricsFile ? (single ? root : root + song.slug + "/") : undefined,
      single,
    }));
  });
}

// The album's published order determines its queue even for a partial or
// differently ordered local selection. Never invent a lyric URL for a bonus track.
export function buildLibrary(songs: Song[], versions: Recording[]): Library {
  const files = new Map(versions.map(track => [track.slug, track]));
  if (files.size !== versions.length) throw new Error("Duplicate recording");
  const library: Library = {};
  for (const song of songs) {
    const recording = files.get(song.slug);
    if (!recording) continue;
    files.delete(song.slug);
    (library[song.release] ??= []).push({ ...recording, ...song });
  }
  if (files.size) throw new Error("Unrecognized recording");
  return library;
}
