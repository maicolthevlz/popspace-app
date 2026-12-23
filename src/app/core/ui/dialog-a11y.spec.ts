import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PopDialog } from './dialog-a11y';

@Component({
  imports: [PopDialog],
  template: `
    <button id="opener" type="button" (click)="open.set(true)">Abrir</button>
    @if (open()) {
      <section role="dialog" aria-modal="true" aria-label="Prueba" popDialog (dismiss)="open.set(false)">
        <input id="first" aria-label="Nombre" />
        <button id="last" type="button">Guardar</button>
      </section>
    }
  `,
})
class Host {
  readonly open = signal(false);
}

function key(k: string, shift = false): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key: k, shiftKey: shift, bubbles: true, cancelable: true });
  document.dispatchEvent(e);
  return e;
}

describe('PopDialog (sheet focus and keyboard)', () => {
  afterEach(() => vi.useRealTimers());

  async function opened() {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const opener = fixture.nativeElement.querySelector('#opener') as HTMLButtonElement;
    opener.focus();
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    vi.advanceTimersByTime(50);
    return { fixture, opener, el: fixture.nativeElement as HTMLElement };
  }

  it('moves focus into the dialog when it opens', async () => {
    const { el } = await opened();
    expect(document.activeElement).toBe(el.querySelector('#first'));
  });

  it('keeps Tab inside the dialog both ways', async () => {
    const { el } = await opened();
    (el.querySelector('#last') as HTMLElement).focus();
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el.querySelector('#first'));
    expect(key('Tab', true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el.querySelector('#last'));
  });

  it('closes on Escape and gives focus back to what opened it', async () => {
    const { fixture, opener, el } = await opened();
    key('Escape');
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
    expect(el.querySelector('[role=dialog]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});
