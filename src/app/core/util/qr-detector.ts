/**
 * QR detection behind one small interface, so the scanner does not care where
 * decoding comes from. First the browser's own `BarcodeDetector` (Chrome and
 * Edge on Android, ChromeOS, macOS). Where it does not exist (iOS Safari,
 * Firefox) the `barcode-detector` ponyfill (MIT, ZXing compiled to wasm) is
 * loaded on demand, only when the scanner opens.
 *
 * The wasm file is served by the app itself from `/zxing/` (see angular.json),
 * never from a CDN: the scanner keeps working offline in a venue and no third
 * party learns that someone opened it.
 */

export interface QrDetector {
  detect(source: ImageBitmapSource): Promise<string | null>;
}

interface NativeBarcode {
  rawValue: string;
}
interface NativeDetector {
  detect(source: ImageBitmapSource): Promise<NativeBarcode[]>;
}
interface NativeDetectorCtor {
  new (opts: { formats: string[] }): NativeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

/** Where the app serves the ZXing reader wasm. */
export const ZXING_WASM_URL = '/zxing/zxing_reader.wasm';

function wrap(detector: NativeDetector): QrDetector {
  return {
    async detect(source) {
      const found = await detector.detect(source);
      return found.length ? found[0].rawValue : null;
    },
  };
}

async function nativeDetector(): Promise<QrDetector | null> {
  const Ctor = (globalThis as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const formats = (await Ctor.getSupportedFormats?.()) ?? ['qr_code'];
    if (!formats.includes('qr_code')) return null;
    return wrap(new Ctor({ formats: ['qr_code'] }));
  } catch {
    return null;
  }
}

let ponyfillSetup: Promise<NativeDetectorCtor> | null = null;

async function ponyfillDetector(): Promise<QrDetector | null> {
  try {
    ponyfillSetup ??= import('barcode-detector/ponyfill').then((mod) => {
      mod.setZXingModuleOverrides({
        locateFile: (path: string, prefix: string) =>
          path.endsWith('.wasm') ? ZXING_WASM_URL : prefix + path,
      });
      return mod.BarcodeDetector as unknown as NativeDetectorCtor;
    });
    const Ctor = await ponyfillSetup;
    return wrap(new Ctor({ formats: ['qr_code'] }));
  } catch {
    ponyfillSetup = null;
    return null;
  }
}

export async function createQrDetector(): Promise<QrDetector | null> {
  return (await nativeDetector()) ?? (await ponyfillDetector());
}
