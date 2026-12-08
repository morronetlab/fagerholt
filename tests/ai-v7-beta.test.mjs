import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {catalogue} from '../scripts/quality-v70-alpha3-evidence.mjs';
import {diagnoseDate,dateDiagnostics,isoWeek} from '../lib/ai-v7-date-diagnostics.mjs';
import {betaPdfLayout} from '../lib/ai-v7-pdf-layout.mjs';
import {projectV7Raw,adaptV7Plan} from '../lib/ai-v7-adapter.mjs';
import {compareProgressKeys} from '../lib/ai-v7-progress-guard.mjs';
import {betaConfig,betaKey,fetchBetaPdf,listBetaSummaries} from '../lib/ai-v7-beta-runtime.mjs';
import {createV7BetaHandler} from '../netlify/functions/ai-v7-beta.mjs';
import {createV7BetaBackgroundHandler} from '../netlify/functions/ai-v7-beta-background.mjs';
const source='https://www.minskole.no/fixture.pdf';
const bytes=Buffer.from('%PDF-1.7\nfixture-only no remote request\n%%EOF');
const hash=createHash('sha256').update(bytes).digest('hex');
const identity={school:'fagerholt',grade:'3',year:2026,week:50,hash};
const layout={sha256:hash,pages:[{page:1,width:100,height:100,rotation:0,state:'content',lines:[{id:'a',text:'Tur 18.12.2026',box:[10,10,80,20]},{id:'b',text:'Les side 12 til torsdag',box:[10,30,80,40]}],blocks:[],tables:[],headings:[],weekdayBands:[],scopeCandidates:[]}]};
const cat=catalogue(layout);
const e=(id,quote)=>({page:1,sourceIds:[id],quote,visualBox:cat.ids.get(id).box});
const future={category:'events',text:'Tur',date:'2026-12-18',day:'Fredag',scope:'future',evidence:[e('a','Tur 18.12.2026')],sourceStatus:['regional_text']};
const homework={category:'homework',text:'Les side 12 til torsdag',day:'Torsdag',subject:'Norsk',group:null,repeatDays:[],evidence:[e('b','Les side 12 til torsdag')],sourceStatus:['regional_text']};
const result=facts=>({candidate:{facts,quarantine:[],issues:[]},review:{pass:false}});
const plan=(overrides={})=>({schoolId:'fagerholt',grade:'3',year:2026,week:50,pdf:source,homework:[{text:'Les side 12',subject:'Norsk',dueDay:'Torsdag',repeatDays:[]}],days:{Mandag:{events:[],bring:[{label:'Gymsko'}]}},everyday:[],...overrides});
const preview='https://deploy-preview-294--ukeplanen.netlify.app/.netlify/functions/ai-v7-beta';
const env={CONTEXT:'deploy-preview',DEPLOY_ID:'abcdef123456',SITE_NAME:'ukeplanen',SKOLEUKA_V7_BETA_MODE:'shadow-mini'};
test('date diagnostics distinguish actual validator failures without modifying facts',()=>{
 assert.deepEqual(isoWeek('2027-01-01'),{year:2026,week:53});
 assert.equal(diagnoseDate(future,identity,cat),'valid');
 assert.equal(diagnoseDate({...future,date:'2026-12-32'},identity,cat),'invalid_iso_date');
 assert.equal(diagnoseDate({...future,day:'Mandag'},identity,cat),'weekday_mismatch');
 assert.equal(diagnoseDate({...future,scope:'current'},identity,cat),'outside_week_scope_conflict');
 assert.equal(diagnoseDate({...future,category:'homework'},identity,cat),'outside_week_category');
 assert.equal(diagnoseDate({...future,evidence:[e('b','Les side 12 til torsdag')]},identity,cat),'outside_week_date_not_explicit');
 assert.equal(diagnoseDate({...future,date:'2026-12-11'},identity,cat),'current_week_scope_conflict');
 const q={...future,category:'homework',reasons:['date_scope']};
 const d=dateDiagnostics({quarantine:[q]},identity,cat);assert.equal(d.count,1);assert.equal(d.byReason.outside_week_category,1);assert.equal(JSON.stringify(d).includes('Tur'),false);
});
test('PDF.js layout bridge verifies hash and does not fabricate table or rotated evidence',async()=>{
 let destroyed=false,cleaned=0;
 const item={str:'Les',transform:[10,0,0,10,10,80],width:20,height:10};
 const makePage=rotate=>({rotate,getViewport:()=>({width:100,height:100,convertToViewportPoint:(x,y)=>[x,100-y]}),getTextContent:async()=>({items:[item]}),cleanup:()=>cleaned++});
 const doc={numPages:2,getPage:async n=>makePage(n===1?0:90)};
 const x=await betaPdfLayout(bytes,{getDocument:()=>({promise:Promise.resolve(doc),destroy:async()=>{destroyed=true;}})});
 assert.equal(x.sha256,hash);assert.equal(x.pages.length,2);assert.equal(x.pages[0].lines[0].text,'Les');
 assert.deepEqual(x.pages[0].tables,[]);assert.equal(x.pages[1].state,'uncertain');assert.equal(cleaned,2);assert.equal(destroyed,true);
});
test('adapter retains supported categories, never moves a future event into current days or optional tasks into rewards',()=>{
 const f=projectV7Raw(result([future,homework,{...homework,selection:'self_selected_days'},{...homework,category:'packing',requirement:'optional'},{...homework,sourceStatus:['visual_unverified']}]));
 assert.equal(f.raw.homework.length,1);
 assert.equal(f.raw.packing.length,0);
 assert.equal(f.raw.days.flatMap(x=>x.events).length,0);
 assert.ok(f.raw.notices.some(x=>x.text.includes('2026-12-18')));
 assert.equal(f.omitted.homework_semantics_unsupported,1);assert.equal(f.omitted.packing_semantics_unsupported,1);assert.equal(f.omitted.unverified_source,1);
});
test('adapter produces existing API contract and remains non-publishable',()=>{
 const pageLayouts=[{width:100,height:100,items:[{text:'Les side 12 til torsdag',x:10,y:40,width:70}]}];
 const x=adaptV7Plan(result([homework]),{schoolId:'fagerholt',schoolName:'Fagerholt',grade:'3',year:2026,week:50,pdf:source,source,pageLayouts});
 assert.equal(x.plan.parser,'ai');assert.equal(x.plan.status,'partial');assert.equal(x.plan.publicationAllowed,false);
 assert.equal(x.plan.schoolId,'fagerholt');assert.equal(x.plan.week,50);assert.ok(Array.isArray(x.plan.homework));assert.ok(x.plan.days.Mandag);
});
test('exact checklist keys survive harmless case/whitespace changes, not semantic changes',()=>{
 const a=plan(),same=plan({homework:[{...a.homework[0],text:' LES   SIDE 12 '}]});
 assert.equal(compareProgressKeys(a,same,identity).exact,true);
 for(const task of [{...a.homework[0],text:'Les side 13'},{...a.homework[0],dueDay:'Fredag'},{...a.homework[0],group:'Rød gruppe'},{...a.homework[0],repeatDays:['Mandag','Tirsdag']}]){
  const x=compareProgressKeys(a,plan({homework:[task]}),identity);assert.equal(x.exact,false);assert.equal(x.requiresMigrationReview,true);assert.equal(x.homework.removed,1);assert.equal(x.progressWrites,0);assert.equal(x.rewardWrites,0);
 }
 const x=compareProgressKeys(a,plan({days:{Tirsdag:{events:[],bring:[{label:'Gymsko'}]}}}),identity);assert.equal(x.packing.removed,1);assert.equal(x.packing.added,1);assert.equal(x.exact,false);
 assert.throws(()=>compareProgressKeys(a,plan({week:51}),identity),/v7_progress_plan_mismatch/);
 assert.throws(()=>compareProgressKeys(a,plan({pdf:'other'}),identity),/v7_progress_pdf_mismatch/);
});
test('mode and paid guard fail closed even with production misconfiguration',()=>{
 const on={...env,SKOLEUKA_V7_BETA_ALLOW_PAID:'true',V70_BETA_API_KEY:'fake',SKOLEUKA_V7_BETA_TARGETS:JSON.stringify([identity])};
 assert.equal(betaConfig(new Request(preview),env).paidAllowed,false);
 assert.equal(betaConfig(new Request(preview),on).paidAllowed,true);
 assert.equal(betaConfig(new Request('https://www.skoleuka.no/.netlify/functions/ai-v7-beta'),on).preview,false);
 assert.equal(betaConfig(new Request(preview),{...on,CONTEXT:'production'}).paidAllowed,false);
 assert.equal(betaConfig(new Request(preview),{...on,SKOLEUKA_V7_BETA_MODE:'bad'}).paidAllowed,false);
 const cfg=betaConfig(new Request(preview),env);assert.match(betaKey(cfg,identity),/^v7-beta-v1\/abcdef123456\/shadow-mini\/fagerholt\/3\/2026-50\//);
 assert.notEqual(betaKey(cfg,identity),betaKey({...cfg,deploy:'different'},identity));
});
test('dashboard is authorized, private, and inert outside preview',async()=>{
 let reads=0;
 const handler=createV7BetaHandler({env,authorization:()=>true,storeFactory:async()=>{reads++;return {list:async()=>({blobs:[]})};}});
 assert.equal((await handler(new Request('https://www.skoleuka.no/'))).status,200);assert.equal(reads,0);
 const r=await handler(new Request(preview));assert.equal(r.status,200);assert.equal((await r.json()).publicationAllowed,false);assert.match(r.headers.get('Cache-Control'),/no-store/);
 assert.equal(reads,1);
 const disabled=createV7BetaHandler({env:{...env,SKOLEUKA_V7_BETA_MODE:'legacy'},authorization:()=>true,storeFactory:()=>{throw Error('unexpected');}});
 assert.equal((await disabled(new Request(preview))).status,200);
 const denied=createV7BetaHandler({env,authorization:()=>false,storeFactory:()=>{throw Error('unexpected');}});
 assert.equal((await denied(new Request(preview))).status,401);
});
test('shadow worker cannot fetch or write when paid mode is off or authorization fails',async()=>{
 const never=()=>{throw Error('unexpected_access');};
 const handler=createV7BetaBackgroundHandler({env,authorization:()=>true,storeFactory:never,legacyStoreFactory:never,fetchImpl:never});
 assert.equal((await handler(new Request(preview,{method:'POST',body:JSON.stringify({...identity,confirmPaid:true})}))).status,403);
 const on={...env,SKOLEUKA_V7_BETA_ALLOW_PAID:'true',V70_BETA_API_KEY:'fake',SKOLEUKA_V7_BETA_TARGETS:JSON.stringify([identity])};
 const denied=createV7BetaBackgroundHandler({env:on,authorization:()=>false,storeFactory:never,legacyStoreFactory:never,fetchImpl:never});
 assert.equal((await denied(new Request(preview,{method:'POST',headers:{Origin:new URL(preview).origin},body:'{}'}))).status,401);
 const notConfirmed=createV7BetaBackgroundHandler({env:on,authorization:()=>true,storeFactory:never,fetchImpl:never});
 assert.equal((await notConfirmed(new Request(preview,{method:'POST',headers:{Origin:new URL(preview).origin},body:JSON.stringify(identity)}))).status,400);
});
test('source download rejects changed hash and off-host redirect',async()=>{
 const hosts=['www.minskole.no'];
 const good=await fetchBetaPdf(source,hash,{hosts,fetchImpl:async()=>new Response(bytes)});assert.equal(Buffer.compare(good,bytes),0);
 await assert.rejects(fetchBetaPdf(source,'0'.repeat(64),{hosts,fetchImpl:async()=>new Response(bytes)}),/v7_pdf_hash_mismatch/);
 let calls=0;await assert.rejects(fetchBetaPdf(source,hash,{hosts,fetchImpl:async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://evil.example/fixture.pdf'}});}}),/v7_untrusted_pdf/);assert.equal(calls,1);
});

test('Netlify function runtime metadata takes priority over build-only variables',()=>{
 const runtime={deploy:{id:'abcdef123456',context:'deploy-preview'},site:{name:'ukeplanen'}};
 const config=betaConfig(new Request(preview),{SKOLEUKA_V7_BETA_MODE:'legacy'},runtime);
 assert.equal(config.preview,true);assert.equal(config.deploy,'abcdef123456');assert.equal(config.paidAllowed,false);
 assert.equal(betaConfig(new Request(preview),env,{...runtime,deploy:{...runtime.deploy,context:'production'}}).preview,false);
});

test('preview token header is read-only and never accepted in production',async()=>{
 const {authorizedOperations}=await import('../lib/operations-monitor.mjs');
 const token='fixture-only-24-chars-minimum';
 const options={OPS_DASHBOARD_TOKEN:token,CONTEXT:'deploy-preview'};
 const ctx={deploy:{context:'deploy-preview'}};
 const request=(url=preview,method='GET',headers={'X-Skoleuka-Ops-Token':token})=>new Request(url,{method,headers});
 assert.equal(authorizedOperations(request(),options,ctx),true);
 assert.equal(authorizedOperations(request(preview,'GET',{'X-Skoleuka-Ops-Token':'wrong'}),options,ctx),false);
 assert.equal(authorizedOperations(request('https://www.skoleuka.no/api/operations-health'),options,ctx),false);
 assert.equal(authorizedOperations(request(preview,'POST'),options,ctx),false);
 assert.equal(authorizedOperations(request(),options,{deploy:{context:'production'}}),false);
 assert.equal(authorizedOperations(request('https://www.skoleuka.no/api/operations-health','GET',{Authorization:'Bearer '+token}),options,{deploy:{context:'production'}}),true);
 assert.equal(authorizedOperations(request(),{},ctx),false);
});

test('paid shadow requires 1–5 distinct exact sources and rejects off-list/cross-origin',async()=>{
 const {betaTargets,betaTargetAllowed,betaAttemptKey}=await import('../lib/ai-v7-beta-runtime.mjs');
 const on={...env,SKOLEUKA_V7_BETA_ALLOW_PAID:'true',V70_BETA_API_KEY:'fake',SKOLEUKA_V7_BETA_TARGETS:JSON.stringify([identity])};
 const cfg=betaConfig(new Request(preview),on);
 assert.equal(cfg.paidAllowed,true);assert.equal(betaTargetAllowed(cfg,identity),true);
 assert.equal(betaTargetAllowed(cfg,{...identity,hash:'0'.repeat(64)}),false);
 assert.ok(betaAttemptKey(cfg,identity).endsWith('.json.attempt'));
 for(const targets of ['not-json','[]',JSON.stringify([identity,identity]),JSON.stringify(Array.from({length:6},(_,i)=>({...identity,week:i+1})))])assert.equal(betaConfig(new Request(preview),{...on,SKOLEUKA_V7_BETA_TARGETS:targets}).paidAllowed,false);
 assert.equal(betaTargets({}).length,0);
 const handler=createV7BetaBackgroundHandler({env:on,authorization:()=>true,storeFactory:()=>{throw Error('must_not_access');}});
 const request=(body,origin)=>new Request(preview,{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)});
 assert.equal((await handler(request({...identity,confirmPaid:true},'https://evil.example'))).status,403);
 assert.equal((await handler(request({...identity,week:51,confirmPaid:true},new URL(preview).origin))).status,403);
});
test('explicit preview shadow POST auth still requires correct origin and token',async()=>{
 const {authorizedOperations}=await import('../lib/operations-monitor.mjs');
 const token='fixture-only-24-chars-minimum',options={OPS_DASHBOARD_TOKEN:token,CONTEXT:'deploy-preview'},ctx={deploy:{context:'deploy-preview'}};
 const request=origin=>new Request(preview,{method:'POST',headers:{Origin:origin,'X-Skoleuka-Ops-Token':token}});
 assert.equal(authorizedOperations(request(new URL(preview).origin),options,ctx,{allowPreviewShadowPost:true}),true);
 assert.equal(authorizedOperations(request('https://evil.example'),options,ctx,{allowPreviewShadowPost:true}),false);
 assert.equal(authorizedOperations(request(new URL(preview).origin),options,ctx),false);
});
test('once a paid attempt is registered, shadow worker does not reread legacy or call model',async()=>{
 const on={...env,SKOLEUKA_V7_BETA_ALLOW_PAID:'true',V70_BETA_API_KEY:'fake',SKOLEUKA_V7_BETA_TARGETS:JSON.stringify([identity])};
 const handler=createV7BetaBackgroundHandler({env:on,authorization:()=>true,storeFactory:async()=>({get:async k=>k.endsWith('.attempt')?{status:'started'}:null}),legacyStoreFactory:()=>{throw Error('unexpected');},interpret:()=>{throw Error('unexpected');}});
 const r=await handler(new Request(preview,{method:'POST',headers:{Origin:new URL(preview).origin},body:JSON.stringify({...identity,confirmPaid:true})}));
 assert.equal(r.status,409);
});
test('comparison preserves multiplicity and exact scope, never auto-pairs changed assignments',async()=>{
 const {buildComparison,demoComparison}=await import('../lib/ai-v7-comparison.mjs');
 const a=plan(),b=plan({homework:[{...a.homework[0],dueDay:'Fredag'},{...a.homework[0],dueDay:'Fredag'}]});
 const result=buildComparison(a,b,{candidate:{facts:[],quarantine:[]},review:{issues:[],checks:[]}},{identity,sourceUrl:source});
 const h=result.categories.find(c=>c.category==='homework');assert.deepEqual([h.legacy,h.candidate,h.same,h.legacyOnly,h.candidateOnly],[1,2,0,1,2]);
 assert.equal(new Set(result.rows.map(x=>x.id)).size,result.rows.length);
 assert.equal(result.publicationAllowed,false);assert.equal(result.manualReference,false);
 const demo=demoComparison();assert.equal(demo.demo,true);assert.equal(demo.sourceUrl,null);assert.ok(demo.quarantine.length);assert.ok(demo.rows.some(r=>r.candidate?.sources?.length));
});
test('comparison demo accessible only to authorized preview and never reads storage',async()=>{
 const disabled={...env,SKOLEUKA_V7_BETA_MODE:'legacy'};
 const f=createV7BetaHandler({env:disabled,authorization:()=>true,storeFactory:()=>{throw Error('unexpected');}});
 const r=await f(new Request(preview+'?demo=1'));assert.equal(r.status,200);const data=await r.json();assert.equal(data.comparison.demo,true);assert.equal(data.paidAllowed,false);
 assert.equal((await f(new Request('https://www.skoleuka.no/?demo=1'))).status,403);
 const denied=createV7BetaHandler({env:disabled,authorization:()=>false,storeFactory:()=>{throw Error('unexpected');}});
 assert.equal((await denied(new Request(preview+'?demo=1'))).status,401);
});
test('manual review filter/export marks demo and cannot claim verified reference',async()=>{
 const {demoComparison}=await import('../lib/ai-v7-comparison.mjs');
 const {filteredRows,reviewExport}=await import('../public/drift/beta-comparison.mjs');
 const c=demoComparison(),rows=filteredRows(c,'homework',true);assert.ok(rows.length);assert.ok(rows.every(x=>x.category==='homework'&&x.status!=='same'));
 const j={[rows[0].id]:{decision:'legacy',note:'Kontrollert'}};
 const exported=reviewExport(c,j,[{category:'packing',page:1,text:' Husk refleks '}],new Date('2026-12-08T12:00:00Z'));
 assert.equal(exported.demo,true);assert.equal(exported.reviewed,1);assert.equal(exported.manualReference,false);assert.equal(exported.publicationAllowed,false);assert.equal(exported.missingInBoth[0].text,'Husk refleks');
});

test('production shadow is independently gated, restricted to one school/week, and survives redeploys',async()=>{
 const {betaConfig,betaTargetAllowed,betaAttemptKey,betaKey,betaCredential,PROD_PILOT,resolveProductionPilot}=await import('../lib/ai-v7-beta-runtime.mjs');
 const {cacheKey}=await import('../lib/ai-runtime.mjs');
 const url='https://www.skoleuka.no/.netlify/functions/ai-v7-beta',ctx={deploy:{context:'production',id:'production-one'}};
 const flags={CONTEXT:'production',OPENAI_API_KEY:'fixture',SKOLEUKA_V7_BETA_MODE:'shadow-adaptive',SKOLEUKA_V7_BETA_ALLOW_PAID:'true',SKOLEUKA_V7_BETA_TARGETS:JSON.stringify([identity])};
 const off=betaConfig(new Request(url),flags,ctx);assert.equal(off.mode,'legacy');assert.equal(off.paidAllowed,false);
 const on={...flags,SKOLEUKA_V7_PROD_SHADOW_ENABLED:'true'};
 const cfg=betaConfig(new Request(url),on,ctx);assert.equal(cfg.production,true);assert.equal(cfg.mode,'shadow-mini');assert.equal(cfg.paidAllowed,true);assert.equal(betaCredential(cfg,on),'fixture');
 const target={...PROD_PILOT,hash:'1'.repeat(64)};
 assert.equal(betaTargetAllowed(cfg,target),true);assert.equal(betaTargetAllowed(cfg,{...target,week:51}),false);
 assert.equal(betaConfig(new Request(preview),on,ctx).paidAllowed,false);
 assert.equal(betaConfig(new Request(url),{...on,OPENAI_API_KEY:''},ctx).paidAllowed,false);
 const next=betaConfig(new Request(url),on,{deploy:{context:'production',id:'production-two'}});
 assert.equal(betaAttemptKey(cfg,target),betaAttemptKey(next,{...target,hash:'2'.repeat(64)}));
 assert.equal(betaKey(cfg,target),betaKey(next,target));assert.match(betaKey(cfg,target),/^v7-beta-v2\/production-shadow\//);
 const key=cacheKey({...target,model:'gpt-4.1-mini'});
 const mock={list:async()=>({blobs:[{key}]}),get:async()=>({...plan(),parser:'ai',schoolId:target.school,grade:target.grade,year:target.year,week:target.week,pdf:'https://www.minskole.no/test.pdf'})};
 assert.deepEqual(await resolveProductionPilot(mock,on),target);
 assert.equal(await resolveProductionPilot({list:async()=>({blobs:[]})},on),null);
 const api=createV7BetaHandler({env:flags,authorization:()=>true,storeFactory:()=>{throw Error('no store');}});
 const status=await api(new Request(url),ctx);assert.equal((await status.json()).production,true);
 assert.equal((await api(new Request(url+'?demo=1'),ctx)).status,200);
 const handler=createV7BetaBackgroundHandler({env:on,authorization:()=>true,storeFactory:()=>{throw Error('unexpected');}});
 assert.equal((await handler(new Request(url,{method:'POST',headers:{Origin:new URL(url).origin},body:JSON.stringify({...target,grade:'4',confirmPaid:true})}),ctx)).status,403);
 const blocked=createV7BetaBackgroundHandler({env:flags,authorization:()=>true,storeFactory:()=>{throw Error('unexpected');}});
 assert.equal((await blocked(new Request(url,{method:'POST',headers:{Origin:new URL(url).origin},body:JSON.stringify({...target,confirmPaid:true})}),ctx)).status,403);
});
