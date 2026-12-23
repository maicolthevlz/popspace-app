/**
 * Identidad de las nueve experiencias de POPSPACE (BLOCK A de la expansión).
 *
 * Una sola fuente para la sala, la navegación y los estados vacíos: ruta,
 * icono, color propio y lema. Las cinco originales conservan su lugar; las
 * cuatro nuevas (RADAR, SPLIT, MEMORIES, CINEMA) añaden su paleta sin tocar
 * los tokens semánticos de POLISH BLOCK 002.
 */
import type { PopIconName } from '../ui/pop-icon';

export type ExperienceId =
  | 'popshot' | 'poplive' | 'popmap' | 'popplay' | 'popcapsule'
  | 'radar' | 'split' | 'memories' | 'cinema';

export type ExperienceFamily = 'momento' | 'juego' | 'lugar' | 'grupo' | 'recuerdo';

export interface ExperienceIdentity {
  id: ExperienceId;
  name: string;
  path: string;
  icon: PopIconName;
  /** Lema corto, en el idioma del producto. */
  tagline: string;
  /** Frase en inglés del encargo (firma de cada módulo nuevo). */
  motto?: string;
  family: ExperienceFamily;
  /** Color protagonista y su tinta legible encima. */
  color: string;
  onColor: string;
  /** Superficie suave para fondos de tarjeta. */
  soft: string;
  isNew: boolean;
}

export const EXPERIENCES: readonly ExperienceIdentity[] = [
  { id: 'popshot', name: 'Popshot', path: '/popshot', icon: 'camera', tagline: 'Un instante, todos los ángulos', family: 'momento', color: '#FF4A17', onColor: '#FFFFFF', soft: '#FFE7D9', isNew: false },
  { id: 'poplive', name: 'Poplive', path: '/poplive', icon: 'live', tagline: 'La experiencia en una pantalla', family: 'juego', color: '#171512', onColor: '#FFFFFF', soft: '#F0EDE5', isNew: false },
  { id: 'popmap', name: 'Popmap', path: '/popmap', icon: 'map', tagline: 'Lugares que cuentan historias', family: 'lugar', color: '#3478C8', onColor: '#FFFFFF', soft: '#E7F0FB', isNew: false },
  { id: 'popplay', name: 'Popplay', path: '/popplay', icon: 'game', tagline: 'Más juego, más recuerdos', family: 'juego', color: '#8B5CD6', onColor: '#FFFFFF', soft: '#EDE3F5', isNew: false },
  { id: 'popcapsule', name: 'Popcápsula', path: '/popcapsule', icon: 'lock', tagline: 'Una sorpresa para después', family: 'recuerdo', color: '#E8A33D', onColor: '#171512', soft: '#FBF0DA', isNew: false },
  { id: 'radar', name: 'Pop Radar', path: '/radar', icon: 'radar', tagline: 'Encuentra a tu gente', motto: 'Find your people.', family: 'lugar', color: '#C6F432', onColor: '#10140C', soft: '#EEF8D2', isNew: true },
  { id: 'split', name: 'Pop Split', path: '/split', icon: 'split', tagline: 'Cuentas claras entre amigos', motto: 'Good moments. Fair expenses.', family: 'grupo', color: '#0F7A55', onColor: '#FFFFFF', soft: '#E2F1E8', isNew: true },
  { id: 'memories', name: 'Pop Memories', path: '/memories', icon: 'memories', tagline: 'El álbum que hacen entre todos', motto: 'Some moments deserve to stay.', family: 'recuerdo', color: '#A94730', onColor: '#FFFFFF', soft: '#F7EEDC', isNew: true },
  { id: 'cinema', name: 'Pop Cinema', path: '/cinema', icon: 'cinema', tagline: 'Lo vivido, en película', motto: 'Every moment deserves a movie.', family: 'recuerdo', color: '#0B0A09', onColor: '#F3EBDD', soft: '#F2E6CF', isNew: true },
];

export function experience(id: ExperienceId): ExperienceIdentity {
  const found = EXPERIENCES.find((e) => e.id === id);
  if (!found) throw new Error(`Experiencia desconocida: ${id}`);
  return found;
}

/** Relación de contraste WCAG entre dos colores #RRGGBB. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
