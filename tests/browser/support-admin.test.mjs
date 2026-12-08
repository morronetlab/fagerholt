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

test('normal email OTP opens family table directly, non-admin is denied, no authenticator or family login',async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  for(const approved of [true,false]){
   const context=await browser.newContext({viewport:{width:1200,height:900}});
   try{
    const page=await context.newPage(),actions=[],authPaths=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const origin='https://www.skoleuka.no',supabase='https://fixture.supabase.co';
    await page.route(supabase+'/**',async route=>{
     const request=route.request(),p=new URL(request.url()).pathname;
     const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey,content-type,accept,authorization','Access-Control-Allow-Methods':'POST,GET,OPTIONS'};
     if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
     authPaths.push(p);
     if(p==='/auth/v1/otp'){assert.equal(request.postDataJSON().create_user,false);return route.fulfill({json:{},headers});}
     if(p==='/auth/v1/verify')return route.fulfill({json:{access_token:'fixture-admin-token'},headers});
     return route.fulfill({status:500,headers,json:{error:'unexpected'}});
    });
    await page.route(origin+'/**',async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.pathname==='/api/account-config')return route.fulfill({json:{enabled:true,url:supabase+'/',publishableKey:'sb_publishable_'+'a'.repeat(24)}});
     if(u.pathname==='/.netlify/functions/support-admin'){
      if(req.method()==='GET')return route.fulfill({json:{enabled:true}});
      const body=req.postDataJSON();actions.push(body.action);assert.equal(req.headers()['x-skoleuka-support-session'],'fixture-admin-token');
      if(!approved)return route.fulfill({status:403,json:{error:'no_admin_role'}});
      if(body.action==='status')return route.fulfill({json:{role:'admin',expiresAt:Date.now()+3600000}});
      if(body.action==='list')return route.fulfill({json:{families:[{id:'fixture-family',name:'Testfamilien',createdAt:'2026-12-01',children:[{school:'fagerholt',grade:'3'}]}],hasMore:false}});
      if(body.action==='snapshot'){assert.equal(body.familyId,'fixture-family');return route.fulfill({json:{family:{id:'fixture-family',name:'Testfamilien',guardianCount:1},calendar:{year:2026,week:50,capturedAt:new Date().toISOString()},children:[],activities:[],limitations:[]}});}
      return route.fulfill({status:500,json:{error:'unexpected'}});
     }
     const local=await fetch(server.baseURL+u.pathname);
     return route.fulfill({status:local.status,contentType:local.headers.get('content-type')||'text/plain',body:Buffer.from(await local.arrayBuffer())});
    });
    await page.goto(origin+'/drift/brukere/');
    await page.getByLabel('E-post',{exact:true}).fill('fixture@example.com');
    await page.getByRole('button',{name:'Send engangskode'}).click();
    await page.getByLabel('Kode fra e-post').fill('123456');
    await page.getByRole('button',{name:'Logg inn',exact:true}).click();
    if(approved){
     await page.getByRole('cell',{name:'Testfamilien'}).waitFor();
     await page.getByRole('button',{name:'Vis som familie'}).click();
     await page.locator('#snapshot').getByRole('heading',{name:'Testfamilien'}).waitFor();
     assert.deepEqual(actions,['status','list','snapshot']);
    }else{
     await page.getByText('Kontoen har ikke en godkjent supportrolle.',{exact:true}).waitFor();
     assert.equal(await page.locator('#dashboard').isVisible(),false);assert.deepEqual(actions,['status']);
    }
    assert.deepEqual(authPaths,['/auth/v1/otp','/auth/v1/verify']);assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(()=>localStorage.getItem('ukeplanen.cloud.session.v1')),null);
   }finally{await context.close();}
  }
 }finally{await browser.close();await server.close();}
});
