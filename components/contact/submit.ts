export type Preview = { subject: string; text: string };
export type Retry = "none" | "confirm" | "approved";

type Submission = { message: object; token: string; local: boolean; retry: Retry; rehearsal?: boolean };
type Outcome =
  | { kind: "sent" }
  | { kind: "preview"; preview: Preview }
  | { kind: "rejected"; error: string }
  | { kind: "unknown" };

const unavailable = "Contact is temporarily unavailable. Please try again later.";
const failures: Record<number, string> = {
  400: "Check the required fields and email address, then try again.",
  403: "Verification failed. Please verify again.",
  404: unavailable,
  405: unavailable,
  413: "This message is too long. Shorten it and try again.",
  415: unavailable,
  429: "Too many attempts. Please wait a minute and try again.",
};

// One request per deliberate submission. A client timeout can occur after mail
// acceptance, so a transport failure cannot safely imply a rejected submission.
export async function submitContact(
  { message, token, local, retry, rehearsal }: Submission, request: typeof fetch = fetch,
): Promise<Outcome> {
  if (retry === "confirm") return { kind: "unknown" };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await request("/__contact/", {
      method: "POST", headers: { "Content-Type": "application/json" },
      credentials: local && rehearsal ? "same-origin" : "omit", cache: "no-store", redirect: "error", signal: controller.signal,
      body: JSON.stringify({ message, token }),
    });
    if (failures[response.status]) return { kind: "rejected", error: failures[response.status] };
    const reply = await response.json();
    if (response.status === 503 && reply?.ok === false && reply.delivery === "not-sent") {
      return { kind: "rejected", error: unavailable };
    }
    if (response.status === 200 && reply?.ok === true) {
      if (local && typeof reply.preview?.subject === "string" && typeof reply.preview?.text === "string") {
        return { kind: "preview", preview: { subject: reply.preview.subject, text: reply.preview.text } };
      }
      if (!local && !("preview" in reply)) return { kind: "sent" };
    }
  } catch {
    // Never display or log provider errors, tokens or user input.
  } finally {
    clearTimeout(timeout);
  }
  return local
    ? { kind: "rejected", error: rehearsal ? "Preview unavailable. Sign in again and retry." : "Preview unavailable. Check the local server and try again." }
    : { kind: "unknown" };
}
