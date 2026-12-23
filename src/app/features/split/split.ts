/**
 * POP SPLIT — "Shared moments. Clear accounts."
 *
 * Cuentas del grupo con dinero real en unidad menor: gastos con cuatro formas de
 * reparto y vista previa exacta del servidor, saldo y liquidación por moneda,
 * pagos que sólo confirma quien recibe, historial de cambios, CSV, imagen para
 * compartir y versión imprimible (PDF desde el navegador).
 */
import { DatePipe, KeyValuePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { formatMoney, minorToInput, parseMinor } from '../../core/money/money';
import { PopDialog } from '../../core/ui/dialog-a11y';
import { PopIcon } from '../../core/ui/pop-icon';
import {
  ACTION_LABEL,
  type AuditEntry,
  CATEGORY_LABEL,
  type Expense,
  METHOD_LABEL,
  type Method,
  type Payment,
  STATUS_LABEL,
  type ShareOut,
  type ShareRow,
  type SplitView,
  type Transfer,
  buildShares,
  splitError,
} from './split-model';
import { renderSummaryPng, shareOrDownload } from './summary-card';

type Tab = 'cuentas' | 'gastos' | 'pagos' | 'historial';

type Row = ShareRow;

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

@Component({
  selector: 'app-split',
  imports: [DatePipe, FormsModule, KeyValuePipe, PopDialog, PopIcon],
  templateUrl: './split.html',
  styleUrl: './split.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Split {
  protected readonly api = inject(SpaceClient);
  private readonly router = inject(Router);

  protected readonly money = formatMoney;
  protected readonly categoryLabel = CATEGORY_LABEL;
  protected readonly methodLabel = METHOD_LABEL;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly actionLabel = ACTION_LABEL;
  protected readonly methods: Method[] = ['equal', 'percent', 'exact', 'shares'];
  protected readonly noSort = () => 0;

  protected readonly view = signal<SplitView | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly tab = signal<Tab>('cuentas');
  protected readonly history = signal<AuditEntry[]>([]);
  protected readonly open = signal<string | null>(null);
  protected readonly receiptUrl = signal<string | null>(null);

  // ── filtros ──
  protected readonly query = signal('');
  protected readonly fCategory = signal('');
  protected readonly fCurrency = signal('');
  protected readonly fPayer = signal('');

  constructor() {
    void this.load();
    effect(() => {
      const tick = this.api.moduleTick()['split'];
      if (tick) untracked(() => void this.load(true));
    });
  }

  async load(quiet = false): Promise<void> {
    if (!quiet) this.loading.set(true);
    try {
      this.view.set(await this.api.moduleRequest<SplitView>('split'));
      if (this.tab() === 'historial') await this.loadHistory();
      this.error.set('');
    } catch (e) {
      this.error.set(splitError(e));
    } finally {
      this.loading.set(false);
    }
  }

  private async run(call: () => Promise<SplitView>, done?: string): Promise<boolean> {
    this.busy.set(true);
    try {
      this.view.set(await call());
      this.error.set('');
      if (done) this.flash(done);
      return true;
    } catch (e) {
      this.error.set(splitError(e));
      if ((e as Error).message === 'version_conflict') await this.load(true);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private flash(text: string): void {
    this.notice.set(text);
    setTimeout(() => this.notice() === text && this.notice.set(''), 2600);
  }

  protected back(): void {
    void this.router.navigate(['/sala']);
  }

  protected readonly me = computed(() => this.view()?.members.find((m) => m.is_me) ?? null);
  protected readonly active = computed(() => (this.view()?.members ?? []).filter((m) => m.active));

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return (this.view()?.expenses ?? []).filter(
      (e) =>
        (!this.fCategory() || e.category === this.fCategory()) &&
        (!this.fCurrency() || e.currency === this.fCurrency()) &&
        (!this.fPayer() || e.paid_by === this.fPayer()) &&
        (!q ||
          e.title.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.paid_by_name.toLowerCase().includes(q) ||
          (e.place_name ?? '').toLowerCase().includes(q)),
    );
  });

  protected readonly usedCurrencies = computed(() => [...new Set((this.view()?.expenses ?? []).map((e) => e.currency))]);

  protected readonly waitingOnMe = computed(() => (this.view()?.payments ?? []).filter((p) => p.can_decide));

  protected setTab(t: Tab): void {
    this.tab.set(t);
    if (t === 'historial') void this.loadHistory();
  }

  private async loadHistory(): Promise<void> {
    try {
      this.history.set(await this.api.moduleRequest<AuditEntry[]>('split', '/history'));
    } catch (e) {
      this.error.set(splitError(e));
    }
  }

  protected historyText(h: AuditEntry): string {
    const verb = ACTION_LABEL[h.action] ?? h.action;
    const title = typeof h.detail['title'] === 'string' ? ` «${h.detail['title']}»` : '';
    const amount =
      typeof h.detail['amount_minor'] === 'number' && typeof h.detail['currency'] === 'string'
        ? ` de ${formatMoney(h.detail['amount_minor'] as number, h.detail['currency'] as string)}`
        : '';
    const to = typeof h.detail['to'] === 'string' ? ` a ${h.detail['to']}` : '';
    return `${h.member_name} ${verb}${h.entity === 'expense' ? title : ''}${amount}${to}`;
  }

  protected changedFields(h: AuditEntry): string {
    const changes = h.detail['changes'] as Record<string, unknown> | undefined;
    if (!changes) return '';
    const names: Record<string, string> = {
      title: 'concepto', amount_minor: 'valor', currency: 'moneda', category: 'categoría',
      paid_by: 'quién pagó', method: 'forma de reparto', spent_on: 'fecha', description: 'detalle',
      place_id: 'lugar', shares: 'reparto',
    };
    return 'Cambió ' + Object.keys(changes).map((k) => names[k] ?? k).join(', ');
  }

  // ─────────────────────────── formulario de gasto ───────────────────────────
  protected readonly sheet = signal<'expense' | 'payment' | null>(null);
  protected readonly editing = signal<Expense | null>(null);
  protected readonly fTitle = signal('');
  protected readonly fAmount = signal('');
  protected readonly fCurrencyForm = signal('COP');
  protected readonly fCategoryForm = signal('comida');
  protected readonly fPaidBy = signal('');
  protected readonly fDate = signal(today());
  protected readonly fMethod = signal<Method>('equal');
  protected readonly fNote = signal('');
  protected readonly fPlace = signal('');
  protected readonly rows = signal<Row[]>([]);
  protected readonly preview = signal<Map<string, number>>(new Map());
  protected readonly previewError = signal('');
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private clientKey = '';

  protected readonly amountMinor = computed(() => parseMinor(this.fAmount(), this.fCurrencyForm()));

  protected newExpense(): void {
    const v = this.view();
    if (!v) return;
    this.editing.set(null);
    this.fTitle.set('');
    this.fAmount.set('');
    this.fCurrencyForm.set(v.default_currency);
    this.fCategoryForm.set('comida');
    this.fPaidBy.set(this.me()?.id ?? '');
    this.fDate.set(today());
    this.fMethod.set('equal');
    this.fNote.set('');
    this.fPlace.set('');
    this.rows.set(this.active().map((m) => ({ member_id: m.id, name: m.name, on: true, value: '', left: false })));
    this.clientKey = crypto.randomUUID();
    this.sheet.set('expense');
    this.refreshPreview();
  }

  protected editExpense(e: Expense): void {
    this.editing.set(e);
    this.fTitle.set(e.title);
    this.fAmount.set(minorToInput(e.amount_minor, e.currency));
    this.fCurrencyForm.set(e.currency);
    this.fCategoryForm.set(e.category);
    this.fPaidBy.set(e.paid_by);
    this.fDate.set(e.spent_on);
    this.fMethod.set(e.method);
    this.fNote.set(e.description);
    this.fPlace.set(e.place_id ?? '');
    const byId = new Map(e.shares.map((s) => [s.member_id, s]));
    const people = [
      ...this.active().map((m) => ({ id: m.id, name: m.name, left: false })),
      ...e.shares.filter((s) => s.left).map((s) => ({ id: s.member_id, name: s.name, left: true })),
    ];
    this.rows.set(
      people.map((p) => {
        const s = byId.get(p.id);
        return { member_id: p.id, name: p.name, on: !!s, value: s ? this.valueText(e.method, s, e.currency) : '', left: p.left };
      }),
    );
    this.sheet.set('expense');
    this.refreshPreview();
  }

  private valueText(method: Method, s: ShareOut, currency: string): string {
    if (s.value === null) return '';
    if (method === 'percent') return (s.value / 100).toString().replace('.', ',');
    if (method === 'exact') return minorToInput(s.value, currency);
    return String(s.value);
  }

  protected setMethod(m: Method): void {
    this.fMethod.set(m);
    const on = this.rows().filter((r) => r.on).length || 1;
    const amount = this.amountMinor();
    this.rows.update((rows) =>
      rows.map((r) => ({
        ...r,
        value: !r.on
          ? ''
          : m === 'shares'
            ? '1'
            : m === 'percent'
              ? (Math.floor(10_000 / on) / 100).toString().replace('.', ',')
              : m === 'exact' && amount
                ? minorToInput(Math.floor(amount / on), this.fCurrencyForm())
                : '',
      })),
    );
    this.refreshPreview();
  }

  protected toggleRow(id: string): void {
    this.rows.update((rows) => rows.map((r) => (r.member_id === id ? { ...r, on: !r.on } : r)));
    this.refreshPreview();
  }

  protected setRowValue(id: string, value: string): void {
    this.rows.update((rows) => rows.map((r) => (r.member_id === id ? { ...r, value } : r)));
    this.refreshPreview();
  }

  /** Lo que se mandará al servidor, o el motivo por el que aún no se puede. */
  protected readonly payloadShares = computed(() =>
    buildShares(this.fMethod(), this.rows(), this.amountMinor(), this.fCurrencyForm()),
  );

  protected readonly problem = computed(() => {
    const p = this.payloadShares();
    if (!this.fTitle().trim()) return 'Escribe un concepto.';
    if (!this.amountMinor()) return 'Escribe un valor mayor que cero.';
    if (!this.fPaidBy()) return 'Elige quién pagó.';
    return 'problem' in p ? p.problem : '';
  });

  private refreshPreview(): void {
    if (this.previewTimer) clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => void this.fetchPreview(), 280);
  }

  private async fetchPreview(): Promise<void> {
    const amount = this.amountMinor();
    const p = this.payloadShares();
    if (!amount || 'problem' in p) {
      this.preview.set(new Map());
      return;
    }
    try {
      const res = await this.api.moduleRequest<{ shares: ShareOut[] }>('split', '/preview', 'POST', {
        amount_minor: amount,
        method: this.fMethod(),
        shares: p.shares,
      });
      this.preview.set(new Map(res.shares.map((s) => [s.member_id, s.amount_minor])));
      this.previewError.set('');
    } catch (e) {
      this.preview.set(new Map());
      this.previewError.set(splitError(e));
    }
  }

  protected onAmount(value: string): void {
    this.fAmount.set(value);
    this.refreshPreview();
  }

  protected onCurrency(value: string): void {
    this.fCurrencyForm.set(value);
    this.refreshPreview();
  }

  protected async saveExpense(): Promise<void> {
    const p = this.payloadShares();
    const amount = this.amountMinor();
    if (this.problem() || 'problem' in p || !amount) return;
    const body = {
      title: this.fTitle().trim(),
      amount_minor: amount,
      currency: this.fCurrencyForm(),
      category: this.fCategoryForm(),
      paid_by: this.fPaidBy(),
      method: this.fMethod(),
      shares: p.shares,
      spent_on: this.fDate(),
      description: this.fNote().trim(),
      place_id: this.fPlace() || null,
    };
    const editing = this.editing();
    const ok = editing
      ? await this.run(
          () => this.api.moduleRequest<SplitView>('split', `/expenses/${editing.id}`, 'PATCH', { ...body, version: editing.version }),
          'Gasto actualizado',
        )
      : await this.run(
          () => this.api.moduleRequest<SplitView>('split', '/expenses', 'POST', { ...body, client_key: this.clientKey }),
          'Gasto registrado',
        );
    if (ok) {
      this.sheet.set(null);
      this.tab.set('gastos');
    } else if (editing && this.error().startsWith('Alguien cambió')) {
      const fresh = this.view()?.expenses.find((e) => e.id === editing.id);
      if (fresh) this.editExpense(fresh);
    }
  }

  protected async deleteExpense(e: Expense): Promise<void> {
    if (!confirm(`¿Borrar «${e.title}»? Dejará de contar en las cuentas y quedará en el historial.`)) return;
    await this.run(() => this.api.moduleRequest<SplitView>('split', `/expenses/${e.id}?version=${e.version}`, 'DELETE'), 'Gasto borrado');
  }

  protected async attachReceipt(e: Expense, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    await this.run(() => this.api.moduleUpload<SplitView>('split', `/expenses/${e.id}/receipt`, form), 'Comprobante guardado');
  }

  protected async showReceipt(e: Expense): Promise<void> {
    try {
      const blob = await this.api.moduleBlob('split', `/expenses/${e.id}/receipt`);
      const old = this.receiptUrl();
      if (old) URL.revokeObjectURL(old);
      this.receiptUrl.set(URL.createObjectURL(blob));
    } catch (err) {
      this.error.set(splitError(err));
    }
  }

  protected closeReceipt(): void {
    const url = this.receiptUrl();
    if (url) URL.revokeObjectURL(url);
    this.receiptUrl.set(null);
  }

  // ─────────────────────────────── pagos ───────────────────────────────
  protected readonly pTo = signal('');
  protected readonly pAmount = signal('');
  protected readonly pCurrency = signal('COP');
  protected readonly pNote = signal('');
  private payKey = '';

  protected newPayment(t?: Transfer, currency?: string): void {
    const v = this.view();
    if (!v) return;
    this.pTo.set(t?.to_id ?? '');
    this.pCurrency.set(currency ?? v.default_currency);
    this.pAmount.set(t ? minorToInput(t.amount_minor, currency ?? v.default_currency) : '');
    this.pNote.set('');
    this.payKey = crypto.randomUUID();
    this.sheet.set('payment');
  }

  protected readonly payMinor = computed(() => parseMinor(this.pAmount(), this.pCurrency()));

  protected async savePayment(): Promise<void> {
    const amount = this.payMinor();
    if (!amount || !this.pTo()) return;
    const ok = await this.run(
      () =>
        this.api.moduleRequest<SplitView>('split', '/payments', 'POST', {
          to: this.pTo(),
          amount_minor: amount,
          currency: this.pCurrency(),
          note: this.pNote().trim(),
          client_key: this.payKey,
        }),
      'Pago reportado. Falta que lo confirme quien lo recibe.',
    );
    if (ok) this.sheet.set(null);
  }

  protected decide(p: Payment, outcome: 'confirm' | 'reject'): void {
    void this.run(
      () => this.api.moduleRequest<SplitView>('split', `/payments/${p.id}/${outcome}`, 'POST'),
      outcome === 'confirm' ? 'Pago confirmado' : 'Pago rechazado',
    );
  }

  protected cancelPayment(p: Payment): void {
    void this.run(() => this.api.moduleRequest<SplitView>('split', `/payments/${p.id}`, 'DELETE'), 'Pago retirado');
  }

  protected paymentById(id: string | null): Payment | undefined {
    return id ? this.view()?.payments.find((p) => p.id === id) : undefined;
  }

  // ─────────────────────────────── exportar ───────────────────────────────
  protected async exportCsv(): Promise<void> {
    try {
      const blob = await this.api.moduleBlob('split', '/export.csv');
      await shareOrDownload(blob, `popsplit-${this.api.shortCode()}.csv`, 'Cuentas del espacio');
    } catch (e) {
      this.error.set(splitError(e));
    }
  }

  protected async shareImage(): Promise<void> {
    const v = this.view();
    if (!v) return;
    try {
      const blob = await renderSummaryPng(v, this.api.space()?.title ?? 'Nuestro espacio');
      const how = await shareOrDownload(blob, `popsplit-${this.api.shortCode()}.png`, 'Cuentas claras');
      if (how === 'saved') this.flash('Imagen guardada');
    } catch {
      this.error.set('No se pudo crear la imagen en este navegador.');
    }
  }

  protected print(): void {
    window.print();
  }

  protected balanceWord(minor: number): string {
    if (minor > 0) return 'Te deben';
    if (minor < 0) return 'Debes';
    return 'Estás al día';
  }

  protected toggle(id: string): void {
    this.open.set(this.open() === id ? null : id);
  }
}
