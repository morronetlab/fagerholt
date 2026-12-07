/** Admin-only review lifecycle. No browser-supplied plan, URL, patch or prompt.
 * Existing AI blobs are immutable until a successful conditional write.
 */
import {randomUUID,createHash} from 'node:crypto';
import {siteConfig} from '../public/site-config.mjs';
import {getSchool,validGradeCode} from './schools.mjs';
import {cacheKey,openAIStore,acquireJob,releaseJob,signJob,jobOrigin,digestPdf,aiConfigured} from './ai-runtime.mjs';
import {publicQualityReview,reviewCandidate,runQualityGate,reviewPdfWithAI} from './ai-quality-gate.mjs';
import {reconcilePacking} from './packing-consistency.mjs';
import {applyTargetedRepairs,sourceQuoteVerified} from './quality-targeted-repair.mjs';
import {auditPracticalSource} from './practical-source-audit.mjs';
import {markVerifiedHomework} from './homework-email-evidence.mjs';
import {DIGEST_PRACTICAL_EVIDENCE_VERSION,verifyPracticalDigestHighlights} from './digest-practical-evidence.mjs';
import {recordOperationsObservation} from './operations-monitor.mjs';
const strong={type:'json',consistency:'strong'};
const hash=s=>createHash('sha256').update(s).digest('hex');
const idOf=key=>hash(key);
const sub=(kind,key)=>'quality-admin/'+kind+'/'+idOf(key)+'.json';
const claim=(kind,key,id)=>'quality-admin/'+kind+'/'+idOf(key)+(id?'/'+id:'');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const MAX_BYTES=14*1024*1024;
export const isProduction=(context,env=process.env)=>(context?.deploy?.context||env.CONTEXT)==='production';
export function validQualityTarget(t){
 return Boolean(t&&typeof t.school==='string'&&getSchool(t.school)&&typeof t.grade==='string'&&validGradeCode(t.grade)&&Number.isInteger(t.year)&&t.year>=2020&&t.year<=2100&&Number.isInteger(t.week)&&t.week>=1&&t.week<=53);
}
function prefix(t){return cacheKey({...t,hash:'0'.repeat(64),model:'model'}).split('/').slice(0,-1).join('/')+'/';}
function validKey(t,key){
 if(!validQualityTarget(t)||typeof key!=='string'||!key.startsWith(prefix(t)))return false;
 return /^[a-f0-9]{64}-[A-Za-z0-9_-]{1,90}\.json$/.test(key.slice(prefix(t).length));
}
function safePdf(url){
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&siteConfig.allowedSourceHosts.includes(u.hostname)&&/\.pdf$/i.test(u.pathname);}
 catch{return false;}
}
function validPlan(t,p){return p?.parser==='ai'&&p.schoolId===t.school&&p.grade===t.grade&&p.year===t.year&&p.week===t.week&&safePdf(p.pdf);}
const safeLine=s=>String(s??'').replace(/\s+/gu,' ').replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/gu,'[e-post skjult]').replace(/(?:\+47\s*)?(?:\d{2}\s*){4}\b/gu,'[nummer skjult]').slice(0,400);
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function privateDiagnostics(raw,pages){
 const clean=items=>(Array.isArray(items)?items:[]).slice(0,60).map(i=>{
  const code=publicQualityReview({version:3,status:'partial',finalIssues:[i]}).finalIssues[0];if(!code)return null;
  const quote=norm(i.sourceQuote),page=(pages[i.sourcePage-1]?.items||[]).map(t=>t.text).join(' ');
  const verified=Number.isInteger(i.sourcePage)&&sourceQuoteVerified(pages[i.sourcePage-1],i.sourceQuote);
  return {...code,quoteVerified:verified,sourceQuote:verified?safeLine(i.sourceQuote):'',detail:safeLine(i.detail)};
 }).filter(Boolean);
 const repairDecisions=(Array.isArray(raw?.repairDecisions)?raw.repairDecisions:[]).slice(0,20).flatMap(i=>{const code=publicQualityReview({version:3,status:'partial',finalIssues:[i]}).finalIssues[0];return code&&/^(?:unsupported_type|missing_source_page|short_quote|quote_not_in_page_stream|group_scope_ambiguous|homework_fact_or_target_not_unique|grouped_vocabulary|unsupported_category|no_safe_(?:homework|events|packing|vocabulary)_change|candidate_applied)$/.test(i.reason)?[{...code,reason:i.reason}]:[];});
 return {initial:clean(raw?.initial),final:clean(raw?.final),rejected:clean(raw?.rejected),repairDecisions,repairTruncated:Math.max(0,Math.min(60,Number(raw?.repairTruncated)||0))};
}
export async function saveQualityDiagnostics(store,key,raw,pages,etag){
 if(!etag)return;
 await store.setJSON(sub('details',key),{etag,checkedAt:new Date().toISOString(),...privateDiagnostics(raw,pages)});
}
function activeJob(job,now){return job&&['queued','running'].includes(job.state)&&job.startedAt+15*60_000>now;}
function currentProposal(proposal,entry,now){return proposal&&proposal.expiresAt>now&&proposal.etag===entry.etag&&['approved','partial'].includes(proposal.candidate?.qualityReview?.status)&&proposal.candidate.qualityReview.repaired===true&&(proposal.candidate.qualityReview.status==='approved'||proposal.safePartial===true);}
function publicJob(job,now){return job?{id:job.id,state:activeJob(job,now)?job.state:['queued','running'].includes(job.state)?'expired':job.state,startedAt:job.startedAt,finishedAt:job.finishedAt||null,error:job.error||null}:null;}
export async function listQualityVersions(store,t){
 if(!validQualityTarget(t))return [];
 const list=await store.list({prefix:prefix(t)});
 const keys=(list.blobs||[]).map(x=>x.key).filter(k=>validKey(t,k));
 if(keys.length>30)throw Error('too_many_versions');
 const rows=await Promise.all(keys.map(async key=>{const e=await store.get(key,strong);if(!validPlan(t,e))return null;return {id:key,pdf:e.pdf,createdAt:e.createdAt||null,quality:publicQualityReview(e.qualityReview)};}));
 return rows.filter(Boolean).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
}
export async function readQualityCase(store,t,key,now=Date.now()){
 if(!validKey(t,key))return null;
 const entry=await store.getWithMetadata(key,strong);
 if(!entry?.etag||!validPlan(t,entry.data))return null;
 const p=entry.data;
 const [details,job,proposal]=await Promise.all([store.get(sub('details',key),strong),store.get(sub('job',key),strong),store.get(sub('proposal',key),strong)]);
 const proposalValid=currentProposal(proposal,entry,now);
 const q=publicQualityReview(p.qualityReview);
 const affected=new Set((q.finalIssues||[]).map(i=>i.category));if(p.packingAudit?.status==='attention')affected.add('packing');
 const observed=[];const capture=(category,text,day)=>{if(affected.has(category)&&text&&observed.filter(x=>x.category===category).length<12)observed.push({category,text:safeLine(text),day:day||null});};
 for(const [day,d] of Object.entries(p.days||{})){for(const x of d.bring||[])capture('packing',x.label,day);for(const x of d.events||[])capture('events',x.title,day);}
 for(const x of p.everyday||[])capture('packing',x.label,null);for(const x of p.homework||[])capture('homework',x.text,x.dueDay);for(const x of p.vocabulary||[])capture('vocabulary',x.text,null);for(const x of p.notices||[])capture('notices',typeof x==='string'?x:x.text,null);
 return {id:key,pdf:p.pdf,quality:q,observed,packingAudit:p.packingAudit?{status:p.packingAudit.status,missing:p.packingAudit.missing,unresolved:p.packingAudit.unresolved,ambiguous:p.packingAudit.ambiguous,pendingSourceRepairs:p.packingAudit.pendingSourceRepairs||0}:null,sourceAudit:p.sourceAudit?{status:p.sourceAudit.status,missing:p.sourceAudit.missing,unsupported:p.sourceAudit.unsupported}:null,details:details?.etag===entry.etag?{checkedAt:details.checkedAt,initial:details.initial,final:details.final,rejected:details.rejected,repairDecisions:details.repairDecisions||[],repairTruncated:details.repairTruncated||0}:null,job:publicJob(job,now),proposal:proposalValid?{id:proposal.id,expiresAt:proposal.expiresAt,changes:proposal.changes,details:proposal.diagnostics,quality:publicQualityReview(proposal.candidate.qualityReview),safePartial:proposal.safePartial===true}:null};
}
export async function queueQualityReview({store,request,target,key,action='review',proposalId=null,automatic=false,env=process.env,dispatch=fetch,now=Date.now()}){
 if(!aiConfigured(env)||!validKey(target,key)||!['review','approve'].includes(action))return {state:'invalid'};
 const entry=await store.getWithMetadata(key,strong);
 if(!entry?.etag||!validPlan(target,entry.data))return {state:'missing'};
 const p=entry.data,q=p.qualityReview;
 if(automatic&&(action!=='review'||q?.status!=='partial'||q.reason!=='review_failed'||!Number.isFinite(Date.parse(p.qualityCheckedAt||p.createdAt))||now-Date.parse(p.qualityCheckedAt||p.createdAt)<5*60_000))return {state:'not_needed'};
 if(action==='approve'){
  const proposal=await store.get(sub('proposal',key),strong);
  if(!currentProposal(proposal,entry,now)||proposal.id!==proposalId)return {state:'stale'};
 }else if(q?.status==='approved')return {state:'not_needed'};
 if(automatic&&await store.get(claim('auto-once',key),strong))return {state:'limit'};
 const previous=await store.get(sub('job',key),strong);
 if(activeJob(previous,now))return {state:'busy'};
 if(action==='review'&&previous&&now-previous.startedAt<2*60_000)return {state:'cooldown'};
 if(!await acquireJob(store,key,now))return {state:'busy'};
 const id=randomUUID();
 try{
  if(automatic){
   const result=await store.setJSON(claim('auto-once',key),{at:now},{onlyIfNew:true});
   if(!result.modified){await releaseJob(store,key);return {state:'limit'};}
  }
  const job={id,state:'queued',startedAt:now,action,etag:entry.etag,automatic};
  await store.setJSON(sub('job',key),job);
  const body=JSON.stringify({target,key,id,action,proposalId,etag:entry.etag});
  const response=await dispatch(jobOrigin(request,env)+'/.netlify/functions/quality-review-background',{method:'POST',headers:{'Content-Type':'application/json','X-Weekplan-Signature':signJob(body,env.AI_JOB_SECRET)},body,signal:AbortSignal.timeout(5000)});
  if(response.status!==202)throw Error('dispatch_failed');
  return {state:'queued',id};
 }catch{
  await store.setJSON(sub('job',key),{id,state:'failed',startedAt:now,finishedAt:Date.now(),error:'dispatch_failed'}).catch(()=>{});
  await releaseJob(store,key).catch(()=>{});return {state:'failed'};
 }
}
async function downloadPdf(p,key,fetchImpl){
 const response=await fetchImpl(p.pdf,{redirect:'error',signal:AbortSignal.timeout(24000)});
 if(!response.ok||!safePdf(response.url||p.pdf)||Number(response.headers.get('content-length')||0)>MAX_BYTES)throw Error('pdf_unavailable');
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes.length>MAX_BYTES||bytes.length<20||String.fromCharCode(...bytes.slice(0,4))!=='%PDF'||digestPdf(bytes)!==key.split('/').at(-1).slice(0,64))throw Error('pdf_changed');
 return bytes;
}
/** Recompute exact source-derived repair from stored issue references before
 * staging AND before committing. Never accept a browser-supplied patch.
 * Compare whole public content; only the deterministic engine may change it.
 */
function verifiedChanges(before,after,pages,issues){
 if(!Array.isArray(issues)||!issues.length)throw Error('invalid_proposal');
 const derived=applyTargetedRepairs(before,issues,pages);
 if(!derived.applied||!same(reviewCandidate(derived.plan),reviewCandidate(after)))throw Error('unrelated_change');
 const changes=[];
 const listDiff=(category,day,a,b,get)=>{
  const old=a.slice(),next=b.slice();
  for(let i=old.length-1;i>=0;i--){const at=next.findIndex(x=>same(x,old[i]));if(at>=0){old.splice(i,1);next.splice(at,1);}}
  for(const x of old)changes.push({category,day:day||x.dueDay||null,operation:'remove',text:safeLine(get(x))});
  for(const x of next)changes.push({category,day:day||x.dueDay||null,operation:'add',text:safeLine(get(x))});
 };
 for(const k of ['homework','vocabulary','everyday'])listDiff(k==='everyday'?'packing':k,null,before[k]||[],after[k]||[],x=>x.label||x.text);
 for(const d of Object.keys(before.days||{})){
  listDiff('events',d,before.days[d]?.events||[],after.days[d]?.events||[],x=>x.title);
  listDiff('packing',d,before.days[d]?.bring||[],after.days[d]?.bring||[],x=>x.label);
 }
 if(!changes.length||changes.length>100)throw Error('invalid_proposal');
 return changes;
}
const report=async(p,t,env,observe)=>observe({school:t.school,grade:t.grade,year:t.year,week:t.week,kind:p.qualityReview.status==='approved'?'ai_ready':'partial',origin:'ai_worker',qualityReview:p.qualityReview,packingAudit:p.packingAudit},{env});
export async function executeQualityJob({store,payload,parsePages,fetchImpl=fetch,review=reviewPdfWithAI,env=process.env,now=Date.now,observe=recordOperationsObservation}){
 const {target,key,id,etag,action,proposalId}=payload||{};
 if(!validKey(target,key)||!['review','approve'].includes(action)||typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return false;
 const job=await store.get(sub('job',key),strong);
 if(job?.id!==id||job.state!=='queued'||job.etag!==etag||job.startedAt+15*60_000<=now()||job.action!==action)return false;
 const once=await store.setJSON(claim('execution',key,id),{at:now()},{onlyIfNew:true});
 if(!once.modified)return false;
 const finish=async(state,error=null)=>store.setJSON(sub('job',key),{...job,state,finishedAt:now(),error});
 try{
  await store.setJSON(sub('job',key),{...job,state:'running'});
  const entry=await store.getWithMetadata(key,strong);
  if(!entry||entry.etag!==etag||!validPlan(target,entry.data))throw Error('stale_plan');
  const old=entry.data,bytes=await downloadPdf(old,key,fetchImpl),pages=await parsePages(bytes.slice());
  const pageTexts=pages.map(p=>(p.items||[]).map(t=>t.text).join(' '));
  let result,diagnostics;
  if(action==='approve'){
   const proposal=await store.get(sub('proposal',key),strong);
   if(!currentProposal(proposal,entry,now())||proposal.id!==proposalId)throw Error('stale_proposal');
   verifiedChanges(old,proposal.candidate,pages,proposal.repairIssues);result=proposal.candidate;diagnostics=proposal.diagnostics;
  }else{
   // Reassess old gate-generated partial state without discarding genuine
   // parser coverage failures. Legacy gate flags can be cleared only by a
   // new all-page review AND clean independent source audits.
   const coverage=old.interpretationStatus||((old.status==='partial'&&old.qualityReview?.status==='partial'&&String(old.warning||'').startsWith('Kvalitetskontrollen fant avvik'))?'ok':old.status);
   const audited=reconcilePacking(old,pages);
   const stable=same(reviewCandidate(old),reviewCandidate(audited));
   // Do not publish global packing repairs from an admin recheck.
   const initial={...old,status:coverage,interpretationStatus:coverage,packingAudit:stable?audited.packingAudit:{...audited.packingAudit,status:'attention',pendingSourceRepairs:1}};
   let raw,partialProposal;
   result=await runQualityGate(bytes,initial,{...target,source:old.source,pdf:old.pdf,pageCount:pages.length,pageTexts,pageLayouts:pages,fetchImpl,apiKey:env.OPENAI_API_KEY,model:old.model||env.OPENAI_MODEL||'gpt-4.1-mini',onDiagnostics:x=>{raw=x;},onProposal:x=>{partialProposal=x;}},{review});
   diagnostics=privateDiagnostics(raw,pages);
   if(result.qualityReview.repaired||partialProposal){
    const candidate=partialProposal?.candidate||result;
    const repairIssues=(partialProposal?.initial||raw?.initial||[]).map(({category,type,sourcePage,sourceQuote})=>({category,type,sourcePage,sourceQuote}));
    const changes=verifiedChanges(old,candidate,pages,repairIssues);
    const proposal={id:randomUUID(),etag,expiresAt:now()+30*60_000,candidate,diagnostics:partialProposal?privateDiagnostics({initial:partialProposal.initial,final:partialProposal.final,repairDecisions:raw?.repairDecisions,repairTruncated:raw?.repairTruncated},pages):diagnostics,repairIssues,changes,safePartial:Boolean(partialProposal)};
    await store.setJSON(sub('proposal',key),proposal);
    await finish('proposal');return true;
   }
   if(!same(reviewCandidate(old),reviewCandidate(result)))throw Error('unrelated_change');
  }
  if(result.qualityReview.status==='approved')result={...result,status:'ok',warning:'AI-tolket ukeplan. Kontroller alltid original-PDF ved tvil.'};
  if(action==='approve')result={...result,homework:markVerifiedHomework(result,pages)};
  result={...result,sourceAudit:auditPracticalSource(result,pageTexts),digestPracticalEvidenceVersion:DIGEST_PRACTICAL_EVIDENCE_VERSION,digestPracticalHighlights:verifyPracticalDigestHighlights(result,pages),qualityCheckedAt:new Date(now()).toISOString()};
  const saved=await store.setJSON(key,result,{onlyIfMatch:etag});
  if(!saved.modified)throw Error('stale_plan');
  const updated=await store.getWithMetadata(key,strong);
  if(updated?.etag&&same(updated.data,result))await store.setJSON(sub('details',key),{etag:updated.etag,checkedAt:result.qualityCheckedAt,...diagnostics}).catch(()=>{});
  await report(result,target,env,observe).catch(()=>{});
  await finish(result.qualityReview.status==='approved'?'approved':'partial');
  return true;
 }catch(e){const allowed=['pdf_changed','pdf_unavailable','stale_plan','stale_proposal','non_append_change','unrelated_change','invalid_proposal','day_change'];await finish('failed',allowed.includes(e.message)?e.message:'review_failed').catch(()=>{});return false;}
 finally{await releaseJob(store,key).catch(()=>{});}
}
