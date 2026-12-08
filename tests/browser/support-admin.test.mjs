import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer} from './static-server.mjs';
test('support demo is isolated and usable, with family and child views on mobile and desktop',async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  for(const width of [390,1200]){
   const context=await browser.newContext({viewport:{width,height:900}});
   try{
    const page=await context.newPage(),errors=[],api=[];
    page.on('pageerror',e=>errors.push(e.message));await page.route('**/.netlify/functions/**',r=>{api.push(r.request().url());return r.abort();});
    await page.goto(server.baseURL+'/drift/brukere/');
    await page.getByRole('button',{name:'Test med fiktiv familie'}).click();
    await page.getByRole('button',{name:'Vis som familie'}).click();
    await page.locator('#snapshot').getByRole('heading',{name:'Eksempelfamilien'}).waitFor();
    assert.equal(await page.locator('.family-table tbody tr').count(),1);
    assert.equal(await page.locator('#mfa-form').count(),0);
    await page.getByRole('button',{name:'Barnevisning · Eksempelbarn 1'}).click();
    assert.equal(await page.getByText('22 XP · 28 XP til neste nivå',{exact:true}).count(),1);
    await page.getByText('Synkronisering og diagnostikk',{exact:true}).click();
    assert.ok(await page.getByText('Belønningshendelser denne uken: 3 · 12 XP').isVisible());
    assert.equal(await page.locator('#snapshot input').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),true);
    await page.getByRole('button',{name:'Lås administrasjon'}).click();
    assert.equal(await page.locator('#snapshot').textContent(),'');assert.equal(await page.locator('#families').textContent(),'');
    assert.deepEqual(api,[]);assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(()=>localStorage.getItem('ukeplanen.cloud.session.v1')),null);
   }finally{await context.close();}
  }
 }finally{await browser.close();await server.close();}
});
