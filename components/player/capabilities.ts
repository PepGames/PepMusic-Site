export function canDiscover(location: Pick<Location, "hostname" | "origin">, enabled: string | undefined) {
  return location.hostname === "127.0.0.1" ||
    (enabled === "1" && location.origin === "https://music.pepuniverse.com");
}

// WebKit can cache a failed lowercase probe for both spellings. Check the
// registered MP4 identifier first on both APIs (WebKit bug 260491).
const formats = ['audio/mp4; codecs="fLaC"', 'audio/mp4; codecs="flac"'];

type Surface = {
  crypto?: Crypto;
  MediaSource?: typeof MediaSource;
  ManagedMediaSource?: typeof MediaSource;
};

export function audioSource(browser: Surface) {
  if (!browser.crypto?.subtle) return null;
  for (const mime of formats) {
    if (browser.MediaSource?.isTypeSupported?.(mime)) return { Source: browser.MediaSource, managed: false, mime };
    if (browser.ManagedMediaSource?.isTypeSupported?.(mime)) return { Source: browser.ManagedMediaSource, managed: true, mime };
  }
  return null;
}

export function playbackIssue(browser: Surface) {
  if (!browser.crypto?.subtle) return "Playback needs a secure connection. Reopen the site over HTTPS.";
  if (!browser.MediaSource && !browser.ManagedMediaSource) {
    return "This browser lacks streaming support. On iPhone, use Safari with iOS 17.1 or later.";
  }
  return "This browser can’t stream FLAC in MP4. Try updating your browser or device.";
}
