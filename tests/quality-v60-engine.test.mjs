import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CATEGORIES,PARTS,extractionSchema,validate} from '../scripts/quality-v60-schema.mjs';
import {interpretV60} from '../scripts/quality-v60-engine.mjs';
import {evaluateBlind,blindSchema} from '../scripts/quality-v60-blind.mjs';
import {catalogue,checkEvidence,reconcile,checkReview} from '../scripts/quality-v60-evidence.mjs';
const bytes=Buffer.from('%PDF-1.7\nsynthetic API test fixture only\n%%EOF');
const sha256=createHash('sha256').update(bytes).digest('hex');
const box={x:100,y:100,width:400,height:100};
const layout={sha256,pages:[{page:1,width:100,height:100,state:'text',rotation:0,lines:[{id:'l1',text:'Les side 12 til torsdag',box:[10,10,50,20]},{id:'l2',text:'Ta med gymsko',box:[10,30,50,40]}],blocks:[],tables:[],headings:[],weekdayBands:[],scopeCandidates:[]}]};
const evidence={page:1,sourceIds:['l1'],quote:'Les side 12 til torsdag',visualBox:box};
const f={category:'homework',text:'Les side 12',day:'Torsdag',group:null,subject:'Norsk',kind:null,date:null,time:null,repeatDays:[],requirement:null,condition:null,audience:null,scope:null,selection:null,occurrences:null,timesPerOccurrence:null,submissionDay:null,durationMin:null,durationMax:null,order:null,words:[],listCategory:null,alternative:null,evidence:[evidence]};
const meta={grade:'4',year:2026,week:50,sha256};
const cov=(cats,fs=[])=>cats.map(category=>({page:1,category,state:fs.some(x=>x.category===category)?'present':'absent',reason:''}));
const extraction=(cats,fs=[])=>({facts:fs,coverage:cov(cats,fs)});
const review=(fs,issues=[])=>({verdict:issues.length?'changes_needed':'pass',checks:CATEGORIES.map(category=>({page:1,category,state:issues.some(i=>i.category===category)?'incomplete':fs.some(x=>x.category===category)?'complete':'absent'})),issues});
const structure={pages:[{page:1,state:'content',sections:[{page:1,category:'homework',heading:'Lekser',box,sourceIds:['l1'],day:'Torsdag',group:null,notes:''}],unclassifiedRegions:[],notes:''}]};
function mock(handler){
 const calls=[];const fetchImpl=async(url,opts)=>{
  if(url.endsWith('/files')){calls.push('upload');return new Response(JSON.stringify({id:'file-test'}));}
  if(opts.method==='DELETE'){calls.push('delete');return new Response('{}');}
  const b=JSON.parse(opts.body),name=b.text.format.name;calls.push(name);
  assert.equal(b.store,false);assert.equal(b.input[1].content.at(-1).file_id,'file-test');
  const data=JSON.parse(b.input[1].content[0].text);
  const r=await handler(name,data);
  return new Response(JSON.stringify({status:'completed',usage:{input_tokens:10,output_tokens:20},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(r)}]}]}));
 };return {calls,fetchImpl};
}
const run=(m,opts={})=>interpretV60(bytes,{...meta,layout,apiKey:'fake-test-key',fetchImpl:m.fetchImpl,...opts});
test('all specialist calls see original, independent reviewer has no structure or previous verdict',async()=>{
 const m=mock((name,d)=>{
  if(name==='v60_structure')return structure;
  if(name==='v60_independent_review'){assert.equal(d.structure,undefined);return review(d.candidate);}
  return extraction(d.categories,name==='v60_homework'?[f]:[]);
 });
 const r=await run(m);
 assert.equal(r.modelCalls,6);assert.equal(r.candidate.facts.length,1);assert.equal(r.review.pass,true);assert.equal(r.fileCleanup,'deleted');assert.equal(r.publicationAllowed,false);assert.equal(m.calls.at(-1),'delete');
});
test('direct mode only two calls',async()=>{
 const m=mock((name,d)=>name==='v60_direct'?extraction(CATEGORIES,[f]):review(d.candidate));
 assert.equal((await run(m,{mode:'direct'})).modelCalls,2);
});
test('missing extraction coverage keeps evidence-backed candidate but blocks approval',async()=>{
 const m=mock((name,d)=>name==='v60_direct'?{facts:[f],coverage:[]}:review([]));
 const r=await run(m,{mode:'direct'});assert.equal(r.candidate.facts.length,1);assert.equal(r.candidate.coverage.filter(x=>x.state==='uncertain').length,CATEGORIES.length);assert.equal(r.review.pass,false);assert.equal(m.calls.at(-1),'delete');
});
test('forged source id and wrong page quarantined',()=>{
 const a={...f,evidence:[{...evidence,sourceIds:['fake']}]};
 const r=reconcile([{categories:CATEGORIES,...extraction(CATEGORIES,[a])}],catalogue(layout),meta);
 assert.equal(r.facts.length,0);assert.equal(r.quarantine.length,1);
});
test('visual reading is not regional text verification',()=>{
 assert.equal(checkEvidence({...evidence,sourceIds:[],quote:'not in text layer'},catalogue(layout)),'visual_unverified');
 assert.equal(checkEvidence({...evidence,page:2},catalogue(layout)),'invalid');
});
test('scope-sensitive duplicate handling and date validation',()=>{
 const r=reconcile([{categories:CATEGORIES,...extraction(CATEGORIES,[f,{...f},{...f,group:'A'},{...f,date:'2026-12-17'}])}],catalogue(layout),meta);
 assert.equal(r.facts.length,2);assert.equal(r.audit.length,1);assert.equal(r.quarantine.length,1);
});
test('independent reviewer cannot pass with missing coverage or unverified source',()=>{
 const r=reconcile([{categories:CATEGORIES,...extraction(CATEGORIES,[{...f,evidence:[{...evidence,sourceIds:[],quote:'image-only words'}]}])}],catalogue(layout),meta);
 assert.equal(checkReview(review(r.facts),r,catalogue(layout)).pass,false);
 const partial=checkReview({...review(r.facts),checks:[]},r,catalogue(layout));assert.equal(partial.pass,false);assert.equal(partial.coverageMissing,CATEGORIES.length);assert.equal(partial.checks.every(x=>x.state==='uncertain'),true);
});
test('targeted repair recovers missing fact after fresh review',async()=>{
 let extractionCount=0,reviewCount=0;
 const m=mock((name,d)=>{
  if(name==='v60_structure')return structure;
  if(name==='v60_homework'){extractionCount++;return extraction(d.categories,extractionCount===1?[]:[f]);}
  if(name==='v60_independent_review'){
   reviewCount++;return review(d.candidate,reviewCount===1?[{category:'homework',type:'missing',page:1,factIds:[],evidence:[evidence],detail:'Missing reading task'}]:[]);
  }
  return extraction(d.categories,[]);
 });
 const r=await run(m);
 assert.equal(r.modelCalls,8);assert.equal(r.repairs[0].accepted,true);assert.equal(r.candidate.facts.length,1);assert.equal(r.review.pass,true);
});
test('targeted repair cannot remove an unchallenged existing task',async()=>{
 let n=0;
 const m=mock((name,d)=>{
  if(name==='v60_structure')return structure;
  if(name==='v60_homework'){n++;return extraction(d.categories,n===1?[f]:[]);}
  if(name==='v60_independent_review')return review(d.candidate,[{category:'homework',type:'missing',page:1,factIds:[],evidence:[evidence],detail:'Another missing task'}]);
  return extraction(d.categories,[]);
 });
 const r=await run(m);
 assert.equal(r.repairs[0].accepted,false);assert.equal(r.candidate.facts.length,1);assert.equal(r.modelCalls,7);
});
test('schema rejects unknown fields',()=>assert.throws(()=>validate({...extraction(CATEGORIES),extra:true},extractionSchema(CATEGORIES)),/schema_extra/));

const matrix=(pages=2)=>Object.fromEntries(Array.from({length:pages},(_,i)=>['page_'+(i+1),Object.fromEntries(CATEGORIES.map(c=>[c,{state:'absent',reason:'Inspected page; no such content'}]))]));
const blind=(m,pages=2)=>evaluateBlind(bytes,[f],{...meta,pageCount:pages,model:'fake',apiKey:'fake-test-key',fetchImpl:m.fetchImpl});
test('blind schema requires every original page and category',async()=>{
 const checks=matrix();delete checks.page_2.homework;
 const m=mock(()=>({checks,issues:[]}));
 await assert.rejects(blind(m),/schema_missing/);assert.equal(m.calls.at(-1),'delete');
 const omitted=matrix();delete omitted.page_2;
 assert.throws(()=>validate({checks:omitted,issues:[]},blindSchema(2)),/schema_missing/);
 const extra=matrix();extra.page_3=extra.page_1;
 assert.throws(()=>validate({checks:extra,issues:[]},blindSchema(2)),/schema_extra/);
});
test('complete matrix preserves uncertainty and blank reasoning is missing coverage',async()=>{
 const checks=matrix();checks.page_1.homework={state:'complete',reason:' '};checks.page_2.events={state:'uncertain',reason:'Cannot read source'};
 const m=mock(()=>({checks,issues:[]}));
 const r=await blind(m);assert.equal(r.checks.length,24);assert.equal(r.coverageMissing,1);assert.equal(r.checks.filter(x=>x.state==='uncertain').length,2);assert.equal(r.pass,false);assert.equal(r.modelCalls,1);assert.equal(r.fileCleanup,'deleted');
});
test('blind evaluator does not count reported errors as positive checks',async()=>{
 const m=mock(()=>({checks:matrix(),issues:[{page:1,category:'homework',type:'missing',candidateIds:[],detail:'Missing task',sourceQuote:'Read page 12'}]}));
 const r=await blind(m);assert.equal(r.coverageMissing,0);assert.equal(r.checks.find(x=>x.page===1&&x.category==='homework').state,'incomplete');assert.equal(r.pass,false);
});
test('five page matrix fits same single-call evaluator contract',async()=>{
 const r=await blind(mock(()=>({checks:matrix(5),issues:[]})),5);assert.equal(r.checks.length,60);assert.equal(r.coverageMissing,0);assert.equal(r.modelCalls,1);
});
test('invalid page or duplicate coverage remains an explicit error',()=>{
 const r=reconcile([{categories:CATEGORIES,...extraction(CATEGORIES,[f])}],catalogue(layout),meta);
 assert.throws(()=>checkReview({...review(r.facts),checks:[{page:2,category:'homework',state:'complete'}]},r,catalogue(layout)),/coverage_invalid/);
 const checks=review(r.facts).checks;assert.throws(()=>checkReview({...review(r.facts),checks:[...checks,checks[0]]},r,catalogue(layout)),/coverage_invalid/);
});
