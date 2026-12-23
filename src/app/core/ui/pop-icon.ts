/**
 * PopIcon — familia de iconografía POPSPACE (Bloque 001 — Fundación artística).
 * Un solo lenguaje: 24×24, caps/joins redondos, `currentColor`.
 * Los emojis quedan reservados para nombres y mensajes de participantes
 * — nunca para la cromática de la interfaz (Master Visual §19).
 *
 * El grosor del trazo se calcula para que el peso ÓPTICO sea constante: el
 * `stroke-width` vive en unidades del viewBox (24), así que un 1.8 fijo se
 * renderiza a 1.05 px en un icono de 14 y a 2.1 px en uno de 28 — el mismo
 * trazo se ve anémico de pequeño y basto de grande. `weight()` lo compensa.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type PopIconName =
  | 'camera' | 'poll' | 'vote' | 'check' | 'hand' | 'users'
  | 'note' | 'link' | 'pin' | 'clock' | 'calendar' | 'bolt'
  | 'sun' | 'heart' | 'star4' | 'arrow' | 'plus' | 'close'
  | 'send' | 'trash' | 'crown'
  /* ── cromo de navegación ── */
  | 'chev' | 'chevLeft' | 'caret' | 'more' | 'moreV'
  | 'arrowLeft' | 'arrowUp' | 'share'
  /* ── acciones y objetos ── */
  | 'megaphone' | 'sliders' | 'snow' | 'bell' | 'search'
  | 'image' | 'albums' | 'map' | 'flag' | 'grid' | 'qr'
  | 'lock' | 'exit' | 'person' | 'chat' | 'eye' | 'play'
  | 'car' | 'plane' | 'hourglass' | 'quote' | 'star' | 'mail' | 'phone'
  | 'list' | 'checkbox' | 'money' | 'copy' | 'download' | 'circle'
  /* ── categorías de actividad del Plan Vivo ── */
  | 'meal' | 'mountain' | 'boat' | 'cup' | 'bag'
  /* ── los módulos POP*: POPSHOT · POPLIVE · POPCAPSULE · POPMAP · POPPLAY ── */
  | 'live' | 'game' | 'trophy' | 'mic' | 'video' | 'unlock' | 'target' | 'reload'
  /* ── apariencia ── */
  | 'moon' | 'device' | 'torch' | 'scan'
  /* ── expansión: POP RADAR · POP SPLIT · POP MEMORIES · POP CINEMA ── */
  | 'radar' | 'split' | 'memories' | 'cinema' | 'compass' | 'receipt' | 'locate' | 'film' | 'pause';

/** Trazos 24×24 — misma geometría mental: cuerpos simples, vida editorial. */
export const POP_PATHS: Record<PopIconName, string[]> = {
  camera:   ['M4 8.2h3.2L8.5 6h7l1.3 2.2H20v11.3H4z', 'M15.4 13.2a3.4 3.4 0 11-6.8 0 3.4 3.4 0 016.8 0z'],
  poll:     ['M3.2 20.8h17.6', 'M6 20.5v-8.2', 'M12 20.5V4.8', 'M18 20.5v-6'],
  vote:     ['M4.4 10.6h15.2v8.8H4.4z', 'M9.3 5.6h5.4v5h-5.4z'],
  check:    ['M4.6 12.6l4.9 4.9L19.4 7'],
  hand:     ['M7.3 11.2V6.1a1.3 1.3 0 012.6 0v4.3', 'M9.9 10.9V4.7a1.3 1.3 0 012.6 0v5.7', 'M12.5 11.1V6.3a1.3 1.3 0 012.6 0v4.9', 'M15.1 12.2V9.6a1.3 1.3 0 012.6 0V14c0 4-2.7 6.7-6.6 6.7-3 0-4.7-1.3-6-3.8l-1.8-3.4c-.5-.9.4-2 1.4-1.5l2.6 1.5'],
  users:    ['M8.9 12.6a3 3 0 100-6 3 3 0 000 6z', 'M3.2 19.4c0-3 2.6-5 5.7-5s5.7 2 5.7 5', 'M16.4 8.1a2.5 2.5 0 11-.1 5 2.5 2.5 0 01.1-5z', 'M16.9 13.9c2.3.2 4 1.9 4 4.4'],
  note:     ['M6.2 3.6h8.9l3.7 3.7v13.1H6.2z', 'M15.1 3.6v3.7h3.7', 'M9.4 12.2h6', 'M9.4 15.6h4.2'],
  link:     ['M9.7 14.3a3.9 3.9 0 010-5.5l2.4-2.4a3.9 3.9 0 015.5 5.5l-1.2 1.2', 'M14.3 9.7a3.9 3.9 0 010 5.5l-2.4 2.4a3.9 3.9 0 01-5.5-5.5l1.2-1.2'],
  pin:      ['M12 21s-6.4-5.4-6.4-10A6.4 6.4 0 0118.4 11c0 4.6-6.4 10-6.4 10z', 'M14.3 11a2.3 2.3 0 11-4.6 0 2.3 2.3 0 014.6 0z'],
  clock:    ['M20.4 12a8.4 8.4 0 11-16.8 0 8.4 8.4 0 0116.8 0z', 'M12 7.4V12l3.1 2.1'],
  calendar: ['M4.4 7.4h15.2v12.9H4.4z', 'M4.4 11h15.2', 'M8.2 3.5v4', 'M15.8 3.5v4'],
  bolt:     ['M13.2 3L6.2 13.4h5L10.6 21l7.6-10.6h-5.2z'],
  sun:      ['M16.4 12a4.4 4.4 0 11-8.8 0 4.4 4.4 0 018.8 0z', 'M12 2.6v2.4', 'M12 19v2.4', 'M2.6 12h2.4', 'M19 12h2.4', 'M5.2 5.2l1.7 1.7', 'M17.1 17.1l1.7 1.7', 'M18.8 5.2l-1.7 1.7', 'M6.9 17.1l-1.7 1.7'],
  heart:    ['M12 20.6S4.2 15.7 4.2 10.5A4.7 4.7 0 0112 7.4a4.7 4.7 0 017.8 3.1c0 5.2-7.8 10.1-7.8 10.1z'],
  star4:    ['M12 3.4l1.9 5.7 5.7 1.9-5.7 1.9L12 18.6l-1.9-5.7-5.7-1.9 5.7-1.9z'],
  arrow:    ['M3.8 12h14.4', 'M13 6.4L19 12l-6 5.6'],
  plus:     ['M12 5v14', 'M5 12h14'],
  close:    ['M5.8 5.8l12.4 12.4', 'M18.2 5.8L5.8 18.2'],
  send:     ['M4 11.6L20 4.2l-6.8 15.9-2.6-6.2z', 'M10.6 13.9L20 4.2'],
  trash:    ['M4.4 7h15.2', 'M9.4 7V4.7h5.2V7', 'M6.6 7l1 13.2h8.8L17.4 7', 'M10.1 10.4v6.8', 'M13.9 10.4v6.8'],
  crown:    ['M4 17.2L5.6 8l4.3 4L12 5.4l2.1 6.6 4.3-4L20 17.2z', 'M4.5 20.2h15'],

  /* ── cromo de navegación: lo que antes eran ‹ › ⋯ ⌄ ── */
  chev:      ['M9.4 5.2L16.2 12l-6.8 6.8'],
  chevLeft:  ['M14.6 5.2L7.8 12l6.8 6.8'],
  caret:     ['M5.8 9.4L12 15.2l6.2-5.8'],
  more:      [],
  moreV:     [],
  arrowLeft: ['M20.2 12H5.8', 'M11 6.4L5.4 12l5.6 5.6'],
  arrowUp:   ['M12 19.2V4.8', 'M6.4 10.4L12 4.8l5.6 5.6'],
  share:     ['M12 15.8V4.4', 'M7.6 8.8L12 4.4l4.4 4.4', 'M4.8 14.6v4.2a1 1 0 001 1h12.4a1 1 0 001-1v-4.2'],

  /* ── acciones y objetos ── */
  megaphone: ['M4.2 9.6h3.3L13.4 5.4v13.2L7.5 14.4H4.2z', 'M16.6 9.6a4.2 4.2 0 010 4.8', 'M19.2 7.4a7.6 7.6 0 010 9.2'],
  sliders:   ['M3.6 8h8.2', 'M16.2 8h4.2', 'M3.6 16h4.2', 'M12.2 16h8.2', 'M16.2 8a2.2 2.2 0 11-4.4 0 2.2 2.2 0 014.4 0z', 'M12.2 16a2.2 2.2 0 11-4.4 0 2.2 2.2 0 014.4 0z'],
  snow:      ['M12 3.2v17.6', 'M4.4 7.6l15.2 8.8', 'M19.6 7.6L4.4 16.4'],
  bell:      ['M12 4.2a5.4 5.4 0 00-5.4 5.4c0 4.2-1.7 5.8-1.7 5.8h14.2s-1.7-1.6-1.7-5.8A5.4 5.4 0 0012 4.2z', 'M10.2 18.4a2 2 0 003.6 0'],
  search:    ['M16 10.4a5.2 5.2 0 11-10.4 0 5.2 5.2 0 0110.4 0z', 'M14.6 14.6l5 5'],
  image:     ['M4.2 5.4h15.6v13.2H4.2z', 'M4.2 15.4l4.6-4.4 3.4 3.2 3-2.8 4.6 4.2', 'M16.8 9.2a1.6 1.6 0 11-3.2 0 1.6 1.6 0 013.2 0z'],
  albums:    ['M3.8 9.6h16.4v9.8H3.8z', 'M5.8 7.2h12.4', 'M7.8 4.8h8.4'],
  map:       ['M3.8 6.6l5.4-2 5.6 2 5.4-2v12.8l-5.4 2-5.6-2-5.4 2z', 'M9.2 4.6v12.8', 'M14.8 6.6v12.8'],
  flag:      ['M6 4.2v16.2', 'M6 5.2h11.6l-1.9 3.7 1.9 3.7H6'],
  grid:      ['M4.2 4.2h6.4v6.4H4.2z', 'M13.4 4.2h6.4v6.4h-6.4z', 'M4.2 13.4h6.4v6.4H4.2z', 'M13.4 13.4h6.4v6.4h-6.4z'],
  qr:        ['M4.2 4.2h6v6h-6z', 'M13.8 4.2h6v6h-6z', 'M4.2 13.8h6v6h-6z', 'M13.8 13.8h2.6v2.6h-2.6z', 'M17.2 17.2h2.6v2.6h-2.6z'],
  lock:      ['M5.8 11.2h12.4v8.4H5.8z', 'M8.6 11.2V8.4a3.4 3.4 0 016.8 0v2.8'],
  exit:      ['M13.8 4.2H6.2v15.6h7.6', 'M11.2 12h9.4', 'M17.4 8.6L20.8 12l-3.4 3.4'],
  person:    ['M12 11.4a3.6 3.6 0 100-7.2 3.6 3.6 0 000 7.2z', 'M5 20.2c0-3.5 3.1-5.8 7-5.8s7 2.3 7 5.8'],
  chat:      ['M20.4 11.6c0 3.9-3.8 7.1-8.4 7.1-1.2 0-2.4-.2-3.5-.6l-4.5 1.5 1.4-3.7a6.7 6.7 0 01-1.4-4.3c0-3.9 3.8-7.1 8-7.1s8.4 3.2 8.4 7.1z'],
  eye:       ['M12 5.4c5 0 8.6 4.2 9.4 6.6-.8 2.4-4.4 6.6-9.4 6.6S3.4 14.4 2.6 12C3.4 9.6 7 5.4 12 5.4z', 'M14.8 12a2.8 2.8 0 11-5.6 0 2.8 2.8 0 015.6 0z'],
  play:      ['M8.2 5.4l10.6 6.6-10.6 6.6z'],
  car:       ['M4.4 15.6h15.2v-3.4l-1.9-4.4H6.3L4.4 12.2z', 'M9 18.6a1.6 1.6 0 11-3.2 0 1.6 1.6 0 013.2 0z', 'M18.2 18.6a1.6 1.6 0 11-3.2 0 1.6 1.6 0 013.2 0z'],
  plane:     ['M3.4 13.2l17.2-5.6-2.4 4.2-6.6 1.6-3 5.8-1.8-.4.9-5-4.3-.6z'],
  hourglass: ['M7 4.4h10', 'M7 19.6h10', 'M8.2 4.4v3.2L12 11.4l3.8-3.8V4.4', 'M8.2 19.6v-3.2L12 12.6l3.8 3.8v3.2'],
  quote:     [],
  star:      ['M12 3.6l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6-4.4-4.2 6-.8z'],
  mail:      ['M3.8 6.4h16.4v11.2H3.8z', 'M3.8 7.2l8.2 5.8 8.2-5.8'],
  phone:     ['M6.4 4.6h3.2l1.6 4-2 1.6a10.6 10.6 0 004.6 4.6l1.6-2 4 1.6v3.2a1.4 1.4 0 01-1.6 1.4A15.4 15.4 0 015 6.2a1.4 1.4 0 011.4-1.6z'],
  list:      ['M9 6.4h11.4', 'M9 12h11.4', 'M9 17.6h11.4', 'M4.4 6.4h.01', 'M4.4 12h.01', 'M4.4 17.6h.01'],
  checkbox:  ['M4.4 5.4h15.2v15.2H4.4z', 'M8 13.2l2.9 2.9 5.4-5.6'],
  circle:    ['M20 12a8 8 0 11-16 0 8 8 0 0116 0z'],
  money:     ['M2.8 6.6h18.4v10.8H2.8z', 'M14.6 12a2.6 2.6 0 11-5.2 0 2.6 2.6 0 015.2 0z', 'M6 9.8v4.4', 'M18 9.8v4.4'],
  copy:      ['M8.6 8.6h10.8v10.8H8.6z', 'M15.4 8.6V4.6H4.6v10.8h4'],
  download:  ['M12 4.4v11.4', 'M7.6 11.4L12 15.8l4.4-4.4', 'M4.8 17.6v2a1 1 0 001 1h12.4a1 1 0 001-1v-2'],

  /* ── categorías de actividad: comida, ruta, agua, pausa, equipaje ── */
  meal:      ['M6.2 3.8v4a2.6 2.6 0 005.2 0v-4', 'M8.8 10.4v9.8', 'M16 20.2v-6.6', 'M16 13.6c2.2 0 3.4-1.6 3.4-4.6 0-2.8-1.2-5.2-3.4-5.2s-3.4 2.4-3.4 5.2c0 3 1.2 4.6 3.4 4.6z'],
  mountain:  ['M2.8 19.2h18.4', 'M3.6 19.2L9.6 7.2l4.2 7.6 2.1-3.3 4.5 7.7'],
  boat:      ['M3.8 13.8h16.4l-2.7 5.8H6.5z', 'M12 13.4V4.2l6.2 5.4H12'],
  cup:       ['M5.2 7.6h11.2v5.8a4.2 4.2 0 01-4.2 4.2H9.4a4.2 4.2 0 01-4.2-4.2z', 'M16.4 9.4h1.8a2.2 2.2 0 010 4.4h-1.8', 'M5.6 20.4h10.4'],
  bag:       ['M4.6 8.4h14.8v11.2H4.6z', 'M9 8.4V5.6h6v2.8', 'M9.4 11.8v4.4', 'M14.6 11.8v4.4'],

  /* ── módulos POP*: emisión en vivo, juego, premio, voz, vídeo, apertura ── */
  live:      ['M13.9 12a1.9 1.9 0 11-3.8 0 1.9 1.9 0 013.8 0z', 'M8.1 15.9a5.5 5.5 0 010-7.8', 'M15.9 8.1a5.5 5.5 0 010 7.8', 'M5.1 18.9a9.7 9.7 0 010-13.8', 'M18.9 5.1a9.7 9.7 0 010 13.8'],
  game:      ['M7.6 8.2h8.8a4.6 4.6 0 014.5 3.7l.7 3.6a2.5 2.5 0 01-4.5 1.9l-1.3-1.8H8.2l-1.3 1.8a2.5 2.5 0 01-4.5-1.9l.7-3.6a4.6 4.6 0 014.5-3.7z', 'M7.2 11.6v2.6', 'M5.9 12.9h2.6', 'M15.4 12.4h.01', 'M17.6 14.2h.01'],
  trophy:    ['M7.4 4.4h9.2v5.2a4.6 4.6 0 01-9.2 0z', 'M7.4 5.8H4.9v1.6a3 3 0 002.9 3', 'M16.6 5.8h2.5v1.6a3 3 0 01-2.9 3', 'M12 14.2v3.2', 'M8.4 20.2h7.2', 'M9.6 17.4h4.8l1.2 2.8H8.4z'],
  mic:       ['M12 3.6a2.6 2.6 0 00-2.6 2.6v5.4a2.6 2.6 0 005.2 0V6.2A2.6 2.6 0 0012 3.6z', 'M5.8 10.8a6.2 6.2 0 0012.4 0', 'M12 17v3.4', 'M8.6 20.4h6.8'],
  video:     ['M3.8 7h11.6v10H3.8z', 'M15.4 11l4.8-2.8v7.6L15.4 13z'],
  unlock:    ['M5.8 11.2h12.4v8.4H5.8z', 'M8.6 11.2V8.4a3.4 3.4 0 016.5-1.3'],
  target:    ['M20.4 12a8.4 8.4 0 11-16.8 0 8.4 8.4 0 0116.8 0z', 'M16.2 12a4.2 4.2 0 11-8.4 0 4.2 4.2 0 018.4 0z', 'M13 12a1 1 0 11-2 0 1 1 0 012 0z'],
  reload:    ['M20 12a8 8 0 11-2.6-5.9', 'M20.4 4.2v4.4h-4.4'],
  moon:      ['M19.6 14.6A7.8 7.8 0 019.4 4.4a7.8 7.8 0 1010.2 10.2z'],
  device:    ['M7.4 3.4h9.2v17.2H7.4z', 'M10.8 17.6h2.4'],
  torch:     ['M8.2 3.6h7.6v4.2l-1.6 3.2v9.4H9.8V11L8.2 7.8z', 'M8.2 7.8h7.6', 'M12 13.6v2.2'],
  scan:      ['M4.2 8.6V4.2h4.4', 'M15.4 4.2h4.4v4.4', 'M19.8 15.4v4.4h-4.4', 'M8.6 19.8H4.2v-4.4', 'M4.2 12h15.6'],
  /* ── expansión de cuatro experiencias (BLOCK A) ── */
  radar:     ['M12 13.4a1.4 1.4 0 100-2.8 1.4 1.4 0 000 2.8z', 'M7.8 16.2a6 6 0 118.4 0', 'M4.9 19.1a10 10 0 1114.2 0', 'M12 12l5.6-5.6'],
  split:     ['M6 3.6h12v16.8l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z', 'M9 8.4h6', 'M9 11.8h6', 'M12.6 15.2l-2.4 2.4', 'M9.4 15.4l1-1'],
  memories:  ['M4.6 6.6h14.8v13.2H4.6z', 'M7.6 16.6l3.2-3.6 2.4 2.4 1.8-1.8 2.8 3', 'M9.4 4.2l5.2 1.4', 'M15.6 10.2a1.2 1.2 0 11-2.4 0 1.2 1.2 0 012.4 0z'],
  cinema:    ['M4 9.6h16v10.2H4z', 'M4 9.6l1.4-4.8 15.2 2.2-.8 2.6', 'M9.2 5.5l-1.5 4.1', 'M14.3 6.2l-1.5 3.4', 'M10.2 12.6v4.4l3.8-2.2z'],
  compass:   ['M20.4 12a8.4 8.4 0 11-16.8 0 8.4 8.4 0 0116.8 0z', 'M15.6 8.4l-2 5.2-5.2 2 2-5.2z'],
  receipt:   ['M6.2 3.6h11.6v16.8l-1.9-1.3-1.9 1.3-1.9-1.3-2 1.3-1.9-1.3-2 1.3z', 'M9 8.2h6', 'M9 11.6h6', 'M9 15h3.6'],
  locate:    ['M18 12a6 6 0 11-12 0 6 6 0 0112 0z', 'M14.2 12a2.2 2.2 0 11-4.4 0 2.2 2.2 0 014.4 0z', 'M12 2.8V6', 'M12 18v3.2', 'M2.8 12H6', 'M18 12h3.2'],
  film:      ['M5 3.8h14v16.4H5z', 'M8.6 3.8v16.4', 'M15.4 3.8v16.4', 'M5 8h3.6', 'M5 12h3.6', 'M5 16h3.6', 'M15.4 8H19', 'M15.4 12H19', 'M15.4 16H19'],
  pause:     ['M8.4 5.6v12.8', 'M15.6 5.6v12.8'],
};

/**
 * Trazos que se RELLENAN en lugar de dibujarse: puntos y comillas, que a
 * trazo abierto se verían como anillos diminutos en vez de manchas sólidas.
 */
export const POP_SOLID: Partial<Record<PopIconName, string[]>> = {
  more: [
    'M7.45 12a1.45 1.45 0 11-2.9 0 1.45 1.45 0 012.9 0z',
    'M13.45 12a1.45 1.45 0 11-2.9 0 1.45 1.45 0 012.9 0z',
    'M19.45 12a1.45 1.45 0 11-2.9 0 1.45 1.45 0 012.9 0z',
  ],
  moreV: [
    'M13.45 5.6a1.45 1.45 0 11-2.9 0 1.45 1.45 0 012.9 0z',
    'M13.45 12a1.45 1.45 0 11-2.9 0 1.45 1.45 0 012.9 0z',
    'M13.45 18.4a1.45 1.45 0 11-2.9 0 1.45 1.45 0 012.9 0z',
  ],
  quote: [
    'M10.4 6.2v2.4c-2 .5-3 1.7-3 3.5h3v5.7H4.6v-5.3c0-3.3 2-5.6 5.8-6.3z',
    'M19.6 6.2v2.4c-2 .5-3 1.7-3 3.5h3v5.7h-5.8v-5.3c0-3.3 2-5.6 5.8-6.3z',
  ],
};

@Component({
  selector: 'app-pop-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()" [attr.height]="size()"
      viewBox="0 0 24 24" aria-hidden="true"
      [attr.fill]="solid() ? 'currentColor' : 'none'"
      [attr.stroke]="solid() ? 'none' : 'currentColor'"
      [attr.stroke-width]="weight()"
      stroke-linecap="round" stroke-linejoin="round"
    >
      @for (d of paths(); track $index) {
        <path [attr.d]="d"/>
      }
      @for (d of solids(); track $index) {
        <path [attr.d]="d" fill="currentColor" stroke="none"/>
      }
    </svg>
  `,
  styles: [':host { display: inline-flex; line-height: 0; vertical-align: -.18em; }'],
})
export class PopIcon {
  readonly name = input.required<PopIconName>();
  readonly size = input<number>(18);
  /** Rellena la silueta — el corazón marcado, la estrella ganada. */
  readonly solid = input(false);
  /** Anula el grosor óptico cuando un sitio concreto pide más o menos cuerpo. */
  readonly stroke = input<number | null>(null);

  protected readonly paths = computed(() => POP_PATHS[this.name()] ?? []);
  protected readonly solids = computed(() => POP_SOLID[this.name()] ?? []);

  /** ~1.3 px reales a cualquier tamaño, acotado para no romper la geometría. */
  protected readonly weight = computed(() => {
    const override = this.stroke();
    if (override !== null) return override;
    return Math.min(2.2, Math.max(1.35, (1.3 * 24) / this.size())).toFixed(2);
  });
}
