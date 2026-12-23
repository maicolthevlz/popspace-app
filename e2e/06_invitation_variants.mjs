import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base = process.env.POPSPACE_E2E_URL || 'http://127.0.0.1:4302';
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + '/invitar?demo=guatape');
  const hashes = [];
  for (const theme of ['aventura', 'postal', 'atardecer', 'minimal']) {
    await page.getByRole('button', { name: 'Estilo ' + theme, exact: true }).click();
    await page.getByRole('button', { name: 'Crear invitación', exact: true }).click();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: /Descargar invitación como imagen/ }).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), `popspace-${theme}.png`);
    const bytes = await readFile(await download.path());
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    hashes.push(createHash('sha256').update(bytes).digest('hex'));
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
  }
  assert.equal(new Set(hashes).size, 4, 'Each invitation style produces its own image');
  console.log(
    JSON.stringify({ ok: true, invitationStyles: 4, validPngFiles: 4, distinctImages: true }),
  );
} finally {
  await browser.close();
}
