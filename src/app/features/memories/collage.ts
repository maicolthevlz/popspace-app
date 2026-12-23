/**
 * POP MEMORIES — Collage Studio. Dibuja en el teléfono, a alta resolución, con
 * fotos que el espacio ya autorizó a esta persona. No sube nada: la persona
 * decide si comparte o guarda el PNG o el JPG.
 */
import { type CollageFormat, COLLAGE_SIZE, collageLayout, coverCrop } from './memories-model';

export type CollageTheme = 'papel' | 'miel' | 'noche';

const THEMES: Record<CollageTheme, { bg: string; ink: string; accent: string }> = {
  papel: { bg: '#F7EEDC', ink: '#3A2418', accent: '#A94730' },
  miel: { bg: '#E7A04B', ink: '#2B1709', accent: '#FFF4E0' },
  noche: { bg: '#1C1410', ink: '#F7EEDC', accent: '#E7A04B' },
};

export interface CollageInput {
  images: ImageBitmap[];
  format: CollageFormat;
  variant: number;
  theme: CollageTheme;
  title: string;
  subtitle: string;
  /** 1 = tamaño final (2160 px de ancho); menos para la vista previa. */
  scale?: number;
}

export async function drawCollage(canvas: HTMLCanvasElement, input: CollageInput): Promise<void> {
  const scale = input.scale ?? 1;
  const size = COLLAGE_SIZE[input.format];
  const w = Math.round(size.w * scale);
  const h = Math.round(size.h * scale);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');
  await document.fonts?.ready;
  const theme = THEMES[input.theme];
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);

  const rects = collageLayout(input.images.length, w, h, input.variant);
  const radius = Math.round(w * 0.012);
  rects.forEach((r, i) => {
    const img = input.images[i];
    const crop = coverCrop(img.width, img.height, r.w, r.h);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, r.x, r.y, r.w, r.h);
    ctx.restore();
  });

  // Banda inferior: título en serif editorial y una línea de acento.
  const margin = Math.round(w * 0.05);
  const bandTop = h - Math.round(h * 0.12) - margin + Math.round(w * 0.02);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(margin, bandTop, Math.round(w * 0.08), Math.max(2, Math.round(w * 0.004)));
  ctx.fillStyle = theme.ink;
  ctx.textBaseline = 'top';
  const titleSize = Math.round(w * 0.052);
  ctx.font = `600 ${titleSize}px Georgia, "Times New Roman", serif`;
  ctx.fillText(fit(ctx, input.title, w - 2 * margin), margin, bandTop + Math.round(w * 0.02));
  ctx.font = `500 ${Math.round(w * 0.024)}px system-ui, sans-serif`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(fit(ctx, input.subtitle, w - 2 * margin), margin, bandTop + Math.round(w * 0.02) + titleSize * 1.25);
  ctx.globalAlpha = 1;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(cut + '…').width > max) cut = cut.slice(0, -1);
  return cut.trimEnd() + '…';
}

export function canvasBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('export_failed'))), type, type === 'image/jpeg' ? 0.92 : undefined),
  );
}
