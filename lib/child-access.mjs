import {scanScope,scanFilters,uuid as validScanId} from './scan-plan-core.mjs';
import {scanRows,scanObjects,readApprovedScan} from './scan-plan-db.mjs';
import {ROOM_CATALOG,roomWeek,weeklyRoomItems,roomScopeUsable,confirmedFreeCalendar} from '../public/barn/room-rewards-core.mjs';
import {ROOM_THEMES,validateRoomLayout} from '../public/barn/room-layout.mjs';
import {normalizeCompanionName} from '../public/barn/child-adventure-core.mjs';
/** Parent-controlled pairing of one child to one read-only device.
 * Parent auth is checked against GoTrue and existing children RLS. All device
 * capabilities are 256-bit secrets stored ONLY as SHA-256 hashes in Supabase.
 * No service-role key ever crosses this API boundary.
 */
import {randomBytes,createHash} from 'node:crypto';
import qrcode from 'qrcode-generator';
import {familyActivityWeekDates} from '../public/shared/family-activities.mjs';
import {dayDate,schoolCalendar} from '../public/shared/calendar.mjs';
import {scopedHomeworkItems} from '../public/barn/child-learning.mjs';
import {taskFingerprint} from '../public/shared/task-fingerprint.mjs';
import {cleanAssignments} from '../public/shared/family-homework-schedule.mjs';
import {scopedPackingItems} from '../public/barn/child-learning.mjs';
import {packingFingerprint} from '../public/shared/packing-fingerprint.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
import {validFigure} from '../public/barn/companion-characters.mjs';
import {verifyQuizMission,weekBonus} from '../public/barn/companion-bonus-core.mjs';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu;
const HEX=/^[a-f0-9]{64}$/u;
const PROGRESS_KEY=/^[a-f0-9]{16}$/u;
const INSTALL_COOKIE='__Secure-skoleuka-child-install';
export const INSTALL_TRANSFER_SECONDS=24*60*60;
// iPadOS 17.2+ copies cookies (not localStorage) into new home-screen web apps.
// Only the restore-install endpoint accepts this temporary HttpOnly cookie.
const transferCookie=(value,remove=false)=>
 INSTALL_COOKIE+'='+(remove?'':value)+'; Path=/api/child-access; Secure; HttpOnly; SameSite=Strict; Max-Age='+
 (remove?'0':INSTALL_TRANSFER_SECONDS);
const transferToken=request=>{
 const items=(request.headers.get('cookie')||'').split(';').map(s=>s.trim());
 const item=items.find(s=>s.startsWith(INSTALL_COOKIE+'='));
 const token=item?.slice(INSTALL_COOKIE.length+1)||'';
 return HEX.test(token)?token:null;
};
const fail=(status,error)=>reply(status,{error});
const reply=(status,data,{cookie=null}={})=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private',
 'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
 'X-Robots-Tag':'noindex, nofollow','Vary':'Authorization, Cookie',
 ...(cookie?{'Set-Cookie':cookie}:{})
}});
const sha256=s=>createHash('sha256').update(s).digest('hex');
const nowIso=now=>now().toISOString();
const after=(now,ms)=>new Date(now().getTime()+ms).toISOString();
export const PAIRING_VALID_MS=10*60_000;
export const DEVICE_VALID_MS=180*86400_000;
export const validChildAccessConfig=env=>{
 try{
  const url=new URL(env.SUPABASE_URL),secret=env.SUPABASE_SERVICE_ROLE_KEY,pub=env.SUPABASE_PUBLISHABLE_KEY;
  return url.protocol==='https:'&&/^[a-z0-9-]+\.supabase\.co$/u.test(url.hostname)
   &&secret?.length>=32&&pub?.length>=20&&
   (secret.startsWith('sb_secret_')||secret.startsWith('eyJ'))&&
   (pub.startsWith('sb_publishable_')||pub.startsWith('eyJ'));
 }catch{return false;}
};
function validatedOrigin(request){
 const url=new URL(request.url),host=url.hostname;
 const trusted=host==='skoleuka.no'||host==='www.skoleuka.no'||host==='ukeplanen.netlify.app'
  ||/^deploy-preview-\d+--ukeplanen\.netlify\.app$/u.test(host)
  ||(host==='localhost'&&url.protocol==='http:');
 return trusted&&(url.protocol==='https:'||host==='localhost')&&
  (!request.headers.get('Origin')||request.headers.get('Origin')===url.origin);
}
async function bodyJSON(request){
 const data=await request.text();
 if(data.length>6000)throw Error('too-large');
 return JSON.parse(data||'{}');
}
async function supa(fetchImpl,env,path,{method='GET',body=null,service=false,jwt=null,prefer=null}={}){
 const base=env.SUPABASE_URL.replace(/\/$/u,'');
 const key=service?env.SUPABASE_SERVICE_ROLE_KEY:env.SUPABASE_PUBLISHABLE_KEY;
 const headers={apikey:key,Accept:'application/json'};
 if(service&&!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 if(jwt)headers.Authorization='Bearer '+jwt;
 if(prefer)headers.Prefer=prefer;
 if(body!==null)headers['Content-Type']='application/json';
 const res=await fetchImpl(base+path,{method,headers,body:body===null?undefined:JSON.stringify(body),
  signal:AbortSignal.timeout(8000),cache:'no-store'});
 if(!res.ok){
  // Keep secrets and full query strings out of logs. Status and endpoint
  // allow production troubleshooting without revealing pairing tokens.
  const endpoint=path.split('?')[0];
  console.error('[Skoleuka barnetilgang] Supabase request failed',{
   endpoint,status:res.status
  });
  throw Object.assign(Error('database'),{status:res.status});
 }
 const text=await res.text();
 return text?JSON.parse(text):[];
}
const rest=(fetchImpl,env,table,query,options={})=>
 supa(fetchImpl,env,'/rest/v1/'+table+query,{service:true,...options});
export async function parentOwnsChild(request,fetchImpl,env,childId){
 if(!UUID.test(childId))return null;
 const bearer=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]{20,4096})$/u)?.[1];
 if(!bearer)return null;
 let user;
 try{user=await supa(fetchImpl,env,'/auth/v1/user',{jwt:bearer});}
 catch(error){
  // Supabase Auth returns 403 with session_not_found for a revoked
  // or otherwise missing parent session. This is not a database failure.
  if(error.status===401||error.status===403)
   throw Object.assign(Error('guardian_session_invalid'),{status:401});
  throw error;
 }
 if(!UUID.test(user?.id)||!user.email_confirmed_at||user.is_anonymous===true)return null;
 // Existing RLS: only a member/guardian sees this child. The service key
 // is deliberately NOT used to authorize the parent.
 const query='?select=id,family_id,nickname,school_id,grade,group_name&id=eq.'+
  encodeURIComponent(childId)+'&limit=1';
 const response=await supa(fetchImpl,env,'/rest/v1/children'+query,{jwt:bearer});
 return response?.[0]&&{...response[0],userId:user.id};
}
function makeSvg(url){
 const qr=qrcode(0,'M');qr.addData(url);qr.make();
 return 'data:image/svg+xml;base64,'+Buffer.from(qr.createSvgTag({cellSize:5,margin:4}),'utf8')
  .toString('base64');
}
const childColumns='id,family_id,nickname,school_id,grade,group_name';
const uuidParam=s=>encodeURIComponent(s);
/** A child device can affect only the last/current/next school-week window.
 * This is independent of client-supplied date, family, child or identity. */
function permittedProgressWeek(year,week,now){
 if(!Number.isInteger(year)||year<2020||year>2100||
    !Number.isInteger(week)||week<1||week>53)return false;
 const monday=dayDate(year,week,0);
 if(typeof monday!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(monday))return false;
 const diff=(Date.parse(monday+'T12:00:00Z')-now().getTime())/86400000;
 return diff>=-15&&diff<=9;
}
/** Fail closed: progress writes must reference actual current/next-week homework
 * for this exact child's school, grade and group. The plan is fetched using
 * fixed server-owned parameters; no client-supplied plan or group is trusted.
 */
async function privateScan(request,env,fetchImpl,child,year,week){
 // No access to production family scans from preview deployments.
 if(new URL(request.url).origin!=='https://www.skoleuka.no')return null;
 return readApprovedScan(env,fetchImpl,child,year,week);
}
async function scanOrOfficialPlan(request,env,fetchImpl,child,year,week,url){
 const plan=await privateScan(request,env,fetchImpl,child,year,week);
 if(plan)return plan;
 const response=await fetchImpl(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw Error('Plan unavailable');
 return response.json();
}
async function verifiedHomeworkKey(request,fetchImpl,env,now,child,year,week,key){
 const today=schoolCalendar(now(),'Europe/Oslo');
 const following=schoolCalendar(new Date(now().getTime()+7*86400_000),'Europe/Oslo');
 const isCurrent=year===today.year&&week===today.week;
 const isNext=year===following.year&&week===following.week;
 if(!isCurrent&&!isNext)return {status:400};
 const source=new URL('/api/plan',request.url);
 source.searchParams.set('school',child.school_id);
 source.searchParams.set('grade',String(child.grade));
 if(isNext)source.searchParams.set('nextWeek','1');
 let plan;
 try{
  plan=await scanOrOfficialPlan(request,env,fetchImpl,child,year,week,source);
 }catch{return {status:503};}
 if(!plan||plan.year!==year||plan.week!==week||
    plan.grade!==String(child.grade)||
    (plan.schoolId&&plan.schoolId!==child.school_id)||
    !Array.isArray(plan.homework)||plan.parsedFromPdf===false||
    ['processing','failed'].includes(plan.aiStatus)||
    ['error','unavailable','unpublished','unreadable'].includes(plan.status))
  return {status:503};
 const allowed=scopedHomeworkItems(plan,{group:child.group_name||'',school:child.school_id,
  grade:String(child.grade)});
 const match=allowed.some(task=>taskFingerprint({school:child.school_id,
  grade:String(child.grade),year,week,task})===key);
 return {status:match?200:403};
}
async function childDeviceContext(request,fetchImpl,env,now,overrideToken=null){
 const token=overrideToken||request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/u)?.[1];
 if(!token)return null;
 const sessions=await rest(fetchImpl,env,'child_device_sessions',
  '?select=id,family_id,child_id,expires_at&secret_hash=eq.'+sha256(token)+
  '&revoked_at=is.null&expires_at=gt.'+uuidParam(nowIso(now))+'&limit=1');
 if(sessions.length!==1)return null;
 const s=sessions[0];
 const found=await rest(fetchImpl,env,'children','?select='+childColumns+
  '&id=eq.'+uuidParam(s.child_id)+'&family_id=eq.'+uuidParam(s.family_id)+'&limit=1');
 if(found.length!==1)return null;
 return {s,child:found[0]};
}
// Optional until migration is deployed: never block ordinary school data.
async function companionSnapshot(fetchImpl,env,p){
 try{
  const rows=await rest(fetchImpl,env,'child_companion_profiles','?select=enabled,figure,accessory,unlocked,xp,name&child_id=eq.'+
   uuidParam(p.id)+'&family_id=eq.'+uuidParam(p.family_id)+'&limit=1');
  return rows.length?{exists:true,...rows[0]}:{exists:false,enabled:false,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:0};
 }catch{return null;}
}
async function rewardScope(request,fetchImpl,env,now,p,year,week){
 const current=schoolCalendar(now(),'Europe/Oslo');
 const next=schoolCalendar(new Date(now().getTime()+7*86400_000),'Europe/Oslo');
 if(!(year===current.year&&week===current.week)&&!(year===next.year&&week===next.week))return null;
 const url=new URL('/api/plan',request.url);
 url.searchParams.set('school',p.school_id);url.searchParams.set('grade',String(p.grade));
 if(year!==current.year||week!==current.week)url.searchParams.set('nextWeek','1');
 try{
  const plan=await scanOrOfficialPlan(request,env,fetchImpl,p,year,week,url);
  if(plan?.year!==year||plan.week!==week||plan.grade!==String(p.grade)||
   (plan.schoolId&&plan.schoolId!==p.school_id)||!['ok','partial','ready'].includes(plan.status)||
   plan.parsedFromPdf===false||['processing','failed'].includes(plan.aiStatus))return null;
  const profile={school:p.school_id,grade:String(p.grade),group:p.group_name||''};
  const homework=[...new Set(scopedHomeworkItems(plan,profile).map(task=>taskFingerprint({school:profile.school,grade:profile.grade,year,week,task})))];
  const packing=[...new Set(DAYS.filter(day=>!plan.days?.[day]?.closed).flatMap(day=>scopedPackingItems(plan,profile,day)
   .map(item=>packingFingerprint({school:profile.school,grade:profile.grade,year,week,day,item}))))];
  if(homework.length>120||packing.length>120)return null;
  return {homework,packing,plan,profile};
 }catch{return null;}
}
async function namedResult(fetchImpl,env,p,result){const snapshot=await companionSnapshot(fetchImpl,env,p);return snapshot?.exists&&Number.isSafeInteger(snapshot.xp)&&snapshot.xp>=result.xp?snapshot:result;}
async function finaleScopeReady(fetchImpl,env,p,year,week,scope){
 if(!scope||!scope.homework.length&&!scope.packing.length)return false;
 const base='?select=task_key,completed&family_id=eq.'+uuidParam(p.family_id)+'&child_id=eq.'+uuidParam(p.id)+'&school_year=eq.'+year+'&school_week=eq.'+week+'&limit=120';
 const [homework,packing]=await Promise.all([rest(fetchImpl,env,'homework_progress',base),rest(fetchImpl,env,'packing_progress',base)]);
 const completed=rows=>new Set(rows.filter(r=>r.completed===true).map(r=>r.task_key));
 const h=completed(homework),b=completed(packing);return scope.homework.every(k=>h.has(k))&&scope.packing.every(k=>b.has(k));
}
async function bonusSnapshot(fetchImpl,env,p,year,week,now,request){
 const current=schoolCalendar(now(),'Europe/Oslo');
 const read=async(y,w)=>weekBonus(await rest(fetchImpl,env,'child_reward_events','?select=kind,task_key,xp&child_id=eq.'+
  uuidParam(p.id)+'&family_id=eq.'+uuidParam(p.family_id)+'&school_year=eq.'+y+'&school_week=eq.'+w+'&limit=300'));
 try{
  const visible=await read(year,week);
  const finaleOpen=current.weekday===4;
  const finale=finaleOpen?(year===current.year&&week===current.week?visible:await read(current.year,current.week)):null;
  const ready=finale&&request&&(year!==current.year||week!==current.week)?await finaleScopeReady(fetchImpl,env,p,current.year,current.week,await rewardScope(request,fetchImpl,env,now,p,current.year,current.week)):false;
  return {year,week,visible,finale:finale?{year:current.year,week:current.week,...finale,ready}:null};
 }catch{return null;}
}
async function roomItems(fetchImpl,env,p){
 return rest(fetchImpl,env,'child_room_items','?select=item_id,equipped,slot,earned_at&child_id=eq.'+uuidParam(p.id)+'&family_id=eq.'+uuidParam(p.family_id)+'&order=earned_at.asc,item_id.asc&limit=110');
}
async function roomLayouts(fetchImpl,env,p,items){
 try{
  const rows=await rest(fetchImpl,env,'child_room_layouts','?select=theme,revision,objects&child_id=eq.'+uuidParam(p.id)+'&family_id=eq.'+uuidParam(p.family_id)+'&limit=4');
  if(!Array.isArray(rows))return null;
  const layouts={};
  for(const row of rows){
   const objects=validateRoomLayout(row.objects,items);
   if(!ROOM_THEMES.includes(row.theme)||!Number.isSafeInteger(row.revision)||row.revision<1||!objects)return null;
   layouts[row.theme]={revision:row.revision,objects};
  }
  return layouts;
 }catch{return null;}
}
async function claimRoomWeek(fetchImpl,env,p,s,current,scope){
 const result=await supa(fetchImpl,env,'/rest/v1/rpc/claim_child_room_week',{method:'POST',service:true,body:{p_child:p.id,p_family:s.family_id,p_device:s.id,p_year:current.year,p_week:current.week,p_homework:scope.homework,p_packing:scope.packing,p_verified_empty:scope.verifiedEmpty}});
 return {year:current.year,week:current.week,weekly:weeklyRoomItems(current.year,current.week),...result,layouts:await roomLayouts(fetchImpl,env,p,result.items||[])};
}
async function roomVerifiedScope(request,fetchImpl,env,now,p,current){
 const scope=await rewardScope(request,fetchImpl,env,now,p,current.year,current.week);
 if(roomScopeUsable(scope))return {homework:scope.homework,packing:scope.packing,verifiedEmpty:scope.homework.length+scope.packing.length===0};
 // Only confirmed full-week school closures qualify if there is no complete plan.
 const url=new URL('/api/school-calendar',request.url);
 url.searchParams.set('school',p.school_id);url.searchParams.set('year',String(current.year));url.searchParams.set('week',String(current.week));
 try{
  const response=await fetchImpl(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(response.ok&&confirmedFreeCalendar(await response.json(),p.school_id,current.year,current.week,DAYS.map((_,i)=>dayDate(current.year,current.week,i))))return {homework:[],packing:[],verifiedEmpty:true};
 }catch{}
 return null;
}
export function createChildAccessHandler({env=process.env,fetchImpl=fetch,now=()=>new Date(),secret=()=>randomBytes(32).toString('hex')}={}){
 return async request=>{
  if(!validatedOrigin(request))return fail(403,'Ugyldig forespørsel.');
  if(!validChildAccessConfig(env))return fail(503,'Barnetilgang er ikke konfigurert.');
  try{
   const url=new URL(request.url),action=request.method==='GET'?
    url.searchParams.get('action'):null;
   const input=request.method==='POST'?await bodyJSON(request):{};
   const op=action||input.action;
   if(op==='scan-original'&&request.method==='GET'){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Tilgangen er utløpt.');
    const {child:p}=context,year=Number(url.searchParams.get('year')),week=Number(url.searchParams.get('week')),index=Number(url.searchParams.get('index')),id=url.searchParams.get('scanId');
    if(!validScanId(id)||!Number.isInteger(index)||index<0||index>3||!permittedProgressWeek(year,week,now))return fail(400,'Ugyldig dokument.');
    const approved=await privateScan(request,env,fetchImpl,p,year,week);
    if(!approved||approved.scanId!==id||index>=approved.scanFileCount)return fail(404,'Dokumentet finnes ikke.');
    const row=(await scanRows(env,fetchImpl,'select=id,family_id,source_files&'+scanFilters(scanScope(p,year,week))+'&id=eq.'+id+'&status=eq.approved&limit=1'))[0];
    if(!row?.source_files?.[index])return fail(404,'Dokumentet finnes ikke.');
    const file=await scanObjects(env,fetchImpl,row,index,{binary:true});
    return new Response(await file.arrayBuffer(),{headers:{'Cache-Control':'private, no-store','Content-Type':row.source_files[index].mime,'Content-Disposition':'attachment; filename="ukeplan-'+(index+1)+(row.source_files[index].mime==='application/pdf'?'.pdf':'.jpg')+'"','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
   }
   if(op==='create'&&request.method==='POST'){
    const child=await parentOwnsChild(request,fetchImpl,env,input.childId);
    if(!child)return fail(403,'Logg inn som foresatt for å dele barnets ukeplan.');
    const active=await rest(fetchImpl,env,'child_pairings','?select=id&child_id=eq.'+
     uuidParam(child.id)+'&redeemed_at=is.null&expires_at=gt.'+uuidParam(nowIso(now))+
     '&limit=10');
    if(active.length>=5)return fail(429,'For mange aktive QR-koder. Prøv igjen når en kode utløper.');
    const token=secret(),hash=sha256(token);
    await rest(fetchImpl,env,'child_pairings','',{method:'POST',body:{
     family_id:child.family_id,child_id:child.id,token_hash:hash,created_by:child.userId,
     expires_at:after(now,PAIRING_VALID_MS)
    },prefer:'return=minimal'});
    const link=url.origin+'/barn/?pair='+token;
    return reply(201,{link,qr:makeSvg(link),expiresAt:after(now,PAIRING_VALID_MS),childName:child.nickname});
   }
   if(op==='redeem'&&request.method==='POST'){
    const token=input.token;
    if(typeof token!=='string'||!HEX.test(token))return fail(400,'Ugyldig QR-kode.');
    // Compare-and-swap: first scan wins. A used code cannot create another device.
    const pair=await rest(fetchImpl,env,'child_pairings','?select=id,family_id,child_id'+
     '&token_hash=eq.'+sha256(token)+'&redeemed_at=is.null&expires_at=gt.'+
     uuidParam(nowIso(now))+'&limit=1',{method:'PATCH',body:{redeemed_at:nowIso(now)},
      prefer:'return=representation'});
    if(pair.length!==1)return fail(410,'QR-koden er brukt eller utløpt. Be en foresatt lage en ny.');
    const p=pair[0];
    const existing=await rest(fetchImpl,env,'child_device_sessions','?select=id&child_id=eq.'+
     uuidParam(p.child_id)+'&revoked_at=is.null&expires_at=gt.'+uuidParam(nowIso(now))+
     '&limit=8');
    if(existing.length>=6)return fail(429,'For mange aktive enheter. Be en foresatt fjerne en gammel.');
    const deviceToken=secret();
    await rest(fetchImpl,env,'child_device_sessions','',{method:'POST',body:{
     family_id:p.family_id,child_id:p.child_id,secret_hash:sha256(deviceToken),
     expires_at:after(now,DEVICE_VALID_MS)
    },prefer:'return=minimal'});
    // Temporary transfer cookie: the browser retains its localStorage token,
    // while iPadOS can copy this cookie to the separately installed app.
    return reply(201,{session:deviceToken,expiresAt:after(now,DEVICE_VALID_MS)},
     {cookie:transferCookie(deviceToken)});
   }
   if(op==='restore-install'&&request.method==='POST'){
    const token=transferToken(request),clear=transferCookie('',true);
    if(!token)return reply(401,{error:'Ingen overførbar barnetilgang.'},{cookie:clear});
    // Never accept a stale or revoked device merely because a browser copied
    // its cookie. Expiry and revocation are checked against Supabase.
    const context=await childDeviceContext(request,fetchImpl,env,now,token);
    if(!context)return reply(401,{error:'Barnetilgangen er utløpt eller fjernet.'},{cookie:clear});
    return reply(200,{session:token,expiresAt:context.s.expires_at},{cookie:clear});
   }
   // A scanned QR is a device activation, not a PWA install.
   // Only the child's active bearer capability can mark installation.
   if(op==='mark-installed'&&request.method==='POST'){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Enhetens tilgang er utløpt eller fjernet.');
    await rest(fetchImpl,env,'child_device_sessions',
     '?id=eq.'+uuidParam(context.s.id)+'&child_id=eq.'+uuidParam(context.child.id)+
     '&installed_at=is.null',
     {method:'PATCH',body:{installed_at:nowIso(now)},prefer:'return=minimal'});
    return reply(200,{installed:true});
   }
   // A child may revoke only their own current bearer session, never others.
   if(op==='self-revoke'&&request.method==='POST'){
    const deviceToken=request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/u)?.[1];
    if(!deviceToken)return fail(401,'Enhetens tilgang er ikke gyldig.');
    const matched=await rest(fetchImpl,env,'child_device_sessions',
     '?select=id&secret_hash=eq.'+sha256(deviceToken)+'&revoked_at=is.null'+
     '&expires_at=gt.'+uuidParam(nowIso(now))+'&limit=1',{
      method:'PATCH',body:{revoked_at:nowIso(now)},prefer:'return=representation'
     });
    if(matched.length!==1)return fail(401,'Enhetens tilgang er allerede avsluttet.');
    return reply(200,{revoked:true});
   }
   if((op==='room-state'||op==='guardian-room-preview')&&request.method==='GET'){
    const preview=op==='guardian-room-preview';
    const p=preview?await parentOwnsChild(request,fetchImpl,env,url.searchParams.get('childId')):(await childDeviceContext(request,fetchImpl,env,now))?.child;
    if(!p)return fail(preview?403:401,'Ingen tilgang til rommet.');
    const current=roomWeek(now());
    const items=await roomItems(fetchImpl,env,p);
    return reply(200,{year:current.year,week:current.week,weekly:weeklyRoomItems(current.year,current.week),items,layouts:await roomLayouts(fetchImpl,env,p,items)});
   }
   if(op==='room-layout'&&request.method==='POST'){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Enhetens tilgang er utløpt.');
    const {s,child:p}=context;
    if(!ROOM_THEMES.includes(input.theme)||!Number.isSafeInteger(input.revision)||input.revision<0)return fail(400,'Ugyldig romvalg.');
    const items=await roomItems(fetchImpl,env,p);
    const objects=validateRoomLayout(input.objects,items);
    if(!objects)return fail(400,'Ugyldig plassering eller skatt.');
    const layouts=await roomLayouts(fetchImpl,env,p,items);
    if(!layouts)return fail(503,'Innredningen er midlertidig utilgjengelig.');
    if((layouts[input.theme]?.revision||0)!==input.revision)return fail(409,'Rommet er endret på en annen enhet. Oppdater og prøv igjen.');
    const saved=await supa(fetchImpl,env,'/rest/v1/rpc/save_child_room_layout',{method:'POST',service:true,body:{p_child:p.id,p_family:s.family_id,p_device:s.id,p_theme:input.theme,p_revision:input.revision,p_objects:objects}});
    const current=roomWeek(now());
    return reply(200,{year:current.year,week:current.week,items,layouts:{...layouts,[input.theme]:saved}});
   }
   if((op==='room-claim'||op==='room-equip')&&request.method==='POST'){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Enhetens tilgang er utløpt.');
    const {s,child:p}=context;
    // Client cannot select a week, a task list, or an unlock threshold.
    if(op==='room-equip'){
     if(typeof input.item!=='string'||!ROOM_CATALOG.some(i=>i.id===input.item)||typeof input.equipped!=='boolean')return fail(400,'Ugyldig romvalg.');
     const owned=await roomItems(fetchImpl,env,p);
     if(!owned.some(i=>i.item_id===input.item))return fail(403,'Gjenstanden er ikke samlet ennå.');
     const items=await supa(fetchImpl,env,'/rest/v1/rpc/equip_child_room_item',{method:'POST',service:true,body:{p_child:p.id,p_family:s.family_id,p_device:s.id,p_item:input.item,p_equipped:input.equipped}});
     return reply(200,{items,layouts:await roomLayouts(fetchImpl,env,p,items)});
    }
    const current=roomWeek(now());
    if(!weeklyRoomItems(current.year,current.week).length)return fail(409,'Ingen ny kolleksjon denne uka.');
    const scope=await roomVerifiedScope(request,fetchImpl,env,now,p,current);
    if(!scope)return fail(409,'Ukeplanen er ikke bekreftet ennå.');
    // Prevent a request spanning Monday from claiming the expired week.
    const latest=roomWeek(now());if(latest.year!==current.year||latest.week!==current.week)return fail(409,'Ny skoleuke. Prøv igjen.');
    return reply(200,await claimRoomWeek(fetchImpl,env,p,s,current,scope));
   }
   if(op==='companion-bonus'&&request.method==='POST'){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Enhetens tilgang er utløpt.');
    const {s,child:p}=context;
    if(!permittedProgressWeek(input.year,input.week,now)||!['en','nb','finale'].includes(input.bonus))return fail(400,'Ugyldig oppdrag.');
    let finaleScope=null;
    if(input.bonus==='finale'){
     const current=schoolCalendar(now(),'Europe/Oslo');
     if(current.weekday!==4||input.year!==current.year||input.week!==current.week)return fail(400,'Ukefinalen åpner fredag.');
     finaleScope=await rewardScope(request,fetchImpl,env,now,p,input.year,input.week);
     if(!await finaleScopeReady(fetchImpl,env,p,input.year,input.week,finaleScope))return fail(400,'Fullfør alle ukens oppdrag først.');
    }else{
     const scope=await rewardScope(request,fetchImpl,env,now,p,input.year,input.week);
     if(!scope)return fail(503,'Ukeplanen er ikke tilgjengelig. Prøv igjen.');
     if(!verifyQuizMission(scope.plan,scope.profile,input.bonus,input.revision,input.answers))return fail(400,'Fullfør alle quizoppgavene på nytt.');
    }
    const result=await supa(fetchImpl,env,finaleScope?'/rest/v1/rpc/claim_completed_child_finale':'/rest/v1/rpc/claim_child_companion_bonus',{method:'POST',service:true,body:{
     p_child:p.id,p_family:s.family_id,p_device:s.id,p_year:input.year,p_week:input.week,...(finaleScope?{p_homework:finaleScope.homework,p_packing:finaleScope.packing}:{p_bonus:input.bonus})
    }});
    const displayYear=Number.isInteger(input.displayYear)&&Number.isInteger(input.displayWeek)&&
     permittedProgressWeek(input.displayYear,input.displayWeek,now)?input.displayYear:input.year;
    const displayWeek=displayYear===input.displayYear&&permittedProgressWeek(input.displayYear,input.displayWeek,now)?input.displayWeek:input.week;
    return reply(200,{companion:await namedResult(fetchImpl,env,p,result),verified:true,bonus:await bonusSnapshot(fetchImpl,env,p,displayYear,displayWeek,now,request)});
   }
   if(op==='companion-sync'&&request.method==='POST'){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Enhetens tilgang er utløpt.');
    const {s,child:p}=context;
    if(!permittedProgressWeek(input.year,input.week,now))return fail(400,'Ugyldig skoleuke.');
    if((input.enabled!==undefined&&typeof input.enabled!=='boolean')||
      (input.accessory!==undefined&&!['scarf','leaf','star'].includes(input.accessory)))return fail(400,'Ugyldig skolekompisvalg.');
    if(input.onboard!==undefined&&input.onboard!==true)return fail(400,'Ugyldig førstegangsvalg.');
    if(input.onboard===true&&!validFigure(input.figure))return fail(400,'Velg en skolekompis.');
    if(input.name!==undefined&&(input.onboard!==true||normalizeCompanionName(input.name)===null))return fail(400,'Ugyldig navn på skolekompisen.');
    if(input.figure!==undefined){
     if(!validFigure(input.figure)||input.enabled!==undefined||input.accessory!==undefined)return fail(400,'Ugyldig figurvalg.');
     const result=await supa(fetchImpl,env,input.onboard===true&&input.name!==undefined?'/rest/v1/rpc/onboard_named_child_companion':input.onboard===true?'/rest/v1/rpc/onboard_child_companion':'/rest/v1/rpc/set_child_companion_figure',{method:'POST',service:true,body:{
      p_child:p.id,p_family:s.family_id,p_device:s.id,p_figure:input.figure,...(input.onboard===true&&input.name!==undefined?{p_name:normalizeCompanionName(input.name)}:{})
     }});
     return reply(200,{companion:await namedResult(fetchImpl,env,p,result),verified:true,bonus:await bonusSnapshot(fetchImpl,env,p,input.year,input.week,now,request)});
    }
    const legacy=input.legacy&&typeof input.legacy==='object'?{
     enabled:input.legacy.enabled===true,chosen:input.legacy.chosen===true||input.legacy.enabled===true,
     ...(validFigure(input.legacy.figure)?{figure:input.legacy.figure}:{}),
     ...(normalizeCompanionName(input.legacy.name)!==null?{name:normalizeCompanionName(input.legacy.name)}:{}),
     accessory:['scarf','leaf','star'].includes(input.legacy.accessory)?input.legacy.accessory:'scarf',
     unlocked:['scarf','leaf','star'].filter(x=>x==='scarf'||(Array.isArray(input.legacy.unlocked)&&input.legacy.unlocked.includes(x)))
    }:{};
    const scope=await rewardScope(request,fetchImpl,env,now,p,input.year,input.week);
    const result=await supa(fetchImpl,env,'/rest/v1/rpc/sync_child_companion',{method:'POST',service:true,body:{
     p_child:p.id,p_family:s.family_id,p_device:s.id,p_year:input.year,p_week:input.week,
     p_homework:scope?.homework||[],p_packing:scope?.packing||[],p_enabled:input.enabled??null,
     p_accessory:input.accessory??null,p_legacy:legacy
    }});
    let room=null;
    // A confirmed checklist sync can unlock the current week's objects immediately.
    // This optional operation never breaks XP sync if the room migration is absent.
    const current=roomWeek(now());
    if(input.roomEnabled===true&&result?.enabled===true&&roomScopeUsable(scope)&&current.year===input.year&&current.week===input.week&&weeklyRoomItems(current.year,current.week).length){
     try{room=await claimRoomWeek(fetchImpl,env,p,s,current,{homework:scope.homework,packing:scope.packing,verifiedEmpty:scope.homework.length+scope.packing.length===0});}catch{}
    }
    return reply(200,{companion:await namedResult(fetchImpl,env,p,result),verified:Boolean(scope),bonus:await bonusSnapshot(fetchImpl,env,p,input.year,input.week,now,request),...(room?{room}:{})});
   }
   if((op==='child'||op==='guardian-preview')&&request.method==='GET'){
    // Guardian previews use existing guardian RLS, never device capabilities.
    const preview=op==='guardian-preview';
    const guardian=preview?await parentOwnsChild(request,fetchImpl,env,url.searchParams.get('childId')):null;
    if(preview&&!guardian)return fail(403,'Kun foresatte kan forhåndsvise barnets ukeplan.');
    const context=preview?{s:{family_id:guardian.family_id},child:guardian}:await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Tilgangen er utløpt eller fjernet av en foresatt.');
    const {s,child:p}=context;
    const year=Number(url.searchParams.get('year')),week=Number(url.searchParams.get('week'));
    const validWeek=Number.isInteger(year)&&year>=2020&&year<=2100&&
     Number.isInteger(week)&&week>=1&&week<=53;
    if(preview&&(!validWeek||!permittedProgressWeek(year,week,now)))return fail(400,'Ugyldig skoleuke.');
    let activities=[];
    if(validWeek){
     const {start,end}=familyActivityWeekDates(year,week);
     const base='?select=id,child_id,title,occurs_on,start_time,end_time,repeat_rule,repeat_until,'+
      'location,responsible,notes&family_id=eq.'+uuidParam(s.family_id);
     const [one,weekly]=await Promise.all([
      rest(fetchImpl,env,'family_activities',base+'&repeat_rule=eq.none'+
       '&occurs_on=gte.'+start+'&occurs_on=lte.'+end+'&or=(child_id.is.null,child_id.eq.'+
        uuidParam(p.id)+')&limit=120'),
      rest(fetchImpl,env,'family_activities',base+'&repeat_rule=eq.weekly'+
       '&occurs_on=lte.'+end+'&or=(child_id.is.null,child_id.eq.'+
       uuidParam(p.id)+')&limit=150')
     ]);
     activities=[...(one||[]).filter(row=>row.repeat_rule==='none'&&
        row.occurs_on>=start&&row.occurs_on<=end),
       ...(weekly||[]).filter(row=>row.repeat_rule==='weekly'&&
        row.occurs_on<=end&&(!row.repeat_until||row.repeat_until>=start))]
      .filter(row=>row.child_id===null||row.child_id===p.id);
    }
    const profile={id:p.id,name:p.nickname,school:p.school_id,grade:p.grade,group:p.group_name||''};
    const companion=await companionSnapshot(fetchImpl,env,p);
    let room=null;
    if(url.searchParams.get('room')==='1'){
     const current=roomWeek(now());
     try{const items=await roomItems(fetchImpl,env,p);room={year:current.year,week:current.week,items,layouts:await roomLayouts(fetchImpl,env,p,items)};}
     catch{if(preview)room={year:current.year,week:current.week,items:[]};}
    }
    let homeworkSchedule=null;
    if(!preview&&url.searchParams.get('homeworkPlan')==='1'&&validWeek&&permittedProgressWeek(year,week,now)){
     try{
      const rows=await rest(fetchImpl,env,'family_homework_schedule','?select=child_id,school_year,school_week,assignments&family_id=eq.'+uuidParam(s.family_id)+'&child_id=eq.'+uuidParam(p.id)+'&school_year=eq.'+year+'&school_week=eq.'+week+'&limit=1');
      const row=rows.find(r=>r.child_id===p.id&&r.school_year===year&&r.school_week===week);
      if(row)homeworkSchedule={year,week,assignments:cleanAssignments(row.assignments)};
     }catch{/* Optional additive migration or temporary DB outage: existing child app continues. */}
    }
    const bonus=validWeek?await bonusSnapshot(fetchImpl,env,p,year,week,now,request):null;
    const familyScan=validWeek?await privateScan(request,env,fetchImpl,p,year,week):null;
    if(preview){
     const base='?select=task_key,completed&family_id=eq.'+uuidParam(s.family_id)+
      '&child_id=eq.'+uuidParam(p.id)+'&school_year=eq.'+year+
      '&school_week=eq.'+week+'&limit=120';
     const [homework,packing]=await Promise.all([
      rest(fetchImpl,env,'homework_progress',base),rest(fetchImpl,env,'packing_progress',base)
     ]);
     const rows=entries=>entries.map(row=>({key:row.task_key,completed:row.completed===true}));
     return reply(200,{child:profile,activities,year,week,progress:rows(homework),packing:rows(packing),companion,bonus,...(familyScan?{familyScan}:{}),...(room?{room}:{})});
    }
    return reply(200,{child:profile,activities,expiresAt:s.expires_at,companion,bonus,...(familyScan?{familyScan}:{}),...(homeworkSchedule?{homeworkSchedule}:{}),...(room?{room}:{})});
   }
   if((op==='packing'&&request.method==='GET')||
      (op==='set-packing'&&request.method==='POST')){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Enhetens tilgang er utløpt.');
    const {s,child:p}=context;
    const year=Number(request.method==='GET'?url.searchParams.get('year'):input.year);
    const week=Number(request.method==='GET'?url.searchParams.get('week'):input.week);
    if(!permittedProgressWeek(year,week,now))
     return fail(400,'Ugyldig skoleuke.');
    const base='?select=task_key,completed&family_id=eq.'+uuidParam(s.family_id)+
     '&child_id=eq.'+uuidParam(p.id)+'&school_year=eq.'+year+
     '&school_week=eq.'+week+'&limit=120';
    if(op==='packing'){
     const rows=await rest(fetchImpl,env,'packing_progress',base);
     return reply(200,{progress:rows.map(r=>({key:r.task_key,completed:r.completed===true}))});
    }
    if(typeof input.completed!=='boolean'||typeof input.taskKey!=='string'||
      !PROGRESS_KEY.test(input.taskKey))return fail(400,'Ugyldig avkrysning.');
    const today=schoolCalendar(now(),'Europe/Oslo');
    const next=schoolCalendar(new Date(now().getTime()+7*86400_000),'Europe/Oslo');
    const current=year===today.year&&week===today.week;
    if(!current&&!(year===next.year&&week===next.week))
     return fail(400,'Kun inneværende og neste uke kan oppdateres.');
    const source=new URL('/api/plan',request.url);
    source.searchParams.set('school',p.school_id);
    source.searchParams.set('grade',String(p.grade));
    if(!current)source.searchParams.set('nextWeek','1');
    let plan;
    try{
     plan=await scanOrOfficialPlan(request,env,fetchImpl,p,year,week,source);
    }catch{return fail(503,'Pakkelisten kan ikke verifiseres akkurat nå.');}
    if(plan?.year!==year||plan?.week!==week||plan?.grade!==String(p.grade)||
      (plan.schoolId&&plan.schoolId!==p.school_id)||plan.parsedFromPdf===false||
      ['processing','failed'].includes(plan.aiStatus)||
      ['error','unavailable','unpublished','unreadable'].includes(plan.status))
      return fail(503,'Pakkelisten er ikke klar.');
    const profile={group:p.group_name||''};
    const valid=DAYS.some(day=>scopedPackingItems(plan,profile,day).some(item=>
      packingFingerprint({school:p.school_id,grade:String(p.grade),year,week,day,item})===
        input.taskKey));
    if(!valid)return fail(403,'Dette utstyret er ikke i barnets pakkeliste.');
    const rows=await rest(fetchImpl,env,'packing_progress',base);
    if(rows.length>=100&&!rows.some(r=>r.task_key===input.taskKey))
      return fail(429,'For mange avkrysninger for denne uka.');
    const saved=await rest(fetchImpl,env,'packing_progress',
     '?on_conflict=child_id,school_year,school_week,task_key',{
      method:'POST',body:{family_id:s.family_id,child_id:p.id,school_year:year,
       school_week:week,task_key:input.taskKey,completed:input.completed,
       updated_by_device:s.id},
      prefer:'resolution=merge-duplicates,return=representation'
     });
    if(saved.length!==1||saved[0].completed!==input.completed)
     return fail(503,'Pakkestatus ble ikke lagret.');
    return reply(200,{key:input.taskKey,completed:input.completed});
   }
   if((op==='progress'&&request.method==='GET')||
      (op==='set-progress'&&request.method==='POST')){
    const context=await childDeviceContext(request,fetchImpl,env,now);
    if(!context)return fail(401,'Tilgangen er utløpt eller fjernet av en foresatt.');
    const {s,child:p}=context;
    const year=Number(request.method==='GET'?url.searchParams.get('year'):input.year);
    const week=Number(request.method==='GET'?url.searchParams.get('week'):input.week);
    if(!permittedProgressWeek(year,week,now))
     return fail(400,'Du kan bare endre lekser fra inneværende eller nærliggende skoleuker.');
    const base='?select=task_key,completed&family_id=eq.'+uuidParam(s.family_id)+
     '&child_id=eq.'+uuidParam(p.id)+'&school_year=eq.'+year+
     '&school_week=eq.'+week+'&limit=120';
    if(op==='progress'){
     const entries=await rest(fetchImpl,env,'homework_progress',base);
     return reply(200,{progress:entries.map(row=>({key:row.task_key,completed:row.completed===true}))});
    }
    if(typeof input.completed!=='boolean'||typeof input.taskKey!=='string'||
       !PROGRESS_KEY.test(input.taskKey))return fail(400,'Ugyldig lekseavkrysning.');
    const verified=await verifiedHomeworkKey(request,fetchImpl,env,now,p,year,week,input.taskKey);
    if(verified.status!==200)return fail(verified.status,verified.status===403?
     'Denne leksen hører ikke til din ukeplan eller gruppe.':
     verified.status===400?'Du kan bare endre lekser i denne eller neste skoleuke.':
     'Ukeplanen kan ikke verifiseres akkurat nå. Prøv igjen.');
    // Defense in depth: retain row cap; task validation prevents fabricated entries.
    const existing=await rest(fetchImpl,env,'homework_progress',base);
    if(existing.length>=100&&!existing.some(row=>row.task_key===input.taskKey))
     return fail(429,'For mange lekser registrert i denne uka.');
    const saved=await rest(fetchImpl,env,'homework_progress',
     '?on_conflict=child_id,school_year,school_week,task_key',{
      method:'POST',body:{child_id:p.id,family_id:s.family_id,school_year:year,
       school_week:week,task_key:input.taskKey,completed:input.completed,
       updated_by_device:s.id},
      prefer:'resolution=merge-duplicates,return=representation'
     });
    if(saved.length!==1||saved[0].task_key!==input.taskKey||
       saved[0].completed!==input.completed)
     return fail(503,'Leksen ble ikke lagret. Prøv igjen.');
    return reply(200,{key:input.taskKey,completed:input.completed});
   }
   if((op==='status'&&request.method==='GET')||
       (op==='devices'&&request.method==='GET')||
       (op==='revoke'&&request.method==='POST')){
    const childId=request.method==='GET'?url.searchParams.get('childId'):input.childId;
    const child=await parentOwnsChild(request,fetchImpl,env,childId);
    if(!child)return fail(403,'Kun foresatte kan administrere barnets enheter.');
    if(op==='status'){
     // Guardian authorization uses the existing children RLS. Return only
     // coarse state and never invitation secrets or device credentials.
     const [records,pending]=await Promise.all([
      rest(fetchImpl,env,'child_device_sessions',
       '?select=id,installed_at,expires_at,revoked_at&child_id=eq.'+
       uuidParam(child.id)+'&revoked_at=is.null&expires_at=gt.'+
       uuidParam(nowIso(now))+'&order=created_at.desc&limit=20'),
      rest(fetchImpl,env,'child_pairings',
       '?select=id&child_id=eq.'+uuidParam(child.id)+
       '&redeemed_at=is.null&expires_at=gt.'+uuidParam(nowIso(now))+'&limit=10')
     ]);
     const installed=records.some(row=>Boolean(row.installed_at));
     return reply(200,{status:installed?'installed':records.length?'activated':
      pending.length?'invited':'not_invited'});
    }
    if(op==='devices'){
     const records=await rest(fetchImpl,env,'child_device_sessions','?select=id,created_at,expires_at,revoked_at,last_seen_at,installed_at'+
      '&child_id=eq.'+uuidParam(child.id)+'&order=created_at.desc&limit=40');
     return reply(200,{devices:records});
    }
    if(!UUID.test(input.deviceId))return fail(400,'Ugyldig enhet.');
    await rest(fetchImpl,env,'child_device_sessions','?id=eq.'+uuidParam(input.deviceId)+
     '&child_id=eq.'+uuidParam(child.id)+'&family_id=eq.'+uuidParam(child.family_id),
     {method:'PATCH',body:{revoked_at:nowIso(now)},prefer:'return=minimal'});
    return reply(200,{revoked:true});
   }
   return fail(405,'Ugyldig handling.');
  }catch(err){
   // Never echo Supabase details, user input, auth tokens or invite secrets.
   if(err?.message==='too-large')return fail(413,'Forespørselen er for stor.');
   if(err?.status===401)return fail(401,'Innloggingen som foresatt er utløpt eller avsluttet. Lukk QR-vinduet og logg inn på nytt.');
   if(err?.status===404||err?.status===406)return fail(503,'Barnetilgang er ikke aktivert i databasen.');
   return fail(503,'Kunne ikke fullføre. Prøv igjen, eller kontakt foresatt.');
  }
 };
}
