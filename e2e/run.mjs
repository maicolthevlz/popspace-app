/**
 * Quality Gate POPSPACE — runner serial de la suite E2E.
 * Requiere: API FastAPI en :8000 · frontend ng serve en :4300 (con proxy /api).
 * Falta = falla: cualquier ASSERT o error de consola/requests fallidos hace
 * que el proceso termine en 1.
 */
import demoIntacto from './01_demo_intacto.mjs';
import salaRealHonesta from './02_sala_real_honesta.mjs';
import invitacionesBloqueB from './03_invitaciones_bloqueb.mjs';

const only = process.argv[2]?.trim();
const SUITE = [
  ['01 · demo editorial', demoIntacto],
  ['02 · sala editorial con datos reales', salaRealHonesta],
  ['03 · invitaciones 2 navegadores (Bloque B)', invitacionesBloqueB],
].filter(([n]) => !only || n.startsWith(only));

const results = [];
let failed = false;

for (const [name, fn] of SUITE) {
  const t0 = Date.now();
  try {
    const out = await fn();
    results.push({ name, ok: true, ms: Date.now() - t0, out });
    console.log(`✅ ${name} — ${JSON.stringify(out)} — ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  } catch (e) {
    failed = true;
    results.push({ name, ok: false, ms: Date.now() - t0, err: String(e?.message ?? e) });
    console.error(`❌ ${name} — ${String(e?.message ?? e).slice(0, 300)}`);
  }
}

console.log('\n──── RESUMEN QUALITY GATE ────');
for (const r of results) {
  console.log(`${r.ok ? '✅' : '❌'} ${r.name}`);
}
console.log(failed ? 'GATE: FALLÓ' : 'GATE: PASA');
process.exit(failed ? 1 : 0);
