/**
 * MEMORY STUDIO — reconstruction of the nov-2026 reference poster.
 *
 * "Tus viajes en historias que siempre puedes revivir": the four tabs, the
 * handwritten recap hero, the four stat tiles, the highlighted-moments
 * timeline with its like counts, the one-line quote, the top moments and the
 * trip checklist.
 *
 * The stats and the timeline come from the space's REAL event log when one is
 * connected (`space_events` is the germ of Moments, §13.1) — a moment the
 * server never recorded is a moment this screen does not claim.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { StudioClient } from '../../core/api/studio-client';
import { StudioTools } from '../../core/ui/studio-tools';
import { SpaceClient } from '../../core/api/space-client';
import { realEventText } from '../../core/api/event-text';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

interface Moment {
  id?: string;
  liked?: boolean;
  date: string;
  time: string;
  title: string;
  body: string;
  /** No photo: the card shows a plain tile, never a stock image. */
  photo?: string;
  likes: number;
}

const TABS = ['Momentos', 'Recap', 'Fotos', 'Notas'] as const;

/** The poster's story, shown when no real space is connected. */
const DEMO_MOMENTS: Moment[] = [
  {
    date: '12 Jul',
    time: '10:24 AM',
    title: 'Llegada a Guatapé',
    body: 'Comienza la aventura juntos.',
    photo: PHOTOS.groupSelfie,
    likes: 12,
  },
  {
    date: '12 Jul',
    time: '4:30 PM',
    title: 'Kayak en la represa',
    body: 'Risas, sol y paisajes increíbles.',
    photo: PHOTOS.recap[1],
    likes: 24,
  },
  {
    date: '13 Jul',
    time: '9:15 AM',
    title: 'Subimos el Peñol',
    body: '700 escalones, mil grandes historias.',
    photo: PHOTOS.cover,
    likes: 32,
  },
  {
    date: '14 Jul',
    time: '7:20 PM',
    title: 'Cena en el pueblo',
    body: 'Buena comida, mejores personas.',
    photo: PHOTOS.recap[3],
    likes: 18,
  },
  {
    date: '15 Jul',
    time: '11:00 AM',
    title: 'Último día',
    body: 'Nos llevamos mucho más que fotos.',
    photo: PHOTOS.groupBacks,
    likes: 26,
  },
];

const DEMO_CHECKS = [
  'Transporte',
  'Alojamiento',
  'Kayak',
  'Subir al Peñol',
  'Cena en el pueblo',
  'Fotos grupales',
];

/** Una cifra del recap, con su pictograma y su tinte de fondo. */
interface RecapStat {
  icon: PopIconName;
  value: string;
  label: string;
  tint: string;
}

@Component({
  selector: 'app-recap',
  imports: [StudioTools, Photo, PopIcon],
  templateUrl: './recap.html',
  styleUrl: './recap.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Recap {
  protected readonly studio = inject(StudioClient);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly tabs = TABS;
  protected readonly tab = signal<string>('Momentos');
  protected readonly hero = PHOTOS.cover;
  protected readonly mosaic = computed(() =>
    this.api.connected()
      ? this.studio
          .data()
          .gallery.map((p) => this.studio.urls()[p.raw_path])
          .filter(Boolean)
          .slice(0, 4)
      : [PHOTOS.kayak, PHOTOS.groupSelfie, PHOTOS.cover, PHOTOS.sunset],
  );
  protected readonly demoChecks = computed(() =>
    this.api.connected()
      ? this.studio.data().checklist
      : DEMO_CHECKS.map((label) => ({ label, done: true })),
  );
  protected readonly checked = computed(() => this.demoChecks().filter((c) => c.done).length);
  protected readonly quote = computed(
    () =>
      this.studio.data().memory?.quote ??
      (this.api.connected() ? '' : 'Paisajes increíbles, mejores personas.'),
  );
  /** Photos past the four shown in «top momentos»; the poster's own number in the demo. */
  protected readonly topRest = computed(() =>
    this.api.connected()
      ? Math.max(0, this.studio.data().gallery.length - this.mosaic().length)
      : 17,
  );

  protected readonly dateLine = computed(() =>
    this.api.connected()
      ? `${this.api.members().length} personas · ${this.state.countdownShort()} restantes`
      : '12 – 15 Jul 2025',
  );

  /* ── stats: real event log when connected ─────────────────────────── */

  protected readonly stats = computed<RecapStat[]>(() => {
    if (!this.api.connected()) {
      return [
        { icon: 'users', value: '8', label: 'personas', tint: 'var(--glow)' },
        { icon: 'image', value: '124', label: 'fotos', tint: 'var(--yes-soft)' },
        { icon: 'checkbox', value: '12', label: 'tareas', tint: 'var(--where-soft)' },
        { icon: 'vote', value: '16', label: 'decisiones', tint: 'var(--flag-soft)' },
      ];
    }
    const events = this.api.events();
    const photos = this.studio.data().gallery.length;
    const decisions = events.filter(
      (e) => e.type === 'ready.response' && (e.payload ?? {})['all_voted'] === true,
    ).length;
    const notes = this.api.contents().filter((c) => c.kind === 'nota').length;
    return [
      {
        icon: 'users',
        value: String(this.api.members().length),
        label: 'personas',
        tint: 'var(--glow)',
      },
      { icon: 'image', value: String(photos), label: 'fotos', tint: 'var(--yes-soft)' },
      { icon: 'note', value: String(notes), label: 'notas', tint: 'var(--where-soft)' },
      {
        icon: 'vote',
        value: String(decisions + this.studio.data().polls.filter((p) => p.closed).length),
        label: 'decisiones',
        tint: 'var(--flag-soft)',
      },
    ];
  });

  /** Highlighted moments: the real event stream, or the poster's story. */
  protected readonly moments = computed<Moment[]>(() => {
    if (!this.api.connected()) return DEMO_MOMENTS;
    const months = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];
    if (this.studio.data().gallery.length)
      return this.studio
        .data()
        .gallery.map((p) => ({
          id: p.id,
          liked: p.liked,
          date: new Date(p.created_at || Date.now()).toLocaleDateString('es-CO', {
            day: 'numeric',
            month: 'short',
          }),
          time: new Date(p.created_at || Date.now()).toLocaleTimeString('es-CO', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          title: p.caption,
          body: p.author,
          photo: this.studio.urls()[p.raw_path] || undefined,
          likes: p.likes,
        }));
    return this.api
      .events()
      .slice(0, 8)
      .map((e) => {
        const when = new Date(e.created_at);
        const p = (e.payload ?? {}) as Record<string, string>;
        return {
          date: `${when.getDate()} ${months[when.getMonth()]}`,
          time: when.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }),
          title: realEventText(e.type, p),
          body: '',
          likes: 0,
        };
      });
  });

  protected readonly hasMoments = computed(() => this.moments().length > 0);

  protected avatar(name: string): string {
    return avatarFor(name);
  }

  /* ── actions ──────────────────────────────────────────────────────── */

  protected back(): void {
    void this.router.navigate(['/cierre']);
  }

  protected pickTab(t: string): void {
    // The photos of a space live in one place: the collective gallery.
    if (t === 'Fotos') {
      void this.router.navigate(['/galeria']);
      return;
    }
    this.tab.set(t);
  }

  /** Notas: real `content_items` of kind `nota` when a space is connected. */
  protected readonly notes = computed(() =>
    this.api.notes().map((n) => ({
      text: String((n.payload ?? {})['text'] ?? n.title ?? ''),
      author: n.author_name,
      when: new Date(n.created_at).toLocaleString('es', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    })),
  );

  protected openTakeout(): void {
    void this.studio.download();
  }

  protected likeMoment(moment: Moment): void {
    if (moment.id) void this.studio.live.act('/studio/photos/' + moment.id + '/like', {});
  }

  protected makeRecap(): void {
    void this.studio.poster(this.mosaic()[0] || (this.api.connected() ? 'photos/' : this.hero), {
      title: this.state.name(),
      dates: this.dateLine(),
      host: this.api.me()?.display_name ?? 'Nuestro grupo',
      message: this.quote(),
      theme: 'postal',
    });
  }

  /** RC 1.0: a real space is not closed from here. It goes to the closing
   * screen, whose actions are real; only the demo shows the final poster. */
  protected goFinished(): void {
    void this.router.navigate([this.api.connected() ? '/cierre' : '/finalizado']);
  }
}
