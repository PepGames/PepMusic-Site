"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { limits, statements, validEmail, validPage } from "./wording";
import { submitContact, type Preview, type Retry } from "./submit";
import { Turnstile } from "./Turnstile";
import { isRehearsal } from "../rehearsal";

type Groups = Record<string, { slug: string; title: string }[]>;
const siteKey = process.env.NEXT_PUBLIC_PEPMUSIC_CONTACT_SITE_KEY?.trim() ?? "";
const subscribe = () => () => {};
function mode() {
  if (location.hostname === "127.0.0.1") return "preview";
  if (isRehearsal(location.origin)) return "rehearsal";
  if (siteKey && location.origin === "https://music.pepuniverse.com") return "live";
  return "off";
}

function RightsFields({ groups }: { groups: Groups }) {
  const [other, setOther] = useState(false);
  return <>
    <h3>Rights and material</h3>
    <div className="contact-pair">
      <label>Your full name<input name="name" autoComplete="name" required maxLength={limits.name} /></label>
      <label>Who do you represent?
        <input name="owner" placeholder="Myself or the rights holder" required maxLength={limits.owner} />
      </label>
    </div>
    <label>Song or material
      <select name="song" required defaultValue="" onChange={event => setOther(event.target.value === "other")}>
        <option value="" disabled>Choose a song or other material</option>
        {Object.entries(groups).map(([title, songs]) => <optgroup key={title} label={title}>
          {songs.map(song => <option key={song.slug} value={song.slug}>{song.title}</option>)}
        </optgroup>)}
        <option value="other">Other Material</option>
      </select>
    </label>
    {other && <label>PepMusic page link
      <input name="page" type="url" placeholder="https://music.pepuniverse.com/" required maxLength={limits.page} />
    </label>}
    <label>Original work and rights you hold
      <textarea name="work" rows={3} required maxLength={limits.work} />
    </label>
  </>;
}

function fieldsFor(form: HTMLFormElement, rights: boolean) {
  const data = new FormData(form);
  const fields = Object.fromEntries(data);
  for (const [name, value] of Object.entries(fields)) {
    const field = form.elements.namedItem(name);
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) continue;
    const text = String(value).trim();
    let issue = text ? "" : "Please enter a value.";
    if (name === "email" && !validEmail(text)) issue = "Enter a valid reply email.";
    if (name === "page" && !validPage(text)) issue = "Use a link beginning with https://music.pepuniverse.com/";
    if (issue) {
      field.setCustomValidity(issue);
      field.reportValidity();
      return;
    }
  }
  return rights ? {
    ...fields, kind: "takedown", goodFaith: data.has("goodFaith"),
    authority: data.has("authority"), documents: data.has("documents"),
  } : { ...fields, kind: "general" };
}

export function ContactForm({ groups }: { groups: Groups }) {
  const status = useSyncExternalStore(subscribe, mode, () => "pending");
  const rehearsal = status === "rehearsal";
  const local = status === "preview" || rehearsal;
  const live = status === "live";
  const [rights, setRights] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [retry, setRetry] = useState<Retry>("none");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Preview | "sent" | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const blocked = busy || (!live && !local) || (live && !token) || (rights && !acknowledged) || retry === "confirm";
  const submitLabel = local ? "Preview email" : retry !== "none" ? "Send again" : rights ? "Submit request" : "Send message";

  function reset() {
    setRights(false);
    setAcknowledged(false);
    setRetry("none");
    setError("");
    setToken("");
    setAttempt(value => value + 1);
    setResult(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || inFlight.current || result) return;
    const current = event.currentTarget;
    const message = fieldsFor(current, rights);
    if (!message) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const outcome = await submitContact({ message, token, local, retry, rehearsal });
      if (outcome.kind === "unknown") {
        setRetry("confirm");
        return;
      }
      if (outcome.kind === "rejected") {
        // Rejecting a retry says nothing about the earlier attempt.
        if (retry === "approved") setRetry("confirm");
        setError(local ? outcome.error : "This attempt wasn’t sent. " + outcome.error);
        return;
      }
      if (outcome.kind === "preview") {
        setResult(outcome.preview);
      } else {
        current.reset();
        setResult("sent");
      }
      requestAnimationFrame(() => heading.current?.focus());
    } finally {
      inFlight.current = false;
      setBusy(false);
      if (live) {
        setToken("");
        setAttempt(value => value + 1);
      }
    }
  }

  if (status === "off") return <p>Contact is temporarily unavailable. Please try again later.</p>;
  return <div className="contact-panel">
    <noscript>Enable JavaScript to use the contact form.</noscript>
    <form ref={form} method="post" action="/__contact/" hidden={!!result} onSubmit={submit} onReset={reset}
      aria-labelledby="contact" aria-busy={busy} onInput={event => {
        const el = event.target;
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.setCustomValidity("");
        setError("");
      }}>
      <p>{rehearsal ? "Private preview. Use test details only. No email will be sent." :
        local ? "Local preview only. No email will be sent." : "Send a question, feedback or a rights request."}</p>
      <fieldset disabled={busy || status === "pending"}>
        <label className="contact-check contact-kind">
          <input type="checkbox" checked={rights} aria-controls="rights-fields" onChange={event => {
            setRights(event.target.checked);
            setAcknowledged(false);
          }} />
          <span>I would like to issue a takedown</span>
        </label>
        <label>Reply email
          <input name="email" type="email" autoComplete="email" required maxLength={limits.email} placeholder="you@example.com" />
        </label>
        <div id="rights-fields" hidden={!rights}>{rights && <RightsFields groups={groups} />}</div>
        <label>{rights ? "Reason for requesting removal" : "Message"}
          <textarea name="description" rows={5} required maxLength={limits.description} aria-describedby="contact-tip" />
        </label>
        <small id="contact-tip">{rights ? "Identify the material and include relevant timestamps or page links. Keep private documents out of this form." : "Please leave out sensitive personal information."}</small>
        {rights && <fieldset className="contact-declarations">
          <legend>Confirm your request</legend>
          <label className="contact-check"><input type="checkbox" name="goodFaith" required /><span>{statements.goodFaith}</span></label>
          <label className="contact-check"><input type="checkbox" name="authority" required /><span>{statements.authority}</span></label>
          <label className="contact-check"><input type="checkbox" name="documents" required checked={acknowledged}
            onChange={event => setAcknowledged(event.target.checked)} /><span>{statements.documents}</span></label>
          <label>Electronic signature
            <input name="signature" required maxLength={limits.signature} autoComplete="off" placeholder="Type your full name" />
          </label>
        </fieldset>}
        <p className="contact-privacy">{rights ? "All fields and confirmations are required." : "Email and message are required."} <Link href="/privacy/#contact-privacy" target="_blank" rel="noopener">Privacy notice ↗</Link></p>
        {live && !result && <Turnstile key={attempt} siteKey={siteKey} onToken={setToken} />}
        {error && <p role="alert">{error}</p>}
        {retry !== "none" && <>
          <p role="alert" id="contact-unconfirmed">We couldn’t confirm an earlier attempt. PepMusic may already have your message. Your draft is still here. You can wait for a reply or send again.</p>
          <label className="contact-check">
            <input type="checkbox" required checked={retry === "approved"} aria-describedby="contact-unconfirmed"
              onChange={event => setRetry(event.target.checked ? "approved" : "confirm")} />
            <span>I want to send again even if this creates a duplicate.</span>
          </label>
        </>}
        <div className="contact-buttons">
          <button type="submit" disabled={blocked}>{busy ? "Please wait…" : submitLabel}</button>
          <button type="reset">Clear</button>
        </div>
      </fieldset>
    </form>
    {result && <section className="contact-result">
      <h3 ref={heading} tabIndex={-1}>{result === "sent" ? "Message sent" : "Email preview"}</h3>
      {result === "sent" ? <p>Thank you. Your message was accepted for delivery to PepMusic.</p> : <>
        <p>{rehearsal ? "No email was sent. This is a private test." : "No email was sent. This preview stays on your device."}</p>
        <h4>{result.subject}</h4>
        <div className="contact-copy">{result.text}</div>
      </>}
      <div className="contact-buttons">
        <button type="button" onClick={() => {
          setResult(null);
          requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>("input")?.focus());
        }}>{result === "sent" ? "New message" : "Edit message"}</button>
        {result !== "sent" && <button type="button" onClick={() => form.current?.reset()}>Clear</button>}
      </div>
    </section>}
  </div>;
}
