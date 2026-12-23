/** POP MEMORIES — contratos del servidor, textos y el maquetador del collage. */

export type Source = 'note' | 'gallery' | 'popshot' | 'place' | 'agenda' | 'chat' | 'video';
export type Style = 'cinta' | 'polaroid' | 'sello' | 'limpio';

export interface Person {
  id: string;
  name: string;
}

export interface Comment {
  id: string;
  member_id: string;
  name: string;
  body: string;
  created_at: string;
  can_delete: boolean;
}

export interface Card {
  id: string;
  source: Source;
  source_ref: string | null;
  title: string;
  body: string;
  happened_at: string;
  author_id: string;
  author_name: string;
  place_id: string | null;
  place_name: string | null;
  people: Person[];
  style: Style;
  allow_download: boolean;
  media: 'photo' | 'video' | null;
  highlighted: boolean;
  reactions: Record<string, number>;
  my_reaction: string | null;
  favorites: number;
  favorite: boolean;
  comments: Comment[];
  albums: string[];
  can_edit: boolean;
  can_download: boolean;
  version: number;
  created_at: string;
}

export interface Suggestion {
  source: Source;
  source_ref: string;
  title: string;
  body: string;
  happened_at: string;
  date_exact: boolean;
  author_name: string;
  has_photo: boolean;
  place_id: string | null;
}

export interface Album {
  id: string;
  title: string;
  description: string;
  author_name: string;
  card_ids: string[];
  cover_card_id: string | null;
  can_edit: boolean;
}

export interface MemoriesView {
  server_now: string;
  space_title: string;
  members: Person[];
  places: Person[];
  reactions: string[];
  cards: Card[];
  suggestions: Suggestion[];
  albums: Album[];
  is_staff: boolean;
}

export interface Highlight {
  card: Card;
  score: number;
  reasons: string[];
}

export const STYLE_LABEL: Record<Style, string> = {
  cinta: 'Cinta',
  polaroid: 'Polaroid',
  sello: 'Sello',
  limpio: 'Limpio',
};

export const SOURCE_LABEL: Record<Source, string> = {
  note: 'Nota',
  gallery: 'Foto',
  popshot: 'POPSHOT',
  place: 'Lugar',
  agenda: 'Plan',
  chat: 'Tu mensaje',
  video: 'Vídeo',
};

export function memoriesError(e: unknown): string {
  const code = (e as Error)?.message ?? '';
  const known: Record<string, string> = {
    chat_not_yours: 'Sólo quien escribió un mensaje puede guardarlo como recuerdo.',
    source_not_found: 'Eso ya no está en el espacio.',
    source_required: 'Falta de dónde sale el recuerdo.',
    memory_not_found: 'Ese recuerdo ya no existe.',
    album_not_found: 'Ese álbum ya no existe.',
    comment_not_found: 'Ese comentario ya no existe.',
    media_not_found: 'Este recuerdo ya no tiene foto ni vídeo.',
    member_not_in_space: 'Alguien de la lista no está en este espacio.',
    place_not_found: 'Ese lugar ya no está en el mapa.',
    version_conflict: 'Alguien cambió este recuerdo mientras lo editabas. Te mostramos la versión nueva.',
    forbidden_role: 'No tienes permiso para hacer esto.',
    memories_limit: 'Este espacio llegó al máximo permitido.',
    video_unsupported: 'Sólo se aceptan vídeos MP4, MOV o WebM.',
    video_too_large: 'El vídeo pesa demasiado (máximo 25 MB).',
    media_empty: 'El archivo llegó vacío.',
    slow_down: 'Vas muy rápido. Espera un momento.',
    space_locked: 'Este espacio ya cerró. Los recuerdos quedan como estaban.',
    validation_error: 'Revisa los datos del formulario.',
  };
  if (known[code]) return known[code];
  if (/^http_5/.test(code)) return 'El servidor no respondió. Inténtalo de nuevo.';
  if (code === 'Failed to fetch') return 'Sin conexión. Inténtalo al volver la señal.';
  return 'No se pudo completar. Inténtalo de nuevo.';
}

/** Agrupa por día local, del más antiguo al más reciente. */
export function byDay(cards: Card[]): { day: string; cards: Card[] }[] {
  const groups = new Map<string, Card[]>();
  for (const c of [...cards].sort((a, b) => a.happened_at.localeCompare(b.happened_at))) {
    const d = new Date(c.happened_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups.entries()].map(([day, list]) => ({ day, cards: list }));
}

/** `datetime-local` ⇄ ISO con zona, en la hora del teléfono. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// ───────────────────────────── Collage Studio ─────────────────────────────

export type CollageFormat = '4:5' | '9:16' | '1:1';

export const COLLAGE_SIZE: Record<CollageFormat, { w: number; h: number }> = {
  '4:5': { w: 2160, h: 2700 },
  '9:16': { w: 2160, h: 3840 },
  '1:1': { w: 2160, h: 2160 },
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Cuántas fotos por fila, en variantes editoriales (no una cuadrícula fija). */
const ROWS: Record<number, number[][]> = {
  1: [[1]],
  2: [[1, 1], [2]],
  3: [[1, 2], [2, 1], [1, 1, 1]],
  4: [[1, 3], [2, 2], [3, 1], [1, 2, 1]],
  5: [[2, 3], [3, 2], [1, 2, 2], [2, 1, 2]],
  6: [[1, 2, 3], [3, 3], [2, 2, 2], [3, 2, 1]],
  7: [[2, 3, 2], [3, 1, 3], [1, 3, 3]],
  8: [[3, 2, 3], [2, 3, 3], [3, 3, 2]],
  9: [[3, 3, 3], [2, 3, 2, 2], [3, 2, 3, 1]],
};

export function collageVariants(n: number): number {
  return ROWS[Math.max(1, Math.min(9, n))].length;
}

/**
 * Rectángulos para `n` fotos dentro de `w×h`, dejando abajo una banda para el
 * título. Determinista: misma entrada, mismo collage. Filas de alto desigual y
 * anchos alternados 3:2 para que no parezca una cuadrícula.
 */
export function collageLayout(n: number, w: number, h: number, variant = 0, opts = { margin: 0.05, gap: 0.018, band: 0.12 }): Rect[] {
  if (n < 1) return [];
  const count = Math.min(9, n);
  const options = ROWS[count];
  const rows = options[((variant % options.length) + options.length) % options.length];
  const m = Math.round(w * opts.margin);
  const g = Math.round(w * opts.gap);
  const band = Math.round(h * opts.band);
  const innerW = w - 2 * m;
  const innerH = h - 2 * m - band;
  // Filas con menos fotos son más altas: una foto sola merece más aire.
  const weights = rows.map((k) => (k === 1 ? 1.5 : k === 2 ? 1.15 : 1));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const usableH = innerH - g * (rows.length - 1);
  const rects: Rect[] = [];
  let y = m;
  rows.forEach((k, r) => {
    const rowH = r === rows.length - 1 ? m + innerH - y : Math.floor((usableH * weights[r]) / totalWeight);
    const cols = Array.from({ length: k }, (_, i) => (k === 2 ? ((i + r + variant) % 2 === 0 ? 3 : 2) : 1));
    const colTotal = cols.reduce((a, b) => a + b, 0);
    const usableW = innerW - g * (k - 1);
    let x = m;
    cols.forEach((c, i) => {
      const cw = i === k - 1 ? m + innerW - x : Math.floor((usableW * c) / colTotal);
      rects.push({ x, y, w: cw, h: rowH });
      x += cw + g;
    });
    y += rowH + g;
  });
  return rects;
}

/** Recorte tipo `object-fit: cover`: qué parte de la imagen llena el rectángulo. */
export function coverCrop(iw: number, ih: number, rw: number, rh: number): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(rw / iw, rh / ih);
  const sw = rw / scale;
  const sh = rh / scale;
  return { sx: (iw - sw) / 2, sy: (ih - sh) / 2, sw, sh };
}
