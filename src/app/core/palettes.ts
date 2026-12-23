/**
 * POPSPACE palettes — literal port of the `PALETTES` object in the prototype
 * (`Popspace v1.dc.html`). Every hex, emoji, label and module order is unchanged:
 * this table drives the per-space accent that colors the whole UI.
 */

import { SpaceType, ModuleOrder } from './models/domain';

export interface PaletteDef {
  a: string;
  soft: string;
  emoji: string;
  label: string;
  tag: string;
  order: ModuleOrder;
}

/**
 * Brand constants of the Editorial Scrapbook references (nov-2026).
 * These three carry the identity on every screen; the per-type pastels below
 * survive as category tints (chips, avatars), not as the interface accent.
 */
export const BRAND = {
  orange: '#FF4A17',
  orangeSoft: '#FFE7D9',
  cream: '#F8F4EA',
  ink: '#171512',
} as const;

export const PALETTES: Record<SpaceType, PaletteDef> = {
  viaje:   { a: '#7ED9B8', soft: '#DFF3EA', emoji: '🏞️', label: 'Viaje',      tag: 'UN VIAJE',    order: { agenda: 1, places: 2, checklist: 3, photos: 4, expenses: 5, poll: 6, whocan: 7, links: 8, notes: 9, qrs: 10, files: 11 } },
  cumple:  { a: '#FFB4D2', soft: '#FDE6EE', emoji: '🎂', label: 'Cumpleaños', tag: 'UN CUMPLE',   order: { photos: 1, poll: 2, agenda: 3, qrs: 4, whocan: 5, places: 6, notes: 7, checklist: 8, expenses: 9, links: 10, files: 11 } },
  trabajo: { a: '#BDB2FF', soft: '#EAE6FE', emoji: '📚', label: 'Trabajo',    tag: 'TRABAJO',     order: { files: 1, checklist: 2, notes: 3, links: 4, poll: 5, agenda: 6, whocan: 7, places: 8, expenses: 9, photos: 10, qrs: 11 } },
  partido: { a: '#D6EF63', soft: '#EFF7CE', emoji: '⚽', label: 'Partido',    tag: 'UN PARTIDO',  order: { agenda: 1, places: 2, whocan: 3, poll: 4, expenses: 5, photos: 6, checklist: 7, links: 8, notes: 9, qrs: 10, files: 11 } },
  reunion: { a: '#9FD3F5', soft: '#E2F0FB', emoji: '☕', label: 'Reunión',    tag: 'UNA REUNIÓN', order: { agenda: 1, notes: 2, files: 3, poll: 4, places: 5, checklist: 6, links: 7, expenses: 8, whocan: 9, qrs: 10, photos: 11 } },
  evento:  { a: '#FFC988', soft: '#FCEBD6', emoji: '🎪', label: 'Evento',     tag: 'UN EVENTO',   order: { agenda: 1, places: 2, qrs: 3, photos: 4, poll: 5, notes: 6, whocan: 7, links: 8, expenses: 9, checklist: 10, files: 11 } },
  otro:    { a: '#E6E1D6', soft: '#F0EDE5', emoji: '✨', label: 'Otro',       tag: 'TU PLAN',     order: { checklist: 1, photos: 2, agenda: 3, notes: 4, poll: 5, places: 6, links: 7, expenses: 8, whocan: 9, qrs: 10, files: 11 } },
};

/** Countdown seeds per urgency (prototype literal). */
export const URGENCY_SECS: { relajado: number; dia: number; horas: number; pronto: number } = {
  relajado: 7 * 86400 + 3600,
  dia: 86400,
  horas: 3 * 3600,
  pronto: 11 * 60,
};

/** Attendee avatar colors (prototype literal). */
export const AV = ['#7ED9B8', '#FFB4D2', '#BDB2FF', '#D6EF63', '#9FD3F5', '#FFC988'];

/** Cycle of space emojis used on creation (prototype literal). */
export const EMOJIS = ['🏞️', '🎂', '⚽', '📚', '🎪', '☕', '🌊', '🎧'];

/** Decorative photo placeholder gradients (prototype PHOTO_FILLS literal). */
export const PHOTO_FILLS = [
  'repeating-linear-gradient(135deg,#CFE6DC 0 8px,#BEDCD0 8px 16px)',
  'repeating-linear-gradient(45deg,#F3DCC6 0 8px,#E9CFB4 8px 16px)',
  'repeating-linear-gradient(135deg,#D9DCEC 0 8px,#C7CCE3 8px 16px)',
  'repeating-linear-gradient(90deg,#EEDFE7 0 8px,#E3CFDA 8px 16px)',
  'repeating-linear-gradient(135deg,#E2E6C9 0 8px,#D3D9B4 8px 16px)',
  'repeating-linear-gradient(45deg,#D6E4EC 0 8px,#C3D6E2 8px 16px)',
];
