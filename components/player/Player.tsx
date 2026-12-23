"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "./Icons";
import { PlayerBar } from "./PlayerBar";
import { makeQueue, advance, type Queue } from "./queue";
import { type Recording, clock, openStream, supportsLossless } from "./stream";

type Song = { slug: string; title: string; guest?: string };
export type Track = Song & Recording;
type Player = {
  tracks: Track[];
  current?: Track;
  playing: boolean;
  start: (index: number, shuffle?: boolean) => void;
  toggle: () => void;
  pause: () => void;
  issue?: string;
};

const Context = createContext<Player | null>(null);
export const usePlayer = () => useContext(Context);

export function PlayerProvider({ children, songs, cover }: { children: ReactNode; songs: Song[]; cover: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const dispose = useRef<(() => void) | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [issue, setIssue] = useState<string>();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const current = queue ? tracks[queue.order[queue.position]] : undefined;

  useEffect(() => {
    // The static site has no audio service. Opt in only on the loopback server.
    if (location.hostname !== "127.0.0.1") return;
    const controller = new AbortController();
    async function discover() {
      const response = await fetch("/__listen/growth.json", { signal: controller.signal, cache: "no-store" });
      if (response.status === 404) return;
      if (!response.ok) throw new Error();
      const { tracks: versions }: { tracks: Recording[] } = await response.json();
      if (versions.length !== songs.length || versions.some((track, i) => track.slug !== songs[i]?.slug)) throw new Error();
      if (!supportsLossless()) {
        setIssue("This browser can’t play the lossless preview. Open this page in desktop Chrome.");
        return;
      }
      setTracks(songs.map((song, i) => ({ ...song, ...versions[i] })));
    }
    discover().catch(() => {
      if (!controller.signal.aborted) setIssue("Couldn’t load the local recordings. Refresh to reconnect.");
    });
    return () => controller.abort();
  }, [songs]);

  useEffect(() => () => dispose.current?.(), []);

  function pause() {
    audio.current?.pause();
    setPlaying(false);
    setLoading(false);
  }

  function failed() {
    pause();
    setError(true);
  }

  function resume() {
    const element = audio.current!;
    if (element.ended) element.currentTime = 0;
    setPlaying(true);
    element.play().catch(reason => {
      if (reason.name !== "AbortError") failed();
    });
  }

  function play(next: Queue) {
    const element = audio.current!;
    const track = tracks[next.order[next.position]];
    dispose.current?.();
    setQueue(next);
    setError(false);
    setLoading(true);
    dispose.current = openStream(element, track, failed);
    resume();
  }

  function toggle() {
    if (!queue) return;
    if (error) play(queue);
    else if (playing) pause();
    else resume();
  }

  function start(first: number, shuffle = false) {
    play(makeQueue(tracks.length, first, shuffle));
  }

  function step(direction: 1 | -1, automatic = false) {
    if (!queue) return;
    const next = advance(queue, direction, automatic);
    if (next) play(next);
    else pause();
  }

  useEffect(() => {
    if (!current || !("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({
      title: current.title, artist: "Pep", album: "Growth", artwork: [{ src: cover }],
    });
    return () => { session.metadata = null; };
  }, [cover, current]);

  useEffect(() => {
    if (!current || !("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => { if (!playing) toggle(); }],
      ["pause", pause],
      ["nexttrack", () => step(1)],
      ["previoustrack", () => step(-1)],
      ["seekto", ({ seekTime }) => {
        if (seekTime !== undefined && audio.current) audio.current.currentTime = seekTime;
      }],
    ];
    for (const [action, handler] of actions) {
      try { session.setActionHandler(action, handler); } catch { /* Optional on some platforms. */ }
    }
    return () => {
      for (const [action] of actions) {
        try { session.setActionHandler(action, null); } catch { /* Unsupported action. */ }
      }
    };
  });

  const player = tracks.length || issue ? { tracks, current, playing, start, toggle, pause, issue } : null;
  return <Context.Provider value={player}>
    {children}
    {!!tracks.length && <audio ref={audio} preload="none"
      onEnded={() => step(1, true)}
      onWaiting={() => setLoading(true)}
      onPlaying={() => setLoading(false)}
      onPause={event => { if (event.currentTarget.paused && !event.currentTarget.ended) setPlaying(false); }}
      onPlay={() => setPlaying(true)}
    />}
    {queue && current && <PlayerBar
      {...{ audio, tracks, current, cover, queue, setQueue, playing, loading, error, play, step, toggle }}
      seek={time => { audio.current!.currentTime = time; }}
      setLevel={level => { audio.current!.volume = level; }}
    />}
  </Context.Provider>;
}

export function AlbumActions({ fallback, home = false }: { fallback?: ReactNode; home?: boolean }) {
  const player = usePlayer();
  if (!player) return fallback;
  if (player.issue) return <p className="local-issue" role="status">{player.issue}</p>;
  const { tracks, start, toggle, playing, current } = player;
  const shuffle = () => start(Math.floor(Math.random() * tracks.length), true);
  return <div className="album-actions">
    <button type="button" className="listen-primary" onClick={() => current ? toggle() : start(0)}>
      <Icon name={playing ? "pause" : "play"} />
      {current ? (playing ? "Pause" : "Resume") : "Play album"}
    </button>
    <button type="button" className="listen-shuffle" onClick={shuffle}><Icon name="shuffle" /> Shuffle</button>
    {!home && <p>{tracks.length} songs · {clock(tracks.reduce((sum, song) => sum + song.seconds, 0))} · Lossless</p>}
  </div>;
}

export function PlayTrack({ slug, reader = false, children }: { slug: string; reader?: boolean; children?: ReactNode }) {
  const player = usePlayer();
  const index = player?.tracks.findIndex(track => track.slug === slug) ?? -1;
  if (!player || index < 0) return reader && player?.issue ? <p className="local-issue">{player.issue}</p> : children;
  const track = player.tracks[index];
  const selected = player.current?.slug === slug;
  const active = selected && player.playing;
  const action = active ? "Pause" : "Play";
  const button = <button type="button" className={reader ? "listen-primary" : "listen-track"}
    aria-label={action + " " + track.title} onClick={() => selected ? player.toggle() : player.start(index)}>
    <Icon name={active ? "pause" : "play"} />
    {reader && action}
  </button>;
  if (reader) return <div className="reader-play">{button}<span>{clock(track.seconds)} · Lossless</span></div>;
  return <>
    <div className="track-play" data-selected={selected}>
      {button}
      <Link href={"/growth/" + slug + "/"}>{track.title}{track.guest && <small>Featuring {track.guest}</small>}</Link>
    </div>
    <span className="track-length">{clock(track.seconds)}</span>
    <Link className="tl-track-action" href={"/growth/" + slug + "/"} aria-label={track.title + " lyrics"}>Lyrics</Link>
  </>;
}
