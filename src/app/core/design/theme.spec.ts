import { TestBed } from '@angular/core/testing';
import { DEFAULT_PREF, THEME_KEY, ThemeService, readPref, resolveTheme } from './theme';

describe('theme', () => {
  const store = (v: string | null) => ({ getItem: (k: string) => (k === THEME_KEY ? v : null) });

  it('reads a stored preference and ignores anything else', () => {
    expect(readPref(store('dark'))).toBe('dark');
    expect(readPref(store('system'))).toBe('system');
    expect(readPref(store('light'))).toBe('light');
    expect(readPref(store('purple'))).toBe(DEFAULT_PREF);
    expect(readPref(store(null))).toBe(DEFAULT_PREF);
    expect(readPref(null)).toBe(DEFAULT_PREF);
  });

  it('resolves "system" from the OS and keeps explicit choices', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('applies and persists the choice on <html>', () => {
    localStorage.removeItem(THEME_KEY);
    const svc = TestBed.inject(ThemeService);
    svc.set('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    svc.set('light');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    localStorage.removeItem(THEME_KEY);
  });
});
