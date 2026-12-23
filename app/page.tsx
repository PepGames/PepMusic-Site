import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AlbumNotes } from "@/components/AlbumNotes";
import { AlbumActions, CatalogActions, ContinueListening } from "@/components/player/Player";
import { growth, growthDate, publicCatalog } from "@/data/catalog";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  const growthHref = "/" + growth.slug;
  const status = growth.status === "upcoming" ? `Coming ${growthDate}` : "New album";
  return (
    <main className="treeline-home" id="top">
      <section className="landscape" aria-labelledby="artist-title">
        <div className="forest" aria-hidden="true"><img src={growth.artwork} alt="" fetchPriority="high" /></div>
        <div className="artist"><h1 id="artist-title"><span className="by">Music by</span><span className="signature">Pep</span></h1></div>
        <div className="album-spotlight">
          <AlbumNotes title={growth.title} href={growthHref} status={status}>
            <div className="jacket"><img src={growth.artwork} alt={growth.artworkAlt} /></div>
            <div className="notes">
              <p>Album by {growth.artist} · {growthDate}</p>
              <h2 id="album-name">{growth.title}</h2>
              <h3>Track list &amp; lyrics</h3>
              <ol>{growth.tracks?.map(track => (
                <li key={track.slug}>
                  {track.lyricsFile ? <Link href={`${growthHref}/${track.slug}`}>{track.title}</Link> : track.title}
                  {track.featuredArtists?.length ? <small>feat. {track.featuredArtists.join(", ")}</small> : null}
                </li>
              ))}</ol>
              <Link href={growthHref}>Full album notes <span aria-hidden="true">↗</span></Link>
            </div>
          </AlbumNotes>
          <AlbumActions release={growth.slug} home />
          <Link className="album-lyrics" href={growthHref + "/#tracks"}><span>Read lyrics</span> <span aria-hidden="true">→</span></Link>
        </div>
      </section>
      <section className="home-library" id="music" aria-labelledby="library-title">
        <div className="library-tools">
          <h2 id="library-title"><Link href="/archive">Music</Link></h2>
          <Link href="/songs">All songs <span aria-hidden="true">→</span></Link>
          <CatalogActions />
        </div>
        <ContinueListening />
        <nav aria-labelledby="library-title">{publicCatalog.map(release => (
          <Link href={"/" + release.slug} key={release.slug}>
            <span>{release.slug === "two-halves-and-two-paths" ? <>Two Halves<br /> and Two Paths</> : release.title}</span>
            <Image unoptimized src={release.artwork!} alt="" width={88} height={88} />
          </Link>
        ))}</nav>
      </section>
    </main>
  );
}
