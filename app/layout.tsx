import type { Metadata, Viewport } from "next";
import { NetworkFooter } from "@/components/NetworkFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { PlayerProvider } from "@/components/player/Player";
import { growth, growthDate, publicProjects, publicSingles } from "@/data/catalog";
import "./globals.css";
import "./treeline-archive.css";
import "./treeline-lyrics.css";
import "./player.css";

const title = `PepMusic | ${growth.title} — ${growthDate}`;
const description = `Read lyrics and credits for all ten songs on ${growth.title}, Pep’s new album ${growth.status === "upcoming" ? "coming" : "released"} ${growthDate}.`;

export const metadata: Metadata = {
  metadataBase: new URL("https://music.pepuniverse.com"),
  title,
  description,
  icons: { icon: "/favicon.png", shortcut: "/favicon.png" },
  openGraph: {
    title,
    description,
    type: "website",
    siteName: "PepMusic",
    url: "/",
    images: [{ url: growth.artwork!, alt: growth.artworkAlt }],
  },
  twitter: {
    card: "summary",
    title,
    description,
    images: [growth.artwork!],
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#e8f1ee" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en"><body>
      <PlayerProvider cover={growth.artwork!} songs={growth.tracks!.map(({ slug, title, featuredArtists }) =>
        ({ slug, title, guest: featuredArtists?.join(", ") }))}>
        <SiteHeader projectSlugs={publicProjects.map(item => item.slug)} singleSlugs={publicSingles.map(item => item.slug)} />
        {children}
        <NetworkFooter />
      </PlayerProvider>
    </body></html>
  );
}
