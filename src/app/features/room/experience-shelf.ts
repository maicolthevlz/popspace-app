/**
 * Expansion BLOCK F — the experiences in the room: two editorial sections with
 * the live pulse of each one, the notices that concern the person reading, and
 * the host's choice of what the room shows.
 */
import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';

import { EcosystemStore } from '../../core/api/ecosystem-store';
import { SpaceClient } from '../../core/api/space-client';
import { CUSTOMIZABLE, type ShelfItem, notices, pulseLine, shelf } from '../../core/design/ecosystem';
import type { ExperienceId } from '../../core/design/experiences';
import { PopIcon } from '../../core/ui/pop-icon';

@Component({
  selector: 'app-experience-shelf',
  imports: [PopIcon],
  templateUrl: './experience-shelf.html',
  styleUrl: './experience-shelf.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExperienceShelf {
  protected readonly api = inject(SpaceClient);
  protected readonly store = inject(EcosystemStore);
  readonly open = output<string>();

  protected readonly sections = computed(() => shelf(this.store.view()?.hidden ?? []));
  protected readonly notices = computed(() => notices(this.store.view(), this.api.isHost()));
  protected readonly options = CUSTOMIZABLE;

  protected line(item: ShelfItem): string {
    return pulseLine(item.id, this.store.view()) ?? item.tagline;
  }

  // ───────────── elegir qué se ve (anfitrión) ─────────────
  protected readonly editing = signal(false);
  protected readonly choice = signal<Set<string>>(new Set());
  protected readonly saving = signal(false);
  protected readonly message = signal('');

  protected startEdit(): void {
    const hidden = this.store.view()?.hidden ?? [];
    this.choice.set(new Set(CUSTOMIZABLE.map((o) => o.id).filter((id) => !hidden.includes(id))));
    this.message.set('');
    this.editing.set(true);
  }

  protected toggle(id: string): void {
    const next = new Set(this.choice());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.choice.set(next);
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    const hidden = CUSTOMIZABLE.map((o) => o.id).filter((id) => !this.choice().has(id)) as ExperienceId[];
    const code = await this.store.setHidden(hidden);
    this.saving.set(false);
    if (!code) {
      this.editing.set(false);
      this.message.set('Listo. La sala muestra lo que elegiste; lo escondido conserva todo lo que tenía.');
    } else {
      this.message.set(
        code === 'version_conflict'
          ? 'Alguien cambió esto hace un momento. Revisa y vuelve a guardar.'
          : code === 'space_locked'
            ? 'El espacio ya cerró: la sala no se puede cambiar.'
            : 'No se pudo guardar. Inténtalo de nuevo.',
      );
      if (code === 'version_conflict') this.startEdit();
    }
  }
}
