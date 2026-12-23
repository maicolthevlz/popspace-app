/**
 * GOODBYE EXPERIENCE — left phone of the nov-2026 reference poster.
 *
 * "Todo lo bueno también tiene un final": the sunset cover, the expiry counter
 * in its orange card, and the four ways to keep what happened before the space
 * goes. Replaces the prototype's ring-and-buttons CIERRE with the poster's
 * composition, keeping the real takeout and extend behind the same actions.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { StudioClient } from '../../core/api/studio-client';
import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS } from '../../core/photos';
import { Cover } from '../../core/ui/cover';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

/** Una cifra del resumen, con su pictograma de la familia. */
interface SummaryStat {
  icon: PopIconName;
  value: string;
  label: string;
}

interface ClosingAction {
  label: string;
  sub: string;
  icon: PopIconName;
  tint: string;
  chevron: boolean;
  act: () => void;
}

@Component({
  selector: 'app-closing',
  imports: [Cover, Photo, PopIcon],
  templateUrl: './closing.html',
  styleUrl: './closing.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Closing {
  protected readonly studio = inject(StudioClient);
  protected readonly showSummary = signal(false);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly cover = PHOTOS.sunset;
  protected readonly mosaic = computed(() =>
    this.api.connected()
      ? this.studio
          .data()
          .gallery.map((p) => this.studio.urls()[p.raw_path])
          .filter(Boolean)
          .slice(0, 4)
      : [PHOTOS.groupSelfie, PHOTOS.cover, PHOTOS.kayak, PHOTOS.sunset],
  );

  /** Trip summary. Counts come from the real event log when connected. */
  protected readonly summary = computed<SummaryStat[]>(() => {
    if (!this.api.connected()) {
      return [
        { icon: 'image', value: '124', label: 'fotos' },
        { icon: 'note', value: '18', label: 'notas' },
        { icon: 'vote', value: '5', label: 'decisiones' },
        { icon: 'checkbox', value: '1', label: 'checklist completado' },
        { icon: 'pin', value: '3', label: 'ubicaciones' },
        { icon: 'users', value: '8', label: 'personas' },
      ];
    }
    const events = this.api.events();
    const contents = this.api.contents();
    return [
      { icon: 'image', value: String(this.studio.data().gallery.length), label: 'fotos' },
      {
        icon: 'note',
        value: String(contents.filter((c) => c.kind === 'nota').length),
        label: 'notas',
      },
      {
        icon: 'vote',
        value: String(
          events.filter(
            (e) => e.type === 'ready.response' && (e.payload ?? {})['all_voted'] === true,
          ).length,
        ),
        label: 'decisiones',
      },
      {
        icon: 'link',
        value: String(contents.filter((c) => c.kind === 'enlace').length),
        label: 'enlaces',
      },
      {
        icon: 'pin',
        value: String(this.api.members().filter((m) => m.checkin_at).length),
        label: 'llegadas',
      },
      { icon: 'users', value: String(this.api.members().length), label: 'personas' },
    ];
  });

  protected readonly subtitle = computed(() => {
    const n = this.api.connected() ? this.api.members().length : 8;
    return this.api.connected()
      ? `${n} ${n === 1 ? 'persona' : 'personas'} · se cierra solo`
      : `12 – 15 Jul 2025 · ${n} personas`;
  });

  protected readonly actions = computed<ClosingAction[]>(() => [
    {
      label: 'Guardar fotos',
      sub: 'Descarga todas las fotos y videos del Popspace.',
      icon: 'image',
      tint: 'var(--danger)',
      chevron: true,
      act: () => {
        void this.studio.download(true);
      },
    },
    {
      label: 'Descargar contenido',
      sub: 'Obtén un archivo .zip con todo: fotos, notas, polls y más.',
      icon: 'albums',
      tint: 'rgb(var(--ink-rgb) / .35)',
      chevron: true,
      act: () => this.openTakeout(),
    },
    {
      label: 'Extender tiempo',
      sub: '¿Necesitan un poco más? Extiende el Popspace por 7 días.',
      icon: 'clock',
      tint: 'var(--flag)',
      chevron: true,
      act: () => this.extend(),
    },
    {
      label: 'Solo recuerdos',
      sub: 'Este espacio no estará disponible pronto, pero siempre será parte de lo que vivieron juntos.',
      icon: 'heart',
      tint: '#F6A6A6',
      chevron: false,
      act: () => this.letGo(),
    },
  ]);

  /* ── actions ──────────────────────────────────────────────────────── */

  protected goRoom(): void {
    this.state.live.set(false);
    void this.router.navigate(['/sala']);
  }

  protected goRecap(): void {
    void this.router.navigate(['/recap']);
  }

  protected openTakeout(): void {
    void this.studio.download();
  }

  private async extend(): Promise<void> {
    if (!this.api.connected()) {
      this.state.extend(7 * 86400, '+7 DÍAS');
      return;
    }
    if (await this.studio.live.act('/studio/extend', {})) {
      await this.api.retryConnection();
      this.ui.flash('Siete días más para vivir juntos');
    }
  }

  protected letGo(): void {
    void this.router.navigate([this.api.connected() ? '/' : '/finalizado']);
  }
}
