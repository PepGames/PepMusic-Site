"use client";

import { useSyncExternalStore, type ReactNode } from "react";

function subscribe(refresh: () => void) {
  window.addEventListener("hashchange", refresh);
  window.addEventListener("popstate", refresh);
  return () => {
    window.removeEventListener("hashchange", refresh);
    window.removeEventListener("popstate", refresh);
  };
}

// Client navigation can change the URL without updating CSS :target.
// Leave the static sections to CSS until the browser supplies the actual hash.
export function ArchiveYears({ years, children }: { years: number[]; children: ReactNode[] }) {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => null);
  const active = years.find(year => hash === "#" + year) ?? years[0];
  return (
    <div className="tl-eras" data-ready={hash === null ? undefined : true}>
      {years.map((year, index) => (
        <section className="tl-era" id={String(year)} key={year} aria-labelledby={`year-${year}`}
          tabIndex={-1} hidden={hash !== null && year !== active}>
          {children[index]}
        </section>
      ))}
    </div>
  );
}
