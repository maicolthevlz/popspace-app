/**
 * Ghost — ilustración única para los estados honestos de no-disponibilidad.
 * Fundación artística (Bloque 001): el emoji solitario ahora es un
 * pictograma de la familia POPSPACE (mismo ink, mismo trazo redondo)
 * dentro de la órbita punteada + chispas naranja. Emojis sin pictograma
 * siguen pintándose como texto (compatibilidad total). `aria-hidden`
 * siempre: el texto del estado es el contenido real.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { POP_PATHS, type PopIconName } from './pop-icon';

/** Emoji de dominio → pictograma de la casa (claves sin VS16). */
const PICTO: Record<string, PopIconName> = {
  '📊': 'poll',
  '✅': 'check',
  '🗳': 'vote',
  '📸': 'camera',
  '🙋': 'hand',
  '📝': 'note',
  '🔗': 'link',
  '📍': 'pin',
  '⏰': 'clock',
  '💬': 'chat',
  '🔔': 'bell',
  '👥': 'users',
  '👑': 'crown',
  '🖼': 'image',
  '🗂': 'albums',
  '🗺': 'map',
  '⏳': 'hourglass',
  '♡': 'heart',
  '♥': 'heart',
  '🚪': 'exit',
  '🔒': 'lock',
  '📢': 'megaphone',
  '📣': 'megaphone',
  '⚠': 'bell',
};

@Component({
  selector: 'app-ghost',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="ghost" aria-hidden="true">
      <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 96 96">
        <circle cx="48" cy="48" r="42" fill="#FFFFFF"
                stroke="rgba(23, 21, 18, .30)" stroke-width="1.8"
                stroke-dasharray="1 8" stroke-linecap="round"/>
        <circle cx="22" cy="27" r="2.8" fill="#FF4A17" opacity=".55"/>
        <circle cx="75" cy="69" r="2.2" fill="#FF4A17" opacity=".35"/>
        @if (picto(); as paths) {
          <g transform="translate(19.2 19.2) scale(2.4)" fill="none"
             stroke="#171512" stroke-width="2" stroke-linecap="round"
             stroke-linejoin="round" opacity=".92">
            @for (d of paths; track $index) {
              <path [attr.d]="d"/>
            }
          </g>
        } @else {
          <text x="48" y="59" text-anchor="middle" font-size="30">{{ icon() }}</text>
        }
      </svg>
    </span>
  `,
  styles: [':host { display: inline-flex; line-height: 0; }'],
})
export class Ghost {
  readonly icon = input.required<string>();
  readonly size = input<number>(44);

  protected readonly picto = (): string[] | null => {
    const paths = PICTO[this.icon().replace(/\uFE0F/g, '')];
    return paths ? (POP_PATHS[paths] ?? null) : null;
  };
}
