import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CATEGORIES,validate} from '../scripts/quality-v60-schema.mjs';
import {catalogue,checkEvidence} from '../scripts/quality-v60-evidence.mjs';
import {interpretV70Alpha2,matrixSchema,matrixRows,promptCatalogue,repairEvidence,repairDecision} from '../scripts/quality-v70-alpha2.mjs';
const bytes=Buffer.from('%PDF-1.7\nsynthetic fixture for alpha only\n%%EOF');
const sha256=createHash('sha256').update(bytes).digest('hex');
const layout={sha256,pages:[{page:1,width:100,height:100,state:'text',rotation:0,lines:[{id:'l1',text:'Les side 12 til torsdag',box:[10,10,50,20]},{id:'l2',text:'Ta med gymsko',box:[10,30,50,40]}],blocks:[{id:'b1',text:'Les side 12 til torsdag Ta med gymsko',box:[10,10,50,40]}],tables:[],headings:[],weekdayBands:[],scopeCandidates:[]}]};
const e1={page:1,sourceIds:['l1'],quote:'Les side 12',visualBox:{x:100,y:100,width:400,height:100}};
const e2={page:1,sourceIds:['l2'],quote:'Ta med gymsko',visualBox:{x:100,y:300,width:400,height:100}};
const fact={category:'homework',text:'Les side 12',day:'Torsdag',group:null,subject:'Norsk',kind:null,date:null,time:null,repeatDays:[],requirement:null,condition:null,audience:null,scope:null,selection:null,occurrences:null,timesPerOccurrence:null,submissionDay:null,durationMin:null,durationMax:null,order:null,words:[],listCategory:null,alternative:null,evidence:[e1]};
const packing={...fact,category:'packing',text:'Ta med gymsko',day:'Fredag',subject:null,requirement:'required',evidence:[e2]};
const matrix=(state,overrides={},n=1)=>Object.fromEntries(Array.from({length:n},(_,i)=>['page_'+(i+1),Object.fromEntries(CATEGORIES.map(c=>[c,{state:overrides[c]||state,reason:'Inspected source'}]))]));
const extraction=(facts=[fact])=>({facts,coverage:matrix('absent',Object.fromEntries(facts.map(f=>[f.category,'present'])))});
const review=(issues=[],overrides={})=>({checks:matrix('absent',{homework:'complete',...overrides}),issues});
const missing={page:1,category:'packing',type:'missing',factIds:[],evidence:[e2],detail:'Gymsko mangler'};
const opts={layout,grade:'4',year:2026,week:50,apiKey:'fake',model:'gpt-4.1',delay:async()=>{}};
function mock(handler){
 const calls=[],bodies=[];
 const fetchImpl=async(url,o)=>{
  if(url.endsWith('/files')){calls.push('upload');return new Response('{"id":"file-test"}');}
  if(o.method==='DELETE'){calls.push('delete');return new Response('{}');}
  const b=JSON.parse(o.body),name=b.text.format.name;
  calls.push(name);bodies.push(b);assert.equal(b.store,false);assert.equal(b.input[1].content[1].file_id,'file-test');
  const x=await handler(name,JSON.parse(b.input[1].content[0].text),calls);
  if(x instanceof Response)return x;
  return new Response(JSON.stringify({status:'completed',usage:{input_tokens:10,output_tokens:20},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(x)}]}]}));
 };
 return {calls,bodies,fetchImpl};
}
const run=(m,more={})=>interpretV70Alpha2(bytes,{...opts,...more,fetchImpl:m.fetchImpl});
test('mandatory page/category matrix rejects omitted categories and pages',()=>{
 const m=matrix('absent',{},2);delete m.page_2.packing;
 assert.throws(()=>validate(m,matrixSchema(2,['absent','present','uncertain'])),/schema_missing/);
 const n=matrix('absent',{},2);delete n.page_2;
 assert.throws(()=>validate(n,matrixSchema(2,['absent','present','uncertain'])),/schema_missing/);
 const x=matrix('absent');x.page_1.homework.reason=' ';
 assert.equal(matrixRows(x,1).find(c=>c.category==='homework').state,'uncertain');
});
test('compact context removes redundant block without changing evidence catalogue',()=>{
 const cat=catalogue(layout);
 assert.equal(promptCatalogue(layout,cat,'full')[0].items.length,3);
 assert.equal(promptCatalogue(layout,cat,'compact')[0].items.length,2);
 assert.equal(checkEvidence(e1,cat),'regional_text');
});
test('unique literal reference repair is deterministic and ambiguous repair is refused',()=>{
 const invalid={...e1,sourceIds:['made-up'],visualBox:{x:1000,y:0,width:100,height:100}};
 const cat=catalogue(layout),r=repairEvidence(invalid,cat);
 assert.equal(r.repaired,true);assert.deepEqual(r.evidence.sourceIds,['l1']);assert.equal(checkEvidence(r.evidence,cat),'regional_text');
 assert.equal(repairEvidence({...invalid,quote:'not in the source'},cat).repaired,false);
 const dup=structuredClone(layout);dup.pages[0].lines.push({...dup.pages[0].lines[0],id:'l3',box:[10,60,50,70]});
 assert.equal(repairEvidence(invalid,catalogue(dup)).repaired,false);
});
test('two calls for clean result, no publication and model choice configurable',async()=>{
 const m=mock(name=>name==='v70_direct'?extraction():review());
 const r=await run(m,{model:'gpt-5.4-mini',reviewModel:'gpt-5.4'});
 assert.equal(r.modelCalls,2);assert.equal(r.review.pass,true);assert.equal(r.publicationAllowed,false);assert.equal(r.productionWrites,0);
 assert.deepEqual(m.bodies.map(b=>b.model),['gpt-5.4-mini','gpt-5.4']);assert.equal(r.fileCleanup,'deleted');
});
test('invalid review references do not discard valid candidate or approve it',async()=>{
 const m=mock(name=>name==='v70_direct'?extraction():review([{...missing,factIds:['invented'],evidence:[{...e2,quote:'nonexistent',sourceIds:['fake']}]}]));
 const r=await run(m);
 assert.equal(r.candidate.facts.length,1);assert.equal(r.review.pass,false);assert.equal(r.review.invalidCount,2);assert.equal(r.review.checks.find(c=>c.category==='packing').state,'uncertain');assert.equal(r.modelCalls,2);
});
test('invalid extraction evidence is quarantined; valid fact survives',async()=>{
 const m=mock(name=>name==='v70_direct'?extraction([fact,{...packing,evidence:[{...e2,quote:'not present',sourceIds:['fake']}]}]):review());
 const r=await run(m);assert.equal(r.candidate.facts.length,1);assert.equal(r.candidate.quarantine.length,1);assert.equal(r.review.pass,false);
});
test('missing internal review coverage retains candidate and blocks approval',async()=>{
 const m=mock(name=>{if(name==='v70_direct')return extraction();const x=review();delete x.checks.page_1.packing;return x;});
 const r=await run(m);assert.equal(r.candidate.facts.length,1);assert.equal(r.review.pass,false);assert.equal(r.review.coverageMissing,12);assert.match(r.diagnostics.reviewError,/schema_missing/);
});
test('one source-backed add patch improves independent review without deleting homework',async()=>{
 let reviews=0;
 const m=mock((name,d)=>{
  if(name==='v70_direct')return extraction();
  if(name==='v70_review')return ++reviews===1?review([missing],{packing:'incomplete'}):review([],{packing:'complete'});
  assert.equal(name,'v70_patch');assert.equal(d.issues[0].id,'issue_0');
  return {patches:[{issueId:'issue_0',operation:'add',targetId:null,fact:packing}]};
 });
 const r=await run(m);assert.equal(r.modelCalls,4);assert.equal(r.repairs[0].accepted,true);assert.equal(r.review.pass,true);assert.deepEqual(r.candidate.facts.map(f=>f.category),['homework','packing']);
});
test('fabricated patch and unrelated target are rejected without second review',async()=>{
 for(const patch of [{issueId:'issue_0',operation:'add',targetId:null,fact:{...packing,evidence:[{...e2,quote:'fantasy',sourceIds:['fake']}]}},{issueId:'fake',operation:'add',targetId:null,fact:packing}]){
  const m=mock(name=>name==='v70_direct'?extraction():name==='v70_review'?review([missing],{packing:'incomplete'}):{patches:[patch]});
  const r=await run(m);assert.equal(r.modelCalls,3);assert.equal(r.repairs[0].accepted,false);assert.equal(r.candidate.facts.length,1);
 }
});
test('replacement of a challenged fact only; unchallenged content survives',async()=>{
 let target,reviews=0;
 const wrong={...fact,day:'Mandag'};
 const m=mock((name,d)=>{
  if(name==='v70_direct')return extraction([wrong,packing]);
  if(name==='v70_review'){
   if(++reviews>1)return review([],{packing:'complete'});
   target=d.candidate.find(f=>f.category==='homework').id;
   return review([{page:1,category:'homework',type:'wrong_day',factIds:[target],evidence:[e1],detail:'Torsdag, ikke mandag'}],{homework:'incomplete',packing:'complete'});
  }
  return {patches:[{issueId:'issue_0',operation:'replace',targetId:d.issues[0].factIds[0],fact}]};
 });
 const r=await run(m);assert.equal(r.repairs[0].accepted,true);assert.equal(r.candidate.facts.find(f=>f.category==='homework').day,'Torsdag');assert.equal(r.candidate.facts.find(f=>f.category==='packing').text,packing.text);
});
test('a new issue or regressive check prevents repair acceptance',async()=>{
 let reviews=0;
 const m=mock(name=>name==='v70_direct'?extraction():name==='v70_review'?++reviews===1?review([missing],{packing:'incomplete'}):review([],{packing:'complete',homework:'incomplete'}):{patches:[{issueId:'issue_0',operation:'add',targetId:null,fact:packing}]});
 const r=await run(m);assert.equal(r.repairs[0].accepted,false);assert.equal(r.candidate.facts.length,1);assert.equal(r.modelCalls,4);
});
test('one bounded transient retry; no retry loop',async()=>{
 let count=0;
 const m=mock(name=>name==='v70_direct'?++count===1?new Response('',{status:429}):extraction():review());
 const r=await run(m);assert.equal(r.modelCalls,3);assert.equal(r.diagnostics.retries,1);
 const n=mock(()=>new Response('',{status:503}));await assert.rejects(run(n),/model_http_503/);assert.equal(n.calls.filter(x=>x==='v70_direct').length,2);assert.equal(n.calls.at(-1),'delete');
});

test('advanced repair model is used only when there is an actionable target',async()=>{
 let reviews=0;
 const m=mock(name=>name==='v70_direct'?extraction():name==='v70_review'?++reviews===1?review([missing],{packing:'incomplete'}):review([],{packing:'complete'}):{patches:[{issueId:'issue_0',operation:'add',targetId:null,fact:packing}]});
 const r=await run(m,{model:'gpt-5.4-mini',reviewModel:'gpt-5.4-mini',repairModel:'gpt-5.4'});
 assert.deepEqual(m.bodies.map(b=>b.model),['gpt-5.4-mini','gpt-5.4-mini','gpt-5.4','gpt-5.4-mini']);
 assert.equal(r.repairs[0].accepted,true);assert.equal(r.diagnostics.escalation.eligible,1);
});
test('one invalid patch does not discard another verified patch',async()=>{
 let reviews=0;
 const m=mock(name=>name==='v70_direct'?extraction():name==='v70_review'?++reviews===1?review([missing],{packing:'incomplete'}):review([],{packing:'complete'}):{patches:[{issueId:'made-up',operation:'add',targetId:null,fact:packing},{issueId:'issue_0',operation:'add',targetId:null,fact:packing}]});
 const r=await run(m);assert.equal(r.repairs[0].accepted,true);assert.equal(r.repairs[0].applied,1);assert.equal(r.repairs[0].rejections.unknown_or_duplicate_issue,1);assert.equal(r.candidate.facts.length,2);
});
test('quarantined fact with verified evidence can be recovered using advanced model',async()=>{
 let reviews=0;
 const wrong={...packing,requirement:null};
 const m=mock((name,d)=>{
  if(name==='v70_direct')return extraction([fact,wrong]);
  if(name==='v70_review')return ++reviews===1?review([],{packing:'incomplete'}):review([],{packing:'complete'});
  const target=d.issues.find(i=>i.type==='quarantine');assert.ok(target);return {patches:[{issueId:target.id,operation:'recover',targetId:target.factIds[0],fact:packing}]};
 });
 const r=await run(m);assert.equal(r.repairs[0].accepted,true);assert.equal(r.candidate.quarantine.length,0);assert.equal(r.candidate.facts.length,2);assert.equal(r.review.pass,true);
});
test('review alias maps only exact known IDs, no hallucinated target is trusted',async()=>{
 const m=mock((name,d)=>{if(name==='v70_direct')return extraction();assert.equal(d.candidate[0].id,'f1');return review([{page:1,category:'homework',type:'incomplete',factIds:['f1'],evidence:[e1],detail:'Need scope'}],{homework:'incomplete'});});
 const r=await run(m,{maxRepairs:0});assert.equal(r.review.invalidCount,0);assert.equal(r.review.issues[0].factIds[0],r.candidate.facts[0].id);
});
test('review wording changes do not constitute new issue if type and scope are unchanged',()=>{
 const old={issues:[{page:1,category:'packing',type:'missing',evidence:[e2]},{page:1,category:'homework',type:'incomplete',evidence:[e1]}],checks:[{page:1,category:'packing',state:'incomplete'},{page:1,category:'homework',state:'incomplete'}],invalidCount:0,coverageMissing:0};
 const next={...old,issues:[{...old.issues[1],evidence:[{...e1,quote:'Les side 12 til torsdag'}]}],checks:[{page:1,category:'packing',state:'complete'},old.checks[1]]};
 assert.equal(repairDecision(old,next,[{page:1,category:'packing'}]).accepted,true);
 const bad={...next,issues:[{...next.issues[0],type:'wrong_day'}]};
 assert.equal(repairDecision(old,bad,[{page:1,category:'packing'}]).accepted,false);
});
test('unique multiline source repair never relocates page',()=>{
 const l=structuredClone(layout);l.pages[0].lines=[{id:'l1',text:'Les side',box:[10,10,50,20]},{id:'l2',text:'12 til torsdag',box:[10,20,50,30]}];
 const cat=catalogue(l),x=repairEvidence({...e1,sourceIds:['fake'],quote:'Les side 12 til torsdag'},cat);
 assert.equal(x.repaired,true);assert.deepEqual(x.evidence.sourceIds,['l1','l2']);
 assert.equal(repairEvidence({...e1,page:2},cat).repaired,false);
});
