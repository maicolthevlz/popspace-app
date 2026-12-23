import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { UiService } from './ui.service';

const tick = () => new Promise((r) => setTimeout(r, 20));

describe('UiService · botón Atrás y paneles', () => {
  it('abrir un panel deja una entrada; Atrás lo cierra sin cambiar de página', async () => {
    const ui = TestBed.inject(UiService);
    const before = history.length;
    ui.openSheet('people');
    expect(history.length).toBe(before + 1);
    history.back();
    await tick();
    expect(ui.sheetId()).toBeNull();
  });

  it('cerrar desde la X equivale a Atrás', async () => {
    const ui = TestBed.inject(UiService);
    ui.openSheet('notes');
    ui.dismissSheet();
    await tick();
    expect(ui.sheetId()).toBeNull();
    expect(history.state?.popspaceSheet).toBeFalsy();
  });

  it('cerrar por código marca la entrada como vacía sin tocar el historial', () => {
    const ui = TestBed.inject(UiService);
    ui.openSheet('links');
    const length = history.length;
    ui.closeSheet();
    expect(ui.sheetId()).toBeNull();
    expect(history.length).toBe(length);
    expect(history.state.popspaceSheetClosed).toBe(true);
  });

  it('cambiar de panel no apila entradas', () => {
    const ui = TestBed.inject(UiService);
    ui.openSheet('links');
    const length = history.length;
    ui.openSheet('files');
    expect(history.length).toBe(length);
    expect(ui.sheetId()).toBe('files');
    ui.closeSheet();
  });
});
