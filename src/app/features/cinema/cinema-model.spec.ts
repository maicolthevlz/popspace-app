import { describe, expect, it } from 'vitest';

import {
  type Scene,
  type SourceCard,
  TRANSITION_MS,
  cinemaError,
  clock,
  formatOf,
  frameAt,
  kenBurns,
  newScene,
  outputSize,
  pickRecorderFormat,
  playable,
  sceneProblem,
  timeline,
  totalMs,
} from './cinema-model';

const scene = (id: string, duration_ms: number, extra: Partial<Scene> = {}): Scene => ({
  ...newScene('text'),
  id,
  duration_ms,
  ...extra,
});

const card = (id: string, media: 'photo' | 'video' | null): SourceCard => ({
  id,
  title: `Recuerdo ${id}`,
  body: '',
  media,
  happened_at: '2026-12-01T10:00:00Z',
  author_name: 'Sara',
  place_id: null,
  place_name: null,
  people: [],
  score: 0,
  highlighted: false,
  can_download: true,
});

describe('POP CINEMA timeline', () => {
  const scenes = [scene('a', 2000), scene('b', 3000, { transition: 'fade' }), scene('c', 1500, { transition: 'cut' })];

  it('lays scenes end to end and adds up the length', () => {
    const slots = timeline(scenes);
    expect(slots.map((s) => [s.start, s.end])).toEqual([
      [0, 2000],
      [2000, 5000],
      [5000, 6500],
    ]);
    expect(totalMs(scenes)).toBe(6500);
  });

  it('finds the scene on screen at any instant, with the entrance transition', () => {
    const slots = timeline(scenes);
    expect(frameAt(slots, 0)).toEqual({ index: 0, local: 0, enter: 1 });
    expect(frameAt(slots, 2000 + TRANSITION_MS / 2)).toEqual({ index: 1, local: TRANSITION_MS / 2 / 3000, enter: 0.5 });
    expect(frameAt(slots, 4000)?.enter).toBe(1);
    // Un corte entra de golpe.
    expect(frameAt(slots, 5001)?.enter).toBe(1);
    // Fuera de rango se queda en los bordes, nunca devuelve una escena inexistente.
    expect(frameAt(slots, -50)?.index).toBe(0);
    expect(frameAt(slots, 99999)?.index).toBe(2);
    expect(frameAt([], 10)).toBeNull();
  });

  it('skips scenes whose memory was deleted', () => {
    const list = [scene('a', 2000, { card_id: 'x' }), scene('b', 2000), scene('c', 2000, { card_id: 'y' })];
    expect(playable(list, ['x']).map((s) => s.id)).toEqual(['b', 'c']);
  });

  it('keeps the camera inside the frame for every motion', () => {
    for (const m of ['still', 'in', 'out', 'left', 'right'] as const) {
      for (const local of [0, 0.25, 0.5, 0.75, 1]) {
        const k = kenBurns(m, local);
        expect(k.scale).toBeGreaterThanOrEqual(1);
        // El desplazamiento nunca deja ver el borde de la foto ampliada.
        expect(Math.abs(k.dx)).toBeLessThanOrEqual((k.scale - 1) / 2 + 1e-9);
      }
    }
    expect(kenBurns('in', 1).scale).toBeCloseTo(1.12);
    expect(kenBurns('out', 1).scale).toBeCloseTo(1);
  });
});

describe('POP CINEMA export', () => {
  it('outputs the three aspect ratios, and a lighter 720 version with even sides', () => {
    expect(outputSize('9:16', false)).toEqual({ w: 1080, h: 1920 });
    expect(outputSize('16:9', false)).toEqual({ w: 1920, h: 1080 });
    expect(outputSize('1:1', false)).toEqual({ w: 1080, h: 1080 });
    expect(outputSize('9:16', true)).toEqual({ w: 720, h: 1280 });
    expect(outputSize('16:9', true)).toEqual({ w: 1280, h: 720 });
    for (const a of ['9:16', '16:9', '1:1'] as const) {
      const o = outputSize(a, true);
      expect(o.w % 2 + (o.h % 2)).toBe(0);
    }
  });

  it('records MP4 only when the browser really can, WebM otherwise, nothing when neither', () => {
    const safari = pickRecorderFormat((m) => m.startsWith('video/mp4'), true);
    expect(safari?.ext).toBe('mp4');
    expect(safari?.label).toBe('MP4');
    const chrome = pickRecorderFormat((m) => m.startsWith('video/webm'), false);
    expect(chrome).toEqual({ mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM' });
    expect(pickRecorderFormat(() => false, true)).toBeNull();
  });

  it('names the file by what the recorder actually produced', () => {
    const asked = { mime: 'video/mp4', ext: 'mp4' as const, label: 'MP4' };
    expect(formatOf('video/webm;codecs=vp8', asked).ext).toBe('webm');
    expect(formatOf('video/mp4;codecs=avc1', asked).ext).toBe('mp4');
    expect(formatOf('', asked)).toBe(asked);
  });
});

describe('POP CINEMA editing', () => {
  it('builds new scenes with sensible defaults', () => {
    const photo = newScene('photo', card('p1', 'photo'));
    expect(photo.card_id).toBe('p1');
    expect(photo.title).toBe('Recuerdo p1');
    expect(newScene('video', card('v1', 'video')).motion).toBe('still');
    expect(newScene('stats').stats.length).toBeGreaterThan(0);
    expect(newScene('credits').duration_ms).toBe(6000);
    expect(newScene('text').id).not.toBe(newScene('text').id);
  });

  it('flags what keeps a scene from being saved', () => {
    const cards = new Map([
      ['p1', card('p1', 'photo')],
      ['n1', card('n1', null)],
    ]);
    const places = new Set(['m1']);
    expect(sceneProblem({ ...newScene('photo'), card_id: 'gone' }, cards, places)).toBe('El recuerdo ya no está');
    expect(sceneProblem({ ...newScene('video'), card_id: 'p1' }, cards, places)).toBe('Ese recuerdo no tiene vídeo');
    expect(sceneProblem({ ...newScene('photo'), card_id: 'p1' }, cards, places)).toBeNull();
    expect(sceneProblem({ ...newScene('stats'), stats: [] }, cards, places)).toBe('Elige al menos una cifra');
    expect(sceneProblem({ ...newScene('places'), place_ids: ['m2'] }, cards, places)).toBe('Elige lugares del mapa');
    expect(sceneProblem({ ...newScene('places'), place_ids: ['m1'] }, cards, places)).toBeNull();
    expect(sceneProblem({ ...newScene('text'), title: '', text: ' ' }, cards, places)).toBe('Escribe algo');
  });

  it('formats the clock and explains server errors in Spanish', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65_400)).toBe('1:05');
    expect(cinemaError(new Error('version_conflict'))).toContain('cambió esta película');
    expect(cinemaError(new Error('http_502'))).toContain('servidor');
    expect(cinemaError(new Error('weird'))).toContain('Inténtalo');
  });
});
