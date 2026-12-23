import { EXPERIENCES, contrast, experience } from './experiences';

describe('experience identities', () => {
  it('lists nine experiences with unique ids, paths and icons', () => {
    expect(EXPERIENCES.length).toBe(9);
    expect(new Set(EXPERIENCES.map((e) => e.id)).size).toBe(9);
    expect(new Set(EXPERIENCES.map((e) => e.path)).size).toBe(9);
    expect(new Set(EXPERIENCES.map((e) => e.icon)).size).toBe(9);
    expect(EXPERIENCES.filter((e) => e.isNew).map((e) => e.id)).toEqual(['radar', 'split', 'memories', 'cinema']);
  });

  it('keeps label ink readable on every module color (WCAG AA large text or better)', () => {
    for (const e of EXPERIENCES) expect(contrast(e.color, e.onColor)).toBeGreaterThanOrEqual(3);
    for (const id of ['radar', 'split', 'memories', 'cinema'] as const) {
      const e = experience(id);
      expect(contrast(e.color, e.onColor)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('computes the reference contrast of black on white', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });
});
