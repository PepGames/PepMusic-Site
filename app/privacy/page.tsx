import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy | PepMusic",
  description: "PepMusic privacy notice.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <main><article className="legal-page section-shell">
      <p className="eyebrow">PEPMUSIC</p><h1>Privacy</h1><p className="legal-updated">Last updated December 23, 2026</p>
      <h2>What this site collects</h2>
      <p>PepMusic has no accounts, forms, purchases, ads or third-party analytics. Play counting is currently limited to the local preview of the PepMusic audio player.</p>
      <h2>How we count plays</h2>
      <p>A song counts once after five seconds of playback. Pauses and buffering stop the clock. Skipping ahead adds no time. Resuming or rewinding continues the same play. A replay or a return to the song after switching tracks can count again after another five seconds.</p>
      <p>Pep keeps private daily totals for each song to see how often it gets played. We save only the song, the date in UTC and the number of plays. These totals stay on the preview computer until deleted. The counter does not store IP addresses, listener IDs or individual listening histories.</p>
      <h2>Playback and cookies</h2>
      <p>The local player uses a session cookie to access the audio. To prevent duplicate counts, the player sends a one-time code when a play qualifies. The server keeps the code in memory until it is used or expires, for up to six hours. Counting adds no tracking cookies.</p>
      <h2>Hosting and technical records</h2><p>Hosting, DNS, and security providers may process standard technical records such as IP addresses, browser information, requested pages, and timestamps to deliver and protect the site.</p>
      <h2>External destinations</h2><p>Links to streaming services and other websites are governed by those services&apos; own privacy practices. PepMusic does not control what they collect after you leave this site.</p>
      <h2>YouTube playback</h2><p>Some song pages offer an optional YouTube player. The player is not loaded until you choose to play the video. Activating it connects your browser to YouTube using YouTube&apos;s privacy-enhanced domain, and YouTube may then process technical information under its own privacy practices.</p>
      <h2>Changes</h2><p>We will update this notice before public play counting begins or we change what we collect.</p>
      <h2>Contact</h2><p>An official privacy contact will be added when PepUniverse business email addresses are established.</p>
    </article></main>
  );
}
