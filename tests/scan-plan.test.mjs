import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedScanPlan,scanScope,scanFilters,scanPath,validateScanFiles,stripJpegMetadata,scanEnabled} from '../lib/scan-plan-core.mjs';
import {scanCandidate} from '../lib/scan-plan-ai.mjs';
import {createScanWorker} from '../netlify/functions/scan-plan-background.mjs';
import {signJob} from '../lib/ai-runtime.mjs';
import {readApprovedScan} from '../lib/scan-plan-db.mjs';
import {createScanHandler} from '../lib/scan-plan-handler.mjs';
import {taskFingerprint} from '../public/shared/task-fingerprint.mjs';
import {cacheablePublicPlan} from '../public/shared/public-plan-snapshot.mjs';
const family='00000000-0000-4000-8000-000000000010',childId='00000000-0000-4000-8000-000000000011',id='00000000-0000-4000-8000-000000000012';
const p={id:childId,family_id:family,school_id:'fagerholt',grade:'3',userId:'00000000-0000-4000-8000-000000000013'};
const scope=scanScope(p,2026,50),now=()=>new Date('2026-12-08T12:00:00Z');
const env={SKOLEUKA_SCAN_ENABLED:'true',SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+'x'.repeat(40),SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+'x'.repeat(24),CONTEXT:'production'};
const raw={days:{Mandag:{events:[{title:'Gym'}],bring:[{label:'Gymtøy'}]}},homework:[{text:'Les side 12',subject:'Norsk',dueDay:'Tirsdag'}],pdf:'https://example.com/private.pdf',schoolId:'other',year:2000,scanId:'other',guardianApproved:false};
const plan=approvedScanPlan(raw,scope,id);
test('approved scan has server-owned scope, no public source URL and stable progress keys',()=>{
 assert.equal(plan.guardianApproved,true);assert.equal(plan.schoolId,'fagerholt');assert.equal(plan.year,2026);
 assert.equal(plan.pdf,null);assert.equal(plan.source,null);assert.equal(plan.sourceType,'family-upload');
 assert.equal(plan.scanId,id);assert.equal(plan.homework[0].dueDay,'Tirsdag');
 assert.equal(taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:50,task:raw.homework[0]}),taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:50,task:plan.homework[0]}));
 assert.equal(cacheablePublicPlan(plan,'fagerholt','3',2026,50),false);
 assert.throws(()=>approvedScanPlan({},scope,id),/tom/);
 assert.throws(()=>scanPath('../other',id,0,'image/jpeg'));
 assert.equal(scanPath(family,id,0,'application/pdf'),family+'/'+id+'/0.pdf');
});
test('file type and size checked; JPEG metadata segment removed',()=>{
 const pdf=new Uint8Array(Buffer.from('%PDF-1.4\nsynthetic test document'));
 assert.equal(validateScanFiles([{mime:'application/pdf',bytes:pdf}]).length,1);
 assert.throws(()=>validateScanFiles([{mime:'image/jpeg',bytes:pdf}]));
 assert.throws(()=>validateScanFiles([{mime:'application/pdf',bytes:pdf},{mime:'application/pdf',bytes:pdf}]));
 const jpeg=new Uint8Array([255,216,255,225,0,6,69,88,73,70,255,192,0,8,8,0,200,0,200,1,255,218,0,2,1,2,255,217]);
 assert.ok(!Buffer.from(stripJpegMetadata(jpeg)).includes(Buffer.from('EXIF')));
});
test('photo interpretation is a draft, excludes unsupported facts, warns about week mismatch',()=>{
 const result=scanCandidate({documentWeek:49,documentYear:2026,warnings:[],coverage:{state:'partial'},days:[],homework:[{sourcePage:1,sourceQuote:'Les side 12 til tirsdag',text:'Les side 12',dueDay:'Tirsdag',subject:'Norsk'},{sourcePage:2,sourceQuote:'Fant opp en oppgave',text:'Wrong page'}],packing:[]},scope,id,1);
 assert.equal(result.plan.guardianApproved,false);assert.equal(result.plan.homework.length,1);assert.equal(result.plan.homework[0].dueDay,'Tirsdag');assert.equal(result.warnings.length,3);
});
test('read uses exact family, school, grade and week; disabled has zero database requests',async()=>{
 let calls=0;const fetchImpl=async url=>{calls++;const u=new URL(url);for(const [k,v] of Object.entries(scope))assert.equal(u.searchParams.get(k),'eq.'+v);assert.equal(u.searchParams.get('status'),'eq.approved');return Response.json([{id,plan,source_files:[{mime:'application/pdf'}]}]);};
 assert.equal(await readApprovedScan({},fetchImpl,p,2026,50),null);assert.equal(calls,0);
 assert.equal((await readApprovedScan(env,fetchImpl,p,2026,50)).scanFileCount,1);
 assert.equal(calls,1);
});
test('guardian authorization precedes storage and publication requires explicit confirmation',async()=>{
 let calls=0;const request=(action,body)=>new Request('https://www.skoleuka.no/api/scan-plan?'+new URLSearchParams({action,childId,year:'2026',week:'50'}),{method:body?'POST':'GET',headers:{origin:'https://www.skoleuka.no','content-type':'application/json'},body:body?JSON.stringify(body):undefined});
 const denied=createScanHandler({env,now,authorize:async()=>null,fetchImpl:async()=>{calls++;throw Error('unexpected');},isLive:()=>true});
 assert.equal((await denied(request('list'))).status,403);assert.equal(calls,0);
 const row={id,...scope,status:'review',source_files:[{mime:'application/pdf',size:100}]};
 const handler=createScanHandler({env,now,authorize:async()=>p,isLive:()=>true,fetchImpl:async(url,init)=>{
  calls++;const u=new URL(url);
  if(u.pathname.endsWith('/rpc/publish_family_scan')){const d=JSON.parse(init.body);assert.equal(d.p_family,family);assert.equal(d.p_plan.guardianApproved,true);assert.equal(d.p_plan.pdf,null);return Response.json(id);}
  for(const [k,v] of Object.entries(scope))assert.equal(u.searchParams.get(k),'eq.'+v);return Response.json([row]);
 }});
 assert.equal((await handler(request('approve',{id,plan:raw,confirmed:false}))).status,409);
 const approved=await handler(request('approve',{id,plan:raw,confirmed:true}));assert.equal(approved.status,200);assert.equal((await approved.json()).plan.scanId,id);
 const wrong=await handler(request('list',{anything:true}));assert.equal(wrong.status,400);
});

test('automatic publication is allowed for complete evidence, but never for explicit date conflict, dropped evidence or model uncertainty',()=>{
 const raw={documentWeek:50,documentYear:2026,warnings:[],coverage:{state:'complete'},homework:[{sourcePage:1,sourceQuote:'Les side 12 til tirsdag',text:'Les side 12',dueDay:'Tirsdag',subject:'Norsk'}]};
 const candidate=scanCandidate(raw,scope,id,1);
 assert.equal(candidate.autoEligible,true);
 assert.equal(scanCandidate({...raw,documentWeek:null,documentYear:null},scope,id,1).autoEligible,true);
 assert.equal(scanCandidate({...raw,documentWeek:49},scope,id,1).autoEligible,false);
 assert.equal(scanCandidate({...raw,documentYear:2025},scope,id,1).autoEligible,false);
 assert.equal(scanCandidate({...raw,coverage:{state:'partial'}},scope,id,1).autoEligible,false);
 assert.equal(scanCandidate({...raw,warnings:['Uleselig gruppe']},scope,id,1).autoEligible,false);
 assert.equal(scanCandidate({...raw,homework:[...raw.homework,{sourcePage:2,sourceQuote:'Ukjent tekst',text:'Feil'}]},scope,id,1).autoEligible,false);
 const published=approvedScanPlan(candidate.plan,scope,id,{automatic:true});
 assert.equal(published.publicationMode,'automatic');assert.equal(published.guardianApproved,true);assert.equal(published.pdf,null);
 assert.equal(taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:50,task:candidate.plan.homework[0]}),taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:50,task:published.homework[0]}));
});
test('guardian can correct approved scan without changing its identity; stale edits are rejected',async()=>{
 const updatedAt='2026-12-08T11:00:00Z';
 const row={id,...scope,status:'approved',updated_at:updatedAt,plan};
 let patch=null;
 const handler=createScanHandler({env,now,authorize:async()=>p,isLive:()=>true,fetchImpl:async(url,init)=>{
  const u=new URL(url);
  for(const [k,v] of Object.entries(scope))assert.equal(u.searchParams.get(k),'eq.'+v);
  if(init.method==='PATCH'){assert.equal(u.searchParams.get('status'),'eq.approved');assert.equal(u.searchParams.get('updated_at'),'eq.'+updatedAt);patch=JSON.parse(init.body);return Response.json([{...row,...patch}]);}
  return Response.json([row]);
 }});
 const req=updatedAt=>new Request('https://www.skoleuka.no/api/scan-plan?action=edit&childId='+childId+'&year=2026&week=50',{method:'POST',headers:{origin:'https://www.skoleuka.no','content-type':'application/json'},body:JSON.stringify({id,updatedAt,plan:{...raw,homework:[{text:'Les side 13'}]}})});
 assert.equal((await handler(req('stale'))).status,409);assert.equal(patch,null);
 assert.equal((await handler(req(updatedAt))).status,200);assert.equal(patch.plan.scanId,id);assert.equal(patch.plan.homework[0].text,'Les side 13');assert.equal(patch.plan.publicationMode,'manual');
});

test('signed worker publishes eligible scans without browser and preserves uncertain or legacy drafts',async()=>{
 for(const [optIn,eligible,failPublish] of [[true,true,false],[true,false,false],[false,true,false],[true,true,true]]){
  const workerEnv={...env,OPENAI_API_KEY:'fixture',AI_JOB_SECRET:'fixture-secret-at-least-24-characters'};
  const pdf=Buffer.from('%PDF-1.4 synthetic document bytes');
  const row={id,...scope,status:'processing',source_files:[{mime:'application/pdf',size:pdf.length}]};
  const candidate={plan:approvedScanPlan(raw,scope,id,{draft:true}),autoEligible:eligible,warnings:[]};
  let state='processing',calls=0,stored=null;
  const worker=createScanWorker({env:workerEnv,now:()=>now().getTime(),interpret:async()=>candidate,fetchImpl:async(url,init)=>{
   const u=new URL(url);
   if(u.pathname.startsWith('/storage/'))return new Response(pdf,{headers:{'Content-Type':'application/pdf'}});
   if(u.pathname.endsWith('/rpc/publish_family_scan')){calls++;const data=JSON.parse(init.body);assert.equal(data.p_family,family);assert.equal(data.p_id,id);assert.equal(data.p_plan.publicationMode,'automatic');if(failPublish)return new Response(null,{status:503});state='approved';return Response.json(id);}
   const data=JSON.parse(init.body);if(data.status)state=data.status;if(data.draft)stored=data.draft;return Response.json([{...row,...data}]);
  }});
  const body=JSON.stringify({id,autoPublish:optIn,expiresAt:now().getTime()+60000});
  const request=new Request('https://www.skoleuka.no/.netlify/functions/scan-plan-background',{method:'POST',headers:{'X-Weekplan-Signature':signJob(body,workerEnv.AI_JOB_SECRET)},body});
  assert.equal((await worker(request)).status,204);
  assert.equal(calls,optIn&&eligible?1:0);
  assert.equal(state,optIn&&eligible&&!failPublish?'approved':'review');
  if(state==='review')assert.equal(stored.autoPendingUntil,undefined);
 }
});

import {shouldShowScan} from '../public/scan-plan-ui.mjs';
test('scan is offered only for a confirmed missing school PDF or an active family upload',()=>{
 const calendar={year:2026,week:50},base={enabled:true,calendar},missing={...calendar,status:'unpublished',pdf:null};
 assert.equal(shouldShowScan({...base,plan:missing}),true);
 assert.equal(shouldShowScan({...base,plan:{...missing,status:'unavailable'}}),true);
 for(const aiStatus of ['ready','processing','failed','disabled'])assert.equal(shouldShowScan({...base,plan:{...missing,status:'partial',pdf:'https://school.example/plan.pdf',aiStatus}}),false);
 assert.equal(shouldShowScan({...base,plan:{...missing,status:'error',pdf:'https://school.example/plan.pdf'}}),false);
 assert.equal(shouldShowScan({...base,plan:{...missing,status:'error'}}),false);
 for(const extra of [{loading:true},{error:'Timeout'},{enabled:false},{plan:null},{plan:{...missing,week:49}},{plan:{...missing,year:2025}},{plan:{...missing,aiStatus:'processing'}}])assert.equal(shouldShowScan({...base,plan:missing,...extra}),false);
 assert.equal(shouldShowScan({...base,plan:{...missing,sourceType:'family-upload',status:'ok',guardianApproved:true}}),true);
 assert.equal(shouldShowScan({...base,plan:{...missing,sourceType:'family-upload',status:'ok',guardianApproved:false}}),false);
});
