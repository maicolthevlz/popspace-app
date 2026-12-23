import { Injectable, signal } from '@angular/core';
import type { MemberDto, SpaceDto, SummaryDto } from '../api/dto';

export interface ReceivedInvite {
  token: string;
  code: string;
  title: string;
  kind: string;
  at: number;
}
export interface SavedSpace {
  code: string;
  title: string;
  emoji: string;
  type: string;
  status: string;
  expiresAt: string;
  people: number;
  alias: string;
  role: string;
  touched: number;
  access: 'saved' | 'verified' | 'offline' | 'unavailable';
}
function readIncoming(): ReceivedInvite[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem('popspace.incoming') || '[]');
    return Array.isArray(rows) ? rows.filter((r) => typeof r?.token === 'string') : [];
  } catch {
    return [];
  }
}
const KEY = 'popspace.library.v1';
function read(): SavedSpace[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(value)
      ? value.filter((r) => typeof r?.code === 'string' && typeof r?.title === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Device library is a convenience index; the server rechecks access on every open. */
@Injectable({ providedIn: 'root' })
export class SpaceLibrary {
  readonly spaces = signal<SavedSpace[]>(read());
  readonly incoming = signal<ReceivedInvite[]>(readIncoming());
  receive(invite: ReceivedInvite): void {
    this.incoming.update((rows) => [invite, ...rows.filter((i) => i.token !== invite.token)]);
    sessionStorage.setItem('popspace.incoming', JSON.stringify(this.incoming()));
  }
  dismissInvite(token: string): void {
    this.incoming.update((rows) => rows.filter((i) => i.token !== token));
    sessionStorage.setItem('popspace.incoming', JSON.stringify(this.incoming()));
  }
  joined(code: string): void {
    this.incoming.update((rows) => rows.filter((i) => i.code !== code));
    sessionStorage.setItem('popspace.incoming', JSON.stringify(this.incoming()));
  }
  readonly refreshing = signal(false);
  readonly alias = signal(localStorage.getItem('popspace.alias') || '');
  setAlias(name: string): void {
    this.alias.set(name.trim());
    localStorage.setItem('popspace.alias', name.trim());
  }
  remember(space: SpaceDto, me: MemberDto | null, people: number): void {
    const old = this.spaces().find((s) => s.code === space.short_code);
    const entry: SavedSpace = {
      code: space.short_code,
      title: space.title,
      emoji: space.emoji,
      type: space.type,
      status: space.status,
      expiresAt: space.expires_at,
      people,
      alias: me?.display_name ?? old?.alias ?? '',
      role: me?.role ?? old?.role ?? 'guest',
      touched: old?.touched ?? Date.now(),
      access: 'verified',
    };
    this.spaces.update((rows) =>
      [entry, ...rows.filter((s) => s.code !== entry.code)].sort((a, b) => b.touched - a.touched),
    );
    this.persist();
  }
  touch(code: string): void {
    this.patch(code, { touched: Date.now() });
  }
  forget(code: string): void {
    this.spaces.update((rows) => rows.filter((s) => s.code !== code));
    localStorage.removeItem('popspace.tok.' + code);
    this.persist();
  }
  private patch(code: string, change: Partial<SavedSpace>): void {
    this.spaces.update((rows) =>
      rows
        .map((r) => (r.code === code ? { ...r, ...change } : r))
        .sort((a, b) => b.touched - a.touched),
    );
    this.persist();
  }
  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.spaces()));
    } catch {
      /* The active room continues if browser storage is full. */
    }
  }
  async refresh(): Promise<void> {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    try {
      const codes = new Set(this.spaces().map((s) => s.code));
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith('popspace.tok.')) codes.add(k.slice(13));
      }
      await Promise.all(
        [...codes].map(async (code) => {
          const token = localStorage.getItem('popspace.tok.' + code);
          if (!token) {
            this.patch(code, { access: 'unavailable' });
            return;
          }
          try {
            const r = await fetch('/api/spaces/' + encodeURIComponent(code), {
              headers: { 'X-Popspace-Token': token },
              signal: AbortSignal.timeout(7000),
            });
            if ([401, 403, 404, 410].includes(r.status)) {
              this.patch(code, { access: 'unavailable' });
              return;
            }
            if (!r.ok) throw new Error('offline');
            const data = (await r.json()) as SummaryDto;
            this.remember(data.space, data.me, data.members.length);
          } catch {
            this.patch(code, { access: 'offline' });
          }
        }),
      );
    } finally {
      this.refreshing.set(false);
    }
  }
}
