import test from 'node:test';
import assert from 'node:assert/strict';
import {runQualityGate,validateQualityReview,withQualityStatus,reviewPdfWithAI} from '../lib/ai-quality-gate.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
const plan=()=>({parser:'ai',status:'ok',grade:'3',schoolId:'fagerholt',year:2026,week:50,days:Object.fromEntries(DAYS.map(d=>[d,{events:[{title:'Norsk'}],bring:[]}])),homework:[],notices:[],everyday:[],vocabulary:[],packingAudit:{status:'ok',missing:0,unresolved:0,ambiguous:0}});
const bytes=new TextEncoder().encode('%PDF-1.7 mock source for quality review');
const opts={pageTexts:['Mandag Norsk. Tirsdag Norsk. Onsdag Norsk. Torsdag Norsk. Fredag Norsk.'],pageLayouts:[{items:[{text:'Norsk'}]}],pageCount:1,year:2026,week:50,grade:'3'};
const pass={verdict:'pass',pagesChecked:[1],issues:[]};
const issue={category:'vocabulary',type:'missing',sourcePage:1,sourceQuote:'must - må, new - ny',detail:'Missing documented pair'};
const glossary='Lekser uke 50 Engelsk: Øv på de høyfrekvente ordene must - må, new - ny.';
const glossaryOpts={...opts,pageTexts:[glossary],pageLayouts:[{width:595,height:842,items:[{text:glossary,x:50,y:100,width:450}]}]};
test('complete independent review with clean deterministic audit is approved',async()=>{
 let calls=0;
 const p=await runQualityGate(bytes,plan(),opts,{review:async(b,o)=>{calls++;assert.equal(b,bytes);assert.equal(o.plan.parser,'ai');return pass;}});
 assert.equal(p.qualityReview.status,'approved');assert.equal(p.status,'ok');assert.equal(calls,1);
});
test('targeted documented vocabulary addition preserves the whole original plan and is independently reviewed',async()=>{
 let calls=0;const initial=plan();
 const p=await runQualityGate(bytes,initial,glossaryOpts,{review:async(b,o)=>++calls===1?{verdict:'changes_needed',pagesChecked:[1],issues:[issue]}:pass});
 assert.equal(p.qualityReview.status,'approved');assert.equal(p.qualityReview.repaired,true);assert.equal(calls,2);assert.equal(p.vocabulary.length,1);assert.deepEqual(p.homework,initial.homework);assert.deepEqual(p.days,initial.days);
 assert.equal(p.qualityReview.applied,1);
});
test('no whole plan retry for audit-only warnings, unsupported fixes or a failed review',async()=>{
 let calls=0;const initial={...plan(),packingAudit:{status:'attention',unresolved:2}};
 const p=await runQualityGate(bytes,initial,opts,{review:async()=>{calls++;return pass;},repair:async()=>{throw Error('whole-plan repair forbidden');}});
 assert.equal(calls,1);assert.equal(p.status,'partial');assert.equal(p.qualityReview.issues,2);
 const unsupported=await runQualityGate(bytes,plan(),opts,{review:async()=>({verdict:'changes_needed',pagesChecked:[1],issues:[issue]})});
 assert.equal(unsupported.qualityReview.reviews,1);assert.equal(unsupported.qualityReview.rejected,1);assert.deepEqual(unsupported.vocabulary,[]);
 const failed=await runQualityGate(bytes,initial,opts,{review:async()=>{throw Error('offline');}});
 assert.equal(failed.status,'partial');assert.equal(failed.qualityReview.reason,'review_failed');
});
test('rejected targeted candidate is not published; both review issue lists are preserved separately',async()=>{
 let calls=0;
 const initial=plan();
 const p=await runQualityGate(bytes,initial,glossaryOpts,{review:async()=>({verdict:'changes_needed',pagesChecked:[1],issues:++calls===1?[issue]:[{...issue,type:'wrong_requirement'}]})});
 assert.equal(calls,2);assert.equal(p.status,'partial');assert.deepEqual(p.vocabulary,[]);assert.equal(p.qualityReview.finalIssues[0].type,'missing');assert.equal(p.qualityReview.rejectedIssues[0].type,'wrong_requirement');
});
test('missing page coverage, unverified text and inconsistent pass are never approved',async()=>{
 for(const [options,result] of [[opts,{...pass,pagesChecked:[]}],[{...opts,pageTexts:[]},pass],[opts,{...pass,issues:[issue]}]]){
  const p=await runQualityGate(bytes,plan(),options,{review:async()=>result});assert.equal(p.status,'partial');
 }
 assert.equal(withQualityStatus(plan()).qualityReview.status,'unverified');
 assert.throws(()=>validateQualityReview({verdict:'bogus',issues:[],pagesChecked:[1]},1));
});
test('review API uploads original PDF, uses a separate schema and deletes temporary file',async()=>{
 const calls=[];
 const result=await reviewPdfWithAI(bytes,{...opts,plan:plan(),apiKey:'test-key',fetchImpl:async(url,req)=>{
  calls.push([url,req.method]);
  if(url.endsWith('/files'))return {ok:true,json:async()=>({id:'file-mock'})};
  if(url.endsWith('/responses')){const body=JSON.parse(req.body);assert.equal(body.store,false);assert.equal(body.text.format.name,'school_plan_quality_review');assert.equal(body.input[1].content[1].file_id,'file-mock');return {ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(pass)}]}]})};}
  return {ok:true};
 }});
 assert.deepEqual(result,pass);assert.deepEqual(calls.map(x=>x[1]),['POST','POST','DELETE']);
});

test('strictly improved partial candidate may be staged, never auto-published; new issue cannot be staged',async()=>{
 const remaining={category:'events',type:'missing',sourcePage:1,sourceQuote:'Norsk',detail:'Unresolved event'};
 let proposed=null,calls=0;
 const original=plan();
 const result=await runQualityGate(bytes,original,{...glossaryOpts,onProposal:x=>{proposed=x;}},{review:async()=>({verdict:'changes_needed',pagesChecked:[1],issues:++calls===1?[issue,remaining]:[remaining]})});
 assert.equal(result.status,'partial');assert.deepEqual(result.vocabulary,original.vocabulary);assert.ok(proposed);assert.equal(proposed.candidate.qualityReview.status,'partial');assert.equal(proposed.candidate.qualityReview.issues,1);assert.equal(proposed.candidate.vocabulary.length,1);
 calls=0;proposed=null;
 await runQualityGate(bytes,original,{...glossaryOpts,onProposal:x=>{proposed=x;}},{review:async()=>({verdict:'changes_needed',pagesChecked:[1],issues:++calls===1?[issue,remaining]:[{...remaining,type:'wrong_day'}]})});
 assert.equal(proposed,null);
});
