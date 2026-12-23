/** Demo previews keep the current editorial identity and never claim persistence. */
import { assert,newBrowser,shot,watch,BASE } from './helper.mjs';
export default async function demoIntacto(){
 const browser=await newBrowser();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});const w=watch(page);
  await page.goto(BASE+'/sala?demo=guatape');await page.getByText('Mismas personas. Más historias. ♡',{exact:true}).waitFor();
  const t=await page.locator('app-root').innerText();
  assert(t.includes('Vista de ejemplo'),'demo explicitly identified');
  assert(t.includes('El plan, ahora')&&t.includes('Más formas de estar juntos'),'editorial dashboard sections');
  assert((await page.locator('.rm-modules button').count())===6,'all six experience doors');
  assert(!t.includes('FASE C'),'no stale implementation labels');
  await page.locator('.rm-shortcuts').getByRole('button',{name:'Galería',exact:true}).click();
  assert(new URL(page.url()).pathname==='/galeria','gallery navigation');
  assert(w.errors.length===0,'no console errors');await shot(page,'01_demo_editorial.png');
  return {editorial:true,demoLabel:true,navigation:true};
 }finally{await browser.close();}
}
