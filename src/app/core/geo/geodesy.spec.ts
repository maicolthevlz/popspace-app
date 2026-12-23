import { describe, expect, it } from 'vitest';

import {
  bearingDeg,
  cardinal,
  centerOf,
  distanceM,
  fitZoom,
  formatDistance,
  metersPerPixel,
  project,
  unproject,
  walkingMinutes,
} from './geodesy';

const PARQUE_LLERAS = { lat: 6.2087, lng: -75.5674 };
const PARQUE_BERRIO = { lat: 6.2507, lng: -75.5684 };

describe('geodesy', () => {
  it('measures known distances', () => {
    // Medellín: Parque Lleras → Parque Berrío ≈ 4,67 km en línea recta.
    expect(distanceM(PARQUE_LLERAS, PARQUE_BERRIO)).toBeGreaterThan(4600);
    expect(distanceM(PARQUE_LLERAS, PARQUE_BERRIO)).toBeLessThan(4720);
    // Un grado de latitud ≈ 111,2 km.
    expect(distanceM({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, -2);
    expect(distanceM(PARQUE_BERRIO, PARQUE_BERRIO)).toBe(0);
  });

  it('is symmetric and handles the antimeridian', () => {
    const a = { lat: -16.5, lng: 179.9 };
    const b = { lat: -16.5, lng: -179.9 };
    expect(distanceM(a, b)).toBeLessThan(25_000);
    expect(distanceM(a, b)).toBeCloseTo(distanceM(b, a), 6);
  });

  it('gives bearings and cardinal words', () => {
    expect(bearingDeg(PARQUE_LLERAS, PARQUE_BERRIO)).toBeGreaterThan(355);
    expect(cardinal(bearingDeg(PARQUE_LLERAS, PARQUE_BERRIO))).toBe('norte');
    expect(cardinal(bearingDeg({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }))).toBe('este');
    expect(cardinal(225)).toBe('suroeste');
  });

  it('formats distances at a useful precision', () => {
    expect(formatDistance(4)).toBe('aquí mismo');
    expect(formatDistance(437)).toBe('a 440 m');
    expect(formatDistance(1234)).toBe('a 1,2 km');
    expect(formatDistance(18_400)).toBe('a 18 km');
    expect(walkingMinutes(800)).toBe(10);
    expect(walkingMinutes(5)).toBe(1);
  });

  it('projects and unprojects Web Mercator consistently', () => {
    const p = project(PARQUE_BERRIO, 15);
    const back = unproject(p.x, p.y, 15);
    expect(back.lat).toBeCloseTo(PARQUE_BERRIO.lat, 9);
    expect(back.lng).toBeCloseTo(PARQUE_BERRIO.lng, 9);
    expect(project({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 });
  });

  it('fits points and centers them', () => {
    const z = fitZoom([PARQUE_LLERAS, PARQUE_BERRIO], 360, 480);
    expect(z).toBeGreaterThanOrEqual(12);
    expect(z).toBeLessThanOrEqual(14);
    expect(centerOf([PARQUE_LLERAS, PARQUE_BERRIO])!.lat).toBeCloseTo(6.2297, 4);
    expect(centerOf([])).toBeNull();
    expect(metersPerPixel(0, 0)).toBeCloseTo(156_543, -1);
  });
});
