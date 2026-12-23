/** Espera antes de reconectar: crece 1 s, 2 s, 4 s… hasta 30 s, con un
 * margen aleatorio para que todo el grupo no reconecte en el mismo instante. */
export const RECONNECT_BASE_MS = 1000;
export const RECONNECT_MAX_MS = 30000;

export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const step = Math.max(0, Math.floor(attempt));
  const ceiling = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** Math.min(step, 15));
  return Math.round(ceiling / 2 + (ceiling / 2) * random());
}
