import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const BASE = process.env.POPSPACE_E2E_URL || 'http://127.0.0.1:4302';
const OUT = '../docs/validation/product-app';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const checks = [],
  errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
async function noBar() {
  assert.equal(await page.locator('popspace-demo-bar').count(), 0);
}
async function capture(name) {
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' overflow',
  );
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
}
try {
  await page.goto(BASE);
  await page.getByRole('heading', { name: 'Mis espacios', exact: true }).waitFor();
  await noBar();
  assert.equal(await page.locator('.my-card').count(), 0);
  await capture('home-empty');
  await page.locator('.my-demo').click();
  await page.locator('popspace-demo-bar').waitFor();
  await page.getByRole('heading', { name: /Viaje a Guatapé/ }).waitFor();
  await capture('permanent-demo');
  await page.getByRole('button', { name: 'Generar un QR', exact: true }).click();
  await page.getByRole('button', { name: 'Generar QR', exact: true }).click();
  await page.locator('.qs-result').waitFor();
  assert.equal(await page.getByLabel('Contenido del QR', { exact: true }).inputValue(), BASE + '/sala?demo=guatape');
  await page.getByRole('button', { name: 'Salir de la demo', exact: true }).click();
  await page.locator('.my-demo').waitFor();
  await noBar();
  await page.goto(BASE + '/sala');
  await page.waitForURL(BASE + '/');
  checks.push('fresh-home-permanent-demo-exclusive-bar-route-guard');

  await page.getByRole('button', { name: 'Crear un Popspace', exact: true }).click();
  assert.equal(await page.getByLabel('Nombre del espacio', { exact: true }).inputValue(), '');
  await page.getByRole('button', { name: 'Crear Popspace', exact: true }).click();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('Nombre del espacio', { exact: true }).fill('Nuestro encuentro original');
  await page.getByLabel('Tu nombre', { exact: true }).fill('Andrea');
  await page.getByRole('button', { name: 'Crear Popspace', exact: true }).click();
  await page.waitForURL('**/creado?code=*');
  const code = new URL(page.url()).searchParams.get('code');
  await noBar();
  assert.match(await page.locator('.card-people').innerText(), /1 persona/);
  assert.ok(!(await page.locator('main').innerText()).includes('Guatapé'));
  await page.getByRole('button', { name: 'Vamos a la sala', exact: true }).click();
  await page.getByText('El primer plan lo ponen ustedes', { exact: true }).waitFor();
  await capture('personal-room-empty');
  const demoPhotos = await page
    .locator('app-photo img')
    .evaluateAll((imgs) => imgs.filter((i) => i.getAttribute('src')?.startsWith('photos/')).length);
  assert.equal(demoPhotos, 0);
  await page.goto(BASE);
  await page.locator('.my-card').first().waitFor();
  await page.reload();
  await page.getByRole('heading', { name: /Nuestro encuentro original/ }).waitFor();
  await page.locator('.my-demo').waitFor();
  await noBar();
  await capture('home-personal');
  await page.locator('.my-card-main').click();
  await page.waitForURL('**/sala?code=' + code);
  checks.push('real-create-empty-state-neutral-artwork-persist-reopen');

  await page.goto(BASE + '/qr?code=' + code);
  await page.locator('select[name=purpose]').selectOption('agenda');
  await page.getByRole('button', { name: 'Generar QR', exact: true }).click();
  await page.locator('.qs-result').waitFor();
  const invitation = await page.getByLabel('Contenido del QR', { exact: true }).inputValue();
  assert.equal(new URL(invitation).pathname, '/enlace');
  for (const [format, magic] of [
    ['PNG', '89504e470d0a1a0a'],
    ['SVG', null],
  ]) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar ' + format, exact: true }).click();
    const download = await pending;
    const bytes = await readFile(await download.path());
    if (magic) assert.equal(bytes.subarray(0, 8).toString('hex'), magic);
    else assert.match(bytes.toString(), /<svg.*<path/s);
    await download.saveAs(`${OUT}/space-qr.${format.toLowerCase()}`);
  }
  await capture('qr-space');
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const gp = await guest.newPage();
  gp.on('pageerror', e => errors.push(e.message));
  await gp.goto(invitation);
  await gp.getByRole('button', { name: 'Entrar sin cuenta', exact: true }).click();
  await gp.getByLabel('¿Cómo quieres aparecer?', { exact: true }).fill('Laura');
  await gp.getByRole('button', { name: 'Entrar al Popspace', exact: true }).click();
  await gp.waitForURL('**/plan?code=' + code);
  assert.equal(await gp.locator('popspace-demo-bar').count(), 0);
  await gp.goto(BASE + '/qr?code=' + code);
  await gp.getByRole('button', { name: 'Generar QR', exact: true }).click();
  await gp.getByRole('alert').waitFor();
  assert.match(await gp.getByRole('alert').innerText(), /anfitrión/);
  await guest.close();
  checks.push('space-qr-png-svg-guest-join-purpose-agenda');

  await page.getByRole('button', { name: 'Enlace', exact: true }).click();
  await page.getByLabel('Enlace para compartir', { exact: true }).fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Generar QR', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.locator('.qs-result').count(), 0);
  await page
    .getByLabel('Enlace para compartir', { exact: true })
    .fill('https://example.com/nuestro-plan');
  await page.getByRole('button', { name: 'Generar QR', exact: true }).click();
  await page.locator('.qs-result').waitFor();
  assert.equal(
    await page.getByLabel('Contenido del QR', { exact: true }).inputValue(),
    'https://example.com/nuestro-plan',
  );
  await page.getByRole('button', { name: 'Texto', exact: true }).click();
  await page
    .getByLabel('Texto para compartir', { exact: true })
    .fill('Nos vemos a las 7. ¡Trae tu mejor historia!');
  await page.getByRole('button', { name: 'Generar QR', exact: true }).click();
  await page.locator('.qs-result').waitFor();
  assert.match(await page.getByLabel('Contenido del QR', { exact: true }).inputValue(), /¡Trae/);
  await capture('qr-text');
  checks.push('qr-url-validation-and-unicode-text');

  // An uploaded cover belongs to this room; switching rooms must not leak it.
  await page.goto(BASE + '/crear');
  await page.getByLabel('Nombre del espacio', { exact: true }).fill('Cena de los viernes');
  assert.equal(await page.getByLabel('Tu nombre', { exact: true }).inputValue(), 'Andrea');
  await page.locator('input[type=file]').setInputFiles({
    name: 'mi-portada.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJ1cAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await page.getByRole('button', { name: 'Crear Popspace', exact: true }).click();
  await page.waitForURL('**/creado?code=*');
  const second = new URL(page.url()).searchParams.get('code');
  assert.notEqual(second, code);
  await page.waitForFunction(() =>
    [...document.querySelectorAll('app-photo img')].some((i) => i.src.startsWith('blob:')),
  );
  await page.goto(BASE);
  await page.locator('.my-card').nth(1).waitFor();
  assert.equal(await page.locator('.my-card').count(), 2);
  await page.getByRole('heading', { name: /Nuestro encuentro original/ }).click();
  await page.waitForURL('**/sala?code=' + code);
  await page.getByText('El primer plan lo ponen ustedes', { exact: true }).waitFor();
  assert.ok(!(await page.locator('main').innerText()).includes('Cena de los viernes'));
  checks.push('custom-cover-local-alias-multiple-spaces-isolation');

  await ctx.setOffline(true);
  await page.getByRole('button', { name: 'Mis espacios', exact: true }).click();
  await page.getByText('Sin conexión · vuelve a intentarlo', { exact: true }).first().waitFor();
  assert.ok(await page.evaluate((c) => !!localStorage.getItem('popspace.tok.' + c), code));
  await ctx.setOffline(false);
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await page.waitForFunction(
    () => !document.body.innerText.includes('Sin conexión · vuelve a intentarlo'),
  );
  checks.push('offline-preserves-access-and-retries');

  await page.goto(BASE + '/sala?code=' + code);
  await page.getByRole('button', { name: 'Tiempo restante del espacio', exact: true }).click();
  const extension = page.waitForResponse(r => r.url().endsWith('/studio/extend') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Extender · 7 días', exact: true }).click();
  assert.equal((await extension).status(), 200);
  await page.locator('.panel').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Tiempo restante del espacio', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar contenido antes del cierre', exact: true }).click();
  await page.waitForURL('**/cierre?code=' + code);
  await page.getByRole('button', { name: /Solo recuerdos/ }).click();
  await page.waitForURL(BASE + '/');
  await page.getByRole('heading', { name: /Nuestro encuentro original/ }).waitFor();
  checks.push('real-timer-extension-and-return-without-fake-deletion');

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(BASE);
  await page.locator('.my-card').first().waitFor();
  await capture('home-desktop');
  await page.goto(BASE + '/qr');
  await page.locator('.qs-form').waitFor();
  await capture('qr-desktop');
  checks.push('mobile-desktop-no-horizontal-overflow');
  assert.deepEqual(errors, []);
  await writeFile(`${OUT}/result.json`, JSON.stringify({ checks, errors }, null, 2));
  console.log(JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
} finally {
  await browser.close();
}
