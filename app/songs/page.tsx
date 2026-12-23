import type { Metadata } from "next";
import Link from "next/link";
import { AllSongs } from "@/components/AllSongs";
import { CatalogActions, ContinueListening } from "@/components/player/Player";
import { playerSongs } from "@/components/player/library";
import { publicCatalog } from "@/data/catalog";

const title = "All songs | PepMusic";
const description = "Find a song by Pep, browse releases and read lyrics and credits.";
export const metadata: Metadata = {
  title, description, alternates: { canonical: "/songs" },
  openGraph: { title, description, url: "/songs" },
  twitter: { card: "summary", title, description },
};

export default function SongsPage() {
  return <main className="song-library">
    <Link href="/archive" className="library-back">← Music by year</Link>
    <div className="library-tools">
      <h1>All songs</h1>
      <CatalogActions />
    </div>
    <ContinueListening />
    <AllSongs songs={playerSongs(publicCatalog)} />
  </main>;
}
