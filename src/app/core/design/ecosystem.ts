/**
 * Expansion BLOCK F — how the room composes the nine experiences.
 *
 * The room reads a light "pulse" of each experience from the server (counts and
 * the viewer's own figures only) and lays them out in two editorial sections:
 * what happens while the space is alive, and what stays afterwards. The host can
 * hide experiences from the room; hiding never deletes anything, and a person who
 * is sharing their location always sees it, hidden or not.
 */
import { formatMoney } from '../money/money';
import { EXPERIENCES, type ExperienceId, type ExperienceIdentity } from './experiences';
import type { PopIconName } from '../ui/pop-icon';

export interface EcosystemView {
  server_now: string;
  space_open: boolean;
  closes_at: string;
  can_customize: boolean;
  hidden: ExperienceId[];
  version: number;
  radar: { sharing_count: number; me_sharing: boolean; me_sharing_until: string | null; meet_points: number };
  split: { expenses: number; mine: { currency: string; exponent: number; balance_minor: number }[]; to_confirm: number };
  memories: { cards: number; highlighted: number };
  cinema: { projects: number; finale_id: string | null };
}

/** An entry on the shelf: one of the nine experiences, or Memory Studio (always shown). */
export interface ShelfItem {
  id: ExperienceId | 'recap';
  name: string;
  path: string;
  icon: PopIconName;
  tagline: string;
  motto?: string;
  color: string;
  onColor: string;
  soft: string;
  isNew: boolean;
}

export interface ShelfSection {
  key: 'during' | 'after';
  title: string;
  lead: ShelfItem;
  rest: ShelfItem[];
}

const RECAP: ShelfItem = {
  id: 'recap',
  name: 'Memory Studio',
  path: '/recap',
  icon: 'heart',
  tagline: 'Lo vivido se queda contigo',
  color: '#E8A33D',
  onColor: '#171512',
  soft: '#FBF0DA',
  isNew: false,
};

/** Popshot has its own hero in the room, so it is not repeated on the shelf. */
const DURING: (ExperienceId | 'recap')[] = ['radar', 'split', 'popmap', 'poplive', 'popplay'];
const AFTER: (ExperienceId | 'recap')[] = ['memories', 'cinema', 'popcapsule', 'recap'];

function item(id: ExperienceId | 'recap'): ShelfItem {
  if (id === 'recap') return RECAP;
  const e = EXPERIENCES.find((x) => x.id === id) as ExperienceIdentity;
  return { ...e };
}

export function shelf(hidden: readonly string[]): ShelfSection[] {
  const off = new Set(hidden);
  const build = (key: ShelfSection['key'], title: string, ids: (ExperienceId | 'recap')[]): ShelfSection | null => {
    const items = ids.filter((id) => !off.has(id)).map(item);
    return items.length ? { key, title, lead: items[0], rest: items.slice(1) } : null;
  };
  return [
    build('during', 'Mientras pasa', DURING),
    build('after', 'Lo que se queda', AFTER),
  ].filter((s): s is ShelfSection => s !== null);
}

/** The line under each experience: what is really going on in it right now. */
export function pulseLine(id: ShelfItem['id'], v: EcosystemView | null): string | null {
  if (!v) return null;
  switch (id) {
    case 'radar': {
      const n = v.radar.sharing_count;
      const who = n === 0 ? 'Nadie comparte su ubicación' : n === 1 ? '1 persona comparte su ubicación' : `${n} personas comparten su ubicación`;
      const meet = v.radar.meet_points ? ` · ${v.radar.meet_points} ${v.radar.meet_points === 1 ? 'punto' : 'puntos'} de encuentro` : '';
      return who + meet;
    }
    case 'split': {
      const owed = v.split.mine.find((b) => b.balance_minor !== 0);
      if (owed) {
        const money = formatMoney(Math.abs(owed.balance_minor), owed.currency);
        return owed.balance_minor > 0 ? `Te deben ${money}` : `Debes ${money}`;
      }
      if (v.split.mine.length) return 'Estás a paz y salvo';
      if (v.split.expenses) return `${v.split.expenses} ${v.split.expenses === 1 ? 'gasto' : 'gastos'} del grupo`;
      return 'Sin gastos todavía';
    }
    case 'memories': {
      const n = v.memories.cards;
      if (!n) return 'Ningún recuerdo guardado todavía';
      const h = v.memories.highlighted ? ` · ${v.memories.highlighted} ${v.memories.highlighted === 1 ? 'destacado' : 'destacados'}` : '';
      return `${n} ${n === 1 ? 'recuerdo' : 'recuerdos'}${h}`;
    }
    case 'cinema': {
      if (v.cinema.finale_id) return 'La película final está lista';
      const n = v.cinema.projects;
      return n ? `${n} ${n === 1 ? 'película' : 'películas'}` : 'Ninguna película todavía';
    }
    default:
      return null;
  }
}

export interface Notice {
  kind: 'radar' | 'split' | 'finale' | 'finale-ready';
  text: string;
  action: string;
  path: string;
}

const HOUR = 3_600_000;

function left(ms: number): string {
  if (ms < HOUR) return 'menos de una hora';
  const h = Math.round(ms / HOUR);
  return h < 48 ? `${h} ${h === 1 ? 'hora' : 'horas'}` : `${Math.round(h / 24)} días`;
}

function clockOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
}

/**
 * What the room should say before the shelf. The finale reminder only reaches
 * whoever can prepare it, only near the end, and never offers to extend the space.
 */
export function notices(v: EcosystemView | null, isHost: boolean): Notice[] {
  if (!v) return [];
  const out: Notice[] = [];
  if (v.radar.me_sharing) {
    out.push({
      kind: 'radar',
      text: v.radar.me_sharing_until
        ? `Estás compartiendo tu ubicación hasta las ${clockOf(v.radar.me_sharing_until)}.`
        : 'Estás compartiendo tu ubicación hasta que la dejes de compartir.',
      action: 'Ver o dejar de compartir',
      path: '/radar',
    });
  }
  if (v.split.to_confirm) {
    out.push({
      kind: 'split',
      text: v.split.to_confirm === 1 ? 'Alguien dice que te pagó. Confírmalo si te llegó.' : `${v.split.to_confirm} pagos esperan que confirmes si te llegaron.`,
      action: 'Revisar pagos',
      path: '/split',
    });
  }
  const remaining = Date.parse(v.closes_at) - Date.parse(v.server_now);
  if (v.cinema.finale_id) {
    out.push({ kind: 'finale-ready', text: 'La película final del espacio está lista.', action: 'Verla', path: '/cinema' });
  } else if (isHost && v.space_open && remaining > 0 && remaining <= 48 * HOUR) {
    out.push({
      kind: 'finale',
      text: `El espacio cierra en ${left(remaining)}. Pueden preparar la película final con todo lo que pasó; la fecha de cierre no cambia.`,
      action: 'Preparar la película final',
      path: '/cinema',
    });
  }
  return out;
}

/** Every experience the host can show or hide, in the order the room uses. */
export const CUSTOMIZABLE: { id: ExperienceId; name: string }[] = [
  'popshot', 'radar', 'split', 'popmap', 'poplive', 'popplay', 'memories', 'cinema', 'popcapsule',
].map((id) => ({ id: id as ExperienceId, name: EXPERIENCES.find((e) => e.id === id)!.name }));
