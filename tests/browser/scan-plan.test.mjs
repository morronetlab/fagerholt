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
  let uploaded=false,published=null,attempts=0,statusAttempts=0;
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
    if(action==='list'){if(uploaded&&++statusAttempts===1)return route.fulfill({status:503,json:{error:'Status unavailable'}});return route.fulfill({json:{versions:uploaded?[{id,status:'review',version:1,files:[{mime}],draft:{plan,warnings:['Kontroller dato']}}]:[]}});}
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
  await page.getByText('Dokumentet er klart.',{exact:false}).waitFor();
  if(mime==='image/jpeg')await page.getByRole('img',{name:'Valgt bilde 1'}).waitFor();
  await upload.click();
  await page.getByText('Midlertidig opplastingsfeil',{exact:true}).waitFor();
  assert.equal(await upload.isEnabled(),true,'Upload must be available for retry');
  await upload.click();
  await page.getByText('Midlertidig problem med status.',{exact:false}).waitFor();
  await page.getByText('Kontroller dato',{exact:true}).waitFor({timeout:15000});
  assert.ok(statusAttempts>=2,'Status polling must recover without another click');
  const publish=page.getByRole('button',{name:'Godkjenn og bruk ukeplan'});
  assert.equal(await publish.isDisabled(),true);
  await page.getByText('Se eller korriger alle opplysninger',{exact:true}).click();
  await page.getByLabel('Lekse',{exact:true}).fill('Les side 13');
  await page.getByLabel('Jeg har kontrollert originalen',{exact:false}).check();
  await publish.click();
  await page.locator('body[data-published=yes]').waitFor({state:'attached'});
  await page.getByRole('dialog',{name:'Skann ukeplan'}).waitFor({state:'detached'});
  assert.equal(attempts,2);assert.ok(published,'Approval request must have reached the server');
  assert.equal(published.confirmed,true);assert.equal(published.plan.homework[0].text,'Les side 13');
 }finally{await browser.close();await server.close();}
});

// Use the actual application markup and stylesheet cascade, but not auth or live data.
test('guardian scan action is outside sticky navigation and stays within the summary on narrow phones',async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:320,height:720}});
  await page.route('**/*',route=>route.request().resourceType()==='script'?route.abort():route.continue());
  await page.goto(server.baseURL+'/index.html');
  await page.evaluate(()=>{
   document.documentElement.classList.add('skoleuka-route-ready');document.body.classList.add('guardian-plan-active');
   for(const id of ['app-view','guardian-plan-toolbar','guardian-plan-summary','guardian-scan-plan'])document.getElementById(id).hidden=false;
   document.getElementById('guardian-plan-profiles').innerHTML='<button>Testbarn med langt navn</button><button>Testbarn 2</button>';
  });
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:720});
   const result=await page.evaluate(()=>{const b=document.getElementById('guardian-scan-plan'),s=document.getElementById('guardian-plan-summary'),t=document.getElementById('guardian-plan-toolbar');const r=b.getBoundingClientRect(),sr=s.getBoundingClientRect(),tr=t.getBoundingClientRect();return {inside:s.contains(b),outside:!t.contains(b),width:r.width,height:r.height,within:r.left>=sr.left-1&&r.right<=sr.right+1,below:r.top>=tr.bottom,position:getComputedStyle(b).position};});
   assert.ok(result.inside&&result.outside&&result.within&&result.below,JSON.stringify(result));assert.equal(result.position,'static');assert.ok(result.height>=44&&result.width>0);
  }
 }finally{await browser.close();await server.close();}
});

test('automatically published scan refreshes the family without approval click and offers optional editing',async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:840}});
  const cal=schoolCalendar(),child={id:'00000000-0000-4000-8000-000000000011',name:'Testbarn',school:'fagerholt',grade:'3'};
  const familyId='00000000-0000-4000-8000-000000000010',id='00000000-0000-4000-8000-000000000012';
  const scope=scanScope({family_id:familyId,school_id:child.school,grade:child.grade},cal.year,cal.week);
  let plan=approvedScanPlan({homework:[{text:'Les side 12',subject:'Norsk'}]},scope,id,{automatic:true}),uploaded=false,edited=false,reads=0;
  await page.route(origin+'/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><link rel="stylesheet" href="/scan-plan.css"></head><body><script type="module">import {initScanPlanUI} from "/scan-plan-ui.mjs";const cloud={familyId:'+JSON.stringify(familyId)+',client:{session:{user:{id:"fixture"},access_token:"fixture-token"},ensureSession:async()=>{}}};const ui=initScanPlanUI({getCloud:()=>cloud,onChanged:()=>document.body.dataset.published="yes"});ui.open('+JSON.stringify(child)+','+JSON.stringify(cal)+');</script></body></html>'});
   if(u.pathname==='/api/scan-plan'){
    const action=u.searchParams.get('action');
    if(action==='capability')return route.fulfill({json:{enabled:true}});
    if(action==='upload'){assert.match(request.postData(),/name="autoPublish"\r?\n\r?\ntrue/);uploaded=true;return route.fulfill({status:202,json:{version:{id,status:'processing'}}});}
    if(action==='list'){if(!uploaded)return route.fulfill({json:{versions:[]}});if(++reads===1)return route.fulfill({json:{versions:[{id,status:'review',draft:{autoPendingUntil:Date.now()+30000}}]}});return route.fulfill({json:{versions:[{id,status:'approved',version:1,updatedAt:'fixture',files:[{mime:'application/pdf'}],plan}]}});}
    if(action==='edit'){const d=request.postDataJSON();assert.equal(d.updatedAt,'fixture');assert.equal(d.plan.homework[0].text,'Les side 13');edited=true;plan=d.plan;return route.fulfill({json:{plan}});}
    return route.fulfill({status:400,json:{error:'unexpected '+action}});
   }
   const local=await fetch(server.baseURL+u.pathname);
   return route.fulfill({status:local.status,contentType:local.headers.get('content-type')||'text/plain',body:Buffer.from(await local.arrayBuffer())});
  });
  await page.goto(origin+'/fixture');
  await page.locator('input[type=file][multiple]').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 synthetic browser file')});
  await page.getByRole('button',{name:'Tolk ukeplan med AI'}).click();
  await page.getByText('Automatisk publisert ukeplan',{exact:false}).waitFor({timeout:15000});
  assert.equal(await page.getByRole('button',{name:'Godkjenn og bruk ukeplan'}).count(),0);
  await page.locator('body[data-published=yes]').waitFor({state:'attached'});
  await page.getByRole('button',{name:'Rediger ukeplan'}).click();
  await page.getByLabel('Lekse',{exact:true}).fill('Les side 13');
  await page.getByRole('button',{name:'Lagre endringer'}).click();
  await page.getByText('Endringene er lagret.',{exact:true}).waitFor();assert.equal(edited,true);
 }finally{await browser.close();await server.close();}
});

test('manual scan status shows busy feedback, retains button during unchanged polling and updates when complete',async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:840}});
  const cal=schoolCalendar(),child={id:'00000000-0000-4000-8000-000000000011',name:'Testbarn',school:'fagerholt',grade:'3'};
  const familyId='00000000-0000-4000-8000-000000000010',id='00000000-0000-4000-8000-000000000012';
  const scope=scanScope({family_id:familyId,school_id:child.school,grade:child.grade},cal.year,cal.week);
  const plan=approvedScanPlan({homework:[{text:'Les side 12',subject:'Norsk'}]},scope,id,{automatic:true});
  let reads=0,done=false,release=null,uploads=0,hold=false;
  await page.route(origin+'/**',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><link rel="stylesheet" href="/scan-plan.css"></head><body><script type="module">import {initScanPlanUI} from "/scan-plan-ui.mjs";const cloud={familyId:'+JSON.stringify(familyId)+',client:{session:{user:{id:"fixture"},access_token:"fixture-token"},ensureSession:async()=>{}}};initScanPlanUI({getCloud:()=>cloud,onChanged:()=>document.body.dataset.published="yes"}).open('+JSON.stringify(child)+','+JSON.stringify(cal)+');</script></body></html>'});
   if(u.pathname==='/api/scan-plan'){
    const action=u.searchParams.get('action');
    if(action==='capability')return route.fulfill({json:{enabled:true}});
    if(action==='upload'){uploads++;return route.fulfill({status:400,json:{error:'Unexpected upload'}});}
    if(action==='list'){reads++;if(hold)await new Promise(resolve=>{release=resolve;});return route.fulfill({json:{versions:[{id,status:done?'approved':'analyzing',version:1,files:[],plan:done?plan:undefined}]}});}
   }
   const local=await fetch(server.baseURL+u.pathname);
   return route.fulfill({status:local.status,contentType:local.headers.get('content-type')||'text/plain',body:Buffer.from(await local.arrayBuffer())});
  });
  await page.goto(origin+'/fixture');
  const button=page.locator('[data-scan-check]');
  await button.waitFor();
  await page.getByText('Sist sjekket kl.',{exact:false}).waitFor();
  await button.evaluate(el=>el.dataset.testIdentity='same-node');
  hold=true;await button.click();
  await page.getByRole('button',{name:'Sjekker status …'}).waitFor();
  assert.equal(await button.isDisabled(),true);
  await page.waitForFunction(()=>document.querySelector('[data-scan-status]').textContent==='Sjekker status …');
  for(let i=0;!release&&i<100;i++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.ok(release,'Manual status request must reach API');hold=false;release();release=null;
  await page.getByText('Status sjekket. AI arbeider fortsatt',{exact:false}).waitFor();
  assert.equal(await button.getAttribute('data-test-identity'),'same-node');
  assert.equal(await button.isEnabled(),true);
  done=true;await button.click();
  await page.getByText('Automatisk publisert ukeplan',{exact:false}).waitFor();
  await page.locator('body[data-published=yes]').waitFor({state:'attached'});
  assert.ok(reads>=3);assert.equal(uploads,0);
 }finally{await browser.close();await server.close();}
});
