/**
 * Quality Gate POPSPACE — helper compartido (frontend/e2e).
 * Uso: `npm run e2e` (requiere API en :8000 + frontend en :4300, ver README).
 * Lanzador: canal 'chromium' (Chrome for Testing completo) para no depender
 * del headless-shell, que falla a descargar bajo proxies TLS inspeccionados.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE = process.env.POPSPACE_E2E_URL ?? process.env.E2E_BASE ?? 'http://localhost:4300';
const HERE = dirname(fileURLToPath(import.meta.url));
export const SHOTS = join(HERE, '.shots');

mkdirSync(SHOTS, { recursive: true });

export async function newBrowser() {
  return chromium.launch({ channel: 'chromium', headless: true });
}

/** Consola/requests bajo vigilancia para una página. */
export function watch(page) {
  const errors = [];
  const failed = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160));
  });
  page.on('requestfailed', r => {
    const txt = `${r.failure()?.errorText ?? ''} ${r.url()}`;
    // ERR_ABORTED en POSTs de respuesta vacía (204) es benigno (Flask/uvicorn).
    if (!/ERR_ABORTED/.test(txt)) failed.push(txt.slice(0, 160));
  });
  return { errors, failed };
}

export const shot = (page, name) =>
  page.screenshot({ path: join(SHOTS, name), animations: 'disabled', timeout: 15000 }).catch(() => null);

export function assert(cond, label) {
  if (!cond) throw new Error(`ASSERT FALLÓ: ${label}`);
}
