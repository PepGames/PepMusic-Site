"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Icon } from "./player/Icons";
import { songPath, type Song } from "./player/library";
import { usePlayer } from "./player/Player";
import { clock } from "./player/stream";

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function AllSongs({ songs }: { songs: Song[] }) {
  const player = usePlayer();
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const term = normalize(query);
  const matches = songs.filter(song => !term ||
    [song.title, song.releaseTitle, song.guest].some(value => value && normalize(value).includes(term)));
  const playable = new Map(player?.allTracks.map((track, index) => [track.slug, index]));

  return <>
    <div className="song-filter">
      <label>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
        </svg>
        <input ref={search} type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="Song, release or guest" aria-label="Search songs, releases or guests" />
      </label>
      <span role="status">{matches.length} {matches.length === 1 ? "song" : "songs"}</span>
    </div>
    {!matches.length && <div className="song-empty">No songs match your search.
      <button type="button" onClick={() => { setQuery(""); search.current?.focus(); }}>Show all songs</button>
    </div>}
    <ul className="song-rows">{matches.map(song => {
      const index = playable.get(song.slug);
      const selected = player?.current?.slug === song.slug;
      const playing = selected && player?.playing;
      return <li key={song.slug} data-selected={selected}>
        <Image unoptimized src={song.cover} width={52} height={52} alt="" />
        <div className="song-info">
          <Link href={songPath(song)}>{song.title}</Link>
          <small>{song.single ? "Single" : <Link href={"/" + song.release + "/"}>{song.releaseTitle}</Link>}
            {song.guest && " · feat. " + song.guest}
            {playable.size > 0 && index === undefined && " · Audio unavailable"}
          </small>
        </div>
        {song.lyrics && <Link className="song-lyrics" href={song.lyrics} aria-label={song.title + " lyrics"}>Lyrics</Link>}
        {player && index !== undefined && <>
          <span className="song-duration">{clock(player.allTracks[index].seconds)}</span>
          <button type="button" aria-label={(playing ? "Pause " : "Play ") + song.title}
            onClick={() => selected ? player.toggle() : player.startAll(index)}>
            <Icon name={playing ? "pause" : "play"} />
          </button>
        </>}
      </li>;
    })}</ul>
  </>;
}
