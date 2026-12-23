import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Scene, STYLES, newScene, timeline, totalMs } from './cinema-model';
import { type RenderInput, drawFrame, drawPoster } from './cinema-render';

/** Un contexto 2D de mentira que apunta cada llamada: así se comprueba qué se dibuja, sin navegador. */
function fakeContext(log: string[]): CanvasRenderingContext2D {
  const state: Record<string, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  return new Proxy(state, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      switch (prop) {
        case 'measureText':
          return (t: string) => ({ width: String(t).length * 10 });
        case 'createLinearGradient':
        case 'createRadialGradient':
          return () => gradient;
        case 'createPattern':
          return () => ({});
        case 'createImageData':
          return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
        default:
          return (...args: unknown[]) => {
            if (prop === 'fillText' || prop === 'drawImage') log.push(`${prop}:${typeof args[0] === 'string' ? args[0] : 'media'}`);
          };
      }
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const photo = { width: 1600, height: 1200 } as ImageBitmap;

function input(style: (typeof STYLES)[number], scenes: Scene[]): RenderInput {
  return {
    project: { style, title: 'Fin de semana en Guatapé' },
    view: {
      space_title: 'Guatapé',
      members: [
        { id: 'm1', name: 'Sara' },
        { id: 'm2', name: 'Leo' },
      ],
      cards: [
        {
          id: 'c1',
          title: 'La piedra',
          body: '',
          media: 'photo',
          happened_at: '2026-12-01T10:00:00Z',
          author_name: 'Sara',
          place_id: 'p1',
          place_name: 'La Piedra',
          people: [],
          score: 3,
          highlighted: true,
          can_download: true,
        },
      ],
      places: [
        { id: 'p1', name: 'La Piedra', kind: 'mirador', lat: 6.22, lng: -75.17, cover_card_id: 'c1' },
        { id: 'p2', name: 'El Malecón', kind: 'comida', lat: 6.23, lng: -75.16, cover_card_id: null },
      ],
      stats: [
        { key: 'members', label: 'personas', value: 2 },
        { key: 'memories', label: 'recuerdos', value: 1 },
        { key: 'photos', label: 'fotos', value: 1 },
      ],
    },
    slots: timeline(scenes),
    media: new Map([['c1', photo]]),
  };
}

function everyKind(): Scene[] {
  const card = input('story', []).view.cards[0];
  return [
    { ...newScene('title'), title: 'Fin de semana en Guatapé', transition: 'cut' },
    { ...newScene('photo', card), transition: 'fade', text: 'Subimos los 740 escalones' },
    { ...newScene('text'), title: 'Y entonces', text: 'Llovió', transition: 'slide' },
    { ...newScene('stats'), transition: 'zoom' },
    { ...newScene('places'), place_ids: ['p1', 'p2'] },
    newScene('credits'),
  ];
}

describe('POP CINEMA renderer', () => {
  beforeEach(() => {
    // El grano se pinta en un lienzo propio: en las pruebas también es de mentira.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext([]) as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it('draws every kind of scene in every style without failing, across the whole movie', () => {
    const scenes = everyKind();
    for (const style of STYLES) {
      const inp = input(style, scenes);
      for (let t = 0; t <= totalMs(scenes); t += 250) {
        const log: string[] = [];
        expect(() => drawFrame(fakeContext(log), 1080, 1920, t, inp)).not.toThrow();
      }
    }
  });

  it('draws exactly the same frame for the preview and for the export (same definition, same instant)', () => {
    const scenes = everyKind();
    const inp = input('party', scenes);
    for (const t of [0, 3700, 9000, 15500]) {
      const a: string[] = [];
      const b: string[] = [];
      drawFrame(fakeContext(a), 1080, 1920, t, inp);
      drawFrame(fakeContext(b), 1080, 1920, t, inp);
      expect(a).toEqual(b);
    }
  });

  it('shows the real photo and the real names, not placeholders', () => {
    const scenes = everyKind();
    const inp = input('documentary', scenes);
    const slots = inp.slots;
    const atPhoto: string[] = [];
    drawFrame(fakeContext(atPhoto), 1080, 1920, slots[1].start + 2000, inp);
    expect(atPhoto).toContain('drawImage:media');
    const atCredits: string[] = [];
    drawFrame(fakeContext(atCredits), 1080, 1920, slots[5].start + 3000, inp);
    expect(atCredits.join('|')).toMatch(/SARA|Sara/);
    expect(atCredits.join('|')).toMatch(/LEO|Leo/);
  });

  it('makes a 2000×3000 poster with the title and the people', async () => {
    const log: string[] = [];
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockImplementation(() => fakeContext(log) as never);
    await drawPoster(canvas, { ...input('adventure', everyKind()), date: '1 de diciembre de 2026' });
    expect([canvas.width, canvas.height]).toEqual([2000, 3000]);
    expect(log).toContain('drawImage:media');
    expect(log.join('|')).toContain('SARA');
    expect(log.join('|')).toContain('1 de diciembre de 2026');
  });
});
