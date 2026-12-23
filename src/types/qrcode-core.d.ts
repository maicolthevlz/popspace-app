/**
 * Local module declaration for the deep import of the `qrcode` solo core
 * (`create()` matrix builder) — @types/qrcode only covers the browser entry.
 */

declare module 'qrcode/lib/core/qrcode' {
  export interface QRModules {
    size: number;
    get(r: number, c: number): boolean;
  }
  export interface QRCode {
    modules: QRModules;
    version: number;
    maskPattern: number;
  }
  export interface QRCreateOptions {
    errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' | 'low' | 'medium' | 'quartile' | 'high';
    maskPattern?: number;
    version?: number;
  }
  export function create(text: string | QRCodeSegment[], opts?: QRCreateOptions): QRCode;
  export interface QRCodeSegment {
    data: string | number[];
    mode: string;
  }
}
