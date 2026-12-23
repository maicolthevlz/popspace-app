import { Directive, ElementRef, OnDestroy, OnInit, inject, output } from '@angular/core';

const FOCUSABLE =
  'button:not([disabled]):not([hidden]), a[href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/**
 * Expansion BLOCK G · the sheets of RADAR, SPLIT and MEMORIES behave like the
 * house sheet (F-002b): focus moves into the dialog when it opens, Tab stays
 * inside it, Escape closes it and focus goes back to what opened it.
 *
 * Put it on the element with role="dialog"; the dialog lives under an @if, so
 * opening and closing are this directive's init and destroy.
 */
@Directive({
  selector: '[popDialog]',
  host: {
    tabindex: '-1',
    '(document:keydown)': 'onKey($event)',
  },
})
export class PopDialog implements OnInit, OnDestroy {
  /** Escape was pressed: the owner closes the dialog. */
  readonly dismiss = output<void>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private lastFocus: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.lastFocus = document.activeElement as HTMLElement | null;
    this.timer = setTimeout(() => {
      this.timer = null;
      const host = this.el.nativeElement;
      if (host.contains(document.activeElement)) return;
      (this.items()[0] ?? host).focus();
    }, 40);
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    const back = this.lastFocus;
    this.lastFocus = null;
    if (back && back !== document.body && document.contains(back)) back.focus();
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.dismiss.emit();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = this.items();
    const host = this.el.nativeElement;
    if (items.length === 0) {
      e.preventDefault();
      host.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    const inside = !!active && host.contains(active);
    if (e.shiftKey && (!inside || active === first || active === host)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (!inside || active === last)) {
      e.preventDefault();
      first.focus();
    }
  }

  private items(): HTMLElement[] {
    return Array.from(this.el.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE));
  }
}
