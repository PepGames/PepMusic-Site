import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy | PepMusic",
  description: "PepMusic privacy notice.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <main><article className="legal-page section-shell">
      <p className="eyebrow">PEPMUSIC</p>
      <h1>Privacy</h1>
      <p className="legal-updated">Effective December 23, 2026. We post changes here with a new effective date.</p>
      <h2>Site access</h2>
      <p>Our hosting and security providers may process your IP address, browser details, requested pages and access times to deliver and protect PepMusic.</p>
      <h2>Audio</h2>
      <p>Where available, our audio player uses a session cookie for playback. We keep aggregate play counts without saving individual listening histories.</p>
      <h2>On your device</h2>
      <p>This browser can remember your color theme and last listening position. Clear the saved position in Continue listening or clear site data to reset both.</p>
      <h2>YouTube</h2>
      <p>Embedded videos connect to YouTube only when you press play. Google may receive your IP address, use cookies and collect activity across sites over time. See <a href="https://policies.google.com/privacy" rel="noreferrer">Google’s Privacy Policy</a>.</p>
    </article></main>
  );
}
