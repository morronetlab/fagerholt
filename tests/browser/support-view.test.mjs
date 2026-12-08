import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {startStaticServer} from './static-server.mjs';
import {familyWeekCalendar} from '../../public/shared/calendar.mjs';

test('actual guardian and child app render the synthetic family in isolated support frames',async()=>{
 execFileSync(process.execPath,['scripts/prepare-support-view.mjs']);
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1200,height:900}});
  try{
   const page=await context.newPage();
   const origin=server.baseURL,cal=familyWeekCalendar(new Date(),'Europe/Oslo');
   const family={id:'fixture-family',name:'Testfamilie'},child={id:'fixture-child',name:'Testbarn',school:'fagerholt',grade:'3',group:'Rød'};
   const view={family,calendar:cal,children:[{id:child.id,family_id:family.id,nickname:child.name,school_id:child.school,grade:child.grade,group_name:child.group}],homework:[],packing:[],schedule:[],activities:[],plans:[{schoolId:child.school,grade:child.grade,year:cal.year,week:cal.week,status:'ok',days:{},homework:[],notices:[]}],childViews:[{child,year:cal.year,week:cal.week,progress:[],packing:[],activities:[],companion:{exists:true,enabled:true,figure:'pixel',xp:22,accessory:'scarf',unlocked:['scarf']},setupStatus:'installed'}]};
   await page.route(origin+'/**',async route=>{
    const u=new URL(route.request().url());
    if(u.pathname==='/fixture'){
     const body='<html><body><iframe sandbox="allow-scripts" src="/support-view/guardian/?view=00000000-0000-4000-8000-000000000001"></iframe></body></html>';
     return route.fulfill({contentType:'text/html',body});
    }
    const local=await fetch(origin+u.pathname);
    return route.fulfill({status:local.status,contentType:local.headers.get('content-type')||'text/plain',headers:{'access-control-allow-origin':'*',...(u.pathname.startsWith('/support-view/')&&u.pathname.endsWith('/')?{'content-security-policy':"default-src 'none'; script-src 'self' "+origin+"; style-src 'self' 'unsafe-inline' "+origin+"; img-src 'self' data: blob: "+origin+"; media-src 'self' blob: "+origin+"; font-src 'self' "+origin+"; connect-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'"}:{})},body:Buffer.from(await local.arrayBuffer())});
   });
   await page.addInitScript(({view,origin})=>{
    if(window!==window.top)return;
    addEventListener('message',event=>{
     if(event.source!==document.querySelector('iframe')?.contentWindow||event.origin!=='null')return;
     if(event.data?.type==='skoleuka:support-view-ready')event.source.postMessage({type:'skoleuka:support-view-data',view,nonce:event.data.nonce},'*');
     if(event.data?.type==='skoleuka:guardian-demo-ready')event.source.postMessage({type:'skoleuka:guardian-demo-snapshot',snapshot:view.childViews[0]},'*');
     if(event.data?.type==='skoleuka:support-public-read')event.source.postMessage({type:'skoleuka:support-public-result',id:event.data.id,status:503,body:{}},'*');
    });
   },{view,origin});
   await page.goto(origin+'/fixture');
   const frame=page.frameLocator('iframe');
   await frame.locator('html.skoleuka-route-ready').waitFor({timeout:20000});
   await frame.locator('#family-view').waitFor({state:'visible',timeout:15000});
   await frame.locator('#family-cards [data-child-id="fixture-child"]').waitFor({state:'visible',timeout:15000});
   assert.match(await frame.locator('#family-cards [data-child-id="fixture-child"]').innerText(),/Testbarn/);
   assert.equal(await page.evaluate(()=>document.querySelector('iframe').contentDocument),null);
   await page.locator('iframe').evaluate(f=>f.src='/support-view/child/?demo=1&view=00000000-0000-4000-8000-000000000002');
   await frame.locator('#child-ready').waitFor({timeout:20000});
   assert.ok(await frame.locator('#child-ready').isVisible());
  }finally{await context.close();}
 }finally{await browser.close();await server.close();}
});
