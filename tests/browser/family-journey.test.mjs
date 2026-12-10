/** Integrated guardian/child journey in Chromium with a shared in-memory API.
 * This is NOT a physical Android/iOS install test or real email delivery test.
 * It exercises the actual UI, API contract and cross-device state transitions.
 */
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer} from './static-server.mjs';

let browser,server;
before(async()=>{server=await startStaticServer();browser=await chromium.launch({headless:true,args:['--no-sandbox']});});
after(async()=>{await browser?.close();await server?.close();});
const fixed='2026-10-28T12:00:00Z',familyId='00000000-0000-4000-8000-000000000011',
 familyPair='b'.repeat(64);
const ok=(body,status=200)=>({status,body});
const fixture=()=>{
 const state={family:null,members:new Set(),children:[],invitation:null,
  devices:new Map(),pairings:new Map(),homework:new Map(),packing:new Map(),activities:[],revoked:[]};
 const user=email=>email.startsWith('second')?'guardian-two':'guardian-one';
 const userOf=auth=>String(auth||'').includes('guardian-two')?'guardian-two':'guardian-one';
 function supabase({url,method='GET',headers={},body}){
  const u=new URL(url),path=u.pathname,params=u.searchParams;
  const owner=userOf(headers.Authorization||headers.authorization);
  const data=body?JSON.parse(body):{};
  if(path.endsWith('/auth/v1/otp'))return ok({});
  if(path.endsWith('/auth/v1/verify')){
   const id=user(data.email);
   return ok({access_token:'access-'+id,refresh_token:'refresh-'+id,expires_in:3600,
    user:{id,email:data.email}});
  }
  if(path.endsWith('/auth/v1/user'))return ok({id:owner,email:owner+'@example.no'});
  if(path.endsWith('/auth/v1/token'))return ok({access_token:'access-'+owner,
   refresh_token:'refresh-'+owner,expires_in:3600,user:{id:owner,email:owner+'@example.no'}});
  if(path.endsWith('/rest/v1/rpc/create_family')){
   state.family={id:familyId,name:data.p_name,created_by:owner};state.members.add(owner);
   return ok(familyId);
  }
  if(path.endsWith('/rest/v1/rpc/invite_guardian')){
   state.invitation={token:'d'.repeat(64),email:data.p_email,by:owner};
   return ok(state.invitation.token);
  }
  if(path.endsWith('/rest/v1/rpc/accept_guardian_invite')){
   if(data.p_token!==state.invitation?.token)return ok({message:'Ugyldig invitasjon'},403);
   state.members.add(owner);return ok(familyId);
  }
  if(path.endsWith('/rest/v1/families'))
   return ok(state.family&&state.members.has(owner)?[state.family]:[]);
  if(path.endsWith('/rest/v1/children')){
   if(!state.members.has(owner))return ok([],403);
   if(method==='POST'){
    const child={...data,id:'00000000-0000-4000-8000-0000000000'+String(20+state.children.length+1),
     created_at:new Date(fixed).toISOString()};
    state.children.push(child);return ok([child]);
   }
   return ok(state.children);
  }
  if(path.endsWith('/rest/v1/homework_progress')||path.endsWith('/rest/v1/packing_progress')){
   const isPacking=path.endsWith('/rest/v1/packing_progress');
   const m=isPacking?state.packing:state.homework;
   if(method==='POST'){
    m.set(data.child_id+'|'+data.task_key,{child_id:data.child_id,task_key:data.task_key,completed:data.completed});
    return ok([data]);
   }
   return ok([...m.values()].filter(x=>state.members.has(owner)));
  }
  if(path.endsWith('/rest/v1/family_activities')){
   if(method==='POST'){
    const row={...data,id:'activity-1',created_at:fixed,updated_at:fixed};
    state.activities.push(row);return ok([row]);
   }
   return ok(state.activities.filter(x=>x.family_id===familyId));
  }
  if(path.endsWith('/rest/v1/weekly_digest_subscriptions'))return ok([]);
  return ok({message:'Unexpected mocked route '+path},404);
 }
 function childAccess(request){
  const url=new URL(request.url()),method=request.method();
  const body=method==='POST'?request.postDataJSON()||{}:{};
  const action=method==='GET'?url.searchParams.get('action'):body.action;
  const auth=String(request.headers().authorization||'').replace(/^Bearer /,'');
  const childId=url.searchParams.get('childId')||body.childId;
  const session=[...state.devices.values()].find(d=>d.token===auth&&!d.revoked);
  if(['status','create','devices','revoke'].includes(action) && !auth.startsWith('access-'))
   return ok({error:'Foresatt må være innlogget'},401);
  if(action==='status'){
   const rows=[...state.devices.values()].filter(x=>x.childId===childId&&!x.revoked);
   return ok({status:rows.some(x=>x.installed)?'installed':rows.length?'activated':
    [...state.pairings.values()].some(x=>x.childId===childId&&!x.used)?'invited':'not_invited'});
  }
  if(action==='create'){
   state.pairings.set(familyPair,{childId,used:false});
   return ok({link:server.baseURL+'/barn/?pair='+familyPair,
    qr:'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64'),
    expiresAt:'2026-11-28T15:00:00Z'});
  }
  if(action==='devices')return ok({devices:[...state.devices.values()]
   .filter(x=>x.childId===childId).map(x=>({id:x.id,created_at:fixed,
    revoked_at:x.revoked?fixed:null,installed_at:x.installed?fixed:null,
    expires_at:'2026-12-01T00:00:00Z'}))});
  if(action==='revoke'){
   const device=[...state.devices.values()].find(x=>x.id===body.deviceId&&x.childId===body.childId);
   if(!device)return ok({error:'Ukjent enhet'},404);
   device.revoked=true;state.revoked.push(device.id);return ok({revoked:true});
  }
  if(action==='redeem'){
   const pairing=state.pairings.get(body.token);
   if(!pairing||pairing.used)return ok({error:'Utløpt QR'},410);
   pairing.used=true;
   const token='a'.repeat(64);
   state.devices.set(token,{id:'device-1',token,childId:pairing.childId,revoked:false,installed:false});
   return ok({session:token,expiresAt:'2026-12-01T00:00:00Z'});
  }
  if(!session)return ok({error:'Enheten har ikke tilgang'},401);
  if(action==='mark-installed'){session.installed=true;return ok({installed:true});}
  if(action==='self-revoke'){session.revoked=true;state.revoked.push(session.id);return ok({revoked:true});}
  if(action==='child'){
   const c=state.children.find(x=>x.id===session.childId);
   return ok({child:{id:c.id,name:c.nickname,school:c.school_id,grade:c.grade,group:c.group_name},
    activities:state.activities,expiresAt:'2026-12-01T00:00:00Z'});
  }
  const map=action==='packing'||action==='set-packing'?state.packing:state.homework;
  if(action==='progress'||action==='packing')
   return ok({progress:[...map.values()].filter(x=>x.child_id===session.childId)
    .map(x=>({key:x.task_key,completed:x.completed}))});
  if(action==='set-progress'||action==='set-packing'){
   map.set(session.childId+'|'+body.taskKey,
    {child_id:session.childId,task_key:body.taskKey,completed:body.completed});
   return ok({key:body.taskKey,completed:body.completed});
  }
  return ok({error:'Unknown child action '+action},400);
 }
 const plans=grade=>({
  status:'ok',parser:'ai',aiStatus:'ready',homeworkSourceVersion:3,
  schoolId:'sjostrand',grade,year:2026,week:44,
  source:'https://www.minskole.no/sjostrand/seksjon/12345',
  pdf:'https://www.minskole.no/sjostrand/uke44.pdf',
  days:{Onsdag:{events:[{title:grade==='2'?'Bibliotek for 2. trinn':'Tur for 5A'}],
   bring:[{label:'Gymtøy'}]}},everyday:[],
  dayNotes:{Onsdag:[]},attendance:[],
  homework:[{subject:'Norsk',text:grade==='2'?'Les 10 minutter':'Skriv fem setninger',
   dueDay:'Onsdag'}],notices:[],vocabulary:[],learningGoals:[],subjects:[]
 });
 return {state,supabase,childAccess,plans};
};
async function openPage(t,backend,{width=390,child=false,initialHash='',scan=false}={}){
 const context=await browser.newContext({viewport:{width,height:844},locale:'nb-NO',timezoneId:'Europe/Oslo'});
 t.after(()=>context.close());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(iso=>{
  const OldDate=Date,now=new OldDate(iso).getTime();
  class FixedDate extends OldDate{
   constructor(...args){if(args.length)super(...args);else super(now);}
   static now(){return now;}
  }
  window.Date=FixedDate;
 },fixed);
 if(scan){
  await page.route('https://www.skoleuka.no/**',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname.startsWith('/api/'))return route.fallback();
   const local=await fetch(server.baseURL+u.pathname+u.search);
   return route.fulfill({status:local.status,contentType:local.headers.get('content-type')||'text/plain',body:Buffer.from(await local.arrayBuffer())});
  });
  await page.route('**/api/scan-plan?**',route=>route.fulfill({json:new URL(route.request().url()).searchParams.get('action')==='capability'?{enabled:true}:{plan:null}}));
 }
 if(!child){
  await page.exposeFunction('__mockSupabase',args=>backend.supabase(args));
  await page.addInitScript(()=>{
   const original=window.fetch.bind(window);
   window.fetch=async(input,init={})=>{
    const url=typeof input==='string'?input:input.url;
    if(!url.startsWith('https://testprojectabc.supabase.co/'))return original(input,init);
    const r=await window.__mockSupabase({url,method:init.method||'GET',headers:init.headers||{},body:init.body});
    return new Response(JSON.stringify(r.body),{status:r.status,
     headers:{'Content-Type':'application/json'}});
   };
  });
  await page.route('**/api/account-config*',route=>route.fulfill({status:200,contentType:'application/json',
   body:JSON.stringify({enabled:true,url:'https://testprojectabc.supabase.co/',
    publishableKey:'sb_publishable_test_not_a_real_key'})}));
  await page.route('**/api/grades?**',route=>route.fulfill({status:200,
   contentType:'application/json',body:JSON.stringify({grades:[{code:'2'},{code:'5A'}]})}));
 }
 await page.route('**/api/child-access**',route=>{
  const result=backend.childAccess(route.request());
  return route.fulfill({status:result.status,contentType:'application/json',body:JSON.stringify(result.body)});
 });
 await page.route('**/api/plan?**',route=>{
  const grade=new URL(route.request().url()).searchParams.get('grade')||'2';
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(backend.plans(grade))});
 });
 await page.route('**/api/weather?**',route=>route.fulfill({status:200,
  contentType:'application/json',body:'{"days":{},"locationLabel":"Kristiansand"}'}));
 await page.route('**/api/school-calendar?**',route=>route.fulfill({status:200,
  contentType:'application/json',body:'{"sourceStatus":"unavailable","events":[]}'}));
 await page.goto((scan?'https://www.skoleuka.no':server.baseURL)+(child?'/barn/':'/')+initialHash,{waitUntil:'domcontentloaded'});
 return {page,errors};
}
async function login(page,email){
 await page.locator('#account-email').fill(email);
 await page.locator('#account-send-code').click();
 await page.locator('[data-account-screen="verify"]').waitFor({state:'visible'});
 await page.locator('#account-code').fill('123456');
 await page.locator('#account-verify').click();
}
test('Two guardians, two children: OTP, invite, QR, install, shared homework and revocation',async t=>{
 const backend=fixture();
 const a=await openPage(t,backend),parent=a.page;
 await parent.locator('#landing-create-family').click();
 await login(parent,'first@example.no');
 await parent.locator('[data-account-screen="children"]').waitFor({state:'visible'});
 await parent.locator('[data-account-screen="children"]').waitFor({state:'visible'});
 for(const [name,grade] of [['Maya','2'],['Ailin','5A']]){
  await parent.locator('#onboard-child-name').fill(name);
  await parent.locator('#onboard-child-school').selectOption('sjostrand');
  await parent.locator('#onboard-child-grade option[value="'+grade+'"]').waitFor({state:'attached'});
  await parent.locator('#onboard-child-grade').selectOption(grade);
  await parent.locator('#onboard-child-save').click();
  await parent.locator('#onboard-children-list .onboard-child-item').filter({hasText:name}).waitFor();
 }
 await parent.locator('#onboard-children-next').click();
 await parent.locator('#onboard-dashboard').click();
 await parent.locator('#family-cards .family-child').nth(1).waitFor();
 assert.equal(backend.state.children.length,2);
 // Future month obtains municipal closures from the real public endpoint contract.
 await parent.route('**/api/school-calendar?**',route=>{
  const u=new URL(route.request().url()),schoolId=u.searchParams.get('school'),year=Number(u.searchParams.get('year')),week=Number(u.searchParams.get('week'));
  return route.fulfill({json:{schoolId,year,week,sourceStatus:'live',events:week===52?[{date:'2026-12-23',label:'Juleferie',schoolFree:true,sfoClosed:false,sfoStatus:'unknown'}]:[]}});
 });
 // Calendar 3.0 uses the real guardian rendering and native modal.
 await parent.locator('[data-family-mobile-tab="calendar"]').click();
 const calendarCard=parent.locator('#family-agenda-days .kind-homework [data-calendar-entry]').first();
 await calendarCard.waitFor({state:'visible'});
 await calendarCard.click();
 await parent.locator('#family-calendar-detail[open]').waitFor({state:'visible'});
 assert.match(await parent.locator('#family-calendar-detail-body').innerText(),/Les 10 minutter|Skriv fem setninger/);
 assert.equal(await parent.locator('#family-calendar-detail-body [data-calendar-child]').count(),1);
 await parent.locator('#family-calendar-detail-close').click();
 assert.equal(await parent.locator('#family-calendar-detail').evaluate(el=>el.open),false);
 const activeWeekLabel=await parent.locator('#family-week').textContent();
 const activePeriod=await parent.locator('#family-calendar-period').textContent();
 const activeDate=await parent.locator('#family-agenda-days > [data-date]').first().getAttribute('data-date');
 assert.equal(await parent.locator('[data-calendar-nav="prev"]').isDisabled(),true);
 await parent.locator('[data-calendar-nav="next"]').click();
 assert.equal(await parent.locator('[data-calendar-nav="next"]').isDisabled(),true);
 assert.notEqual(await parent.locator('#family-calendar-period').textContent(),activePeriod);
 assert.equal(await parent.locator('#family-week').textContent(),activeWeekLabel);
 assert.equal(await parent.locator('#family-agenda-days .kind-homework').count(),0);
 assert.equal(await parent.locator('#family-calendar-coverage').isVisible(),true);
 await parent.locator('[data-calendar-nav="month"]').click();
 assert.equal(await parent.locator('#family-calendar-month').isVisible(),true);
 assert.ok(await parent.locator('#family-calendar-month [data-calendar-date]').count()>=28);
 await parent.locator('#family-calendar-month [data-calendar-date]:not([disabled])').first().click();
 assert.equal(await parent.locator('#family-calendar-month [aria-pressed="true"]').count(),1);
 // The selected next week is in November. Navigate exactly one month to December.
 assert.match(await parent.locator('#family-calendar-period').innerText(),/november 2026/i);
 await parent.locator('[data-calendar-nav="next"]').click();
 assert.match(await parent.locator('#family-calendar-period').innerText(),/desember 2026/i);
 const holiday=parent.locator('#family-calendar-month [data-calendar-date="2026-12-23"]');
 await holiday.getByText('Juleferie',{exact:true}).waitFor();
 await holiday.click();
 assert.equal(await parent.locator('#family-agenda-days [data-calendar-lane="homework"]').count(),0);
 assert.ok(await parent.locator('#family-agenda-days .kind-municipal').count()>0);
 assert.equal(await parent.locator('#family-return').isVisible(),false);
 await parent.locator('[data-calendar-nav="current"]').click();
 assert.equal(await parent.locator('#family-calendar-period').textContent(),activePeriod);
 assert.equal(await parent.locator('#family-agenda-days > [data-date]').first().getAttribute('data-date'),activeDate);
 assert.ok(await parent.locator('#family-agenda-days .kind-homework').count()>0);
 await parent.locator('[data-family-mobile-tab="overview"]').click();
 assert.equal(await parent.locator('.primary-nav').isVisible(),false);
 await parent.locator('#account-button').click();
 await parent.locator('#account-invite-email').fill('second@example.no');
 await parent.locator('#account-invite-submit').click();
 await parent.locator('#account-invite-result').waitFor({state:'visible'});
 const invite=await parent.locator('#account-invite-link').inputValue();
 assert.match(invite,/#invite=/);
 await parent.locator('#account-close').click();
 // A second guardian accepts the invitation rather than inheriting an
 // already-logged-in family. All API state is shared across browser contexts.
 const b=await openPage(t,backend,{width:1280,initialHash:new URL(invite).hash}),second=b.page;
 // A first-time visitor must be taken straight to the invite login. Clicking
 // the regular "Min konto" button should NOT be a hidden prerequisite.
 await second.locator('#account-panel[open]').waitFor({state:'visible'});
 await second.locator('[data-account-screen="login"]').waitFor({state:'visible'});
 assert.match(await second.locator('#account-heading').innerText(),/Bli med i familien/);
 assert.equal(await second.locator('#account-invite-welcome').isVisible(),true);
 assert.equal(new URL(second.url()).hash,'','The bearer token must leave browser history');
 // A real user can reload between opening the invitation and verifying OTP.
 // The unconsumed invite must survive in tab-only storage.
 await second.reload({waitUntil:'domcontentloaded'});
 await second.locator('#account-panel[open]').waitFor({state:'visible'});
 await second.locator('[data-account-screen="login"]').waitFor({state:'visible'});
 await login(second,'second@example.no');
 await second.locator('#account-invite-accept').waitFor({state:'visible'});
 await second.locator('#account-invite-accept').click();
 await second.locator('#account-open-family').waitFor({state:'visible'});
 assert.equal(await second.evaluate(()=>sessionStorage.getItem('skoleuka.guardian-invite.v1')),null,
  'The used one-time invitation must be removed from this tab');
 await second.locator('#account-open-family').click();
 await second.locator('#family-cards .family-child').nth(1).waitFor();
 assert.equal(await second.locator('#family-cards .family-child').count(),2);
 // Desktop guardians should not be offered the public landing page, even
 // while viewing an individual child's plan.
 assert.equal(await second.locator('body').evaluate(el=>el.classList.contains('family-account-ready')),true);
 assert.equal(await second.locator('#nav-home').isVisible(),false);
 assert.equal(await second.locator('#family-toggle').isVisible(),false);
 assert.equal(await second.locator('#nav-plan').isVisible(),false);
 await second.locator('#family-cards [data-family-open]').first().click();
 await second.locator('#app-view').waitFor({state:'visible'});
 assert.equal(await second.locator('#nav-home').isVisible(),false);
 assert.equal(await second.locator('#home-link').getAttribute('aria-label'),'Gå til Min familie');
 await second.locator('#home-link').click();
 await second.locator('#family-view').waitFor({state:'visible'});
 assert.equal(backend.state.members.size,2);
 // Parent invites the first child. The second child's QR must remain untouched.
 await parent.locator('#family-cards .nordic-child-app-menu > summary').first().click();
 await parent.locator('#family-cards .family-child-qr').first().click();
 await parent.locator('#child-pair-link').waitFor({state:'visible'});
 await parent.locator('#child-pair-stage-label').getByText('QR-kode klar').waitFor();
 assert.equal(await parent.locator('#child-pair-result').isVisible(),true);
 assert.equal(await parent.locator('[data-child-pair-step="qr"]').getAttribute('data-state'),'done');
 await parent.locator('[data-child-pair-platform="android"]').click();
 assert.match(await parent.locator('#child-pair-platform-instructions').innerText(),/Chrome/);
 await parent.locator('[data-child-pair-platform="ios"]').click();
 assert.match(await parent.locator('#child-pair-platform-instructions').innerText(),/Safari/);
 const url=await parent.locator('#child-pair-link').inputValue();
 await parent.locator('#child-pair-close').click();
 const c=await openPage(t,backend,{child:true}),childPage=c.page;
 await childPage.goto(url,{waitUntil:'domcontentloaded'});
 await childPage.locator('#child-greeting').getByText('Hei, Maya!').waitFor();
 assert.equal(new URL(childPage.url()).searchParams.has('pair'),false);
 assert.match(await childPage.locator('#child-homework').innerText(),/Les 10 minutter/);
 assert.doesNotMatch(await childPage.locator('#child-homework').innerText(),/Skriv fem setninger/);
 // Delay device-status requests on a reload. A saved family must not
 // briefly claim QR was never scanned before the server confirms its state.
 let releaseStatus;const statusGate=new Promise(resolve=>{releaseStatus=resolve;});
 await parent.route('**/api/child-access?action=status*',async route=>{
  await statusGate;
  const result=backend.childAccess(route.request());
  await route.fulfill({status:result.status,contentType:'application/json',
   body:JSON.stringify(result.body)});
 });
 await parent.reload({waitUntil:'domcontentloaded'});
 // Faster signed-in startup shows verified children while QR verification
 // continues separately; never invent a not-invited or installed state.
 await parent.locator('#family-cards [data-setup-status="checking"]').first().waitFor();
 assert.equal(await parent.locator('#family-cards [data-setup-status="not_invited"]').count(),0,
  'Do not claim that QR was never scanned before its status has been verified');
 assert.equal(await parent.locator('#family-cards [data-setup-status="installed"]').count(),0,
  'Do not claim installation before verification');
 assert.equal(await parent.locator('#family-cards [data-family-pair]').count(),0,
  'Do not offer QR actions until device status has been checked');
 releaseStatus();
 await parent.locator('#family-cards [data-setup-status="activated"]').first().waitFor();
 await parent.locator('#family-cards .family-child').nth(1).waitFor();
 assert.equal(await parent.locator('#family-cards [data-setup-status="activated"]').count(),1,
  'QR redemption must not be mistaken for installation');
 assert.match(await parent.locator('#family-cards [data-setup-status="activated"]').innerText(),/QR-kode skannet/);
 // 'Trenger hjelp?' opens troubleshooting without silently creating another
 // invitation or revealing a one-use QR that has already been redeemed.
 await parent.locator('#family-cards .nordic-child-app-menu > summary').first().click();
 await parent.locator('#family-cards [data-family-help]').first().click();
 await parent.locator('#child-pair-stage-label').getByText('QR-kode skannet').waitFor();
 assert.equal(await parent.locator('#child-pair-help').evaluate(el=>el.open),true);
 assert.equal(await parent.locator('#child-pair-result').isVisible(),false);
 assert.equal(backend.state.pairings.get(familyPair).used,true,
  'Opening help after QR redemption must not mint a new pairing');
 // Simulate the browser OS appinstalled event; standalone detection is also
 // separately exercised in child PWA tests.
 await childPage.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
 await parent.locator('#child-pair-check').click();
 await parent.locator('#child-pair-stage-label').getByText('App installert').waitFor();
 assert.equal(await parent.locator('[data-child-pair-step="install"]').getAttribute('data-state'),'done');
 await parent.locator('#child-pair-close').click();
 await parent.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await parent.locator('#family-cards [data-setup-status="installed"]').first().waitFor();
 assert.equal(await parent.locator('#family-cards .family-child-qr').count(),1,
  'Child 2 still needs its own setup CTA');
 await childPage.locator('#child-app-nav [data-child-route="learn"]').click();
 await childPage.locator('#child-homework input[type="checkbox"]').first().check();
 await parent.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await parent.locator('#family-cards .family-child').first().locator('.family-child-progress b').getByText('1 av 1 fullført').waitFor();
 await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await second.locator('#family-cards .family-child').first()
  .locator('.family-child-progress b').getByText('1 av 1 fullført').waitFor();
 assert.ok(backend.state.homework.size>0);
 // Guardian 2 can change a child's existing homework status, and guardian 1
 // must see the change after its next authenticated cloud refresh.
 const secondCard=second.locator('#family-cards .family-child').first();
 await secondCard.locator('.family-child-extra > summary').click();
 await secondCard.locator('input[data-family-check]').first().uncheck();
 await second.waitForFunction(()=>document.querySelector('#family-cards .family-child .family-child-progress b')?.textContent?.includes('0 av 1'));
 const until=async predicate=>{
  for(let attempt=0;attempt<50;attempt++){
   if(predicate())return;
   await new Promise(resolve=>setTimeout(resolve,20));
  }
  assert.fail('Shared mock API never received the guardian update');
 };
 await until(()=>[...backend.state.homework.values()].some(x=>x.completed===false));
 await parent.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await parent.locator('#family-cards .family-child').first().locator('.family-child-progress b').getByText('0 av 1 fullført').waitFor();

 // Guardian 1 marks the homework done again; guardian 2 reads the same key.
 const parentCard=parent.locator('#family-cards .family-child').first();
 await parentCard.locator('.family-child-extra > summary').click();
 await parentCard.locator('input[data-family-check]').first().check();
 await until(()=>[...backend.state.homework.values()].some(x=>x.completed===true));
 await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await secondCard.locator('.family-child-progress b').getByText('1 av 1 fullført').waitFor();

 // Packing is a different table/key set and must sync in both directions too.
 await parentCard.locator('.family-packing-week > summary').click();
 const parentBag=parentCard.locator('input[data-family-bag-day="Onsdag"]').first();
 await parentBag.check();
 await until(()=>[...backend.state.packing.values()].some(x=>x.completed===true));
 await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await secondCard.locator('.family-packing-week > summary').click();
 await second.waitForFunction(()=>document.querySelector('#family-cards .family-child input[data-family-bag-day="Onsdag"]')?.checked===true);
 const secondBag=secondCard.locator('input[data-family-bag-day="Onsdag"]').first();
 await secondBag.uncheck();
 await until(()=>[...backend.state.packing.values()].some(x=>x.completed===false));
 await parent.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await parent.waitForFunction(()=>document.querySelector('#family-cards .family-child input[data-family-bag-day="Onsdag"]')?.checked===false);
 // Restore the child action disclosure and mobile admin state so the
 // original device-revocation journey begins from a predictable UI state.

 // Revocation is authoritative. The child's old token no longer reads data.
 const appMenu=parentCard.locator('.nordic-child-app-menu');
 if(!await appMenu.evaluate(el=>el.open))await appMenu.locator('summary').click();
 await parent.locator('#family-cards .family-child').first().locator('[data-family-pair]').click();
 await parent.locator('#child-pair-dialog').waitFor({state:'visible'});
 // Device management is intentionally in a collapsed details block.
 await parent.locator('#child-pair-dialog .child-pair-devices > summary').click();
 await parent.locator('#child-pair-devices [data-child-revoke]').first().waitFor();
 parent.once('dialog',dialog=>dialog.accept());
 await parent.locator('#child-pair-devices [data-child-revoke]').first().click();
 await parent.locator('#child-pair-close').click();
 await parent.locator('#family-cards .family-child').first()
  .locator('.family-child-setup:not(.is-complete)').waitFor();
 assert.equal(await parent.locator('#family-cards .family-child').first()
  .locator('.family-child-qr').count(),1,
  'Revoked app access must restore the QR setup action even if a new QR is pending');
 await childPage.locator('#child-settings-button').click();
 await childPage.locator('#child-refresh').click();
 await childPage.locator('#child-setup').waitFor({state:'visible'});
 assert.equal(backend.state.revoked.length,1);
 // Logging out restores the public entry point on desktop.
 await second.locator('#account-button').click();
 await second.locator('#account-signout').click();
 await second.waitForFunction(()=>!document.body.classList.contains('family-account-ready'));
 assert.equal(await second.locator('#nav-home').isVisible(),true);
 assert.deepEqual(a.errors,[]);
 assert.deepEqual(b.errors,[]);
 assert.deepEqual(c.errors,[]);
});

test('Authenticated mobile family: official PDF hides scan in both views; missing PDF enables it',async t=>{
 const backend=fixture(),original=backend.plans;
 backend.plans=grade=>grade==='5A'?{...original(grade),status:'unpublished',pdf:null,aiStatus:null,homework:[],days:{},warning:'Ukeplan ikke publisert'}:original(grade);
 const {page,errors}=await openPage(t,backend,{scan:true});
 await page.locator('#landing-create-family').click();
 await login(page,'first@example.no');
 await page.locator('[data-account-screen="children"]').waitFor({state:'visible'});
 for(const [name,grade] of [['Testbarn A','2'],['Testbarn B','5A']]){
  await page.locator('#onboard-child-name').fill(name);
  await page.locator('#onboard-child-school').selectOption('sjostrand');
  await page.locator('#onboard-child-grade option[value="'+grade+'"]').waitFor({state:'attached'});
  await page.locator('#onboard-child-grade').selectOption(grade);
  await page.locator('#onboard-child-save').click();
  await page.locator('#onboard-children-list .onboard-child-item').filter({hasText:name}).waitFor();
 }
 await page.locator('#onboard-children-next').click();
 await page.locator('#onboard-dashboard').click();
 const a=page.locator('#family-cards .family-child').filter({hasText:'Testbarn A'}),b=page.locator('#family-cards .family-child').filter({hasText:'Testbarn B'});
 await b.locator('[data-family-scan]').waitFor({state:'visible'});
 await a.locator('.family-child-progress').waitFor();
 assert.equal(await a.locator('[data-family-scan]').count(),0);
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  const dims=await a.locator('[data-family-more]').evaluate(el=>{const r=el.getBoundingClientRect(),i=el.querySelector('svg').getBoundingClientRect();return {dx:i.x+i.width/2-r.x-r.width/2,dy:i.y+i.height/2-r.y-r.height/2,width:r.width,height:r.height,display:getComputedStyle(el).display};});
  assert.ok(Math.abs(dims.dx)<1&&Math.abs(dims.dy)<1,JSON.stringify(dims));assert.ok(['flex','inline-flex'].includes(dims.display),JSON.stringify(dims));assert.equal(dims.width,44);assert.equal(dims.height,44);
 }
 await a.locator('[data-family-open]').click();
 await page.locator('#homework-list').getByText('Les 10 minutter').waitFor();
 assert.equal(await page.locator('#guardian-scan-plan').isVisible(),false);
 await page.locator('#guardian-plan-profiles button').filter({hasText:'Testbarn B'}).click();
 await page.locator('#guardian-scan-plan').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);
});
