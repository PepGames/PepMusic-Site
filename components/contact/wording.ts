export const statements = {
  goodFaith: "I believe in good faith that the rights holder, their agent and the law do not authorize the use I described.",
  authority: "The information in this request is accurate. Under penalty of perjury, I affirm that I own the rights in question or am authorized to act for the rights holder.",
  documents: "I understand that after I submit this request, PepMusic may ask me for valid legal documentation proving that I own the rights described above or am authorized to act for the rights holder.",
} as const;

export const limits = {
  name: 120, signature: 120, owner: 160, work: 1000,
  description: 3000, email: 254, page: 600,
} as const;

export function validEmail(email: string) {
  const parts = email.split("@");
  if (parts.length !== 2 || email.length > limits.email) return false;
  const [local, host] = parts;
  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") ||
      local.includes("..") || /[^a-zA-Z0-9.!#$%&'*+/=?^_{}|~-]/.test(local)) return false;
  return host.includes(".") && host.split(".").every(label =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

export function validPage(value: string) {
  // An object URL can inherit the site's origin without being a web page.
  if (!/^https:\/\//i.test(value) || /[\s\\]/u.test(value)) return false;
  try {
    const url = new URL(value);
    return url.origin === "https://music.pepuniverse.com" && !url.username && !url.password;
  } catch { return false; }
}
