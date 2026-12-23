/**
 * POP RADAR — estado de la pantalla y ciclo de vida del GPS.
 *
 * Reglas que esta clase garantiza en el cliente (el servidor las vuelve a
 * imponer): el GPS sólo se usa mientras la pantalla está visible y la persona
 * comparte; nunca hay seguimiento en segundo plano; un 409 `not_sharing` apaga
 * el GPS al instante; nada de coordenadas se guarda en el dispositivo.
 */
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { SpaceClient } from '../../core/api/space-client';
import { type LatLng, distanceM } from '../../core/geo/geodesy';

export type ShareMode = 'invisible' | 'approx' | 'precise';
export type Freshness = 'fresh' | 'stale' | 'old';
export type RsvpStatus = 'going' | 'arrived' | 'declined';

export interface RadarPerson extends LatLng {
  member_id: string;
  name: string;
  avatar: number;
  role: string;
  is_me: boolean;
  mode: ShareMode;
  accuracy_m: number;
  located_at: string;
  age_s: number;
  freshness: Freshness;
}

export interface MeetPoint extends LatLng {
  id: string;
  name: string;
  meet_at: string;
  description: string;
  created_by: string;
  can_cancel: boolean;
  rsvps: { member_id: string; name: string; status: RsvpStatus }[];
  mine: RsvpStatus | null;
}

export interface SharedPlace extends LatLng {
  id: string;
  name: string;
  kind: string;
  time: string;
}

export interface RadarView {
  server_now: string;
  me: {
    mode: ShareMode;
    share_until: string | null;
    consented: boolean;
    has_position: boolean;
    lat: number | null;
    lng: number | null;
    accuracy_m: number | null;
    located_at: string | null;
  };
  people: RadarPerson[];
  hidden_count: number;
  meet_points: MeetPoint[];
  places: SharedPlace[];
  space_expires_at: string;
}

/** Estado del GPS en palabras que la pantalla puede mostrar tal cual. */
export type GpsState =
  | 'off'
  | 'asking'
  | 'on'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported'
  | 'insecure';

/** El servidor acepta una posición cada 10 s; dejamos margen. */
const SEND_EVERY_MS = 10_500;
/** Sin moverse, refresca cada minuto para que no parezca vieja. */
const HEARTBEAT_MS = 60_000;
const MIN_MOVE_M = 15;

@Injectable()
export class RadarStore {
  private readonly api = inject(SpaceClient);

  readonly view = signal<RadarView | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly gps = signal<GpsState>('off');
  /** Última lectura cruda del dispositivo (sólo en memoria, sólo para "yo"). */
  readonly device = signal<(LatLng & { accuracy: number }) | null>(null);
  readonly busy = signal(false);

  readonly sharing = computed(() => (this.view()?.me.mode ?? 'invisible') !== 'invisible');
  /** Mi referencia para distancias: mi lectura del GPS o, si no, la que ve el grupo. */
  readonly origin = computed<LatLng | null>(() => {
    const d = this.device();
    if (d) return d;
    const me = this.view()?.me;
    return me && me.lat !== null && me.lng !== null ? { lat: me.lat, lng: me.lng } : null;
  });
  readonly others = computed(() => (this.view()?.people ?? []).filter((p) => !p.is_me));

  private watchId: number | null = null;
  private lastSent: { at: number; pos: LatLng } | null = null;
  private retryAfter = 0;
  private sending = false;
  private poll: ReturnType<typeof setInterval> | null = null;

  constructor() {
    const onVisibility = () => this.syncGps();
    document.addEventListener('visibilitychange', onVisibility);
    // Respaldo cuando el WS no está: reconcilia cada 20 s mientras se mira.
    this.poll = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.api.online()) void this.load(true);
    }, 20_000);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (this.poll) clearInterval(this.poll);
      this.stopWatch();
    });
    // Un aviso WS no trae datos: sólo dice "vuelve a pedir tu proyección".
    effect(() => {
      const tick = this.api.moduleTick()['radar'];
      if (tick) untracked(() => void this.load(true));
    });
    effect(() => {
      this.sharing();
      untracked(() => this.syncGps());
    });
  }

  async load(quiet = false): Promise<void> {
    if (!quiet) this.loading.set(true);
    try {
      this.view.set(await this.api.moduleRequest<RadarView>('radar'));
      this.error.set('');
    } catch (e) {
      this.error.set(explain(e));
    } finally {
      this.loading.set(false);
    }
  }

  async share(mode: Exclude<ShareMode, 'invisible'>, durationMin: 15 | 60 | 240 | null): Promise<boolean> {
    return this.run(() =>
      this.api.moduleRequest<RadarView>('radar', '/sharing', 'PATCH', {
        mode,
        duration_min: durationMin,
        consent: true,
      }),
    );
  }

  async stop(): Promise<boolean> {
    this.stopWatch();
    this.device.set(null);
    return this.run(() => this.api.moduleRequest<RadarView>('radar', '/sharing', 'DELETE'));
  }

  async createMeetPoint(body: {
    name: string;
    lat: number;
    lng: number;
    meet_at: string;
    description: string;
  }): Promise<boolean> {
    const client_key = crypto.randomUUID();
    return this.run(() =>
      this.api.moduleRequest<RadarView>('radar', '/meet-points', 'POST', { ...body, client_key }),
    );
  }

  async rsvp(id: string, status: RsvpStatus): Promise<boolean> {
    return this.run(() =>
      this.api.moduleRequest<RadarView>('radar', `/meet-points/${id}/rsvp`, 'POST', { status }),
    );
  }

  async cancelMeetPoint(id: string): Promise<boolean> {
    return this.run(() => this.api.moduleRequest<RadarView>('radar', `/meet-points/${id}`, 'DELETE'));
  }

  /** Pide una sola lectura (para "usar mi ubicación" en un punto de encuentro). */
  readOnce(): Promise<LatLng & { accuracy: number }> {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) return reject(new Error('unsupported'));
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const pos = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
          this.device.set(pos);
          resolve(pos);
        },
        (err) => reject(new Error(gpsError(err))),
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
      );
    });
  }

  private async run(call: () => Promise<RadarView>): Promise<boolean> {
    this.busy.set(true);
    try {
      this.view.set(await call());
      this.error.set('');
      return true;
    } catch (e) {
      this.error.set(explain(e));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** Enciende o apaga el GPS según "comparto" y "la pantalla está visible". */
  private syncGps(): void {
    const want = this.sharing() && document.visibilityState === 'visible';
    if (!want) {
      this.stopWatch();
      if (!this.sharing()) this.gps.set('off');
      return;
    }
    if (this.watchId !== null) return;
    if (!window.isSecureContext) return this.gps.set('insecure');
    if (!('geolocation' in navigator)) return this.gps.set('unsupported');
    this.gps.set('asking');
    this.watchId = navigator.geolocation.watchPosition(
      (p) => this.onPosition(p),
      (err) => {
        this.gps.set(gpsError(err));
        if (err.code === err.PERMISSION_DENIED) this.stopWatch();
      },
      {
        enableHighAccuracy: this.view()?.me.mode === 'precise',
        maximumAge: 10_000,
        timeout: 30_000,
      },
    );
  }

  private stopWatch(): void {
    if (this.watchId !== null) navigator.geolocation?.clearWatch(this.watchId);
    this.watchId = null;
  }

  private onPosition(p: GeolocationPosition): void {
    const pos = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
    this.device.set(pos);
    this.gps.set('on');
    const now = Date.now();
    if (now < this.retryAfter || this.sending) return;
    const last = this.lastSent;
    if (last) {
      if (now - last.at < SEND_EVERY_MS) return;
      if (distanceM(last.pos, pos) < MIN_MOVE_M && now - last.at < HEARTBEAT_MS) return;
    }
    void this.send(pos, now);
  }

  private async send(pos: LatLng & { accuracy: number }, now: number): Promise<void> {
    this.sending = true;
    try {
      const view = await this.api.moduleRequest<RadarView>('radar', '/location', 'POST', {
        lat: pos.lat,
        lng: pos.lng,
        accuracy_m: Math.min(5000, Math.max(1, pos.accuracy)),
      });
      this.lastSent = { at: now, pos };
      this.view.set(view);
    } catch (e) {
      const code = (e as Error).message;
      if (code === 'slow_down') this.retryAfter = Date.now() + SEND_EVERY_MS;
      if (code === 'not_sharing') {
        this.stopWatch();
        await this.load(true);
      }
    } finally {
      this.sending = false;
    }
  }
}

function gpsError(err: GeolocationPositionError): GpsState {
  if (err.code === err.PERMISSION_DENIED) return 'denied';
  if (err.code === err.TIMEOUT) return 'timeout';
  return 'unavailable';
}

/** Códigos del servidor en frases que una persona entiende. */
export function explain(e: unknown): string {
  const code = (e as Error)?.message ?? '';
  const known: Record<string, string> = {
    consent_required: 'Confirma que quieres compartir tu ubicación.',
    not_sharing: 'Ya no estás compartiendo tu ubicación.',
    slow_down: 'Vas muy rápido. Espera unos segundos.',
    meet_time_outside_space: 'Elige una hora antes de que cierre el espacio.',
    meet_point_not_found: 'Ese punto de encuentro ya no existe.',
    forbidden_role: 'Sólo quien lo creó o el anfitrión pueden hacer esto.',
    space_locked: 'Este espacio ya cerró. El radar está apagado.',
    space_expired: 'Este espacio ya cerró. El radar está apagado.',
    token_revoked: 'Tu acceso a este espacio fue retirado.',
    no_room: 'Abre un espacio para usar el radar.',
  };
  if (known[code]) return known[code];
  if (/^http_5/.test(code)) return 'El servidor no respondió. Inténtalo de nuevo.';
  if (code === 'Failed to fetch' || /network/i.test(code)) return 'Sin conexión. Reintentaremos al volver.';
  return 'No se pudo completar. Inténtalo de nuevo.';
}
