/**
 * Countdown ring — port of the prototype `ringEl(size, stroke, light)` SVG.
 * Same dasharray math, same 1s linear offset transition, same urgent color
 * switch (#FF4A17 under 6% remaining).
 */

import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { PopspaceStateService } from '../services/popspace-state.service';

@Component({
  selector: 'popspace-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()" [attr.height]="size()"
      [attr.viewBox]="'0 0 ' + size() + ' ' + size()"
      class="ring"
    >
      <circle
        [attr.cx]="size() / 2" [attr.cy]="size() / 2" [attr.r]="r()"
        fill="none"
        [style.stroke]="light() ? 'rgb(var(--ink-rgb) / .1)' : 'rgba(248, 244, 234,.16)'"
        [attr.stroke-width]="stroke()"
      />
      <circle
        [attr.cx]="size() / 2" [attr.cy]="size() / 2" [attr.r]="r()"
        fill="none"
        [attr.stroke]="strokeColor()"
        [attr.stroke-width]="stroke()"
        stroke-linecap="round"
        [attr.stroke-dasharray]="circumference()"
        [attr.stroke-dashoffset]="dashOffset()"
      />
    </svg>
  `,
  styles: [`
    .ring { display: block; margin: 0 auto; transform: rotate(-90deg); }
    circle:last-child { transition: stroke-dashoffset 1s linear; }
  `],
})
export class Ring {
  readonly size = input.required<number>();
  readonly stroke = input.required<number>();
  /** `light` variant uses a light track on cream backgrounds. */
  readonly light = input(false);

  private readonly state = inject(PopspaceStateService);

  protected readonly r = computed(() => (this.size() - this.stroke()) / 2);
  protected readonly circumference = computed(() => 2 * Math.PI * this.r());
  protected readonly frac = computed(() => Math.max(0, Math.min(1, this.state.secs() / this.state.total())));
  protected readonly dashOffset = computed(() => this.circumference() * (1 - this.frac()));
  protected readonly strokeColor = computed(() =>
    this.frac() < 0.06 ? '#FF4A17' : this.state.accent());
}
