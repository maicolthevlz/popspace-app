/**
 * COLLECTIVE GALLERY — reconstruction of the nov-2026 reference poster.
 *
 * "Un álbum vivo, creado entre todos": the contributor facepile, the upload
 * action, filter chips, album strip, the masonry grid with its like counts,
 * the highlighted moments row, and the immersive dark viewer with its
 * thumbnail strip and author line.
 *
 * Uploads are REAL when a space is connected: a photo goes through POPSHOT's
 * storage (§15.4) — the same bytes the server validated. The grid still shows
 * the poster's album while the owner's files are not in `public/photos/`, and
 * says so.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { StudioClient } from '../../core/api/studio-client';
import { SpaceClient } from '../../core/api/space-client';
import { spaceArtwork } from '../../core/services/product-mode';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon } from '../../core/ui/pop-icon';

interface Shot {
  id?: string;
  liked?: boolean;
  src: string;
  author: string;
  when: string;
  place: string;
  caption: string;
  likes: number;
  album: string;
  span: 'tall' | 'wide' | 'unit';
  /** Only the hero tile carries an album count, like the reference. */
  albumCount?: number;
}

const FILTERS = ['Todo', 'Personas', 'Momentos', 'Lugares'] as const;

const ALBUMS = [
  { name: 'Todos', count: 124, cover: PHOTOS.cover },
  { name: 'Guatapé', count: 56, cover: PHOTOS.cover },
  { name: 'Atardeceres', count: 28, cover: PHOTOS.sunset },
  { name: 'Amigos', count: 43, cover: PHOTOS.groupSelfie },
  { name: 'Comida', count: 21, cover: PHOTOS.recap[3] },
];

const HIGHLIGHTS = [
  { name: 'Primer día', count: 24, cover: PHOTOS.groupSelfie },
  { name: 'En lancha', count: 36, cover: PHOTOS.recap[1] },
  { name: 'La Piedra', count: 31, cover: PHOTOS.cover },
  { name: 'Comida', count: 18, cover: PHOTOS.recap[3] },
];

/** The poster's album. Replaced tile by tile as the owner's files land. */
const SHOTS: Shot[] = [
  {
    src: PHOTOS.cover,
    author: 'Mariana',
    when: 'Hace 2 h',
    place: 'Guatapé',
    caption: 'Guatapé',
    likes: 23,
    album: 'Lugares',
    span: 'tall',
    albumCount: 56,
  },
  {
    src: PHOTOS.groupSelfie,
    author: 'Santi',
    when: 'Hace 2 h',
    place: 'El pueblo',
    caption: 'La mejor compañía',
    likes: 31,
    album: 'Personas',
    span: 'unit',
  },
  {
    src: PHOTOS.sunset,
    author: 'Valentina',
    when: 'Hace 2 h',
    place: 'Mirador La Piedra',
    caption: 'Este atardecer no se olvida nunca ♥',
    likes: 17,
    album: 'Momentos',
    span: 'unit',
  },
  {
    src: PHOTOS.boatFriends,
    author: 'Santiago',
    when: 'Hace 3 h',
    place: 'Mirador La Piedra',
    caption: 'Qué lugar, qué gente, qué viaje ♥',
    likes: 12,
    album: 'Momentos',
    span: 'unit',
  },
  {
    src: PHOTOS.kayak,
    author: 'Camila',
    when: 'Hace 4 h',
    place: 'La lancha',
    caption: 'En lancha',
    likes: 14,
    album: 'Momentos',
    span: 'unit',
  },
  {
    src: PHOTOS.town,
    author: 'Juan',
    when: 'Hace 5 h',
    place: 'Calles de Guatapé',
    caption: 'Lugares que también cuentan',
    likes: 9,
    album: 'Lugares',
    span: 'unit',
  },
  {
    src: PHOTOS.recap[3],
    author: 'Laura',
    when: 'Hace 6 h',
    place: 'El Muelle',
    caption: 'Comida',
    likes: 9,
    album: 'Lugares',
    span: 'unit',
  },
];

@Component({
  selector: 'app-gallery',
  imports: [Photo, PopIcon],
  templateUrl: './gallery.html',
  styleUrl: './gallery.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Gallery {
  protected readonly studio = inject(StudioClient);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  /** RC 1.0: in a real space the albums and filters are the ones its photos
   * actually carry, never the poster's Guatapé list. */
  private readonly realAlbums = computed(() => [
    ...new Set(this.allShots().map((s) => s.album).filter(Boolean)),
  ]);
  protected readonly filters = computed<readonly string[]>(() =>
    this.api.connected() ? ['Todo', ...this.realAlbums()] : FILTERS,
  );
  protected readonly albums = computed(() =>
    this.api.connected()
      ? ['Todos', ...this.realAlbums()].map((name) => {
          const shots = this.allShots().filter((p) => this.inAlbum(p, name));
          return { name, count: shots.length, cover: shots[0]?.src ?? spaceArtwork(this.state.name()) };
        })
      : ALBUMS,
  );
  protected readonly highlights = computed(() =>
    this.api.connected()
      ? this.albums()
          .filter((a) => a.count > 0)
          .slice(1, 5)
      : HIGHLIGHTS,
  );

  protected readonly filter = signal<string>('Todo');
  protected readonly album = signal('Todos');
  protected readonly tab = signal('galeria');
  protected readonly busy = signal(false);

  /** Index of the open shot in the immersive viewer, or null when closed. */
  protected readonly viewer = signal<number | null>(null);
  protected readonly liked = signal<Set<string>>(new Set());

  protected readonly allShots = computed<Shot[]>(() =>
    this.api.connected()
      ? this.studio.data().gallery.flatMap((p, i) => {
          const src = this.studio.urls()[p.raw_path];
          if (!src) return [];
          return [
            {
              ...p,
              src,
              when: p.created_at
                ? new Date(p.created_at).toLocaleString('es-CO', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Ahora',
              span: (i === 0 ? 'tall' : 'unit') as Shot['span'],
              albumCount: this.studio.data().gallery.length,
            },
          ];
        })
      : SHOTS,
  );
  protected inAlbum(shot: Shot, album: string): boolean {
    if (this.api.connected()) return album === 'Todos' || shot.album === album;
    return (
      album === 'Todos' ||
      album === 'Primer día' ||
      shot.album === album ||
      (album === 'Guatapé' && shot.album === 'Lugares') ||
      (album === 'Amigos' && shot.album === 'Personas') ||
      (album === 'En lancha' && shot.album === 'Momentos') ||
      (album === 'La Piedra' && shot.album === 'Lugares')
    );
  }
  protected readonly shots = computed<Shot[]>(() =>
    this.allShots().filter(
      (s) =>
        (this.filter() === 'Todo' || s.album === this.filter()) && this.inAlbum(s, this.album()),
    ),
  );

  protected readonly current = computed(() => {
    const i = this.viewer();
    return i === null ? null : (this.shots()[i] ?? null);
  });

  protected readonly people = computed(() =>
    this.api.connected()
      ? this.api.members().map((m) => m.display_name)
      : ['Mariana', 'Santi', 'Vale', 'Camila', 'Juan'],
  );

  protected readonly rest = computed(() =>
    Math.max(0, (this.api.connected() ? this.api.members().length : 8) - 5),
  );

  protected readonly peopleLine = computed(() => {
    const n = this.api.connected() ? this.api.members().length : 8;
    return `${n} ${n === 1 ? 'persona' : 'personas'} compartiendo momentos`;
  });

  protected avatar(name: string): string {
    return avatarFor(name);
  }

  private key(s: Shot): string {
    return s.id ?? s.src + s.caption;
  }
  protected isLiked(i: number): boolean {
    const s = this.shots()[i];
    return !!s && (this.api.connected() ? !!s.liked : this.liked().has(this.key(s)));
  }
  protected likeCount(s: Shot, i: number): number {
    return s.likes + (!this.api.connected() && this.isLiked(i) ? 1 : 0);
  }

  /* ── actions ──────────────────────────────────────────────────────── */

  protected back(): void {
    void this.router.navigate(['/sala']);
  }

  protected open(i: number): void {
    this.viewer.set(i);
  }
  protected close(): void {
    this.viewer.set(null);
  }

  protected prev(): void {
    this.viewer.update((i) =>
      i === null ? null : (i - 1 + this.shots().length) % this.shots().length,
    );
  }

  protected next(): void {
    this.viewer.update((i) => (i === null ? null : (i + 1) % this.shots().length));
  }

  protected toggleLike(i: number): void {
    const s = this.shots()[i];
    if (!s) return;
    if (s.id) {
      void this.studio.live.act('/studio/photos/' + s.id + '/like', {});
      return;
    }
    this.liked.update((set) => {
      const copy = new Set(set);
      const key = this.key(s);
      if (copy.has(key)) copy.delete(key);
      else copy.add(key);
      return copy;
    });
  }
  protected async downloadCurrent(): Promise<void> {
    const s = this.current();
    if (!s) return;
    try {
      const blob = await fetch(s.src).then((r) => r.blob());
      const url = URL.createObjectURL(blob);
      this.studio.save(url, 'popspace-foto.png');
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      this.ui.flash('No se pudo descargar la foto');
    }
  }
  protected async upload(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.busy.set(true);
    try {
      for (const file of files) if (!(await this.studio.upload(file))) break;
    } finally {
      this.busy.set(false);
    }
  }
  protected openFavourite(s: Shot): void {
    this.filter.set('Todo');
    this.album.set('Todos');
    this.tab.set('galeria');
    this.viewer.set(this.allShots().findIndex((p) => this.key(p) === this.key(s)));
  }
  protected moments(): void {
    void this.router.navigate(['/recap']);
  }

  protected pickTab(key: string): void {
    // The map of the space is Plan Vivo's, not a second one.
    if (key === 'mapa') {
      void this.router.navigate(['/popmap']);
      return;
    }
    this.tab.set(key);
  }

  /** Favourites = what this device actually hearted. Nothing is pre-filled. */
  protected readonly favourites = computed(() =>
    this.allShots().filter((s) => (this.api.connected() ? s.liked : this.liked().has(this.key(s)))),
  );

  /** Albums with their real tile count from the shot list. */
  protected readonly albumRows = computed(() =>
    this.albums().map((a) => ({
      ...a,
      tiles: this.allShots().filter((s) => this.inAlbum(s, a.name)),
    })),
  );

  protected openAlbum(name: string): void {
    this.album.set(name);
    this.filter.set('Todo');
    this.tab.set('galeria');
  }
}
