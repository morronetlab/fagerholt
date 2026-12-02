/** Approved schedules only contain stable task fingerprints and weekday indices.
 * Always join against the current, group-scoped source tasks, not stored text. */
import {DAYS,dayDate} from './calendar.mjs';
import {taskFingerprint} from './task-fingerprint.mjs';
export function cleanAssignments(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 return Object.fromEntries(Object.entries(value).filter(([k,v])=>/^[a-f0-9]{16}$/u.test(k)&&Number.isInteger(v)&&v>=0&&v<5).slice(0,200));
}
export function scheduleFingerprint(profile,task,calendar){
 return taskFingerprint({school:profile.school,grade:profile.grade,year:calendar.year,week:calendar.week,
  task:{...task,dueDay:Object.hasOwn(task,'sourceDueDay')?task.sourceDueDay:task.dueDay}});
}
export function scheduleRows(model,profiles,calendar,familyId){
 const rows=profiles.map(p=>({family_id:familyId,child_id:p.id,school_year:calendar.year,school_week:calendar.week,assignments:{}}));
 const byChild=new Map(rows.map(r=>[r.child_id,r]));
 for(const item of model.entries||[]){
  const row=byChild.get(item.childId),day=DAYS.findIndex((_,i)=>dayDate(calendar.year,calendar.week,i)===item.date);
  const key=String(item.key).split('|').at(-1);
  if(row&&day>=0&&/^[a-f0-9]{16}$/u.test(key))row.assignments[key]=day;
 }
 return rows;
}
export function scheduledTasks({profile,tasks=[],calendar,assignments,progress,day}={}){
 const clean=cleanAssignments(assignments),result=[],seen=new Set();
 for(const task of tasks){
  const key=scheduleFingerprint(profile,task,calendar),selected=clean[key];
  const repeat=DAYS.indexOf(task.repeatDay),due=repeat>=0?repeat:DAYS.indexOf(task.dueDay);
  if(seen.has(key)||!Number.isInteger(selected)||(day!==undefined&&selected!==day)||(due>=0&&selected>due)||(repeat>=0&&selected!==repeat))continue;
  seen.add(key);
  result.push({key,day:selected,date:dayDate(calendar.year,calendar.week,selected),subject:task.subject||'',text:task.text||task.label||'',deadline:due>=0?DAYS[due]:null,
   index:task.index,done:progress instanceof Map?progress.get(key)===true:task.checked===true});
 }
 return result.sort((a,b)=>a.day-b.day||a.key.localeCompare(b.key));
}
export function approvedPlannerModel({profiles,summaries,calendar,rows,actualToday}){
 const days=DAYS.map((label,i)=>({label,date:dayDate(calendar.year,calendar.week,i),past:false,items:[],minutes:0}));
 const entries=[],unscheduled=[];
 for(const p of profiles){
  const s=summaries.get(p.id);if(!s?.ready)continue;
  const row=rows.find(r=>r.child_id===p.id);
  for(const task of scheduledTasks({profile:p,tasks:s.tasks,calendar,assignments:row?.assignments})){
   const item={...task,key:p.id+'|'+task.key,childId:p.id,childName:p.name,deadline:task.deadline?dayDate(calendar.year,calendar.week,DAYS.indexOf(task.deadline)):null,allowed:[],fixed:true,minutes:Number.parseInt(p.grade,10)<=2?10:Number.parseInt(p.grade,10)<=4?15:20,done:task.done};
   days[task.day].items.push(item);days[task.day].minutes+=item.minutes;entries.push(item);
  }
 }
 return {days,entries,unscheduled,missing:profiles.some(p=>!summaries.get(p.id)?.ready),total:entries.length,estimatedMinutes:days.reduce((n,d)=>n+d.minutes,0),approved:true};
}
