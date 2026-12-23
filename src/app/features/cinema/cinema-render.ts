/**
 * POP CINEMA — dibuja un fotograma. La vista previa y la exportación llaman a la
 * MISMA función con el mismo `t`, así que lo que se ve es lo que se guarda.
 */
import { coverCrop } from '../memories/memories-model';
import {
  type CinemaView,
  type Frame,
  type Project,
  type Scene,
  type Slot,
  type Style,
  ease,
  frameAt,
  kenBurns,
} from './cinema-model';

export type Media = ImageBitmap | HTMLVideoElement;

interface Theme {
  bg: string;
  ink: string;
  accent: string;
  /** Familia de los títulos. */
  display: string;
  italic: boolean;
  upper: boolean;
  bars: boolean;
  grain: number;
  tint: string | null;
}

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Bricolage Grotesque", system-ui, sans-serif';

export const THEMES: Record<Style, Theme> = {
  adventure: { bg: '#0B0A09', ink: '#F3EBDD', accent: '#F2B544', display: SANS, italic: false, upper: true, bars: false, grain: 0, tint: null },
  story: { bg: '#F3EBDD', ink: '#1A1512', accent: '#B8452E', display: SERIF, italic: true, upper: false, bars: false, grain: 0, tint: null },
  party: { bg: '#0B0A09', ink: '#FFFFFF', accent: '#F2B544', display: SANS, italic: false, upper: true, bars: false, grain: 0, tint: null },
  documentary: { bg: '#121110', ink: '#EDE6D8', accent: '#F2B544', display: SANS, italic: false, upper: false, bars: true, grain: 0.05, tint: null },
  nostalgia: { bg: '#1C140D', ink: '#F6E7C8', accent: '#E0A35A', display: SERIF, italic: true, upper: false, bars: false, grain: 0.09, tint: 'rgba(224,163,90,0.14)' },
  last_moment: { bg: '#0B0A09', ink: '#F3EBDD', accent: '#F2B544', display: SERIF, italic: false, upper: false, bars: true, grain: 0.04, tint: null },
};

export interface RenderInput {
  project: Pick<Project, 'style' | 'title'>;
  view: Pick<CinemaView, 'cards' | 'places' | 'stats' | 'members' | 'space_title'>;
  slots: Slot[];
  media: Map<string, Media>;
}

let grainTile: HTMLCanvasElement | null = null;
function grain(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const img = g.createImageData(128, 128);
  // Ruido fijo (semilla constante): el mismo grano en la vista previa y en la exportación.
  let seed = 7;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = seed % 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

export function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, input: RenderInput): Frame | null {
  const theme = THEMES[input.project.style];
  const frame = frameAt(input.slots, t);
  ctx.save();
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);
  if (!frame) {
    ctx.restore();
    return null;
  }
  const slot = input.slots[frame.index];
  if (frame.enter < 1) {
    // La escena anterior se queda en su último instante mientras entra la nueva.
    drawScene(ctx, w, h, input.slots[frame.index - 1].scene, 1, theme, input);
    const p = ease(frame.enter);
    ctx.save();
    switch (slot.scene.transition) {
      case 'fade':
        ctx.globalAlpha = p;
        break;
      case 'slide':
        ctx.translate(Math.round((1 - p) * w), 0);
        break;
      case 'zoom': {
        const s = 1.25 - 0.25 * p;
        ctx.globalAlpha = p;
        ctx.translate(w / 2, h / 2);
        ctx.scale(s, s);
        ctx.translate(-w / 2, -h / 2);
        break;
      }
    }
    drawScene(ctx, w, h, slot.scene, frame.local, theme, input);
    ctx.restore();
  } else {
    drawScene(ctx, w, h, slot.scene, frame.local, theme, input);
  }
  finish(ctx, w, h, theme);
  ctx.restore();
  return frame;
}

function finish(ctx: CanvasRenderingContext2D, w: number, h: number, theme: Theme): void {
  if (theme.tint) {
    ctx.fillStyle = theme.tint;
    ctx.fillRect(0, 0, w, h);
  }
  if (theme.grain) {
    ctx.save();
    ctx.globalAlpha = theme.grain;
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = ctx.createPattern(grain(), 'repeat')!;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (theme.bars) {
    // Barras de cine: la imagen útil queda en 2,39:1 cuando el formato es apaisado.
    const bar = w > h ? Math.max(0, Math.round((h - w / 2.39) / 2)) : Math.round(h * 0.06);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  }
}

function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number, s: Scene, local: number, theme: Theme, input: RenderInput): void {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);
  const u = Math.min(w, h) / 100; // unidad: 1 % del lado corto
  switch (s.kind) {
    case 'title':
      return titleCard(ctx, w, h, u, s, local, theme, input);
    case 'photo':
    case 'video':
      return mediaShot(ctx, w, h, u, s, local, theme, input);
    case 'text':
      return words(ctx, w, h, u, s, local, theme);
    case 'stats':
      return numbers(ctx, w, h, u, s, local, theme, input);
    case 'places':
      return route(ctx, w, h, u, s, local, theme, input);
    case 'credits':
      return credits(ctx, w, h, u, s, local, theme, input);
  }
}

function font(theme: Theme, size: number, weight = 700, display = true): string {
  const fam = display ? theme.display : SANS;
  return `${display && theme.italic ? 'italic ' : ''}${weight} ${Math.round(size)}px ${fam}`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines = 4): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > max && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
  }
  if (out.length > maxLines) {
    const kept = out.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, '') + '…';
    return kept;
  }
  return out;
}

function fadeIn(local: number, from = 0, span = 0.2): number {
  return ease((local - from) / span);
}

function titleCard(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, s: Scene, local: number, theme: Theme, input: RenderInput): void {
  const cover = input.view.cards.find((c) => c.media === 'photo' && input.media.has(c.id));
  if (cover) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    drawCover(ctx, input.media.get(cover.id)!, 0, 0, w, h, kenBurns('in', local));
    ctx.restore();
    const g = ctx.createLinearGradient(0, h * 0.35, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, theme.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  const pad = u * 8;
  const raw = s.title || input.view.space_title;
  const title = theme.upper ? raw.toUpperCase() : raw;
  let size = u * (w > h ? 11 : 15);
  ctx.font = font(theme, size, 800);
  let lines = wrap(ctx, title, w - 2 * pad, 3);
  while (lines.length > 2 && size > u * 7) {
    size *= 0.9;
    ctx.font = font(theme, size, 800);
    lines = wrap(ctx, title, w - 2 * pad, 3);
  }
  const a = fadeIn(local, 0.05, 0.25);
  ctx.globalAlpha = a;
  ctx.fillStyle = theme.accent;
  ctx.font = font(theme, u * 2.6, 700, false);
  ctx.textBaseline = 'alphabetic';
  const baseY = h - pad - (lines.length - 1) * size * 0.98;
  ctx.fillText('POP CINEMA PRESENTA', pad, baseY - size * 1.1);
  ctx.fillStyle = theme.ink;
  ctx.font = font(theme, size, 800);
  lines.forEach((line, i) => ctx.fillText(line, pad, baseY + i * size * 0.98 + (1 - a) * u * 3));
  if (s.text) {
    ctx.globalAlpha = fadeIn(local, 0.3, 0.25);
    ctx.font = font(theme, u * 3.4, 500, false);
    ctx.fillStyle = theme.ink;
    ctx.fillText(s.text, pad, h - pad * 0.55);
  }
  ctx.globalAlpha = 1;
}

function drawCover(ctx: CanvasRenderingContext2D, m: Media, x: number, y: number, rw: number, rh: number, cam: { scale: number; dx: number; dy: number }): void {
  const iw = m instanceof HTMLVideoElement ? m.videoWidth : m.width;
  const ih = m instanceof HTMLVideoElement ? m.videoHeight : m.height;
  if (!iw || !ih) return;
  // Encuadre «cover» y, dentro de él, la cámara: acercar recorta, desplazar mueve el recorte.
  const base = coverCrop(iw, ih, rw, rh);
  const sw = base.sw / cam.scale;
  const sh = base.sh / cam.scale;
  const sx = Math.min(iw - sw, Math.max(0, (iw - sw) / 2 - cam.dx * sw));
  const sy = Math.min(ih - sh, Math.max(0, (ih - sh) / 2 - cam.dy * sh));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(m, sx, sy, sw, sh, x, y, rw, rh);
}

function mediaShot(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, s: Scene, local: number, theme: Theme, input: RenderInput): void {
  const m = s.card_id ? input.media.get(s.card_id) : undefined;
  if (m) drawCover(ctx, m, 0, 0, w, h, s.kind === 'video' ? kenBurns('still', 0) : kenBurns(s.motion, local));
  else {
    ctx.fillStyle = theme.ink;
    ctx.globalAlpha = 0.08;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  if (!s.title && !s.text) return;
  const pad = u * 7;
  const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, h * 0.5, w, h * 0.5);
  ctx.globalAlpha = fadeIn(local, 0.1, 0.2);
  ctx.textBaseline = 'alphabetic';
  let y = h - pad - (theme.bars && w <= h ? h * 0.06 : 0);
  if (s.text) {
    ctx.font = font(theme, u * 3.2, 500, false);
    const lines = wrap(ctx, s.text, w - 2 * pad, 3);
    ctx.fillStyle = '#F3EBDD';
    for (let i = lines.length - 1; i >= 0; i--) {
      ctx.fillText(lines[i], pad, y);
      y -= u * 4.2;
    }
    y -= u * 1.5;
  }
  if (s.title) {
    ctx.font = font(theme, u * 6.2, 700);
    ctx.fillStyle = '#FFFFFF';
    const lines = wrap(ctx, s.title, w - 2 * pad, 2);
    for (let i = lines.length - 1; i >= 0; i--) {
      ctx.fillText(lines[i], pad, y);
      y -= u * 6.8;
    }
  }
  ctx.globalAlpha = 1;
}

function words(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, s: Scene, local: number, theme: Theme): void {
  const pad = u * 9;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.ink;
  const body = s.text || s.title;
  ctx.font = font(theme, u * 7, 600);
  const lines = wrap(ctx, body, w - 2 * pad, 6);
  const lh = u * 8.4;
  const top = h / 2 - ((lines.length - 1) * lh) / 2 + (s.text && s.title ? u * 4 : 0);
  ctx.globalAlpha = fadeIn(local, 0.05, 0.25);
  lines.forEach((line, i) => ctx.fillText(line, w / 2, top + i * lh));
  if (s.text && s.title) {
    ctx.fillStyle = theme.accent;
    ctx.font = font(theme, u * 2.8, 700, false);
    ctx.fillText(s.title.toUpperCase(), w / 2, top - u * 9);
  }
  ctx.textAlign = 'start';
  ctx.globalAlpha = 1;
}

function numbers(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, s: Scene, local: number, theme: Theme, input: RenderInput): void {
  const values = s.stats.map((k) => input.view.stats.find((x) => x.key === k)).filter((x): x is NonNullable<typeof x> => !!x);
  const pad = u * 8;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.accent;
  ctx.font = font(theme, u * 2.8, 700, false);
  const rowH = Math.min(u * 16, (h - 2 * pad - u * 8) / Math.max(1, values.length));
  let y = h / 2 - (values.length * rowH) / 2 + rowH * 0.8;
  ctx.fillText((s.title || 'En cifras').toUpperCase(), pad, y - rowH * 0.9);
  values.forEach((v, i) => {
    const p = ease((local - 0.08 * i) / 0.5);
    ctx.globalAlpha = Math.min(1, p * 1.5);
    ctx.fillStyle = theme.ink;
    ctx.font = font(theme, rowH * 0.62, 800);
    const n = Math.round(v.value * p).toLocaleString('es-CO');
    ctx.fillText(n, pad, y);
    const nw = ctx.measureText(n).width;
    ctx.font = font(theme, rowH * 0.22, 500, false);
    ctx.fillText(v.label, pad + nw + u * 2.5, y);
    y += rowH;
  });
  ctx.globalAlpha = 1;
}

function route(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, s: Scene, local: number, theme: Theme, input: RenderInput): void {
  const list = s.place_ids.map((id) => input.view.places.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const pad = u * 8;
  const geo = list.filter((p) => p.lat !== null && p.lng !== null);
  const wide = w > h;
  // Mapa abstracto: los puntos reales, normalizados, unidos por el orden del recorrido.
  const box = wide ? { x: w * 0.5, y: pad, w: w * 0.5 - pad, h: h - 2 * pad } : { x: pad, y: pad * 1.6, w: w - 2 * pad, h: h * 0.42 };
  if (geo.length) {
    const lats = geo.map((p) => p.lat!);
    const lngs = geo.map((p) => p.lng!);
    const [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
    const span = Math.max(la1 - la0, lo1 - lo0, 1e-4);
    const pt = (p: (typeof geo)[number]) => ({
      x: box.x + box.w / 2 + ((p.lng! - (lo0 + lo1) / 2) / span) * box.w * 0.8,
      y: box.y + box.h / 2 - ((p.lat! - (la0 + la1) / 2) / span) * box.h * 0.8,
    });
    const pts = geo.map(pt);
    const shown = Math.max(1, Math.ceil(ease(local / 0.7) * pts.length));
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = u * 0.5;
    ctx.setLineDash([u * 1.4, u * 1.2]);
    ctx.beginPath();
    pts.slice(0, shown).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    pts.slice(0, shown).forEach((p) => {
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(p.x, p.y, u * 1.6, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.fillStyle = theme.accent;
  ctx.font = font(theme, u * 2.8, 700, false);
  ctx.textBaseline = 'alphabetic';
  const top = wide ? pad + u * 4 : box.y + box.h + u * 9;
  ctx.fillText((s.title || 'El recorrido').toUpperCase(), pad, top);
  ctx.font = font(theme, u * 5, 700);
  list.forEach((p, i) => {
    ctx.globalAlpha = fadeIn(local, 0.1 + i * 0.06, 0.2);
    ctx.fillStyle = theme.ink;
    ctx.fillText(`${i + 1}. ${p.name}`, pad, top + u * 7 + i * u * 6.4, wide ? w * 0.45 - pad : w - 2 * pad);
  });
  ctx.globalAlpha = 1;
}

function credits(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, s: Scene, local: number, theme: Theme, input: RenderInput): void {
  const names = input.view.members.map((m) => m.name);
  const lh = u * 6.4;
  const block = (names.length + 4) * lh;
  // Los créditos suben de abajo arriba a lo largo de la escena.
  const y0 = h + u * 4 - (block + h * 0.6) * ease(local) + h * 0.1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.accent;
  ctx.font = font(theme, u * 2.8, 700, false);
  ctx.fillText((s.title || 'Con').toUpperCase(), w / 2, y0);
  ctx.fillStyle = theme.ink;
  ctx.font = font(theme, u * 5, 600);
  names.forEach((n, i) => ctx.fillText(n, w / 2, y0 + (i + 1.4) * lh));
  ctx.fillStyle = theme.accent;
  ctx.font = font(theme, u * 2.6, 700, false);
  ctx.fillText(input.project.title.toUpperCase(), w / 2, y0 + (names.length + 3) * lh);
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = theme.ink;
  ctx.fillText('Hecha con POP CINEMA', w / 2, y0 + (names.length + 3.8) * lh);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';
}

// ──────────────────────────────── cartel ────────────────────────────────

/** Cartel de la película (2000×3000), con la foto más querida y los créditos de verdad. */
export async function drawPoster(canvas: HTMLCanvasElement, input: RenderInput & { date: string }): Promise<void> {
  const w = 2000;
  const h = 3000;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  await document.fonts?.ready;
  const theme = THEMES[input.project.style];
  const u = w / 100;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);
  const hero = [...input.view.cards].filter((c) => c.media === 'photo' && input.media.has(c.id)).sort((a, b) => b.score - a.score)[0];
  if (hero) {
    drawCover(ctx, input.media.get(hero.id)!, 0, 0, w, h * 0.72, kenBurns('still', 0));
    const g = ctx.createLinearGradient(0, h * 0.4, 0, h * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, theme.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.4, w, h * 0.33);
  }
  const pad = u * 7;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.accent;
  ctx.font = font(theme, u * 2.4, 700, false);
  ctx.fillText(`POP CINEMA PRESENTA · ${input.view.space_title.toUpperCase()}`, pad, h * 0.62, w - 2 * pad);
  const title = theme.upper ? input.project.title.toUpperCase() : input.project.title;
  let size = u * 13;
  ctx.font = font(theme, size, 800);
  let lines = wrap(ctx, title, w - 2 * pad, 3);
  while (lines.length > 2 && size > u * 7) {
    size *= 0.9;
    ctx.font = font(theme, size, 800);
    lines = wrap(ctx, title, w - 2 * pad, 3);
  }
  ctx.fillStyle = theme.ink;
  lines.forEach((l, i) => ctx.fillText(l, pad, h * 0.62 + size * (i + 1)));
  // Bloque de créditos estilo cartel: nombres reales, en mayúsculas estrechas.
  const names = input.view.members.map((m) => m.name.toUpperCase()).join('  ·  ');
  ctx.font = `600 ${Math.round(u * 2.1)}px ${SANS}`;
  ctx.globalAlpha = 0.85;
  const credit = wrap(ctx, `CON  ${names}`, w - 2 * pad, 4);
  credit.forEach((l, i) => ctx.fillText(l, pad, h - pad - u * 4 - (credit.length - 1 - i) * u * 3));
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(pad, h - pad - u * 1.6, u * 10, u * 0.4);
  ctx.fillStyle = theme.ink;
  ctx.font = `500 ${Math.round(u * 1.9)}px ${SANS}`;
  ctx.fillText(input.date, pad + u * 12, h - pad - u * 1);
}
