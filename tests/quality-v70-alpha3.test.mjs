import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {CATEGORIES,validate} from '../scripts/quality-v60-schema.mjs';
import {catalogue,validDayDate,validAttendance} from '../scripts/quality-v70-alpha3-evidence.mjs';
import {reviewRegistry,reviewSchema,normalizeReview,escalationDecision,chooseAlternative,interpretV70Alpha3} from '../scripts/quality-v70-alpha3.mjs';
import {readSample,sampleIndices} from '../scripts/quality-v70-alpha3-sample.mjs';
import {referenceStatus} from '../scripts/quality-v70-alpha3-reference.mjs';
const bytes=Buffer.from('%PDF-1.7\nalpha3 fixture\n%%EOF');
const layout={sha256:createHash('sha256').update(bytes).digest('hex'),pages:[{page:1,width:100,height:100,state:'text',rotation:0,lines:[{id:'l1',text:'Les side 12 til torsdag',box:[10,10,50,20]},{id:'l2',text:'Alle elever møter kl 09:00',box:[10,30,50,40]},{id:'l3',text:'Tur 18.12.2026',box:[10,50,50,60]}],blocks:[],tables:[],headings:[],weekdayBands:[],scopeCandidates:[]}]};
const cat=catalogue(layout),ev=(id,quote)=>({page:1,sourceIds:[id],quote,visualBox:cat.ids.get(id).box});
const e1=ev('l1','Les side 12'),e2=ev('l2','Alle elever møter kl 09:00'),e3=ev('l3','Tur 18.12.2026');
const fact={category:'homework',text:'Les side 12',day:'Torsdag',group:null,subject:'Norsk',kind:null,date:null,time:null,repeatDays:[],requirement:null,condition:null,audience:null,scope:null,selection:null,occurrences:null,timesPerOccurrence:null,submissionDay:null,durationMin:null,durationMax:null,order:null,words:[],listCategory:null,alternative:null,evidence:[e1]};
const matrix=(state,overrides={})=>({page_1:Object.fromEntries(CATEGORIES.map(c=>[c,{state:overrides[c]||state,reason:'Inspected source'}]))});
const candidate={facts:[{...fact,id:'actual-f'}],quarantine:[{...fact,id:'actual-q',reasons:['date_scope']}],issues:[]};
const issue={page:1,category:'homework',type:'missing',factIds:['q1'],evidence:[e1],detail:'Not available'};
test('review schema contains both exact accepted and quarantined aliases',()=>{
 const registry=reviewRegistry(candidate),schema=reviewSchema(1,registry),raw={checks:matrix('absent'),issues:[issue]};
 validate(raw,schema);
 assert.throws(()=>validate({...raw,issues:[{...issue,factIds:['invented']}]},schema),/schema_invalid/);
 const result=normalizeReview(raw,candidate,cat,1,{referenceRepairs:0},registry);
 assert.equal(result.invalidCount,0);assert.deepEqual(result.issues[0].factIds,['actual-q']);assert.equal(result.reviewPass,undefined);assert.equal(result.pass,false);
});
test('missing or invented reviewer refs cannot approve candidate',()=>{
 const raw={checks:matrix('absent'),issues:[{...issue,type:'wrong_day',factIds:[]},{...issue,factIds:['made-up']}]};
 const result=normalizeReview(raw,candidate,cat,1,{referenceRepairs:0});assert.equal(result.invalidCount,2);assert.equal(result.pass,false);
});
test('local quarantine contradicts positive review and stays uncertain',()=>{
 const result=normalizeReview({checks:matrix('complete'),issues:[]},candidate,cat,1,{referenceRepairs:0});
 assert.equal(result.checks.find(x=>x.category==='homework').state,'uncertain');assert.equal(result.pass,false);
});
test('outside-week dates require explicit regionally verified year/date and matching scope',()=>{
 const f={...fact,category:'events',date:'2026-12-18',day:'Fredag',scope:'future',evidence:[e3]};
 assert.equal(validDayDate(f,2026,50,cat),true);
 for(const bad of [{...f,scope:'current'},{...f,day:'Mandag'},{...f,evidence:[e1]},{...f,category:'homework'},{...f,date:'2026-12-32'}])assert.equal(validDayDate(bad,2026,50,cat),false);
 assert.equal(validDayDate({...fact,date:'2026-12-10'},2026,50,cat),true);
 assert.equal(validDayDate({...fact,date:'2026-12-10',scope:'future'},2026,50,cat),false);
});
test('common attendance must have explicitly universal source and actual day/time',()=>{
 const f={...fact,category:'attendance',group:null,time:'09:00',evidence:[e2]};
 assert.equal(validAttendance(f,cat),true);assert.equal(validAttendance({...f,evidence:[e1]},cat),false);assert.equal(validAttendance({...f,time:null},cat),false);
 assert.equal(validAttendance({...f,group:'rød',evidence:[e1]},cat),true);
});
const result=(checks,extra={})=>({review:{checks,issues:[],invalidCount:0,coverageMissing:0,...extra},candidate:{facts:[fact],quarantine:[],issues:[]}});
test('adaptive selection only for needed and independently improved alternative',()=>{
 const c=(category,state)=>({page:1,category,state});
 const primary=result([c('homework','incomplete'),c('packing','complete')]);
 const good=result([c('homework','complete'),c('packing','complete')]);
 assert.equal(escalationDecision(primary).needed,true);assert.equal(chooseAlternative(primary,good).selected,'advanced');
 assert.equal(chooseAlternative(good,primary).selected,'mini');
 assert.equal(chooseAlternative(primary,result([c('homework','complete'),c('packing','absent')])).selected,'mini');
 assert.equal(chooseAlternative(primary,result(good.review.checks,{invalidCount:1})).selected,'mini');
 assert.equal(chooseAlternative(primary,null).selected,'mini');
});
test('frozen sample is five distinct cases, no previous Alpha case, reference not verified',async()=>{
 const s=await readSample();assert.deepEqual(sampleIndices(),[1,13,29,6,14]);assert.equal(new Set(s.cases.map(x=>x.sha256)).size,5);
 const ref=JSON.parse(await readFile('tests/quality/v70-alpha3-reference.json','utf8'));
 assert.equal(referenceStatus(ref,s).ready,false);assert.equal(referenceStatus(ref,s).pending.length,5);
 assert.throws(()=>referenceStatus({...ref,cases:ref.cases.map((c,i)=>i?c:{...c,sha256:'wrong'})},s),/reference_source_mismatch/);
});
test('two model calls, full context, and no publication',async()=>{
 const calls=[];
 const fetchImpl=async(url,o)=>{
  if(url.endsWith('/files'))return new Response('{"id":"file-test"}');
  if(o.method==='DELETE')return new Response('{}');
  const b=JSON.parse(o.body),name=b.text.format.name;calls.push(name);
  assert.equal(b.store,false);assert.equal(b.input[1].content[1].file_id,'file-test');
  const raw=name==='v703_extract'?{facts:[fact],coverage:matrix('absent',{homework:'present'})}:{checks:matrix('absent',{homework:'complete'}),issues:[]};
  return new Response(JSON.stringify({status:'completed',usage:{input_tokens:10,output_tokens:20},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(raw)}]}]}));
 };
 const x=await interpretV70Alpha3(bytes,{layout,grade:'4',year:2026,week:50,apiKey:'fake',fetchImpl});
 assert.deepEqual(calls,['v703_extract','v703_review']);assert.equal(x.review.pass,true);assert.equal(x.modelCalls,2);assert.equal(x.publicationAllowed,false);assert.equal(x.productionWrites,0);assert.equal(x.fileCleanup,'deleted');
});
