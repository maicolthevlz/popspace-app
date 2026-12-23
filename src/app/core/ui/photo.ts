/**
 * Photo slot — the photographic layer of the Editorial Scrapbook references.
 *
 * The references are photo-led, and photographs are assets the owner supplies
 * (`frontend/public/photos/…`, see the README there). So this component does
 * two jobs: it lays the image out with the exact frame the poster uses, and —
 * when the file is not there yet — it shows the slot with its real shape and
 * NAMES THE MISSING FILE instead of pretending with a gradient. Dropping the
 * file in later changes nothing else.
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
  effect,
  inject,
} from '@angular/core';

import { ProductMode, spaceArtwork } from '../services/product-mode';
import { StudioClient } from '../api/studio-client';

export type PhotoFrame =
  | 'bleed' // full-bleed hero behind content (Live, Goodbye, People)
  | 'polaroid' // white border + caption, slightly rotated (scrapbook prints)
  | 'card' // rounded card, no border (grid tiles, recap mosaic)
  | 'avatar'; // circular participant portrait

@Component({
  selector: 'app-photo',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure
      class="ph"
      [class]="'ph--' + frame()"
      [class.ph--portrait]="frame() === 'avatar' && portrait() !== null"
      [style.--portrait-x]="portrait()?.x"
      [style.--portrait-y]="portrait()?.y"
      [style.--tilt]="tilt() + 'deg'"
      [style.aspect-ratio]="ratio()"
    >
      @if (!failed()) {
        <img
          class="ph-img"
          [src]="responsive()?.src ?? displaySrc()"
          [attr.srcset]="responsive()?.srcset ?? null"
          [attr.sizes]="responsive() ? sizes() : null"
          [alt]="displayAlt()"
          [style.object-position]="position()"
          loading="lazy"
          decoding="async"
          (error)="failed.set(true)"
        />
      } @else {
        <div class="ph-slot" role="img" [attr.aria-label]="alt()">
          <span class="ph-slot-mark">{{ frame() === 'avatar' ? '◍' : '▣' }}</span>
          @if (frame() !== 'avatar') {
            <span class="ph-slot-label">FALTA LA FOTO</span>
            <span class="ph-slot-file">{{ fileName() }}</span>
          }
        </div>
      }
      @if (caption(); as cap) {
        <figcaption class="ph-cap">{{ cap }}</figcaption>
      }
    </figure>
  `,
  styles: `
    :host {
      display: block;
    }
    .ph {
      position: relative;
      display: block;
      margin: 0;
      height: 100%;
      overflow: hidden;
      background: var(--gentle);
    }
    .ph-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    /* Empty slot: same shape, honest about what is missing. */
    .ph-slot {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 8px;
      text-align: center;
      background: repeating-linear-gradient(
        45deg,
        rgb(var(--ink-rgb) / 0.035) 0 10px,
        rgb(var(--ink-rgb) / 0.06) 10px 20px
      );
      border: 1px dashed rgb(var(--ink-rgb) / 0.22);
    }
    .ph-slot-mark {
      font-size: 20px;
      color: rgb(var(--ink-rgb) / 0.3);
      line-height: 1;
    }
    .ph-slot-label {
      font-family: var(--font-mono);
      font-size: 8.5px;
      letter-spacing: 0.14em;
      color: rgb(var(--ink-rgb) / 0.5);
    }
    .ph-slot-file {
      font-family: var(--font-mono);
      font-size: 8px;
      letter-spacing: 0.04em;
      color: rgb(var(--ink-rgb) / 0.34);
      word-break: break-all;
      max-width: 100%;
    }

    /* ── frames ─────────────────────────────────────────────────────── */
    .ph--bleed {
      width: 100%;
      border-radius: 0;
    }
    .ph--card {
      width: 100%;
      border-radius: var(--r-md);
    }

    .ph--polaroid {
      background: #fff;
      padding: 8px 8px 0;
      border-radius: 3px;
      box-shadow: var(--elev-2);
      transform: rotate(var(--tilt, 0deg));
      overflow: visible;
    }
    .ph--polaroid .ph-img,
    .ph--polaroid .ph-slot {
      border-radius: 2px;
    }

    .ph--avatar {
      border-radius: 50%;
      box-shadow: 0 0 0 2px var(--paper);
      flex: none;
    }
    .ph--avatar .ph-slot {
      border-radius: 50%;
      border-style: solid;
    }
    .ph--portrait .ph-img {
      position: absolute;
      width: 400%;
      height: 266.667%;
      max-width: none;
      object-fit: fill;
      left: var(--portrait-x);
      top: var(--portrait-y);
    }

    .ph-cap {
      font-family: 'Caveat', cursive;
      font-size: 15px;
      line-height: 1.15;
      color: var(--ink-fixed);
      padding: 6px 2px 8px;
      text-align: center;
    }

    @media (prefers-reduced-motion: reduce) {
      .ph--polaroid {
        transform: none;
      }
    }
  `,
})
export class Photo {
  private readonly mode = inject(ProductMode);
  private readonly studio = inject(StudioClient);
  readonly example = input(false);
  protected readonly displaySrc = computed(() => {
    const src = this.src();
    if (this.example() || this.mode.demo() || !src.startsWith('photos/')) return src;
    if (this.frame() === 'avatar') return spaceArtwork(this.alt(), true);
    return this.studio.urls()[this.studio.data().invitation_cover ?? ''] || spaceArtwork();
  });
  protected readonly displayAlt = computed(() =>
    !this.example() &&
    !this.mode.demo() &&
    this.src().startsWith('photos/') &&
    this.frame() !== 'avatar'
      ? 'Portada del espacio por personalizar'
      : this.alt(),
  );
  constructor() {
    effect(() => {
      this.displaySrc();
      this.failed.set(false);
    });
  }
  /** Path under `public/`, e.g. `photos/guatape-cover.jpg`. */
  readonly src = input.required<string>();
  readonly alt = input('');
  readonly position = input('50% center');
  readonly frame = input<PhotoFrame>('card');
  /** Scrapbook rotation in degrees — polaroid frames only. */
  readonly tilt = input(0);
  readonly caption = input('');
  /** CSS aspect-ratio for the slot, so layout never jumps when a file lands. */
  readonly ratio = input('4 / 3');

  /**
   * Anchos generados por `scripts/optimize-photos.py`, y los tiene **toda**
   * fotografía del catálogo: por eso el srcset se puede construir sin
   * comprobar qué existe para cada una.
   */
  private static readonly WIDTHS = [640, 1024] as const;

  /**
   * Las fotografías del producto se sirven en WebP responsivo.
   *
   * Llegaron como PNG de ~2,7 MB; el navegador baja ahora entre 50 y 350 kB
   * según su pantalla. La conversión se hace aquí y no en cada plantilla para
   * que ninguna llamada existente tenga que cambiar: siguen pidiendo
   * `photos/algo.png` y reciben el juego de WebP. Cualquier otra ruta (retrato
   * generado, URL firmada del Studio) pasa intacta.
   */
  protected readonly responsive = computed(() => {
    const match = this.displaySrc().match(/^photos\/([a-z0-9-]+)\.png(#.*)?$/);
    if (!match) return null;
    const base = `photos/${match[1]}`;
    return {
      src: `${base}-1024.webp`, // el que elige un navegador sin soporte de srcset
      srcset: Photo.WIDTHS.map((w) => `${base}-${w}.webp ${w}w`).join(', '),
    };
  });

  /**
   * El lienzo es una columna de teléfono de 480 px (app.scss), así que una foto
   * a sangre nunca pasa de ese ancho: el navegador escoge 640/1024/1536 según
   * su densidad. Los avatares se pintan pequeños pero el recorte de retrato los
   * amplía al 400 %, de ahí los 640 px.
   */
  protected readonly sizes = computed(() =>
    this.frame() === 'avatar' ? '640px' : '(max-width: 480px) 100vw, 480px',
  );

  protected readonly failed = signal(false);
  protected readonly portrait = computed(() => {
    if (!this.mode.demo() && !this.example()) return null;
    const match = this.src().match(/#portrait=(\d)/);
    if (!match) return null;
    const faces = [
      [0.19, 0.26],
      [0.36, 0.28],
      [0.57, 0.27],
      [0.76, 0.28],
      [0.29, 0.57],
      [0.49, 0.56],
      [0.65, 0.67],
      [0.8, 0.52],
    ];
    const face = faces[Number(match[1]) % faces.length];
    return { x: `${50 - 400 * face[0]}%`, y: `${50 - 266.667 * face[1]}%` };
  });

  protected readonly fileName = computed(() => {
    const parts = this.src().split('/');
    return parts[parts.length - 1] || this.src();
  });
}
