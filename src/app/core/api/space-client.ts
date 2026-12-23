/**
 * SpaceClient — the REAL bridge to the FASE A backend (roadmap §13.1).
 *
 * Lives next to the demo store, never replaces it: when there is no
 * `?code=` in the URL the prototypes keep painting the Claude Design demo
 * data; when a real space is joined (crear → creado → entrar), every screen
 * reads from this client instead. Server truth (expiry, acks, votes,
 * visibility, roles) lands here — the UI only mirrors it.
 *
 * Transport: same-origin `/api` through the Angular dev-server proxy
 * (`proxy.conf.json`, ws:true) — no CORS dance in dev, real same-domain in prod.
 */

import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SpaceLibrary } from '../services/space-library';
import { AV, PALETTES, URGENCY_SECS } from '../palettes';
import { PopspaceStateService } from '../services/popspace-state.service';
import { UiService } from '../services/ui.service';
import { reconnectDelay } from '../util/backoff';
import { SheetId } from '../models/domain';
import {
  BroadcastDto,
  ContentDto,
  CreateRes,
  InvitationCreatedDto,
  InvitationDto,
  JoinRes,
  LinkKind,
  LinkResolvedDto,
  MemberDto,
  PopShotDto,
  ReadyAnswer,
  ReadyDto,
  SpaceCreateDto,
  SpaceDto,
  SpaceEventDto,
  SpaceUpdateDto,
  SummaryDto,
} from './dto';

const API = '/api';
const REFRESH_DEBOUNCE_MS = 250;

/**
 * POPLINK (§15.4) — where each purpose lands once the member is inside.
 * `entrada` has no surface (the room itself is the destination) and `pantalla`
 * never reaches this map: a display link is not joinable.
 */
const LANDING: Partial<Record<LinkKind, SheetId>> = {
  fotos: 'photos',
  voto: 'ready',
  agenda: 'agenda',
  confirmacion: 'people', // check-in lives in the people sheet
};

/** Human copy for each purpose — the landing screen states what the link is for. */
export const PURPOSE_COPY: Record<LinkKind, { tag: string; line: string }> = {
  entrada: { tag: 'ENTRADA', line: 'Entra al espacio' },
  fotos: { tag: 'FOTOS', line: 'Suelta tus fotos en el espacio' },
  voto: { tag: 'VOTO', line: 'Responde la decisión del grupo' },
  agenda: { tag: 'AGENDA', line: 'Mira el plan del grupo' },
  confirmacion: { tag: 'CONFIRMACIÓN', line: 'Confirma que llegaste' },
  pantalla: { tag: 'PANTALLA', line: 'Convierte este dispositivo en la pantalla del espacio' },
};

/* ── tiny helpers ─────────────────────────────────────────────────────── */

function delay(ms: number): Promise<void> {
  return new Promise((res) => setTimeout(res, ms));
}

function truncate(text: string, max = 60): string {
  return text.length > max ? text.slice(0, max) + '…' : text;
}

/** `5m` / `2h` / `3d` for activity feed stamps (prototype `when` field). */
export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'ahora';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/** `29 AGO 10:00`-style expiry stamp for the ticket. */
/** Política §9: 48 h de recuerdos en solo lectura tras el cierre. */
export const RECAP_MS = 48 * 60 * 60 * 1000;

/** "jueves 18 de diciembre, 14:30" en la zona horaria del dispositivo. */
export function purgeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time}`;
}

export function expiryLabel(iso: string): string {
  const d = new Date(iso);
  const months = [
    'ENE',
    'FEB',
    'MAR',
    'ABR',
    'MAY',
    'JUN',
    'JUL',
    'AGO',
    'SEP',
    'OCT',
    'NOV',
    'DIC',
  ];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Injectable({ providedIn: 'root' })
export class SpaceClient {
  private readonly state = inject(PopspaceStateService);
  private readonly library = inject(SpaceLibrary);
  private generation = 0;
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);

  // ── real room state ───────────────────────────────────────────────────
  readonly connected = signal(false); // true once a real space is loaded
  readonly online = signal(false); // live WS link
  /** F-002b: true while /sala decides demo-vs-real (no demo flash on hard reload). */
  readonly booting = signal(false);
  readonly space = signal<SpaceDto | null>(null);
  readonly me = signal<MemberDto | null>(null);
  readonly members = signal<MemberDto[]>([]);
  readonly broadcast = signal<BroadcastDto | null>(null);
  readonly ready = signal<ReadyDto | null>(null);
  readonly events = signal<SpaceEventDto[]>([]);
  readonly contents = signal<ContentDto[]>([]);
  /** §15.4 POPSHOT: the live collective camera, or null. */
  readonly popshot = signal<PopShotDto | null>(null);
  /** Bloque B: host audit view of the space's revocable access links. */
  readonly invites = signal<InvitationDto[]>([]);

  private ws: WebSocket | null = null;
  /** RC 1.0: heartbeat. The server keeps presence fresh (and checks revocation) on each `ping`. */
  private wsPing: ReturnType<typeof setInterval> | null = null;
  private token = ''; // kept out of signals on purpose: never template-visible
  private code = '';
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  /** BLOCK 006: reconexión con espera creciente, no un reintento fijo cada 3 s. */
  private wsAttempt = 0;
  private wsTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof window === 'undefined') return;
    // La red volvió o la pestaña vuelve a verse: no esperes al temporizador.
    const wake = () => {
      if (!this.connected() || !this.code || this.online()) return;
      if (document.visibilityState === 'hidden') return;
      if (this.ws?.readyState === WebSocket.CONNECTING) return;
      this.connectWs();
    };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
  }

  // ── computed projections the screens bind ─────────────────────────────

  readonly shortCode = computed(() => this.space()?.short_code ?? '');
  readonly secondsLeft = computed(() => {
    const s = this.space();
    if (!s) return null;
    return Math.max(0, Math.floor((new Date(s.expires_at).getTime() - Date.now()) / 1000));
  });
  /** POLISH 007: el espacio ya pasó su cierre (solo lectura hasta la purga). */
  readonly expired = computed(() => this.connected() && !!this.space() && this.state.secs() <= 0);
  /** Cuándo se borran filas y archivos para siempre (48 h tras el cierre). */
  readonly purgeText = computed(() => {
    const s = this.space();
    if (!s) return '';
    const at = s.purge_at ?? new Date(Date.parse(s.expires_at) + RECAP_MS).toISOString();
    return purgeLabel(at);
  });
  readonly expiryText = computed(() => {
    const s = this.space();
    return s ? expiryLabel(s.expires_at) : '';
  });
  /**
   * The door a QR or a shared link opens. Open spaces use the short code; a
   * space "solo invitados" needs a token, so the URL is this device's entry
   * link (host only) or empty — never a code-only URL that would bounce.
   */
  readonly joinUrl = computed(() => {
    const code = this.shortCode();
    if (!code) return '';
    if (this.space()?.access_mode === 'por_invitacion') return this.entryLink()?.url ?? '';
    return `${location.origin}/entrar?code=${code}`;
  });

  /**
   * POLISH 004 · the host's main entry link for invite-only spaces. The clear
   * token is only ever returned at creation (server rule), so it lives on the
   * host's device next to their own member token, keyed by space.
   */
  readonly entryLink = signal<{ id: string; url: string; expires_at: string | null } | null>(null);
  readonly isHost = computed(() => {
    const r = this.me()?.role;
    return r === 'host' || r === 'cohost';
  });
  /** Solo el anfitrión principal: privacidad y fotos sorpresa son suyas. */
  readonly isOwner = computed(() => this.me()?.role === 'host');

  /** AV color per member (avatar index → palette hues, demo `facepile` parity). */
  readonly facepile = computed(() =>
    this.members()
      .slice(0, 4)
      .map((m) => ({
        initial: m.display_name.trim().charAt(0).toUpperCase(),
        color: AV[m.avatar % AV.length],
      })),
  );

  /** Content projection for the notes sheet (real notes only when connected). */
  readonly notes = computed(() => this.contents().filter((c) => c.kind === 'nota'));

  /** Content projection for the links sheet (real `enlace` items, FASE A model). */
  readonly links = computed(() => this.contents().filter((c) => c.kind === 'enlace'));

  /* ── transport ──────────────────────────────────────────────────────── */

  private async http<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) headers['X-Popspace-Token'] = this.token;
    const res = await fetch(`${API}${path}`, { ...init, headers });
    if (!res.ok) {
      let codeTxt = '';
      try {
        codeTxt = ((await res.json())?.detail as { code?: string })?.code ?? '';
      } catch {
        /* noop */
      }
      throw Object.assign(new Error(`${codeTxt || 'http_' + res.status}`), { status: res.status });
    }
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  }

  /* ── flows ──────────────────────────────────────────────────────────── */

  /** CREAR: POST space + keep token, mirror basic fields into the demo store. */
  async createSpace(body: SpaceCreateDto): Promise<number> {
    this.leave();
    this.library.setAlias(body.host_name);
    const res = await this.http<CreateRes>('/spaces', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    this.admit(res);
    this.library.joined(res.space.short_code);
    localStorage.setItem(this.tokKey(res.space.short_code), res.token);
    if (!(await this.setRoom(res.space.short_code))) throw new Error('connection_failed');
    if (res.space.access_mode === 'por_invitacion') await this.ensureEntryLink();
    return 0;
  }

  /**
   * EDITAR (POLISH BLOCK 003): cambia datos del espacio en el servidor. El
   * resto de la sala se entera por el evento `space.updated` del WS.
   */
  async updateSpace(changes: SpaceUpdateDto): Promise<void> {
    if (!this.code) throw new Error('not_in_space');
    const space = await this.http<SpaceDto>(`/spaces/${encodeURIComponent(this.code)}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    });
    this.space.set(space);
    if (changes.access_mode === 'por_invitacion') await this.ensureEntryLink();
  }

  /** ENTRAR: join by short code (+ optional Bloque B invitation token). */
  async join(code: string, display: string, inviteToken?: string): Promise<number> {
    this.leave();
    this.library.setAlias(display);
    const res = await this.http<JoinRes>(`/spaces/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: JSON.stringify({
        display_name: display,
        ...(inviteToken ? { invite_token: inviteToken } : {}),
      }),
    });
    this.admit(res);
    this.library.joined(res.space.short_code);
    localStorage.setItem(this.tokKey(res.space.short_code), res.token);
    if (!(await this.setRoom(res.space.short_code))) throw new Error('connection_failed');
    // POPLINK: the purpose is the server's answer, kept for ONE landing in /sala.
    this.pendingPurpose.set(res.purpose ?? null);
    return 0;
  }

  /* ── POPLINK (§15.4) ────────────────────────────────────────────────── */

  /** Purpose of the link that got us in; consumed once by /sala, then cleared. */
  readonly pendingPurpose = signal<LinkKind | null>(null);

  /**
   * Resolve a POPLINK before anyone is a member. Anonymous on purpose: no
   * identity header is sent even if a previous room left a token behind, so the
   * answer can never depend on who happens to be logged in on this device.
   */
  async resolveLink(token: string): Promise<LinkResolvedDto> {
    const res = await fetch(`${API}/links/${encodeURIComponent(token)}`);
    if (!res.ok) {
      let codeTxt = '';
      try {
        codeTxt = ((await res.json())?.detail as { code?: string })?.code ?? '';
      } catch {
        /* noop */
      }
      throw new Error(codeTxt || `http_${res.status}`);
    }
    return (await res.json()) as LinkResolvedDto;
  }

  /** The sheet a purpose lands on, or null when the room itself is the destination. */
  landingSheet(purpose: LinkKind | null): SheetId | null {
    return purpose ? (LANDING[purpose] ?? null) : null;
  }

  /**
   * Open the surface the link asked for, exactly once. Returns what it did so
   * the caller can stay silent when there was nothing to honour.
   */
  consumeLanding(): SheetId | null {
    const sheet = this.landingSheet(this.pendingPurpose());
    this.pendingPurpose.set(null);
    if (sheet) this.ui.openSheet(sheet);
    return sheet;
  }

  /** SALA (+CREADO on reload): bind to a code, restoring the identity token. */
  async setRoom(code: string): Promise<boolean> {
    this.booting.set(true);
    try {
      return await this.bindRoom(code);
    } finally {
      this.booting.set(false);
    }
  }

  private async bindRoom(code: string): Promise<boolean> {
    this.leave();
    const generation = this.generation;
    this.code = code.toUpperCase();
    this.token = localStorage.getItem(this.tokKey(this.code)) ?? '';
    this.connected.set(false);
    this.online.set(false);
    if (!this.token) return false;
    try {
      await this.refresh();
      if (generation !== this.generation) return false;
      this.connected.set(true);
      sessionStorage.setItem('popspace.active-code', this.code);
      this.connectWs();
      this.entryLink.set(this.readEntryLink());
      if (this.isHost()) void this.loadInvites();
      return true;
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status && [401, 403, 404, 410].includes(status))
        localStorage.removeItem(this.tokKey(this.code));
      if (status === 410) localStorage.removeItem(this.entryKey(this.code));
      this.token = '';
      return false;
    }
  }

  /** F-002b: explicit user retry from the offline banner (WS + summary). */
  async retryConnection(): Promise<void> {
    if (!this.connected() || !this.code) return;
    this.ui.flash('Reintentando conexión…');
    this.wsAttempt = 0;
    this.connectWs();
    try {
      await this.refresh();
    } catch {
      this.ui.flash('Aún sin conexión · tu sala no se pierde', 2200);
    }
  }

  private admit(res: CreateRes): void {
    this.code = res.space.short_code;
    sessionStorage.setItem('popspace.active-code', this.code);
    this.token = res.token;
    this.hydrate(
      {
        space: res.space,
        me: res.member,
        members: [res.member], // summary refresh right after adds the rest
        events: [],
        broadcast: null,
        ready: null,
        popshot: null,
      },
      res.member,
    );
  }

  /** GET summary → paint everything (also the WS-heavy fallback path). */
  private async refresh(): Promise<void> {
    const generation = this.generation;
    const sum = await this.http<SummaryDto>(`/spaces/${encodeURIComponent(this.code)}`);
    if (generation !== this.generation) return;
    this.hydrate(sum, this.me());
    this.mirrorExpiry();
    void this.loadContent().catch(() => {});
  }

  /** Mirror the real countdown machinery: secs = remaining, total = full lifespan
   * (fijado con created_at→expires_at para que el anillo no se recalcule lleno). */
  private mirrorExpiry(): void {
    const s = this.space();
    const secs = this.secondsLeft() ?? URGENCY_SECS.relajado;
    this.state.secs.set(secs);
    this.state.total.set(
      s
        ? Math.max(
            secs,
            Math.floor(
              (new Date(s.expires_at).getTime() - new Date(s.created_at).getTime()) / 1000,
            ),
          )
        : secs,
    );
  }

  private hydrate(sum: SummaryDto, meFallback: MemberDto | null): void {
    this.library.remember(sum.space, sum.me ?? meFallback, sum.members.length);
    this.space.set(sum.space);
    this.members.set(sum.members);
    const me = sum.me ?? meFallback;
    if (me) {
      this.me.set(me);
      this.state.guest.set(me.display_name);
    }
    this.broadcast.set(sum.broadcast);
    this.ready.set(sum.ready);
    this.events.set(sum.events);
    this.absorbPopshot(sum.popshot ?? null);
    this.mirrorSpace(sum.space);
  }

  /** Keep the shared visual machinery (palette/type/countdown) true to real data. */
  private mirrorSpace(s: SpaceDto): void {
    if (this.state.name() !== s.title) this.state.name.set(s.title);
    if (this.state.emoji() !== s.emoji) this.state.emoji.set(s.emoji);
    if (PALETTES[s.type as keyof typeof PALETTES] && this.state.type() !== s.type) {
      this.state.type.set(s.type as never);
      this.state.emoji.set(PALETTES[s.type as keyof typeof PALETTES].emoji);
    }
  }

  /* ── WebSocket ──────────────────────────────────────────────────────── */

  private stopPing(): void {
    if (this.wsPing !== null) {
      clearInterval(this.wsPing);
      this.wsPing = null;
    }
  }

  private connectWs(): void {
    if (this.wsTimer !== null) {
      clearTimeout(this.wsTimer);
      this.wsTimer = null;
    }
    this.stopPing();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    const url =
      `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}` +
      `/api/ws/${encodeURIComponent(this.code)}?token=${encodeURIComponent(this.token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.wsAttempt = 0;
      this.online.set(true);
      this.stopPing();
      this.wsPing = setInterval(() => {
        if (this.ws === ws && ws.readyState === WebSocket.OPEN) ws.send('ping');
      }, 30_000);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.stopPing();
      this.online.set(false);
      if (ev.code === 4403) {
        // Bloque B: the host closed our access — show the door, no reconnect.
        this.kickSelf('El anfitrión cerró tu acceso · vuelves al inicio');
        return;
      }
      if (this.connected() && this.code) {
        // sticky reconnect while inside the room, waiting longer after each failure
        const wait = reconnectDelay(this.wsAttempt++);
        this.wsTimer = setTimeout(() => {
          this.wsTimer = null;
          if (this.ws === ws) this.connectWs();
        }, wait);
      }
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      const msg = JSON.parse(ev.data as string) as { type: string; data?: Record<string, unknown> };
      if (msg.type === 'snapshot') {
        void this.safeRefresh(); // snapshot shape mirrors summary — one code path paints all
        return;
      }
      if (msg.type === 'pong') return;
      // Expansion modules: the notice only says "something changed"; each
      // screen reloads its own authorized projection. Live radar moves are not
      // room history, so they never land in the activity feed.
      if (msg.type === 'radar.changed') {
        this.moduleTick.update((t) => ({ ...t, radar: (t['radar'] ?? 0) + 1 }));
        return;
      }
      const module = msg.type.split('.')[0];
      if (['radar', 'split', 'memories', 'cinema', 'ecosystem'].includes(module)) {
        this.moduleTick.update((t) => ({ ...t, [module]: (t[module] ?? 0) + 1 }));
      }
      // member.presence es ESTADO vivo (Bloque B): refresca summary, no historia.
      if (msg.type === 'member.presence') {
        this.scheduleRefresh();
        return;
      }
      // El sobre WS usa `data`; los eventos de la API usan `payload`. Normaliza.
      const frameData = (msg['data'] ?? {}) as SpaceEventDto['payload'];
      const wsEvent = {
        type: msg.type,
        payload: frameData,
        created_at: new Date().toISOString(),
      } as SpaceEventDto;

      if (msg.type === 'member.removed') {
        const removedId = String(frameData?.['member_id'] ?? '');
        if (removedId && this.me()?.id === removedId) {
          this.kickSelf('El anfitrión cerró tu acceso · vuelves al inicio');
          return;
        }
      }
      this.events.update((list) => [wsEvent, ...list]);

      if (msg.type === 'ready.closed') {
        // the closed check drops out of the summary — celebrate, then clear the sheet
        this.scheduleRefresh();
        void delay(REFRESH_DEBOUNCE_MS + 400).then(() => {
          if (!this.ready()) this.onClosedReady();
        });
        return;
      }
      if (msg.type === 'invitation.created' || msg.type === 'invitation.revoked') {
        if (this.isHost()) void this.loadInvites();
      }
      this.scheduleRefresh();
    };
  }

  /** Bloque B: leave for real because the space took our access away. */
  private kickSelf(message: string): void {
    this.library.forget(this.code);
    this.leave();
    this.ui.closeSheet();
    this.ui.flash(message, 2600);
    void this.router.navigate(['/']);
  }

  /* ── B · invitations & access ───────────────────────────────────────── */

  async loadInvites(): Promise<void> {
    const generation = this.generation;
    try {
      const list = await this.http<InvitationDto[]>(
        `/spaces/${encodeURIComponent(this.code)}/invitations`,
      );
      if (generation !== this.generation) return;
      this.invites.set(list);
      const mine = this.entryLink();
      const row = mine ? list.find((i) => i.id === mine.id) : null;
      if (mine && (!row || row.unusable)) this.storeEntryLink(null);
    } catch {
      /* non-hosts get 403 — the list stay hidden */
    }
  }

  /**
   * Creates a revocable link with its PURPOSE (POPLINK). The clear token exists
   * once: it goes to the clipboard and stays in `lastLink` so the sheet can show
   * it on screen when the clipboard is blocked (§14.7 honesty).
   */
  async createInvite(
    kind: LinkKind = 'entrada',
    copy = true,
    expiresInHours: number | null = null,
  ): Promise<boolean> {
    const res = await this.http<InvitationCreatedDto>(
      `/spaces/${encodeURIComponent(this.code)}/invitations`,
      {
        method: 'POST',
        body: JSON.stringify({
          kind,
          ...(expiresInHours ? { expires_in_hours: expiresInHours } : {}),
        }),
      },
    );
    const url = this.linkUrl(res.code);
    let copied = false;
    try {
      if (copy) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      /* clipboard denied — the URL still shows on screen */
    }
    this.lastLink.set({ kind, url, copied });
    await this.loadInvites();
    if (copy)
      this.ui.flash(
        copied
          ? `Enlace de ${PURPOSE_COPY[kind].tag.toLowerCase()} copiado`
          : `Enlace de ${PURPOSE_COPY[kind].tag.toLowerCase()} · el portapapeles está bloqueado, el enlace está en pantalla`,
        3600,
      );
    return copied;
  }

  /** The last link issued in this session — shown on screen, never persisted. */
  readonly lastLink = signal<{ kind: LinkKind; url: string; copied: boolean } | null>(null);

  /** Public POPLINK URL. One route resolves every purpose server-side. */
  linkUrl(token: string): string {
    return `${location.origin}/enlace?t=${encodeURIComponent(token)}`;
  }

  /**
   * Regenerate: the server revokes the old token and issues a new one with the
   * same purpose in one transaction. The new URL replaces this device's entry
   * link when that was the one regenerated.
   */
  async regenerateInvite(id: string): Promise<string> {
    const res = await this.http<InvitationCreatedDto>(
      `/spaces/${encodeURIComponent(this.code)}/invitations/${id}/regenerate`,
      { method: 'POST' },
    );
    const url = this.linkUrl(res.code);
    if (this.entryLink()?.id === id)
      this.storeEntryLink({ id: res.id, url, expires_at: res.expires_at ?? null });
    this.lastLink.set({ kind: res.kind as LinkKind, url, copied: false });
    await this.loadInvites();
    this.ui.flash('Enlace nuevo listo. El anterior ya no abre el espacio');
    return url;
  }

  /** Invite-only spaces: make sure this host device holds a working entry link. */
  async ensureEntryLink(): Promise<void> {
    if (!this.isHost() || this.space()?.access_mode !== 'por_invitacion') return;
    if (this.entryLink()) return;
    const res = await this.http<InvitationCreatedDto>(
      `/spaces/${encodeURIComponent(this.code)}/invitations`,
      { method: 'POST', body: JSON.stringify({ kind: 'entrada', label: 'Entrada principal' }) },
    );
    this.storeEntryLink({
      id: res.id,
      url: this.linkUrl(res.code),
      expires_at: res.expires_at ?? null,
    });
    await this.loadInvites();
  }

  private entryKey(code: string): string {
    return `popspace.entry.${code}`;
  }
  private readEntryLink(): { id: string; url: string; expires_at: string | null } | null {
    try {
      const raw = localStorage.getItem(this.entryKey(this.code));
      const v = raw ? JSON.parse(raw) : null;
      return v && typeof v.id === 'string' && typeof v.url === 'string' ? v : null;
    } catch {
      return null;
    }
  }
  private storeEntryLink(v: { id: string; url: string; expires_at: string | null } | null): void {
    this.entryLink.set(v);
    if (v) localStorage.setItem(this.entryKey(this.code), JSON.stringify(v));
    else localStorage.removeItem(this.entryKey(this.code));
  }

  async revokeInvite(id: string): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/invitations/${id}`, {
      method: 'DELETE',
    });
    await this.loadInvites();
    this.ui.flash('Acceso revocado');
  }

  /** Session revocation: the member's token stops working; WS closes server-side. */
  async revokeMember(memberId: string): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/members/${memberId}/revoke`, {
      method: 'POST',
    });
    await this.refresh();
    this.ui.flash('Acceso retirado · salió de la sala');
  }

  private onClosedReady(): void {
    this.ui.closeSheet();
    this.ui.flash('Ready Check cerrado · todos respondieron', 2600);
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer !== null) clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.safeRefresh();
    }, REFRESH_DEBOUNCE_MS);
  }

  /** F-002b: a refresh failure never throws away the room nor crashes the
   * caller — it retries mildly while we believe the space is still ours. */
  private async safeRefresh(): Promise<void> {
    const generation = this.generation;
    try {
      await this.refresh();
    } catch {
      if (generation === this.generation && this.connected() && this.code) {
        setTimeout(() => {
          if (generation === this.generation) void this.safeRefresh();
        }, 3000);
      }
    }
  }

  leave(): void {
    this.generation++;
    if (this.refreshTimer !== null) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.lastLink.set(null);
    this.entryLink.set(null);
    this.pendingPurpose.set(null);
    sessionStorage.removeItem('popspace.active-code');
    this.connected.set(false);
    this.online.set(false);
    if (this.wsTimer !== null) {
      clearTimeout(this.wsTimer);
      this.wsTimer = null;
    }
    this.wsAttempt = 0;
    this.stopPing();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.code = '';
    this.token = '';
    this.space.set(null);
    this.me.set(null);
    this.members.set([]);
    this.broadcast.set(null);
    this.ready.set(null);
    this.events.set([]);
    this.contents.set([]);
    this.invites.set([]);
    this.popshot.set(null);
    this.revokePhotoUrls(); // object URLs die with the room, like everything else
  }

  /* ── A1 Broadcast ───────────────────────────────────────────────────── */

  async publishBroadcast(message: string, kind: 'anuncio' | 'cambio'): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/broadcast`, {
      method: 'POST',
      body: JSON.stringify({ message, kind, requires_ack: true }),
    });
    await this.refresh();
  }

  async ackBroadcast(): Promise<void> {
    const b = this.broadcast();
    if (!b || b.my_ack || !b.requires_ack) return;
    await this.http(`/spaces/${encodeURIComponent(this.code)}/broadcast/${b.id}/ack`, {
      method: 'POST',
    });
    await this.refresh();
  }

  async closeBroadcast(): Promise<void> {
    const b = this.broadcast();
    if (!b) return;
    await this.http(`/spaces/${encodeURIComponent(this.code)}/broadcast/${b.id}/close`, {
      method: 'POST',
    });
    await this.refresh();
  }

  /* ── A2 Ready Check ─────────────────────────────────────────────────── */

  async startReady(question: string): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/ready`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    });
    await this.refresh();
  }

  async voteReady(answer: ReadyAnswer): Promise<void> {
    const r = this.ready();
    if (!r || r.my_vote !== null) return;
    await this.http(`/spaces/${encodeURIComponent(this.code)}/ready/${r.id}/vote`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    });
    await this.refresh();
  }

  /* ── A3 Check-in ────────────────────────────────────────────────────── */

  async checkin(): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/checkin`, { method: 'POST' });
    await this.refresh();
    this.ui.flash('Llegada registrada');
  }

  /* ── A4 Host ────────────────────────────────────────────────────────── */

  async transferHost(memberId: string): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/members/${memberId}/transfer`, {
      method: 'POST',
    });
    await this.refresh();
    this.ui.flash('Anfitrión transferido');
  }

  async promote(memberId: string): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/members/${memberId}/promote`, {
      method: 'POST',
    });
    await this.refresh();
  }

  /* ── A5 Content ─────────────────────────────────────────────────────── */

  async loadContent(): Promise<void> {
    const generation = this.generation;
    const list = await this.http<ContentDto[]>(`/spaces/${encodeURIComponent(this.code)}/content`);
    if (generation === this.generation) this.contents.set(list);
  }

  async createNote(text: string): Promise<void> {
    if (!text.trim()) return;
    await this.http(`/spaces/${encodeURIComponent(this.code)}/content`, {
      method: 'POST',
      body: JSON.stringify({ kind: 'nota', title: truncate(text, 40), payload: { text } }),
    });
    await this.loadContent();
    this.ui.flash('Nota guardada');
  }

  /** Quick Drop: guarda un enlace real (`kind=enlace`, título = host). */
  async createLink(raw: string): Promise<void> {
    const input = raw.trim();
    if (!input) return;
    const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    let host = normalized;
    try {
      host = new URL(normalized).hostname;
    } catch {
      /* keep raw */
    }
    await this.http(`/spaces/${encodeURIComponent(this.code)}/content`, {
      method: 'POST',
      body: JSON.stringify({ kind: 'enlace', title: host, payload: { url: normalized } }),
    });
    await this.loadContent();
    this.ui.flash('Enlace guardado');
  }

  async setContentVisibility(id: string, visibility: 'espacio' | 'autorizados'): Promise<void> {
    await this.http(`/spaces/${encodeURIComponent(this.code)}/content/${id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility }),
    });
    await this.loadContent();
  }

  /* ── §15.4 POPSHOT · cámara colectiva ───────────────────────────────── */

  /**
   * Milliseconds this device's clock runs ahead of the server's.
   * Re-measured on every POPSHOT payload: a three-second shared countdown
   * cannot survive a phone that is "only" four seconds fast, so the target
   * instant is always `fires_at + skew`, never raw `fires_at`.
   */
  private clockSkewMs = 0;

  /** Server instant translated to THIS device's clock. */
  firesAtLocal(shot: PopShotDto): number {
    return new Date(shot.fires_at).getTime() + this.clockSkewMs;
  }

  closesAtLocal(shot: PopShotDto): number {
    return new Date(shot.closes_at).getTime() + this.clockSkewMs;
  }

  private absorbPopshot(shot: PopShotDto | null): void {
    if (shot) {
      this.clockSkewMs = Date.now() - new Date(shot.server_now).getTime();
    }
    this.popshot.set(shot);
  }

  /** Host/cohost opens the camera; the server fixes the shared instant. */
  async openPopshot(prompt: string, countdownSecs: number): Promise<void> {
    const body = {
      ...(prompt.trim() ? { prompt: prompt.trim().slice(0, 80) } : {}),
      countdown_secs: countdownSecs,
    };
    const shot = await this.http<PopShotDto>(`/spaces/${encodeURIComponent(this.code)}/popshots`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    this.absorbPopshot(shot);
  }

  async loadPopshot(): Promise<void> {
    try {
      const shot = await this.http<PopShotDto | null>(
        `/spaces/${encodeURIComponent(this.code)}/popshots/live`,
      );
      this.absorbPopshot(shot);
    } catch {
      /* a closed space simply has no live camera */
    }
  }

  /** Upload this device's tile. A second one replaces it (server rule). */
  async sendPopshotPhoto(blob: Blob, filename = 'popshot.jpg'): Promise<void> {
    const shot = this.popshot();
    if (!shot) return;
    const form = new FormData();
    form.append('file', blob, filename);
    // No Content-Type header here on purpose: the browser must set the
    // multipart boundary itself.
    const headers: Record<string, string> = {};
    if (this.token) headers['X-Popspace-Token'] = this.token;
    const res = await fetch(
      `${API}/spaces/${encodeURIComponent(this.code)}/popshots/${shot.id}/photos`,
      { method: 'POST', body: form, headers },
    );
    if (!res.ok) {
      let codeTxt = '';
      try {
        codeTxt = ((await res.json())?.detail as { code?: string })?.code ?? '';
      } catch {
        /* noop */
      }
      throw new Error(codeTxt || `http_${res.status}`);
    }
    this.absorbPopshot((await res.json()) as PopShotDto);
  }

  async closePopshot(): Promise<void> {
    const shot = this.popshot();
    if (!shot) return;
    await this.http<PopShotDto>(
      `/spaces/${encodeURIComponent(this.code)}/popshots/${shot.id}/close`,
      { method: 'POST' },
    );
    this.popshot.set(null);
  }

  /**
   * Photo bytes as an object URL. Fetched WITH the space token in a header, so
   * the image never travels as a guessable public URL (§15.3) — which is also
   * why `<img src>` cannot be pointed at the API directly.
   */
  private readonly photoUrls = new Map<string, string>();

  async photoUrl(popshotId: string, photoId: string): Promise<string> {
    const cached = this.photoUrls.get(photoId);
    if (cached) return cached;
    const headers: Record<string, string> = {};
    if (this.token) headers['X-Popspace-Token'] = this.token;
    const res = await fetch(
      `${API}/spaces/${encodeURIComponent(this.code)}/popshots/${popshotId}` +
        `/photos/${photoId}/raw`,
      { headers },
    );
    if (!res.ok) throw new Error(`http_${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    this.photoUrls.set(photoId, url);
    return url;
  }

  /** Release every object URL this client minted (leaving the room, or logout). */
  private revokePhotoUrls(): void {
    for (const url of this.photoUrls.values()) URL.revokeObjectURL(url);
    this.photoUrls.clear();
  }

  /* ── helpers ────────────────────────────────────────────────────────── */

  async experienceRequest<T>(path: string, body?: unknown, form?: FormData): Promise<T> {
    const base = `/spaces/${encodeURIComponent(this.code)}/experience${path}`;
    if (!form)
      return this.http<T>(
        base,
        body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) },
      );
    const res = await fetch(`${API}${base}`, {
      method: 'POST',
      headers: { 'X-Popspace-Token': this.token },
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail?.code ?? `http_${res.status}`);
    }
    return res.json() as Promise<T>;
  }

  /**
   * Expansion modules (POP Radar, Split, Memories, Cinema) live at
   * `/spaces/{code}/{module}`. Same token transport as everything else.
   */
  async moduleRequest<T>(
    module: 'radar' | 'split' | 'memories' | 'cinema' | 'ecosystem',
    path = '',
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
    body?: unknown,
  ): Promise<T> {
    if (!this.code) throw new Error('no_room');
    return this.http<T>(`/spaces/${encodeURIComponent(this.code)}/${module}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  /** Binary GET for an expansion module (receipts, CSV). Caller owns the Blob. */
  async moduleBlob(module: 'radar' | 'split' | 'memories' | 'cinema', path: string): Promise<Blob> {
    const res = await fetch(`${API}/spaces/${encodeURIComponent(this.code)}/${module}${path}`, {
      headers: { 'X-Popspace-Token': this.token },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail?.code ?? `http_${res.status}`);
    }
    return res.blob();
  }

  /** Multipart POST for an expansion module (photos, receipts, clips). */
  async moduleUpload<T>(
    module: 'radar' | 'split' | 'memories' | 'cinema' | 'ecosystem',
    path: string,
    form: FormData,
  ): Promise<T> {
    const res = await fetch(`${API}/spaces/${encodeURIComponent(this.code)}/${module}${path}`, {
      method: 'POST',
      headers: { 'X-Popspace-Token': this.token },
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw Object.assign(new Error(err.detail?.code ?? `http_${res.status}`), { status: res.status });
    }
    return res.json() as Promise<T>;
  }

  /** Bumps when a WS notice for an expansion module arrives (no data travels in it). */
  readonly moduleTick = signal<Record<string, number>>({});

  async experienceBlob(path: string): Promise<string> {
    const res = await fetch(`${API}/spaces/${encodeURIComponent(this.code)}/experience${path}`, {
      headers: { 'X-Popspace-Token': this.token },
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return URL.createObjectURL(await res.blob());
  }

  async popshotHistory(): Promise<PopShotDto[]> {
    return this.http<PopShotDto[]>(`/spaces/${encodeURIComponent(this.code)}/popshots`);
  }

  private tokKey(code: string): string {
    return `popspace.tok.${code}`;
  }
}
