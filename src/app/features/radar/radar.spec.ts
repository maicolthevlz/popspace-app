import { describe, expect, it } from 'vitest';

import { GPS_TEXT, ageText, initials } from './radar';
import { explain } from './radar-store';

describe('POP RADAR helpers', () => {
  it('builds initials from real names', () => {
    expect(initials('Sara')).toBe('S');
    expect(initials('  maría   josé  ')).toBe('MJ');
    expect(initials('')).toBe('?');
  });

  it('tells the age of a position honestly', () => {
    expect(ageText(3)).toBe('hace 5 s');
    expect(ageText(42)).toBe('hace 40 s');
    expect(ageText(150)).toBe('hace 3 min');
    expect(ageText(7300)).toBe('hace 2 h');
  });

  it('explains every server refusal the radar can get', () => {
    for (const code of ['consent_required', 'not_sharing', 'slow_down', 'meet_time_outside_space',
      'meet_point_not_found', 'forbidden_role', 'space_locked', 'token_revoked']) {
      expect(explain(new Error(code))).not.toBe('No se pudo completar. Inténtalo de nuevo.');
    }
    expect(explain(new Error('http_503'))).toContain('servidor');
    expect(explain(new Error('Failed to fetch'))).toContain('Sin conexión');
  });

  it('has words for every GPS state the phone can report', () => {
    for (const state of ['asking', 'denied', 'unavailable', 'timeout', 'unsupported', 'insecure'] as const) {
      expect(GPS_TEXT[state].length).toBeGreaterThan(10);
    }
    expect(GPS_TEXT.on).toBe('');
  });
});
