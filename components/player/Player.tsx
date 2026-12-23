"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "./Icons";
import { PlayerBar } from "./PlayerBar";
import { makeQueue, advance, type Queue } from "./queue";
import { type Recording, clock, openStream } from "./stream";
import { audioSource, canDiscover } from "./capabilities";
import { buildLibrary, type Library, type Song, type Track } from "./library";
import { readBookmark, saveBookmark, type SavedSong } from "./bookmark";
import { newListen } from "./play-count";
import { isRehearsal } from "../rehearsal";

type Player = {
  library: Library;
  allTracks: Track[];
  isAll: boolean;
  startAll: (index: number, shuffle?: boolean) => void;
  saved: SavedSong | null;
  continueSong: (restart?: boolean) => void;
  dismiss: () => void;
  current?: Track;
  playing: boolean;
  finished: boolean;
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
  const listen = useRef(newListen());
  const [library, setLibrary] = useState<Library>({});
  const [saved, setSaved] = useState<SavedSong | null>(null);
  const [release, setRelease] = useState<string | null>(null);
  const allTracks = useMemo(() => Object.values(library).flat(), [library]);
  // A null release keeps a catalog queue active across release boundaries.
  const tracks = release === null ? allTracks : library[release];
  const [issue, setIssue] = useState<string>();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [finished, setFinished] = useState(false);
  const current = queue ? tracks[queue.order[queue.position]] : undefined;

  useEffect(() => {
    // Published builds have to opt in, and only the exact HTTPS origin may do so.
    if (!canDiscover(location, process.env.NEXT_PUBLIC_PEPMUSIC_STREAMING) && !isRehearsal(location.origin)) return;
    const controller = new AbortController();
    async function discover() {
      if (!audioSource(window)) {
        setIssue("This browser can’t play lossless audio here. Try desktop Chrome.");
        return;
      }
      const response = await fetch("/__listen/catalog.json", { signal: controller.signal, cache: "no-store" });
      if (response.status === 404) return;
      if (!response.ok) throw new Error();
      const { tracks: versions }: { tracks: Recording[] } = await response.json();
      const available = buildLibrary(songs, versions);
      if (controller.signal.aborted) return;
      setSaved(readBookmark(Object.values(available).flat()));
      setLibrary(available);
    }
    discover().catch(() => {
      if (!controller.signal.aborted) setIssue("Couldn’t load the recordings. Refresh to reconnect.");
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
    const element = audio.current;
    // A failed seek can precede a bookmark write. If loading the replacement
    // source also fails, retain the target until metadata has arrived.
    if (element && (element.readyState > 0 || element.currentTime > 0)) {
      listen.current.offset = element.currentTime;
    }
    pause();
    setError(true);
  }

  function resume() {
    const element = audio.current!;
    const stream = dispose.current;
    setPlaying(true);
    element.play().catch(reason => {
      if (reason.name !== "AbortError" && stream === dispose.current) failed();
    });
  }

  function play(next: Queue, album = release, attempt = newListen()) {
    const element = audio.current!;
    const list = album === null ? allTracks : library[album];
    const track = list?.[next.order[next.position]];
    if (!track) return;
    dispose.current?.();
    listen.current = attempt;
    setSaved(null);
    setRelease(album);
    setQueue(next);
    setError(false);
    setFinished(false);
    setLoading(true);
    dispose.current = openStream(element, track, failed, album === null, attempt);
    resume();
  }

  function toggle() {
    if (!queue) return;
    if (error) play(queue, release, listen.current);
    else if (audio.current?.ended) play(queue);
    else if (playing) pause();
    else resume();
  }

  function start(album: string, first: number, shuffle = false) {
    play(makeQueue(library[album].length, first, shuffle), album);
  }

  function startAll(first: number, shuffle = false) {
    play(makeQueue(allTracks.length, first, shuffle), null);
  }

  function continueSong(restart = false) {
    if (!saved) return;
    const album = saved.all ? null : saved.track.release;
    const list = album === null ? allTracks : library[album];
    const index = list.indexOf(saved.track);
    if (index < 0) return;
    if (restart) saveBookmark(null);
    play(makeQueue(list.length, index, false), album, newListen(restart ? undefined : saved));
  }

  function dismiss() {
    saveBookmark(null);
    setSaved(null);
  }

  function step(direction: 1 | -1, automatic = false) {
    if (!queue) return;
    const next = advance(queue, direction, automatic);
    if (next) play(next);
    else {
      setFinished(true);
      pause();
    }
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

  const available = allTracks.length > 0;
  const isAll = release === null && !!queue;
  const player = available || issue ? {
    library, allTracks, isAll, current, playing, finished, start, startAll, toggle, pause, issue,
    saved, continueSong, dismiss,
  } : null;
  return <Context.Provider value={player}>
    {children}
    {available && <audio ref={audio} preload="none"
      onEnded={() => { saveBookmark(null); step(1, true); }}
      onWaiting={() => setLoading(true)}
      onPlaying={() => setLoading(false)}
      onPause={event => { if (event.currentTarget.paused && !event.currentTarget.ended) setPlaying(false); }}
      onPlay={() => setPlaying(true)}
    />}
    {queue && current && <PlayerBar
      {...{ audio, tracks, isAll, current, queue, setQueue, playing, loading, error, play, step, toggle }}
      seek={time => { audio.current!.currentTime = time; }}
      setLevel={level => { audio.current!.volume = level; }}
    />}
  </Context.Provider>;
}

export function CatalogActions() {
  const player = usePlayer();
  if (!player) return null;
  if (player.issue) return <p className="local-issue" role="status">{player.issue}</p>;
  const { playing, startAll, toggle, allTracks } = player;
  const isAll = player.isAll && !player.finished;
  return <div className="catalog-actions">
    <button type="button" className="listen-primary" onClick={() => isAll ? toggle() : startAll(0)}>
      <Icon name={isAll && playing ? "pause" : "play"} />
      {isAll ? (playing ? "Pause" : "Resume") : "Play all"}
    </button>
    <button type="button" className="listen-shuffle" onClick={() => startAll(Math.floor(Math.random() * allTracks.length), true)}>
      <Icon name="shuffle" /> Shuffle all
    </button>
  </div>;
}

export function ContinueListening() {
  const player = usePlayer();
  if (!player?.saved) return null;
  const { track, offset } = player.saved;
  return <aside className="continue-listening" aria-label="Continue listening">
    <Image src={track.cover} alt="" width={54} height={54} unoptimized />
    <div className="continue-title">
      <span>Continue listening</span>
      <strong>{track.title}</strong>
      <span>{clock(Math.floor(offset))} of {clock(track.seconds)}</span>
    </div>
    <div className="continue-actions">
      <button type="button" className="listen-primary" onClick={() => player.continueSong()}>
        <Icon name="play" /> Resume
      </button>
      <button type="button" onClick={() => player.continueSong(true)}>Start over</button>
    </div>
    <button type="button" className="continue-clear" aria-label="Clear saved position" title="Clear saved position" onClick={player.dismiss}>
      <Icon name="close" />
    </button>
  </aside>;
}

export function AlbumActions({ release, home = false, ep = false }: {
  release: string; home?: boolean; ep?: boolean;
}) {
  const player = usePlayer();
  if (!player) return null;
  if (player.issue) return <p className="local-issue" role="status">{player.issue}</p>;
  const { library, start, toggle, playing } = player;
  const tracks = library[release];
  if (!tracks?.length) return null;
  const current = !player.finished && !player.isAll && player.current?.release === release;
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
