import type { Metadata } from "next";
import Image from "next/image";
import { VideoGallery } from "@/components/VideoGallery";
import { musicVideos } from "@/data/music-videos";
import "./videos.css";

const title = "Music videos | PepMusic";
const description = "Watch Pep’s official music videos and explore the songs, lyrics and releases behind them.";
const images = [{ url: musicVideos[0].poster, alt: `Pep in the ${musicVideos[0].title} music video` }];

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/videos" },
  openGraph: { title, description, url: "/videos", images },
  twitter: { card: "summary_large_image", title, description, images },
};

export default function VideosPage() {
  return (
    <main className="tl-videos">
      <header className="video-heading">
        <h1>Music videos</h1>
        <a href="https://www.youtube.com/@PepMusicUniverse" target="_blank" rel="noopener noreferrer">
          <Image unoptimized src="/assets/platforms/youtube.svg" alt="" width={24} height={24} />
          @PepMusicUniverse <span aria-hidden="true">↗</span>
        </a>
      </header>
      <VideoGallery videos={musicVideos} />
    </main>
  );
}
