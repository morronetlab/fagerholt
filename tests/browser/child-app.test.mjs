/** Mock-isolated child app tests; optionally run in WebKit and Firefox in CI. */
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
import {startStaticServer} from './static-server.mjs';
import {measureIdleLift} from './companion-motion-helpers.mjs';
import {frameMotionPath} from '../../public/barn/companion-frame-motion.mjs';
import {localExpeditionPack} from '../../public/barn/expedition-content.mjs';
import {taskFingerprint} from '../../public/shared/task-fingerprint.mjs';
const engine={chromium,firefox,webkit}[process.env.QA_BROWSER||'chromium'];
if(!engine)throw Error('Unsupported QA_BROWSER');
let browser,server;
before(async()=>{server=await startStaticServer();browser=await engine.launch({headless:true});});
after(async()=>{await browser?.close();await server?.close();});
const session='a'.repeat(64),pair='b'.repeat(64),child='00000000-0000-4000-8000-000000000022';
const plan={status:'ok',parser:'ai',aiStatus:'ready',year:2026,week:44,
 source:'https://www.minskole.no/fagerholt/seksjon/22636',pdf:'https://www.minskole.no/plan.pdf',
 days:{Onsdag:{events:[
  {title:'Tur for rød gruppe',group:'Rød',time:'10:00'},
  {title:'Svømming for blå gruppe',group:'Blå',time:'11:00'}
 ],bring:[{label:'Tursekk',group:'Rød'},{label:'Svømmetøy',group:'Blå'}]}},
 everyday:[],dayNotes:{Onsdag:[{text:'Husk samtykke fra foresatt',group:'Rød'}]},
 attendance:[{day:'Onsdag',time:'08:45',group:'Rød',text:'Ved biblioteket'},
  {day:'Onsdag',time:'09:00',group:'Blå',text:'Ved gymsalen'}],
 homework:[{text:'Les en bok',subject:'Norsk',group:'Rød',dueDay:'Fredag'},
  {text:'Forklar hva et adjektiv er',subject:'Norsk',group:'Rød',dueDay:'Torsdag'},
  {text:'Blå gruppes hemmelige lekse',subject:'Norsk',group:'Blå',dueDay:'Fredag'}],
 vocabulary:[{category:'engelske gloser',text:'apple - eple; dog - hund'},
  {category:'norske øveord',text:'skole, sol'}],notices:[]};
async function open(t,query='',{redeem=true,sharedProgress=null,saveReject=false,readReject=false,
 planResponse=plan,planHttpStatus=200,standalone=false,transferCookie=false,
 childHttpStatus=200,sharedCompanion=null,saveGate=null,packReject=false,sharedRoom=null,mockLocalVoice=false,municipalResponse=null}={}){
 const context=await browser.newContext({viewport:{width:390,height:790},locale:'nb-NO',timezoneId:'Europe/Oslo',serviceWorkers:'block'});
 t.after(()=>context.close());
 const page=await context.newPage(),errors=[];
 if(mockLocalVoice)await page.addInitScript(()=>{
  window.__voiceEvents=[];
  Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text;}}});
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{name:'Local NB',lang:'nb-NO',localService:true,default:true}],speak:u=>window.__voiceEvents.push(['speak',u.text,u.rate,u.pitch]),cancel:()=>window.__voiceEvents.push(['cancel']),addEventListener:()=>{}}});
 });
 if(standalone)await page.addInitScript(()=>
  Object.defineProperty(navigator,'standalone',{value:true,configurable:true}));
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const D=Date,fixed=new D('2026-10-28T12:00:00Z');
  class MockDate extends D{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return +fixed;}}
  window.Date=MockDate;
 });
 const calls=[],progress=sharedProgress||new Map(),packing=new Map();
 await page.route('**/api/child-access**',async route=>{
  const url=new URL(route.request().url());
  calls.push({method:route.request().method(),url:url.pathname+url.search,headers:route.request().headers(),body:route.request().postDataJSON?.()});
  const action=route.request().method()==='POST'?route.request().postDataJSON()?.action:null;
  if(action==='room-claim'&&sharedRoom){assert.equal(route.request().headers().authorization,'Bearer '+session);sharedRoom.items.push({item_id:'2026-w49-a',equipped:false});return route.fulfill({contentType:'application/json',body:JSON.stringify(sharedRoom)});}
  if(action==='room-equip'&&sharedRoom){const body=route.request().postDataJSON();assert.equal(route.request().headers().authorization,'Bearer '+session);sharedRoom.items.find(i=>i.item_id===body.item).equipped=body.equipped;return route.fulfill({contentType:'application/json',body:JSON.stringify({items:sharedRoom.items})});}
  if(action==='companion-sync'&&sharedCompanion){
   const body=route.request().postDataJSON();
   assert.equal(route.request().headers().authorization,'Bearer '+session);
   assert.equal(body.xp,undefined);
   const profile=sharedCompanion.profile;
   if(body.figure){if(!body.onboard||!profile.exists){profile.figure=body.figure;if(body.onboard)profile.name=body.name||'';}if(body.onboard){profile.exists=true;profile.enabled=true;}return route.fulfill({contentType:'application/json',body:JSON.stringify({companion:profile,verified:true})});}
   profile.exists=true;
   if(typeof body.enabled==='boolean')profile.enabled=body.enabled;
   if(profile.enabled){
    for(const [key,done] of progress)if(done)sharedCompanion.earned.add('h:'+key);
    for(const [key,done] of packing)if(done)sharedCompanion.earned.add('p:'+key);
    profile.xp=[...sharedCompanion.earned].reduce((sum,key)=>sum+(key.startsWith('h:')?5:2),0);
    if(sharedCompanion.earned.size>=3&&!profile.unlocked.includes('leaf'))profile.unlocked.push('leaf');
   }
   if(profile.unlocked.includes(body.accessory))profile.accessory=body.accessory;
   return route.fulfill({contentType:'application/json',body:JSON.stringify({companion:profile,verified:true})});
  }
  const isRestore=action==='restore-install';
  if(isRestore)return route.fulfill({status:transferCookie?200:401,
   contentType:'application/json',
   body:JSON.stringify(transferCookie?{session,expiresAt:'2027-01-01T00:00:00Z'}:
    {error:'Ingen overførbar barnetilgang.'})});
  if(url.searchParams.get('action')==='child'&&childHttpStatus!==200)
   return route.fulfill({status:childHttpStatus,contentType:'application/json',
    body:JSON.stringify({error:'Enhetens tilgang er utløpt.'})});
  const isRedeem=action==='redeem',isSelfRevoke=action==='self-revoke',
   isProgress=url.searchParams.get('action')==='progress',isSave=action==='set-progress',
   isPacking=url.searchParams.get('action')==='packing',isPackSave=action==='set-packing';
  if(isPacking)return route.fulfill({status:200,contentType:'application/json',
   body:JSON.stringify({progress:[...packing].map(([key,completed])=>({key,completed}))})});
  if(isPackSave){
   if(saveGate)await saveGate;
   if(packReject)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Lagringen mislyktes'})});
   const body=route.request().postDataJSON();
   packing.set(body.taskKey,body.completed);
   return route.fulfill({status:200,contentType:'application/json',
    body:JSON.stringify({key:body.taskKey,completed:body.completed})});
  }
  if(isProgress&&readReject)return route.fulfill({status:503,contentType:'application/json',
   body:JSON.stringify({error:'Midlertidig utilgjengelig'})});
  if(isProgress)return route.fulfill({status:200,contentType:'application/json',
   body:JSON.stringify({progress:[...progress].map(([key,completed])=>({key,completed}))})});
  if(isSave){
   if(saveGate)await saveGate;
   if(saveReject)return route.fulfill({status:503,contentType:'application/json',
    body:JSON.stringify({error:'Lagringen mislyktes'})});
   const body=route.request().postDataJSON();
   assert.equal(route.request().headers().authorization,'Bearer '+session);
   assert.equal(body.childId,undefined,'QR client may not choose sibling ID');
   assert.equal(body.familyId,undefined,'QR client may not choose family ID');
   progress.set(body.taskKey,body.completed);
   return route.fulfill({status:200,contentType:'application/json',
    body:JSON.stringify({key:body.taskKey,completed:body.completed})});
  }
  const data=isSelfRevoke?{revoked:true}:isRedeem?redeem?{session,expiresAt:'2027-01-01T00:00:00Z'}:
    {error:'Denne QR-koden er utløpt.'}:
   {child:{id:child,name:'Barn A',school:'fagerholt',grade:'3',group:'Rød'},
    activities:[
     {id:'one',title:'Korpsøvelse',child_id:child,occurs_on:'2026-10-28',
      repeat_rule:'none',repeat_until:null,start_time:'17:00',location:'Musikkrommet'},
     {id:'two',title:'Felles middag',child_id:null,occurs_on:'2026-10-28',
      repeat_rule:'none',repeat_until:null,start_time:'18:30'},
     {id:'sibling',title:'Søskenaktivitet',child_id:'other-child',occurs_on:'2026-10-28',
      repeat_rule:'none',repeat_until:null,start_time:'19:00'}
    ],expiresAt:'2027-01-01T00:00:00Z',companion:sharedCompanion?.profile,room:sharedRoom||undefined};
  return route.fulfill({status:isRedeem&&!redeem?410:200,contentType:'application/json',
   body:JSON.stringify(data)});
 });
 await page.route('**/api/plan?**',route=>{
  calls.push({method:'GET',url:new URL(route.request().url()).pathname+new URL(route.request().url()).search});
  return route.fulfill({status:planHttpStatus,contentType:'application/json',
   body:JSON.stringify(planHttpStatus===200?planResponse:{error:'Skolens kilde kunne ikke hentes'})});
 });
 if(municipalResponse)await page.route('**/api/school-calendar?**',route=>route.fulfill({json:municipalResponse}));
 await page.goto(server.baseURL+'/barn/index.html'+query,{waitUntil:'domcontentloaded'});
 return {page,calls,errors,progress,packing};
}
// Navigate using the real app menu, never directly unhide a test panel.
async function navigate(target,route){
 const ready=target.locator('#child-ready');
 await ready.waitFor({state:'visible'});
 if(await ready.getAttribute('data-route')!==route){
  if(route==='buddy'){await navigate(target,'home');await target.locator('#child-home-dashboard [data-buddy-section="map"]').click();}
  else await target.locator('#child-app-nav [data-child-route="'+route+'"],#child-settings-button[data-child-route="'+route+'"]').click();
 }
}
test('One QR activates isolated child app and hides sibling content',async t=>{
 const {page,calls,errors}=await open(t,'?pair='+pair);
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor({state:'visible'});
 assert.equal(new URL(page.url()).searchParams.has('pair'),false,'Pairing token must leave URL immediately');
 assert.equal(await page.locator('#child-days button').count(),5);
 assert.match(await page.locator('#child-events').innerText(),/Tur for rød/);
 assert.doesNotMatch(await page.locator('#child-events').innerText(),/Svømming for blå/);
 assert.match(await page.locator('#child-bag').innerText(),/Tursekk/);
 assert.doesNotMatch(await page.locator('#child-bag').innerText(),/Svømmetøy/);
 assert.match(await page.locator('#child-notes').innerText(),/Husk samtykke/);
 assert.match(await page.locator('#child-homework').innerText(),/Les en bok/);
 assert.doesNotMatch(await page.locator('#child-homework').innerText(),/hemmelige lekse/);
 assert.match(await page.locator('#child-activities').innerText(),/Korpsøvelse/);
 assert.match(await page.locator('#child-activities').innerText(),/Felles middag/);
 assert.doesNotMatch(await page.locator('#child-activities').innerText(),/Søskenaktivitet/);
 assert.equal(await page.locator('#family-toggle').count(),0);
 assert.equal(await page.locator('#account-button').count(),0);
 assert.equal(await page.locator('#change-school').count(),0);
 assert.equal(await page.locator('#child-install-box').isVisible(),true);
 assert.match(await page.locator('#child-source').innerText(),/Se originalen/);
 assert.ok(calls.some(c=>c.method==='POST'&&c.url==='/api/child-access'));
 assert.ok(calls.some(c=>c.url.includes('action=child')&&c.headers.authorization==='Bearer '+session));
 assert.deepEqual(errors,[]);
});
test('Child uses distinct labels and shows only school-specific verified skolerute changes',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);
 // The QR activation runs asynchronously after DOMContentLoaded. Waiting
 // for it before reloading prevents a race with an unset device token.
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await page.route('**/api/school-calendar?**',route=>route.fulfill({
  status:200,contentType:'application/json',body:JSON.stringify({
   schoolId:'fagerholt',year:2026,week:44,sourceStatus:'live',
   events:[{date:'2026-10-28',label:'Planleggingsdag – skolefri',
    schoolFree:true,sfoClosed:false}]
  })
 }));
 await page.reload({waitUntil:'domcontentloaded'});
 await navigate(page,'week'); await page.locator('#child-municipal-section').waitFor({state:'visible'});
 assert.match(await page.locator('#child-municipal').innerText(),/Planleggingsdag/);
 for(const [selector,label] of [
  ['#child-homework','Lekse'],['#child-bag','Praktisk fra ukeplanen'],
  ['#child-activities','Aktivitet'],['#child-municipal','Skoleruta']
 ]){
  assert.match(await page.locator(selector).innerText(),new RegExp(label));
 }
 assert.deepEqual(errors,[]);
});
test('Child session persists after reload without rescanning QR, and can be removed',async t=>{
 const {page,calls,errors}=await open(t,'?pair='+pair);
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 const created=calls.filter(x=>x.method==='POST').length;
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#child-ready').waitFor({state:'visible'});
 assert.match(await page.locator('#child-greeting').textContent(),/Hei, Barn A!/);
 assert.equal(calls.filter(x=>x.method==='POST').length,created,'QR cannot be redeemed twice');
 page.once('dialog',dialog=>dialog.accept());
 await navigate(page,'settings'); await page.locator('#child-remove').click();
 await page.locator('#child-setup').waitFor({state:'visible'});
 assert.ok(calls.some(x=>x.body?.action==='self-revoke'),
  'Removing the child app must revoke the device capability on the server');
 assert.equal(await page.evaluate(()=>localStorage.getItem('skoleuka.child.device.v1')),null);
 assert.deepEqual(errors,[]);
});
test('Unpaired or expired QR never presents someone else’s profile',async t=>{
 const one=await open(t,'');
 await one.page.locator('#child-setup').waitFor({state:'visible'});
 assert.equal(await one.page.locator('#child-ready').isVisible(),false);
 const two=await open(t,'?pair='+pair,{redeem:false});
 await two.page.locator('#child-setup').waitFor({state:'visible'});
 await two.page.getByText(/utløpt/).waitFor();
 assert.equal(await two.page.locator('#child-ready').isVisible(),false);
 assert.deepEqual(one.errors,[]);
 assert.deepEqual(two.errors,[]);
});

test('Child sees groups and deadlines; packing and homework sync with family progress',async t=>{
 const {page,errors,progress,packing}=await open(t,'?pair='+pair);
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor({state:'visible'});
 assert.match(await page.locator('#child-events').innerText(),/Rød/);
 assert.match(await page.locator('#child-attendance').innerText(),/08:45/);
 assert.match(await page.locator('#child-attendance').innerText(),/biblioteket/);
 assert.equal(await page.locator('#child-other-groups').isVisible(),false,
  'Only the child’s own group should appear in the default timetable');
 assert.equal(await page.locator('#child-other-events').innerText(),'',
  'Other group events are still sourced in the PDF, not rendered in child view');
 assert.match(await page.locator('#child-homework').innerText(),/Til fredag/);
 assert.match(await page.locator('#child-homework').innerText(),/Til torsdag/);
 assert.match(await page.locator('#child-homework-progress').innerText(),/0 av 2/);
 assert.equal(await page.locator('#child-bag input[type=checkbox]').count(),1);
 await navigate(page,'week'); await page.locator('#child-bag input[type=checkbox]').click();
 await page.waitForFunction(()=>document.querySelector('#child-bag-progress')?.textContent?.includes('1 av 1'));
 assert.equal(packing.size,1);
 await navigate(page,'learn'); await page.locator('#child-homework input[data-child-homework="1"]').click();
 await page.waitForFunction(()=>document.querySelector('#child-homework-progress')?.textContent?.includes('1 av 2'));
 await page.locator('#child-homework-sync').getByText(/deles med foresatte/).waitFor();
 const fingerprint=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:44,
  task:plan.homework[1]});
 assert.equal(progress.get(fingerprint),true,'Guardian cloud progress should have the same task key');
 assert.match(await page.locator('#child-bag-progress').innerText(),/1 av 1/);
 assert.match(await page.locator('#child-homework-progress').innerText(),/1 av 2/);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#child-ready').waitFor({state:'visible'});
 assert.match(await page.locator('#child-greeting').textContent(),/Hei, Barn A!/);
 assert.equal(await page.locator('#child-bag input[type=checkbox]').isChecked(),true);
 assert.equal(await page.locator('#child-homework input[data-child-homework="1"]').isChecked(),true);
 assert.match(await page.locator('#child-bag-progress').innerText(),/1 av 1/);
 assert.deepEqual(errors,[]);
});
test('Child may ask for a hint without exposing child identity or device bearer to homework AI',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);
 const requests=[];
 await page.route('**/api/homework-helper',route=>{
  requests.push({headers:route.request().headers(),payload:route.request().postDataJSON()});
  return route.fulfill({status:200,contentType:'application/json',
   body:JSON.stringify({help:'Adjektiv beskriver ting og personer. Prøv å finne et eksempel.'})});
 });
 await navigate(page,'learn'); await page.locator('#child-homework [data-child-help-task="1"]').waitFor({state:'visible'});
 assert.equal(await page.locator('#child-homework [data-child-help-task="0"]').count(),0,
  'Reading-only tasks should not display the AI help button');
 await navigate(page,'learn'); await page.locator('#child-homework [data-child-help-task="1"]').click();
 await page.locator('#child-helper').waitFor({state:'visible'});
 await page.locator('[data-child-help="hint"]').click();
 await page.locator('#child-helper-result').getByText(/Adjektiv beskriver/).waitFor();
 assert.equal(requests.length,1);
 assert.equal(requests[0].payload.mode,'hint');
 assert.deepEqual(Object.keys(requests[0].payload).sort(),['grade','mode','subject','text']);
 assert.equal(requests[0].headers.authorization,undefined);
 assert.doesNotMatch(JSON.stringify(requests),/Barn A|skoleuka.child.device|Bearer/);
 await page.locator('#child-helper-close').click();
 assert.equal(await page.locator('#child-helper').isVisible(),false);
 assert.deepEqual(errors,[]);
});
test('Quiz entry with a single language fills available width and audio disclosure has one frame',async t=>{
 const {page,errors}=await open(t,'?pair='+pair,{planResponse:{...plan,vocabulary:[plan.vocabulary[0]]}});
 await navigate(page,'quiz');
 const choose=page.locator('#child-quiz-choose'),card=choose.locator('[data-child-quiz-language="en"]');
 await card.waitFor({state:'visible'});
 assert.equal(await choose.locator('button').count(),1);
 assert.equal(await card.locator('.child-quiz-language-icon svg').count(),1);
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  const layout=await choose.evaluate(el=>{const css=getComputedStyle(el);const child=el.querySelector('button');return {available:el.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),actual:child.getBoundingClientRect().width,overflow:child.scrollWidth>child.clientWidth+1};});
  assert.ok(Math.abs(layout.available-layout.actual)<=2,'Single language card fills the grid at '+width);
  assert.equal(layout.overflow,false);
 }
 const audio=page.locator('.child-quiz-audio-settings');
 assert.equal(await audio.evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
 assert.equal(await audio.locator('summary').evaluate(el=>getComputedStyle(el).borderTopWidth),'1px');
 await audio.locator('summary').click();
 assert.equal(await page.locator('#child-quiz-speed').isVisible(),true);
 await audio.locator('summary').click();
 assert.equal(await page.locator('#child-quiz-speed').isVisible(),false);
 assert.deepEqual(errors,[]);
});
test('Child can complete the actual PDF-grounded English quiz and Norwegian word exercise',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await navigate(page,'quiz');
 assert.equal(await page.locator('#child-quiz-section').isVisible(),true);
 const quiz=page.locator('#child-quiz-section');
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  assert.ok(await quiz.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Quiz cards must fit at '+width);
  assert.ok(await quiz.locator('[data-child-quiz-language]').first().evaluate(el=>el.getBoundingClientRect().height>=44));
 }
 await page.setViewportSize({width:390,height:790});
 await navigate(page,'quiz'); await page.locator('[data-child-quiz-language="en"]').click();
 await navigate(page,'quiz'); await page.locator('#child-quiz-game').waitFor({state:'visible'});
 assert.match(await page.locator('#child-quiz-question').innerText(),/apple/);
 assert.equal(await quiz.getAttribute('data-quiz-language'),'en');
 assert.equal(await page.locator('#child-quiz-track').evaluate(el=>el.value),0);
 assert.equal(await page.locator('#child-quiz-stat-correct').textContent(),'0');
 assert.equal(await page.locator('#child-quiz-mission').isVisible(),false);
 await navigate(page,'quiz'); await page.locator('.child-quiz-audio-settings summary').click();
 assert.equal(await page.locator('#child-quiz-effects').isChecked(),false);
 await navigate(page,'quiz'); await page.locator('#child-quiz-speed').selectOption('slow');
 await navigate(page,'quiz'); await page.locator('#child-quiz-speech-enabled').uncheck();
 assert.equal(await page.locator('#child-quiz-speak').isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('skoleuka.child.quiz-audio.v1'))),{speech:false,effects:false,speed:'slow'});
 await navigate(page,'quiz'); await page.locator('.child-quiz-audio-settings summary').click();
 await navigate(page,'quiz'); await page.locator('#child-quiz-answer').fill('eple');
 const submit=page.locator('#child-quiz-form button[type=submit]');
 await submit.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('#child-quiz-section')?.dataset.quizInView==='true');
 // The fixed launcher must remain non-interactive even after the text input blurs.
 await page.locator('#child-quiz-answer').blur();
 assert.equal(await page.locator('#companion-launcher').evaluate(el=>getComputedStyle(el).visibility),'hidden');
 assert.equal(await page.locator('#companion-launcher').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
 await page.locator('#child-quiz-answer').focus();
 await submit.click();
 await page.locator('#child-quiz-feedback').getByText(/Riktig/).waitFor();
 assert.match(await page.locator('#child-quiz-feedback').innerText(),/Riktig/);
 assert.equal(await page.locator('#child-quiz-stat-correct').textContent(),'1');
 assert.ok(await page.locator('#child-quiz-track').evaluate(el=>el.value>0));
 assert.equal(await page.locator('#child-quiz-feedback').getAttribute('data-result'),'correct');
 await navigate(page,'quiz'); await page.locator('#child-quiz-pause').click();
 await navigate(page,'quiz'); await page.locator('[data-child-quiz-language="nb"]').click();
 assert.match(await page.locator('#child-quiz-question').innerText(),/Se ordet kort/);
 assert.equal(await quiz.getAttribute('data-quiz-language'),'nb');
 assert.equal(await page.locator('#child-quiz-track').evaluate(el=>el.value),0);
 assert.ok(await quiz.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert.equal(await page.locator('#child-quiz-answer').isDisabled(),true);
 await navigate(page,'quiz'); await page.locator('#child-quiz-peek').click();
 assert.equal(await page.locator('#child-quiz-preview').isVisible(),true);
 assert.equal(await page.locator('#child-quiz-answer').isDisabled(),true);
 await navigate(page,'quiz'); await page.locator('#child-quiz-preview').waitFor({state:'hidden',timeout:10000});
 assert.equal(await page.locator('#child-quiz-answer').isEnabled(),true);
 await navigate(page,'quiz'); await page.locator('#child-quiz-pause').click();
 assert.equal(await page.locator('#child-quiz-game').isVisible(),false);
 assert.deepEqual(errors,[]);
});

test('Guardian-shared completion appears on another child device, including unchecked state',async t=>{
 const sharedProgress=new Map();
 const a=await open(t,'?pair='+pair,{sharedProgress});
 await a.page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await navigate(a.page,'learn'); await a.page.locator('#child-homework input[data-child-homework="1"]').click();
 await a.page.waitForFunction(()=>document.querySelector('#child-homework-progress')?.textContent?.includes('1 av 2'));
 await a.page.locator('#child-homework-sync').getByText(/deles med foresatte/).waitFor();
 const key=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:44,task:plan.homework[1]});
 assert.equal(sharedProgress.get(key),true);
 const b=await open(t,'?pair='+pair,{sharedProgress});
 await b.page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 assert.equal(await b.page.locator('#child-homework input[data-child-homework="1"]').isChecked(),true);
 await navigate(b.page,'learn'); await b.page.locator('#child-homework input[data-child-homework="1"]').click();
 await b.page.waitForFunction(()=>document.querySelector('#child-homework-progress')?.textContent?.includes('0 av 2'));
 await b.page.locator('#child-homework-sync').getByText(/deles med foresatte/).waitFor();
 assert.equal(sharedProgress.get(key),false);
 await a.page.reload({waitUntil:'domcontentloaded'});
 await a.page.locator('#child-ready').waitFor({state:'visible'});
 assert.match(await a.page.locator('#child-greeting').textContent(),/Hei, Barn A!/);
 assert.equal(await a.page.locator('#child-homework input[data-child-homework="1"]').isChecked(),false);
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});
test('Failed shared homework save rolls checkbox back and shows an unsaved warning',async t=>{
 const {page,errors,progress}=await open(t,'?pair='+pair,{saveReject:true});
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 // .check() waits for a durable checked state and retries after intentional
 // rollback. A plain click correctly tests the failed-save transition.
 await navigate(page,'learn'); await page.locator('#child-homework input[data-child-homework="1"]').click();
 await page.locator('#child-homework-sync').getByText(/ble ikke lagret/i).waitFor();
 assert.equal(await page.locator('#child-homework input[data-child-homework="1"]').isChecked(),false);
 assert.equal(progress.size,0);
 assert.deepEqual(errors,[]);
});
test('Offline shared status disables homework writes, not unrelated child packing',async t=>{
 const {page,errors}=await open(t,'?pair='+pair,{readReject:true});
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 assert.match(await page.locator('#child-homework-sync').innerText(),/Synkronisering er utilgjengelig/);
 assert.equal(await page.locator('#child-homework input[data-child-homework="1"]').isDisabled(),true);
 await navigate(page,'week'); await page.locator('#child-bag input[type=checkbox]').click();
 assert.equal(await page.locator('#child-bag input[type=checkbox]').isChecked(),true);
 assert.deepEqual(errors,[]);
});
test('Previously checked local homework needs explicit import and never overwrites guardian false',async t=>{
 const sharedProgress=new Map();
 const parentKey=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:44,
  task:plan.homework[0]});
 sharedProgress.set(parentKey,false);
 const {page,calls,errors}=await open(t,'?pair='+pair,{sharedProgress});
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await page.evaluate((id)=>{
  localStorage.setItem('skoleuka.child.checked.v1.'+id+'.2026.44.homework.all',
   JSON.stringify({'0':true,'1':true}));
 },child);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#child-ready').waitFor({state:'visible'});
 assert.match(await page.locator('#child-greeting').textContent(),/Hei, Barn A!/);
 assert.match(await page.locator('#child-import-homework').innerText(),/1 tidligere avkrysning/);
 assert.equal(await page.locator('#child-homework input[data-child-homework="0"]').isChecked(),false);
 await navigate(page,'learn'); await page.locator('#child-import-homework').click();
 const key=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:44,task:plan.homework[1]});
 await navigate(page,'learn'); await page.locator('#child-homework input[data-child-homework="1"]:checked').waitFor();
 await page.locator('#child-homework-sync').getByText(/deles med foresatte/).waitFor();
 assert.equal(sharedProgress.get(parentKey),false);
 assert.equal(sharedProgress.get(key),true);
 assert.equal(calls.filter(x=>x.body?.action==='set-progress').length,1);
 assert.deepEqual(errors,[]);
});

test('Child PWA clearly distinguishes no published link, source outage and unreadable PDF',async t=>{
 const cases=[
  [{status:'unpublished',week:44,year:2026},200,/ikke funnet på trinnsiden/i],
  [{status:'error',errorCode:'pdf_download_failed',week:44,year:2026},200,/kunne ikke hente skolens PDF/i],
  [{status:'unreadable',week:44,year:2026},200,/PDF uten lesbart innhold/i],
  [null,502,/Kunne ikke hente ukeplan/i]
 ];
 for(const [planResponse,planHttpStatus,message] of cases){
  const {page,errors}=await open(t,'?pair='+pair,{planResponse,planHttpStatus});
  await page.locator('#child-greeting').getByText(/Hei, Barn A/).waitFor();
  assert.match(await page.locator('#child-events').innerText(),message);
  assert.match(await page.locator('#child-status').innerText(),message);
  assert.doesNotMatch(await page.locator('#child-status').innerText(),/ikke publisert eller/i);
  assert.deepEqual(errors,[]);
 }
});

test('iPadOS home-screen app restores QR session from copied cookie, not Safari localStorage',async t=>{
 const {page,calls,errors}=await open(t,'',{standalone:true,transferCookie:true});
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('skoleuka.child.device.v1')),session);
 assert.equal(calls.some(c=>c.body?.action==='redeem'),false,
  'The one-time QR must not be redeemed again from the installed app');
 assert.ok(calls.some(c=>c.body?.action==='restore-install'));
 await page.locator('#child-setup').waitFor({state:'hidden'});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#child-ready').waitFor({state:'visible'});
 assert.match(await page.locator('#child-greeting').textContent(),/Hei, Barn A!/);
 assert.equal(calls.filter(c=>c.body?.action==='restore-install').length,1,
  'Once transferred, the installed app keeps its own session');
 assert.deepEqual(errors,[]);
});
test('iPadOS installed app without transfer cookie explains how to reinstall safely',async t=>{
 const {page,errors,calls}=await open(t,'',{standalone:true,transferCookie:false});
 await page.locator('#child-setup').waitFor({state:'visible'});
 assert.match(await page.locator('#child-setup-message').textContent(),/Hjem-skjerm.*på nytt/);
 assert.equal(await page.locator('#child-ready').isVisible(),false);
 assert.ok(calls.some(c=>c.body?.action==='restore-install'));
 assert.equal(calls.some(c=>c.body?.action==='redeem'),false);
 assert.deepEqual(errors,[]);
});

test('Child sees today weather immediately and opens hourly details on a phone',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await page.route('**/api/weather?**',route=>route.fulfill({
  status:200,contentType:'application/json',body:JSON.stringify({
   source:'Meteorologisk institutt / Yr',locationLabel:'Ved Fagerholt skole',
   days:{'2026-10-28':{
    date:'2026-10-28',icon:'⛅',temperature:6,description:'Lettskyet',
    rainMm:0, hours:[
     {hour:8,icon:'⛅',description:'Lettskyet',temperature:5,wind:2,rainMm:0,rainPeriod:1},
     {hour:9,icon:'🌧️',description:'Regn',temperature:6,wind:3,rainMm:0.2,rainPeriod:1}
    ]
   }}
  })
 }));
 await page.reload({waitUntil:'domcontentloaded'});
 const card=page.locator('#child-school-weather .school-weather-open');
 await card.waitFor({state:'visible'});
 await page.waitForFunction(()=>document.querySelector('#child-school-weather .school-weather-temperature')?.textContent==='6 °C');
 assert.match(await card.innerText(),/Været i skoleområdet/);
 await card.click();
 const dialog=page.locator('#child-school-weather .school-weather-dialog');
 assert.equal(await dialog.evaluate(node=>node.open),true);
 assert.match(await dialog.innerText(),/08:00/);
 assert.match(await dialog.innerText(),/09:00/);
 assert.match(await dialog.innerText(),/0,2 mm/);
 await page.keyboard.press('Escape');
 assert.equal(await dialog.evaluate(node=>node.open),false);
 assert.deepEqual(errors,[]);
});


test('Revoked or expired child access clears local QR capability and hides private data',async t=>{
 for(const code of [401,403]){
  const {page,errors}=await open(t,'?pair='+pair,{childHttpStatus:code});
  await page.locator('#child-setup').waitFor({state:'visible'});
  assert.equal(await page.locator('#child-ready').isVisible(),false);
  assert.equal(await page.evaluate(()=>localStorage.getItem('skoleuka.child.device.v1')),null);
  assert.deepEqual(errors,[]);
 }
});


test('Optional Skolekompisen and adventure reuse the existing synced checklist',async t=>{
 const {page,errors,progress}=await open(t,'?pair='+pair);
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor({state:'visible'});
 const host=page.locator('#child-adventure');
 await page.locator('#companion-launcher').click();
 await host.locator('[data-adventure-onboard="birk"]').click();
 await host.getByRole('heading',{name:'Hei, jeg er Birk!'}).waitFor();
 assert.equal(await host.locator('[data-expedition-stop]').count(),4);
 assert.equal(await host.locator('[data-adventure-day]').count(),0);
 assert.equal(await host.locator('.expedition-board [data-adventure-mission]').count(),3);
 assert.equal(await host.getByRole('button',{name:'Vis pakkeliste'}).count(),0);
 assert.equal(await host.locator('.adventure-card').evaluate(el=>el.firstElementChild.classList.contains('adventure-tabs')),true);
 assert.equal(await page.locator('.companion-launcher-new').count(),0);
 assert.match(await host.locator('.adventure-missions').innerText(),/Les en bok/);
 assert.doesNotMatch(await host.innerText(),/hemmelige lekse/);
 await host.getByRole('button',{name:'Vis lekser'}).click();
 await navigate(page,'learn');await page.locator('#child-homework [data-child-homework]').first().check();
 await page.locator('#companion-launcher').click();
 await host.locator('.adventure-meter').getByText(/1 av \d+ oppdrag/).waitFor();
 assert.equal([...progress.values()].filter(Boolean).length,1);
 await host.getByRole('button',{name:'Rommet mitt'}).click();
 assert.equal(await host.locator('[data-adventure-accessory="leaf"]').isDisabled(),true);
 assert.equal(await host.getByRole('button',{name:'Skjul eventyret'}).count(),0);
 assert.equal(await host.locator('[data-adventure-figure]').count(),0);
 await page.locator('#companion-dialog-close').click();
 await page.locator('#companion-launcher').click();
 await host.getByRole('heading',{name:'Hei, jeg er Birk!'}).waitFor();
 assert.deepEqual(errors,[]);
});

test('Guardian demo uses a disposable snapshot and never alters existing QR, quiz or checklist data',async t=>{
 const {page,calls,errors,progress,packing}=await open(t,'?demo=1&pair='+pair);
 await page.getByText('Åpne demomodus fra Min familie.').waitFor();
 assert.equal(calls.length,0);
 await page.evaluate(({session,child})=>{
  localStorage.setItem('skoleuka.child.device.v1',session);
  localStorage.setItem('skoleuka.child.adventure.v1.'+child,JSON.stringify({enabled:false,accessory:'scarf',unlocked:['scarf']}));
 },{session,child});
 const before=await page.evaluate(()=>JSON.stringify({...localStorage}));
 const previewRequests=[],helperRequests=[];
 await page.route('**/api/child-access**',route=>{
  const req=route.request(),url=new URL(req.url());
  previewRequests.push({method:req.method(),action:url.searchParams.get('action'),token:req.headers().authorization});
  if(req.method()!=='GET'||url.searchParams.get('action')!=='guardian-preview')return route.abort();
  assert.equal(url.searchParams.get('childId'),child);
  assert.equal(url.searchParams.get('year'),String(plan.year));
  assert.equal(url.searchParams.get('week'),String(plan.week));
  return route.fulfill({contentType:'application/json',body:JSON.stringify({
   child:{id:child,name:'Barn A',school:'fagerholt',grade:'3',group:'Rød'},
   year:plan.year,week:plan.week,activities:[],progress:[],packing:[]
  })});
 });
 await page.route('**/api/homework-helper',route=>{helperRequests.push(route.request().method());return route.abort();});
 // Use the production stylesheet cascade, including action-system.css.
 const parentHTML=readFileSync(new URL('../../public/index.html',import.meta.url),'utf8');
 const styles=parentHTML.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g).join('');
 await page.route('**/demo-test-host',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:
  '<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+
  '</head><body><button type="button" id="open-demo">Forhåndsvis barneappen</button></body></html>'}));
 await page.goto(server.baseURL+'/demo-test-host');
 await page.evaluate(async({child,plan})=>{
  const {initGuardianPreview}=await import('/guardian-preview.mjs');
  const cloud={familyId:'family',client:{isSignedIn:()=>true,ensureSession:async()=>{},
   session:{access_token:'guardian-test-token'}}};
  const ui=initGuardianPreview({getCloud:()=>cloud,getCalendar:()=>({year:plan.year,week:plan.week})});
  document.getElementById('open-demo').addEventListener('click',()=>ui.open({id:child,name:'Barn A'}));
 },{child,plan});
 assert.equal(await page.locator('#open-demo').innerText(),'Forhåndsvis barneappen');
 await page.getByRole('button',{name:'Forhåndsvis barneappen',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Demomodus'});
 await dialog.waitFor();
 for(const width of [1064,768,390,320]){
  await page.setViewportSize({width,height:790});
  const geometry=await dialog.evaluate(el=>{
   const banner=el.querySelector('.guardian-preview-banner'),actions=el.querySelector('.guardian-preview-actions');
   const buttons=[...actions.querySelectorAll('button')];
   const bounds=banner.getBoundingClientRect();
   return {width:bounds.width,scrollWidth:banner.scrollWidth,clientWidth:banner.clientWidth,
    buttons:buttons.map(b=>{const r=b.getBoundingClientRect(),s=getComputedStyle(b);return {
     width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,
     textFits:b.scrollWidth<=b.clientWidth,whiteSpace:s.whiteSpace,
     background:s.backgroundColor,color:s.color};}),left:bounds.left,right:bounds.right,
     copyBottom:el.querySelector('.guardian-preview-copy').getBoundingClientRect().bottom};
  });
  assert.ok(geometry.scrollWidth<=geometry.clientWidth+1,'Toolbar must not overflow at '+width);
  for(const b of geometry.buttons){
   assert.ok(b.width>=90&&b.height>=44,'Text button must be full-size at '+width);
   assert.ok(b.left>=geometry.left-1&&b.right<=geometry.right+1,'Button must remain inside banner at '+width);
   assert.ok(b.textFits&&b.whiteSpace==='nowrap','Label must fit on one line at '+width);
   if(width<=700)assert.ok(b.top>=geometry.copyBottom,'Mobile actions must be below copy');
  }
  assert.notEqual(geometry.buttons[0].background,geometry.buttons[1].background,'Close action is visually primary');
 }
 await page.setViewportSize({width:390,height:790});
 const demo=page.frameLocator('iframe');
 await demo.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await navigate(demo,'week');await navigate(demo,'learn');await navigate(demo,'home');
 assert.equal(await demo.locator('#child-ready').getAttribute('data-route'),'home');
 assert.equal(await demo.locator('[data-demo-xp]').count(),0);
 await demo.locator('#companion-launcher').click();
 await demo.locator('[data-adventure-onboard="birk"]').click();
 assert.equal(await demo.locator('[data-adventure-action="finale"]').isDisabled(),true);
 const demoTask=demo.locator('[data-adventure-mission^="homework:"]').first();
 await demoTask.click();
 assert.equal(await demoTask.getAttribute('aria-checked'),'true');
 assert.equal(await demo.locator('#companion-launcher').getAttribute('data-feedback'),'homework');
 const demoBag=demo.locator('[data-adventure-mission^="packing:"]').first();
 await demoBag.click();
 assert.equal(await demoBag.getAttribute('aria-checked'),'true');
 assert.equal(await demo.locator('#companion-launcher').getAttribute('data-feedback'),'packing');
 assert.equal(await demo.locator('#child-homework input:checked').count(),1);
 assert.equal(await demo.locator('#child-bag input:checked').count(),1);
 await demo.locator('#companion-dialog-close').click();
 await demo.locator('#child-demo-complete').click();
 await demo.locator('#companion-launcher').click();
 assert.match(await demo.locator('#child-homework-progress').innerText(),/2 av 2/);
 assert.match(await demo.locator('#child-adventure').innerText(),/12 XP/);
 await demo.locator('[data-adventure-action="quiz-en"]').click();
 const quizPartner=demo.locator('#child-quiz-companion');
 await quizPartner.waitFor({state:'visible'});
 assert.equal(await quizPartner.getAttribute('data-figure'),'birk');
 assert.equal(await quizPartner.locator('svg').getAttribute('data-companion-level'),'1');
 assert.equal(await quizPartner.getAttribute('data-reaction'),'ready');
 for(const answer of ['eple','hund']){
  await navigate(demo,'quiz'); await demo.locator('#child-quiz-answer').fill(answer);
  await navigate(demo,'quiz'); await demo.locator('#child-quiz-form button[type="submit"]').click();
  assert.equal(await quizPartner.getAttribute('data-reaction'),'correct');
  await navigate(demo,'quiz'); await demo.locator('#child-quiz-next').click();
 }
 assert.equal(await quizPartner.getAttribute('data-reaction'),'done');
 await demo.getByRole('button',{name:'Hent quizbelønning'}).click();
 await demo.getByText('Quizoppdrag fullført!',{exact:true}).waitFor();
 assert.equal(await quizPartner.getAttribute('data-reaction'),'reward');
 assert.equal(await demo.locator('#companion-launcher').getAttribute('data-feedback'),'quiz');
 assert.match(await demo.locator('#child-adventure').innerText(),/22 XP/);
 await navigate(demo,'home');await demo.locator('#companion-launcher').click();
 await demo.locator('[data-adventure-action="finale"]').click();
 assert.equal(await demo.locator('#companion-launcher').getAttribute('data-feedback'),'finale');
 assert.match(await demo.locator('#child-adventure').innerText(),/37 XP/);
 assert.equal(await demo.locator('[data-adventure-action="finale"]').isDisabled(),true);
 await demo.locator('#companion-dialog-close').click();
 await navigate(demo,'quiz'); await demo.locator('#child-quiz-pause').click();
 assert.equal(await quizPartner.isVisible(),false);
 assert.equal(await quizPartner.locator('img.companion-frame-image').getAttribute('src'),null);
 // B2 intentionally has no sticky launcher anywhere in Øving, even after pause.
 assert.equal(await demo.locator('#companion-launcher').isVisible(),false);
 await navigate(demo,'home');
 await demo.locator('#child-home-dashboard [data-buddy-section="room"]').click();
 await demo.locator('#companion-dialog').waitFor({state:'visible'});
 assert.equal(await demo.locator('[data-adventure-accessory="leaf"]').isDisabled(),false);
 await demo.locator('[data-adventure-accessory="leaf"]').click();
 assert.equal(await demo.locator('[data-adventure-figure]').count(),0);
 await demo.locator('#child-adventure').getByRole('heading',{name:'Hei, jeg er Birk!'}).waitFor();
 assert.match(await demo.locator('#child-adventure').innerText(),/37 XP/);
 assert.equal(await demo.locator('.adventure-room-scene [data-birk-accessory="leaf"]').count(),1);
 // Test controls exist only inside an initialized guardian preview.
 const xpPanel=demo.locator('.companion-demo-xp');
 await xpPanel.getByRole('button',{name:'+50 XP',exact:true}).click();
 assert.match(await demo.locator('#child-adventure').innerText(),/Nivå 2 · 87 XP/);
 assert.equal(await demo.locator('#companion-launcher').getAttribute('data-level'),'2');
 assert.equal(await demo.locator('#companion-launcher').getAttribute('data-feedback'),'level');
 await xpPanel.getByRole('button',{name:'+250 XP',exact:true}).click();
 assert.match(await demo.locator('#child-adventure').innerText(),/Nivå 4 · 337 XP/);
 for(let n=5;n<=12;n++){
  await xpPanel.getByRole('button',{name:'Neste nivå',exact:true}).click();
  assert.equal(await demo.locator('#companion-launcher').getAttribute('data-level'),String(n));
  assert.equal(await demo.locator('.adventure-room-scene [data-companion-level]').getAttribute('data-companion-level'),String(n));
 }
 assert.match(await demo.locator('#child-adventure').innerText(),/Nivå 12 · 1750 XP/);
 assert.equal(await demo.locator('#companion-launcher svg').getAttribute('data-idle-clip'),'birk-12');
 // In room view the room avatar plays, not the separate portrait or sticky avatar.
 const portraitMotion=demo.locator('.adventure-room-scene .companion-idle-motion');
 await demo.locator('.adventure-room-scene svg[data-frame-playing=true]').waitFor();
 assert.equal(await demo.locator('.companion-portrait img.companion-frame-image').getAttribute('src'),null);
 assert.equal(await portraitMotion.evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.equal(await demo.locator('.adventure-room-scene img.companion-frame-image').getAttribute('src'),frameMotionPath('birk-12'));
 const motion=demo.locator('#companion-motion-toggle');await motion.click();assert.equal(await motion.getAttribute('aria-pressed'),'false');
 assert.equal(await portraitMotion.evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.equal(await demo.locator('.adventure-room-scene img.companion-frame-image').getAttribute('src'),null);
 assert.equal(await xpPanel.locator('button:disabled').count(),3);
 await demo.locator('#companion-dialog-close').click();
 await navigate(demo,'quiz'); await demo.locator('[data-child-quiz-language="en"]').click();
 await navigate(demo,'quiz'); await demo.locator('#child-quiz-game').waitFor({state:'visible'});
 await navigate(demo,'learn');await demo.locator('[data-child-help-task]').first().click();
 await demo.locator('[data-child-help="hint"]').click();
 assert.match(await demo.locator('#child-helper-status').innerText(),/ingen AI-forespørsel/);
 await demo.locator('[data-child-help="simpler"]').click();assert.match(await demo.locator('#child-helper-result').innerText(),/Finn én ting/);assert.match(await demo.locator('#child-helper-status').innerText(),/ingen AI-forespørsel/);
 await demo.locator('#child-helper-close').click();
 assert.equal(await demo.locator('#child-remove').isVisible(),false);
 assert.equal(await demo.locator('#child-install-box').isVisible(),false);
 assert.equal(await demo.locator('#child-import-homework').isVisible(),false);
 assert.equal(progress.size,0);assert.equal(packing.size,0);
 assert.deepEqual(previewRequests,[{method:'GET',action:'guardian-preview',token:'Bearer guardian-test-token'}]);
 assert.deepEqual(helperRequests,[]);
 assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before);
 await dialog.getByRole('button',{name:'Nullstill demo'}).click();
 await demo.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await demo.locator('#companion-launcher').click();
 await demo.locator('[data-adventure-onboard="birk"]').waitFor();
 assert.equal(await demo.locator('[data-demo-xp]').count(),0);
 await demo.locator('[data-adventure-onboard="birk"]').click();
 assert.match(await demo.locator('#child-adventure').innerText(),/Nivå 1 · 0 XP/);
 await demo.locator('#companion-dialog-close').click();
 assert.match(await demo.locator('#child-homework-progress').innerText(),/0 av 2/);
 assert.equal(await demo.locator('#child-quiz-game').isVisible(),false);
 await dialog.getByRole('button',{name:'Avslutt demo'}).click();
 assert.equal(await page.locator('iframe').count(),0);
 assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before);
 assert.deepEqual(errors,[]);
});

test('Persistent companion earns once and restores profile on another device',async t=>{
 const sharedProgress=new Map(),sharedCompanion={profile:{exists:false,enabled:false,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:0},earned:new Set()};
 const a=await open(t,'?pair='+pair,{sharedProgress,sharedCompanion});
 const adventure=a.page.locator('#child-adventure');
 await a.page.locator('#companion-launcher').click();
 await adventure.locator('[data-adventure-onboard="birk"]').click();
 await adventure.getByText(/Nivå 1 · 0 XP/).waitFor();
 await a.page.locator('#companion-dialog-close').click();
 await navigate(a.page,'learn');
 const task=a.page.locator('#child-homework [data-child-homework]').first();
 await task.check();
 await a.page.waitForFunction(()=>document.querySelector('#child-adventure')?.textContent.includes('Nivå 1 · 5 XP'));
 assert.match(await adventure.locator('.companion-feedback').textContent(),/\+5 XP/);
 await task.uncheck();
 await a.page.waitForFunction(()=>document.querySelector('#child-adventure .adventure-card')?.dataset.companionBusy==='false');
 await task.check();
 await a.page.waitForFunction(()=>document.querySelector('#child-adventure .adventure-card')?.dataset.companionBusy==='false');
 assert.equal(sharedCompanion.profile.xp,5);
 await a.page.locator('#companion-launcher').click();
 await adventure.getByRole('button',{name:'Rommet mitt'}).click();
 assert.equal(await adventure.locator('[data-adventure-figure]').count(),0);
 const b=await open(t,'?pair='+pair,{sharedProgress,sharedCompanion});
 await b.page.locator('#companion-launcher[data-figure="birk"]').waitFor();
 await b.page.locator('#companion-launcher').click();
 await b.page.locator('#child-adventure').getByText(/Nivå 1 · 5 XP/).waitFor();
 assert.equal(await b.page.locator('[data-adventure-onboard]').count(),0);
 await b.page.getByRole('heading',{name:'Hei, jeg er Birk!'}).waitFor();
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('Illustrated companion and wardrobe remain usable at mobile and desktop widths',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);
 const host=page.locator('#child-adventure');
 await page.locator('#companion-launcher').click();
 await host.locator('[data-adventure-onboard="birk"]').click();
 await host.getByRole('button',{name:'Rommet mitt'}).click();
 assert.equal(await host.locator('.companion-room-art').count(),1);
 assert.equal(await host.locator('.companion-portrait [data-birk-accessory="scarf"],.adventure-room-scene [data-birk-accessory="scarf"]').count(),2);
 assert.equal(await host.locator('.companion-item').count(),3);
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  const metrics=await host.evaluate(el=>{
   const cards=[...el.querySelectorAll('.companion-item')];
   return {overflow:el.scrollWidth>el.clientWidth+1,
    room:el.querySelector('.adventure-room').scrollWidth>el.querySelector('.adventure-room').clientWidth+1,
    buttons:cards.map(b=>({height:b.getBoundingClientRect().height,width:b.getBoundingClientRect().width,
     overflow:b.scrollWidth>b.clientWidth+1}))};
  });
  assert.equal(metrics.overflow,false,'companion overflow '+width);
  assert.equal(metrics.room,false,'room overflow '+width);
  assert.ok(metrics.buttons.every(b=>b.height>=44&&b.width>=44&&!b.overflow),'wardrobe geometry '+width);
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 await host.locator('.adventure-card').evaluate(el=>el.classList.add('companion-celebrate'));
 assert.equal(await host.locator('.birk-character').first().evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.equal(await host.locator('[data-adventure-accessory="leaf"]').isDisabled(),true);
 assert.deepEqual(errors,[]);
});

test('Expedition milestones follow verified progress and toggle the original checklists',async t=>{
 const {page,calls,errors,progress,packing}=await open(t,'?pair='+pair);
 const host=page.locator('#child-adventure');
 await page.locator('#companion-launcher').click();
 await host.locator('[data-adventure-onboard="birk"]').click();
 assert.equal(await host.locator('.expedition-scene').count(),1);
 assert.equal(await host.locator('[data-expedition-stop]').count(),4);
 assert.equal(await host.locator('[data-expedition-stop][data-reached="true"]').count(),1);
 assert.match(await host.locator('.expedition-board').innerText(),/Frist fredag/i);
 const task=host.locator('[data-adventure-mission^="homework:"]').first();
 await task.click();await page.waitForFunction(()=>document.querySelector('[data-adventure-mission^="homework:"]')?.getAttribute('aria-disabled')==='false');
 assert.equal(await task.getAttribute('aria-checked'),'true');
 assert.equal([...progress.values()].filter(Boolean).length,1);
 assert.equal(await host.locator('[data-expedition-stop][data-reached="true"]').count(),2);
 assert.equal(await page.locator('#child-homework input:checked').count(),1);
 await task.click();await page.waitForFunction(()=>document.querySelector('[data-adventure-mission^="homework:"]')?.getAttribute('aria-disabled')==='false');
 assert.equal(await task.getAttribute('aria-checked'),'false');
 assert.equal(await host.locator('[data-expedition-stop][data-reached="true"]').count(),1);
 const bag=host.locator('[data-adventure-mission^="packing:"]').first();
 await bag.click();await page.waitForFunction(()=>document.querySelector('[data-adventure-mission^="packing:"]')?.getAttribute('aria-disabled')==='false');
 assert.equal(await bag.getAttribute('aria-checked'),'true');
 assert.equal([...packing.values()].filter(Boolean).length,1);
 assert.equal(await page.locator('#child-bag input:checked').count(),1);
 assert.equal(calls.filter(c=>c.body?.action==='set-progress').length,2);
 assert.equal(calls.filter(c=>c.body?.action==='set-packing').length,1);
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  const bounds=await host.locator('.expedition-world').evaluate(el=>({
   overflow:el.scrollWidth>el.clientWidth+1,
   buttons:[...el.querySelectorAll('[data-adventure-mission]')].map(b=>({height:b.getBoundingClientRect().height,width:b.getBoundingClientRect().width}))
  }));
  assert.equal(bounds.overflow,false);
  assert.ok(bounds.buttons.every(b=>b.width>=44&&b.height>=44),'usable mission controls at '+width);
 }
 assert.deepEqual(errors,[]);
});

test('Rejected mission update restores both map and original checklist',async t=>{
 const {page,progress,errors}=await open(t,'?pair='+pair,{saveReject:true});
 const host=page.locator('#child-adventure');
 await page.locator('#companion-launcher').click();
 await host.locator('[data-adventure-onboard="birk"]').click();
 const mission=host.locator('[data-adventure-mission^="homework:"]').first();
 await mission.click();
 await host.getByText('Endringen ble ikke lagret i familiekontoen. Prøv igjen.',{exact:true}).waitFor();
 assert.equal(await mission.getAttribute('aria-checked'),'false');
 assert.equal(await page.locator('#child-homework input:checked').count(),0);
 assert.equal(await host.locator('.expedition-scene').getAttribute('data-scene-progress'),'0');
 assert.equal(await host.locator('[data-new-discovery="true"]').count(),0);
 assert.equal(progress.size,0);assert.deepEqual(errors,[]);
});

test('Integrated header avatar opens an optional modal and persists first choice',async t=>{
 const sharedCompanion={profile:{exists:false,enabled:false,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:0},earned:new Set()};
 const {page,calls,errors}=await open(t,'?pair='+pair,{sharedCompanion});
 const launcher=page.locator('#companion-launcher'),dialog=page.locator('#companion-dialog');
 await launcher.waitFor();assert.equal(await dialog.isVisible(),false);
 assert.equal(await launcher.getAttribute('data-launcher-mode'),'welcome');
 assert.equal(await launcher.getByText('Start eventyret!',{exact:true}).count(),1);
 assert.equal(await launcher.locator('[data-companion-level]').count(),0);
 assert.equal(await launcher.locator('img.companion-frame-image').count(),0);
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  const m=await launcher.evaluate(el=>{const b=el.getBoundingClientRect();return {position:getComputedStyle(el).position,w:b.width,h:b.height,right:innerWidth-b.right,bottom:innerHeight-b.bottom};});
  assert.equal(m.position,'relative');assert.ok(m.w>=44&&m.h>=44&&m.right>=0&&m.bottom>=0,'Launcher is integrated in the top area');
 }
 await launcher.click();assert.equal(await dialog.isVisible(),true);
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  const closeButton=await page.locator('#companion-dialog-close').boundingBox();
  assert.ok(closeButton&&closeButton.width>=44&&closeButton.height>=44,'Close retains accessible touch target with canonical action styles: '+JSON.stringify({viewport:width,box:closeButton,engine:process.env.QA_BROWSER||'chromium'}));
 }
 assert.equal(await dialog.locator('[data-adventure-onboard]').count(),4);
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 assert.equal(calls.filter(c=>c.body?.onboard).length,0);
 await launcher.click();await dialog.locator('#companion-name').fill('Måne');await dialog.locator('[data-adventure-onboard="luna"]').click();
 await dialog.getByRole('heading',{name:'Hei, jeg er Måne!'}).waitFor();
 await page.locator('#companion-dialog-close').click();await launcher.waitFor();
 assert.equal(await launcher.getAttribute('data-figure'),'luna');
 assert.equal(await launcher.getAttribute('data-launcher-mode'),'avatar');
 assert.equal(await launcher.locator('.companion-welcome-copy').count(),0);
 assert.equal(calls.filter(c=>c.body?.onboard).length,1);
 const b=await open(t,'?pair='+pair,{sharedCompanion});await b.page.locator('#companion-launcher[data-figure="luna"]').waitFor();
 await b.page.locator('#companion-launcher').click();assert.equal(await b.page.locator('[data-adventure-onboard]').count(),0);
 await b.page.getByRole('heading',{name:'Hei, jeg er Måne!'}).waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual(b.errors,[]);
});

test('Sticky reactions follow confirmed writes only, for all four figures and reduced motion',async t=>{
 for(const figure of ['birk','luna','flamme','pixel']){
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const {page,errors,calls}=await open(t,'?pair='+pair,{saveGate:gate});
  const launcher=page.locator('#companion-launcher'),dialog=page.locator('#companion-dialog');
  await launcher.click();await dialog.locator('[data-adventure-onboard="'+figure+'"]').click();
  await page.locator('#companion-dialog-close').click();
  assert.equal(await launcher.getAttribute('data-figure'),figure);
  await navigate(page,'learn');
 const task=page.locator('#child-homework [data-child-homework]').first();
  await task.check();
  await page.waitForFunction(()=>document.querySelector('#child-homework input')?.disabled);
  assert.equal(await launcher.getAttribute('data-feedback'),null,'pending request must not celebrate');
  release();
  await page.locator('#companion-launcher[data-feedback="homework"]').waitFor();
  const name=await launcher.locator('.birk-character').evaluate(el=>getComputedStyle(el).animationName);
  assert.equal(name,{birk:'sticky-birk-hop',luna:'sticky-luna-flutter',flamme:'sticky-flamme-bounce',pixel:'sticky-pixel-dance'}[figure]);
  assert.equal(await launcher.locator('.companion-idle-motion').evaluate(el=>getComputedStyle(el).animationName),'none','reward has priority over idle');
  assert.match(await launcher.locator('.companion-launcher-feedback').textContent(),/Lekse gjort/);
  await page.waitForFunction(()=>!document.querySelector('#companion-launcher')?.dataset.feedback);
  await task.uncheck();
  await page.waitForFunction(()=>!document.querySelector('#child-homework input')?.disabled);
  assert.equal(await launcher.getAttribute('data-feedback'),null,'undo must not celebrate');
  if(figure==='pixel')await page.emulateMedia({reducedMotion:'reduce'});
  await navigate(page,'week');
 await page.locator('#child-bag input').first().check();
  await page.locator('#companion-launcher[data-feedback="packing"]').waitFor();
  assert.equal(await launcher.locator('.birk-character').evaluate(el=>getComputedStyle(el).animationName),figure==='pixel'?'none':'sticky-companion-nod');
  if(figure==='pixel')assert.equal(await launcher.getAttribute('data-idle-enabled'),'false');
  assert.match(await launcher.locator('.companion-launcher-feedback').textContent(),/Pakket og klart/);
  assert.ok(calls.some(c=>c.body?.action==='set-packing'));
  assert.deepEqual(errors,[]);
 }
});
test('Rejected homework and packing never trigger sticky feedback',async t=>{
 const {page,errors}=await open(t,'?pair='+pair,{saveReject:true,packReject:true});
 const launcher=page.locator('#companion-launcher');
 await launcher.click();await page.locator('[data-adventure-onboard="luna"]').click();
 await page.locator('#companion-dialog-close').click();
 await navigate(page,'learn');await page.locator('#child-homework [data-child-homework]').first().click();
 await page.locator('#child-homework-sync').filter({hasText:'Endringen ble ikke lagret i familiekontoen. Prøv igjen.'}).waitFor({state:'visible'});
 assert.equal(await launcher.getAttribute('data-feedback'),null);
 assert.equal(await page.locator('#child-homework input:checked').count(),0);
 await navigate(page,'week');
 await page.locator('#child-bag input').first().click();
 await page.locator('#child-status').filter({hasText:'Pakkestatus ble ikke delt med foreldrene. Prøv igjen.'}).waitFor({state:'visible'});
 assert.equal(await launcher.getAttribute('data-feedback'),null);
 assert.equal(await page.locator('#child-bag input:checked').count(),0);
 assert.deepEqual(errors,[]);
});

test('Sticky milestones use confirmed XP and wardrobe snapshots, not optimistic checks',async t=>{
 for(const baseline of [10,45]){
  const earned=new Set(Array.from({length:baseline/5},(_,i)=>'h:prior-'+i));
  const profile={exists:true,enabled:true,figure:'flamme',accessory:'scarf',unlocked:baseline===45?['scarf','leaf']:['scarf'],xp:baseline};
  const {page,errors}=await open(t,'?pair='+pair,{sharedCompanion:{profile,earned}});
  const launcher=page.locator('#companion-launcher');
  await launcher.waitFor();
  await page.waitForFunction(x=>document.querySelector('#child-adventure')?.textContent.includes(x+' XP'),baseline);
  await page.waitForFunction(()=>document.querySelector('#child-adventure .adventure-card')?.dataset.companionBusy==='false');
  assert.equal(await launcher.getAttribute('data-feedback'),null,'restored progress must not celebrate');
  await navigate(page,'learn');await page.locator('#child-homework [data-child-homework]').first().check();
  await page.locator('#companion-launcher[data-feedback="'+(baseline===45?'level':'reward')+'"]').waitFor();
  assert.equal(profile.xp,baseline+5);
  await launcher.locator('.companion-launcher-feedback').waitFor({state:'visible'});
  await launcher.locator('.companion-launcher-feedback').waitFor({state:'detached'});
  assert.equal(await launcher.locator('.companion-launcher-xp').count(),0);
  assert.equal(await launcher.locator('[data-companion-level]').getAttribute('data-companion-level'),baseline===45?'2':'1');
  assert.deepEqual(errors,[]);
 }
});

test('Current evolution is consistent in launcher, portrait and room; no future forms',async t=>{
 for(const [figure,xp,level] of [['birk',0,1],['luna',130,3],['flamme',830,8],['pixel',1750,12]]){
  const profile={exists:true,enabled:true,figure,accessory:'scarf',unlocked:xp>=15?['scarf','leaf']:['scarf'],xp};
  const earned=new Set(Array.from({length:xp/5},(_,i)=>'h:prior-'+i));
  const {page,errors}=await open(t,'?pair='+pair,{sharedCompanion:{profile,earned}});
  await page.bringToFront();
  const launcher=page.locator('#companion-launcher'),host=page.locator('#child-adventure');
  await launcher.locator('[data-companion-level="'+level+'"]').waitFor();
  assert.equal(await launcher.locator('.companion-launcher-xp').count(),0);
  assert.doesNotMatch(await launcher.getAttribute('aria-label'),/XP/);
  const asset=await launcher.locator('svg image').getAttribute('href');
  assert.equal(asset,'/barn/avatar-assets/'+figure+'-'+String(level).padStart(2,'0')+'.webp');
  const loaded=await page.evaluate(async src=>{const i=new Image();i.src=src;await i.decode();return i.naturalWidth===384&&i.naturalHeight===384;},asset);assert.equal(loaded,true);
  const fit=await launcher.evaluate(el=>{
   const svg=el.querySelector('svg'),v=svg.viewBox.baseVal,s=getComputedStyle(el),rect=svg.getBoundingClientRect(),button=el.getBoundingClientRect();
   return {viewBox:v.width,svgWidth:rect.width,svgHeight:rect.height,buttonWidth:button.width,buttonHeight:button.height,background:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow};
  });
  assert.ok(fit.viewBox<=160&&fit.viewBox>=65,'Measured ink bounds, including all motion poses');
  assert.ok(fit.svgWidth>=100&&fit.svgHeight>=100&&Math.abs(fit.svgWidth-fit.buttonWidth)<1&&Math.abs(fit.svgHeight-fit.buttonHeight)<1,'Artwork fills the larger launcher');
  assert.equal(fit.background,'rgba(0, 0, 0, 0)');assert.equal(fit.border,'0px');assert.equal(fit.shadow,'none');
  const clip=figure+'-'+String(level).padStart(2,'0');
  assert.equal(await launcher.locator('svg').getAttribute('data-idle-clip'),clip);
  // Wait for confirmed initial sync and any higher-priority feedback to settle.
  await page.waitForFunction(()=>document.querySelector('#child-adventure .adventure-card')?.dataset.companionBusy==='false');
  await page.waitForFunction(()=>!document.hidden&&!document.querySelector('#companion-launcher')?.hasAttribute('data-feedback'));
  if(frameMotionPath(clip)){
   await launcher.locator('svg[data-frame-playing=true]').waitFor();
   assert.equal(await launcher.locator('img.companion-frame-image').getAttribute('src'),frameMotionPath(clip));
   assert.equal(await launcher.locator('.companion-idle-motion').evaluate(el=>getComputedStyle(el).animationName),'none');
  }else{
  await page.waitForFunction(id=>{const el=document.querySelector('#companion-launcher .companion-idle-motion');return el&&getComputedStyle(el).animationName==='companion-idle-'+id;},clip);
  assert.equal(await launcher.locator('.companion-idle-motion').evaluate(el=>getComputedStyle(el).animationIterationCount),'infinite');
  // Measure the actual screen-space motion of the artwork, not just a CSS animation name.
  const motion=await launcher.locator('.companion-idle-motion').evaluate(measureIdleLift);
  assert.ok(motion.lift>=5,'Visible lift must be >=5 CSS pixels: '+JSON.stringify({clip,...motion}));
  assert.ok(motion.returnOffset<1,'Loop must return to resting position: '+JSON.stringify({clip,...motion}));
  }
  await launcher.click();assert.equal(await host.locator('[data-demo-xp]').count(),0);
  await host.locator('.companion-level').getByText('Nivå '+level+' · '+xp+' XP',{exact:false}).waitFor();
  await host.locator('.companion-level').getByText(({1:'50 XP til neste evolusjon',3:'100 XP til neste evolusjon',8:'200 XP til neste evolusjon',12:'Maksnivå nådd!'})[level],{exact:true}).waitFor();
  assert.equal(await host.locator('.companion-level progress').count(),1);
  if(frameMotionPath(clip))assert.equal(await launcher.locator('img.companion-frame-image').getAttribute('src'),null);
  assert.equal(await launcher.locator('.companion-idle-motion').evaluate(el=>getComputedStyle(el).animationName),'none');
  const toggle=page.locator('#companion-motion-toggle');await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  await page.locator('#companion-dialog-close').click();assert.equal(await launcher.locator('.companion-idle-motion').evaluate(el=>getComputedStyle(el).animationName),'none');
  if(frameMotionPath(clip))assert.equal(await launcher.locator('img.companion-frame-image').getAttribute('src'),null);
  await launcher.click();await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  assert.equal(await host.locator('.companion-portrait [data-companion-level]').getAttribute('data-companion-level'),String(level));
  await host.getByRole('button',{name:'Rommet mitt'}).click();
  assert.equal(await host.locator('.adventure-room-scene [data-companion-level]').getAttribute('data-companion-level'),String(level));
  assert.equal(await host.locator('[data-companion-level]:not([data-companion-level="'+level+'"])').count(),0);
  if(level===12)await host.getByText('Maksnivå nådd!',{exact:true}).waitFor();
  for(const width of [320,390,768,1064]){await page.setViewportSize({width,height:790});const m=await host.evaluate(el=>({overflow:el.scrollWidth>el.clientWidth+1,tabs:[...el.querySelectorAll('.adventure-tabs button')].map(b=>b.getBoundingClientRect().height)}));assert.equal(m.overflow,false);assert.ok(m.tabs.every(h=>h>=44));}
  assert.deepEqual(errors,[]);
  await page.close();
 }
});

test('New room collection claims server-confirmed rewards, equips and unequips without changing avatar',async t=>{
 const sharedRoom={year:2026,week:49,items:[{item_id:'legacy-scarf',equipped:false}]};
 const sharedCompanion={profile:{exists:true,enabled:true,figure:'luna',accessory:'scarf',unlocked:['scarf'],xp:0},earned:new Set()};
 const {page,errors,calls}=await open(t,'?pair='+pair,{sharedCompanion,sharedRoom});
 const launcher=page.locator('#companion-launcher'),host=page.locator('#child-adventure');
 await launcher.locator('[data-companion-figure="luna"]').waitFor();await launcher.click();await host.getByRole('button',{name:'Rommet mitt'}).click();
 assert.equal(await host.getByText('Garderoben',{exact:true}).count(),0);
 await host.locator('[data-room-claim]').click();await page.waitForFunction(()=>document.querySelector('[data-room-collection]')?.textContent.includes('Mine skatter · 2 samlet'));
 await host.locator('[data-room-collection]').click();assert.equal(calls.filter(c=>c.body?.action==='room-equip').length,0);const item=host.locator('[data-room-equip="2026-w49-a"]');
 await item.click();await host.locator('[data-room-decor="2026-w49-a"]').waitFor();
 assert.match(await item.textContent(),/Ta bort/);await item.click();await host.locator('[data-room-decor="2026-w49-a"]').waitFor({state:'detached'});
 assert.equal(await launcher.getAttribute('data-figure'),'luna');assert.equal(sharedCompanion.profile.accessory,'scarf');
 assert.equal(calls.filter(c=>c.body?.action==='room-equip').length,2);assert.deepEqual(errors,[]);
});

import {ROOM_CATALOG} from '../../public/barn/room-rewards-core.mjs';
test('All four homes fit six furnished slots and touch controls at phone and desktop widths',async t=>{
 const slots=['light','furniture','plant','wall','treasure','display'];
 for(const figure of ['birk','luna','flamme','pixel']){
  const sharedRoom={year:2026,week:49,items:slots.map(slot=>({item_id:ROOM_CATALOG.find(i=>i.slot===slot).id,equipped:true}))};
  const sharedCompanion={profile:{exists:true,enabled:true,figure,accessory:'scarf',unlocked:['scarf'],xp:0},earned:new Set()};
  const {page,errors}=await open(t,'?pair='+pair,{sharedCompanion,sharedRoom});await page.bringToFront();
  await page.locator('#companion-launcher [data-companion-figure="'+figure+'"]').waitFor();await page.locator('#companion-launcher').click();const host=page.locator('#child-adventure');await host.getByRole('button',{name:'Rommet mitt'}).click();await host.locator('[data-room-collection]').click();
  assert.equal(await host.locator('.room-decor').count(),6);await host.locator('.adventure-room-scene svg[data-frame-playing=true]').waitFor();assert.equal(await host.locator('[data-room-equip]').count(),6);assert.equal(await host.locator('.companion-room-art').getAttribute('data-room-theme'),figure);
  const background=host.locator('.room-background img');await background.evaluate(img=>img.decode());assert.ok(await background.evaluate(img=>img.naturalWidth>=960));const src=await background.evaluate(img=>img.currentSrc);assert.ok(src.endsWith('room-'+figure+'.webp')||src.endsWith('room-'+figure+'-mobile.webp'));
  for(const width of [320,390,768,1064]){
   await page.setViewportSize({width,height:790});const m=await host.locator('.adventure-room').evaluate(el=>{const scene=el.querySelector('.adventure-room-scene'),s=scene.getBoundingClientRect();return {overflow:el.scrollWidth>el.clientWidth+1,decor:[...scene.querySelectorAll('.room-decor')].map(d=>{const b=d.getBoundingClientRect();return b.width>0&&b.left>=s.left-1&&b.right<=s.right+1&&b.top>=s.top-1&&b.bottom<=s.bottom+1;}),buttons:[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height)};});
   assert.equal(m.overflow,false,figure+' width '+width);assert.ok(m.decor.every(Boolean),figure+' clipped '+width);assert.ok(m.buttons.every(h=>h>=44));
  }
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>!document.querySelector('.adventure-room-scene svg[data-frame-playing=true]'));const effects=host.locator('.room-decor-magical .room-treasure-object');for(let i=0;i<await effects.count();i++)assert.equal(await effects.nth(i).evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.deepEqual(errors,[]);await page.close();
 }
});
test('Guardian room demo simulates weeks and collection without writes; reset restores original snapshot',async t=>{
 const {page,calls,errors}=await open(t,'?demo=1');await page.getByText('Åpne demomodus fra Min familie.').waitFor();
 const before=await page.evaluate(()=>JSON.stringify({...localStorage}));const requests=[];
 await page.route('**/api/child-access**',route=>{
  const req=route.request(),url=new URL(req.url());requests.push([req.method(),url.searchParams.get('action')]);
  if(req.method()!=='GET'||url.searchParams.get('action')!=='guardian-preview')return route.abort();
  return route.fulfill({contentType:'application/json',body:JSON.stringify({child:{id:child,name:'Barn A',school:'fagerholt',grade:'3',group:'Rød'},year:plan.year,week:plan.week,activities:[],progress:[],packing:[],companion:{exists:true,enabled:true,figure:'flamme',accessory:'scarf',unlocked:['scarf'],xp:0},room:{year:2026,week:49,items:[]}})});
 });
 await page.route('**/demo-test-host',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><button id="open-demo">Forhåndsvis</button>'}));await page.goto(server.baseURL+'/demo-test-host');
 await page.evaluate(async({child,year,week})=>{const {initGuardianPreview}=await import('/guardian-preview.mjs');const ui=initGuardianPreview({getCloud:()=>({familyId:'family',client:{isSignedIn:()=>true,ensureSession:async()=>{},session:{access_token:'guardian-test-token'}}}),getCalendar:()=>({year,week})});document.querySelector('#open-demo').onclick=()=>ui.open({id:child,name:'Barn A'});},{child,year:plan.year,week:plan.week});
 await page.locator('#open-demo').click();const demo=page.frameLocator('iframe');await demo.locator('#companion-launcher [data-companion-figure="flamme"]').waitFor();await demo.locator('#companion-launcher').click();await demo.getByRole('button',{name:'Rommet mitt'}).click();await demo.locator('[data-room-demo="gift"]').click();await demo.locator('[data-room-collection]').click();await demo.locator('[data-room-equip="2026-w49-a"]').click();await demo.locator('[data-room-decor="2026-w49-a"]').waitFor();
  await demo.locator('[data-room-layout-action="edit"]').click();
  const decor=demo.locator('[data-room-decor="2026-w49-a"]');
  const beforeX=Number(await decor.getAttribute('data-room-x'));
  await decor.focus();await decor.press(beforeX>50?'ArrowLeft':'ArrowRight');
  assert.notEqual(Number(await decor.getAttribute('data-room-x')),beforeX);
  await demo.locator('[data-room-layout-action="undo"]').click();
  assert.equal(Number(await decor.getAttribute('data-room-x')),beforeX);
  await demo.locator('[data-room-layout-action="edit"]').click();
 await demo.locator('[data-room-demo="next"]').click();await demo.locator('[data-room-demo="gift"]').click();assert.equal(await demo.locator('[data-room-equip]').count(),4);
 await page.locator('[data-preview-reset]').click();await demo.locator('#companion-launcher [data-companion-figure="flamme"]').waitFor();await demo.locator('#companion-launcher').click();await demo.getByRole('button',{name:'Rommet mitt'}).click();await demo.locator('[data-room-collection]').click();assert.equal(await demo.locator('[data-room-equip]').count(),0);assert.deepEqual(requests,[['GET','guardian-preview']]);assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before);assert.deepEqual(errors,[]);
});

test('Chosen companion appears in homework help; only cosmetic ID is sent',async t=>{
 const sharedCompanion={profile:{exists:true,enabled:true,figure:'luna',accessory:'scarf',unlocked:['scarf','leaf'],xp:130},earned:new Set(Array.from({length:26},(_,i)=>'h:prior-'+i))};
 const {page,errors}=await open(t,'?pair='+pair,{sharedCompanion});const requests=[];
 await page.route('**/api/homework-helper',route=>{requests.push(route.request().postDataJSON());return route.fulfill({contentType:'application/json',body:JSON.stringify({help:'Prøv å finne nøkkelord.'})});});
 await page.locator('#companion-launcher [data-companion-figure="luna"][data-companion-level="3"]').waitFor();
 await navigate(page,'learn'); await page.locator('#child-homework [data-child-help-task="1"]').click();
 await page.locator('#child-helper-companion').waitFor({state:'visible'});assert.match(await page.locator('#child-helper-title').innerText(),/Luna/);assert.match(await page.locator('#child-helper-portrait').getAttribute('src'),/luna-03\.webp$/);
 await page.locator('[data-child-help="hint"]').click();await page.locator('#child-helper-result').getByText('Prøv å finne nøkkelord.').waitFor();
 assert.equal(requests.length,1);assert.equal(requests[0].figure,'luna');assert.deepEqual(Object.keys(requests[0]).sort(),['figure','grade','mode','subject','text']);assert.doesNotMatch(JSON.stringify(requests),/Barn A|Bearer/);assert.deepEqual(errors,[]);
});

test('Guided homework dialog keeps task context, limits turns and clears on close',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);const requests=[];
 await page.route('**/api/homework-helper',route=>{requests.push(route.request().postDataJSON());return route.fulfill({contentType:'application/json',body:JSON.stringify({help:'Hint nummer '+requests.length})});});
 await navigate(page,'learn'); await page.locator('#child-homework [data-child-help-task="1"]').click();await page.locator('[data-child-help="hint"]').click();await page.locator('#child-helper-result').getByText('Hint nummer 1',{exact:true}).waitFor();
 for(let n=2;n<=5;n++){await page.locator('[data-child-help="simpler"]').click();await page.locator('#child-helper-result').getByText('Hint nummer '+n,{exact:true}).waitFor();assert.deepEqual(requests[n-1].followup,{choice:'simpler',step:n,previous:'Hint nummer '+(n-1)});assert.equal(requests[n-1].text,requests[0].text);}
 assert.equal(await page.locator('[data-child-help="next"]').isDisabled(),true);assert.equal(await page.locator('#child-helper-limit').isVisible(),true);await page.locator('[data-child-help="understood"]').click();assert.equal(requests.length,5);assert.match(await page.locator('#child-helper-status').innerText(),/Ingen lekser/);
 await page.locator('#child-helper-close').click();await navigate(page,'learn'); await page.locator('#child-homework [data-child-help-task="1"]').click();assert.equal(await page.locator('#child-helper-history').innerText(),'');assert.equal(await page.locator('[data-child-help="hint"]').isVisible(),true);assert.deepEqual(errors,[]);
});

test('Homework companion reactions respect reduced motion and do not award progress',async t=>{
 const sharedCompanion={profile:{exists:true,enabled:true,figure:'pixel',accessory:'scarf',unlocked:['scarf'],xp:0},earned:new Set()};
 const {page,errors,calls}=await open(t,'?pair='+pair,{sharedCompanion});
 let release;const gate=new Promise(resolve=>{release=resolve;});let requests=0;
 await page.route('**/api/homework-helper',async route=>{requests++;if(requests===1)await gate;return route.fulfill({contentType:'application/json',body:JSON.stringify({help:'Finn nøkkelord i oppgaven.'})});});
 await page.locator('#companion-launcher [data-companion-figure="pixel"]').waitFor();await navigate(page,'learn'); await page.locator('#child-homework [data-child-help-task="1"]').click();
 const dialog=page.locator('#child-helper');await dialog.locator('[data-child-help="hint"]').focus();assert.equal(await dialog.getAttribute('data-helper-state'),'listening');
 await dialog.locator('[data-child-help="hint"]').click();await page.waitForFunction(()=>document.querySelector('#child-helper').dataset.helperState==='thinking');
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await dialog.locator('#child-helper-portrait').evaluate(el=>getComputedStyle(el).animationName),'none');release();
 await dialog.locator('#child-helper-result').getByText('Finn nøkkelord i oppgaven.').waitFor();assert.equal(await dialog.getAttribute('data-helper-state'),'explaining');
 await dialog.locator('[data-child-help="stuck"]').click();await page.waitForFunction(()=>document.querySelector('#child-helper').dataset.helperState==='encouraging');
 await dialog.locator('[data-child-help="understood"]').click();assert.equal(await dialog.getAttribute('data-helper-state'),'celebrating');assert.equal(requests,2);assert.equal(sharedCompanion.profile.xp,0);assert.equal(calls.filter(x=>x.body?.action==='companion-bonus').length,0);assert.deepEqual(errors,[]);
});

test('Homework read aloud is opt-in and stops when dialog closes',async t=>{
 const {page,errors}=await open(t,'?pair='+pair,{mockLocalVoice:true});let requests=0;
 await page.route('**/api/homework-helper',route=>{requests++;return route.fulfill({contentType:'application/json',body:JSON.stringify({help:'Finn et nøkkelord.'})});});
 await navigate(page,'learn'); await page.locator('#child-homework [data-child-help-task="1"]').click();assert.equal(await page.locator('#child-helper-voice').isVisible(),false);
 await page.locator('[data-child-help="hint"]').click();await page.locator('#child-helper-result').getByText('Finn et nøkkelord.').waitFor();
 assert.deepEqual(await page.evaluate(()=>window.__voiceEvents),[]);
 await page.locator('#child-helper-read').click();assert.equal(await page.locator('#child-helper').getAttribute('data-helper-speaking'),'true');
 assert.equal((await page.evaluate(()=>window.__voiceEvents))[0][1],'Finn et nøkkelord.');
 await page.locator('#child-helper-close').click();assert.deepEqual((await page.evaluate(()=>window.__voiceEvents)).at(-1),['cancel']);assert.equal(requests,1);assert.deepEqual(errors,[]);
});

test('Homework entrance uses the chosen avatar and actual stage, with safe fallback at mobile widths',async t=>{
 for(const figure of ['birk','luna','flamme','pixel']){
  const sharedCompanion={profile:{exists:true,enabled:true,figure,accessory:'scarf',unlocked:['scarf','leaf'],xp:130,name:'Min kompis'},earned:new Set(Array.from({length:26},(_,i)=>'h:prior-'+i))};
  const {page,errors}=await open(t,'?pair='+pair,{sharedCompanion});
  await navigate(page,'learn');
  const button=page.locator('#child-homework [data-child-help-task="1"]');
  await button.locator('img[src="/barn/avatar-assets/'+figure+'-03.webp"]').waitFor();assert.equal(await button.getAttribute('aria-label'),'Få leksehjelp med Min kompis');
  assert.equal(await page.locator('#child-homework [data-child-help-task="0"]').count(),0);
  for(const width of [320,390,768]){await page.setViewportSize({width,height:790});const rect=await button.boundingBox();assert.ok(rect.height>=44);assert.ok(rect.x>=0&&rect.x+rect.width<=width+1);}
  await button.click();assert.equal(await page.locator('#child-helper-title').innerText(),'Min kompis – leksehjelp');assert.deepEqual(errors,[]);await page.close();
 }
 const {page}=await open(t,'?pair='+pair);await navigate(page,'learn');const button=page.locator('#child-homework [data-child-help-task="1"]');await button.locator('.child-help-entry-copy').waitFor();assert.equal(await button.getAttribute('aria-label'),'Få leksehjelp');assert.equal(await button.locator('img').count(),0);await button.click();assert.equal(await page.locator('#child-helper').isVisible(),true);
});

test('Avatar voice samples are explicit and the chosen voice follows the quiz',async t=>{
 const {page,errors}=await open(t,'?pair='+pair,{mockLocalVoice:true});
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor();
 await page.locator('#companion-launcher').click();
 const host=page.locator('#child-adventure');
 await host.locator('[data-companion-voice="flamme"]').waitFor();
 assert.equal(await host.locator('[data-companion-voice]').count(),4);
 assert.deepEqual(await page.evaluate(()=>window.__voiceEvents),[]);
 await host.locator('[data-companion-voice="flamme"]').click();
 const sample=(await page.evaluate(()=>window.__voiceEvents))[0];
 assert.match(sample[1],/Flamme/);
 assert.ok(sample[3]>1);
 assert.equal(await host.locator('[data-adventure-onboard="flamme"]').isVisible(),true);
 await host.locator('[data-adventure-onboard="flamme"]').click();
 await host.getByRole('heading',{name:'Hei, jeg er Flamme!'}).waitFor();
 assert.deepEqual((await page.evaluate(()=>window.__voiceEvents)).at(-1),['cancel']);
 await page.locator('#companion-dialog-close').click();
 await navigate(page,'quiz'); await page.locator('[data-child-quiz-language="en"]').click();
 assert.equal(await page.locator('#child-quiz-companion').getAttribute('data-figure'),'flamme');
 await navigate(page,'quiz'); await page.locator('#child-quiz-companion-speak').click();
 const reaction=(await page.evaluate(()=>window.__voiceEvents)).at(-1);
 assert.equal(reaction[0],'speak');assert.equal(reaction[3],sample[3]);
 assert.equal(reaction[1],await page.locator('#child-quiz-companion-message').textContent());
 await navigate(page,'quiz'); await page.locator('#child-quiz-pause').click();
 assert.deepEqual((await page.evaluate(()=>window.__voiceEvents)).at(-1),['cancel']);
 assert.deepEqual(errors,[]);
});

test('Repeated child homework is grouped while original weekday keys and group filtering stay intact',async t=>{
 const days=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'];
 const repeated={text:'Les ti minutter hver dag.',subject:'Norsk',group:'Rød',repeatDays:days};
 const partial={text:'Øv på gangetabellen.',subject:'Matematikk',group:'Rød',repeatDays:['Tirsdag','Torsdag']};
 const planResponse={...plan,homework:[{text:'Blå gruppe',group:'Blå'},repeated,{text:'Vanlig lekse',subject:'Norsk',group:'Rød'},partial,{...repeated,group:'Blå'}]};
 const {page,calls,progress,errors}=await open(t,'?pair='+pair,{planResponse});
 await navigate(page,'learn');
 const cards=page.locator('#child-homework .child-homework-item'),daily=cards.filter({has:page.locator('.child-daily-days')});
 await daily.first().waitFor();
 assert.equal(await cards.count(),3);assert.equal(await daily.count(),2);
 const first=daily.first(),second=daily.last();
 assert.equal(await first.locator('input').count(),5);
 assert.equal(await second.locator('input').count(),2);
 assert.deepEqual(await first.locator('input').evaluateAll(nodes=>nodes.map(n=>n.dataset.childHomework)),['1','2','3','4','5']);
 assert.deepEqual(await second.locator('input').evaluateAll(nodes=>nodes.map(n=>n.dataset.childHomework)),['7','8']);
 assert.equal(await first.locator('strong').count(),1);
 assert.match(await first.locator('.child-daily-count').innerText(),/0 av 5/);
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  assert.ok(await first.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await first.locator('.child-daily-day').first().evaluate(el=>el.getBoundingClientRect().height>=44));
 }
 await page.setViewportSize({width:390,height:790});
 for(const [i,day] of days.entries()){
  const input=first.locator('input').nth(i);
  await input.click();
  await page.locator('#child-homework-sync').getByText(/deles med foresatte/).waitFor();
  const key=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:44,task:{...repeated,repeatDay:day}});
  assert.equal(progress.get(key),true);
  assert.equal(await first.locator('.child-daily-progress').evaluate(el=>el.value),i+1);
 }
 assert.match(await first.locator('.child-daily-complete').innerText(),/Ferdig/);
 assert.equal(await second.locator('input:checked').count(),0);
 assert.equal(await page.locator('#child-homework input:checked').count(),5);
 assert.equal(calls.filter(c=>c.body?.action==='set-progress').length,5);
 await first.locator('input').nth(2).click();
 await page.locator('#child-homework-sync').getByText(/deles med foresatte/).waitFor();
 assert.equal(progress.get(taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:44,task:{...repeated,repeatDay:'Onsdag'}})),false);
 assert.equal(await first.locator('.child-daily-complete').count(),0);
 await page.reload({waitUntil:'domcontentloaded'});
 await first.waitFor();
 assert.equal(await first.locator('input:checked').count(),4);
 assert.deepEqual(errors,[]);
});

test('B1 dashboard navigation preserves quiz, shows actual tasks and keeps settings shared',async t=>{
 const {page,errors,calls}=await open(t,'?pair='+pair);
 await page.locator('#child-home-heading').waitFor();
 assert.equal(await page.locator('#child-ready').getAttribute('data-route'),'home');
 assert.match(await page.locator('#child-home-dashboard').innerText(),/Tur for rød/);
 assert.match(await page.locator('#child-home-dashboard').innerText(),/Korpsøvelse/);
 assert.doesNotMatch(await page.locator('#child-home-dashboard').innerText(),/Svømming for blå|Søskenaktivitet/);
 assert.equal(await page.locator('#child-view-learn').isVisible(),false);
 assert.equal(await page.locator('#child-view-quiz').isVisible(),false);
 for(const width of [320,390,768,1064]){
  await page.setViewportSize({width,height:790});
  const nav=page.locator('#child-app-nav');
  assert.equal(await nav.evaluate(el=>getComputedStyle(el).position),width>=850?'sticky':'fixed');
  assert.ok(await nav.evaluate(el=>[...el.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44)));
  assert.ok(await page.locator('#child-home-dashboard').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 }
 await page.setViewportSize({width:390,height:790});
 await page.locator('#child-home-dashboard [data-homework-entry]').click();
 assert.equal(await page.locator('#child-ready').getAttribute('data-route'),'learn');
 assert.equal(await page.locator('[data-homework-filter]').count(),0);
 assert.equal(await page.locator('#child-homework [data-child-homework]').count(),2);
 await navigate(page,'quiz');
 await page.locator('[data-child-quiz-language="en"]').click();
 await page.locator('#child-quiz-answer').fill('eple');
 await page.locator('#child-quiz-answer').blur();
 await navigate(page,'week');
 await page.goBack();
 await page.locator('#child-view-quiz').waitFor({state:'visible'});
 assert.equal(await page.locator('#child-quiz-answer').inputValue(),'eple');
 await page.locator('#child-quiz-form button[type=submit]').click();
 await page.locator('#child-quiz-feedback').getByText(/Riktig/).waitFor();
 await navigate(page,'settings');
 assert.equal(await page.locator('#child-settings-audio #child-quiz-speed').isVisible(),true);
 await page.locator('#child-quiz-speed').selectOption('slow');
 await navigate(page,'quiz');
 assert.equal(await page.locator('#child-quiz-feedback').getAttribute('data-result'),'correct');
 assert.equal(await page.locator('#child-quiz-speed').inputValue(),'slow');
 await navigate(page,'buddy');
 assert.equal(await page.locator('#companion-dialog').isVisible(),true);
 assert.equal(await page.locator('#companion-dialog').evaluate(el=>el.matches(':modal')),true);
 assert.equal(await page.locator('#child-ready').getAttribute('data-route'),'home');
 await page.locator('#companion-dialog-close').click();
 assert.equal(await page.locator('#companion-dialog').isVisible(),false);
 assert.equal(await page.locator('#child-app-nav [aria-current=page]').getAttribute('data-child-route'),'home');
 assert.equal(calls.filter(c=>['set-progress','set-packing','companion-bonus'].includes(c.body?.action)).length,0);
 assert.deepEqual(errors,[]);
});

test('B2.8 compact home, whole-week homework, exact progress and viewport-fixed companion',async t=>{
 const planResponse={...plan,homework:[{text:'Les ti minutter.',subject:'Norsk',group:'Rød',repeatDays:['Mandag','Tirsdag','Onsdag','Torsdag','Fredag']}]};
 const {page,errors}=await open(t,'?pair='+pair,{planResponse});
 await page.locator('#child-home-heading').waitFor();
 const nav=page.locator('#child-app-nav'),gear=page.locator('#child-settings-button'),hero=page.locator('#child-view-home .child-hero'),slot=page.locator('#child-floating-avatar-slot'),launcher=page.locator('#companion-launcher'),progress=page.locator('#child-home-progress-slot progress');
 assert.equal(await nav.locator('button').count(),4);
 assert.equal(await nav.locator('[data-child-route="buddy"]').count(),0);
 assert.equal(await hero.count(),1);
 assert.equal(await gear.isVisible(),true);
 assert.equal(await gear.innerText(),'');
 assert.equal(await progress.getAttribute('max'),'2');
 assert.equal(await progress.getAttribute('value'),'0');
 assert.deepEqual(await page.locator('#child-view-home').evaluate(el=>[...el.children].map(c=>c.id||c.className)),['child-hero','child-home-progress-slot','child-school-weather','child-home-dashboard']);
 for(const [width,height] of [[320,690],[390,790],[768,1024],[1024,768],[1440,900]]){
  await page.setViewportSize({width,height});
  const h=await hero.boundingBox(),p=await page.locator('#child-home-progress-slot').boundingBox();
  assert.ok(p.y>=h.y+h.height-1&&Math.abs(p.x-h.x)<2&&Math.abs(p.width-h.width)<2,'Progress is a full separate row');
  const c=await page.locator('.child-home-cards').boundingBox(),a=await page.locator('.child-home-grid .child-home-schedule').boundingBox();
  if(width>=850)assert.ok(Math.abs(c.y-a.y)<2,'Dashboard columns share the same top edge');
  else assert.ok(a.y>=c.y+c.height-1,'Schedule follows cards on mobile');
 }
 await page.setViewportSize({width:390,height:790});
 await page.locator('#child-home-dashboard [data-homework-entry]').click();
 assert.equal(await page.locator('[data-homework-filter]').count(),0);
 assert.equal(await page.locator('#child-homework input').count(),5);
 assert.equal(await hero.isVisible(),false);
 assert.equal(await launcher.isVisible(),true);
 for(const [width,height] of [[320,690],[390,790],[768,1024],[1024,768],[1440,900]]){
  await page.setViewportSize({width,height});
  const size=await gear.boundingBox();assert.ok(size.width>=44&&size.width<=48&&size.height>=44);
  assert.equal(await slot.evaluate(el=>getComputedStyle(el).display),'contents');
  assert.equal(await slot.evaluate(el=>el.getClientRects().length),0,'No overlay container layout box');
  assert.equal(await launcher.evaluate(el=>getComputedStyle(el).position),'fixed');
  assert.ok(await page.locator('#child-view-learn').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.equal(await launcher.getAttribute('data-launcher-mode'),'welcome');
  assert.equal(await launcher.locator('.companion-welcome-copy').isVisible(),false);
  assert.equal(await launcher.locator('.companion-welcome-arrow').isVisible(),false);
  assert.equal(await launcher.locator('.companion-welcome-art').isVisible(),true);
  const before=await launcher.boundingBox();
  assert.ok(before.width>=44&&before.width<=74&&Math.abs(before.width-before.height)<1,'Compact square egg launcher');
  assert.ok(await launcher.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1),'No text or artwork overflow');
  assert.match(await launcher.getAttribute('aria-label'),/Velg skolekompisen din/);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  const after=await launcher.boundingBox();
  assert.ok(Math.abs(before.x-after.x)<2&&Math.abs(before.y-after.y)<2,'Avatar does not move on scroll');
  if(width<850){const n=await nav.boundingBox();assert.ok(after.y+after.height<=n.y+2,'Avatar above bottom menu');}
  else assert.ok(height-after.y-after.height>=0&&height-after.y-after.height<=24,'Avatar fixed to viewport bottom');
  assert.equal(await page.evaluate(({y,h})=>document.elementFromPoint(8,Math.min(innerHeight-1,y+h/2))?.closest('#child-floating-avatar-slot')!==null,{y:after.y,h:after.height}),false,'No blocking strip across content');
 }
 await page.setViewportSize({width:390,height:790});
 await page.locator('#child-homework input[data-child-homework="2"]').check();
 await page.locator('#child-homework-sync').getByText(/deles med foresatte/).waitFor();
 await navigate(page,'week');await page.locator('#child-bag input').first().check();
 await page.waitForFunction(()=>document.querySelector('#child-bag-progress')?.textContent.includes('1 av 1'));
 await navigate(page,'home');
 assert.equal(await progress.getAttribute('max'),'2');
 assert.equal(await progress.getAttribute('value'),'2');
 assert.match(await page.locator('#child-home-heading').innerText(),/Alt er ferdig/);
 assert.equal(await page.locator('.child-dashboard-complete').count(),2);
 await navigate(page,'quiz');assert.equal(await slot.getAttribute('hidden'),'');
 assert.equal(await page.locator('#companion-launcher').isVisible(),false);
 await navigate(page,'settings');assert.equal(await gear.getAttribute('aria-current'),'page');
 await navigate(page,'home');await launcher.click();await page.locator('[data-adventure-onboard="birk"]').click();
 await page.locator('#companion-dialog-close').click();
 const originalUrl=page.url();
 await page.locator('[data-buddy-section="room"]').click();
 const dialog=page.locator('#companion-dialog');
 assert.equal(await dialog.evaluate(el=>el.matches(':modal')),true);
 await page.locator('.adventure-room-scene').waitFor();
 assert.equal(page.url(),originalUrl);
 await page.locator('#companion-dialog-close').click();
 assert.equal(await hero.isVisible(),true);
 await navigate(page,'week');
 assert.equal(await launcher.getAttribute('data-launcher-mode'),'avatar');
 assert.equal(await launcher.locator('.companion-welcome-art').count(),0);
 await launcher.click();
 assert.equal(await dialog.evaluate(el=>el.matches(':modal')),true);
 await page.locator('#companion-dialog-close').click();
 assert.equal(await page.locator('#child-view-week').isVisible(),true);
 assert.deepEqual(errors,[]);
});

test('Unselected companion opens onboarding from compact week launcher on mobile',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);
 const launcher=page.locator('#companion-launcher');
 await launcher.waitFor();
 assert.equal(await launcher.locator('.companion-welcome-copy').isVisible(),true);
 for(const width of [320,390,768,1024]){
  await page.setViewportSize({width,height:790});
  assert.ok(await launcher.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1),'Home welcome text fits');
 }
 await page.setViewportSize({width:390,height:790});
 await navigate(page,'week');
 await launcher.click();
 await page.locator('#companion-dialog [data-adventure-onboard]').first().waitFor();
 assert.equal(await page.locator('#companion-dialog').evaluate(el=>el.matches(':modal')),true);
 await page.locator('#companion-dialog-close').click();
 assert.equal(await page.locator('#child-view-week').isVisible(),true);
 assert.deepEqual(errors,[]);
});

test('QA 3.0 child QR session: responsive geometry and synthetic visual evidence',async t=>{
 const {page,errors}=await open(t,'?pair='+pair);
 await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor({state:'visible'});
 const target=process.env.QA_VISUAL_DIR;
 if(target)mkdirSync(target,{recursive:true});
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  for(const route of ['home','week','learn','quiz']){
   await navigate(page,route);
   await page.waitForFunction(route=>document.getElementById('child-ready')?.dataset.route===route,route);
   const size=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(size.scroll<=size.viewport+2,route+' '+width+' '+JSON.stringify(size));
   if(target)await page.screenshot({path:target+'/child-'+route+'-'+width+'.png',animations:'disabled'});
  }
 }
 assert.deepEqual(errors,[]);
});

test('Expedition: undated-only, one-task and empty weeks use their actual task count',async t=>{
 for(const scenario of [
  {homework:[{text:'Les når det passer',subject:'Norsk'}],count:1,state:'active',closed:false},
  {homework:[],count:0,state:'rest',closed:false},
  {homework:[],count:0,state:'holiday',closed:true}
 ]){
  const days=Object.fromEntries(['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'].map(day=>[day,{closed:scenario.closed,events:[],bring:[]}]));
  const {page,errors}=await open(t,'?pair='+pair,{planResponse:{...plan,days,homework:scenario.homework}});
  await page.locator('#child-greeting').getByText('Hei, Barn A!').waitFor({state:'visible'});
  await page.locator('#companion-launcher').click();
  const host=page.locator('#child-adventure');
  await host.locator('[data-adventure-onboard="birk"]').click();
  await host.locator('[data-expedition-state="'+scenario.state+'"]').waitFor();
  assert.equal(await host.locator('[data-expedition-stop]').count(),scenario.count?2:0);
  assert.equal(await host.locator('[data-adventure-mission]').count(),scenario.count);
  if(scenario.count){
   assert.match(await host.locator('.expedition-board').innerText(),/Uten oppgitt frist/);
   await host.locator('[data-adventure-mission]').click();
   await host.locator('[data-expedition-state="complete"]').waitFor();
   assert.equal(await host.locator('[data-reached="true"]').count(),2);
  }else assert.equal(await host.locator('[data-adventure-action="finale"]').count(),0);
  assert.deepEqual(errors,[]);
 }
});

test('Expedition reveals the next milestone only after the original checklist write is confirmed',async t=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});t.after(()=>release());
 const {page,calls,errors}=await open(t,'?pair='+pair,{saveGate:gate});
 await page.locator('#companion-launcher').click();
 const host=page.locator('#child-adventure');await host.locator('[data-adventure-onboard="birk"]').click();
 const scene=host.locator('.expedition-scene'),mission=host.locator('[data-adventure-mission^="homework:"]').first();
 await mission.click();
 await host.getByText('Lagrer oppdrag …',{exact:true}).waitFor();
 assert.equal(await scene.getAttribute('data-scene-progress'),'0');
 assert.equal(await host.locator('[data-reached="true"]').count(),1);
 assert.equal(await host.locator('.expedition-hero').getAttribute('data-expedition-celebrate'),'false');
 release();
 await page.waitForFunction(()=>Number(document.querySelector('.expedition-scene')?.dataset.sceneProgress)>0);
 assert.equal(await host.locator('[data-reached="true"]').count(),2);
 assert.equal(await host.locator('[data-discovery]').count(),1);
 assert.equal(calls.filter(c=>c.body?.action==='set-progress').length,1);
 assert.equal(calls.filter(c=>c.body?.action==='companion-bonus').length,0);
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await host.locator('.expedition-traveller').evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.deepEqual(errors,[]);
});
test('Official full school holiday without a published plan offers optional exploration, not fictional XP',async t=>{
 const municipalResponse={schoolId:'fagerholt',year:plan.year,week:plan.week,sourceStatus:'live',
  events:Array.from({length:5},(_,i)=>({date:'2026-10-'+String(26+i),schoolFree:true,label:'Skolefri'}))};
 const {page,calls,errors}=await open(t,'?pair='+pair,{planResponse:{...plan,status:'unpublished',aiStatus:null,homework:[],days:{}},municipalResponse});
 await page.locator('#companion-launcher').click();
 const host=page.locator('#child-adventure');await host.locator('[data-adventure-onboard="birk"]').click();
 await host.locator('[data-expedition-state="holiday"]').waitFor();
 assert.equal(await host.locator('[data-expedition-stop]').count(),0);
 assert.equal(await host.locator('[data-adventure-action="finale"]').count(),0);
 await host.getByRole('button',{name:'Utforsk hjemmet ditt'}).click();
 assert.equal(await host.locator('.adventure-room').isVisible(),true);
 assert.equal(calls.filter(c=>['set-progress','set-packing','companion-bonus'].includes(c.body?.action)).length,0);
 assert.deepEqual(errors,[]);
});

test('Expedition progress and earned XP agree across child devices and checklist replay cannot mint new XP',async t=>{
 const sharedProgress=new Map(),sharedCompanion={profile:{exists:true,enabled:true,figure:'pixel',accessory:'scarf',unlocked:['scarf'],xp:0},earned:new Set()};
 const a=await open(t,'?pair='+pair,{sharedProgress,sharedCompanion});
 const host=a.page.locator('#child-adventure');
 await a.page.locator('#companion-launcher').click();
 const mission=host.locator('[data-adventure-mission^="homework:"]').first();
 await mission.click();await host.getByText(/Nivå 1 · 5 XP/).waitFor();
 const world=await host.locator('.expedition-world').getAttribute('data-expedition-world');
 const percent=await host.locator('.expedition-scene').getAttribute('data-scene-progress');
 const b=await open(t,'?pair='+pair,{sharedProgress,sharedCompanion});
 await b.page.locator('#companion-launcher').click();
 const other=b.page.locator('#child-adventure');
 await other.getByText(/Nivå 1 · 5 XP/).waitFor();
 assert.equal(await other.locator('.expedition-world').getAttribute('data-expedition-world'),world);
 assert.equal(await other.locator('.expedition-scene').getAttribute('data-scene-progress'),percent);
 assert.equal(await other.locator('[data-new-discovery="true"]').count(),0,'Initial load does not replay milestone');
 const same=other.locator('[data-adventure-mission^="homework:"]').first();
 await same.click();await b.page.waitForFunction(()=>document.querySelector('.adventure-card')?.dataset.companionBusy==='false'&&document.querySelector('.expedition-scene')?.dataset.sceneProgress==='0');
 await same.click();await b.page.waitForFunction(()=>document.querySelector('.adventure-card')?.dataset.companionBusy==='false'&&Number(document.querySelector('.expedition-scene')?.dataset.sceneProgress)>0);
 assert.equal(sharedCompanion.profile.xp,5);
 assert.equal(sharedCompanion.earned.size,1);
 assert.equal([...a.calls,...b.calls].filter(c=>c.body?.action==='companion-bonus').length,0);
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('Weekly shared story overlays original missions; broken image keeps local landscape and responsive geometry',async t=>{
 const {page,calls,errors}=await open(t,'?pair='+pair);
 const pack={...localExpeditionPack({year:plan.year,week:plan.week}),source:'ai',title:'Mysteriet ved lyset',hasImage:true,milestoneTitles:['Kartet','Broen','Grotten','Fossen','Skatten']};
 let reads=0;
 await page.route('**/api/expedition-content?**',route=>{reads++;const url=new URL(route.request().url());assert.deepEqual([...url.searchParams.keys()],['year','week']);return route.fulfill({json:pack});});
 await page.route('**/api/expedition-image?**',route=>route.fulfill({status:503,body:''}));
 await page.locator('#companion-launcher').click();
 const host=page.locator('#child-adventure');
 await host.locator('[data-adventure-onboard="birk"]').click();
 await host.locator('[data-expedition-source="ai"]').waitFor();
 await host.getByRole('heading',{name:'Mysteriet ved lyset'}).waitFor();
 await host.locator('.expedition-weekly-image').waitFor({state:'detached'});
 assert.equal(await host.locator('.expedition-base').isVisible(),true);
 assert.equal(await host.locator('[data-adventure-mission]').count(),3);
 assert.equal(await host.locator('[data-expedition-stop]').count(),4);
 const target=process.env.QA_VISUAL_DIR;if(target)mkdirSync(target,{recursive:true});
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  assert.ok(await host.locator('.expedition-world').evaluate(el=>el.scrollWidth<=el.clientWidth+2),'expedition overflow '+width);
  if(target)await host.locator('.expedition-world').screenshot({path:target+'/expedition52-'+width+'.png',animations:'disabled'});
 }
 assert.equal(reads,1);
 assert.equal(calls.filter(c=>c.body?.action==='companion-bonus').length,0);
 assert.deepEqual(errors,[]);
});


test('Cinematic weekly image, progress layers and reduced motion preserve original missions',async t=>{
 const {page,calls,errors}=await open(t,'?pair='+pair);
 const pack={...localExpeditionPack({year:plan.year,week:plan.week}),source:'ai',hasImage:true,visual:{version:1,effects:['aurora','bubbles','spores'],mood:'cool',particleColor:'#ffffff',lightColor:'#91ccff',route:[{x:80,y:14},{x:50,y:22},{x:20,y:14}]}};
 let imageReads=0;
 await page.route('**/api/expedition-content?**',route=>route.fulfill({json:pack}));
 await page.route('**/api/expedition-image?**',route=>{imageReads++;return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#4477aa"/></svg>'});});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('#companion-launcher').click();
 const host=page.locator('#child-adventure');
 await host.locator('[data-adventure-onboard="birk"]').click();
 await host.locator('[data-image-ready="true"]').waitFor();
 const atmosphere=host.locator('.expedition-atmosphere');
 assert.equal(await atmosphere.locator('i').count(),10);
 assert.equal(await atmosphere.getAttribute('aria-hidden'),'true');
 assert.equal(await atmosphere.getAttribute('data-visual-mode'),'configured');
 assert.ok(await atmosphere.locator('[data-effect="aurora"]').count()>0);
 assert.equal(await host.locator('.expedition-traveller').evaluate(el=>el.style.getPropertyValue('--journey-position')),'80%');
 assert.equal(await atmosphere.getAttribute('data-journey-stage'),'0');
 assert.equal(await host.locator('.expedition-journey-hud').innerText(),'0 %');
 assert.equal(await atmosphere.locator('i').first().evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.equal(await host.locator('.expedition-base').isVisible(),false);
 assert.equal(await host.locator('[data-adventure-mission]').count(),3);
 const mission=host.locator('[data-adventure-mission^="homework:"]').first();
 await mission.click();
 await page.waitForFunction(()=>Number(document.querySelector('.expedition-scene')?.dataset.sceneProgress)>0);
 assert.notEqual(await host.locator('.expedition-journey-hud').innerText(),'0 %');
 assert.equal(await host.locator('.expedition-traveller').evaluate(el=>getComputedStyle(el).animationName),'none');
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  assert.ok(await host.locator('.expedition-world').evaluate(el=>el.scrollWidth<=el.clientWidth+2),'cinematic overflow '+width);
 }
 assert.ok(imageReads>=1);
 assert.equal(calls.filter(c=>c.body?.action==='companion-bonus').length,0);
 assert.deepEqual(errors,[]);
});
