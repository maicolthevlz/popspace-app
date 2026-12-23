/**
 * UI service — bottom-sheet switch + global toast, counterpart of the prototype
 * `state.sheet` / `flash()` machinery.
 */

import { Injectable, signal } from '@angular/core';

import { SheetId } from '../models/domain';

const MARK = 'popspaceSheet';
const DEAD = 'popspaceSheetClosed';

@Injectable({ providedIn: 'root' })
export class UiService {
  /** Currently open bottom sheet id, or null when closed. */
  readonly sheetId = signal<SheetId | null>(null);

  /** Toast message pill, empty when hidden. */
  readonly toast = signal<string>('');

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof window === 'undefined') return;
    // POLISH 008: el botón Atrás de Android cierra el panel en vez de salir
    // de la pantalla. Cada panel abierto deja una entrada en el historial.
    window.addEventListener('popstate', (ev) => {
      const state = ev.state as Record<string, unknown> | null;
      if (state?.[DEAD]) {
        history.back(); // entrada de un panel que ya se cerró: se salta
        return;
      }
      if (this.sheetId() !== null) this.sheetId.set(null);
    });
  }

  openSheet(id: SheetId): void {
    const wasOpen = this.sheetId() !== null;
    this.sheetId.set(id);
    if (!wasOpen && typeof history !== 'undefined')
      history.pushState({ ...(history.state ?? {}), [MARK]: true }, '');
  }

  /** Cierre por código (guardar, navegar): no toca el historial más que para
   * marcar la entrada del panel como vacía, así que nunca compite con el router. */
  closeSheet(): void {
    if (this.sheetId() === null) return;
    this.sheetId.set(null);
    if (typeof history !== 'undefined' && history.state?.[MARK])
      history.replaceState({ ...history.state, [MARK]: false, [DEAD]: true }, '');
  }

  /** Cierre que pide la persona (fondo, X, Escape): equivale a Atrás. */
  dismissSheet(): void {
    if (typeof history !== 'undefined' && history.state?.[MARK]) history.back();
    else this.closeSheet();
  }

  /** Prototype `flash()`: pill toast that auto-dissolves. */
  flash(msg: string, ms = 1900): void {
    this.toast.set(msg);
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), ms);
  }
}

/** Sheet titles — prototype `sheetTitles` map (visual copy is part of the identity). */
export const SHEET_TITLES: Record<SheetId, string> = {
  photos: 'Fotos',
  checklist: 'Preparativos',
  poll: '¿Dónde comemos?',
  agenda: 'Agenda del viaje',
  notes: 'Notas',
  links: 'Enlaces',
  files: 'Archivos',
  people: 'Personas',
  activity: 'Actividad',
  add: 'Añadir a la sala',
  timer: 'Tiempo restante',
  moments: 'Moments',
  places: 'Lugares',
  expenses: 'Gastos',
  whocan: '¿Quién puede?',
  qrs: 'QR del espacio',
  tie: 'Tenemos empate 👀',
  takeout: 'Llévate lo importante',
  extend: '¿Más tiempo?',
  access: 'Quién puede entrar',
  ready: '¿Estamos listos?',
  broadcast: 'Anuncio al espacio',
};
