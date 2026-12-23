export function canDiscover(location: Pick<Location, "hostname" | "origin">, enabled: string | undefined) {
  return location.hostname === "127.0.0.1" ||
    (enabled === "1" && location.origin === "https://music.pepuniverse.com");
}

export const mime = 'audio/mp4; codecs="flac"';

type Surface = {
  crypto?: Crypto;
  MediaSource?: typeof MediaSource;
  ManagedMediaSource?: typeof MediaSource;
};

export function audioSource(browser: Surface) {
  if (!browser.crypto?.subtle) return null;
  if (browser.MediaSource?.isTypeSupported?.(mime)) return { Source: browser.MediaSource, managed: false };
  if (browser.ManagedMediaSource?.isTypeSupported?.(mime)) return { Source: browser.ManagedMediaSource, managed: true };
  return null;
}
