"use client";

import Link from "next/link";
import Image from "next/image";
import type { MusicVideo } from "@/data/music-videos";
import { useVideoPlayback, YouTubeFrame } from "./SongMedia";

export function VideoGallery({ videos }: { videos: MusicVideo[] }) {
  const { activeId, play, close } = useVideoPlayback();
  return (
    <div className="video-gallery">
      {videos.map(({ id, title, slug, duration, poster, release, releaseSlug }, index) => (
        <article key={id} id={slug} aria-labelledby={`${slug}-title`}>
          {activeId === id ? (
            <YouTubeFrame id={id} title={`${title} by Pep — Official Music Video`} />
          ) : (
            <button className="video-poster" type="button" onClick={() => play(id)}
              aria-label={`Play ${title} on YouTube, ${duration}`}>
              <Image unoptimized src={poster} alt="" width={1280} height={720} loading={index < 2 ? "eager" : "lazy"} />
              <span className="video-play" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                  <path d="M7 3.8v16.4l13-8.2z" />
                </svg>
              </span>
              <span className="video-duration">{duration}</span>
            </button>
          )}
          <div className="video-caption">
            <h2 id={`${slug}-title`}>{title}</h2>
            <Link className="video-lyrics" href={`/${releaseSlug}/${slug}`} aria-label={`Lyrics for ${title}`}>Lyrics</Link>
            <Link className="video-release" href={`/${releaseSlug}`}>{release}</Link>
            <a className="video-watch" href={`https://www.youtube.com/watch?v=${id}`}
              target="_blank" rel="noopener noreferrer" aria-label={`Watch ${title} on YouTube`}>
              YouTube <span aria-hidden="true">↗</span>
            </a>
          </div>
          {activeId === id && (
            <button type="button" className="video-close" onClick={event => {
              const article = event.currentTarget.closest("article");
              close();
              requestAnimationFrame(() => article?.querySelector<HTMLButtonElement>(".video-poster")?.focus({ preventScroll: true }));
            }}>Close video</button>
          )}
        </article>
      ))}
    </div>
  );
}
