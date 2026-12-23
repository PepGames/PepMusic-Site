// Only an isolated build may opt into a specific private preview Worker.
// Normal Pages builds never acquire a wildcard preview or mail permission.
export function isRehearsal(origin: string, expected = process.env.NEXT_PUBLIC_PEPMUSIC_REHEARSAL) {
  return origin === expected && /^https:\/\/r-[0-9a-f]{16}\.[a-z0-9-]+\.workers\.dev$/.test(origin);
}
