/**
 * Doodle — adornos dibujados a mano del lenguaje editorial POPSPACE
 * (Master Visual §6.4 / Bloque 001). Tinta + naranja de marca siempre,
 * `aria-hidden` (decoración, no contenido). Regla editorial: NUNCA repetir
 * varios doodles en la misma pantalla — delimitan jerarquía, no rellenan.
 */
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

export type DoodleKind = 'underline' | 'arrow' | 'burst' | 'spark' | 'sun' | 'heart' | 'stamp';

const INK = '#171512';
const ORANGE = '#FF4A17';

const ART: Record<DoodleKind, { vb: string; body: string; w: number; h: number }> = {
  // Subrayado de marcador irregular (bajo títulos de sección).
  underline: {
    vb: '0 0 120 22', w: 120, h: 22,
    body: `<path d="M4 13c18-7 38-9 66-7.5C86 6.6 102 7.5 116 10" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>
           <path d="M14 18.5c22-5.5 48-7 82-4.5" stroke="${ORANGE}" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".85"/>`,
  },
  // Flecha curva a mano (señala fichas, CTA o el recibo).
  arrow: {
    vb: '0 0 110 78', w: 110, h: 78,
    body: `<path d="M10 70C34 64 66 46 88 18" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
           <path d="M74 16l16-2-3 16" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
           <circle cx="14" cy="70" r="2.6" fill="${ORANGE}"/>`,
  },
  // Explosión de líneas cortas (quick drop, estados de celebración).
  burst: {
    vb: '0 0 64 64', w: 64, h: 64,
    body: `<g stroke="${ORANGE}" stroke-width="3.4" stroke-linecap="round">
             <path d="M32 4v10"/><path d="M32 50v10"/><path d="M4 32h10"/><path d="M50 32h10"/>
             <path d="M11 11l7 7"/><path d="M46 46l7 7"/><path d="M53 11l-7 7"/><path d="M18 46l-7 7"/>
           </g>
           <circle cx="32" cy="32" r="3.4" fill="${INK}"/>`,
  },
  // Chispa de 4 puntas + 2 motas (la firma POPSPACE junto al logo/títulos).
  spark: {
    vb: '0 0 48 48', w: 48, h: 48,
    body: `<path d="M24 4l3.4 13.9L41.3 21.3 27.4 24.7 24 38.6 20.6 24.7 6.7 21.3 20.6 17.9z"
             stroke="${INK}" stroke-width="2.8" fill="none" stroke-linejoin="round"/>
           <circle cx="40" cy="38" r="2.6" fill="${ORANGE}"/>
           <circle cx="9" cy="12" r="2" fill="${ORANGE}" opacity=".65"/>`,
  },
  // Sol torcido de la identidad (hero de momentos / despedida).
  sun: {
    vb: '0 0 56 56', w: 56, h: 56,
    body: `<circle cx="28" cy="30" r="10" stroke="${INK}" stroke-width="3" fill="none"/>
           <g stroke="${ORANGE}" stroke-width="3" stroke-linecap="round">
             <path d="M28 8v7"/><path d="M28 45v7" opacity=".8"/><path d="M6 30h7"/><path d="M43 30h7"/>
             <path d="M12 14l4.8 4.8"/><path d="M39.2 41.2L44 46" opacity=".8"/>
           </g>
           <circle cx="48" cy="10" r="2.4" fill="${INK}"/>`,
  },
  // Corazón torpe (momentos guardados entre amigos).
  heart: {
    vb: '0 0 52 48', w: 52, h: 48,
    body: `<path d="M26 42S8 32 8 20.6C8 15 12.6 10.6 18.2 10.6c3.6 0 6.6 1.8 7.8 4.6 1.2-2.8 4.2-4.6 7.8-4.6C39.4 10.6 44 15 44 20.6 44 32 26 42 26 42z"
             stroke="${INK}" stroke-width="3" fill="none" stroke-linejoin="round"/>
           <path d="M14 17.5c1-2.4 2.8-3.9 5.2-4.4" stroke="${ORANGE}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
  },
  // Sello temporal de la casa (recap / estados con fechas veraces).
  stamp: {
    vb: '0 0 64 64', w: 64, h: 64,
    body: `<g stroke="${INK}" fill="none" stroke-linecap="round">
             <circle cx="32" cy="32" r="26" stroke-width="2.6" stroke-dasharray="4 7"/>
             <circle cx="32" cy="32" r="16.5" stroke-width="2.2" stroke-dasharray="3 6" opacity=".7"/>
             <path d="M32 22.5l2.6 6.6 6.9 2.9-6.9 2.9-2.6 6.6-2.6-6.6-6.9-2.9 6.9-2.9z" stroke-width="2.4" stroke-linejoin="round"/>
           </g>
           <circle cx="54" cy="11" r="2.8" fill="${ORANGE}"/>
           <circle cx="10" cy="52" r="2.2" fill="${ORANGE}" opacity=".65"/>`,
  },
};

@Component({
  selector: 'app-doodle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="doodle" aria-hidden="true">
      <svg [attr.width]="art().w" [attr.height]="art().h" [attr.viewBox]="art().vb"
           [innerHTML]="art().body"></svg>
    </span>
  `,
  styles: [':host { display: inline-flex; line-height: 0; }'],
})
export class Doodle {
  readonly kind = input.required<DoodleKind>();
  /** Factor de escala (por defecto 1 = tamaño editorial natural). */
  readonly scale = input<number>(1);
  private readonly sanitizer = inject(DomSanitizer);
  /** Estático: el art es fijo (sin input dinámico) → trust una vez. */
  private readonly trusted = new Map<DoodleKind, SafeHtml>();

  protected readonly art = (): { vb: string; body: SafeHtml; w: number; h: number } => {
    const src = ART[this.kind()];
    let body = this.trusted.get(this.kind());
    if (!body) {
      body = this.sanitizer.bypassSecurityTrustHtml(src.body);
      this.trusted.set(this.kind(), body);
    }
    return {
      vb: src.vb,
      body,
      w: Math.round(src.w * this.scale()),
      h: Math.round(src.h * this.scale()),
    };
  };
}
