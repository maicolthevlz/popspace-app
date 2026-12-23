/**
 * QR — the on-screen code. Always a real, scannable code or an honest empty
 * state: the decorative matrix of the prototype is gone (audit Q3), because a
 * pattern that looks like a QR but opens nothing is worse than no QR at all.
 *
 * Drawing rules live in `core/util/qr-render.ts` (level H, 4-module quiet
 * zone, dark on white). The accent badge in the middle is the identity element
 * of the design; level H tolerates it with a wide margin.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { PopspaceStateService } from '../services/popspace-state.service';
import { QR_DARK, QR_LIGHT, QR_QUIET_ZONE, qrModules, qrPath } from '../util/qr-render';

@Component({
  selector: 'popspace-qr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (matrix(); as m) {
      @let n = m.length + quiet * 2;
      <svg
        [attr.viewBox]="'0 0 ' + n + ' ' + n"
        class="qr"
        role="img"
        [attr.aria-label]="label()"
        shape-rendering="crispEdges"
      >
        <rect [attr.width]="n" [attr.height]="n" [attr.fill]="light" />
        <path [attr.d]="path()" [attr.fill]="dark" />
        @if (badge()) {
          <rect
            [attr.x]="(n - 3.8) / 2" [attr.y]="(n - 3.8) / 2" width="3.8" height="3.8" rx="1.1"
            [style.fill]="accent()" [attr.stroke]="light" stroke-width="0.55"
          />
        }
      </svg>
    } @else {
      <div class="qr-empty" role="img" aria-label="Código QR no disponible">
        <span>QR no disponible</span>
      </div>
    }
  `,
  styles: [`
    :host { display: block; }
    .qr { width: 100%; height: 100%; display: block; background: #FFFFFF; }
    .qr-empty {
      width: 100%; aspect-ratio: 1; display: flex; align-items: center; justify-content: center;
      border: 1.5px dashed rgb(var(--ink-rgb) / .2); border-radius: 12px;
      color: rgb(var(--ink-rgb) / .55); font-size: var(--fs-caption, 13px); text-align: center;
      padding: 8px; background: var(--paper);
    }
  `],
})
export class Qr {
  private readonly state = inject(PopspaceStateService);
  protected readonly accent = this.state.accent;
  protected readonly quiet = QR_QUIET_ZONE;
  protected readonly dark = QR_DARK;
  protected readonly light = QR_LIGHT;

  /** Real payload to encode (join URL, link…). Empty → honest empty state. */
  readonly data = input<string | null>(null);
  /** Accent badge in the middle. Off for plain exports and tiny renders. */
  readonly badge = input(true);
  /** Accessible name; defaults to a generic one. */
  readonly label = input('Código QR para entrar al espacio');

  protected readonly matrix = computed(() => {
    const d = this.data();
    return d ? qrModules(d) : null;
  });
  protected readonly path = computed(() => {
    const m = this.matrix();
    return m ? qrPath(m) : '';
  });
}
