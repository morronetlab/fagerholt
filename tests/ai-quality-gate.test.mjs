import test from 'node:test';
import assert from 'node:assert/strict';
import {runQualityGate,validateQualityReview,withQualityStatus,reviewPdfWithAI} from '../lib/ai-quality-gate.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
const plan=()=>({parser:'ai',status:'ok',grade:'3',schoolId:'fagerholt',year:2026,week:50,days:Object.fromEntries(DAYS.map(d=>[d,{events:[{title:'Norsk'}],bring:[]}])),homework:[],notices:[],everyday:[],vocabulary:[],packingAudit:{status:'ok',missing:0,unresolved:0,ambiguous:0}});
const bytes=new TextEncoder().encode('%PDF-1.7 mock source for quality review');
const opts={pageTexts:['Mandag Norsk. Tirsdag Norsk. Onsdag Norsk. Torsdag Norsk. Fredag Norsk.'],pageLayouts:[{items:[{text:'Norsk'}]}],pageCount:1,year:2026,week:50,grade:'3'};
const pass={verdict:'pass',pagesChecked:[1],issues:[]};
const issue={category:'vocabulary',type:'missing',sourcePage:1,sourceQuote:'must - må',detail:'Missing documented pair'};
test('complete independent review with clean deterministic audit is approved',async()=>{
 let calls=0;
 const p=await runQualityGate(bytes,plan(),opts,{review:async(b,o)=>{calls++;assert.equal(b,bytes);assert.equal(o.plan.parser,'ai');return pass;}});
 assert.equal(p.qualityReview.status,'approved');assert.equal(p.status,'ok');assert.equal(calls,1);
});
test('repair is reinterpreted and independently reviewed, not patched from reviewer JSON',async()=>{
 let calls=0,repairs=0;
 const p=await runQualityGate(bytes,plan(),opts,{review:async(b,o)=>++calls===1?{verdict:'changes_needed',pagesChecked:[1],issues:[issue]}:pass,
 repair:async(b,o)=>{repairs++;assert.equal(o.qualityFeedback.issues[0].sourceQuote,'must - må');return {...plan(),vocabulary:[{category:'Engelske gloser',text:'must - må'}]};}});
 assert.equal(p.qualityReview.status,'approved');assert.equal(p.qualityReview.repaired,true);assert.equal(calls,2);assert.equal(repairs,1);assert.equal(p.vocabulary.length,1);
});
test('unresolved or failed review is partial and never publishes a rejected repair as complete',async()=>{
 let calls=0;
 const initial=plan();
 const p=await runQualityGate(bytes,initial,opts,{review:async()=>{calls++;return {verdict:'changes_needed',pagesChecked:[1],issues:[issue]};},repair:async()=>({...plan(),vocabulary:[{text:'unverified'}]})});
 assert.equal(calls,2);assert.equal(p.status,'partial');assert.equal(p.qualityReview.status,'partial');assert.deepEqual(p.vocabulary,initial.vocabulary);
 const failed=await runQualityGate(bytes,initial,opts,{review:async()=>{throw Error('offline');}});
 assert.equal(failed.status,'partial');assert.equal(failed.qualityReview.reason,'review_failed');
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
