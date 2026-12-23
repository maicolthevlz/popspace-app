/** POP CINEMA — contratos del servidor, textos y el reloj de la película (puro). */

export type Style = 'adventure' | 'story' | 'party' | 'documentary' | 'nostalgia' | 'last_moment';
export type Aspect = '9:16' | '16:9' | '1:1';
export type Music = 'none' | 'pulso' | 'brisa' | 'latido';
export type Kind = 'title' | 'photo' | 'video' | 'text' | 'stats' | 'places' | 'credits';
export type Transition = 'cut' | 'fade' | 'slide' | 'zoom';
export type Motion = 'still' | 'in' | 'out' | 'left' | 'right';
export type StatKey = 'members' | 'memories' | 'photos' | 'places' | 'votes' | 'reactions' | 'comments' | 'days';

export interface Scene {
  id: string;
  kind: Kind;
  duration_ms: number;
  transition: Transition;
  title: string;
  text: string;
  card_id: string | null;
  motion: Motion;
  clip_start_ms: number;
  stats: StatKey[];
  place_ids: string[];
}

export interface SourceCard {
  id: string;
  title: string;
  body: string;
  media: 'photo' | 'video' | null;
  happened_at: string;
  author_name: string;
  place_id: string | null;
  place_name: string | null;
  people: string[];
  score: number;
  highlighted: boolean;
  can_download: boolean;
}

export interface SourcePlace {
  id: string;
  name: string;
  kind: string;
  lat: number | null;
  lng: number | null;
  cover_card_id: string | null;
}

export interface Stat {
  key: StatKey;
  label: string;
  value: number;
}

export interface Project {
  id: string;
  title: string;
  style: Style;
  aspect: Aspect;
  music: Music;
  scenes: Scene[];
  is_finale: boolean;
  author_name: string;
  duration_ms: number;
  blocked_cards: string[];
  missing_cards: string[];
  can_edit: boolean;
  can_export: boolean;
  version: number;
  updated_at: string;
}

export interface CinemaView {
  server_now: string;
  space_title: string;
  space_open: boolean;
  members: { id: string; name: string }[];
  cards: SourceCard[];
  places: SourcePlace[];
  stats: Stat[];
  projects: Project[];
  finale_id: string | null;
  is_staff: boolean;
}

export const STYLES: Style[] = ['adventure', 'story', 'party', 'documentary', 'nostalgia', 'last_moment'];

export const STYLE_INFO: Record<Style, { name: string; line: string }> = {
  adventure: { name: 'The Adventure', line: 'Lugares, camino y ritmo de viaje' },
  story: { name: 'Our Story', line: 'Todo en orden, como lo vivieron' },
  party: { name: 'The Party', line: 'Lo más querido, cortes rápidos' },
  documentary: { name: 'The Documentary', line: 'Cifras reales, lugares y relatos' },
  nostalgia: { name: 'The Nostalgia', line: 'Lento, cálido, con grano de película' },
  last_moment: { name: 'The Last Moment', line: 'El cierre del espacio' },
};

export const KIND_LABEL: Record<Kind, string> = {
  title: 'Título',
  photo: 'Foto',
  video: 'Vídeo',
  text: 'Texto',
  stats: 'Cifras',
  places: 'Lugares',
  credits: 'Créditos',
};

export const TRANSITION_LABEL: Record<Transition, string> = { cut: 'Corte', fade: 'Fundido', slide: 'Deslizar', zoom: 'Zoom' };
export const MOTION_LABEL: Record<Motion, string> = { still: 'Quieta', in: 'Acercar', out: 'Alejar', left: 'A la izquierda', right: 'A la derecha' };
export const MUSIC_LABEL: Record<Music, string> = { none: 'Sin música', pulso: 'Pulso', brisa: 'Brisa', latido: 'Latido' };
export const STAT_KEYS: StatKey[] = ['members', 'memories', 'photos', 'places', 'votes', 'reactions', 'comments', 'days'];

export const MAX_TOTAL_MS = 180_000;
export const MAX_SCENES = 60;
/** Lo que dura el paso de una escena a la siguiente (dentro de la escena que entra). */
export const TRANSITION_MS = 600;

export function cinemaError(e: unknown): string {
  const code = (e as Error)?.message ?? '';
  const known: Record<string, string> = {
    project_not_found: 'Esa película ya no existe.',
    scene_invalid: 'Alguna escena ya no cuadra con lo que hay en el espacio. Revisa las escenas marcadas.',
    movie_too_long: 'La película dura más de 3 minutos. Acorta alguna escena.',
    version_conflict: 'Alguien cambió esta película mientras la editabas. Te mostramos la versión nueva.',
    forbidden_role: 'No tienes permiso para hacer esto.',
    cinema_limit: 'Este espacio llegó al máximo de películas.',
    slow_down: 'Vas muy rápido. Espera un momento.',
    space_locked: 'Este espacio ya cerró. Las películas se pueden ver y guardar, pero no cambiar.',
    validation_error: 'Revisa los datos de la película.',
  };
  if (known[code]) return known[code];
  if (/^http_5/.test(code)) return 'El servidor no respondió. Inténtalo de nuevo.';
  if (code === 'Failed to fetch') return 'Sin conexión. Inténtalo al volver la señal.';
  return 'No se pudo completar. Inténtalo de nuevo.';
}

// ──────────────────────────────── reloj ────────────────────────────────

export interface Slot {
  scene: Scene;
  start: number;
  end: number;
}

/** Escenas que se pueden reproducir: las que dependen de un recuerdo que ya no está se saltan. */
export function playable(scenes: Scene[], missing: readonly string[]): Scene[] {
  const gone = new Set(missing);
  return scenes.filter((s) => !s.card_id || !gone.has(s.card_id));
}

export function timeline(scenes: Scene[]): Slot[] {
  let t = 0;
  return scenes.map((scene) => {
    const slot = { scene, start: t, end: t + scene.duration_ms };
    t = slot.end;
    return slot;
  });
}

export function totalMs(scenes: Scene[]): number {
  return scenes.reduce((a, s) => a + s.duration_ms, 0);
}

export interface Frame {
  /** Índice de la escena en pantalla. */
  index: number;
  /** Avance dentro de la escena, 0..1. */
  local: number;
  /** Avance de la transición de entrada, 0..1 (1 = terminada o sin transición). */
  enter: number;
}

/** Qué se ve en el instante `t` (ms). La misma función sirve a la vista previa y a la exportación. */
export function frameAt(slots: Slot[], t: number): Frame | null {
  if (!slots.length) return null;
  const end = slots[slots.length - 1].end;
  const time = Math.min(Math.max(0, t), end - 1);
  let index = slots.findIndex((s) => time >= s.start && time < s.end);
  if (index < 0) index = slots.length - 1;
  const slot = slots[index];
  const since = time - slot.start;
  const local = since / slot.scene.duration_ms;
  const enter = index === 0 || slot.scene.transition === 'cut' ? 1 : Math.min(1, since / TRANSITION_MS);
  return { index, local, enter };
}

/** Suavizado para movimientos de cámara y transiciones. */
export function ease(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** Encuadre de la cámara lenta sobre una foto: escala y desplazamiento (fracción del lienzo). */
export function kenBurns(motion: Motion, local: number): { scale: number; dx: number; dy: number } {
  const p = ease(local);
  switch (motion) {
    case 'in':
      return { scale: 1 + 0.12 * p, dx: 0, dy: 0 };
    case 'out':
      return { scale: 1.12 - 0.12 * p, dx: 0, dy: 0 };
    case 'left':
      return { scale: 1.12, dx: 0.04 - 0.08 * p, dy: 0 };
    case 'right':
      return { scale: 1.12, dx: -0.04 + 0.08 * p, dy: 0 };
    default:
      return { scale: 1, dx: 0, dy: 0 };
  }
}

// ──────────────────────────── exportación ────────────────────────────

export const OUTPUT: Record<Aspect, { w: number; h: number }> = {
  '9:16': { w: 1080, h: 1920 },
  '16:9': { w: 1920, h: 1080 },
  '1:1': { w: 1080, h: 1080 },
};

export function outputSize(aspect: Aspect, light: boolean): { w: number; h: number } {
  const o = OUTPUT[aspect];
  if (!light) return o;
  const k = 720 / Math.min(o.w, o.h);
  return { w: Math.round((o.w * k) / 2) * 2, h: Math.round((o.h * k) / 2) * 2 };
}

export interface RecorderFormat {
  mime: string;
  ext: 'mp4' | 'webm';
  label: string;
}

/**
 * El formato que el teléfono puede grabar de verdad, MP4 primero. Si sólo hay
 * WebM, se dice WebM: nunca se llama MP4 a lo que no lo es.
 */
export function pickRecorderFormat(isSupported: (mime: string) => boolean, audio: boolean): RecorderFormat | null {
  const mp4 = audio
    ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4']
    : ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'];
  const webm = audio ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  for (const mime of mp4) if (isSupported(mime)) return { mime, ext: 'mp4', label: 'MP4' };
  for (const mime of webm) if (isSupported(mime)) return { mime, ext: 'webm', label: 'WebM' };
  return null;
}

/** El formato real del archivo grabado, según lo que el grabador dice que produjo. */
export function formatOf(recordedMime: string, fallback: RecorderFormat): RecorderFormat {
  if (/^video\/mp4/.test(recordedMime)) return { mime: recordedMime, ext: 'mp4', label: 'MP4' };
  if (/^video\/webm/.test(recordedMime)) return { mime: recordedMime, ext: 'webm', label: 'WebM' };
  return fallback;
}

// ────────────────────────────── edición ──────────────────────────────

let seq = 0;
export function sceneId(): string {
  seq = (seq + 1) % 1000;
  return `e${Date.now().toString(36)}${seq.toString(36)}`;
}

export function newScene(kind: Kind, card: SourceCard | null = null): Scene {
  const base: Scene = {
    id: sceneId(),
    kind,
    duration_ms: kind === 'credits' ? 6000 : kind === 'stats' || kind === 'places' ? 5000 : 4000,
    transition: 'fade',
    title: '',
    text: '',
    card_id: null,
    motion: 'in',
    clip_start_ms: 0,
    stats: [],
    place_ids: [],
  };
  if (card && (kind === 'photo' || kind === 'video')) {
    base.card_id = card.id;
    base.title = card.title.slice(0, 80);
    if (kind === 'video') base.motion = 'still';
  }
  if (kind === 'credits') base.title = 'Con';
  if (kind === 'stats') base.stats = ['members', 'memories', 'photos'];
  if (kind === 'text') base.text = 'Escribe aquí';
  return base;
}

/** Qué le falta a una escena para poder guardarse (o null si está bien). */
export function sceneProblem(s: Scene, cards: Map<string, SourceCard>, placeIds: Set<string>): string | null {
  if (s.kind === 'photo' || s.kind === 'video') {
    const c = s.card_id ? cards.get(s.card_id) : undefined;
    if (!c) return 'El recuerdo ya no está';
    if (c.media !== s.kind) return s.kind === 'photo' ? 'Ese recuerdo no tiene foto' : 'Ese recuerdo no tiene vídeo';
  }
  if (s.kind === 'stats' && !s.stats.length) return 'Elige al menos una cifra';
  if (s.kind === 'places' && (!s.place_ids.length || s.place_ids.some((p) => !placeIds.has(p)))) return 'Elige lugares del mapa';
  if (s.kind === 'text' && !s.title.trim() && !s.text.trim()) return 'Escribe algo';
  return null;
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
