/** Isolated manual shadow job. Never invoked by the public plan API. */
import {authorizedOperations} from '../../lib/operations-monitor.mjs';
import {cacheKey,openAIStore} from '../../lib/ai-runtime.mjs';
import {siteConfig} from '../../public/site-config.mjs';
import {getSchool,isSchoolSectionUrl} from '../../lib/schools.mjs';
import {pdfPages} from './plan.mjs';
import {betaConfig,betaIdentity,betaKey,betaTargetAllowed,betaAttemptKey,betaCredential,resolveProductionPilot,betaStore,fetchBetaPdf,safeBetaPdf} from '../../lib/ai-v7-beta-runtime.mjs';
import {betaPdfLayout} from '../../lib/ai-v7-pdf-layout.mjs';
import {adaptV7Plan} from '../../lib/ai-v7-adapter.mjs';
import {compareProgressKeys} from '../../lib/ai-v7-progress-guard.mjs';
import {buildComparison} from '../../lib/ai-v7-comparison.mjs';
import {dateDiagnostics} from '../../lib/ai-v7-date-diagnostics.mjs';
import {catalogue} from '../../scripts/quality-v70-alpha3-evidence.mjs';
import {interpretV70Alpha3,chooseAlternative,escalationDecision} from '../../scripts/quality-v70-alpha3.mjs';
export const config={background:true};
const response=(status)=>new Response(null,{status,headers:{'Cache-Control':'private, no-store'}});
const counts=p=>({homework:p.homework?.length||0,packing:(p.everyday?.length||0)+Object.values(p.days||{}).reduce((n,d)=>n+(d.bring?.length||0),0),events:Object.values(p.days||{}).reduce((n,d)=>n+(d.events?.length||0),0),notices:p.notices?.length||0,attendance:p.attendance?.length||0,vocabulary:p.vocabulary?.length||0,learningGoals:p.learningGoals?.length||0});
const usageSummary=usage=>{const prices={'gpt-5.4-mini':[.75,.075,4.5],'gpt-5.4':[2.5,.25,15]};let usd=0,known=0;for(const u of usage){if(!prices[u.model]||!Number.isFinite(u.input)||!Number.isFinite(u.output))continue;const [i,c,o]=prices[u.model],cached=Math.max(0,Math.min(u.input,u.cached||0));usd+=((u.input-cached)*i+cached*c+u.output*o)/1e6;known++;}return {knownCalls:known,estimatedUsd:usd};};
export function createV7BetaBackgroundHandler({env=process.env,authorization=authorizedOperations,storeFactory=betaStore,legacyStoreFactory=openAIStore,fetchImpl=fetch,layoutPdf=betaPdfLayout,parsePages=pdfPages,interpret=interpretV70Alpha3,adapt=adaptV7Plan,now=()=>new Date()}={}){
 return async (request,context)=>{
  const cfg=betaConfig(request,env,context);
  if((!cfg.preview&&!cfg.production)||!cfg.paidAllowed)return response(403);
  if(request.method!=='POST')return response(405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return response(403);
  if(!authorization(request,env,context,{allowPreviewShadowPost:true}))return response(401);
  let input,identity;
  try{const body=await request.text();if(body.length>1800)return response(400);input=JSON.parse(body);if(input.confirmPaid!==true)return response(400);identity=betaIdentity(input);}
  catch{return response(400);}
  if(!betaTargetAllowed(cfg,identity))return response(403);
  const key=betaKey(cfg,identity),attemptKey=betaAttemptKey(cfg,identity);
  let store,locked=false,attempted=false;const lock=key+'.lock';
  try{
   store=await storeFactory();
   if(await store.get(key,{type:'json',consistency:'strong'}))return response(204);
   if(await store.get(attemptKey,{type:'json',consistency:'strong'}))return response(409);
   const acquired=await store.setJSON(lock,{createdAt:now().toISOString()},{onlyIfNew:true});
   if(acquired?.modified!==true)return response(409);locked=true;
   if(await store.get(key,{type:'json',consistency:'strong'}))return response(204);
   // One paid attempt per allowlisted source/deploy, even if Netlify retries.
   const claimed=await store.setJSON(attemptKey,{status:'started',createdAt:now().toISOString()},{onlyIfNew:true});
   if(claimed?.modified!==true)return response(409);
   attempted=true;
   const legacyStore=await legacyStoreFactory();
   if(cfg.production){const selected=await resolveProductionPilot(legacyStore,env);if(!selected||JSON.stringify(selected)!==JSON.stringify(identity))throw Error('v7_pilot_source_changed');}
   const legacy=await legacyStore.get(cacheKey({...identity,model:env.OPENAI_MODEL||'gpt-4.1-mini'}),{type:'json',consistency:'strong'});
   const school=getSchool(identity.school);
   if(!legacy||legacy.parser!=='ai'||legacy.schoolId!==identity.school||String(legacy.grade)!==identity.grade||legacy.year!==identity.year||legacy.week!==identity.week||!safeBetaPdf(legacy.pdf,siteConfig.allowedSourceHosts)||!isSchoolSectionUrl(legacy.source,school,identity.grade))throw Error('v7_legacy_cache_missing');
   const bytes=await fetchBetaPdf(legacy.pdf,identity.hash,{fetchImpl,hosts:siteConfig.allowedSourceHosts});
   const [layout,pageLayouts]=await Promise.all([layoutPdf(bytes),parsePages(Uint8Array.from(bytes))]);
   if(layout.sha256!==identity.hash||layout.pages.length!==pageLayouts.length)throw Error('v7_layout_mismatch');
   const started=performance.now(),usage=[];let calls=0;
   const guarded=async(url,o)=>{
    const u=new URL(url);
    if(u.origin!=='https://api.openai.com'||!/^\/v1\/(?:responses|files(?:\/file-[\w-]+)?)$/.test(u.pathname))throw Error('v7_unexpected_api');
    if(u.pathname==='/v1/responses'){if(calls>=(cfg.mode==='shadow-adaptive'?4:2))throw Error('v7_call_budget');calls++;}
    return fetchImpl(url,o);
   };
   const opts={layout,grade:identity.grade,year:identity.year,week:identity.week,apiKey:betaCredential(cfg,env),fetchImpl:guarded,onUsage:u=>usage.push(u)};
   const mini=await interpret(bytes,opts);
   if(mini.fileCleanup!=='deleted')throw Error('v7_pdf_cleanup_failed');
   let alternative=null,decision={selected:'mini',reason:'mini_only'},result=mini;
   if(cfg.mode==='shadow-adaptive'&&escalationDecision(mini).needed){
    alternative=await interpret(bytes,{...opts,model:'gpt-5.4'});
    if(alternative.fileCleanup!=='deleted')throw Error('v7_pdf_cleanup_failed');
    decision=chooseAlternative(mini,alternative);
    if(decision.selected==='advanced')result=alternative;
   }
   const projection=adapt(result,{schoolId:identity.school,schoolName:school.name,grade:identity.grade,year:identity.year,week:identity.week,pdf:legacy.pdf,source:legacy.source,pageLayouts});
   const progress=compareProgressKeys(legacy,projection.plan,identity);
   const summary={identity,mode:cfg.mode,selected:decision.selected,selectionReason:decision.reason,checkedAt:now().toISOString(),legacy:{counts:counts(legacy),quality:legacy.qualityReview?.status||'unverified'},candidate:{counts:counts(projection.plan),quality:result.review.pass?'internal_pass':'partial',quarantine:result.candidate.quarantine.length,localIssues:result.candidate.issues.length,reviewIssues:result.review.issues.length,reviewInvalid:result.review.invalid,coverageMissing:result.review.coverageMissing},dateDiagnostics:dateDiagnostics(result.candidate,identity,catalogue(layout)),projection:projection.projection,progress,layout:{engine:layout.layoutEngine,limitations:layout.limitations},cost:{calls,...usageSummary(usage)},durationMs:Math.round(performance.now()-started),publicationAllowed:false};
   const comparison=buildComparison(legacy,projection.plan,result,{identity,sourceUrl:legacy.pdf});
   await store.setJSON(key,{version:2,publicationAllowed:false,plan:projection.plan,summary,comparison},{onlyIfNew:true});
   return response(204);
  }catch(e){if(attempted&&store)try{await store.setJSON(attemptKey,{status:'failed',checkedAt:now().toISOString(),code:/^v7_[a-z0-9_]{1,70}$/.test(e.message)?e.message:'stage_failed'});}catch{}console.warn('AI v7 preview failed',/^[a-z0-9_:-]{1,100}$/i.test(e.message)?e.message:'stage_failed');return response(500);}
  finally{if(locked&&store)try{await store.delete(lock);}catch{}}
 };
}
export default createV7BetaBackgroundHandler();
