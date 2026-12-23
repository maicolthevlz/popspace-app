/** POPCAPSULE — Recuerdos con fecha de apertura y acceso controlado por el servidor. */

import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect,
} from '@angular/core';
import { ExperienceClient } from '../../core/api/experience-client';
import { ExperienceTools } from '../../core/ui/experience-tools';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

type TabKey = 'fotos' | 'videos' | 'audios' | 'mensajes';

const TABS = [
  { key: 'fotos', label: 'Fotos', icon: 'image' },
  { key: 'videos', label: 'Videos', icon: 'video' },
  { key: 'audios', label: 'Audios', icon: 'mic' },
  { key: 'mensajes', label: 'Mensajes', icon: 'mail' },
] as const satisfies readonly { key: TabKey; label: string; icon: PopIconName }[];

/** Lo que se puede dejar dentro, con su promesa en una línea. */
const KINDS: { icon: PopIconName; title: string; body: string }[] = [
  { icon: 'camera', title: 'Fotos', body: 'Recuerdos que cobren vida más adelante.' },
  { icon: 'video', title: 'Videos', body: 'Momentos que valen la espera.' },
  { icon: 'mic', title: 'Audios', body: 'Voces, risas y mensajes reales.' },
  { icon: 'mail', title: 'Mensajes secretos', body: 'Palabras que sólo se revelarán al abrirla.' },
];

/** Las tres muestras del póster, declaradas como tales. */
const SEALED = [
  { icon: 'mail' as PopIconName, kind: 'Mensaje secreto', text: '«No abras esto hasta que estemos todos juntos.»' },
  { icon: 'mic' as PopIconName, kind: 'Nota de voz', text: '0:23' },
  { icon: 'video' as PopIconName, kind: 'Video', text: '«Un mensaje de nosotros del pasado…»' },
];

@Component({
  selector: 'app-popcapsule',
  imports: [ExperienceTools, Photo, PopIcon],
  templateUrl: './popcapsule.html',
  styleUrl: './popcapsule.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopCapsule {
  protected readonly live = inject(ExperienceClient);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly hero = PHOTOS.sunset;
  protected readonly mosaic = PHOTOS.recap;
  protected readonly tabs = TABS;
  protected readonly kinds = KINDS;
  protected readonly sealed = computed(() => this.api.connected()
    ? (this.live.data().capsule?.entries ?? []).map(e => ({kind: e.kind === 'mensajes' ? 'Mensaje secreto' : e.kind, icon: (e.kind === 'mensajes' ? 'mail' : e.kind === 'audios' ? 'mic' : e.kind === 'videos' ? 'video' : 'image') as PopIconName, text: e.locked ? 'Guardado bajo llave hasta la apertura' : e.text ?? 'Tu recuerdo ya se puede abrir'}))
    : SEALED);

  protected readonly tab = signal<TabKey>('fotos');
  private readonly now = signal(Date.now());

  constructor() {
    effect(() => { if (this.live.data().capsule?.opened) void this.live.reveal(); });
    const id = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  /**
   * La fecha de apertura. Por defecto, un año después de hoy — que es
   * exactamente la promesa del módulo: «guardar hoy lo que quieres revivir
   * mañana». Cuando POPCAPSULE tenga tabla, saldrá del servidor.
   */
  protected readonly opensAt = computed(() => {
    const cap = this.live.data().capsule;
    if (cap) return new Date(cap.opens_at);
    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(18, 0, 0, 0); return d;
  });

  protected readonly openDate = computed(() =>
    this.opensAt().toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }));

  protected readonly openTime = computed(() =>
    this.unscheduled()
      ? '—'
      : this.opensAt().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }));

  /** RC 1.0: a real space with no capsule yet has no opening time to show. */
  protected readonly unscheduled = computed(() => this.api.connected() && !this.live.data().capsule);

  /** Cuenta regresiva real contra esa fecha. */
  protected readonly left = computed(() => {
    const ms = Math.max(0, this.opensAt().getTime() - (this.now() + this.live.serverTime() - Date.now()));
    const d = Math.floor(ms / 86400000);
    const h = Math.floor((ms % 86400000) / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  });

  protected readonly isOpen = computed(() => { this.now(); return this.api.connected() ? !!this.live.data().capsule?.opened : false; });

  /** Los aportes se aceptan hasta el instante de apertura. */
  protected readonly contributeUntil = computed(() => {
    const d = new Date(this.opensAt());
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
  });

  protected readonly people = computed(() =>
    this.api.connected() ? this.api.members().map(m => m.display_name)
      : ['Mariana', 'Santi', 'Vale', 'Camila', 'Juan', 'Laura', 'Andrés', 'Sofía']);

  protected readonly faces = computed(() =>
    this.people().slice(0, 4).map(n => ({ name: n, photo: avatarFor(n) })));

  protected readonly rest = computed(() => Math.max(0, this.people().length - 4));

  /**
   * Lo que YA hay en el espacio y podría viajar dentro de la cápsula.
   * Son cifras reales: fotos del POPSHOT y notas del espacio.
   */
  protected readonly counts = computed(() => {
    if (!this.api.connected()) {
      return { fotos: 124, videos: 18, audios: 9, mensajes: 27 };
    }
    const entries = this.live.data().capsule?.entries ?? [];
    return {fotos: entries.filter(e => e.kind === 'fotos').length, videos: entries.filter(e => e.kind === 'videos').length,
      audios: entries.filter(e => e.kind === 'audios').length, mensajes: entries.filter(e => e.kind === 'mensajes').length};
  });

  protected readonly tabCount = computed(() => this.counts()[this.tab()]);

  protected readonly steps = computed(() => {
    const open = this.isOpen();
    return [
      { label: 'Creación', sub: this.live.data().capsule ? 'Sellada' : 'Por crear', done: !!this.live.data().capsule || !this.api.connected(), now: false },
      { label: 'Aportes', sub: this.unscheduled() ? 'Cuando haya fecha' : `Hasta el ${this.contributeUntil()}`,
        done: open || !this.api.connected(), now: this.api.connected() && !this.unscheduled() && !open },
      { label: 'Esperando', sub: this.unscheduled() ? 'Sin fecha' : this.left(), done: open, now: !this.api.connected() && !open },
      { label: 'Apertura', sub: this.unscheduled() ? 'Por programar' : `${this.openDate()} · ${this.openTime()}`, done: open, now: false },
    ];
  });

  protected pickTab(k: TabKey): void { this.tab.set(k); }

  /* ── acciones ─────────────────────────────────────────────────────── */

  protected schedule(): void { this.live.open('capsule'); }
  protected contribute(): void {
    if (!this.live.data().capsule && this.api.connected()) { this.ui.flash('Primero el anfitrión debe programar la apertura'); return; }
    this.live.open('contribute');
  }
  protected relive(): void { document.getElementById('capsule-entries')?.scrollIntoView({behavior: 'smooth'}); void this.live.reveal(); }

  protected back(): void { void this.router.navigate(['/sala']); }
  protected share(): void { void this.router.navigate(['/invitar']); }
  /** RC 1.0: «Compartir recuerdos» opens POP MEMORIES (shareable cards), not the invite screen. */
  protected shareMemories(): void {
    void this.router.navigate([this.api.connected() ? '/memories' : '/invitar']);
  }
}
