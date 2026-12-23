/**
 * Cover header — the photographic opening shared by People & Presence,
 * Host Center and Goodbye Experience in the nov-2026 references.
 *
 * Always the same anatomy: a full-bleed photo, round translucent controls
 * floating over it, and the space identity set in the handwritten face at the
 * bottom-left. Built once so the three screens cannot drift apart.
 */

import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Photo } from './photo';
import { PopIcon } from './pop-icon';

@Component({
  selector: 'app-cover',
  imports: [Photo, PopIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="cv" [class.cv--short]="short()">
      <app-photo class="cv-photo" frame="bleed" [ratio]="short() ? '16 / 9' : '4 / 3'"
                 [src]="photo()" [alt]="title()" />
      <div class="cv-veil"></div>

      <div class="cv-bar">
        <button class="cv-round" aria-label="Volver" (click)="back.emit()">
          <app-pop-icon name="arrowLeft" [size]="19" />
        </button>
        <span class="cv-bar-right">
          @if (showShare()) {
            <button class="cv-round" aria-label="Compartir" (click)="share.emit()">
              <app-pop-icon name="share" [size]="18" />
            </button>
          }
          <button class="cv-round" aria-label="Más opciones" (click)="menu.emit()">
            <app-pop-icon name="more" [size]="19" />
          </button>
        </span>
      </div>

      @if (showId()) {
        <div class="cv-id" [style.bottom.px]="bottomInset()">
          <h1 class="hand-title">
            @if (title().startsWith('Viaje a ')) { <span class="cv-title-line">Viaje a</span><span class="cv-title-line">{{ title().slice(8) }} {{ emoji() }}</span> }
            @else { {{ title() }} {{ emoji() }} }
          </h1>
          <p class="cv-sub">{{ subtitle() }}</p>
        </div>
      }
    </header>
  `,
  styles: `
    .cv { position: relative; display: block; }
    .cv-photo { display: block; width: 100%; }
    .cv-veil {
      position: absolute; inset: 0;
      background: linear-gradient(
        180deg,
        rgba(23, 21, 18, .42) 0%,
        rgba(23, 21, 18, .06) 34%,
        rgba(23, 21, 18, .52) 82%,
        rgba(23, 21, 18, .7) 100%);
    }
    .cv-bar {
      position: absolute;
      top: 12px; left: 14px; right: 14px;
      display: flex; align-items: center; justify-content: space-between;
    }
    .cv-bar-right { display: flex; gap: 8px; }
    .cv-round {
      width: 38px; height: 38px;
      border-radius: 50%;
      /* Vidrio sobre la foto: el disco toma luz de lo que tiene debajo. */
      background: rgba(255, 255, 255, .86);
      backdrop-filter: blur(10px) saturate(1.3);
      -webkit-backdrop-filter: blur(10px) saturate(1.3);
      color: var(--ink-fixed);
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 10px rgba(23, 21, 18, .22);
      transition: transform var(--t-press) var(--spring), background var(--t-soft) ease;

      &:active { transform: scale(.9); }
      &:focus-visible { outline: 2px solid #FFF; outline-offset: 2px; }
    }
    @media (hover: hover) {
      .cv-round:hover { background: #FFF; }
    }
    .cv-id {
      position: absolute;
      left: 18px; right: 18px; bottom: 16px;
    }
    .cv-sub {
      margin: 4px 0 0;
      font-family: var(--font-body);
      font-size: 13px;
      color: rgba(255, 255, 255, .88);
      text-shadow: 0 1px 8px rgba(0, 0, 0, .4);
    }
    .cv-title-line { display: block; font-size: 48px; line-height: .98; }
  `,
})
export class Cover {
  readonly photo = input.required<string>();
  readonly title = input('');
  readonly emoji = input('');
  readonly subtitle = input('');
  /** 16:9 instead of 4:3 — for screens that need the content higher up. */
  readonly short = input(false);
  readonly bottomInset = input(16);
  readonly showShare = input(false);
  /**
   * Host Center sets this false: there the identity sits BELOW the cover on
   * cream, because the host's portrait rides the photo's bottom edge and would
   * collide with the title.
   */
  readonly showId = input(true);

  readonly back = output<void>();
  readonly menu = output<void>();
  readonly share = output<void>();
}
