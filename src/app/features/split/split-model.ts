/** POP SPLIT — contratos del servidor y textos compartidos. */
import { formatMoney, parseMinor, parsePercent } from '../../core/money/money';

export type Method = 'equal' | 'percent' | 'exact' | 'shares';
export type PaymentStatus = 'reported' | 'confirmed' | 'rejected';

export interface ShareOut {
  member_id: string;
  name: string;
  amount_minor: number;
  value: number | null;
  left: boolean;
}

export interface Expense {
  id: string;
  title: string;
  amount_minor: number;
  currency: string;
  category: string;
  method: Method;
  spent_on: string;
  description: string;
  place_id: string | null;
  place_name: string | null;
  paid_by: string;
  paid_by_name: string;
  paid_by_left: boolean;
  created_by_name: string;
  shares: ShareOut[];
  my_share_minor: number;
  has_receipt: boolean;
  version: number;
  created_at: string;
  updated_at: string;
  can_edit: boolean;
  can_delete: boolean;
}

export interface Payment {
  id: string;
  from_id: string;
  from_name: string;
  to_id: string;
  to_name: string;
  amount_minor: number;
  currency: string;
  status: PaymentStatus;
  note: string;
  created_at: string;
  decided_at: string | null;
  can_decide: boolean;
  can_cancel: boolean;
}

export interface Transfer {
  from_id: string;
  from_name: string;
  to_id: string;
  to_name: string;
  amount_minor: number;
  involves_me: boolean;
  reported_payment_id: string | null;
}

export interface CurrencySummary {
  currency: string;
  exponent: number;
  total_minor: number;
  my_paid_minor: number;
  my_share_minor: number;
  my_balance_minor: number;
  balances: Record<string, number>;
  transfers: Transfer[];
}

export interface SplitMember {
  id: string;
  name: string;
  avatar: number;
  role: string;
  active: boolean;
  is_me: boolean;
}

export interface SplitView {
  server_now: string;
  default_currency: string;
  currencies: Record<string, number>;
  categories: string[];
  members: SplitMember[];
  places: { id: string; name: string }[];
  expenses: Expense[];
  payments: Payment[];
  summary: CurrencySummary[];
}

export interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entity_id: string;
  member_name: string;
  detail: Record<string, unknown>;
  created_at: string;
}

export const CATEGORY_LABEL: Record<string, string> = {
  comida: 'Comida',
  transporte: 'Transporte',
  alojamiento: 'Alojamiento',
  entradas: 'Entradas',
  compras: 'Compras',
  bebidas: 'Bebidas',
  otros: 'Otros',
};

export const METHOD_LABEL: Record<Method, string> = {
  equal: 'Igual',
  percent: 'Porcentaje',
  exact: 'Valores exactos',
  shares: 'Por partes',
};

export const ACTION_LABEL: Record<string, string> = {
  'expense.created': 'registró',
  'expense.updated': 'editó',
  'expense.deleted': 'borró',
  'receipt.added': 'adjuntó el comprobante de',
  'payment.reported': 'reportó un pago',
  'payment.confirmed': 'confirmó un pago',
  'payment.rejected': 'rechazó un pago',
  'payment.cancelled': 'retiró un pago',
};

export const STATUS_LABEL: Record<PaymentStatus, string> = {
  reported: 'Esperando confirmación',
  confirmed: 'Confirmado',
  rejected: 'Rechazado',
};

/** Códigos del servidor en frases de persona. */
export function splitError(e: unknown): string {
  const code = (e as Error)?.message ?? '';
  const known: Record<string, string> = {
    split_exact_mismatch: 'Los valores no suman el total del gasto.',
    split_percent_mismatch: 'Los porcentajes deben sumar 100 %.',
    split_shares_empty: 'Asigna al menos una parte.',
    split_needs_people: 'Elige al menos una persona.',
    split_value_invalid: 'Falta un valor en el reparto.',
    member_left: 'Alguien del reparto ya no está en el espacio.',
    member_not_in_space: 'Alguien del reparto no está en este espacio.',
    payer_invalid: 'Quien pagó debe estar en el espacio.',
    payee_invalid: 'Elige a otra persona del espacio.',
    version_conflict: 'Alguien cambió este gasto mientras lo editabas. Te mostramos la versión nueva.',
    forbidden_role: 'No tienes permiso para hacer esto.',
    only_recipient: 'Sólo quien recibe el pago puede confirmarlo.',
    payment_already_decided: 'Ese pago ya fue respondido.',
    expense_not_found: 'Ese gasto ya no existe.',
    date_invalid: 'Revisa la fecha del gasto.',
    place_not_found: 'Ese lugar ya no está en el mapa.',
    split_limit: 'Este espacio llegó al máximo de registros.',
    space_locked: 'Este espacio ya cerró. Las cuentas quedan como estaban.',
    media_too_large: 'La foto pesa demasiado (máximo 8 MB).',
    media_unsupported: 'Sólo se aceptan fotos JPG, PNG o WebP.',
    media_empty: 'Esa foto llegó vacía.',
    payment_not_found: 'Ese pago ya no existe.',
    receipt_not_found: 'Ese gasto ya no tiene comprobante.',
    amount_invalid: 'Revisa el valor: debe ser mayor que cero.',
    split_duplicate_member: 'Una persona aparece dos veces en el reparto.',
    currency_not_supported: 'Esa moneda todavía no está disponible.',
    slow_down: 'Vas muy rápido. Espera un momento.',
    validation_error: 'Revisa los datos del formulario.',
  };
  if (known[code]) return known[code];
  if (/^http_5/.test(code)) return 'El servidor no respondió. Inténtalo de nuevo.';
  if (code === 'Failed to fetch') return 'Sin conexión. Inténtalo al volver la señal.';
  return 'No se pudo completar. Inténtalo de nuevo.';
}

/** Una persona en el formulario de reparto. `value` es lo que escribió. */
export interface ShareRow {
  member_id: string;
  name: string;
  on: boolean;
  value: string;
  left: boolean;
}

export type SharesPayload = { shares: { member_id: string; value?: number }[] } | { problem: string };

/**
 * Convierte lo escrito en el formulario en el reparto que se manda al servidor.
 * Porcentajes en puntos básicos (100 % = 10 000) y valores exactos en unidad
 * menor, igual que el servidor; si algo no cuadra, dice exactamente qué falta.
 */
export function buildShares(method: Method, rows: ShareRow[], amount: number | null, currency: string): SharesPayload {
  const chosen = rows.filter((r) => r.on);
  if (!chosen.length) return { problem: 'Elige al menos una persona.' };
  const shares: { member_id: string; value?: number }[] = [];
  for (const r of chosen) {
    if (method === 'equal') {
      shares.push({ member_id: r.member_id });
      continue;
    }
    const v =
      method === 'percent'
        ? parsePercent(r.value)
        : method === 'exact'
          ? parseMinor(r.value, currency)
          : /^\d+$/.test(r.value.trim())
            ? Number(r.value.trim())
            : null;
    if (v === null) return { problem: `Falta el valor de ${r.name}.` };
    shares.push({ member_id: r.member_id, value: v });
  }
  const sum = shares.reduce((a, s) => a + (s.value ?? 0), 0);
  if (method === 'percent' && sum !== 10_000) {
    return { problem: `Los porcentajes suman ${(sum / 100).toLocaleString('es-CO')} %; deben sumar 100 %.` };
  }
  if (method === 'exact' && amount && sum !== amount) {
    const diff = amount - sum;
    return { problem: `${diff > 0 ? 'Faltan' : 'Sobran'} ${formatMoney(Math.abs(diff), currency)} para cuadrar con el total.` };
  }
  if (method === 'shares' && sum === 0) return { problem: 'Asigna al menos una parte.' };
  return { shares };
}
