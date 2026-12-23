#!/usr/bin/env node
/**
 * check-tokens — contraste WCAG 2.1 de los pares de tokens del sistema de
 * diseño, en tema claro y oscuro. Lee los valores reales de src/styles.scss
 * (el :root principal y :root[data-theme='dark']), así que si alguien cambia
 * un color, esta comprobación lo ve.
 *
 *   npm run check:tokens        → sale con código 1 si un par obligatorio falla
 *
 * Mínimos: 4.5:1 para texto normal, 3:1 para texto grande o elementos de
 * interfaz (WCAG 1.4.3 y 1.4.11). Los pares marcados `known` son problemas ya
 * conocidos que se reportan sin romper la comprobación.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const scss = readFileSync(join(here, '..', 'src', 'styles.scss'), 'utf8');

function block(selectorRe) {
  const m = scss.match(selectorRe);
  if (!m) throw new Error('No encontré el bloque ' + selectorRe);
  let i = m.index + m[0].length, depth = 1, start = i;
  for (; i < scss.length && depth; i++) {
    if (scss[i] === '{') depth++;
    else if (scss[i] === '}') depth--;
  }
  const body = scss.slice(start, i - 1).replace(/\/\*[\s\S]*?\*\//g, '');
  const vars = {};
  for (const d of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[d[1]] = d[2].trim();
  return vars;
}

const light = block(/^:root\s*\{/m);
const dark = { ...light, ...block(/^:root\[data-theme='dark'\]\s*\{/m) };

function resolve(vars, v, depth = 0) {
  if (depth > 8) throw new Error('var() circular: ' + v);
  return v.replace(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/g, (_, name, fb) =>
    resolve(vars, vars[name] ?? fb ?? '', depth + 1));
}

function rgba(str) {
  const s = str.trim();
  let m;
  if ((m = s.match(/^#([0-9a-f]{3,8})$/i))) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map(c => c + c).join('');
    const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    return [...n, h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  if ((m = s.match(/^rgba?\(([^)]+)\)$/i))) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  }
  throw new Error('Color que no sé leer: ' + str);
}

const over = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3]));
function lum([r, g, b]) {
  const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(vars, fgTok, bgTok) {
  const bg = rgba(resolve(vars, `var(${bgTok})`));
  const fg = over(rgba(resolve(vars, `var(${fgTok})`)), bg);
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

// [texto, fondo, mínimo, nota]
const PAIRS = [
  ['--ink', '--cream', 4.5], ['--ink', '--paper', 4.5], ['--ink', '--paper-warm', 4.5],
  ['--ink', '--paper-tint', 4.5], ['--ink', '--gentle', 4.5], ['--ink', '--sand', 4.5],
  ['--ink', '--glow', 4.5],
  ['--ink-soft', '--cream', 4.5], ['--ink-soft', '--paper', 4.5],
  ['--ink-faint', '--paper', 3, 'solo metadatos y texto grande'],
  ['--ink-faint', '--cream', 3, 'solo metadatos y texto grande'],
  ['--on-dark', '--surface-inverse', 4.5], ['--on-dark-cream', '--surface-inverse', 4.5],
  ['--link', '--paper', 3, 'enlaces subrayados'],
  ['--orange-text', '--cream', 4.5], ['--orange-text', '--paper', 4.5], ['--orange-text', '--paper-warm', 4.5],
  ['--danger', '--cream', 3, 'naranja de marca: texto grande o iconos', 'known'],
  ['--danger', '--paper', 3, 'naranja de marca: texto grande o iconos', 'known'],
];

let failed = 0;
for (const [name, vars] of [['claro', light], ['oscuro', dark]]) {
  console.log(`\nTema ${name}`);
  for (const [fg, bg, min, note = '', known] of PAIRS) {
    const r = contrast(vars, fg, bg);
    const ok = r >= min;
    const tag = ok ? 'ok  ' : known ? 'aviso' : 'FALLA';
    if (!ok && !known) failed++;
    console.log(`  ${tag} ${fg.padEnd(16)} sobre ${bg.padEnd(14)} ${r.toFixed(2)}:1 (mín ${min})${note ? ' · ' + note : ''}`);
  }
}
const brand = contrast(light, '--danger', '--cream');
console.log(`\nNaranja de marca como texto pequeño sobre crema: ${brand.toFixed(2)}:1 (WCAG pide 4.5). Úsalo en texto grande, iconos o fondos.`);
if (failed) {
  console.error(`\n${failed} par(es) obligatorios por debajo del mínimo.`);
  process.exit(1);
}
console.log('\nTodos los pares obligatorios cumplen.');
