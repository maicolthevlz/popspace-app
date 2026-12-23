/**
 * POP RADAR — "Find each other, without getting lost."
 *
 * Tres vistas sobre los mismos datos reales: el radar (distancia y rumbo desde
 * mí), el mapa (teselas OSM con personas, precisión y puntos de encuentro) y
 * los encuentros (crear, confirmar, llegar). La privacidad está siempre a la
 * vista: modo, tiempo restante y un botón para dejar de compartir.
 */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { experience } from '../../core/design/experiences';
import {
  type LatLng,
  bearingDeg,
  cardinal,
  distanceM,
  formatDistance,
  walkingMinutes,
} from '../../core/geo/geodesy';
import { PopDialog } from '../../core/ui/dialog-a11y';
import { PopIcon } from '../../core/ui/pop-icon';
import { type MapMarker, PopTileMap } from '../../core/ui/tile-map';
import {
  type GpsState,
  type MeetPoint,
  type RadarPerson,
  RadarStore,
  type RsvpStatus,
  type ShareMode,
} from './radar-store';

type Tab = 'radar' | 'mapa' | 'encuentros';
type Duration = 15 | 60 | 240 | null;

const RINGS_M = [100, 250, 500, 1000, 2500, 5000, 10_000, 25_000, 100_000];
const PLACE_COLORS: Record<string, string> = {
  plan: '#FF4A17',
  encuentro: '#F59431',
  comida: '#2F9B55',
  mirador: '#3478C8',
  foto: '#8B5CD6',
};

export const GPS_TEXT: Record<GpsState, string> = {
  off: '',
  asking: 'Buscando tu ubicación…',
  on: '',
  denied: 'El navegador no tiene permiso de ubicación. Actívalo en los ajustes del sitio para compartir.',
  unavailable: 'Tu teléfono no está dando ubicación. Revisa que el GPS esté encendido.',
  timeout: 'El GPS está tardando. Sal a un lugar abierto o espera unos segundos.',
  unsupported: 'Este navegador no ofrece ubicación.',
  insecure: 'La ubicación sólo funciona en una conexión segura (https).',
};

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** "hace 40 s", "hace 3 min", "hace 2 h" — la edad de una posición, sin rodeos. */
export function ageText(seconds: number): string {
  if (seconds < 60) return `hace ${Math.max(5, Math.round(seconds / 5) * 5)} s`;
  if (seconds < 3600) return `hace ${Math.round(seconds / 60)} min`;
  return `hace ${Math.round(seconds / 3600)} h`;
}

/** Hora local de un instante ISO ("18:30"). */
function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
}

/** Valor por defecto de <input type="datetime-local"> en hora local. */
function localInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Component({
  selector: 'app-radar',
  imports: [DecimalPipe, FormsModule, PopDialog, PopIcon, PopTileMap],
  templateUrl: './radar.html',
  styleUrl: './radar.scss',
  providers: [RadarStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Radar {
  protected readonly store = inject(RadarStore);
  protected readonly api = inject(SpaceClient);
  private readonly router = inject(Router);
  protected readonly identity = experience('radar');
  protected readonly gpsText = GPS_TEXT;
  protected readonly initials = initials;
  protected readonly ageText = ageText;
  protected readonly clock = clock;
  protected readonly formatDistance = formatDistance;

  protected readonly tab = signal<Tab>('radar');
  protected readonly sheet = signal<'share' | 'meet' | null>(null);
  protected readonly focus = signal<string | null>(null);
  protected readonly fitKey = signal(0);

  // ── compartir ──
  protected readonly mode = signal<Exclude<ShareMode, 'invisible'>>('approx');
  protected readonly duration = signal<Duration>(60);
  protected readonly consent = signal(false);
  protected readonly durations: { value: Duration; label: string }[] = [
    { value: 15, label: '15 min' },
    { value: 60, label: '1 hora' },
    { value: 240, label: '4 horas' },
    { value: null, label: 'Hasta que pare' },
  ];

  // ── punto de encuentro ──
  protected readonly meetName = signal('');
  protected readonly meetWhen = signal(localInput(new Date(Date.now() + 30 * 60_000)));
  protected readonly meetNote = signal('');
  protected readonly meetSpot = signal<LatLng | null>(null);
  protected readonly meetSpotLabel = signal('');
  protected readonly picking = signal(false);

  constructor() {
    void this.store.load();
  }

  protected readonly me = computed(() => this.store.view()?.me ?? null);

  protected readonly timeLeft = computed(() => {
    const until = this.me()?.share_until;
    if (!until) return this.store.sharing() ? 'hasta que pares o cierre el espacio' : '';
    const min = Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 60_000));
    return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min más` : `${min} min más`;
  });

  /** Personas y encuentros con distancia y rumbo desde mi referencia. */
  protected readonly near = computed(() => {
    const o = this.store.origin();
    const people = this.store.others().map((p) => this.locate(p, o));
    return people.sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity));
  });

  protected readonly meets = computed(() =>
    (this.store.view()?.meet_points ?? []).map((m) => this.locate(m, this.store.origin())),
  );

  /** Escala del radar: el anillo "bonito" que contiene a todos. */
  protected readonly scale = computed(() => {
    const far = Math.max(
      0,
      ...this.near().map((p) => p.d ?? 0),
      ...this.meets().map((m) => m.d ?? 0),
    );
    return RINGS_M.find((r) => r >= far * 1.1) ?? RINGS_M[RINGS_M.length - 1];
  });

  protected readonly blips = computed(() => {
    const max = this.scale();
    const dot = (d: number, b: number) => {
      const r = Math.min(1, d / max) * 44;
      const a = (b * Math.PI) / 180;
      return { x: 50 + r * Math.sin(a), y: 50 - r * Math.cos(a) };
    };
    const people = this.near()
      .filter((p) => p.d !== null)
      .map((p) => ({ ...p, ...dot(p.d!, p.b!), kind: 'person' as const }));
    const meets = this.meets()
      .filter((m) => m.d !== null)
      .map((m) => ({ ...m, ...dot(m.d!, m.b!), kind: 'meet' as const }));
    return { people, meets };
  });

  protected readonly markers = computed<MapMarker[]>(() => {
    const v = this.store.view();
    if (!v) return [];
    const out: MapMarker[] = [];
    for (const place of v.places) {
      out.push({
        id: `place-${place.id}`, lat: place.lat, lng: place.lng, shape: 'place',
        label: `${place.name} · lugar de POPMAP`, color: PLACE_COLORS[place.kind] ?? '#3478C8',
      });
    }
    for (const m of v.meet_points) {
      out.push({
        id: `meet-${m.id}`, lat: m.lat, lng: m.lng, shape: 'meet', glyph: '★',
        label: `Encuentro: ${m.name} a las ${clock(m.meet_at)}`, color: '#10140C', ink: '#C6F432',
      });
    }
    for (const p of v.people) {
      out.push({
        id: `person-${p.member_id}`, lat: p.lat, lng: p.lng,
        shape: p.is_me ? 'me' : 'person', glyph: p.is_me ? 'Yo' : initials(p.name),
        label: `${p.is_me ? 'Tú' : p.name} · ${p.mode === 'approx' ? 'zona aproximada' : 'ubicación precisa'} · ${ageText(p.age_s)}`,
        color: p.is_me ? '#C6F432' : '#10140C', ink: p.is_me ? '#10140C' : '#C6F432',
        radiusM: p.accuracy_m, faded: p.freshness !== 'fresh',
      });
    }
    const d = this.store.device();
    if (d && !v.people.some((p) => p.is_me)) {
      out.push({
        id: 'device', lat: d.lat, lng: d.lng, shape: 'me', glyph: 'Yo',
        label: 'Tu posición (sólo la ves tú)', color: '#FFFFFF', ink: '#10140C', radiusM: d.accuracy,
      });
    }
    const spot = this.meetSpot();
    if (spot && this.sheet() === 'meet') {
      out.push({ id: 'spot', ...spot, shape: 'meet', glyph: '+', label: 'Nuevo punto de encuentro', color: '#C6F432', ink: '#10140C' });
    }
    return out;
  });

  private locate<T extends LatLng>(item: T, origin: LatLng | null) {
    if (!origin) return { ...item, d: null as number | null, b: null as number | null, dir: '' };
    const d = distanceM(origin, item);
    const b = bearingDeg(origin, item);
    return { ...item, d: d as number | null, b: b as number | null, dir: d < 10 ? '' : `al ${cardinal(b)}` };
  }

  // ── acciones ──
  protected back(): void {
    void this.router.navigate(['/sala']);
  }

  protected openShare(): void {
    this.consent.set(false);
    this.sheet.set('share');
  }

  protected async confirmShare(): Promise<void> {
    if (!this.consent()) return;
    if (await this.store.share(this.mode(), this.duration())) this.sheet.set(null);
  }

  protected async stop(): Promise<void> {
    await this.store.stop();
  }

  protected async peekDistances(): Promise<void> {
    try {
      await this.store.readOnce();
    } catch (e) {
      this.store.gps.set((e as Error).message as GpsState);
    }
  }

  protected openMeet(): void {
    this.meetName.set('');
    this.meetNote.set('');
    this.meetSpot.set(null);
    this.meetSpotLabel.set('');
    this.meetWhen.set(localInput(new Date(Date.now() + 30 * 60_000)));
    this.sheet.set('meet');
  }

  protected async spotFromMe(): Promise<void> {
    try {
      const p = await this.store.readOnce();
      this.meetSpot.set({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) });
      this.meetSpotLabel.set(`Tu ubicación actual (±${Math.round(p.accuracy)} m)`);
    } catch (e) {
      this.store.gps.set((e as Error).message as GpsState);
    }
  }

  protected spotFromPlace(id: string): void {
    const place = this.store.view()?.places.find((p) => p.id === id);
    if (!place) return;
    this.meetSpot.set({ lat: place.lat, lng: place.lng });
    this.meetSpotLabel.set(place.name);
    if (!this.meetName()) this.meetName.set(place.name);
  }

  protected startPicking(): void {
    this.picking.set(true);
    this.tab.set('mapa');
    this.sheet.set(null);
  }

  protected picked(p: LatLng): void {
    if (!this.picking()) return;
    this.picking.set(false);
    this.meetSpot.set(p);
    this.meetSpotLabel.set('El punto que marcaste en el mapa');
    this.sheet.set('meet');
  }

  protected readonly canMeet = computed(
    () => this.meetName().trim().length >= 2 && !!this.meetSpot() && !!this.meetWhen(),
  );

  protected async saveMeet(): Promise<void> {
    const spot = this.meetSpot();
    if (!spot || !this.canMeet()) return;
    const ok = await this.store.createMeetPoint({
      name: this.meetName().trim(),
      lat: spot.lat,
      lng: spot.lng,
      meet_at: new Date(this.meetWhen()).toISOString(),
      description: this.meetNote().trim(),
    });
    if (ok) {
      this.sheet.set(null);
      this.tab.set('encuentros');
    }
  }

  protected rsvp(m: MeetPoint, status: RsvpStatus): void {
    void this.store.rsvp(m.id, status);
  }

  protected cancel(m: MeetPoint): void {
    void this.store.cancelMeetPoint(m.id);
  }

  protected count(m: MeetPoint, status: RsvpStatus): number {
    return m.rsvps.filter((r) => r.status === status).length;
  }

  protected route(m: LatLng): string {
    const o = this.store.origin();
    const to = `${m.lat},${m.lng}`;
    return o
      ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${o.lat},${o.lng};${to}`
      : `https://www.openstreetmap.org/?mlat=${m.lat}&mlon=${m.lng}#map=18/${to.replace(',', '/')}`;
  }

  protected walk(d: number | null): string {
    return d === null || d < 30 ? '' : `${walkingMinutes(d)} min a pie`;
  }

  protected focusMarker(id: string): void {
    this.focus.set(id);
  }

  protected focusedPerson = computed<RadarPerson | null>(() => {
    const id = this.focus();
    if (!id?.startsWith('person-')) return null;
    return this.store.view()?.people.find((p) => `person-${p.member_id}` === id) ?? null;
  });

  protected focusedMeet = computed<MeetPoint | null>(() => {
    const id = this.focus();
    if (!id?.startsWith('meet-')) return null;
    return this.store.view()?.meet_points.find((m) => `meet-${m.id}` === id) ?? null;
  });

  protected ringLabel(fraction: number): string {
    const m = this.scale() * fraction;
    return m >= 1000 ? `${(m / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km` : `${Math.round(m)} m`;
  }
}
