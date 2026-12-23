import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms | PepMusic",
  description: "PepMusic website terms.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <main><article className="legal-page section-shell">
      <p className="eyebrow">PEPMUSIC</p><h1>Terms</h1><p className="legal-updated">Last updated December 23, 2026</p>
      <h2>Listening</h2><p>You can browse the catalog, read lyrics and stream available recordings for personal listening. PepMusic does not offer downloads.</p>
      <h2>Music and artwork</h2><p>Unless otherwise stated, music, lyrics, artwork, branding, and original site content are protected by applicable copyright law. The site does not grant permission to reproduce or commercially use that material.</p>
      <h2>External services</h2><p>Streaming and social links lead to independent third-party services. Their availability, content, and terms are outside PepMusic&apos;s control.</p>
      <h2>No warranties</h2><p>The site is provided as available. PepMusic does not promise that every archival detail or external destination will remain complete or continuously available.</p>
      <section id="takedown" aria-labelledby="contact">
        <h2 id="contact">Contact</h2>
        <p>Email <a href="mailto:pepmusicuniverse@gmail.com">pepmusicuniverse@gmail.com</a> with questions or feedback.</p>
        <p>For takedown requests, include the page link, the work you represent, the rights involved and how to reach you.</p>
      </section>
    </article></main>
  );
}
