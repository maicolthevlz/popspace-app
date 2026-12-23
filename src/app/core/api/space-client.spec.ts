/**
 * FASE A — pure helper specs for the SpaceClient glue (no TestBed needed):
 * stamp formatting and expiry labels are what keep the real-data screens
 * visually identical to the prototype's demo copy.
 */

import { ago, expiryLabel } from './space-client';

describe('space-client time helpers', () => {
  it('ago: stamps like the prototype feed (ahora / m / h / d)', () => {
    const now = Date.now();
    expect(ago(new Date(now - 30_000).toISOString())).toBe('ahora');
    expect(ago(new Date(now - 5 * 60_000).toISOString())).toBe('5m');
    expect(ago(new Date(now - 3 * 3_600_000).toISOString())).toBe('3h');
    expect(ago(new Date(now - 26 * 3_600_000).toISOString())).toBe('1d');
  });

  it('ago: never goes negative for future stamps', () => {
    expect(ago(new Date(Date.now() + 60_000).toISOString())).toBe('ahora');
  });

  it('expiryLabel: DD MMM HH:MM in Spanish caps (prototype ticket format)', () => {
    // local date 2026-08-29 10:00 — label dropped through ISO → toBe '29 AGO 10:00'
    const d = new Date(2026, 7, 29, 10, 0);
    expect(expiryLabel(d.toISOString())).toBe('29 AGO 10:00');
  });

  it('expiryLabel: zero-pads hours and minutes', () => {
    const d = new Date(2026, 11, 3, 7, 5);
    expect(expiryLabel(d.toISOString())).toBe('3 DIC 07:05');
  });
});
