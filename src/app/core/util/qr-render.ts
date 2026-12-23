/**
 * QR rendering shared by the on-screen code, the PNG and the SVG export, so the
 * three can never disagree. Encoding comes from the maintained `qrcode` package
 * (matrix only); this file only draws it.
 *
 * Rules that keep the code scannable:
 * - error correction H (the accent badge in the middle covers well under 30%);
 * - a quiet zone of 4 modules on every side (ISO/IEC 18004 minimum);
 * - dark modules on white, never the reverse, never on a tinted background.
 */
import QRCode from 'qrcode/lib/core/qrcode';

export const QR_QUIET_ZONE = 4;
export const QR_DARK = '#171512';
export const QR_LIGHT = '#FFFFFF';

export type QrModules = boolean[][];

const cache = new Map<string, QrModules>();

export function qrModules(text: string): QrModules {
  const hit = cache.get(text);
  if (hit) return hit;
  const qr = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  const out: QrModules = [];
  for (let y = 0; y < size; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < size; x++) row.push(!!qr.modules.get(y, x));
    out.push(row);
  }
  if (cache.size > 64) cache.clear();
  cache.set(text, out);
  return out;
}

/** One SVG path for all dark modules, already offset by the quiet zone. */
export function qrPath(m: QrModules): string {
  let d = '';
  for (let y = 0; y < m.length; y++)
    for (let x = 0; x < m.length; x++)
      if (m[y][x]) d += `M${x + QR_QUIET_ZONE},${y + QR_QUIET_ZONE}h1v1h-1z`;
  return d;
}

/** Standalone SVG file (export). Square modules: what every scanner expects. */
export function qrSvg(text: string, px = 1024): string {
  const m = qrModules(text);
  const n = m.length + QR_QUIET_ZONE * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges">` +
    `<rect width="${n}" height="${n}" fill="${QR_LIGHT}"/>` +
    `<path d="${qrPath(m)}" fill="${QR_DARK}"/></svg>`
  );
}

/** Draws the code on a canvas with integer module size (no blurry edges). */
export function qrCanvas(text: string, minPx = 800): HTMLCanvasElement {
  const m = qrModules(text);
  const n = m.length + QR_QUIET_ZONE * 2;
  const cell = Math.max(1, Math.ceil(minPx / n));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n * cell;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = QR_LIGHT;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = QR_DARK;
  for (let y = 0; y < m.length; y++)
    for (let x = 0; x < m.length; x++)
      if (m[y][x]) ctx.fillRect((x + QR_QUIET_ZONE) * cell, (y + QR_QUIET_ZONE) * cell, cell, cell);
  return canvas;
}
