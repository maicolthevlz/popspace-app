/**
 * LIVE EXPERIENCE — reconstruction of the nov-2026 reference poster.
 *
 * Composition is the poster's: cream header (back · facepile · menu), the
 * space identity, a photographic hero carrying the GIANT counter, then the
 * orange alert, the group check-in and the quick actions.
 *
 * Two truths, never mixed: with a real space connected every number comes from
 * the server (members, check-in, the host's broadcast, the countdown); without
 * one the screen shows the poster's own cast and SAYS SO in a footer line.
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  DestroyRef,
} from '@angular/core';

import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { StudioClient } from '../../core/api/studio-client';
import { StudioTools } from '../../core/ui/studio-tools';
import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon } from '../../core/ui/pop-icon';

/** The reference cast — used only when no real space is connected. */
const DEMO_CAST = [
  { name: 'Mariana', done: true },
  { name: 'Santi', done: true },
  { name: 'Vale', done: true },
  { name: 'Camila', done: true },
  { name: 'Juan', done: true },
  { name: 'Laura', done: true },
  { name: 'Andrés', done: false },
  { name: 'Sofía', done: false },
];

const FACES_SHOWN = 5;

@Component({
  selector: 'app-live',
  imports: [StudioTools, Photo, PopIcon],
  templateUrl: './live.html',
  styleUrl: './live.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Live {
  protected readonly studio = inject(StudioClient);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly mapMember = signal('');
  protected readonly locations = computed(() =>
    this.studio
      .data()
      .presence.flatMap((p) =>
        p.lat != null && p.lng != null
          ? [
              {
                id: p.author_id,
                lat: p.lat,
                lng: p.lng,
                name:
                  this.api.members().find((m) => m.id === p.author_id)?.display_name ??
                  'Participante',
                at: p.updated_at ?? '',
              },
            ]
          : [],
      ),
  );
  protected readonly selectedLocation = computed(
    () => this.locations().find((p) => p.id === this.mapMember()) ?? this.locations()[0] ?? null,
  );
  protected readonly locationUrl = computed(() => {
    const p = this.selectedLocation();
    if (!p) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.openstreetmap.org/export/embed.html?bbox=${p.lng - 0.007},${p.lat - 0.007},${p.lng + 0.007},${p.lat + 0.007}&layer=mapnik&marker=${p.lat},${p.lng}`,
    );
  });
  private readonly now = signal(Date.now());
  constructor() {
    const t = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
  }
  protected readonly activity = computed(() => {
    this.now();
    return this.studio.currentActivity();
  });
  protected readonly countdown = computed(() => {
    const a = this.activity();
    if (!this.api.connected()) return '00:28:14';
    const target = a ? Date.parse(a.ends_at) : Date.parse(this.api.space()?.expires_at ?? '');
    const secs = Math.max(0, Math.floor((target - this.now()) / 1000));
    return [Math.floor(secs / 3600), Math.floor((secs % 3600) / 60), secs % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
  });
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly heroPhoto = PHOTOS.home;

  /* ── identity ─────────────────────────────────────────────────────── */

  protected readonly peopleTotal = computed(() =>
    this.api.connected() ? this.api.members().length : DEMO_CAST.length,
  );

  protected readonly subtitle = computed(() => {
    const n = this.peopleTotal();
    const people = `${n} ${n === 1 ? 'persona' : 'personas'}`;
    if (!this.api.connected()) return `12 – 15 Jul 2025 · ${people}`;
    return `${this.state.countdownShort()} restantes · ${people}`;
  });

  /** Header facepile: three portraits, like the poster. */
  protected readonly pile = computed(() => this.roster().slice(0, 3));

  /* ── roster: server members, or the reference cast ────────────────── */

  private readonly roster = computed(() => {
    if (!this.api.connected()) {
      return DEMO_CAST.map((p) => ({ ...p, photo: avatarFor(p.name) }));
    }
    return this.api.members().map((m) => ({
      name: m.display_name,
      done: m.checkin_at !== null,
      photo: avatarFor(m.display_name),
    }));
  });

  /* ── the giant counter ────────────────────────────────────────────── */

  protected readonly liveLabel = computed(() =>
    this.api.connected() ? 'En vivo desde' : 'En vivo desde',
  );

  protected readonly placeLabel = computed(() =>
    // A real space has no itinerary yet (Plan Vivo is FASE C), so the honest
    // headline is the space itself, not a place nobody declared.
    this.api.connected() ? this.activity()?.title || this.state.name() : 'Subida al Peñol',
  );

  protected readonly countLabel = computed(() =>
    this.api.connected()
      ? this.activity()
        ? 'para completar este plan'
        : 'para el cierre del espacio'
      : 'para llegar a la cima',
  );

  /* ── the orange alert ─────────────────────────────────────────────── */

  protected readonly alert = computed(() => {
    if (!this.api.connected()) {
      return {
        title: '¡Importante ahora!',
        when: 'Hace 5 min',
        body: 'Nos vemos en la entrada principal del Peñol en 10 min. ¡No se atrasen! 🙌',
        canAck: false,
        acked: false,
      };
    }
    const b = this.api.broadcast();
    if (!b) return null; // nothing announced → no card, no invention
    return {
      title: b.kind === 'cambio' ? '¡Cambio de plan!' : '¡Importante ahora!',
      when: `${b.ack_count} DE ${b.members_count} LEÍDO`,
      body: b.message,
      canAck: b.requires_ack,
      acked: b.my_ack,
    };
  });

  protected async ack(): Promise<void> {
    try {
      await this.api.ackBroadcast();
    } catch {
      this.ui.flash('No se pudo confirmar · reintenta');
    }
  }

  /* ── group check-in (server truth) ────────────────────────────────── */

  protected readonly checkin = computed(() => {
    const list = this.roster();
    return { done: list.filter((p) => p.done).length, total: list.length };
  });

  protected readonly checkinFaces = computed(() => this.roster().slice(0, FACES_SHOWN));
  protected readonly checkinRest = computed(() => Math.max(0, this.roster().length - FACES_SHOWN));

  /* ── quick actions ────────────────────────────────────────────────── */

  protected async here(): Promise<void> {
    await this.studio.shareLocation('aqui');
  }

  protected shoot(): void {
    void this.router.navigate(['/galeria']);
  }
  protected closeLive(): void {
    if (this.router.url.startsWith('/en-vivo')) void this.router.navigate(['/sala']);
    else this.state.toggleLive();
  }
  protected say(): void {
    this.studio.open('message');
  }
  protected poll(): void {
    void this.router.navigate(['/decisiones']);
  }
  protected people(): void {
    void this.router.navigate(['/personas']);
  }
}
