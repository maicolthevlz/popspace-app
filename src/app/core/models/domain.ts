/**
 * POPSPACE shared domain types — literal port of the prototype (`Popspace v1.dc.html`)
 * data shapes. Persistence/in-server contracts arrive in Phase 1; this file is the
 * visual-migration contract used by the demo state store (PopspaceStateService).
 */

import type { PopIconName } from '../ui/pop-icon';

export type SpaceType = 'cumple' | 'viaje' | 'trabajo' | 'partido' | 'reunion' | 'evento' | 'otro';

export type AccessMode = 'qr' | 'host' | 'code' | 'cap';

export type SheetId =
  | 'photos' | 'checklist' | 'poll' | 'agenda' | 'notes' | 'links' | 'files'
  | 'people' | 'activity' | 'add' | 'timer' | 'moments' | 'places' | 'expenses'
  | 'whocan' | 'qrs' | 'tie' | 'takeout' | 'extend' | 'access'
  // FASE A additions (real coordination sheets, prototype visual family):
  | 'ready' | 'broadcast';

export interface Palette {
  a: string;
  soft: string;
  emoji: string;
  label: string;
  tag: string;
  /** Room module order per space type (all 11 modules of the room grid). */
  order: ModuleOrder;
}

/** The 11 room modules whose grid position depends on the space type. */
export interface ModuleOrder {
  photos: number;
  checklist: number;
  agenda: number;
  poll: number;
  links: number;
  notes: number;
  whocan: number;
  places: number;
  expenses: number;
  qrs: number;
  files: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  who: string;
}

export interface PollOption {
  id: number;
  emoji: string;
  label: string;
  votes: number;
}

export interface Photo {
  id: number;
  by: string;
  /** Index into PHOTO_FILLS (decorative placeholder until real uploads land). */
  fill: number;
}

export interface ActivityItem {
  id: number;
  initial: string;
  text: string;
  when: string;
  color: string;
}

export interface Note {
  id: number;
  text: string;
  by: string;
  tone: 'accent' | 'white';
}

export interface Link {
  id: number;
  icon: PopIconName;
  title: string;
  url: string;
  tone: 'accent' | 'white';
}

export interface PlaceItem {
  id: number;
  icon: PopIconName;
  label: string;
  detail: string;
  time: string;
}

export interface Expense {
  id: number;
  icon: PopIconName;
  label: string;
  payer: string;
  amount: string;
  split: string;
}

export interface Moment {
  time: string;
  icon: PopIconName;
  text: string;
  /**
   * Etiqueta de hito. Es un DATO, no una deducción: antes la plantilla
   * comparaba el icono (`m.icon === '✨'`) para decidir si un momento era
   * hito, de modo que cambiar el icono rompía la insignia en silencio.
   */
  milestone?: string;
}

export interface WhocanItem {
  id: string;
  need: string;
  who: string[];
  me: boolean;
}

export interface Announce {
  title: string;
  body: string;
  by: string;
  reads: number;
  expires: string;
  live: boolean;
}
