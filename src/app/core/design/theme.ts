/**
 * Theme — light / dark / system, persisted on this device.
 *
 * The tokens live in `styles.scss`; this service only flips
 * `<html data-theme>` so every `var(--…)` resolves to its dark value.
 * `index.html` applies the stored choice before Angular boots, so a dark
 * reload never flashes cream.
 *
 * Default is `light` on purpose: the dark theme passes the token contrast
 * check (`npm run check:tokens`) but has not been reviewed screen by screen
 * on a device yet. Switching the default to `system` is a one-line change
 * (`DEFAULT_PREF`) once that review is done.
 */

import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type ThemePref = 'light' | 'dark' | 'system';
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'popspace.theme';
export const DEFAULT_PREF: ThemePref = 'light';

export function readPref(storage: Pick<Storage, 'getItem'> | null): ThemePref {
  const v = storage?.getItem(THEME_KEY);
  return v === 'light' || v === 'dark' || v === 'system' ? v : DEFAULT_PREF;
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  if (pref === 'system') return systemDark ? 'dark' : 'light';
  return pref;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // Safari private mode / blocked storage
  }
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storage = safeStorage();
  private readonly media =
    typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

  readonly pref = signal<ThemePref>(readPref(this.storage));
  private readonly systemDark = signal(this.media?.matches ?? false);
  readonly theme = computed<Theme>(() => resolveTheme(this.pref(), this.systemDark()));

  constructor() {
    const onChange = (e: MediaQueryListEvent) => {
      this.systemDark.set(e.matches);
      this.apply();
    };
    this.media?.addEventListener?.('change', onChange);
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener?.('change', onChange));
    this.apply();
  }

  set(pref: ThemePref): void {
    this.pref.set(pref);
    try {
      this.storage?.setItem(THEME_KEY, pref);
    } catch {
      /* storage full or blocked: the choice still applies to this visit */
    }
    this.apply();
  }

  private apply(): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (this.theme() === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
  }
}
