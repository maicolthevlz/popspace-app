/**
 * Expansion BLOCK F — the room's pulse of the experiences, kept fresh by the
 * same WS notices each module already sends (no data travels in them).
 */
import { Injectable, effect, inject, signal, untracked } from '@angular/core';

import type { EcosystemView } from '../design/ecosystem';
import type { ExperienceId } from '../design/experiences';
import { SpaceClient } from './space-client';

const WATCHED = ['radar', 'split', 'memories', 'cinema', 'ecosystem'];

@Injectable({ providedIn: 'root' })
export class EcosystemStore {
  private readonly api = inject(SpaceClient);
  readonly view = signal<EcosystemView | null>(null);
  readonly error = signal('');
  private loadedFor = '';
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const code = this.api.connected() ? this.api.shortCode() : '';
      const ticks = this.api.moduleTick();
      const sum = WATCHED.reduce((a, k) => a + (ticks[k] ?? 0), 0);
      untracked(() => {
        if (!code) {
          this.view.set(null);
          this.loadedFor = '';
          return;
        }
        // A burst of notices (someone reacting fast) becomes one reload.
        if (code !== this.loadedFor) void this.load();
        else if (sum) this.soon();
      });
    });
  }

  private soon(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(), 1200);
  }

  async load(): Promise<void> {
    const code = this.api.shortCode();
    if (!code) return;
    try {
      this.view.set(await this.api.moduleRequest<EcosystemView>('ecosystem'));
      this.loadedFor = code;
      this.error.set('');
    } catch {
      // The room keeps working without the pulse; the shelf just shows taglines.
      this.loadedFor = code;
    }
  }

  /** Host only. Returns an error code, or '' when saved. */
  async setHidden(hidden: ExperienceId[]): Promise<string> {
    const v = this.view();
    try {
      this.view.set(await this.api.moduleRequest<EcosystemView>('ecosystem', '', 'PATCH', { hidden, version: v?.version ?? 0 }));
      return '';
    } catch (e) {
      const code = (e as Error).message;
      if (code === 'version_conflict') await this.load();
      return code;
    }
  }
}
