import type { Metadata, Viewport } from "next";
import { NetworkFooter } from "@/components/NetworkFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { PlayerProvider } from "@/components/player/Player";
import { playerSongs } from "@/components/player/library";
import { growth, growthDate, publicCatalog, publicProjects, publicSingles } from "@/data/catalog";
import "./globals.css";
import "./treeline-archive.css";
import "./treeline-lyrics.css";
import "./player.css";
import "./library.css";
import "./theme.css";

// Run before first paint. The export includes this fixed script in each page's CSP.
const firstTheme = `try{if(localStorage.getItem('pepmusic.theme')==='light')document.documentElement.dataset.theme='light'}catch{}`;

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

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#121313" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: firstTheme }} /></head>
    <body>
      <PlayerProvider songs={playerSongs(publicCatalog)}>
        <SiteHeader projectSlugs={publicProjects.map(item => item.slug)} singleSlugs={publicSingles.map(item => item.slug)} />
        {children}
        <NetworkFooter />
      </PlayerProvider>
    </body></html>
  );
}
