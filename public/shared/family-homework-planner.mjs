/** Deterministic, read-only proposal. Never modifies homework, school deadlines
 * or progress. All dates are ISO school-week dates; manual choices are external. */
import {DAYS,dayDate} from './calendar.mjs';
import {activityOccurrences,validIsoDate} from './family-activities.mjs';
import {taskFingerprint} from './task-fingerprint.mjs';

const clockMinutes=value=>{
 const s=String(value||'').slice(0,5);
 return /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):null;
};
export function estimatedHomeworkMinutes(profile){
 const grade=Number.parseInt(profile?.grade,10);
 return grade<=2?10:grade<=4?15:20;
}
function activityWeight(event){
 const start=clockMinutes(event.start_time),end=clockMinutes(event.end_time);
 // A known busy day is a preference, never an invented free time slot.
 return start!==null&&end!==null&&end>start?Math.min(180,end-start):45;
}
export function plannerTaskKey(profile,task,calendar){
 return profile.id+'|'+taskFingerprint({school:profile.school,grade:profile.grade,year:calendar.year,week:calendar.week,task});
}
export function buildHomeworkPlanner({profiles=[],summaries=new Map(),activities=[],calendar,actualToday,manual=new Map(),pending=false,activitiesUnavailable=false}={}){
 const empty={days:[],unscheduled:[],missing:true,total:0,estimatedMinutes:0,entries:[]};
 if(!calendar||!Number.isInteger(calendar.year)||!Number.isInteger(calendar.week)||!validIsoDate(actualToday))return empty;
 const dates=DAYS.map((_,i)=>dayDate(calendar.year,calendar.week,i));
 const available=dates.filter(d=>d>=actualToday);
 const days=dates.map((date,i)=>({date,label:DAYS[i],past:date<actualToday,items:[],minutes:0}));
 const ids=new Set(profiles.map(p=>p.id));
 const events=activityOccurrences(activities,calendar.year,calendar.week).filter(e=>!e.child_id||ids.has(e.child_id));
 const missing=pending||activitiesUnavailable||profiles.some(p=>!summaries.get(p.id)?.ready);
 if(pending)return {...empty,days};
 const candidates=[],seen=new Set();
 for(const p of profiles){
  const summary=summaries.get(p.id);
  if(!summary?.ready)continue;
  for(const task of summary.tasks||[]){
   if(task.checked)continue;
   const description=String(task.text||task.label||'').trim();
   if(!description)continue;
   const key=plannerTaskKey(p,task,calendar);
   if(seen.has(key))continue;
   seen.add(key);
   const repeatIndex=DAYS.indexOf(task.repeatDay);
   const dueIndex=repeatIndex>=0?repeatIndex:DAYS.indexOf(task.dueDay);
   const deadline=dueIndex>=0?dates[dueIndex]:null;
   const fixed=repeatIndex>=0;
   const allowed=available.filter(d=>(!deadline||d<=deadline)&&(!fixed||d===deadline));
   candidates.push({key,childId:p.id,childName:p.name,subject:String(task.subject||'').trim(),text:description,
    deadline,fixed,allowed,minutes:estimatedHomeworkMinutes(p),index:task.index});
  }
 }
 // Urgent and fixed work is placed before flexible or undated work.
 candidates.sort((a,b)=>Number(b.fixed)-Number(a.fixed)||String(a.deadline||'9999').localeCompare(String(b.deadline||'9999'))||
  a.allowed.length-b.allowed.length||a.key.localeCompare(b.key));
 const loads=new Map(),familyLoads=new Map(),entries=[],unscheduled=[];
 const childLoad=(id,d)=>loads.get(id+'|'+d)||0;
 const busy=(id,d)=>events.filter(e=>e.date===d&&(!e.child_id||e.child_id===id)).reduce((n,e)=>n+activityWeight(e),0);
 const add=(item,date,isManual=false)=>{
  const row={...item,date,manual:isManual,activityCount:events.filter(e=>e.date===date&&(!e.child_id||e.child_id===item.childId)).length};
  entries.push(row);const day=days.find(d=>d.date===date);day.items.push(row);day.minutes+=item.minutes;
  loads.set(item.childId+'|'+date,childLoad(item.childId,date)+item.minutes);
  familyLoads.set(date,(familyLoads.get(date)||0)+item.minutes);
 };
 const automatic=[];
 for(const item of candidates){
  if(!item.allowed.length){const row={...item,date:null,reason:item.deadline&&item.deadline<actualToday?'overdue':'no-available-day'};entries.push(row);unscheduled.push(row);continue;}
  const chosen=manual.get(item.key);
  if(!item.fixed&&item.allowed.includes(chosen)){add(item,chosen,true);continue;}
  if(item.fixed){add(item,item.allowed[0]);continue;}
  automatic.push(item);
 }
 for(const item of automatic){
  // Prefer completion before the deadline, where possible. Same-day work
  // is allowed only when earlier weekdays are unavailable or manually chosen.
  const earlier=item.allowed.filter(d=>d!==item.deadline);
  const choices=earlier.length?earlier:item.allowed;
  const score=d=>childLoad(item.childId,d)+busy(item.childId,d)*0.6+(familyLoads.get(d)||0)*0.2;
  const chosen=[...choices].sort((a,b)=>score(a)-score(b)||a.localeCompare(b))[0];
  add(item,chosen);
 }
 for(const day of days)day.items.sort((a,b)=>a.childName.localeCompare(b.childName,'nb-NO')||
  String(a.deadline||'9999').localeCompare(String(b.deadline||'9999'))||a.key.localeCompare(b.key));
 return {days,unscheduled,missing,total:entries.length,estimatedMinutes:days.reduce((n,d)=>n+d.minutes,0),entries};
}
