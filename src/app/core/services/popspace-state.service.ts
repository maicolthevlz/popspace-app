/**
 * PopspaceStateService — demo state store for the visual migration.
 *
 * COUNTERPART OF: the `Component extends DCLogic` class inside
 * `Diseño de app móvil pendiente/Popspace v1.dc.html` (state + renderVals logic).
 *
 * ⚠️ This is in-memory, seed-by-prototype data that reproduces the exact visual
 * behaviour of the Claude Design mock. It is NOT persistence and MUST NOT be
 * read/write extended with real business logic. Server truth (expiry, votes,
 * uploads) arrives in Phases 1–3 via FastAPI; this service will then become the
 * thin reactive bridge to those APIs.
 */

import { Injectable, computed, inject, signal } from '@angular/core';

import { AV, BRAND, EMOJIS, PALETTES, PHOTO_FILLS, URGENCY_SECS } from '../palettes';
import type { PopIconName } from '../ui/pop-icon';
import {
  AccessMode, ActivityItem, Announce, ChecklistItem, Expense, Link, Moment,
  Note, Photo, PlaceItem, PollOption, SpaceType, WhocanItem,
} from '../models/domain';
import { UiService } from './ui.service';

/** Un renglón de "¿qué está pasando ahora?" con su pictograma de la casa. */
interface NowItem {
  icon: PopIconName;
  text: string;
  sub: string;
  sheet: string;
}

/** Formats seconds the way the prototype `fmt()` does. */
export function fmt(s: number, short = false): string {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return short ? `${d}d ${h}h` : `${d}d ${h}h ${pad(m)}m`;
  if (h > 0) return short ? `${h}h ${pad(m)}` : `${h}h ${pad(m)}m ${pad(sec)}s`;
  return `${pad(m)}:${pad(sec)}`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Giant Live Experience counter. Under a day it is the reference's exact
 * `HH:MM:SS`; past that it switches to `7d 01:59` rather than letting hours
 * run to `168:59:56`, which overflows the headline and reads as a bug.
 * The day-aware `fmt` stays the format everywhere else.
 */
export function clockFmt(s: number): string {
  const safe = Math.max(0, Math.floor(s));
  const d = Math.floor(safe / 86400);
  const h = Math.floor((safe % 86400) / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (d > 0) return `${d}d ${pad(h)}:${pad(m)}`;
  return `${pad(h)}:${pad(m)}:${pad(safe % 60)}`;
}

@Injectable({ providedIn: 'root' })
export class PopspaceStateService {
  private readonly ui = inject(UiService);

  // ── Space definition ──────────────────────────────────────────────────
  readonly type = signal<SpaceType>('viaje');
  readonly name = signal('Viaje a Guatapé');
  readonly emoji = signal('🏞️');
  private emojiIdx = signal(0);
  readonly duration = signal('7 días');
  readonly access = signal<AccessMode>('qr');
  readonly surprise = signal(false);
  readonly revealed = signal(false);

  // ── Transitions ───────────────────────────────────────────────────────
  readonly creating = signal(false);
  readonly joining = signal(false);
  readonly guest = signal('');
  readonly copied = signal(false);

  // ── Room state ────────────────────────────────────────────────────────
  readonly live = signal(false);
  readonly myStatus = signal('aquí');
  readonly voted = signal<number | null>(null);
  readonly perm = signal(true);
  readonly readAnnounce = signal(false);
  readonly alert = signal(false);
  readonly extended = signal(false);

  // ── Server-controlled countdown (Phase 0: local demo tick) ───────────
  // The deadline authority moves to FastAPI in Phase 3; the browser only paints.
  readonly secs = signal(URGENCY_SECS.relajado);
  readonly total = signal(URGENCY_SECS.relajado);
  private tick: ReturnType<typeof setInterval> | null = null;

  // ── Collaborative demo content (seeded to match the prototype) ───────
  readonly checklist = signal<ChecklistItem[]>([
    { id: 'c1', text: 'Comprar bebidas', done: true, who: 'SARA' },
    { id: 'c2', text: 'Reservar transporte', done: true, who: 'JUAN' },
    { id: 'c3', text: 'Confirmar la casa', done: true, who: 'SARA' },
    { id: 'c4', text: 'Llevar parlante', done: false, who: 'MICHAEL' },
    { id: 'c5', text: 'Comprar hielo', done: false, who: '—' },
    { id: 'c6', text: 'Efectivo para peajes', done: false, who: '—' },
  ]);

  readonly poll = signal<PollOption[]>([
    { id: 0, emoji: '🍕', label: 'Pizza', votes: 5 },
    { id: 1, emoji: '🍔', label: 'Hamburguesa', votes: 3 },
    { id: 2, emoji: '🌮', label: 'Mexicano', votes: 2 },
  ]);

  private photoSeq = 8;
  readonly photos = signal<Photo[]>([
    { id: 1, by: 'SARA', fill: 0 }, { id: 2, by: 'SARA', fill: 1 },
    { id: 3, by: 'JUAN', fill: 2 }, { id: 4, by: 'MICHAEL', fill: 3 },
    { id: 5, by: 'LUCÍA', fill: 4 }, { id: 6, by: 'SARA', fill: 5 },
    { id: 7, by: 'TOMÁS', fill: 1 }, { id: 8, by: 'JUAN', fill: 2 },
  ]);

  private activitySeq = 100;
  readonly activity = signal<ActivityItem[]>([
    { id: 1, initial: 'S', text: 'Sara añadió 4 fotos', when: '2m', color: AV[0] },
    { id: 2, initial: 'J', text: 'Juan completó “Confirmar la casa”', when: '9m', color: AV[1] },
    { id: 3, initial: '5', text: '5 personas votaron en la encuesta', when: '14m', color: AV[3] },
    { id: 4, initial: 'L', text: 'Lucía entró a la sala', when: '22m', color: AV[2] },
    { id: 5, initial: 'T', text: 'Tomás añadió el enlace del Airbnb', when: '1h', color: AV[4] },
    { id: 6, initial: 'S', text: 'Sara creó el Popspace', when: '3h', color: AV[0] },
  ]);

  readonly notes = signal<Note[]>([
    { id: 1, text: '“La casa pide depósito antes del viernes”', by: 'SARA · HACE 3 H', tone: 'accent' },
    { id: 2, text: '“Wifi: guatape2026”', by: 'JUAN · HACE 1 H', tone: 'white' },
    { id: 3, text: '“Llevar toallas, la casa no da”', by: 'LUCÍA · HACE 20 MIN', tone: 'white' },
  ]);

  readonly links = signal<Link[]>([
    { id: 1, icon: 'pin', title: 'Airbnb — La casa del lago', url: 'airbnb.com/rooms/8823401', tone: 'accent' },
    { id: 2, icon: 'play', title: 'Playlist del viaje', url: 'open.spotify.com/playlist/…', tone: 'white' },
    { id: 3, icon: 'map', title: 'Ruta y peajes', url: 'maps.app/guatape-ruta', tone: 'white' },
    { id: 4, icon: 'money', title: 'Cuentas compartidas', url: 'splitwise.com/g/44219', tone: 'white' },
  ]);

  readonly places = signal<PlaceItem[]>([
    { id: 1, icon: 'pin', label: 'Punto de encuentro', detail: 'Cra 43A #7-50, El Poblado', time: '10:00' },
    { id: 2, icon: 'bag', label: 'Alojamiento', detail: 'La casa del lago, vereda El Roble', time: '12:00' },
    { id: 3, icon: 'meal', label: 'Restaurante', detail: 'El Muelle · Malecón', time: '13:00' },
    { id: 4, icon: 'car', label: 'Parqueadero', detail: 'Calle 30 con 5, junto al muelle', time: '' },
  ]);

  readonly expenses = signal<Expense[]>([
    { id: 1, icon: 'meal', label: 'Comida', payer: 'Sara', amount: '$80.000', split: 'MICHAEL · SARA · JUAN · LAURA' },
    { id: 2, icon: 'car', label: 'Gasolina y peajes', payer: 'Juan', amount: '$120.000', split: '5 PERSONAS' },
    { id: 3, icon: 'bag', label: 'Depósito casa', payer: 'Sara', amount: '$300.000', split: '8 PERSONAS' },
  ]);

  readonly moments = signal<Moment[]>([
    { time: '10:04', icon: 'star4', text: 'Nació este Popspace', milestone: 'HITO · NACIÓ' },
    { time: '10:17', icon: 'users', text: 'Ya somos 4', milestone: 'HITO · PRIMERAS PERSONAS' },
    { time: '11:32', icon: 'camera', text: '13 fotos nuevas' },
    { time: '12:08', icon: 'poll', text: 'Pizza ganó la encuesta' },
    { time: '13:20', icon: 'check', text: 'Preparativos completados', milestone: 'HITO · TODO LISTO' },
    { time: '15:43', icon: 'camera', text: '27 fotos nuevas' },
    { time: '18:00', icon: 'pin', text: 'Llegamos al alojamiento' },
  ]);

  readonly whocan = signal<WhocanItem[]>([
    { id: 'w1', need: '¿Quién lleva hielo?', who: ['MICHAEL', 'SARA'], me: true },
    { id: 'w2', need: 'Necesitamos conductor de vuelta', who: [], me: false },
  ]);

  readonly announce = signal<Announce>({
    title: 'Cambio de planes',
    body: 'Nos vemos a las 7:30 en la entrada principal.',
    by: 'SARA · ANFITRIONA',
    reads: 6,
    expires: 'CADUCA EN 2 H',
    live: true,
  });

  // ── Computed shared values (renderVals port) ─────────────────────────

  readonly palette = computed(() => PALETTES[this.type()]);

  /**
   * Brand accent — ORANGE, on every screen (nov-2026 art direction).
   * The references paint one single accent across all ten screens, so the
   * per-type pastel stopped being the interface colour and became what it
   * reads as in the posters: a label/avatar tint. `typeAccent` keeps it.
   */
  readonly accent = computed(() => BRAND.orange);
  readonly accentSoft = computed(() => BRAND.orangeSoft);

  /** The space type's own pastel — chips, avatars, category marks. */
  readonly typeAccent = computed(() => this.palette().a);
  readonly typeAccentSoft = computed(() => this.palette().soft);
  readonly typeTag = computed(() => this.palette().tag);

  readonly guestInitial = computed(() => (this.guest() || 'M').trim().charAt(0).toUpperCase());

  readonly countdown = computed(() => fmt(this.secs()));
  readonly countdownShort = computed(() => fmt(this.secs(), true));
  /** Giant Live Experience counter (`HH:MM:SS`). */
  readonly countdownClock = computed(() => clockFmt(this.secs()));

  readonly urgent = computed(() => this.secs() < 3 * 3600);
  readonly veryUrgent = computed(() => this.secs() < 30 * 60);

  /** Header ring tag + color (prototype `urgencyTag` / `urgentColor`). */
  readonly urgencyTag = computed(() => this.veryUrgent() ? 'TERMINA PRONTO' : this.urgent() ? 'POCAS HORAS' : 'RESTANTE');
  readonly urgentColor = computed(() => this.veryUrgent() ? '#FF4A17' : 'rgb(var(--ink-rgb) / .45)');

  /** Prototype `roomFilter`: whole room desaturates when the end is imminent. */
  readonly roomFilter = computed(() =>
    this.veryUrgent() ? 'saturate(.55)' : 'none');

  readonly checklistDone = computed(() => this.checklist().filter(i => i.done).length);
  readonly checklistTotal = computed(() => this.checklist().length);
  readonly progressPct = computed(() => Math.round((this.checklistDone() / this.checklistTotal()) * 100) + '%');
  readonly checkAllDone = computed(() => this.checklistDone() === this.checklistTotal());
  readonly checkTitle = computed(() => this.checkAllDone() ? 'Preparativos listos' : 'Preparativos');
  readonly checkIcon = computed<PopIconName>(() => this.checkAllDone() ? 'star4' : 'checkbox');
  readonly pendingItems = computed(() => this.checklistTotal() - this.checklistDone());

  readonly totalVotes = computed(() => this.poll().reduce((a, o) => a + o.votes, 0));
  readonly pollMeta = computed(() => `${this.totalVotes()} VOTOS · CIERRA A LAS 12:30`);
  readonly pollHint = computed(() => this.voted() === null ? 'TOCA PARA VOTAR' : 'PUEDES CAMBIAR TU VOTO');

  readonly peopleCount = 8;
  readonly facepile = [
    { initial: 'S', color: AV[0] },
    { initial: 'J', color: AV[1] },
    { initial: 'L', color: AV[2] },
    { initial: 'T', color: AV[3] },
  ];

  readonly photoCount = computed(() => `${this.photos().length} FOTOS`);

  /** Prototype `pulseBars`: 14 animated bars driven by activity volume. */
  readonly pulseBars = computed(() => {
    const s = this.photos().length + this.checklistDone();
    return Array.from({ length: 14 }, (_, i) => {
      const h = 6 + Math.abs(Math.sin((i + 1) * 1.7 + s * 0.6)) * 22;
      return { h: `${Math.round(h)}px`, op: 0.3 + (i / 14) * 0.7, delay: (i * 0.07).toFixed(2) + 's' };
    });
  });

  readonly activityLevel = computed(() => {
    const acts = this.photos().length + this.checklistDone() + this.totalVotes() + this.moments().length;
    return acts > 26 ? 'fire' : acts > 14 ? 'active' : 'calm';
  });
  readonly pulseLabel = computed(() =>
    ({ fire: '🔥 Muy activo', active: '✨ Activo', calm: '🌙 Tranquilo' })[this.activityLevel()]);
  readonly pulseSub = computed(() =>
    ({ fire: '8 PERSONAS · 23 ACCIONES ESTA HORA', active: '5 PERSONAS · 8 ACCIONES ESTA HORA', calm: '1 PERSONA · POCA ACTIVIDAD' })[this.activityLevel()]);

  readonly momentsReversed = computed(() => [...this.moments()].reverse());
  readonly momentsCount = computed(() => `${this.moments().length} MOMENTOS`);
  readonly momentLatest = computed(() => this.moments()[this.moments().length - 1].text);

  readonly nowItems = computed<NowItem[]>(() => {
    // Prototype `nowRaw` — the three-item live list of the room.
    const pending = this.pendingItems();
    const totalVotes = this.totalVotes();
    const list: NowItem[] = [
      { icon: 'car', text: 'Salida en 35 min', sub: 'AGENDA · 10:00', sheet: 'agenda' },
      this.voted() === null
        ? { icon: 'vote', text: 'Faltan 2 personas por votar', sub: '¿DÓNDE COMEMOS?', sheet: 'poll' }
        : { icon: 'poll', text: 'Pizza va ganando', sub: `${totalVotes} VOTOS`, sheet: 'poll' },
      pending > 0
        ? { icon: 'checkbox', text: `Quedan ${pending} cosas por preparar`, sub: 'PREPARATIVOS', sheet: 'checklist' }
        : { icon: 'star4', text: 'Preparativos completados', sub: 'NADA PENDIENTE', sheet: 'checklist' },
      { icon: 'camera', text: `${this.photos().length} fotos en el álbum`, sub: 'ÚLTIMA HACE 2 MIN', sheet: 'photos' },
    ];
    return list.slice(0, 3);
  });

  constructor() {
    this.startTick();
  }

  /** Extend the space lifetime: +seconds, visual toast (server-authoritative in Phase 3). */
  extend(s: number, label: string): void {
    this.secs.update(v => v + s);
    this.total.update(v => v + s);
    this.extended.set(true);
    this.ui.flash(`${label} añadidas`);
  }

  cycleEmoji(): void {
    const next = (this.emojiIdx() + 1) % EMOJIS.length;
    this.emojiIdx.set(next);
    this.emoji.set(EMOJIS[next]);
  }

  setType(t: SpaceType): void {
    this.type.set(t);
    this.emoji.set(PALETTES[t].emoji);
  }

  /** Home type card: pick + jump into the creation flow (falls back to ''). */
  pickTypeForCreate(t: SpaceType): void {
    this.setType(t);
    this.name.set(PALETTES[t].label === 'Viaje' ? 'Viaje a Guatapé' : '');
  }

  pushActivity(text: string): void {
    const initial = (this.guest() || 'Michael').charAt(0).toUpperCase();
    this.activityTouch({ initial, text: `${this.guest() || 'Michael'} ${text}`, when: 'ahora', color: AV[5] });
  }

  private activityTouch(item: Omit<ActivityItem, 'id'>): void {
    const id = ++this.activitySeq;
    this.activity.update(list => [{ id, ...item }, ...list]);
  }

  markCopied(): void {
    this.copied.set(true);
    this.ui.flash('Enlace copiado · pop.space/GTP-4K9');
    setTimeout(() => this.copied.set(false), 1600);
  }

  toggleChecklist(idx: number): void {
    const item = this.checklist()[idx];
    const nowDone = !item.done;
    this.checklist.update(list =>
      list.map((it, j) => (j === idx ? { ...it, done: nowDone } : it)));
    if (nowDone) {
      this.pushActivity(`completó “${item.text}”`);
    }
  }

  addChecklistPlaceholder(): void {
    this.ui.flash('Solo prototipo · sin backend');
  }

  vote(idx: number): void {
    const previous = this.voted();
    if (previous === idx) return;
    this.poll.update(list =>
      list.map(o =>
        o.id === idx ? { ...o, votes: o.votes + 1 }
        : o.id === previous ? { ...o, votes: o.votes - 1 }
        : o));
    this.voted.set(idx);
    this.pushActivity(`votó ${this.poll()[idx].label}`);
    this.ui.flash('Voto registrado');
  }

  addPhoto(): void {
    const id = ++this.photoSeq;
    this.photos.update(list => [{ id, by: (this.guest() || 'Michael').toUpperCase(), fill: list.length % PHOTO_FILLS.length }, ...list]);
    this.pushActivity('añadió 1 foto');
    this.ui.flash('Foto añadida');
  }

  setStatus(status: string): void {
    this.myStatus.set(status);
  }

  toggleWhocan(idx: number): void {
    const item = this.whocan()[idx];
    this.whocan.update(list =>
      list.map((w, j) => {
        if (j !== idx) return w;
        if (w.me) return { ...w, me: false, who: w.who.filter(n => n !== 'MICHAEL') };
        return { ...w, me: true, who: [...w.who, 'MICHAEL'] };
      }));
    this.ui.flash(item.me ? 'Te retiraste' : 'Te apuntaste');
  }

  togglePerm(): void {
    this.perm.update(v => !v);
    this.ui.flash(this.perm() ? 'Permiso dado' : 'Permiso retirado');
  }

  toggleSurprise(): void {
    this.surprise.update(v => !v);
    this.ui.flash('El álbum se revela al final');
  }

  revealPhotos(): void {
    this.revealed.set(true);
    this.ui.sheetId.set('photos');
    this.ui.flash('Las fotos ya están disponibles');
  }

  markRead(): void {
    this.readAnnounce.set(true);
    this.ui.flash('Sara ve que lo leíste');
  }

  dismissAnnounce(): void {
    this.announce.update(a => ({ ...a, live: false }));
  }

  raiseAlert(): void {
    this.alert.set(true);
    this.ui.flash('Aviso enviado a todos');
  }

  ackAlert(): void {
    this.alert.set(false);
    this.ui.flash('Entendido · 9 de 11 confirmaron');
  }

  toggleLive(): void {
    this.live.update(v => !v);
    this.ui.sheetId.set(null);
    this.ui.flash(this.live() ? 'Modo en vivo · solo lo esencial' : 'Volviste al espacio completo');
  }

  /** Roulette from the "tie" sheet — prototype `spin()`. */
  readonly spinning = signal(false);
  readonly spinPick = signal<string | null>(null);

  doSpin(): void {
    this.spinning.set(true);
    this.spinPick.set(null);
    setTimeout(() => {
      const opts = ['🍕 Pizza', '🍔 Hamburguesa'];
      this.spinning.set(false);
      this.spinPick.set(opts[Math.floor(Math.random() * opts.length)]);
      this.ui.flash('Decidido');
    }, 1500);
  }

  private startTick(): void {
    if (this.tick !== null) clearInterval(this.tick);
    this.tick = setInterval(() => {
      this.secs.update(s => (s > 0 ? s - 1 : 0));
    }, 1000);
  }
}
