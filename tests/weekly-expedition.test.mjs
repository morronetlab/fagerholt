import test from 'node:test';
import assert from 'node:assert/strict';
import {localExpeditionPack,normalizeWeeklyPack,expeditionSeason,validExpeditionWeek,expeditionPresentation} from '../public/barn/expedition-content.mjs';
import {expeditionModel} from '../public/barn/expedition-core.mjs';
import {generateWeek,targetWeek,generateText,generateImage,retryKind,schema,completeNarrative,readableStory,IMAGE_MODEL} from '../lib/weekly-expedition.mjs';
import {createExpeditionAdmin} from '../netlify/functions/weekly-expedition-admin.mjs';
import {createWorker} from '../netlify/functions/weekly-expedition-background.mjs';
import {createRead} from '../netlify/functions/expedition-content.mjs';
import {signJob} from '../lib/ai-runtime.mjs';
const cal={year:2026,week:50},now=()=>Date.parse('2026-12-10T12:00:00Z');
const env={CONTEXT:'production',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+ 'x'.repeat(40),AI_JOB_SECRET:'x'.repeat(32),OPENAI_API_KEY:'mock-only',SKOLEUKA_EXPEDITION_AI_ENABLED:'true'};
const local=localExpeditionPack(cal);
const visual={version:1,effects:['aurora','snow','lanterns'],mood:'twilight',particleColor:'#ffffff',lightColor:'#91ccff',route:[{x:20,y:14},{x:52,y:22},{x:80,y:14}]};
const content={...local,title:'Mysteriet ved stjernene',visual};
const valid={...content,source:'ai',hasImage:true};
test('Weekly content is validated, scoped, sanitized and only changes presentation',()=>{
 assert.equal(validExpeditionWeek(2026,53),true);assert.equal(validExpeditionWeek(2027,53),false);
 assert.equal(expeditionSeason(cal),'julelys');assert.equal(expeditionSeason({year:2027,week:5}),'vinter');
 assert.equal(normalizeWeeklyPack(valid,cal).title,content.title);
 for(const bad of [{...valid,week:51},{...valid,themeId:'wrong'},{...valid,title:'<script>'},{...valid,milestoneTitles:['too few']}])assert.equal(normalizeWeeklyPack(bad,cal),null);
 const model=expeditionModel({days:[{day:'Mandag',missions:[]}],undated:[{key:'homework:1',done:false}]},cal);
 const result=expeditionPresentation(model,{...local,milestoneTitles:['A','B','C','D','E']});
 assert.equal(result.next.name,'E');assert.equal(result.milestones.at(-1).threshold,1);
 assert.deepEqual(result.missions,model.missions);assert.equal(result.done,0);
});
function dbFixture(seed=null){
 let row=seed?structuredClone(seed):null,uploads=0;const calls=[];
 const fetchImpl=async(input,opts)=>{
  const u=new URL(input);calls.push([u.pathname,opts.method]);
  if(u.pathname.includes('storage/v1')){uploads++;return Response.json({Key:'test'});}
  if(opts.method==='POST'){if(row)return Response.json([]);row={manual_image_retry_count:0,...JSON.parse(opts.body)};return Response.json([row]);}
  if(opts.method==='PATCH'){
   if(u.searchParams.has('attempt_count')&&u.searchParams.get('attempt_count')!=='eq.'+row?.attempt_count)return Response.json([]);
   if(u.searchParams.has('status')&&u.searchParams.get('status')!=='eq.'+row?.status)return Response.json([]);
   for(const k of ['manual_image_retry_count','image_status','text_status','has_image'])if(u.searchParams.has(k)&&u.searchParams.get(k)!=='eq.'+row?.[k])return Response.json([]);
   Object.assign(row,JSON.parse(opts.body));
   return opts.headers.Prefer==='return=representation'?Response.json([structuredClone(row)]):new Response(null,{status:204});
  }
  return Response.json(row&&(!u.searchParams.has('status')||u.searchParams.get('status')==='eq.'+row.status)?[structuredClone(row)]:[]);
 };
 return {fetchImpl,calls,get row(){return row;},get uploads(){return uploads;}};
}
test('Concurrent workers and repeated invocations generate at most once per ISO week',async()=>{
 const f=dbFixture();let textCalls=0,imageCalls=0;
 const opts={now,text:async()=>{textCalls++;return content;},image:async()=>{imageCalls++;return Buffer.from('fake');}};
 const results=await Promise.all(Array.from({length:5},()=>generateWeek(env,f.fetchImpl,cal,opts)));
 assert.equal(results.filter(x=>x==='generated').length,1);assert.equal(textCalls,1);assert.equal(imageCalls,1);assert.equal(f.uploads,1);
 assert.equal(await generateWeek(env,f.fetchImpl,cal,opts),'already-claimed');
 assert.equal(await generateWeek({...env,SKOLEUKA_EXPEDITION_AI_ENABLED:'false'},f.fetchImpl,cal,opts),'disabled');
});
test('Failed text is not retried; failed image publishes text only',async()=>{
 const f=dbFixture();let n=0;
 assert.equal(await generateWeek(env,f.fetchImpl,cal,{text:async()=>{n++;throw Error('timeout');}}),'failed');
 assert.equal(await generateWeek(env,f.fetchImpl,cal,{text:async()=>{n++;return content;}}),'already-claimed');assert.equal(n,1);
 const g=dbFixture();
 assert.equal(await generateWeek(env,g.fetchImpl,cal,{text:async()=>content,image:async()=>{throw Error('timeout');}}),'text-only');assert.equal(g.row.has_image,false);
});
test('Scheduled worker requires signed current target and production feature flag',async()=>{
 let generated=0;const handler=createWorker({env,now,generate:async()=>{generated++;return 'generated';}});
 const body=JSON.stringify({...cal,expiresAt:now()+10000});
 const req=signature=>new Request('https://www.skoleuka.no/.netlify/functions/weekly-expedition-background',{method:'POST',body,headers:{'X-Expedition-Signature':signature}});
 assert.equal((await handler(req('bad'),{})).status,401);
 assert.equal((await handler(req(signJob(body,env.AI_JOB_SECRET)),{deploy:{context:'deploy-preview'}})).status,403);
 const signed=await handler(req(signJob(body,env.AI_JOB_SECRET)),{});assert.equal(signed.status,204);assert.equal(generated,1);
 assert.equal(targetWeek(Date.parse('2026-12-11T09:00:00Z')).week,51);
 assert.equal(targetWeek(Date.parse('2026-12-31T09:00:00Z')).week,53);
});
test('Public reads only published content; no write or generation and no user parameters',async()=>{
 const f=dbFixture();await generateWeek({...env,SKOLEUKA_EXPEDITION_AI_IMAGE:'false'},f.fetchImpl,cal,{text:async()=>content,now});
 const handler=createRead({env,fetchImpl:f.fetchImpl,now});
 const request=(query,method='GET')=>new Request('https://www.skoleuka.no/api/expedition-content?'+query,{method});
 const before=f.calls.length;
 const r=await handler(request('year=2026&week=50'),{});assert.equal(r.status,200);assert.equal((await r.json()).title,content.title);
 assert.equal((await handler(request('year=2026&week=50&childId=x'),{})).status,400);
 assert.equal((await handler(request('year=2026&week=50','POST'),{})).status,405);
 assert.equal((await handler(request('year=2026&week=49'),{})).status,404);
 assert.ok(f.calls.slice(before).every(x=>x[1]==='GET'));
});
test('AI request is bounded, uses structured response, and fails closed on moderation',async()=>{
 const calls=[];
 const fake=async(url,opts)=>{calls.push(JSON.parse(opts.body));return Response.json(url.endsWith('/responses')?{output:[{content:[{type:'output_text',text:JSON.stringify(content)}]}]}:{results:[{flagged:true}]});};
 await assert.rejects(generateText(env,fake,cal),/moderation/);
 assert.equal(calls[0].store,false);assert.equal(calls[0].max_output_tokens,2200);assert.equal(calls[0].text.format.strict,true);assert.ok(calls[0].text.format.schema.required.includes('visual'));assert.ok(!calls[0].input.includes('verden '+local.title));
 assert.equal(calls.length,2);
 let count=0;await assert.rejects(generateImage(env,async()=>{count++;return Response.json({data:[{b64_json:'bad'}]});},cal,content),/JPEG|image/);assert.equal(count,1);
});

test('Explicit retry is atomic and only one additional attempt is allowed',async()=>{
 const f=dbFixture();let calls=0;
 await generateWeek(env,f.fetchImpl,cal,{now,text:async()=>{throw Error('failure');}});
 assert.equal(retryKind(f.row,env),'full');
 const opts={now,retry:'full',text:async()=>{calls++;return content;},image:async()=>Buffer.from('fake')};
 const results=await Promise.all(Array.from({length:5},()=>generateWeek(env,f.fetchImpl,cal,opts)));
 assert.equal(results.filter(x=>x==='generated').length,1);assert.equal(calls,1);
 assert.equal(f.row.attempt_count,2);assert.equal(f.row.attempts.length,2);
 assert.equal(await generateWeek(env,f.fetchImpl,cal,opts),'already-claimed');
});
test('Manual image retry preserves approved story and never regenerates text',async()=>{
 const f=dbFixture();await generateWeek(env,f.fetchImpl,cal,{now,text:async()=>content,image:async()=>{throw Error('image');}});
 const previous=structuredClone(f.row.content);
 assert.equal(retryKind(f.row,env),'image');
 assert.equal(await generateWeek(env,f.fetchImpl,cal,{now,retry:'image',text:async()=>{throw Error('must not call');},image:async()=>Buffer.from('fake')}),'generated');
 assert.deepEqual(f.row.content,previous);assert.equal(f.row.image_status,'generated');assert.equal(f.row.attempt_count,2);
});
test('Error diagnostics expose only safe stage, code and request ID; token usage retained',async()=>{
 const f=dbFixture();
 const fetchImpl=async(url,opts)=>url.startsWith('https://api.openai.com/')?new Response(JSON.stringify({error:{code:'model_not_found',message:'SECRET provider detail'}}),{status:404,headers:{'x-request-id':'req_test'}}):f.fetchImpl(url,opts);
 assert.equal(await generateWeek(env,fetchImpl,cal,{now}),'failed');
 const a=f.row.attempts[0];assert.equal(a.errors[0].providerCode,'model_not_found');assert.equal(a.errors[0].httpStatus,404);assert.equal(a.errors[0].stage,'text');assert.equal(a.errors[0].requestId,'req_test');
 assert.ok(!JSON.stringify(a).includes('SECRET'));assert.equal(a.calls[0].outcome,'started');
 const events=[];await generateText(env,async(url)=>Response.json(url.endsWith('/responses')?{output:[{content:[{type:'output_text',text:JSON.stringify(content)}]}],usage:{input_tokens:100,output_tokens:200,total_tokens:300}}:{results:[{flagged:false}]}),cal,async e=>events.push(e));
 assert.equal(events.find(e=>e.stage==='text'&&e.outcome==='response').totalTokens,300);
 assert.equal(schema.properties.title.maxLength,65);assert.equal(schema.properties.milestoneTitles.minItems,5);
});

test('Only authorized production operations may dispatch a signed, explicitly confirmed retry',async()=>{
 const f=dbFixture();await generateWeek(env,f.fetchImpl,cal,{now,text:async()=>{throw Error('failure');}});
 const configured={...env,OPS_DASHBOARD_TOKEN:'o'.repeat(32)};
 let dispatched=0;
 const fetchImpl=async(url,opts)=>{
  if(url.includes('weekly-expedition-background')){
   dispatched++;
   assert.equal(opts.headers['X-Expedition-Signature'],signJob(opts.body,configured.AI_JOB_SECRET));
   assert.deepEqual(JSON.parse(opts.body),{...cal,retry:'full',expiresAt:now()+300000});
   return new Response(null,{status:202});
  }
  return f.fetchImpl(url,opts);
 };
 const handler=createExpeditionAdmin({env:configured,fetchImpl,now});
 const req=(body,auth=true,origin='https://www.skoleuka.no')=>new Request('https://www.skoleuka.no/.netlify/functions/weekly-expedition-admin',{method:'POST',headers:{Origin:origin,...(auth?{Authorization:'Bearer '+configured.OPS_DASHBOARD_TOKEN}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 const valid={...cal,retry:'full',confirmPaid:true};
 assert.equal((await handler(req(valid,false),{})).status,403);
 assert.equal((await handler(req(valid,true,'https://example.org'),{})).status,403);
 assert.equal((await handler(req(valid),{deploy:{context:'deploy-preview'}})).status,403);
 assert.equal((await handler(req({...valid,confirmPaid:false}),{})).status,400);
 assert.equal((await handler(req({...valid,week:49}),{})).status,400);
 assert.equal((await handler(req({...valid,retry:'image'}),{})).status,409);
 assert.equal(dispatched,0);
 assert.equal((await handler(req(valid),{})).status,202);assert.equal(dispatched,1);
 assert.equal(f.row.attempt_count,1,'dispatch does not reset the existing claim');
});

test('Incomplete narrative rejected before moderation and legacy rendering does not rewrite stored content',async()=>{
 const bad={...content,intro:'Et lys glitret. Det viste vei til en'};
 assert.equal(completeNarrative(content),true);
 assert.equal(completeNarrative(bad),false);
 assert.equal(readableStory(bad,cal).intro,'Et lys glitret.');
 assert.equal(bad.intro,'Et lys glitret. Det viste vei til en');
 let calls=0;
 await assert.rejects(generateText(env,async()=>{calls++;return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(bad)}]}]});},cal),/incomplete_sentence/);
 assert.equal(calls,1);
});
test('Sunburst prompt is based on the approved story; reported image usage priced by tokens',async()=>{
 const events=[],requests=[];const bytes=Buffer.alloc(120);bytes[0]=255;bytes[1]=216;bytes[118]=255;bytes[119]=217;
 const result=await generateImage(env,async(url,opts)=>{requests.push(JSON.parse(opts.body));return Response.json(url.endsWith('/generations')?{data:[{b64_json:bytes.toString('base64')}],usage:{input_tokens:200,output_tokens:1000,total_tokens:1200}}:{results:[{flagged:false}]});},cal,content,async e=>events.push(e));
 assert.deepEqual(result,bytes);assert.equal(requests[0].model,IMAGE_MODEL);assert.equal(IMAGE_MODEL,'gpt-image-2.6-sunburst');assert.equal(requests[0].n,1);assert.ok(requests[0].prompt.includes(content.title));assert.ok(requests[0].prompt.includes(content.milestoneTitles[2]));assert.equal(events.find(e=>e.stage==='image'&&e.outcome==='response').estimatedUsd,.031);
});
test('Week 51 repair is one atomic image-only claim; original text and prior history remain unchanged',async()=>{
 const week={year:2026,week:51},story={...localExpeditionPack(week),intro:'Et lys glitret. Så fant de en'};
 const seed={...week,status:'generated',text_status:'generated',image_status:'failed',has_image:false,attempt_count:2,manual_image_retry_count:0,attempts:[{attempt:1},{attempt:2}],content:story,published_at:'2026-12-11T10:10:10Z'};
 const f=dbFixture(seed);let images=0;
 assert.equal(retryKind(f.row,env),'image-repair');assert.equal(retryKind({...f.row,week:52},env),null);assert.equal(retryKind({...f.row,year:2027},env),null);
 assert.equal(await generateWeek(env,f.fetchImpl,cal,{retry:'image-repair'}),'disabled');
 const opts={now,retry:'image-repair',text:async()=>{throw Error('text must never run');},image:async(_e,_f,_c,s)=>{images++;assert.equal(s.intro,story.intro);return Buffer.from('fake');}};
 const results=await Promise.all(Array.from({length:5},()=>generateWeek(env,f.fetchImpl,week,opts)));
 assert.equal(results.filter(x=>x==='generated').length,1);assert.equal(images,1);assert.equal(f.row.attempt_count,2);assert.equal(f.row.manual_image_retry_count,1);assert.deepEqual(f.row.attempts,seed.attempts);assert.deepEqual(f.row.content,seed.content);assert.equal(f.row.published_at,seed.published_at);assert.equal(f.row.image_repair.kind,'image-repair');
 assert.equal(await generateWeek(env,f.fetchImpl,week,opts),'already-claimed');
});

test('New visual configuration survives generation and public reads without changing legacy data',async()=>{
 const fake=async(url)=>Response.json(url.endsWith('/responses')?{output:[{content:[{type:'output_text',text:JSON.stringify(content)}]}]}:{results:[{flagged:false}]});
 assert.deepEqual((await generateText(env,fake,cal)).visual,visual);
 const f=dbFixture();await generateWeek({...env,SKOLEUKA_EXPEDITION_AI_IMAGE:'false'},f.fetchImpl,cal,{text:async()=>content,now});
 const response=await createRead({env,fetchImpl:f.fetchImpl,now})(new Request('https://www.skoleuka.no/api/expedition-content?year=2026&week=50'),{});
 assert.equal(response.status,200);assert.deepEqual((await response.json()).visual,visual);
 const legacy={...content};delete legacy.visual;assert.equal(readableStory(legacy,cal).visual,undefined);
 const bad={...content,visual:{...visual,effects:['<script>']}};
 await assert.rejects(generateText(env,async()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(bad)}]}]}),cal),/invalid_visual/);
});
