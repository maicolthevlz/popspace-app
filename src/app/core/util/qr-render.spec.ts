import { describe, expect, it } from 'vitest';
import { QR_QUIET_ZONE, qrModules, qrPath, qrSvg } from './qr-render';

/** A finder pattern: 7×7 ring, white ring, 3×3 core. */
function hasFinder(m: boolean[][], ox: number, oy: number): boolean {
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 7; x++) {
      const ring = x === 0 || y === 0 || x === 6 || y === 6;
      const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      if (m[oy + y][ox + x] !== (ring || core)) return false;
    }
  return true;
}

describe('qr-render', () => {
  const url = 'https://popspace.example/enlace?t=abc123DEF456ghi789JKL0';

  it('genera una matriz real con los tres patrones de esquina', () => {
    const m = qrModules(url);
    const n = m.length;
    expect(n).toBeGreaterThanOrEqual(21);
    expect((n - 17) % 4).toBe(0); // versión válida: 21, 25, 29…
    expect(hasFinder(m, 0, 0)).toBe(true);
    expect(hasFinder(m, n - 7, 0)).toBe(true);
    expect(hasFinder(m, 0, n - 7)).toBe(true);
  });

  it('el mismo texto da siempre el mismo código y textos distintos códigos distintos', () => {
    expect(qrPath(qrModules(url))).toBe(qrPath(qrModules(url)));
    expect(qrPath(qrModules(url))).not.toBe(qrPath(qrModules(url + 'x')));
  });

  it('el SVG exportado deja la zona de silencio de 4 módulos', () => {
    const m = qrModules(url);
    const svg = qrSvg(url);
    const n = m.length + QR_QUIET_ZONE * 2;
    expect(svg).toContain(`viewBox="0 0 ${n} ${n}"`);
    const coords = [...svg.matchAll(/M(\d+),(\d+)h1/g)].map((g) => [+g[1], +g[2]]);
    expect(coords.length).toBeGreaterThan(0);
    for (const [x, y] of coords) {
      expect(x).toBeGreaterThanOrEqual(QR_QUIET_ZONE);
      expect(y).toBeGreaterThanOrEqual(QR_QUIET_ZONE);
      expect(x).toBeLessThan(n - QR_QUIET_ZONE);
      expect(y).toBeLessThan(n - QR_QUIET_ZONE);
    }
    expect(svg).toContain('fill="#FFFFFF"');
  });
});
