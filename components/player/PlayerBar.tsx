import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Icon } from "./Icons";
import { shareUrl, songPath, type Track } from "./library";
import { clock } from "./stream";
import { setShuffle, type Queue } from "./queue";

type BarProps = {
  audio: RefObject<HTMLAudioElement | null>;
  queue: Queue;
  tracks: Track[];
  isAll: boolean;
  current: Track;
  playing: boolean;
  loading: boolean;
  error: boolean;
  toggle: () => void;
  step: (direction: 1 | -1) => void;
  play: (queue: Queue) => void;
  setQueue: (queue: Queue) => void;
  seek: (time: number) => void;
  setLevel: (level: number) => void;
};

function Timeline({ audio, current, seek }: Pick<BarProps, "audio" | "current" | "seek">) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const element = audio.current!;
    const update = () => setSeconds(element.currentTime);
    element.addEventListener("timeupdate", update);
    return () => element.removeEventListener("timeupdate", update);
  }, [audio]);
  const { seconds: length } = current;
  return <div className="player-time">
    <span>{clock(Math.floor(seconds))}</span>
    <input type="range" aria-label="Seek" min="0" max={length} step="0.1" value={seconds}
      aria-valuetext={clock(seconds) + " of " + clock(length)}
      style={{ "--progress": Math.min(100, 100 * seconds / length) + "%" } as CSSProperties}
      onChange={event => {
        const value = event.currentTarget.valueAsNumber;
        if (audio.current?.readyState) {
          seek(value);
          setSeconds(value);
        }
      }} />
    <span>{clock(length)}</span>
  </div>;
}

function ShareSong({ track }: { track: Track }) {
  const url = shareUrl(track);
  const [copied, setCopied] = useState(false);
  const timeout = useRef<number | undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const link = useRef<HTMLInputElement>(null);
  useEffect(() => () => window.clearTimeout(timeout.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      window.clearTimeout(timeout.current);
      setCopied(true);
      timeout.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      dialog.current?.showModal();
      link.current?.select();
    }
  }

  return <>
    <button type="button" aria-label="Share song" title="Copy song link" onClick={copy}><Icon name="share" /></button>
    <span className="player-feedback" role="status">{copied && "Link copied"}</span>
    <dialog className="player-share" ref={dialog} aria-labelledby="share-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div>
        <header>
          <h2 id="share-title">Share {track.title}</h2>
          <button type="button" aria-label="Close sharing" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </header>
        <label>Copy this song link
          <input type="text" ref={link} value={url} readOnly onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} />
        </label>
      </div>
    </dialog>
  </>;
}

export function PlayerBar({ audio, queue, tracks, isAll, current, playing, loading, error, toggle, step, play, setQueue, seek, setLevel }: BarProps) {
  const [compact, setCompact] = useState(false);
  const [volume, setVolume] = useState(1);
  const previousVolume = useRef(1);
  const dialog = useRef<HTMLDialogElement>(null);
  const bar = useRef<HTMLElement>(null);
  const { shuffle, repeat, position, order } = queue;
  const release = "/" + current.release + "/";
  const status = error ? "Couldn’t play. Retry" : loading && playing ? "Loading…" :
    "Lossless · " + current.bits + "-bit / " + current.rate / 1000 + " kHz";
  useEffect(() => {
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--bar-height", bar.current!.offsetHeight + "px");
    });
    observer.observe(bar.current!);
    return () => { observer.disconnect(); root.style.removeProperty("--bar-height"); };
  }, []);

  function changeVolume(value: number) {
    setLevel(value);
    if (value) previousVolume.current = value;
    setVolume(value);
  }

  function openQueue() {
    dialog.current?.showModal();
    dialog.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "center" });
  }

  return <section className="player" aria-label="Music player" ref={bar} data-compact={compact}>
    <div className="player-song">
      <Link href={release} aria-label={current.releaseTitle + (current.single ? " single" : " track list")}>
        <img src={current.cover} width="60" height="60" alt="" />
      </Link>
      <div aria-live="polite">
        <Link className="player-title" href={songPath(current)}>{current.title}</Link>
        {error ? <button type="button" onClick={toggle} className="retry">{status}</button> : <small>{status}</small>}
      </div>
    </div>
    <div className="player-controls">
      <button type="button" aria-label="Shuffle queue" aria-pressed={shuffle} className="player-mode"
        onClick={() => setQueue(setShuffle(queue, !shuffle))}><Icon name="shuffle" /></button>
      <button type="button" aria-label="Previous track" onClick={() => step(-1)}><Icon name="previous" /></button>
      <button type="button" className="player-toggle" aria-label={error ? "Retry playback" : playing ? "Pause" : "Play"} onClick={toggle}>
        <Icon name={playing ? "pause" : "play"} />
      </button>
      <button type="button" aria-label="Next track" onClick={() => step(1)}><Icon name="next" /></button>
      <button type="button" aria-label={"Repeat: " + repeat} className="player-mode" aria-pressed={repeat !== "off"}
        onClick={() => setQueue({ ...queue, repeat: repeat === "off" ? "all" : repeat === "all" ? "one" : "off" })}>
        <Icon name={repeat === "one" ? "one" : "repeat"} />
      </button>
    </div>
    <Timeline key={current.slug} audio={audio} current={current} seek={seek} />
    <div className="player-volume">
      <button type="button" aria-label={volume ? "Mute" : "Unmute"} onClick={() => changeVolume(volume ? 0 : previousVolume.current)}>
        <Icon name={volume ? "speaker" : "muted"} />
      </button>
      <input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={volume}
        aria-valuetext={Math.round(volume * 100) + "%"}
        style={{ "--progress": volume * 100 + "%" } as CSSProperties}
        onChange={event => changeVolume(event.currentTarget.valueAsNumber)} />
    </div>
    <div className="player-actions">
      {current.lyrics && <Link href={current.lyrics} className="player-lyrics">Lyrics</Link>}
      <ShareSong key={current.slug} track={current} />
      <button type="button" aria-label="Open queue" aria-haspopup="dialog" onClick={openQueue}><Icon name="queue" /></button>
      <button type="button" aria-label={compact ? "Expand player" : "Collapse player"} aria-expanded={!compact}
        onClick={() => setCompact(!compact)}><Icon name={compact ? "up" : "down"} /></button>
    </div>
    <dialog className="player-queue" ref={dialog} aria-labelledby="queue-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div>
        <header>
          <h2 id="queue-title">Queue</h2>
          <span>{isAll ? "All songs" : current.releaseTitle} · {position + 1} of {order.length}</span>
          <button type="button" aria-label="Close queue" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </header>
        <ol>{order.map((index, i) => {
          const track = tracks[index];
          return <li key={track.slug}>
            <button type="button" aria-current={i === position ? "true" : undefined} onClick={() => {
              if (position === i) toggle();
              else play({ ...queue, position: i });
              dialog.current?.close();
            }}>
              <Icon name={i === position && playing ? "pause" : "play"} />
              <span>{track.title}{isAll && <small>{track.single ? "Single" : track.releaseTitle}</small>}</span><small>{clock(track.seconds)}</small>
            </button>
          </li>;
        })}</ol>
      </div>
    </dialog>
  </section>;
}
