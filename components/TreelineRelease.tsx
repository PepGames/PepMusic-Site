import Link from "next/link";
import Image from "next/image";
import { SongMedia } from "@/components/SongMedia";
import { AlbumActions, PlayTrack } from "@/components/player/Player";
import { formatKind, getReleaseNeighbors, type CatalogItem } from "@/data/catalog";

const fullDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export default function TreelineRelease({ release }: { release: CatalogItem }) {
  const { previous, next } = getReleaseNeighbors(release.slug);
  const format = formatKind(release.kind);
  const date = release.releaseDate ? fullDate.format(new Date(release.releaseDate + "T00:00:00Z")) : release.year;
  const archiveUrl = `/archive/#${release.year}`;
  return (
    <main className="tl-release" data-release={release.slug}>
      <Link className="tl-year-return" href={archiveUrl}>← {release.year} releases</Link>
      <div className="tl-release-spread">
        <header className="tl-record">
          <p className="tl-record-meta">{release.status === "upcoming" ? `Upcoming ${format.toLowerCase()}` : format} · {date}</p>
          <h1>{release.title}</h1>
          <img className="tl-record-cover" src={release.artwork} alt={release.artworkAlt} width="520" height="520" />
          <AlbumActions release={release.slug} ep={release.kind === "ep"} />
          {release.youtubePlaylist && (
            <a className="song-video-external tl-playlist" href={`https://www.youtube.com/playlist?list=${release.youtubePlaylist}`}
              target="_blank" rel="noopener noreferrer">
              <Image className="platform-icon" src="/assets/platforms/youtube.svg" alt="" width={24} height={24} unoptimized />
              <span>YouTube playlist<span className="sr-only"> for {release.title} (opens in a new tab)</span> <span aria-hidden="true">↗</span></span>
            </a>
          )}
        </header>

        <section className="tl-tracks" id="tracks" aria-labelledby="tracks-title">
          <h2 id="tracks-title">Track list</h2>
          <ol>{release.tracks?.map((track) => {
            const row = track.lyricsFile ? (
                <Link className="tl-song" href={`/${release.slug}/${track.slug}`}>
                  <span>{track.title}{track.featuredArtists?.length ? <small>Featuring {track.featuredArtists.join(", ")}</small> : null}</span>
                  <span className="tl-track-action">Lyrics</span>
                </Link>
              ) : (
                <div className="tl-song">
                  <span>{track.title}{track.featuredArtists?.length ? <small>Featuring {track.featuredArtists.join(", ")}</small> : null}</span>
                  {track.duration ? <small>{track.duration}</small> : null}
                </div>
              );
            return <li key={track.slug} id={track.slug}>
              <PlayTrack release={release.slug} slug={track.slug}>{row}</PlayTrack>
            </li>;
          })}</ol>
        </section>
      </div>

      <section className="tl-release-notes" aria-labelledby="notes-title">
        <h2 id="notes-title">About {release.title}</h2>
        <p>{release.description ?? release.summary}</p>
        {release.story?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        <p>{release.artist} · {date} · {format}</p>
        <SongMedia video={release.video} />
      </section>
      <nav className="tl-catalog-nav" aria-label="Catalog navigation">
        {previous && <Link href={`/${previous.slug}`}>← {previous.title}</Link>}
        {next ? <Link href={`/${next.slug}`}>{next.title} →</Link> : <Link href="/archive/">All releases →</Link>}
      </nav>
    </main>
  );
}
