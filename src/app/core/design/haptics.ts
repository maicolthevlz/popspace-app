/**
 * Haptics — short, meaningful vibrations where the platform offers them.
 *
 * Android browsers and the future Android shell expose `navigator.vibrate`;
 * iOS Safari does not, and there the calls are silent no-ops. Patterns are
 * deliberately short (75 ms of vibration at most) so they confirm, never alarm.
 * Users who ask the OS for reduced motion get none: a buzz is motion too.
 */

import { Injectable } from '@angular/core';

export type HapticKind = 'tap' | 'select' | 'success' | 'warning' | 'error';

export const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 8,
  select: 12,
  success: [10, 40, 14],
  warning: [18, 60, 18],
  error: [24, 50, 24, 50, 24],
};

export interface HapticEnv {
  vibrate?: (pattern: number | number[]) => boolean;
  reducedMotion: boolean;
}

/** Pure core, testable without a device. Returns whether a pattern was sent. */
export function buzz(env: HapticEnv, kind: HapticKind): boolean {
  if (env.reducedMotion || typeof env.vibrate !== 'function') return false;
  try {
    return env.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class Haptics {
  private env(): HapticEnv {
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    const reduced =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return {
      vibrate: nav && typeof nav.vibrate === 'function' ? nav.vibrate.bind(nav) : undefined,
      reducedMotion: reduced,
    };
  }

  fire(kind: HapticKind = 'tap'): boolean {
    return buzz(this.env(), kind);
  }
}
