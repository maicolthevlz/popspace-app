/**
 * POP SPLIT — imagen para compartir el resumen de cuentas (PNG 1080×1350).
 *
 * Se dibuja en el teléfono con Canvas a partir de la proyección que el servidor
 * ya autorizó; no sube nada. La persona decide si la comparte o la guarda.
 */
import { formatMoney } from '../../core/money/money';
import type { SplitView } from './split-model';

const W = 1080;
const H = 1350;
const EMERALD = '#0F7A55';
const CREAM = '#F6F0E2';
const INK = '#14221B';

export async function renderSummaryPng(view: SplitView, spaceTitle: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');
  await document.fonts?.ready;

  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = EMERALD;
  ctx.fillRect(0, 0, W, 330);

  ctx.fillStyle = '#CDEBDD';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('POP SPLIT · CUENTAS CLARAS', 72, 110);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 68px Georgia, serif';
  wrap(ctx, spaceTitle, 72, 200, W - 144, 76, 2);

  let y = 420;
  for (const s of view.summary) {
    if (y > H - 260) break;
    ctx.fillStyle = INK;
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillText(`${s.currency} · total del grupo`, 72, y);
    ctx.font = '600 64px Georgia, serif';
    ctx.fillText(formatMoney(s.total_minor, s.currency), 72, y + 72);
    y += 130;
    if (!s.transfers.length) {
      ctx.font = '500 34px system-ui, sans-serif';
      ctx.fillStyle = EMERALD;
      ctx.fillText('Todo saldado.', 72, y);
      y += 70;
      continue;
    }
    for (const t of s.transfers) {
      if (y > H - 200) break;
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, 60, y - 48, W - 120, 84, 22);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = '600 34px system-ui, sans-serif';
      ctx.fillText(`${t.from_name} → ${t.to_name}`, 92, y + 6, W - 520);
      ctx.textAlign = 'right';
      ctx.fillStyle = EMERALD;
      ctx.font = '700 36px system-ui, sans-serif';
      ctx.fillText(formatMoney(t.amount_minor, s.currency), W - 92, y + 6);
      ctx.textAlign = 'left';
      y += 102;
    }
    y += 40;
  }

  ctx.fillStyle = '#5B6B62';
  ctx.font = '500 26px system-ui, sans-serif';
  ctx.fillText('POP Split organiza las cuentas. No mueve dinero.', 72, H - 90);
  ctx.fillText(new Date().toLocaleDateString('es-CO', { dateStyle: 'long' }), 72, H - 52);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png_failed'))), 'image/png'),
  );
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines: number): void {
  const words = text.split(/\s+/);
  let line = '';
  let row = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > max && line) {
      ctx.fillText(line, x, y + row * lh);
      line = word;
      if (++row >= lines) return;
    } else line = test;
  }
  if (line && row < lines) ctx.fillText(line, x, y + row * lh);
}

export { shareOrDownload } from '../../core/ui/share-file';
