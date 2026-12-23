"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "./Icons";
import { PlayerBar } from "./PlayerBar";
import { makeQueue, advance, type Queue } from "./queue";
import { type Recording, clock, openStream, supportsLossless } from "./stream";
import { buildLibrary, type Library, type Song, type Track } from "./library";

type Player = {
  library: Library;
  current?: Track;
  playing: boolean;
  start: (release: string, index: number, shuffle?: boolean) => void;
  toggle: () => void;
  pause: () => void;
  issue?: string;
};

const Context = createContext<Player | null>(null);
export const usePlayer = () => useContext(Context);

export function PlayerProvider({ children, songs }: { children: ReactNode; songs: Song[] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const dispose = useRef<(() => void) | null>(null);
  const [library, setLibrary] = useState<Library>({});
  const [release, setRelease] = useState("");
  const tracks = library[release] ?? [];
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
      const response = await fetch("/__listen/catalog.json", { signal: controller.signal, cache: "no-store" });
      if (response.status === 404) return;
      if (!response.ok) throw new Error();
      const { tracks: versions }: { tracks: Recording[] } = await response.json();
      const available = buildLibrary(songs, versions);
      if (!supportsLossless()) {
        setIssue("This browser can’t play the lossless preview. Open this page in desktop Chrome.");
        return;
      }
      setLibrary(available);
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
    setPlaying(true);
    element.play().catch(reason => {
      if (reason.name !== "AbortError") failed();
    });
  }

  function play(next: Queue, album = release) {
    const element = audio.current!;
    const track = library[album][next.order[next.position]];
    dispose.current?.();
    setRelease(album);
    setQueue(next);
    setError(false);
    setLoading(true);
    dispose.current = openStream(element, track, failed);
    resume();
  }

  function toggle() {
    if (!queue) return;
    if (error || audio.current?.ended) play(queue);
    else if (playing) pause();
    else resume();
  }

  function start(album: string, first: number, shuffle = false) {
    play(makeQueue(library[album].length, first, shuffle), album);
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
      title: current.title, artist: "Pep", album: current.releaseTitle, artwork: [{ src: current.cover }],
    });
    return () => { session.metadata = null; };
  }, [current]);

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

  const available = Object.keys(library).length > 0;
  const player = available || issue ? { library, current, playing, start, toggle, pause, issue } : null;
  return <Context.Provider value={player}>
    {children}
    {available && <audio ref={audio} preload="none"
      onEnded={() => step(1, true)}
      onWaiting={() => setLoading(true)}
      onPlaying={() => setLoading(false)}
      onPause={event => { if (event.currentTarget.paused && !event.currentTarget.ended) setPlaying(false); }}
      onPlay={() => setPlaying(true)}
    />}
    {queue && current && <PlayerBar
      {...{ audio, tracks, current, queue, setQueue, playing, loading, error, play, step, toggle }}
      seek={time => { audio.current!.currentTime = time; }}
      setLevel={level => { audio.current!.volume = level; }}
    />}
  </Context.Provider>;
}

export function AlbumActions({ release, fallback, home = false, ep = false }: {
  release: string; fallback?: ReactNode; home?: boolean; ep?: boolean;
}) {
  const player = usePlayer();
  if (!player) return fallback;
  if (player.issue) return <p className="local-issue" role="status">{player.issue}</p>;
  const { library, start, toggle, playing } = player;
  const tracks = library[release];
  if (!tracks?.length) return fallback;
  const current = player.current?.release === release;
  const shuffle = () => start(release, Math.floor(Math.random() * tracks.length), true);
  return <div className="album-actions">
    <button type="button" className="listen-primary" onClick={() => current ? toggle() : start(release, 0)}>
      <Icon name={current && playing ? "pause" : "play"} />
      {current ? (playing ? "Pause" : "Resume") : ep ? "Play EP" : "Play album"}
    </button>
    <button type="button" className="listen-shuffle" onClick={shuffle}><Icon name="shuffle" /> Shuffle</button>
    {!home && <p>{tracks.length} songs · {clock(tracks.reduce((sum, song) => sum + song.seconds, 0))} · Lossless</p>}
  </div>;
}

export function PlayTrack({ release, slug, reader = false, children }: {
  release: string; slug: string; reader?: boolean; children?: ReactNode;
}) {
  const player = usePlayer();
  const tracks = player?.library[release];
  const index = tracks?.findIndex(track => track.slug === release + "/" + slug) ?? -1;
  if (!player || !tracks || index < 0) return reader && player?.issue ? <p className="local-issue">{player.issue}</p> : children;
  const track = tracks[index];
  const selected = player.current?.slug === track.slug;
  const active = selected && player.playing;
  const action = active ? "Pause" : "Play";
  const button = <button type="button" className={reader ? "listen-primary" : "listen-track"}
    aria-label={action + " " + track.title} onClick={() => selected ? player.toggle() : player.start(release, index)}>
    <Icon name={active ? "pause" : "play"} />
    {reader && action}
  </button>;
  if (reader) return <div className="reader-play">{button}<span>{clock(track.seconds)} · Lossless</span></div>;
  const title = <>{track.title}{track.guest && <small>Featuring {track.guest}</small>}</>;
  return <>
    <div className="track-play" data-selected={selected}>
      {button}
      {track.lyrics ? <Link href={track.lyrics}>{title}</Link> : <span>{title}</span>}
    </div>
    <span className="track-length">{clock(track.seconds)}</span>
    {track.lyrics && <Link className="tl-track-action" href={track.lyrics} aria-label={track.title + " lyrics"}>Lyrics</Link>}
  </>;
}
