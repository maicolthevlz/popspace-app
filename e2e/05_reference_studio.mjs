import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const BASE = process.env.POPSPACE_E2E_URL || 'http://127.0.0.1:4301';
const API = 'http://127.0.0.1:8000/api';
const OUT = '../docs/validation/reference-studio';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const results = [];
async function capture(page, route, name) {
  await page.goto(BASE + route + (route === '/' ? '' : '?demo=guatape'));
  await page.locator('app-photo img').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator('app-photo img')
    .evaluateAll((images) => images.forEach((img) => (img.loading = 'eager')));
  await page.waitForFunction(() =>
    [...document.querySelectorAll('app-photo img')].every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
  await page.locator('app-photo img').evaluateAll(async (images) => {
    await Promise.all(images.map((img) => img.decode().catch(() => {})));
  });
  await page.waitForTimeout(350);
  assert.ok(
    await page
      .locator('app-photo img')
      .evaluateAll((images) =>
        images.every(
          (img) => img.getBoundingClientRect().width > 0 && img.getBoundingClientRect().height > 0,
        ),
      ),
    name + ' collapsed photo frame',
  );
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' horizontal overflow',
  );
  assert.equal(await page.locator('.ph-slot').count(), 0, name + ' missing photos');
  await page.screenshot({ path: OUT + '/' + name + '-viewport.png' });
  await page.screenshot({ path: OUT + '/' + name + '-full.png', fullPage: true });
  results.push(name);
}
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [route, name] of [
    ['/', 'home'],
    ['/invitar', 'invitation'],
    ['/galeria', 'gallery'],
    ['/plan', 'plan'],
    ['/decisiones', 'decisions'],
    ['/personas', 'people'],
    ['/en-vivo', 'live'],
    ['/recap', 'memory'],
    ['/cierre', 'goodbye'],
  ])
    await capture(page, route, name);
  await page.goto(BASE + '/decisiones');
  await page.locator('.ds-result').click();
  await page.screenshot({ path: OUT + '/poll.png' });
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
  await page.getByRole('button', { name: 'Ver todos »', exact: true }).click();
  await page.screenshot({ path: OUT + '/ready-check.png' });
  await page.goto(BASE + '/invitar');
  await page.getByRole('button', { name: 'Crear invitación', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.screenshot({ path: OUT + '/invitation-poster.png', fullPage: true });
  await page.goto(BASE + '/cierre');
  await page.getByRole('button', { name: /Ver resumen de tu viaje/ }).click();
  await page.screenshot({ path: OUT + '/goodbye-summary.png', fullPage: true });
  const post = async (path, body, token) => {
    const r = await fetch(API + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-Popspace-Token': token } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.ok(r.ok, await r.clone().text());
    return r.json();
  };
  const room = await post('/spaces', {
    title: 'Viaje a Guatapé',
    emoji: '🌴',
    type: 'viaje',
    lifespan_secs: 86400,
    host_name: 'Mariana',
  });
  const code = room.space.short_code;
  const guest = await post('/spaces/' + code + '/join', { display_name: 'Santiago' });
  const hosts = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    guests = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['geolocation'],
      geolocation: { latitude: 6.223, longitude: -75.179 },
    });
  for (const [context, token] of [
    [hosts, room.token],
    [guests, guest.token],
  ])
    await context.addInitScript(
      ({ code, token }) => localStorage.setItem('popspace.tok.' + code, token),
      { code, token },
    );
  const host = await hosts.newPage(),
    peer = await guests.newPage();
  for (const p of [host, peer]) p.on('pageerror', (e) => errors.push(e.message));
  await host.goto(BASE + '/plan?code=' + code);
  await host.getByRole('button', { name: 'Añadir un plan', exact: true }).click();
  await host.getByRole('button', { name: 'Restaurante', exact: true }).click();
  await host.getByLabel('Título del plan').fill('Almuerzo en el Malecón');
  await host.getByLabel('Lugar', { exact: true }).fill('El Muelle');
  await host.getByRole('button', { name: /Guardar con mi grupo/ }).click();
  await host.getByRole('dialog').waitFor({ state: 'hidden' });
  await peer.goto(BASE + '/plan?code=' + code);
  await peer.getByText('Almuerzo en el Malecón', { exact: true }).waitFor();
  results.push('shared-agenda');
  await host.getByRole('button', { name: 'Checklist', exact: true }).click();
  await host.getByRole('button', { name: /Añadir a la lista/ }).click();
  await host.getByLabel('Qué llevamos').fill('Bloqueador');
  await host.getByRole('button', { name: /Guardar con mi grupo/ }).click();
  await host.getByRole('dialog').waitFor({ state: 'hidden' });
  await host.getByRole('button', { name: 'Bloqueador', exact: true }).click();
  results.push('shared-checklist');
  await host.goto(BASE + '/galeria?code=' + code);
  await host.locator('input[type=file]').setInputFiles('public/photos/kayak.png');
  await host.locator('.gl-grid .gl-tile').first().waitFor();
  await host.locator('.gl-grid .gl-tile').first().click();
  await host.getByRole('button', { name: 'Me gusta', exact: true }).click();
  await host.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await peer.goto(BASE + '/galeria?code=' + code);
  await peer.locator('.gl-grid .gl-tile').first().waitFor();
  await peer.locator('.gl-grid .gl-tile').first().click();
  await peer.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await peer.getByRole('button', { name: 'Cerrar', exact: true }).click();
  results.push('gallery-upload-viewer-likes');
  await peer.goto(BASE + '/personas?code=' + code);
  await peer.getByLabel('Nota de llegada').fill('Llegamos en 10 min');
  await peer.getByRole('button', { name: '● En camino', exact: true }).click();
  await host.goto(BASE + '/personas?code=' + code);
  await host.getByText('Llegamos en 10 min', { exact: true }).waitFor();
  await peer.getByRole('button', { name: 'Compartir mi ubicación', exact: true }).click();
  await host.goto(BASE + '/en-vivo?code=' + code);
  await host.locator('.lx-location').waitFor();
  await host
    .locator('.lx-location')
    .getByRole('button', { name: 'Santiago', exact: true })
    .waitFor();
  await peer.getByRole('button', { name: 'Dejar de compartir mi ubicación', exact: true }).click();
  await host.locator('.lx-location').waitFor({ state: 'hidden' });
  results.push('voluntary-location-share-clear');
  await host.goto(BASE + '/personas?code=' + code);
  await peer.getByRole('tab', { name: 'Chat', exact: true }).click();
  await peer.getByRole('textbox', { name: 'Mensaje al grupo' }).fill('¡Nos vemos en el muelle!');
  await peer.getByRole('button', { name: 'Enviar mensaje', exact: true }).click();
  await host.getByRole('tab', { name: 'Chat', exact: true }).click();
  await host.getByText('¡Nos vemos en el muelle!', { exact: true }).waitFor();
  results.push('travel-presence-chat');
  await host.goto(BASE + '/invitar?code=' + code);
  await host.getByLabel('Título del plan', { exact: true }).fill('Nuestro viaje a Guatapé');
  await host.getByRole('button', { name: 'Estilo postal', exact: true }).click();
  await host.getByRole('button', { name: 'Crear invitación', exact: true }).click();
  await host.getByRole('dialog').waitFor();
  const qr = host.waitForEvent('download');
  await host.getByRole('button', { name: /Descargar QR/ }).click();
  assert.equal((await qr).suggestedFilename(), 'popspace-qr.png');
  await host.getByRole('button', { name: 'Cerrar', exact: true }).click();
  const image = host.waitForEvent('download');
  await host.getByRole('button', { name: /Descargar invitación como imagen/ }).click();
  assert.equal((await image).suggestedFilename(), 'popspace-postal.png');
  results.push('invitation-design-qr-png');
  await host.goto(BASE + '/cierre?code=' + code);
  const zip = host.waitForEvent('download');
  await host.getByRole('button', { name: /Guardar todo mi Popspace/ }).click();
  assert.equal((await zip).suggestedFilename(), 'popspace-recuerdos.zip');
  const before = await fetch(API + '/spaces/' + code, {
    headers: { 'X-Popspace-Token': room.token },
  }).then((r) => r.json());
  await host.getByRole('button', { name: /Extender tiempo/ }).click();
  await host.waitForTimeout(1000);
  const after = await fetch(API + '/spaces/' + code, {
    headers: { 'X-Popspace-Token': room.token },
  }).then((r) => r.json());
  assert.equal(
    Date.parse(after.space.expires_at) - Date.parse(before.space.expires_at),
    7 * 86400000,
  );
  results.push('zip-export-extension');
  await host.goto(BASE + '/recap?code=' + code);
  await host.getByRole('button', { name: /Personalizar frase/ }).click();
  await host.getByLabel('La frase que nos llevamos').fill('Lo mejor del viaje fue la compañía.');
  await host.getByRole('button', { name: /Guardar con mi grupo/ }).click();
  await host.getByRole('dialog').waitFor({ state: 'hidden' });
  const recap = host.waitForEvent('download');
  await host.getByRole('button', { name: /Crea tu propio Recap/ }).click();
  assert.equal((await recap).suggestedFilename(), 'popspace-postal.png');
  results.push('memory-quote-png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await capture(page, '/', 'home-desktop');
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(JSON.stringify({ ok: true, checks: results, screenshots: OUT }));
} finally {
  await browser.close();
}
