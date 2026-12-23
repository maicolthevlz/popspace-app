/**
 * What a scanned QR (or a pasted text) is, decided WITHOUT acting on it.
 *
 * A QR is untrusted input: anyone can print one. So nothing here opens,
 * navigates or fetches. The scanner shows the result and the person confirms.
 * Only links of THIS installation (same origin) are recognised as Popspace
 * invitations; a look-alike on another domain is "external", never a door.
 */

export type ScanResult =
  | { kind: 'invite'; token: string }
  | { kind: 'code'; code: string; invite: string | null }
  | { kind: 'external'; url: string; host: string }
  | { kind: 'text'; text: string }
  | { kind: 'empty' };

/** Tokens are `secrets.token_urlsafe(20)` on the server (27 chars); allow slack. */
const TOKEN = /^[A-Za-z0-9_-]{16,128}$/;
/** Short codes: 3 letters + 3 digits, with or without dash (server format). */
const BARE_CODE = /^[A-Za-z]{3}-?\d{3}$/;
const ROOM_CODE = /^[A-Z0-9-]{3,20}$/;
const MAX_LEN = 2048;

export function classifyScan(raw: unknown, origin: string): ScanResult {
  if (typeof raw !== 'string') return { kind: 'empty' };
  const text = raw.trim();
  if (!text) return { kind: 'empty' };
  if (text.length > MAX_LEN) return { kind: 'text', text: text.slice(0, MAX_LEN) };

  if (BARE_CODE.test(text)) {
    return {
      kind: 'code',
      code: text.toUpperCase().replace(/^([A-Z]{3})(\d{3})$/, '$1-$2'),
      invite: null,
    };
  }

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { kind: 'text', text };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { kind: 'text', text };
  if (url.username || url.password) return { kind: 'external', url: url.href, host: url.host };

  let home: URL | null = null;
  try {
    home = new URL(origin);
  } catch {
    home = null;
  }
  if (!home || url.origin !== home.origin)
    return { kind: 'external', url: url.href, host: url.host };

  if (url.pathname === '/enlace') {
    const t = url.searchParams.get('t') ?? '';
    return TOKEN.test(t) ? { kind: 'invite', token: t } : { kind: 'text', text };
  }
  if (url.pathname === '/entrar') {
    const code = (url.searchParams.get('code') ?? '').toUpperCase();
    if (!ROOM_CODE.test(code)) return { kind: 'text', text };
    const inv = url.searchParams.get('inv');
    return { kind: 'code', code, invite: inv && TOKEN.test(inv) ? inv : null };
  }
  // Same installation, but not a door (a gallery page, the demo…): show it, don't open it.
  return { kind: 'external', url: url.href, host: url.host };
}
