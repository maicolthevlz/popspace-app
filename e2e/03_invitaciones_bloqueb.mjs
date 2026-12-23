/**
 * 03 · BLOQUE B ANTE EL GATE — invitaciones de dos navegadores reales:
 *  · el anfitrión crea el espacio y un enlace de acceso (token limpio capturado
 *    de la respuesta POST — solo viaja ahí)
 *  · la invitada entra POR el enlace ?code=..&inv=.. → punto en línea en el anfitrión
 *  · RETIRAR en vivo expulsa a la invitada con mensaje honesto
 *  · REVOCAR cierra la invitación → reintentar pega con el estado inválido
 */
import { assert, newBrowser, shot, watch, BASE } from './helper.mjs';

export default async function invitacionesBloqueB() {
  const browser = await newBrowser();
  try {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const w = watch(page);

    // tokens DESDE el HTTP (el token claro de invitación nunca se pinta en el DOM)
    let code = '';
    let invite = null;
    page.on('response', async r => {
      const u = r.url();
      if (r.request().method() === 'POST' && u.endsWith('/api/spaces') && r.status() === 201) {
        try { code = (await r.json())?.space?.short_code || code; } catch { /* noop */ }
      }
      if (r.request().method() === 'POST' && u.includes('/api/spaces/') && u.includes('/invitations') && r.status() === 201) {
        try { invite = await r.json(); } catch { /* noop */ }
      }
    });

    await page.goto(BASE + '/crear');
    await page.waitForSelector('button.cta', { timeout: 25000 });
    await page.getByLabel('Nombre del espacio').fill('QA Accesos');
    await page.getByLabel('Tu nombre', {exact:true}).fill('QA Anfitrión');
    await page.locator('button.cta').first().click();
    await page.waitForTimeout(2400);
    await page.getByRole('button', {name:'Vamos a la sala',exact:true}).click();
    await page.waitForTimeout(2400);
    assert(code, 'código del espacio capturado del POST real');

    // hoja Personas + NUEVO ENLACE de acceso
    await page.goto(BASE + '/anfitrion?code=' + code);
    await page.getByRole('button', {name:'Más opciones',exact:true}).click();
    await page.waitForTimeout(900);
    await page.locator('button.note-add').filter({ hasText: 'NUEVO ENLACE' }).click();
    // El POST de invitación puede demorar bajo carga — esperarlo de verdad, no con un timeout ciego.
    if (!invite?.code) {
      try {
        await page.waitForResponse(
          r => r.request().method() === 'POST' && r.url().includes('/invitations'),
          { timeout: 12000 }
        );
        await page.waitForTimeout(300);
      } catch { /* timeout: el assert describe la falla con detalle */ }
    }
    assert(invite?.code, 'token de invitación capturado del POST real');
    await shot(page, '03a_accesos.png');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // invitada entra POR el enlace real
    const guestCtx = await browser.newContext();
    const g = await guestCtx.newPage();
    const gw = watch(g);
    const guestUrl = `${BASE}/entrar?code=${code}&inv=${invite.code}`;
    await g.goto(guestUrl);
    await g.waitForSelector('app-root', { timeout: 20000 });
    await g.waitForTimeout(900);
    await g.getByPlaceholder(/Qui.n eres/).fill('Lucía');
    await g.locator('button.join-btn').click();
    await g.waitForTimeout(2600);
    const gTxt = (await g.locator('app-root').innerText()) || '';
    assert(/en línea ahora|plan, ahora/i.test(gTxt), 'invitada dentro de la sala real');
    await shot(g, '03b_invitada.png');

    // presencia del servidor: 2 en línea en el anfitrión
    await page.goto(BASE + '/anfitrion?code=' + code);
    await page.getByRole('button', {name:'Más opciones',exact:true}).click();
    await page.waitForTimeout(1800);
    const dots = await page.locator('.presence-dot.person-online').count();
    assert(dots === 2, `2 puntos de conexión viva (hay ${dots})`);
    await shot(page, '03c_online.png');

    // RETIRAR en vivo → expulsión server-side (capturar el flash mientras vive)
    await page.locator('button.manage--danger').filter({ hasText: 'RETIRAR' }).first().click();
    await g.waitForTimeout(900);
    const gFlash = await g.locator('.toast').first().textContent().catch(() => null);
    await g.waitForTimeout(2200);
    const backHome = (await g.evaluate(() => location.pathname)) === '/';
    assert(backHome, 'invitada expulsada hacia el inicio');
    assert(/ACCESO|ANFITRI/i.test(gFlash ?? ''), `flash honesto de expulsión (recibido: ${gFlash})`);
    await guestCtx.close();

    // REVOCAR la invitación → reuso imposible
    await page.waitForTimeout(600);
    const revoke = page.locator('button.manage--danger').filter({ hasText: 'REVOCAR' }).first();
    const visible = await revoke.isVisible().catch(() => false);
    if (visible) {
      await revoke.click();
      await page.waitForTimeout(1300);
    }
    const guest2Ctx = await browser.newContext();
    const g2 = await guest2Ctx.newPage();
    await g2.goto(guestUrl);
    await g2.waitForSelector('app-root', { timeout: 20000 });
    await g2.waitForTimeout(800);
    await g2.getByPlaceholder(/Qui.n eres/).fill('Anónima');
    await g2.locator('button.join-btn').click();
    await g2.waitForTimeout(1500);
    const err = ((await g2.locator('app-root').innerText()) || '').match(/ESTA INVITACIÓN[^\n]*/)?.[0] ?? '';
    assert(/INVITACI/.test(err), `mensaje honesto de invitación muerta (recibido: ${err})`);
    await guest2Ctx.close();

    assert(w.errors.length === 0, `0 errores de consola del anfitrión (hay ${w.errors.length}: ${w.errors[0] ?? ''})`);
    assert(gw.errors.length === 0, `0 errores de consola de la invitada (hay ${gw.errors.length}: ${gw.errors[0] ?? ''})`);
    await ctx.close();
    return { onlineDots: dots, expulsada: backHome, reuso: 'bloqueado' };
  } finally {
    await browser.close();
  }
}
