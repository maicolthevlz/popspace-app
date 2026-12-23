import { describe, expect, it } from 'vitest';

import { formatMoney, minorToInput, parseMinor, parsePercent } from './money';

describe('money', () => {
  it('parses pesos without decimals', () => {
    expect(parseMinor('45000', 'COP')).toBe(45_000);
    expect(parseMinor('45.000', 'COP')).toBe(45_000);
    expect(parseMinor('$ 1.250.000', 'COP')).toBe(1_250_000);
    expect(parseMinor('', 'COP')).toBeNull();
    expect(parseMinor('-5', 'COP')).toBeNull();
  });

  it('parses currencies with cents in both conventions', () => {
    expect(parseMinor('12,50', 'USD')).toBe(1250);
    expect(parseMinor('12.5', 'USD')).toBe(1250);
    expect(parseMinor('1.234,56', 'EUR')).toBe(123_456);
    expect(parseMinor('1,234.56', 'USD')).toBe(123_456);
    expect(parseMinor('1.234', 'USD')).toBe(123_400);
    expect(parseMinor('20', 'USD')).toBe(2000);
  });

  it('formats in Colombian Spanish and keeps negatives readable', () => {
    expect(formatMoney(45_000, 'COP').replace(/\s/g, ' ')).toMatch(/45\.000/);
    expect(formatMoney(1250, 'USD')).toMatch(/12,50/);
    expect(formatMoney(-30_000, 'COP').startsWith('−')).toBe(true);
    expect(formatMoney(500, 'COP', { sign: true }).startsWith('+')).toBe(true);
  });

  it('round-trips stored amounts into editable text', () => {
    expect(minorToInput(45_000, 'COP')).toBe('45000');
    expect(minorToInput(1205, 'USD')).toBe('12,05');
    expect(parseMinor(minorToInput(1205, 'USD'), 'USD')).toBe(1205);
  });

  it('parses percentages into basis points', () => {
    expect(parsePercent('33,33')).toBe(3333);
    expect(parsePercent('50')).toBe(5000);
    expect(parsePercent('120')).toBeNull();
  });
});
