import type { PlatformName } from "@/data/catalog";

const icons = {
  Spotify: "spotify",
  "Apple Music": "applemusic",
  "YouTube Music": "youtubemusic",
  SoundCloud: "soundcloud",
  YouTube: "youtube",
} satisfies Record<PlatformName | "YouTube", string>;

export function PlatformIcon({ platform }: { platform: keyof typeof icons }) {
  return <img className="platform-icon" src={`/assets/platforms/${icons[platform]}.svg`} alt="" width="24" height="24" />;
}
