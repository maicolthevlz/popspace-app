import { describe, expect, it } from 'vitest';

import {
  type Card,
  COLLAGE_SIZE,
  type Rect,
  byDay,
  collageLayout,
  collageVariants,
  coverCrop,
  fromLocalInput,
  memoriesError,
  toLocalInput,
} from './memories-model';

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('POP MEMORIES collage layout', () => {
  it('places every photo once, inside the margins, with no overlap, for 1 to 9 photos and every variant', () => {
    for (const [, { w, h }] of Object.entries(COLLAGE_SIZE)) {
      for (let n = 1; n <= 9; n++) {
        for (let v = 0; v < collageVariants(n); v++) {
          const rects = collageLayout(n, w, h, v);
          expect(rects).toHaveLength(n);
          const m = Math.round(w * 0.05);
          const band = Math.round(h * 0.12);
          for (const r of rects) {
            expect(r.w).toBeGreaterThan(0);
            expect(r.h).toBeGreaterThan(0);
            expect(r.x).toBeGreaterThanOrEqual(m);
            expect(r.y).toBeGreaterThanOrEqual(m);
            expect(r.x + r.w).toBeLessThanOrEqual(w - m);
            expect(r.y + r.h).toBeLessThanOrEqual(h - m - band);
          }
          for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j])).toBe(false);
        }
      }
    }
  });

  it('is deterministic and the last row reaches the title band exactly', () => {
    const a = collageLayout(5, 2160, 2700, 1);
    expect(collageLayout(5, 2160, 2700, 1)).toEqual(a);
    const bottom = Math.max(...a.map((r) => r.y + r.h));
    expect(bottom).toBe(2700 - Math.round(2160 * 0.05) - Math.round(2700 * 0.12)); // el margen se mide sobre el ancho
    expect(collageLayout(0, 100, 100)).toEqual([]);
    expect(collageLayout(12, 2160, 2160)).toHaveLength(9);
  });

  it('offers a different composition for each variant', () => {
    expect(collageLayout(4, 2160, 2700, 0)).not.toEqual(collageLayout(4, 2160, 2700, 1));
  });

  it('crops like object-fit cover, centred, keeping the target aspect', () => {
    const c = coverCrop(4000, 3000, 1000, 1000);
    expect(c).toEqual({ sx: 500, sy: 0, sw: 3000, sh: 3000 });
    const tall = coverCrop(1000, 2000, 400, 300);
    expect(tall.sw / tall.sh).toBeCloseTo(400 / 300);
    expect(tall.sx).toBe(0);
  });
});

describe('POP MEMORIES helpers', () => {
  const card = (id: string, at: string) => ({ id, happened_at: at }) as Card;

  it('groups cards by local day in time order', () => {
    const days = byDay([card('b', '2026-12-14T22:00:00'), card('a', '2026-12-14T09:00:00'), card('c', '2026-12-15T08:00:00')]);
    expect(days.map((d) => d.day)).toEqual(['2026-12-14', '2026-12-15']);
    expect(days[0].cards.map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('round-trips the datetime-local value', () => {
    const iso = new Date(2026, 11, 14, 18, 30).toISOString();
    expect(toLocalInput(iso)).toBe('2026-12-14T18:30');
    expect(fromLocalInput('2026-12-14T18:30')).toBe(iso);
    expect(fromLocalInput('')).toBeNull();
  });

  it('explains server codes in plain words', () => {
    expect(memoriesError(new Error('chat_not_yours'))).toContain('Sólo quien escribió');
    expect(memoriesError(new Error('video_too_large'))).toContain('25 MB');
    expect(memoriesError(new Error('http_502'))).toContain('servidor');
    expect(memoriesError(new Error('???'))).toContain('No se pudo');
  });
});
