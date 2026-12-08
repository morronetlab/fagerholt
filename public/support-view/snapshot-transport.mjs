/** Read-only transport for the real app modules. No real account token or
 * network credentials enter the frame; private queries use an in-memory copy. */
import {schoolCalendar} from '../shared/calendar.mjs';
const FAKE_BASE='https://support-snapshot.supabase.co';
export const fakeUser={id:'00000000-0000-4000-8000-000000000001',email:'Supportvisning'};
export const fakeSession=()=>({access_token:'support-snapshot-not-a-jwt',refresh_token:'support-snapshot-not-a-refresh-token',expires_at:Math.floor(Date.now()/1000)+3600,user:fakeUser});
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const blocked=()=>json({error:'Endringer lagres ikke i supportvisning.'},403);
const clone=x=>structuredClone(x);
const weekMatches=(u,cal)=>Number(u.searchParams.get('school_year')?.slice(3))===cal.year&&Number(u.searchParams.get('school_week')?.slice(3))===cal.week;
export const PUBLIC_READS=new Set(['/api/weather','/api/school-calendar','/api/grades','/api/source-health','/build-info.json']);
export function publicReadPath(path,origin){
 try{const u=new URL(path,origin);return u.origin===origin&&PUBLIC_READS.has(u.pathname)&&u.href.length<=1500?u.pathname+u.search:null;}catch{return null;}
}
export function snapshotFetch(view,{publicRead=async()=>json({error:'Ikke tilgjengelig i supportvisning'},503),origin='https://www.skoleuka.no',now=()=>new Date()}={}){
 const v=clone(view),cal=v.calendar,family=v.family.id,children=new Set(v.children.map(x=>x.id));
 const fakeFamily={...v.family,created_by:fakeUser.id};
 const validFamily=u=>u.searchParams.get('family_id')==='eq.'+family;
 return async(input,init={})=>{
  const u=new URL(typeof input==='string'||input instanceof URL?String(input):input.url,origin);
  const method=String(init.method||input?.method||'GET').toUpperCase();
  // Simulated checklist writes are restricted to this exact family/week and
  // existing child, never dispatched to any network or underlying account.
  if(u.origin===FAKE_BASE&&method==='POST'&&['/rest/v1/homework_progress','/rest/v1/packing_progress'].includes(u.pathname)){
   let p;try{p=JSON.parse(init.body||'');}catch{return blocked();}
   if(p.family_id!==family||!children.has(p.child_id)||p.school_year!==cal.year||p.school_week!==cal.week||!/^[a-f0-9]{16}$/.test(p.task_key)||typeof p.completed!=='boolean')return blocked();
   const list=u.pathname.endsWith('homework_progress')?v.homework:v.packing,old=list.find(x=>x.child_id===p.child_id&&x.task_key===p.task_key);
   if(old)old.completed=p.completed;else list.push({child_id:p.child_id,task_key:p.task_key,completed:p.completed});
   return json([p]);
  }
  if(method!=='GET')return blocked();
  if(u.origin===FAKE_BASE){
   const table=u.pathname.split('/').at(-1);
   if(u.pathname==='/auth/v1/user')return json(fakeUser);
   if(u.pathname==='/rest/v1/families')return json([fakeFamily]);
   if(u.pathname==='/rest/v1/weekly_digest_subscriptions')return json([]);
   if(!validFamily(u))return blocked();
   if(table==='children')return json(v.children);
   if(table==='homework_progress'||table==='packing_progress'||table==='family_homework_schedule')return json(weekMatches(u,cal)?(table==='homework_progress'?v.homework:table==='packing_progress'?v.packing:v.schedule):[]);
   if(table==='family_activities'){
    const weekly=u.searchParams.get('repeat_rule')==='eq.weekly';
    const lower=u.searchParams.get('occurs_on')?.startsWith('gte.')?u.searchParams.get('occurs_on').slice(4):null;
    const upper=u.searchParams.getAll('occurs_on').find(x=>x.startsWith('lte.'))?.slice(4);
    return json(v.activities.filter(x=>x.repeat_rule===(weekly?'weekly':'none')&&(!lower||x.occurs_on>=lower)&&(!upper||x.occurs_on<=upper)));
   }
   return blocked();
  }
  if(u.origin!==origin)return blocked();
  if(u.pathname==='/api/scan-plan')return blocked();
  if(u.pathname==='/api/account-config')return json({enabled:true,url:FAKE_BASE+'/',publishableKey:'sb_publishable_support_snapshot_only'});
  if(u.pathname==='/api/digest-config')return json({available:false});
  if(u.pathname==='/api/plan'){
   const current=schoolCalendar(now()),target=u.searchParams.get('nextWeek')==='1'?schoolCalendar(new Date(now().getTime()+7*86400000)):current;
   const year=Number(u.searchParams.get('year')||target.year),week=Number(u.searchParams.get('week')||target.week);
   const plan=v.plans.find(p=>p.schoolId===u.searchParams.get('school')&&String(p.grade)===u.searchParams.get('grade')&&p.year===year&&p.week===week);
   return plan?json(plan):json({error:'Ingen lagret ukeplan for denne uken i supportkopien.'},404);
  }
  if(u.pathname==='/api/child-access'){
   const child=v.childViews.find(c=>c.child.id===u.searchParams.get('childId'));
   if(!child)return blocked();
   if(u.searchParams.get('action')==='status')return json({status:child.setupStatus});
   // Nested preview is replaced by the explicit child tabs in the outer admin.
   return blocked();
  }
  const path=publicReadPath(u.href,origin);
  if(path)return publicRead(path);
  return blocked();
 };
}
export function memoryStorage(){
 const data=new Map();
 return {get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.has(String(k))?data.get(String(k)):null,setItem:(k,v)=>data.set(String(k),String(v)),removeItem:k=>data.delete(String(k)),clear:()=>data.clear()};
}
