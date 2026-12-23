"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { usePlayer } from "./player/Player";
import type { YouTubeVideo } from "@/data/catalog";
import type { MusicVideo } from "@/data/music-videos";

type SongMediaProps = {
  video?: YouTubeVideo;
  musicVideo?: MusicVideo;
  artwork?: string;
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
  frame?.scrollIntoView({ block: "nearest" });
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

function YouTubeLink({ id, label }: { id: string; label?: string }) {
  return (
    <a className="song-video-external" href={`https://www.youtube.com/watch?v=${id}`} target="_blank"
      rel="noopener noreferrer" aria-label={label} title={label}>
      <img className="platform-icon" src="/assets/platforms/youtube.svg" alt="" width="24" height="24" />
      <span className={label ? "sr-only" : undefined}>Open on YouTube <span aria-hidden="true">↗</span></span>
    </a>
  );
}

export function SongMedia({ video, musicVideo, artwork }: SongMediaProps) {
  const { activeId, play, close } = useVideoPlayback();
  const trigger = useRef<HTMLButtonElement>(null);
  if (!video) return null;

  if (musicVideo && artwork) {
    const options = [
      { id: video.id, label: "Official audio", image: artwork },
      { id: musicVideo.id, label: "Music video", image: musicVideo.poster },
    ];
    const active = options.find(item => item.id === activeId);
    return (
      <section className="song-video song-media-pair" aria-label={`${video.title} on YouTube`}>
        {options.map(({ id, label, image }) => (
          <div className="song-media-option" key={id}>
            <button type="button" aria-label={`Play ${video.title} — ${label}`} aria-pressed={id === activeId}
              onClick={event => {
                trigger.current = event.currentTarget;
                if (id === activeId) close();
                else play(id);
              }}>
              <span className="song-media-art">
                <Image unoptimized src={image} alt="" fill />
                <svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor" aria-hidden="true">
                  <path d={id === activeId ? "M7 7h10v10H7z" : "M8 5v14l11-7z"} />
                </svg>
              </span>
              <span className="song-media-label">{label}</span>
            </button>
            <YouTubeLink id={id} label={`Open ${musicVideo.title} — ${label} on YouTube`} />
          </div>
        ))}
        {active && (
          <div className="song-media-player">
            <YouTubeFrame key={active.id} id={active.id} title={`${video.title} — ${active.label}`} />
            <button type="button" onClick={() => {
              close();
              trigger.current?.focus({ preventScroll: true });
            }}>Close player</button>
          </div>
        )}
      </section>
    );
  }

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
      <YouTubeLink id={video.id} />
    </section>
  );
}
