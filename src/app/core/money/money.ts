/**
 * Dinero en la interfaz de POP SPLIT.
 *
 * El servidor guarda enteros en unidad menor; aquí sólo se convierte texto ↔
 * entero y entero → texto bonito. Nunca se hace aritmética con decimales.
 */

/** Exponentes ISO 4217 que ofrece el producto (espejo del servidor). */
export const EXPONENTS: Record<string, number> = {
  COP: 0, USD: 2, EUR: 2, MXN: 2, PEN: 2, CLP: 0, ARS: 2, BRL: 2, GBP: 2, CAD: 2,
  UYU: 2, BOB: 2, CRC: 2, DOP: 2, GTQ: 2,
};

export function exponent(currency: string): number {
  return EXPONENTS[currency] ?? 2;
}

/**
 * Convierte lo que una persona escribe en unidad menor, o `null` si no se
 * entiende. Acepta "45000", "45.000", "45 000", "$45.000", "12,50", "12.50",
 * "1.234,56" y "1,234.56". Con exponente 0, punto y coma son miles.
 */
export function parseMinor(text: string, currency: string): number | null {
  const exp = exponent(currency);
  let s = text.replace(/[^\d.,-]/g, '');
  if (!s || s.includes('-')) return null;
  let decimals = '';
  if (exp > 0) {
    const lastSep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
    if (lastSep >= 0) {
      const tail = s.slice(lastSep + 1);
      // "1.234" con exponente 2 es ambiguo: tres cifras tras el separador = miles.
      if (tail.length > 0 && tail.length <= exp) {
        decimals = tail;
        s = s.slice(0, lastSep);
      }
    }
  }
  const whole = s.replace(/[.,]/g, '');
  if (!/^\d*$/.test(whole) || (!whole && !decimals)) return null;
  const minor = Number(whole || '0') * 10 ** exp + Number((decimals + '00').slice(0, exp) || '0');
  return Number.isSafeInteger(minor) ? minor : null;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** "$ 45.000", "US$ 12,50", "€ 3,00" en español de Colombia. */
export function formatMoney(minor: number, currency: string, opts: { sign?: boolean } = {}): string {
  const exp = exponent(currency);
  const key = `${currency}:${exp}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      minimumFractionDigits: exp,
      maximumFractionDigits: exp,
    });
    formatters.set(key, f);
  }
  const text = f.format(Math.abs(minor) / 10 ** exp);
  if (minor < 0) return `−${text}`;
  return opts.sign && minor > 0 ? `+${text}` : text;
}

/** Texto editable para un importe ya guardado ("45000", "12,50"). */
export function minorToInput(minor: number, currency: string): string {
  const exp = exponent(currency);
  if (exp === 0) return String(minor);
  const whole = Math.trunc(minor / 10 ** exp);
  const frac = String(minor % 10 ** exp).padStart(exp, '0');
  return `${whole},${frac}`;
}

/** Porcentaje escrito ("33,33") → puntos básicos (3333). */
export function parsePercent(text: string): number | null {
  const s = text.replace(',', '.').replace(/[^\d.]/g, '');
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100);
}
