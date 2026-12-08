/** Isolated preview and explicitly enabled single production shadow pilot.
 * No mode of this module publishes a plan or writes to legacy cache. */
import {createHash} from 'node:crypto';
import {getSchool,validGradeCode} from './schools.mjs';
import {cacheKey} from './ai-runtime.mjs';
import {listQualityVersions} from './quality-operations.mjs';
export const PROD_PILOT=Object.freeze({school:'fagerholt',grade:'3',year:2026,week:50});
const modes=new Set(['legacy','shadow-mini','shadow-adaptive']);
export function betaConfig(request,env=process.env,runtimeContext){
 const mode=modes.has(env.SKOLEUKA_V7_BETA_MODE)?env.SKOLEUKA_V7_BETA_MODE:'legacy';
 const deploy=String(runtimeContext?.deploy?.id||env.DEPLOY_ID||'');
 const context=runtimeContext?.deploy?.context||env.CONTEXT;
 const host=new URL(request.url).hostname;
 const site=String(runtimeContext?.site?.name||env.SITE_NAME||'');
 const preview= ['deploy-preview','branch-deploy'].includes(context)&&/^[a-z0-9-]+$/i.test(site)&&/^[a-zA-Z0-9_-]{8,100}$/.test(deploy)&&(host===deploy+'--'+site+'.netlify.app'||/^deploy-preview-\d+--/.test(host)&&host.endsWith('--'+site+'.netlify.app')||context==='branch-deploy'&&host.endsWith('--'+site+'.netlify.app'))&&host!==site+'.netlify.app'&&host!=='www.skoleuka.no';
 const production=context==='production'&&host==='www.skoleuka.no';
 const productionEnabled=production&&env.SKOLEUKA_V7_PROD_SHADOW_ENABLED==='true';
 const targets=preview?betaTargets(env):[];
 return {mode:productionEnabled?'shadow-mini':preview?mode:'legacy',preview,production,deploy:preview?deploy:null,targets,paidAllowed:productionEnabled?!!(env.V70_BETA_API_KEY||env.OPENAI_API_KEY):preview&&mode!=='legacy'&&env.SKOLEUKA_V7_BETA_ALLOW_PAID==='true'&&!!env.V70_BETA_API_KEY&&targets.length>0};
}
export function sameProductionPilot(identity){
 return Object.entries(PROD_PILOT).every(([k,v])=>identity?.[k]===v);
}
export async function resolveProductionPilot(store,env){
 // Only a current-schema, exact configured-model cached plan may be selected.
 // Never invoke the public plan API or generate a missing legacy entry.
 const rows=await listQualityVersions(store,PROD_PILOT);
 const model=env.OPENAI_MODEL||'gpt-4.1-mini';
 for(const row of rows){
  const hash=row.id.split('/').at(-1)?.slice(0,64);
  if(!/^[a-f0-9]{64}$/.test(hash||''))continue;
  const identity={...PROD_PILOT,hash};
  if(row.id===cacheKey({...identity,model}))return identity;
 }
 return null;
}
export function betaCredential(cfg,env){
 return cfg.production?(env.V70_BETA_API_KEY||env.OPENAI_API_KEY):env.V70_BETA_API_KEY;
}
export function betaIdentity(x){
 if(!x||typeof x!=='object'||!getSchool(x.school)||!validGradeCode(String(x.grade))||!Number.isInteger(x.year)||x.year<2020||x.year>2100||!Number.isInteger(x.week)||x.week<1||x.week>53||!/^[a-f0-9]{64}$/.test(x.hash))throw Error('v7_invalid_identity');
 return {school:x.school,grade:String(x.grade),year:x.year,week:x.week,hash:x.hash};
}
export function betaTargets(env){
 try{
  const input=String(env.SKOLEUKA_V7_BETA_TARGETS||'[]');
  if(input.length>5000)return [];
  const rows=JSON.parse(input);
  if(!Array.isArray(rows)||rows.length<1||rows.length>5)return [];
  const targets=rows.map(betaIdentity);
  if(new Set(targets.map(x=>JSON.stringify(x))).size!==targets.length)return [];
  return targets;
 }catch{return [];}
}
export function betaTargetAllowed(cfg,identity){
 return cfg.paidAllowed&&(cfg.production?sameProductionPilot(identity):cfg.targets.some(x=>JSON.stringify(x)===JSON.stringify(identity)));
}
export const betaAttemptKey=(cfg,identity)=>cfg.production?betaPrefix(cfg)+'pilot-once/'+PROD_PILOT.school+'/'+PROD_PILOT.grade+'/'+PROD_PILOT.year+'-'+PROD_PILOT.week+'.attempt':betaKey(cfg,identity)+'.attempt';
export async function betaTargetStatuses(store,cfg){
 const rows=[];
 for(const identity of cfg.targets||[]){
  const saved=await store.get(betaKey(cfg,identity),{type:'json',consistency:'strong'});
  const attempt=await store.get(betaAttemptKey(cfg,identity),{type:'json',consistency:'strong'});
  rows.push({identity,status:saved?.comparison?'completed':attempt?.status==='failed'?'failed':attempt?'started':'not_started',failureCode:attempt?.status==='failed'?attempt.code||'stage_failed':null});
 }
 return rows;
}
export function betaPrefix(cfg){
 if(cfg.production)return 'v7-beta-v2/production-shadow/';
 if(!cfg.preview||!cfg.deploy)throw Error('v7_preview_only');
 return 'v7-beta-v1/'+cfg.deploy+'/';
}
export function betaKey(cfg,identity){
 const x=betaIdentity(identity);
 return betaPrefix(cfg)+cfg.mode+'/'+x.school+'/'+x.grade+'/'+x.year+'-'+x.week+'/'+x.hash+'.json';
}
export async function betaStore(){
 const {getStore}=await import('@netlify/blobs');
 return getStore({name:'ukeplan-ai-v7-beta-isolated',region:process.env.AI_BLOBS_REGION||'eu-central-1',consistency:'strong'});
}
export function safeBetaPdf(url,hosts){
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.includes(u.hostname)&&/\.pdf$/i.test(u.pathname);}catch{return false;}
}
export async function fetchBetaPdf(url,hash,{fetchImpl=fetch,hosts}){
 const max=14*1024*1024;
 for(let i=0;i<4;i++){
  if(!safeBetaPdf(url,hosts))throw Error('v7_untrusted_pdf');
  const r=await fetchImpl(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});
  if([301,302,303,307,308].includes(r.status)){const l=r.headers.get('location');await r.body?.cancel();if(!l)throw Error('v7_redirect_missing');url=new URL(l,url).href;continue;}
  if(!r.ok||!r.body||Number(r.headers.get('content-length')||0)>max){await r.body?.cancel();throw Error('v7_download_failed');}
  const reader=r.body.getReader(),chunks=[];let n=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max)throw Error('v7_pdf_too_large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=Buffer.concat(chunks);
  if(bytes.subarray(0,4).toString()!=='%PDF'||createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('v7_pdf_hash_mismatch');
  return bytes;
 }
 throw Error('v7_redirect_limit');
}
export async function listBetaSummaries(store,cfg){
 if(!cfg.preview&&!cfg.production)return [];
 const prefix=betaPrefix(cfg)+cfg.mode+'/',out=[];
 // Bounded, no raw source text or candidate facts in the dashboard.
 const page=await store.list({prefix,paginate:false});
 for(const item of (page.blobs||[]).filter(x=>x.key.endsWith('.json')&&!x.key.includes('/locks/')).slice(0,50)){
  const r=await store.get(item.key,{type:'json',consistency:'strong'});
  if(r?.summary&&r?.publicationAllowed===false)out.push(r.summary);
 }
 return out;
}
