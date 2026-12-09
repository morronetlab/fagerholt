import {readApprovedScan} from './scan-plan-db.mjs';
/** Support access is separate from guardian auth and the shared operations token.
 * Live access is production-only, verified email OTP and server-side admin allowlist.
 * No family session is minted. No family-table writes are possible here. */
import {weekBonus} from '../public/barn/companion-bonus-core.mjs';
import {randomUUID} from 'node:crypto';
import {validChildAccessConfig} from './child-access.mjs';
import {openAIStore,cacheKey} from './ai-runtime.mjs';
import {listQualityVersions} from './quality-operations.mjs';
import {familyWeekCalendar,DAYS} from '../public/shared/calendar.mjs';
import {scopedHomeworkItems,scopedPackingItems,childSchoolDayDetails} from '../public/barn/child-learning.mjs';
import {taskFingerprint} from '../public/shared/task-fingerprint.mjs';
import {packingFingerprint} from '../public/shared/packing-fingerprint.mjs';
import {companionLevelProgress} from '../public/barn/child-adventure-core.mjs';
import {activityOccurrences,familyActivityWeekDates} from '../public/shared/family-activities.mjs';
import {groupApplies} from '../public/shared/family-core.mjs';
import {getSchool,validGradeCode} from './schools.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS=new Set(['support','bug','qa']);
const SESSION_MS=60*60*1000;
const strong={type:'json',consistency:'strong'};
const clean=(v,n=250)=>String(v??'').trim().slice(0,n);
const fail=(status,code)=>Object.assign(Error(code),{status});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Vary':'X-Skoleuka-Support-Session'}});
export function supportRoles(env){
 const roles=Object.create(null);
 try{const raw=JSON.parse(env.SKOLEUKA_SUPPORT_ROLES||'{}');if(!raw||Array.isArray(raw)||typeof raw!=='object'||Object.keys(raw).length>20)return roles;
 for(const [id,role] of Object.entries(raw))if(UUID.test(id)){
  if(role==='admin')roles[id]='admin';
  else if(role==='disabled'||role==='support')delete roles[id];
 }
 }catch{/* malformed configuration must never grant access */}
 return roles;
}
export function liveSupportEnabled(request,context,env){
 return env.SKOLEUKA_SUPPORT_ENABLED!=='false'&&(context?.deploy?.context||env.CONTEXT)==='production'&&new URL(request.url).origin==='https://www.skoleuka.no';
}
async function supa(env,fetchImpl,path,{jwt,service=false}={}){
 const key=service?env.SUPABASE_SERVICE_ROLE_KEY:env.SUPABASE_PUBLISHABLE_KEY;
 const headers={apikey:key,Accept:'application/json'};
 if(jwt)headers.Authorization='Bearer '+jwt;
 else if(service&&!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 const r=await fetchImpl(new URL(path,env.SUPABASE_URL).href,{method:'GET',headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw fail(r.status===401||r.status===403?401:503,'backend_unavailable');
 return r.json();
}
export async function verifySupport(request,{env,fetchImpl,now}){
 const token=request.headers.get('x-skoleuka-support-session')||'';
 if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||token.length>8192)throw fail(401,'login_required');
 if(!validChildAccessConfig(env))throw fail(503,'not_configured');
 // GoTrue validates the exact JWT including its signature before we use claims.
 const user=await supa(env,fetchImpl,'/auth/v1/user',{jwt:token});
 const role=supportRoles(env)[user?.id];
 if(!UUID.test(user?.id||'')||!user.email_confirmed_at||user.is_anonymous===true||!role)throw fail(403,'no_admin_role');
 let claims;
 try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));}catch{throw fail(401,'login_required');}
 const seconds=Math.floor(now()/1000);
 if(claims.sub!==user.id||claims.role!=='authenticated'||!UUID.test(claims.session_id||'')||!Number.isFinite(claims.exp)||claims.exp<=seconds)throw fail(401,'login_required');
 // An ordinary verified Supabase session suffices for this owner-approved
 // read-only tool. No refresh token is retained by the support frontend.
 const issued=Number.isFinite(claims.iat)?claims.iat:seconds;
 if(issued>seconds+10)throw fail(401,'login_required');
 const expiresAt=Math.min(claims.exp*1000,issued*1000+SESSION_MS);
 if(expiresAt<=now())throw fail(401,'login_required');
 return {id:user.id,role,expiresAt};
}
async function auditStore(){const {getStore}=await import('@netlify/blobs');return getStore({name:'skoleuka-support-audit-v1',region:process.env.AI_BLOBS_REGION||'eu-central-1',consistency:'strong'});}
async function audit(store,actor,action,reason,target,now){
 const at=new Date(now()).toISOString(),id=randomUUID();
 const record={id,at,actor:actor.id,role:actor.role,action,reason,target:target||null};
 // Fail closed on missing audit storage. No raw search strings, names, tokens,
 // lesson text, email addresses, or child profile data are logged.
 const result=await store.setJSON('access/'+at.slice(0,10)+'/'+at+'-'+id+'.json',record,{onlyIfNew:true});
 if(result?.modified!==true)throw fail(503,'audit_unavailable');
}
const fields={
 families:'id,name,created_at',children:'id,family_id,nickname,school_id,grade,group_name,created_at',
 family_members:'family_id,user_id,role,joined_at',
 homework_progress:'child_id,task_key,completed,updated_at',
 packing_progress:'child_id,task_key,completed,updated_at',
 child_companion_profiles:'child_id,enabled,figure,name,xp,accessory,unlocked,updated_at',
 child_reward_events:'child_id,kind,task_key,xp,earned_at',
 child_device_sessions:'child_id,created_at,expires_at,revoked_at,last_seen_at,installed_at',
 child_room_items:'child_id,item_id,equipped,slot,earned_at',
 family_activities:'id,child_id,title,occurs_on,start_time,end_time,repeat_rule,repeat_until',
 family_homework_schedule:'child_id,school_year,school_week,assignments',
 child_room_layouts:'child_id,theme,revision,objects'
};
async function rows(env,fetchImpl,table,filters={},limit=101){
 if(!Object.hasOwn(fields,table))throw fail(500,'invalid_read');
 const params=new URLSearchParams({select:fields[table],limit:String(limit),...filters});
 const data=await supa(env,fetchImpl,'/rest/v1/'+table+'?'+params,{service:true});
 if(!Array.isArray(data))throw fail(503,'backend_unavailable');
 return data;
}
async function familyList(env,fetchImpl,input){
 const offset=input.offset??0;
 if(!Number.isInteger(offset)||offset<0||offset>10000||offset%20!==0)throw fail(400,'invalid_page');
 const school=clean(input.school,80),grade=clean(input.grade,4),name=clean(input.name,80);
 if(school&&!getSchool(school)||grade&&!validGradeCode(grade))throw fail(400,'invalid_filter');
 // No user-controlled PostgREST expression: reject syntax operators in name.
 if(name&&!/^[\p{L}\p{N} .'-]{2,80}$/u.test(name))throw fail(400,'invalid_filter');
 let ids=null;
 if(school||grade){
  const childFilter={...(school?{school_id:'eq.'+school}:{}),...(grade?{grade:'eq.'+grade}:{})};
  const matches=await rows(env,fetchImpl,'children',childFilter,501);
  if(matches.length>500)throw fail(400,'filter_too_broad');
  ids=[...new Set(matches.map(x=>x.family_id).filter(x=>UUID.test(x)))];
  if(!ids.length)return {families:[],offset,hasMore:false};
 }
 const list=await rows(env,fetchImpl,'families',{order:'created_at.desc,id.asc',offset:String(offset),...(ids?{id:'in.('+ids.join(',')+')'}:{}),...(name?{name:'ilike.*'+name+'*'}:{})},21);
 const page=list.slice(0,20),pageIds=page.map(x=>x.id).filter(x=>UUID.test(x));
 const children=pageIds.length?await rows(env,fetchImpl,'children',{family_id:'in.('+pageIds.join(',')+')'},501):[];
 if(children.length>500)throw fail(503,'too_many_children');
 return {families:page.map(x=>({id:x.id,name:clean(x.name),createdAt:x.created_at,children:children.filter(c=>c.family_id===x.id).map(c=>({school:c.school_id,grade:c.grade}))})),offset,hasMore:list.length>20};
}
async function cachedPlan(store,child,calendar,env){
 if(!getSchool(child.school_id)||!validGradeCode(child.grade))return null;
 const t={school:child.school_id,grade:child.grade,year:calendar.year,week:calendar.week};
 const versions=await listQualityVersions(store,t);
 for(const v of versions){
  const hash=v.id.split('/').at(-1)?.slice(0,64);
  if(!/^[0-9a-f]{64}$/.test(hash||'')||v.id!==cacheKey({...t,hash,model:env.OPENAI_MODEL||'gpt-4.1-mini'}))continue;
  const p=await store.get(v.id,strong);
  if(p?.schoolId===t.school&&p.grade===t.grade&&p.year===t.year&&p.week===t.week&&p.parser==='ai')return {plan:p,createdAt:v.createdAt};
 }
 return null;
}
export function projectChild(child,calendar,cached,{homework=[],packing=[],companion=null,rewards=[],devices=[],room=[]}={}){
 const profile={school:child.school_id,grade:child.grade,group:child.group_name||''};
 const identity={school:profile.school,grade:profile.grade,year:calendar.year,week:calendar.week};
 const h=new Map(homework.filter(x=>x.child_id===child.id).map(x=>[x.task_key,x.completed===true]));
 const p=new Map(packing.filter(x=>x.child_id===child.id).map(x=>[x.task_key,x.completed===true]));
 const cp=companion?.child_id===child.id?companion:null;
 const rewardRows=rewards.filter(x=>x.child_id===child.id);
 const result={id:child.id,nickname:clean(child.nickname,80),school:profile.school,schoolName:getSchool(profile.school)?.name||profile.school,grade:profile.grade,group:profile.group,createdAt:child.created_at,
  companion:cp?{enabled:cp.enabled,figure:cp.figure,name:clean(cp.name,32),xp:cp.xp,...companionLevelProgress(cp.xp),accessory:cp.accessory,unlocked:cp.unlocked,updatedAt:cp.updated_at}:null,
  devices:devices.filter(x=>x.child_id===child.id).map(x=>({createdAt:x.created_at,lastSeenAt:x.last_seen_at,installedAt:x.installed_at,active:!x.revoked_at&&Date.parse(x.expires_at)>Date.parse(calendar.capturedAt)})),
  rewardSummary:{events:rewardRows.length,weekXp:rewardRows.reduce((n,x)=>n+(Number.isInteger(x.xp)?x.xp:0),0)},
  room:room.filter(x=>x.child_id===child.id).map(x=>({item:x.item_id,equipped:x.equipped,slot:x.slot})),
  planStatus:cached?'cached':'unavailable',planCreatedAt:cached?.createdAt||null,homework:[],days:[],notices:[],diagnostics:null};
 if(!cached)return result;
 const plan=cached.plan,keys=new Set(),packKeys=new Set();
 result.homework=scopedHomeworkItems(plan,profile).flatMap(t=>{const key=taskFingerprint({...identity,task:t});if(keys.has(key))return [];keys.add(key);return [{text:clean(t.text,1200),subject:clean(t.subject,80),due:t.effectiveDueDay||t.dueDay||null,completed:h.get(key)===true}];});
 result.days=DAYS.map(day=>{
  const d=plan.days?.[day],details=childSchoolDayDetails(plan,profile,day);
  const items=d?.closed?[]:scopedPackingItems(plan,profile,day).map(item=>{const key=packingFingerprint({...identity,day,item});packKeys.add(key);return {label:clean(item.label),note:clean(item.note),completed:p.get(key)===true};});
  return {day,closed:d?.closed===true,packing:items,events:details.own,notes:details.notes,attendance:details.attendance};
 });
 result.notices=(plan.notices||[]).filter(x=>groupApplies(x,profile)).map(x=>clean(typeof x==='string'?x:x.text,1200));
 result.diagnostics={storedHomework:h.size,storedPacking:p.size,unmatchedCompletedHomework:[...h].filter(([k,v])=>v&&!keys.has(k)).length,unmatchedCompletedPacking:[...p].filter(([k,v])=>v&&!packKeys.has(k)).length,quality:plan.qualityReview?.status||'unverified'};
 return result;
}
async function snapshot(env,fetchImpl,storeFactory,familyId,now,appView=false){
 const family=(await rows(env,fetchImpl,'families',{id:'eq.'+familyId},1))[0];
 if(!family||family.id!==familyId)throw fail(404,'family_not_found');
 const familyFilter={family_id:'eq.'+familyId};
 const [children,members]=await Promise.all([rows(env,fetchImpl,'children',{...familyFilter,order:'created_at.asc'},21),rows(env,fetchImpl,'family_members',familyFilter,21)]);
 if(children.length>20||members.length>20)throw fail(503,'family_limit');
 const calendar={...familyWeekCalendar(new Date(now())),capturedAt:new Date(now()).toISOString()};
 const weekFilter={...familyFilter,school_year:'eq.'+calendar.year,school_week:'eq.'+calendar.week};
 const dates=familyActivityWeekDates(calendar.year,calendar.week);
 const [homework,packing,companions,rewards,devices,room,activities]=await Promise.all([
  rows(env,fetchImpl,'homework_progress',weekFilter,1001),rows(env,fetchImpl,'packing_progress',weekFilter,1001),
  rows(env,fetchImpl,'child_companion_profiles',familyFilter,21),rows(env,fetchImpl,'child_reward_events',weekFilter,1001),
  rows(env,fetchImpl,'child_device_sessions',familyFilter,201),rows(env,fetchImpl,'child_room_items',familyFilter,501),
  rows(env,fetchImpl,'family_activities',{...familyFilter,occurs_on:'lte.'+dates.end,or:'(repeat_rule.eq.weekly,occurs_on.gte.'+dates.start+')'},151)
 ]);
 if(homework.length>1000||packing.length>1000||rewards.length>1000||devices.length>200||room.length>500||activities.length>150)throw fail(503,'snapshot_limit');
 const store=await storeFactory();
 const plans=new Map(),projections=[];
 for(const child of children){
  if(child.family_id!==familyId)throw fail(503,'scope_error');
  const key=child.school_id+'|'+child.grade;
  if(!plans.has(key)){
   const scan=await readApprovedScan(env,fetchImpl,child,calendar.year,calendar.week);
   plans.set(key,scan?{plan:scan,createdAt:null}:await cachedPlan(store,child,calendar,env));
  }
  projections.push(projectChild(child,calendar,plans.get(key),{homework,packing,companion:companions.find(x=>x.child_id===child.id),rewards,devices,room}));
 }
 if(appView){
  // Optional tables may not have been migrated yet. Explicitly mark unavailable.
  const optional=async(table,filter,limit)=>{try{const result=await rows(env,fetchImpl,table,filter,limit+1);return result.length<=limit?result:null;}catch{return null;}};
  const [schedule,layouts]=await Promise.all([optional('family_homework_schedule',weekFilter,20),optional('child_room_layouts',familyFilter,80)]);
  const childIds=new Set(children.map(c=>c.id)),scoped=items=>items.filter(x=>childIds.has(x.child_id));
  const view={family:{id:family.id,name:family.name,created_at:family.created_at},
   calendar,children:children.map(c=>({id:c.id,family_id:familyId,nickname:c.nickname,school_id:c.school_id,grade:c.grade,group_name:c.group_name})),
   homework:scoped(homework),packing:scoped(packing),schedule:schedule?scoped(schedule):[],
   activities:activities.filter(x=>x.child_id===null||childIds.has(x.child_id)),
   plans:[...plans.values()].filter(Boolean).map(x=>x.plan),
   childViews:children.map(c=>{
    const cp=companions.find(x=>x.child_id===c.id),items=scoped(room).filter(x=>x.child_id===c.id).map(({item_id,equipped,slot})=>({item_id,equipped,slot}));
    const active=devices.filter(x=>x.child_id===c.id&&!x.revoked_at&&Date.parse(x.expires_at)>now());
    const row=schedule?.find(x=>x.child_id===c.id);
    return {child:{id:c.id,name:c.nickname,school:c.school_id,grade:c.grade,group:c.group_name||''},year:calendar.year,week:calendar.week,
     progress:homework.filter(x=>x.child_id===c.id).map(x=>({key:x.task_key,completed:x.completed===true})),
     packing:packing.filter(x=>x.child_id===c.id).map(x=>({key:x.task_key,completed:x.completed===true})),
     activities:activities.filter(x=>x.child_id===null||x.child_id===c.id),
     companion:cp?{exists:true,enabled:cp.enabled,figure:cp.figure,name:cp.name,xp:cp.xp,accessory:cp.accessory,unlocked:cp.unlocked}:{exists:false,enabled:false,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:0},
     bonus:{year:calendar.year,week:calendar.week,visible:weekBonus(rewards.filter(x=>x.child_id===c.id)),finale:null},
     homeworkSchedule:row?{year:calendar.year,week:calendar.week,assignments:row.assignments}:null,
     room:{year:calendar.year,week:calendar.week,items,layouts:layouts?Object.fromEntries(layouts.filter(x=>x.child_id===c.id).map(x=>[x.theme,{revision:x.revision,objects:x.objects}])):null},
     setupStatus:active.some(x=>x.installed_at)?'installed':active.length?'activated':'unknown'};
   }),
   limitations:['Kopi av synkroniserte data og lagrede ukeplaner for valgt skoleuke.','Lokale enhetsinnstillinger og private kontoopplysninger er ikke kopiert.',...(schedule===null?['Lekseplanlegging utilgjengelig i kopien.']:[]),...(layouts===null?['Lagret romplassering utilgjengelig i kopien.']:[])]};
  if(Buffer.byteLength(JSON.stringify(view))>5*1024*1024)throw fail(503,'snapshot_limit');
  return {appView:view,readOnly:true};
 }
 // Locations, responsible persons and private notes are deliberately excluded in 1.0.
 const activity=activityOccurrences(activities,calendar.year,calendar.week).filter(x=>!x.child_id||children.some(c=>c.id===x.child_id)).map(x=>({date:x.date,title:clean(x.title,120),start:x.start_time,end:x.end_time,childId:x.child_id}));
 return {family:{id:familyId,name:clean(family.name),createdAt:family.created_at,guardianCount:members.length,roles:members.map(x=>x.role)},calendar,children:projections,activities:activity,readOnly:true,limitations:['Visning basert på lagret AI-plan, ikke en ekte brukersesjon.','Lokale innstillinger, vær, animasjoner, romplassering og ikke-synkroniserte endringer kan avvike.']};
}
async function recentAudit(store,now){
 const entries=[];
 for(let i=0;i<7&&entries.length<100;i++){
  const date=new Date(now()-i*86400000).toISOString().slice(0,10);
  const p=await store.list({prefix:'access/'+date+'/',paginate:false});
  for(const item of (p.blobs||[]).sort((a,b)=>b.key.localeCompare(a.key)).slice(0,100-entries.length)){
   const v=await store.get(item.key,strong);if(v?.id)entries.push(v);
  }
 }
 return entries.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,100);
}
export function createSupportHandler({env=process.env,fetchImpl=fetch,now=Date.now,verify=verifySupport,auditFactory=auditStore,planStoreFactory=openAIStore}={}){
 return async(request,context)=>{
  // Public capability check contains no account identifiers or role information.
  if(request.method==='GET')return response({enabled:liveSupportEnabled(request,context,env)});
  if(request.method!=='POST')return response({error:'method_not_allowed'},405);
  if(!liveSupportEnabled(request,context,env))return response({error:'support_disabled'},403);
  if(request.headers.get('origin')!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'invalid_origin'},403);
  try{
   const raw=await request.text();if(raw.length>1500)throw fail(413,'request_limit');
   let input;try{input=JSON.parse(raw);}catch{throw fail(400,'invalid_request');}
   if(!input||!['status','list','snapshot','app-view','audit'].includes(input.action))throw fail(400,'invalid_action');
   const actor=await verify(request,{env,fetchImpl,now});
   if(actor.role!=='admin')throw fail(403,'admin_required');
   if(actor.expiresAt<=now())throw fail(401,'login_required');
   if(input.action==='status')return response({role:actor.role,expiresAt:actor.expiresAt});
   const reason=input.reason??'qa';
   if(!REASONS.has(reason))throw fail(400,'reason_required');
   const target=['snapshot','app-view'].includes(input.action)?input.familyId:null;
   if(['snapshot','app-view'].includes(input.action)&&!UUID.test(target||''))throw fail(400,'invalid_family');
   const log=await auditFactory();await audit(log,actor,input.action,reason,target,now);
   let result;
   if(input.action==='list')result=await familyList(env,fetchImpl,input);
   else if(['snapshot','app-view'].includes(input.action))result=await snapshot(env,fetchImpl,planStoreFactory,target,now,input.action==='app-view');
   else result={entries:await recentAudit(log,now)};
   if(actor.expiresAt<=now())throw fail(401,'login_required');
   return response({...result,expiresAt:actor.expiresAt});
  }catch(e){return response({error:e.status?e.message:'support_unavailable'},e.status||503);}
 };
}
