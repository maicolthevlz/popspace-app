import { describe, expect, it } from 'vitest';
import { RECONNECT_MAX_MS, reconnectDelay } from './backoff';

describe('reconnectDelay', () => {
  it('crece de forma exponencial', () => {
    expect(reconnectDelay(0, () => 1)).toBe(1000);
    expect(reconnectDelay(1, () => 1)).toBe(2000);
    expect(reconnectDelay(3, () => 1)).toBe(8000);
  });

  it('nunca supera el máximo', () => {
    expect(reconnectDelay(40, () => 1)).toBe(RECONNECT_MAX_MS);
  });

  it('reparte las reconexiones entre la mitad y el total de la espera', () => {
    expect(reconnectDelay(2, () => 0)).toBe(2000);
    expect(reconnectDelay(2, () => 0.5)).toBe(3000);
  });

  it('trata intentos negativos como el primero', () => {
    expect(reconnectDelay(-3, () => 1)).toBe(1000);
  });
});
