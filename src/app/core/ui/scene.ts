/**
 * Scene — ilustraciones editoriales propias de POPSPACE (Bloque 004 ·
 * Master Visual §7/§16). No son fotografías ni pretenden serlo: son arte
 * de la casa en paleta de marca (naranja de encendido, oro, tinta, crema)
 * para heros donde aún no existen assets fotográficos AUTORIZADOS.
 * Cuando lleguen fotos reales, la escena cede su sitio (input `kind`).
 * aria-hidden siempre: decoración, no contenido.
 */
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

export type SceneKind = 'sunset' | 'beach' | 'party';

const ORANGE = '#FF4A17';
const GOLD = '#F5C65B';
const GLOW = '#FFE7D9';
const INK = '#171512';
const CREAM = '#F8F4EA';

const ART: Record<SceneKind, { w: number; h: number; body: string }> = {
  // Atardecer cálido — el recuerdo que nadie olvida (Welcome / Cierre).
  sunset: {
    w: 400, h: 240,
    body: `
      <defs>
        <linearGradient id="sunset-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${GLOW}"/>
          <stop offset=".45" stop-color="${GOLD}"/>
          <stop offset="1" stop-color="${ORANGE}"/>
        </linearGradient>
      </defs>
      <rect width="400" height="180" fill="url(#sunset-sky)"/>
      <circle cx="318" cy="86" r="52" fill="${GLOW}" opacity=".55"/>
      <circle cx="318" cy="86" r="33" fill="${CREAM}"/>
      <path d="M294 54q14-12 28 0" stroke="${GLOW}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>
      <path d="M40 58q16-13 32 0q16 13 32 0" stroke="${CREAM}" stroke-width="3.6" fill="none" stroke-linecap="round" opacity=".75"/>
      <path d="M120 92q13-10 26 0" stroke="${CREAM}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>
      <path d="M84 32q4-7 -2-12q8 2 7 10z M88 46q-7-3 -13 1q7 3 13-1z" fill="${INK}" opacity=".5"/>
      <path d="M0 178 Q64 128 138 158 Q200 182 262 150 Q330 118 400 156 L400 240 L0 240 Z" fill="${INK}" opacity=".92"/>
      <path d="M0 202 Q90 168 190 190 Q290 212 400 186 L400 240 L0 240 Z" fill="${INK}"/>
      <path d="M52 148 l10 -7 M64 145 l4 8" stroke="${ORANGE}" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
    `,
  },
  // Mar al atardecer — el viaje en casa (galería / momentos futuros).
  beach: {
    w: 400, h: 240,
    body: `
      <defs>
        <linearGradient id="beach-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${GLOW}"/>
          <stop offset="1" stop-color="${GOLD}"/>
        </linearGradient>
        <linearGradient id="beach-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${ORANGE}"/>
          <stop offset="1" stop-color="${GOLD}"/>
        </linearGradient>
      </defs>
      <rect width="400" height="110" fill="url(#beach-sky)"/>
      <circle cx="96" cy="64" r="44" fill="${GLOW}" opacity=".6"/>
      <circle cx="96" cy="64" r="26" fill="${CREAM}"/>
      <path d="M0 104 Q100 88 200 100 Q300 112 400 98 L400 240 L0 240 Z" fill="url(#beach-sea)"/>
      <path d="M0 150 Q70 138 140 148 Q220 160 300 148 Q352 140 400 148" stroke="${CREAM}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>
      <path d="M0 182 Q80 170 160 180 Q250 192 330 180 Q370 174 400 180" stroke="${GLOW}" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".8"/>
      <path d="M0 216 Q90 206 180 214 Q280 224 400 212" stroke="${CREAM}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/>
      <path d="M62 46 q3-6 -2-10 q7 2 6 9z M66 60 q-6-2 -10 2 q6 3 10-2z" fill="${INK}" opacity=".55"/>
      <path d="M300 132 q22-16 44 0 l-8 24 q-16 8 -28 0 z" fill="${INK}" opacity=".9"/>
      <path d="M322 156 q0 22 12 30 l-34 0 q14-8 22-30 z" fill="${INK}" opacity=".75"/>
    `,
  },
  // Fiesta de luces — cumpleaños y celebración.
  party: {
    w: 400, h: 240,
    body: `
      <rect width="400" height="240" fill="${INK}"/>
      <path d="M-10 26 Q100 62 200 26 Q300 -10 410 30" stroke="${CREAM}" stroke-width="2.4" fill="none" opacity=".5"/>
      <g fill="${ORANGE}">
        <circle cx="52" cy="46" r="7"/><circle cx="142" cy="40" r="6" opacity=".85"/>
        <circle cx="238" cy="34" r="7"/><circle cx="330" cy="44" r="6" opacity=".85"/>
      </g>
      <g fill="${GOLD}">
        <circle cx="98" cy="52" r="4.4"/><circle cx="196" cy="46" r="4"/><circle cx="284" cy="40" r="4.4"/><circle cx="372" cy="52" r="4"/>
      </g>
      <path d="M24 150 l5 12 12 5 -12 5 -5 12 -5-12 -12-5 12-5z" fill="${GLOW}"/>
      <path d="M348 120 l4.4 10 10 4.4 -10 4.4 -4.4 10 -4.4-10 -10-4.4 10-4.4z" fill="${GLOW}" opacity=".85"/>
      <g fill="none" stroke-linecap="round">
        <circle cx="72" cy="200" r="5" stroke="${GOLD}" stroke-width="2.6"/>
        <circle cx="206" cy="180" r="5" stroke="${ORANGE}" stroke-width="2.6"/>
        <circle cx="310" cy="208" r="5" stroke="${GLOW}" stroke-width="2.6"/>
      </g>
      <g fill="${ORANGE}" opacity=".9">
        <rect x="120" y="116" width="9" height="9" rx="1.4" transform="rotate(24 124 120)"/>
        <rect x="250" y="140" width="9" height="9" rx="1.4" transform="rotate(-32 254 144)"/>
        <rect x="388" y="96" width="9" height="9" rx="1.4" transform="rotate(48 392 100)"/>
      </g>
      <g fill="${CREAM}" opacity=".65">
        <rect x="40" y="120" width="7" height="7" rx="1.2" transform="rotate(-14 43 123)"/>
        <rect x="172" y="96" width="7" height="7" rx="1.2" transform="rotate(38 175 99)"/>
        <rect x="300" y="70" width="7" height="7" rx="1.2" transform="rotate(-46 303 73)"/>
      </g>
    `,
  },
};

@Component({
  selector: 'app-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="art().w" [attr.height]="art().h"
      [attr.viewBox]="'0 0 ' + art().w + ' ' + art().h"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      [innerHTML]="art().body"
    ></svg>
  `,
  styles: [':host { display: block; line-height: 0; width: 100%; height: 100%; } :host svg { width: 100%; height: 100%; display: block; }'],
})
export class Scene {
  readonly kind = input<SceneKind>('sunset');
  private readonly sanitizer = inject(DomSanitizer);
  private readonly trusted = new Map<SceneKind, SafeHtml>();

  protected readonly art = (): { w: number; h: number; body: SafeHtml } => {
    const kind = this.kind();
    const src = ART[kind];
    let body = this.trusted.get(kind);
    if (!body) {
      body = this.sanitizer.bypassSecurityTrustHtml(src.body);
      this.trusted.set(kind, body);
    }
    return { w: src.w, h: src.h, body };
  };
}
