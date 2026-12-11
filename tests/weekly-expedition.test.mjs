import test from 'node:test';
import assert from 'node:assert/strict';
import {localExpeditionPack,normalizeWeeklyPack,expeditionSeason,validExpeditionWeek,expeditionPresentation} from '../public/barn/expedition-content.mjs';
import {expeditionModel} from '../public/barn/expedition-core.mjs';
import {generateWeek,targetWeek,generateText,generateImage} from '../lib/weekly-expedition.mjs';
import {createWorker} from '../netlify/functions/weekly-expedition-background.mjs';
import {createRead} from '../netlify/functions/expedition-content.mjs';
import {signJob} from '../lib/ai-runtime.mjs';
const cal={year:2026,week:50},now=()=>Date.parse('2026-12-10T12:00:00Z');
const env={CONTEXT:'production',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+ 'x'.repeat(40),AI_JOB_SECRET:'x'.repeat(32),OPENAI_API_KEY:'mock-only',SKOLEUKA_EXPEDITION_AI_ENABLED:'true'};
const local=localExpeditionPack(cal);
const content={...local,title:'Mysteriet ved stjernene'};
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
function dbFixture(){
 let row=null,uploads=0;const calls=[];
 const fetchImpl=async(input,opts)=>{
  const u=new URL(input);calls.push([u.pathname,opts.method]);
  if(u.pathname.includes('storage/v1')){uploads++;return Response.json({Key:'test'});}
  if(opts.method==='POST'){if(row)return Response.json([]);row=JSON.parse(opts.body);return Response.json([row]);}
  if(opts.method==='PATCH'){Object.assign(row,JSON.parse(opts.body));return new Response(null,{status:204});}
  return Response.json(row?.status==='generated'?[row]:[]);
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
 assert.equal(calls[0].store,false);assert.equal(calls[0].max_output_tokens,1800);assert.equal(calls[0].text.format.strict,true);
 assert.equal(calls.length,2);
 let count=0;await assert.rejects(generateImage(env,async()=>{count++;return Response.json({data:[{b64_json:'bad'}]});},cal),/JPEG|image/);assert.equal(count,1);
});
