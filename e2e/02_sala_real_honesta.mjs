/** Real rooms show their own members and empty states, never demo content. */
import { assert,newBrowser,shot,watch,BASE } from './helper.mjs';
export default async function salaRealHonesta(){
 const browser=await newBrowser();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});const w=watch(page);
  await page.goto(BASE+'/crear');await page.getByLabel('Nombre del espacio').fill('QA Puerta Honesta');
  await page.getByLabel('Tu nombre',{exact:true}).fill('QA Anfitrión');
  await page.getByRole('button',{name:'Crear Popspace',exact:true}).click();await page.waitForURL('**/creado?code=*');
  await page.getByRole('button',{name:'Vamos a la sala',exact:true}).click();await page.locator('.rm-group').waitFor();
  await page.getByText('El primer plan lo ponen ustedes',{exact:true}).waitFor();
  const text=await page.locator('app-root').innerText();
  for(const demo of ['$500.000','SARA AÑADIÓ 4','La casa del lago','Subida a la Piedra'])assert(!text.includes(demo),'no demo '+demo);
  assert(text.includes('1 persona, un mismo plan'),'real member count');
  assert(text.includes('Que empiecen los recuerdos'),'honest empty gallery');
  assert(!text.includes('FASE'),'no unavailable legacy feature labels');
  await page.getByRole('button',{name:'Tiempo restante del espacio'}).click();
  await page.getByText('EL RELOJ ES DEL SERVIDOR',{exact:false}).waitFor();await page.keyboard.press('Escape');
  await page.locator('.rm-dock').getByRole('button',{name:'Actividad',exact:true}).click();
  await page.getByText(/entró a la sala/).first().waitFor();await page.keyboard.press('Escape');
  await shot(page,'02_sala_editorial_real.png');assert(w.errors.length===0,'no console errors');
  return {ownMembers:true,emptyStates:true,serverTimer:true,activity:true};
 }finally{await browser.close();}
}
