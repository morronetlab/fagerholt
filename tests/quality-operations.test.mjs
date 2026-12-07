import test from 'node:test';
import assert from 'node:assert/strict';
import {cacheKey,digestPdf,signJob} from '../lib/ai-runtime.mjs';
import {queueQualityReview,executeQualityJob,readQualityCase,listQualityVersions,privateDiagnostics,isProduction} from '../lib/quality-operations.mjs';
import {createQualityOperationsHandler} from '../netlify/functions/quality-operations.mjs';
import {createQualityBackgroundHandler} from '../netlify/functions/quality-review-background.mjs';
import {qualityCases,exportQuality} from '../public/drift/quality-cases.mjs';
import {qualityWarning} from '../public/shared/quality-warning.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
const env={OPS_DASHBOARD_TOKEN:'a-test-only-token-long-enough-123',AI_JOB_SECRET:'another-test-only-secret-long-enough',OPENAI_API_KEY:'test',URL:'https://www.skoleuka.no',CONTEXT:'production'};
const target={school:'fagerholt',grade:'3',year:2026,week:50};
const bytes=new TextEncoder().encode('%PDF-1.7 test source fixture');
const key=cacheKey({...target,hash:digestPdf(bytes)});
const at=Date.parse('2026-12-07T10:00:00Z');
const page={items:[{text:'Husk å lese en bok. Skolen har ordinær undervisning.'}]};
const base=()=>({parser:'ai',schoolId:target.school,grade:target.grade,year:target.year,week:target.week,pdf:'https://www.minskole.no/DynamicContent/Documents/uke50.pdf',model:'gpt-4.1-mini',createdAt:new Date(at-3600000).toISOString(),status:'partial',interpretationStatus:'ok',qualityReview:{version:3,revision:1,status:'partial',reason:'review_failed'},days:Object.fromEntries(DAYS.map(d=>[d,{events:[],bring:[]}])) ,homework:[],vocabulary:[],everyday:[],notices:[],dayNotes:{},packingAudit:{status:'ok',missing:0,unresolved:0,ambiguous:0}});
function memory(){
 const rows=new Map();let n=0;
 return {rows,async get(k){return structuredClone(rows.get(k)?.data??null)},async getWithMetadata(k){return structuredClone(rows.get(k)??null)},async list({prefix}){return {blobs:[...rows.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}},async setJSON(k,data,options={}){const old=rows.get(k);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};const etag=String(++n);rows.set(k,{etag,data:structuredClone(data)});return {modified:true,etag}},async delete(k){rows.delete(k)}};
}
const request=(data,token=env.OPS_DASHBOARD_TOKEN)=>new Request('https://www.skoleuka.no/api/quality-operations',{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
const fakePdf=async()=>new Response(bytes,{headers:{'Content-Type':'application/pdf'}});
const pass=async()=>({verdict:'pass',pagesChecked:[1],issues:[]});
test('export includes all observed deviations, no credentials or family data, and warnings differentiate',()=>{
 const good={grade:'2',year:2026,week:50,status:'ai_ready',qualityReview:{status:'approved'}};
 const bad={grade:'3',year:2026,week:50,status:'partial',qualityReview:{status:'partial',reason:'review_failed'},token:'not exported'};
 const summary={checkedAt:'2026-12-07',schools:[{id:'fagerholt',name:'Fagerholt',grades:[good,bad,{...good,grade:'4',status:'pdf_download_failed'}]}],token:'private'};
 assert.equal(qualityCases(summary).length,2);const exported=exportQuality(summary);assert.equal(exported.count,2);assert.doesNotMatch(JSON.stringify(exported),/not exported|private/);
 assert.equal(qualityWarning(bad),'Kvalitetskontrollen kunne ikke fullføres');
 assert.match(qualityWarning({qualityReview:{status:'partial',finalIssues:[{category:'packing'}]}}),/Pakkelisten/);
});
test('private diagnostics verify exact source excerpt and strip obvious contact fields',()=>{
 const details=privateDiagnostics({final:[{category:'homework',type:'missing',sourcePage:1,sourceQuote:'Husk å lese en bok.',detail:'Kontakt test@example.no'},{category:'packing',type:'missing',sourcePage:1,sourceQuote:'Not in the PDF',detail:'Unknown'}]},[page]);
 assert.equal(details.final[0].quoteVerified,true);assert.doesNotMatch(details.final[0].detail,/example.no/);
 assert.equal(details.final[1].sourceQuote,'');assert.equal(details.final[1].quoteVerified,false);
});
test('authenticated detail API limits target, forbids preview writes, and never queues a GET',async()=>{
 const db=memory();await db.setJSON(key,base());let calls=0;
 const handler=createQualityOperationsHandler({storeFactory:async()=>db,env,queue:async()=>{calls++;return {state:'queued'}}});
 const url='https://www.skoleuka.no/api/quality-operations?'+new URLSearchParams(target);
 assert.equal((await handler(new Request(url))).status,401);
 const get=await handler(new Request(url,{headers:{Authorization:'Bearer '+env.OPS_DASHBOARD_TOKEN}}),{deploy:{context:'deploy-preview'}});
 assert.equal(get.status,200);const data=await get.json();assert.equal(data.selected.id,key);assert.equal(data.writable,false);assert.equal(calls,0);
 assert.equal((await handler(request({...target,key,action:'review'}),{deploy:{context:'deploy-preview'}})).status,403);
 assert.equal((await handler(request({...target,key,action:'review'}),{deploy:{context:'production'}})).status,202);assert.equal(calls,1);
 assert.equal(await readQualityCase(db,target,'../../private'),null);
 assert.equal((await listQualityVersions(db,{...target,school:'not-a-school'})).length,0);
});
test('one bounded automatic retry, signed dispatch, full source hash, conditional cache update',async()=>{
 const db=memory();await db.setJSON(key,base());let payload,signature,dispatches=0;
 const dispatch=async(url,opts)=>{dispatches++;payload=JSON.parse(opts.body);signature=opts.headers['X-Weekplan-Signature'];assert.match(url,/quality-review-background$/);assert.equal(signature,signJob(opts.body,env.AI_JOB_SECRET));return new Response(null,{status:202})};
 const q=await queueQualityReview({store:db,request:request(null),target,key,automatic:true,env,dispatch,now:at});
 assert.equal(q.state,'queued');assert.equal((await queueQualityReview({store:db,request:request(null),target,key,automatic:true,env,dispatch,now:at})).state,'limit');
 const success=await executeQualityJob({store:db,payload,parsePages:async()=>[page],fetchImpl:fakePdf,review:pass,env,now:()=>at+1000,observe:async()=>{}});
 assert.equal(success,true);const saved=await db.get(key);assert.equal(saved.qualityReview.status,'approved');assert.equal(saved.status,'ok');assert.deepEqual(saved.homework,base().homework);
 assert.equal(dispatches,1);assert.equal(await executeQualityJob({store:db,payload,parsePages:async()=>[page],env,now:()=>at+1000}),false);
});
test('changed PDF and changed cache are refused without replacing original',async()=>{
 for(const changed of ['pdf','cache']){
  const db=memory();await db.setJSON(key,base());let payload;
  await queueQualityReview({store:db,request:request(null),target,key,env,now:at,dispatch:async(url,opts)=>{payload=JSON.parse(opts.body);return new Response(null,{status:202})}});
  if(changed==='cache')await db.setJSON(key,{...base(),notices:['newer']});
  const before=await db.get(key);
  const result=await executeQualityJob({store:db,payload,parsePages:async()=>[page],fetchImpl:changed==='pdf'?async()=>new Response('different'):fakePdf,review:async()=>{throw Error('must not review')},env,now:()=>at+1000,observe:async()=>{}});
  assert.equal(result,false);assert.deepEqual(await db.get(key),before);
 }
});
test('background rejects unsigned and preview requests before accessing blobs',async()=>{
 let calls=0;const handler=createQualityBackgroundHandler({env,storeFactory:async()=>{calls++;return memory()},execute:async()=>{}});
 const make=()=>new Request('https://www.skoleuka.no/.netlify/functions/quality-review-background',{method:'POST',body:'{}'});
 assert.equal((await handler(make(),{deploy:{context:'deploy-preview'}})).status,403);
 assert.equal((await handler(make(),{deploy:{context:'production'}})).status,401);assert.equal(calls,0);
 assert.equal(isProduction({deploy:{context:'deploy-preview'}},env),false);
});

test('a verified missing glossary is staged for manual approval, and only exact proposal is committed',async()=>{
 const db=memory();await db.setJSON(key,base());let payload,clock=at,reviewCalls=0;
 const dispatch=async(url,opts)=>{payload=JSON.parse(opts.body);return new Response(null,{status:202})};
 const source={width:595,height:842,items:[{text:'Lekser uke 50 Engelsk: Øv på de høyfrekvente ordene must - må, new - ny.',x:50,y:100,width:450}]};
 const issue={category:'vocabulary',type:'missing',sourcePage:1,sourceQuote:'must - må, new - ny',detail:'To gloser mangler'};
 await queueQualityReview({store:db,request:request(null),target,key,env,dispatch,now:clock});
 const execute=()=>executeQualityJob({store:db,payload,parsePages:async()=>[source],fetchImpl:fakePdf,review:async()=>++reviewCalls===1?{verdict:'changes_needed',pagesChecked:[1],issues:[issue]}:pass(),env,now:()=>clock,observe:async()=>{}});
 assert.equal(await execute(),true);
 const old=await db.get(key);assert.equal(old.qualityReview.status,'partial');assert.deepEqual(old.vocabulary,[]);
 const detail=await readQualityCase(db,target,key,clock);assert.ok(detail.proposal);assert.match(detail.proposal.changes[0].text,/must/);
 assert.equal((await queueQualityReview({store:db,request:request(null),target,key,action:'approve',proposalId:'wrong-id',env,dispatch,now:clock})).state,'stale');
 clock+=1000;
 assert.equal((await queueQualityReview({store:db,request:request(null),target,key,action:'approve',proposalId:detail.proposal.id,env,dispatch,now:clock})).state,'queued');
 assert.equal(await execute(),true);
 const updated=await db.get(key);assert.equal(updated.qualityReview.status,'approved');assert.equal(updated.vocabulary.length,1);assert.deepEqual(updated.days,old.days);assert.equal(reviewCalls,2);
});
