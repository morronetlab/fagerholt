import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer} from './static-server.mjs';
import {schoolCalendar} from '../../public/shared/calendar.mjs';
import {approvedScanPlan,scanScope} from '../../lib/scan-plan-core.mjs';
const origin='https://www.skoleuka.no';
for(const mime of ['image/jpeg','application/pdf']) test('scan workflow '+mime+' recovers from a transient upload failure and requires guardian approval',async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:840}});
  const cal=schoolCalendar(),child={id:'00000000-0000-4000-8000-000000000011',name:'Testbarn',school:'fagerholt',grade:'3'};
  const familyId='00000000-0000-4000-8000-000000000010',id='00000000-0000-4000-8000-000000000012';
  const scope=scanScope({family_id:familyId,school_id:child.school,grade:child.grade},cal.year,cal.week);
  const plan=approvedScanPlan({homework:[{text:'Les side 12',subject:'Norsk',dueDay:'Tirsdag'}]},scope,id,{draft:true});
  let uploaded=false,published=null,attempts=0;
  await page.route(origin+'/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/fixture'){
    return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/scan-plan.css"></head><body><script type="module">import {initScanPlanUI} from "/scan-plan-ui.mjs";const cloud={familyId:'+JSON.stringify(familyId)+',client:{session:{user:{id:"fixture"},access_token:"fixture-token"},ensureSession:async()=>{}}}; const ui=initScanPlanUI({getCloud:()=>cloud,onChanged:()=>document.body.dataset.published="yes"});ui.open('+JSON.stringify(child)+','+JSON.stringify(cal)+');</script></body></html>'});
   }
   if(u.pathname==='/api/scan-plan'){
    const action=u.searchParams.get('action');
    if(action==='capability')return route.fulfill({json:{enabled:true}});
    assert.equal(u.searchParams.get('childId'),child.id);
    assert.equal(request.headers().authorization,'Bearer fixture-token');
    if(action==='list')return route.fulfill({json:{versions:uploaded?[{id,status:'review',version:1,files:[{mime}],draft:{plan,warnings:['Kontroller dato']}}]:[]}});
    if(action==='upload'){assert.match(request.headers()['content-type'],/multipart\/form-data/);assert.ok(request.postDataBuffer().includes(Buffer.from('Content-Type: '+mime)));if(++attempts===1)return route.fulfill({status:503,json:{error:'Midlertidig opplastingsfeil'}});uploaded=true;return route.fulfill({status:202,json:{version:{id,status:'processing'}}});}
    if(action==='approve'){published=request.postDataJSON();return route.fulfill({json:{plan}});}
    return route.fulfill({status:400,json:{error:'unexpected'}});
   }
   const local=await fetch(server.baseURL+u.pathname);
   return route.fulfill({status:local.status,contentType:local.headers.get('content-type')||'text/plain',body:Buffer.from(await local.arrayBuffer())});
  });
  await page.goto(origin+'/fixture');
  await page.getByRole('dialog',{name:'Skann ukeplan'}).waitFor();
  const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=800;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,600,800);ctx.fillStyle='black';ctx.font='24px sans-serif';ctx.fillText('Ukeplan – les side 12',20,80);return c.toDataURL('image/jpeg').split(',')[1];});
  if(mime==='image/jpeg')await page.locator('input[type=file][capture]').setInputFiles({name:'fixture.jpg',mimeType:mime,buffer:Buffer.from(jpeg,'base64')});
  else await page.locator('input[type=file][multiple]').setInputFiles({name:'fixture.pdf',mimeType:mime,buffer:Buffer.from('%PDF-1.4\n% synthetic browser upload fixture\n%%EOF\n')});
  const upload=page.getByRole('button',{name:'Tolk ukeplan med AI'});
  await upload.click();
  await page.getByText('Midlertidig opplastingsfeil',{exact:true}).waitFor();
  assert.equal(await upload.isEnabled(),true,'Upload must be available for retry');
  await upload.click();
  await page.getByText('Kontroller dato',{exact:true}).waitFor();
  const publish=page.getByRole('button',{name:'Godkjenn og bruk ukeplan'});
  assert.equal(await publish.isDisabled(),true);
  await page.getByLabel('Lekse',{exact:true}).fill('Les side 13');
  await page.getByLabel('Jeg har kontrollert originalen',{exact:false}).check();
  await publish.click();
  await page.locator('body[data-published=yes]').waitFor({state:'attached'});
  await page.getByRole('dialog',{name:'Skann ukeplan'}).waitFor({state:'detached'});
  assert.equal(attempts,2);assert.ok(published,'Approval request must have reached the server');
  assert.equal(published.confirmed,true);assert.equal(published.plan.homework[0].text,'Les side 13');
 }finally{await browser.close();await server.close();}
});
