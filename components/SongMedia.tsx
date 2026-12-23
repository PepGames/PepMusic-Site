"use client";

import { useState } from "react";
import { usePlayer } from "./player/Player";
import type { YouTubeVideo } from "@/data/catalog";

type SongMediaProps = {
  video?: YouTubeVideo;
};

// Only one YouTube frame can be active in a gallery. Resuming PepMusic
// audio unmounts that frame, including any sound playing inside it.
export function useVideoPlayback() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const player = usePlayer();
  if (player?.playing && activeId) setActiveId(null);
  function play(id: string) {
    player?.pause();
    setActiveId(id);
  }
  return { activeId, play, close: () => setActiveId(null) };
}

function focusFrame(frame: HTMLIFrameElement | null) {
  frame?.focus({ preventScroll: true });
}

export function YouTubeFrame({ id, title }: YouTubeVideo) {
  return (
    <iframe
      ref={focusFrame}
      src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
      title={title}
      referrerPolicy="strict-origin"
      allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
    />
  );
}

export function SongMedia({ video }: SongMediaProps) {
  const { activeId, play } = useVideoPlayback();
  if (!video) return null;

  const watchUrl = `https://www.youtube.com/watch?v=${video.id}`;

  return (
    <section className="song-video" aria-label={`${video.title} video`}>
      {activeId === video.id ? (
        <YouTubeFrame {...video} />
      ) : (
        <button type="button" className="song-video-facade" onClick={() => play(video.id)} aria-label={`Play ${video.title}`}>
          <span className="song-video-orbit" aria-hidden="true" />
          <span className="song-video-play" aria-hidden="true">▶</span>
          <span className="song-video-copy"><small>OFFICIAL AUDIO</small><strong>{video.title}</strong><span>Play video</span></span>
        </button>
      )}
      <a className="song-video-external" href={watchUrl} target="_blank" rel="noopener noreferrer">
        <img className="platform-icon" src="/assets/platforms/youtube.svg" alt="" width="24" height="24" />Open on YouTube <span aria-hidden="true">↗</span>
      </a>
    </section>
  );
}
