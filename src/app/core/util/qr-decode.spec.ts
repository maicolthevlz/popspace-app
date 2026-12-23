// BLOCK 004: los QR que genera la app se leen con el mismo lector (ZXing) que
// usa el escáner en iPhone y Firefox. Sin navegador ni cámara: decodifica la
// matriz generada convertida en píxeles.
import { beforeAll, describe, expect, it } from 'vitest';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { QR_QUIET_ZONE, qrModules } from './qr-render';

// Las pruebas corren en Node; se lee el wasm del disco sin añadir @types/node.
type NodeFs = { readFileSync(path: string): Uint8Array };
const nodeProcess = (globalThis as { process?: { getBuiltinModule(id: string): unknown } }).process;
const readFileSync = (path: string) =>
  (nodeProcess!.getBuiltinModule('node:fs') as NodeFs).readFileSync(path);

class PixelImage {
  readonly colorSpace = 'srgb';
  constructor(
    readonly data: Uint8ClampedArray,
    readonly width: number,
    readonly height: number,
  ) {}
}

function pixels(text: string, scale = 4): ImageData {
  const m = qrModules(text);
  const side = (m.length + QR_QUIET_ZONE * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  m.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) {
          const px = (x + QR_QUIET_ZONE) * scale + dx;
          const py = (y + QR_QUIET_ZONE) * scale + dy;
          const i = (py * side + px) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0x17;
        }
    }),
  );
  return new PixelImage(data, side, side) as unknown as ImageData;
}

describe('QR generados por POPSPACE', () => {
  beforeAll(async () => {
    (globalThis as { ImageData?: unknown }).ImageData ??= PixelImage;
    const wasm = readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm');
    await prepareZXingModule({
      overrides: {
        wasmBinary: new Uint8Array(wasm).buffer,
      },
      fireImmediately: true,
    });
  });

  it.each([
    'https://popspace.app/enlace#Zq3mT8vK2pL9xW4nR7sY1bC5',
    'https://popspace.app/entrar?code=ABC-123',
    'ABC-123',
  ])('se leen igual que se generaron: %s', async (text) => {
    const found = await readBarcodes(pixels(text), { formats: ['QRCode'], tryHarder: true });
    expect(found.map((r) => r.text)).toEqual([text]);
  });
});
