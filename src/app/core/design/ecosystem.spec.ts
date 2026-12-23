import { describe, expect, it } from 'vitest';

import { CUSTOMIZABLE, type EcosystemView, notices, pulseLine, shelf } from './ecosystem';

const base = (over: Partial<EcosystemView> = {}): EcosystemView => ({
  server_now: '2026-12-16T12:00:00Z',
  space_open: true,
  closes_at: '2026-12-23T12:00:00Z',
  can_customize: true,
  hidden: [],
  version: 0,
  radar: { sharing_count: 0, me_sharing: false, me_sharing_until: null, meet_points: 0 },
  split: { expenses: 0, mine: [], to_confirm: 0 },
  memories: { cards: 0, highlighted: 0 },
  cinema: { projects: 0, finale_id: null },
  ...over,
});

describe('room shelf composition', () => {
  it('lays the experiences in two sections, Popshot kept for its own hero, Memory Studio always there', () => {
    const s = shelf([]);
    expect(s.map((x) => x.key)).toEqual(['during', 'after']);
    expect([s[0].lead.id, ...s[0].rest.map((i) => i.id)]).toEqual(['radar', 'split', 'popmap', 'poplive', 'popplay']);
    expect([s[1].lead.id, ...s[1].rest.map((i) => i.id)]).toEqual(['memories', 'cinema', 'popcapsule', 'recap']);
    const all = s.flatMap((x) => [x.lead, ...x.rest]).map((i) => i.id);
    expect(all).not.toContain('popshot');
    expect(new Set(all).size).toBe(all.length);
  });

  it('hides what the host hid, promotes the next one to lead, and drops empty sections', () => {
    const s = shelf(['radar', 'split', 'popmap', 'poplive', 'popplay', 'memories']);
    expect(s.map((x) => x.key)).toEqual(['after']);
    expect(s[0].lead.id).toBe('cinema');
    // Memory Studio can't be hidden, so the room never ends up without a way back to the memories.
    expect(shelf(CUSTOMIZABLE.map((o) => o.id)).flatMap((x) => [x.lead, ...x.rest]).map((i) => i.id)).toEqual(['recap']);
  });

  it('lets the host choose among the nine experiences', () => {
    expect(CUSTOMIZABLE.map((o) => o.id).sort()).toEqual(
      ['cinema', 'memories', 'popcapsule', 'popmap', 'popplay', 'popshot', 'poplive', 'radar', 'split'].sort(),
    );
  });
});

describe('room pulse lines', () => {
  it('describes what really happens, in plain Spanish', () => {
    expect(pulseLine('radar', base())).toBe('Nadie comparte su ubicación');
    expect(pulseLine('radar', base({ radar: { sharing_count: 2, me_sharing: true, me_sharing_until: null, meet_points: 1 } }))).toBe(
      '2 personas comparten su ubicación · 1 punto de encuentro',
    );
    expect(pulseLine('split', base())).toBe('Sin gastos todavía');
    expect(pulseLine('split', base({ split: { expenses: 3, mine: [], to_confirm: 0 } }))).toBe('3 gastos del grupo');
    expect(pulseLine('split', base({ split: { expenses: 1, mine: [{ currency: 'COP', exponent: 0, balance_minor: 0 }], to_confirm: 0 } }))).toBe(
      'Estás a paz y salvo',
    );
    expect(pulseLine('split', base({ split: { expenses: 1, mine: [{ currency: 'COP', exponent: 0, balance_minor: 45000 }], to_confirm: 0 } }))).toMatch(
      /^Te deben .*45\.000/,
    );
    expect(pulseLine('split', base({ split: { expenses: 1, mine: [{ currency: 'COP', exponent: 0, balance_minor: -45000 }], to_confirm: 0 } }))).toMatch(
      /^Debes .*45\.000/,
    );
    expect(pulseLine('memories', base({ memories: { cards: 1, highlighted: 0 } }))).toBe('1 recuerdo');
    expect(pulseLine('memories', base({ memories: { cards: 5, highlighted: 2 } }))).toBe('5 recuerdos · 2 destacados');
    expect(pulseLine('cinema', base({ cinema: { projects: 2, finale_id: 'f' } }))).toBe('La película final está lista');
    expect(pulseLine('popmap', base())).toBeNull();
    expect(pulseLine('radar', null)).toBeNull();
  });
});

describe('room notices', () => {
  it('always tells a person they are sharing their location', () => {
    const n = notices(base({ hidden: ['radar'], radar: { sharing_count: 1, me_sharing: true, me_sharing_until: null, meet_points: 0 } }), false);
    expect(n.map((x) => x.kind)).toEqual(['radar']);
    expect(n[0].path).toBe('/radar');
  });

  it('asks the recipient to confirm payments', () => {
    expect(notices(base({ split: { expenses: 1, mine: [], to_confirm: 2 } }), false)[0].text).toContain('2 pagos');
  });

  it('reminds only the host about the finale, only in the last 48 hours, without extending the space', () => {
    const near = base({ closes_at: '2026-12-17T08:00:00Z' });
    expect(notices(near, false)).toEqual([]);
    const host = notices(near, true);
    expect(host.map((x) => x.kind)).toEqual(['finale']);
    expect(host[0].text).toContain('20 horas');
    expect(host[0].text).toContain('no cambia');
    expect(notices(base(), true)).toEqual([]);
    expect(notices(base({ closes_at: '2026-12-17T08:00:00Z', space_open: false }), true)).toEqual([]);
    expect(notices(base({ cinema: { projects: 1, finale_id: 'f' } }), false).map((x) => x.kind)).toEqual(['finale-ready']);
  });
});
