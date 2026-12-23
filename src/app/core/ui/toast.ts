/**
 * Toast pill — port of the prototype toast block, driven by UiService.
 */

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { UiService } from '../services/ui.service';

@Component({
  selector: 'popspace-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ui.toast()) {
      <div class="toast-layer">
        <div class="toast" role="status" aria-live="polite">{{ ui.toast() }}</div>
      </div>
    }
  `,
  styles: [`
    .toast-layer {
      position: fixed; left: 0; right: 0;
      bottom: calc(96px + var(--safe-bottom, 0px));
      display: flex; justify-content: center; z-index: var(--z-toast, 60);
      pointer-events: none; padding: 0 var(--gutter, 20px);
    }
    /* Misma voz que el resto del producto: frase normal, tipografía de
       cuerpo y tamaño legible (antes: mono 11.5px en mayúsculas). */
    .toast {
      max-width: 420px;
      background: var(--surface-inverse); color: var(--on-dark-cream);
      border-radius: 100px; padding: 12px 20px;
      font-family: var(--font-body); font-size: var(--fs-caption);
      line-height: 1.35; text-align: center;
      animation: popIn .3s var(--spring, cubic-bezier(.2,.9,.3,1.3)) both;
      box-shadow: 0 12px 30px rgba(0,0,0,.3);
    }
  `],
})
export class Toast {
  protected readonly ui = inject(UiService);
}
