import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const BASE = process.env.POPSPACE_E2E_URL || 'http://127.0.0.1:4302';
const OUT = '../docs/validation/core-redesign';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const checks = [];
async function ready(page) {
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator('app-photo img')
    .evaluateAll((imgs) => imgs.forEach((i) => (i.loading = 'eager')));
  await page.waitForFunction(() =>
    [...document.querySelectorAll('app-photo img')].every((i) => i.complete && i.naturalWidth > 0),
  );
  await page.waitForTimeout(250);
}
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [route, name] of [
    ['/crear', 'create'],
    ['/creado', 'created'],
    ['/sala', 'room'],
    ['/congelado', 'frozen'],
  ]) {
    await page.goto(BASE + route + '?demo=guatape');
    await ready(page);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name + ' no horizontal overflow',
    );
    assert.equal(await page.locator('.ph-slot').count(), 0, name + ' images loaded');
    await page.screenshot({ path: OUT + '/' + name + '-viewport.png' });
    await page.screenshot({ path: OUT + '/' + name + '-full.png', fullPage: true });
    checks.push(name + '-mobile');
  }
  await page.goto(BASE + '/crear');
  await page.getByRole('button', { name: 'Crear Popspace', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(new URL(page.url()).pathname, '/crear');
  await page.getByRole('button', { name: 'Partido', exact: true }).click();
  await page.locator('.cr-preview-photo img').waitFor();
  assert.match(await page.locator('.cr-preview-photo img').getAttribute('src'), /^data:image/);
  await page.getByRole('button', { name: 'Viaje', exact: true }).click();
  await page.getByLabel('Nombre del espacio').fill('Escapada con mi gente');
  await page.getByLabel('Tu nombre', { exact: true }).fill('Mariana');
  await page.getByLabel('Desde', { exact: true }).fill('2026-12-12');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-10');
  await page.getByRole('button', { name: 'Crear Popspace', exact: true }).click();
  await page
    .getByText('La fecha de fin debe ser igual o posterior al inicio.', { exact: true })
    .waitFor();
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-15');
  await page.getByRole('button', { name: 'Un día 24 horas', exact: true }).click();
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/spaces') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Crear Popspace', exact: true }).click();
  const response = await created;
  assert.equal(response.status(), 201);
  const room = await response.json();
  const code = room.space.short_code;
  assert.ok(
    Math.abs(Date.parse(room.space.expires_at) - Date.parse(room.space.created_at) - 86400000) <
      1000,
    '24 hours within database timestamp precision',
  );
  await page.waitForURL('**/creado?code=*');
  await page.getByText('Mariana', { exact: true }).first().waitFor();
  assert.match(await page.locator('.card-ribbon').innerText(), /12.*15.*2026/);
  assert.match(await page.locator('.card-people').innerText(), /1 persona/);
  const qr = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar QR', exact: true }).click();
  assert.equal((await qr).suggestedFilename(), 'popspace-qr.png');
  await page.getByRole('button', { name: 'Copiar enlace', exact: true }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), new RegExp(code));
  checks.push('form-validation-live-preview-dates-persisted-24h-qr-copy');
  await page.reload();
  await page.locator('.card-ribbon').filter({ hasText: /2026/ }).waitFor();
  await page.getByRole('button', { name: 'Vamos a la sala', exact: true }).click();
  await page.locator('.rm-group').waitFor();
  assert.match(await page.locator('.rm-group').innerText(), /1 persona/);
  assert.ok(!(await page.locator('main').innerText()).includes('FASE'));
  await page.getByText('El primer plan lo ponen ustedes', { exact: true }).waitFor();
  for (const [button, path] of [
    ['Plan Vivo', '/plan'],
    ['Galería', '/galeria'],
    ['Decisiones', '/decisiones'],
    ['Personas', '/personas'],
  ]) {
    await page.goto(BASE + '/sala?code=' + code);
    await page.locator('.rm-shortcuts').getByRole('button', { name: button, exact: true }).click();
    await page.waitForURL('**' + path + '?code=' + code);
    assert.equal(new URL(page.url()).searchParams.get('code'), code);
  }
  checks.push('room-real-empty-states-shortcut-navigation');
  await page.goto(BASE + '/congelado?code=' + code);
  await ready(page);
  assert.equal(await page.locator('input,textarea').count(), 0);
  const zip = page.waitForEvent('download');
  await page.getByRole('button', { name: /Llévate todo el Popspace/ }).click();
  assert.equal((await zip).suggestedFilename(), 'popspace-recuerdos.zip');
  await page.getByRole('button', { name: /Revivir nuestro viaje/ }).click();
  await page.waitForURL('**/recap?code=' + code);
  checks.push('frozen-readonly-zip-recap');
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  for (const route of ['/crear', '/creado', '/sala', '/congelado']) {
    await desktop.goto(BASE + route + '?demo=guatape');
    await ready(desktop);
    assert.ok(await desktop.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await desktop.screenshot({ path: OUT + '/' + route.slice(1) + '-desktop.png' });
  }
  checks.push('four-desktop-views');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, checks, screenshots: OUT }));
} finally {
  await browser.close();
}
