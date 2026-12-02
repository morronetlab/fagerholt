import test from 'node:test';
import assert from 'node:assert/strict';
import {assistantPhrases,assistantFocus,assistantSummary} from '../public/shared/family-assistant-summary.mjs';
import {createAssistantSummaryHandler} from '../netlify/functions/family-assistant-summary.mjs';
import {loadSchoolForecast,peekSchoolForecast} from '../public/shared/school-forecast-cache.mjs';
test('wording cannot replace actual facts or hide missing information',()=>{
 const model={missing:false,insights:[{type:'packing',title:'Private name and detail'}],summary:'1 punkt'};
 assert.equal(assistantFocus(model),'packing');
 assert.equal(assistantSummary(model,'Fabricated event'),'1 punkt');
 assert.equal(assistantSummary(model,assistantPhrases.packing[0]),assistantPhrases.packing[0]);
 assert.equal(assistantSummary({...model,missing:true},assistantPhrases.packing[0]),'1 punkt');
});
test('summary endpoint rejects arbitrary text, extra parameters and unconfigured AI',async()=>{
 const handler=createAssistantSummaryHandler({env:{},storeFactory:()=>{throw Error('must not be called')}});
 const req=s=>new Request('https://example.com/api/family-assistant-summary?'+s);
 assert.equal((await handler(req('focus=private%20text'))).status,400);
 assert.equal((await handler(req('focus=packing&name=private'))).status,400);
 assert.equal((await handler(req('focus=packing'))).status,503);
});
test('summary returns only allowed cache entries, without contacting AI',async()=>{
 const handler=createAssistantSummaryHandler({env:{OPENAI_API_KEY:'test',AI_JOB_SECRET:'x'.repeat(32)},storeFactory:async()=>({get:async()=>({phrase:assistantPhrases.weather[0]})}),fetchImpl:()=>{throw Error('must not call AI')}});
 const r=await handler(new Request('https://example.com/api/family-assistant-summary?focus=weather'));
 assert.equal(r.status,200);assert.equal((await r.json()).phrase,assistantPhrases.weather[0]);
 assert.equal(r.headers.get('cache-control'),'no-store');
});
test('public forecast cache deduplicates requests and expires',async()=>{
 let calls=0,clock=1000;
 const opts={now:()=>clock,fetchImpl:async()=>{calls++;return Response.json({days:{'2026-12-03':{hours:[]}}});}};
 const a=loadSchoolForecast('test-school',opts),b=loadSchoolForecast('test-school',opts);
 assert.equal(a,b);await a;assert.equal(calls,1);
 assert.ok(peekSchoolForecast('test-school',clock));
 await loadSchoolForecast('test-school',opts);assert.equal(calls,1);
 clock+=300001;assert.equal(peekSchoolForecast('test-school',clock),null);
 await loadSchoolForecast('test-school',opts);assert.equal(calls,2);
});
