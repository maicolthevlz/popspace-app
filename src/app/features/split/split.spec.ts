import { describe, expect, it } from 'vitest';

import { type ShareRow, buildShares, splitError } from './split-model';

const row = (id: string, value = '', on = true): ShareRow => ({ member_id: id, name: id.toUpperCase(), on, value, left: false });

describe('POP SPLIT form', () => {
  it('sends equal splits without values and skips people who are left out', () => {
    expect(buildShares('equal', [row('a'), row('b', '', false), row('c')], 9000, 'COP')).toEqual({
      shares: [{ member_id: 'a' }, { member_id: 'c' }],
    });
    expect(buildShares('equal', [row('a', '', false)], 9000, 'COP')).toEqual({ problem: 'Elige al menos una persona.' });
  });

  it('turns percentages into basis points and checks they reach 100 %', () => {
    expect(buildShares('percent', [row('a', '33,34'), row('b', '33,33'), row('c', '33.33')], 10000, 'COP')).toEqual({
      shares: [
        { member_id: 'a', value: 3334 },
        { member_id: 'b', value: 3333 },
        { member_id: 'c', value: 3333 },
      ],
    });
    const short = buildShares('percent', [row('a', '50'), row('b', '40')], 10000, 'COP');
    expect('problem' in short && short.problem).toContain('90');
  });

  it('works in minor units for exact values and says how much is missing', () => {
    expect(buildShares('exact', [row('a', '12,50'), row('b', '7,50')], 2000, 'USD')).toEqual({
      shares: [
        { member_id: 'a', value: 1250 },
        { member_id: 'b', value: 750 },
      ],
    });
    const off = buildShares('exact', [row('a', '10.000'), row('b', '5.000')], 20000, 'COP');
    expect('problem' in off && off.problem).toMatch(/^Faltan .*5\.000/);
    const over = buildShares('exact', [row('a', '15.000'), row('b', '6.000')], 20000, 'COP');
    expect('problem' in over && over.problem).toMatch(/^Sobran/);
  });

  it('accepts whole shares only', () => {
    expect(buildShares('shares', [row('a', '2'), row('b', '1')], 3000, 'COP')).toEqual({
      shares: [
        { member_id: 'a', value: 2 },
        { member_id: 'b', value: 1 },
      ],
    });
    expect(buildShares('shares', [row('a', '1,5')], 3000, 'COP')).toEqual({ problem: 'Falta el valor de A.' });
    expect(buildShares('shares', [row('a', '0'), row('b', '0')], 3000, 'COP')).toEqual({ problem: 'Asigna al menos una parte.' });
  });

  it('explains every refusal the split server can send', () => {
    for (const code of ['split_exact_mismatch', 'split_percent_mismatch', 'split_shares_empty', 'split_needs_people',
      'split_value_invalid', 'member_left', 'member_not_in_space', 'payer_invalid', 'payee_invalid', 'version_conflict',
      'forbidden_role', 'only_recipient', 'payment_already_decided', 'expense_not_found', 'date_invalid', 'place_not_found',
      'split_limit', 'space_locked', 'media_too_large', 'media_unsupported', 'media_empty', 'payment_not_found',
      'receipt_not_found', 'amount_invalid', 'split_duplicate_member', 'currency_not_supported']) {
      expect(splitError(new Error(code))).not.toBe('No se pudo completar. Inténtalo de nuevo.');
    }
    expect(splitError(new Error('http_502'))).toContain('servidor');
  });
});
