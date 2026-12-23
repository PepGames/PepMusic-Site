"use client";

import { useEffect, useState } from "react";

const key = "pepmusic.theme";

export function ThemeSwitch() {
  const [dark, setDark] = useState(true);

  function apply(isDark: boolean) {
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isDark ? "#121313" : "#e8f1ee");
    setDark(isDark);
  }

  useEffect(() => {
    function sync(event?: StorageEvent) {
      if (event?.key && event.key !== key) return;
      try { apply(localStorage.getItem(key) !== "light"); } catch { /* Keep this tab's theme. */ }
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function toggle() {
    apply(!dark);
    try { localStorage.setItem(key, dark ? "light" : "dark"); } catch { /* Use this tab only. */ }
  }

  return <button type="button" className="theme-switch" aria-label="Dark mode" aria-pressed={dark}
    title={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={toggle}>
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="moon" d="M20.7 13.6A9 9 0 0 1 10.4 3.3a9 9 0 1 0 10.3 10.3Z" />
      <g className="sun"><circle cx="12" cy="12" r="4.1" /><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M19.8 4.2l-2.1 2.1M6.3 17.7l-2.1 2.1" /></g>
    </svg>
  </button>;
}
