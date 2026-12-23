"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type TurnstileApi = {
  ready: (callback: () => void) => void;
  render: (container: HTMLElement, options: {
    sitekey: string;
    action: "contact";
    size: "flexible" | "compact";
    retry: "never";
    "refresh-expired": "never";
    "refresh-timeout": "never";
    "response-field": false;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => boolean;
    "timeout-callback": () => void;
    "unsupported-callback": () => void;
  }) => string | undefined;
  remove: (widget: string) => void;
};

// Load once across client navigation and React's development remounts. A failed
// request is discarded so a retry can load a fresh copy after reconnecting.
let pending: Promise<TurnstileApi> | undefined;
function loadTurnstile() {
  if (pending) return pending;
  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  pending = new Promise<TurnstileApi>((resolve, reject) => {
    const timeout = window.setTimeout(fail, 15000);
    function fail() {
      window.clearTimeout(timeout);
      reject(new Error("Verification unavailable"));
    }
    script.onerror = fail;
    script.onload = () => {
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (!api) return fail();
      api.ready(() => {
        window.clearTimeout(timeout);
        resolve(api);
      });
    };
    document.head.append(script);
  }).catch(error => {
    script.remove();
    pending = undefined;
    throw error;
  });
  return pending;
}

export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (value: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const notify = useEffectEvent(onToken);

  useEffect(() => {
    const target = container.current;
    if (!target || !siteKey.trim()) return;
    let active = true;
    let remove: (() => void) | undefined;
    function fail(message = "Verification failed. Check your connection and try again.") {
      if (active) {
        active = false;
        notify("");
        setError(message);
      }
      return true;
    }

    loadTurnstile().then(api => {
      if (!active) return;
      const widget = api.render(target, {
        sitekey: siteKey.trim(),
        action: "contact",
        size: target.clientWidth < 300 ? "compact" : "flexible",
        retry: "never",
        "refresh-expired": "never",
        "refresh-timeout": "never",
        "response-field": false,
        callback: token => { if (active) notify(token); },
        "error-callback": () => fail(),
        "expired-callback": () => fail("Verification expired. Please verify again."),
        "timeout-callback": () => fail("Verification timed out. Please verify again."),
        "unsupported-callback": () => fail("Verification needs a supported browser. Try a different browser."),
      });
      if (!widget) return fail();
      remove = () => api.remove(widget);
    }).catch(() => fail());

    return () => {
      active = false;
      notify("");
      remove?.();
    };
  }, [siteKey, attempt]);

  if (!siteKey.trim()) return null;
  return (
    <div className="contact-turnstile">
      <div ref={container} hidden={Boolean(error)} />
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => { setError(""); setAttempt(value => value + 1); }}>Retry verification</button>
        </div>
      )}
    </div>
  );
}
