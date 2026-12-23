/**
 * Mapa propio de teselas OSM (BLOCK B de la expansión).
 *
 * El iframe embebido de POPMAP sólo admite un marcador y no deja dibujar
 * personas, precisión ni puntos de encuentro. Este componente pinta teselas
 * Web Mercator con <img>, marcadores HTML encima y gestos de arrastre/zoom, sin
 * dependencias nuevas. La atribución de OpenStreetMap es obligatoria y visible.
 */
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  type LatLng,
  TILE_SIZE,
  centerOf,
  fitZoom,
  metersPerPixel,
  project,
  unproject,
} from '../geo/geodesy';

/** Servidor de teselas. Uso moderado y con atribución según la política de OSM. */
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;

export type MarkerShape = 'person' | 'meet' | 'place' | 'me';

export interface MapMarker extends LatLng {
  id: string;
  shape: MarkerShape;
  label: string;
  /** Texto corto dentro del marcador (iniciales, icono textual). */
  glyph?: string;
  color: string;
  ink?: string;
  /** Radio de incertidumbre en metros: se dibuja como halo. */
  radiusM?: number;
  /** Atenúa marcadores con ubicación vieja. */
  faded?: boolean;
}

interface Tile {
  key: string;
  url: string;
  left: number;
  top: number;
}

@Component({
  selector: 'pop-tile-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tile-map',
    '[class.is-picking]': 'picking()',
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'up($event)',
    '(pointercancel)': 'drag = null',
    '(wheel)': 'wheel($event)',
  },
  template: `
    <div class="tile-layer" aria-hidden="true">
      @for (t of tiles(); track t.key) {
        <img [src]="t.url" alt="" width="256" height="256" draggable="false" loading="lazy"
             [style.left.px]="t.left" [style.top.px]="t.top" />
      }
    </div>
    <div class="marker-layer">
      @for (m of placed(); track m.id) {
        @if (m.halo > 14) {
          <span class="halo" aria-hidden="true" [style.left.px]="m.x" [style.top.px]="m.y"
                [style.width.px]="m.halo * 2" [style.height.px]="m.halo * 2"
                [style.background]="m.color"></span>
        }
        <button type="button" class="marker" [class]="'marker shape-' + m.shape" [class.faded]="m.faded"
                [style.left.px]="m.x" [style.top.px]="m.y" [style.--c]="m.color" [style.--ink]="m.ink ?? '#fff'"
                [attr.aria-label]="m.label" (click)="select($event, m.id)">
          <span class="glyph">{{ m.glyph ?? '' }}</span>
        </button>
      }
    </div>
    <div class="map-zoom">
      <button type="button" aria-label="Acercar" (click)="zoomBy(1)">+</button>
      <button type="button" aria-label="Alejar" (click)="zoomBy(-1)">−</button>
      <button type="button" aria-label="Encuadrar todo" (click)="fit()">⤢</button>
    </div>
    <a class="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
      © OpenStreetMap
    </a>
  `,
  styles: `
    :host { position: relative; display: block; overflow: hidden; touch-action: none;
      background: #e9e4d8; border-radius: inherit; user-select: none; cursor: grab; }
    :host(.is-picking) { cursor: crosshair; }
    .tile-layer img { position: absolute; width: 256px; height: 256px; max-width: none; }
    .marker-layer { position: absolute; inset: 0; pointer-events: none; }
    .halo { position: absolute; border-radius: 50%; opacity: .16; transform: translate(-50%, -50%); }
    .marker { position: absolute; pointer-events: auto; transform: translate(-50%, -50%);
      display: grid; place-items: center; min-width: 32px; height: 32px; padding: 0 6px;
      border-radius: 999px; border: 3px solid #fff; background: var(--c); color: var(--ink);
      font: 700 12px/1 var(--font-sans, system-ui); box-shadow: 0 4px 12px rgb(0 0 0 / .25); cursor: pointer; }
    .marker.shape-me { box-shadow: 0 0 0 6px rgb(198 244 50 / .45), 0 4px 12px rgb(0 0 0 / .25); }
    .marker.shape-meet { border-radius: 10px 10px 10px 2px; transform: translate(-50%, -100%) rotate(-45deg); }
    .marker.shape-meet .glyph { transform: rotate(45deg); }
    .marker.shape-place { min-width: 22px; height: 22px; border-width: 2px; }
    .marker.faded { opacity: .55; filter: grayscale(.5); }
    .marker:focus-visible { outline: 3px solid #10140c; outline-offset: 2px; }
    .map-zoom { position: absolute; right: 10px; top: 10px; display: grid; gap: 6px; }
    .map-zoom button { width: 40px; height: 40px; border-radius: 12px; border: 0;
      background: rgb(255 255 255 / .94); color: #10140c; font: 600 20px/1 system-ui;
      box-shadow: 0 2px 8px rgb(0 0 0 / .18); cursor: pointer; }
    .map-credit { position: absolute; right: 6px; bottom: 6px; padding: 2px 6px; border-radius: 6px;
      background: rgb(255 255 255 / .85); color: #3b3b3b; font: 500 10px/1.4 system-ui; text-decoration: none; }
  `,
})
export class PopTileMap {
  readonly markers = input<MapMarker[]>([]);
  /** Con `picking` un toque en el mapa elige una coordenada en vez de arrastrar. */
  readonly picking = input(false);
  /** Cambiar este número vuelve a encuadrar todos los marcadores. */
  readonly fitKey = input(0);
  readonly picked = output<LatLng>();
  readonly markerSelect = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly size = signal({ w: 360, h: 420 });
  protected readonly zoom = signal(15);
  /** Centro en coordenadas de mundo al zoom actual. */
  private readonly center = signal<{ x: number; y: number } | null>(null);
  private fitted = false;
  protected drag: { id: number; x: number; y: number; moved: number } | null = null;

  constructor() {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) this.size.set({ w: width, h: height });
    });
    ro.observe(this.host.nativeElement);
    inject(DestroyRef).onDestroy(() => ro.disconnect());

    effect(() => {
      this.fitKey();
      const has = this.markers().length > 0;
      untracked(() => {
        if (has && (!this.fitted || this.fitKey() > 0)) this.fit();
      });
    });
  }

  protected readonly tiles = computed<Tile[]>(() => {
    const c = this.center();
    if (!c) return [];
    const { w, h } = this.size();
    const z = this.zoom();
    const n = 2 ** z;
    const x0 = Math.floor((c.x - w / 2) / TILE_SIZE);
    const y0 = Math.floor((c.y - h / 2) / TILE_SIZE);
    const x1 = Math.floor((c.x + w / 2) / TILE_SIZE);
    const y1 = Math.floor((c.y + h / 2) / TILE_SIZE);
    const out: Tile[] = [];
    for (let ty = Math.max(0, y0); ty <= Math.min(n - 1, y1); ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const wrapped = ((tx % n) + n) % n;
        out.push({
          key: `${z}/${tx}/${ty}`,
          url: TILE_URL.replace('{z}', String(z)).replace('{x}', String(wrapped)).replace('{y}', String(ty)),
          left: tx * TILE_SIZE - c.x + w / 2,
          top: ty * TILE_SIZE - c.y + h / 2,
        });
      }
    }
    return out;
  });

  protected readonly placed = computed(() => {
    const c = this.center();
    if (!c) return [];
    const { w, h } = this.size();
    const z = this.zoom();
    return this.markers().map((m) => {
      const p = project(m, z);
      return {
        ...m,
        x: p.x - c.x + w / 2,
        y: p.y - c.y + h / 2,
        halo: m.radiusM ? m.radiusM / metersPerPixel(m.lat, z) : 0,
      };
    });
  });

  /** Encuadra todos los marcadores. */
  fit(): void {
    const pts = this.markers();
    const mid = centerOf(pts);
    if (!mid) return;
    const { w, h } = this.size();
    const z = Math.max(MIN_ZOOM, Math.min(17, fitZoom(pts, w, h)));
    this.zoom.set(z);
    this.center.set(project(mid, z));
    this.fitted = true;
  }

  protected zoomBy(step: number, anchor?: { x: number; y: number }): void {
    const c = this.center();
    if (!c) return;
    const z = this.zoom();
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z + step));
    if (next === z) return;
    const { w, h } = this.size();
    const ax = anchor ? anchor.x - w / 2 : 0;
    const ay = anchor ? anchor.y - h / 2 : 0;
    const k = 2 ** (next - z);
    this.zoom.set(next);
    this.center.set({ x: (c.x + ax) * k - ax, y: (c.y + ay) * k - ay });
  }

  protected select(event: Event, id: string): void {
    event.stopPropagation();
    if (!this.picking()) this.markerSelect.emit(id);
  }

  protected down(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest('button, a')) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    this.host.nativeElement.setPointerCapture?.(e.pointerId);
  }

  protected move(e: PointerEvent): void {
    const d = this.drag;
    const c = this.center();
    if (!d || d.id !== e.pointerId || !c) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.moved += Math.abs(dx) + Math.abs(dy);
    d.x = e.clientX;
    d.y = e.clientY;
    this.center.set({ x: c.x - dx, y: c.y - dy });
  }

  protected up(e: PointerEvent): void {
    const d = this.drag;
    this.drag = null;
    if (!d || d.id !== e.pointerId || d.moved > 6 || !this.picking()) return;
    const c = this.center();
    if (!c) return;
    const rect = this.host.nativeElement.getBoundingClientRect();
    const { w, h } = this.size();
    const x = c.x + (e.clientX - rect.left) - w / 2;
    const y = c.y + (e.clientY - rect.top) - h / 2;
    const p = unproject(x, y, this.zoom());
    this.picked.emit({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) });
  }

  protected wheel(e: WheelEvent): void {
    e.preventDefault();
    const rect = this.host.nativeElement.getBoundingClientRect();
    this.zoomBy(e.deltaY < 0 ? 1 : -1, { x: e.clientX - rect.left, y: e.clientY - rect.top });
  }
}
