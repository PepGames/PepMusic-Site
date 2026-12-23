"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeSwitch } from "./ThemeSwitch";

export function SiteHeader({ projectSlugs, singleSlugs }: { projectSlugs: string[]; singleSlugs: string[] }) {
  const path = usePathname();
  const [section, track] = path.split("/").filter(Boolean);
  const lyrics = section === "lyrics" || singleSlugs.includes(section) || (projectSlugs.includes(section) && Boolean(track));
  const archive = section === "archive" || section === "songs" || (projectSlugs.includes(section) && !track);
  return (
    <header className="masthead">
      <Link className="brand" href="/" aria-current={!section ? "page" : undefined}>PepMusic</Link>
      <nav aria-label="Music navigation">
        <Link href="/archive" aria-current={archive ? (section === "archive" ? "page" : "location") : undefined}
          onNavigate={event => {
            if (section === "archive" && window.location.hash) {
              event.preventDefault();
              window.location.hash = "";
            }
          }}>Music</Link>
        <Link href="/videos" aria-current={section === "videos" ? "page" : undefined}>Videos</Link>
        <Link href="/lyrics" aria-current={lyrics ? (section === "lyrics" ? "page" : "location") : undefined}>Lyrics</Link>
      </nav>
      <ThemeSwitch />
    </header>
  );
}
