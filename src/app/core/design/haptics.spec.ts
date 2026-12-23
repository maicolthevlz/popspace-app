import { HAPTIC_PATTERNS, buzz } from './haptics';

describe('haptics', () => {
  it('sends the pattern for each kind when the device can vibrate', () => {
    const sent: (number | number[])[] = [];
    const env = { reducedMotion: false, vibrate: (p: number | number[]) => (sent.push(p), true) };
    expect(buzz(env, 'tap')).toBe(true);
    expect(buzz(env, 'error')).toBe(true);
    expect(sent).toEqual([HAPTIC_PATTERNS.tap, HAPTIC_PATTERNS.error]);
  });

  it('stays silent with reduced motion or without vibrate', () => {
    let calls = 0;
    const vibrate = () => (calls++, true);
    expect(buzz({ reducedMotion: true, vibrate }, 'success')).toBe(false);
    expect(buzz({ reducedMotion: false }, 'success')).toBe(false);
    expect(calls).toBe(0);
  });

  it('never throws when the platform refuses', () => {
    const vibrate = () => { throw new Error('blocked'); };
    expect(buzz({ reducedMotion: false, vibrate }, 'warning')).toBe(false);
  });

  it('keeps every pattern short', () => {
    for (const p of Object.values(HAPTIC_PATTERNS)) {
      const on = Array.isArray(p) ? p.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) : p;
      expect(on).toBeLessThanOrEqual(75);
    }
  });
});
