import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer} from './static-server.mjs';
import {demoComparison} from '../../lib/ai-v7-comparison.mjs';
import {betaSourceLibrary} from '../../lib/ai-v7-source-library.mjs';
import {readFile} from 'node:fs/promises';
test('drift preview demo, category filtering, manual assessment, download and logout without any paid call',async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  for(const width of [390,1200]){
   const context=await browser.newContext({viewport:{width,height:850},acceptDownloads:true});
   try{
    const page=await context.newPage(),errors=[],paid=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/api/operations-health',r=>r.fulfill({json:{checkedAt:'2026-12-08T12:00:00Z',schools:[],totalSchools:0,observedGrades:0,attentionGrades:0}}));
    await page.route('**/.netlify/functions/ai-v7-beta*',r=>r.fulfill({json:new URL(r.request().url()).searchParams.has('demo')?{comparison:demoComparison(),paidAllowed:false,publicationAllowed:false}:{mode:'legacy',preview:true,paidAllowed:false,rows:[],sourceLibrary:betaSourceLibrary,publicationAllowed:false}}));
    await page.route('**/.netlify/functions/ai-v7-beta-background',r=>{paid.push(r.request().url());return r.abort();});
    await page.goto(server.baseURL+'/drift/');
    await page.locator('#ops-token').fill('fixture-token-at-least-24-chars');
    await page.getByRole('button',{name:'Åpne oversikt'}).click();
    await page.getByRole('button',{name:'Test sammenligning med eksempeldata'}).click();
    const box=page.locator('#beta-manual-review');
    await box.getByRole('heading',{name:'Demonstrasjon – oppdiktet ukeplan'}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Start én betalt skyggetest'}).count(),0);
    await box.getByLabel('Kategori',{exact:true}).selectOption('homework');
    const cards=box.locator('.beta-difference').filter({has:page.getByRole('heading',{name:'A · Dagens motor'})});
    assert.equal(await cards.count(),2);
    await cards.first().getByLabel('Din vurdering').selectOption('legacy');
    await cards.first().getByLabel('Merknad (valgfritt)').fill('Testvurdering');
    await box.getByLabel('Vis bare forskjeller').uncheck();
    assert.equal(await cards.count(),3);
    await box.getByPlaceholder('Hva mangler i begge motorer? Siter originalen om mulig.').fill('Husk refleks');
    await box.getByRole('button',{name:'Legg til observasjon'}).click();
    const dl=page.waitForEvent('download');await box.getByRole('button',{name:'Last ned manuell vurdering (JSON)'}).click();
    const download=await dl,exported=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(exported.demo,true);assert.equal(exported.reviewed,1);assert.equal(exported.manualReference,false);assert.equal(exported.missingInBoth[0].text,'Husk refleks');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),true);
    await page.getByRole('button',{name:'Lås oversikten'}).click();
    assert.equal(await box.isVisible(),false);assert.equal(await box.textContent(),'');assert.deepEqual(paid,[]);assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
 }finally{await browser.close();await server.close();}
});
