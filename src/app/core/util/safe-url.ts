/**
 * Returns a normalized URL only when it is plain http(s). Anything else
 * (javascript:, data:, file:, malformed text…) returns null and must not be opened.
 */
export function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}
