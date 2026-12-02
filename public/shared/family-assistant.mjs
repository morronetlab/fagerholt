/** Read-only family assistant. Inputs are already scoped to the active family.
 * No storage, network, AI calls or inference of unknown deadlines. */
import {DAYS,dayDate,schoolCalendar} from './calendar.mjs';
import {activityOccurrences,activityScopeLabel} from './family-activities.mjs';
import {nextIsoDate} from './tomorrow-briefing.mjs';

const time=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s||'').slice(0,5))?String(s).slice(0,5):null;
const safeSource=s=>{try{const u=new URL(s?.url||s);return u.protocol==='https:'&&!u.username&&!u.password?{url:u.href,name:s?.name||'Skolens ukeplan'}:null;}catch{return null;}};
export function buildFamilyAssistant({profiles=[],summaries=new Map(),agenda,activities=[],calendar,actualToday,progressPending=false,forecasts=new Map(),todayHour=0,targetDate=null}={}){
 const tomorrow=nextIsoDate(actualToday);
 if(!calendar||!tomorrow||(targetDate!==null&&targetDate!==actualToday&&targetDate!==tomorrow))return {insights:[],missing:true,summary:'Oversikten er ikke tilgjengelig.'};
 const ids=new Set(profiles.map(p=>p.id)),insights=[],homeworkGroups=new Map();
 const push=x=>{if(x.title)insights.push(x);};
 const first=dayDate(calendar.year,calendar.week,0),last=dayDate(calendar.year,calendar.week,6);
 const inWeek=date=>date>=first&&date<=last;
 const ready=profiles.filter(p=>summaries.get(p.id)?.ready);
 const missing=ready.length!==profiles.length||progressPending||(targetDate?!inWeek(targetDate):!inWeek(actualToday)&&!inWeek(tomorrow));
 // Upcoming school notices only; no guessed dates.
 for(const day of agenda?.days||[]){
  if(day.date!==actualToday&&day.date!==tomorrow)continue;
  for(const item of day.items||[]){
   if(item.childId&&!ids.has(item.childId))continue;
   if(!['school','municipal'].includes(item.kind)||!item.important)continue;
   push({key:item.key,type:'school',rank:100,date:day.date,title:item.title,scope:item.scope,childId:item.childId,source:safeSource(item.source)});
  }
 }
 for(const p of ready){
  const s=summaries.get(p.id);
  for(const date of [actualToday,tomorrow]){
   if(!inWeek(date))continue;
   const index=DAYS.findIndex((_,i)=>dayDate(calendar.year,calendar.week,i)===date);
   if(index<0)continue;
   const bag=index===s.todayIndex?s.todayBag:index===s.nextIndex?s.bag:[];
   if(!progressPending)for(const gear of bag||[]){
    if(!gear?.label||gear.checked)continue;
    // Routine gear is already covered in the packing list.
    if((s.weeklyBag||[]).some(x=>x.day==='Hver dag'&&x.label===gear.label))continue;
    push({key:'packing|'+p.id+'|'+date+'|'+gear.label,type:'packing',rank:date===actualToday?85:75,date,title:'Husk '+gear.label,scope:p.name,childId:p.id,source:safeSource(s.pdf||s.source)});
   }
   if(!progressPending){
    const due=(s.tasks||[]).filter(t=>!t.checked&&(t.repeatDay||t.dueDay)===DAYS[index]);
    if(due.length&&(!targetDate||targetDate===date)){
     const group=homeworkGroups.get(p.id)||{key:'homework|'+p.id,type:'homework',rank:date===actualToday?90:70,date,scope:p.name,childId:p.id,source:safeSource(s.pdf||s.source),tasks:[]};
     for(const task of due){
      const subject=String(task.subject||'').trim(),text=String(task.text||task.title||'').trim();
      const key=[date,subject,text].join('|');
      if(!group.tasks.some(t=>t.key===key))group.tasks.push({key,date,subject,text});
     }
     homeworkGroups.set(p.id,group);
    }
   }
  }
 }
 for(const group of homeworkGroups.values()){
  const count=group.tasks.length;
  push({...group,title:count+' '+(count===1?'lekse gjenstår':'lekser gjenstår')});
 }
 // Weather advice requires a dated outdoor activity and a non-stale school forecast.
 for(const day of agenda?.days||[]){
  if(day.date!==actualToday&&day.date!==tomorrow)continue;
  if(day.date===actualToday&&todayHour>=15)continue;
  for(const item of day.items||[]){
   if(item.kind!=='school'||!item.childId||!ids.has(item.childId))continue;
   const title=String(item.title||'');
   if(!/\b(?:turdag|utedag|uteskole|skogstur|fjelltur|utendørs)\b/iu.test(title)||/\b(?:avlyst|avlyses|ikke|flyttet|utsettes)\b/iu.test(title))continue;
   const p=ready.find(x=>x.id===item.childId),forecast=p&&forecasts.get(p.school);
   const w=forecast&&!forecast.stale&&forecast.days?.[day.date];
   if(!w)continue;
   const hours=(w.hours||[]).filter(h=>h.hour>=8&&h.hour<15&&(day.date!==actualToday||h.hour>=todayHour));
   const wet=hours.some(h=>h.rainPeriod===1&&Number.isFinite(h.rainMm)&&h.rainMm>=0.5&&/regn|byger/iu.test(h.description||''));
   const cold=hours.some(h=>Number.isFinite(h.temperature)&&h.temperature<=0);
   if(!wet&&!cold)continue;
   push({key:'weather|'+p.id+'|'+day.date,type:'weather',rank:80,date:day.date,
    title:wet?'Vurder regntøy til uteaktiviteten':'Vurder varme klær til uteaktiviteten',
    scope:p.name,childId:p.id,source:safeSource(item.source),forecastSource:'Meteorologisk institutt / Yr'});
  }
 }
 // Real dates, including weekends even when school overview switches weeks.
 const events=[actualToday,tomorrow].flatMap(date=>{
  const c=schoolCalendar(new Date(date+'T12:00:00Z'),'UTC');
  return activityOccurrences(activities,c.year,c.week).filter(e=>e.date===date&&(!e.child_id||ids.has(e.child_id)));
 });
 for(const e of events)push({key:'activity|'+e.key,type:'activity',rank:e.date===actualToday?50:40,date:e.date,title:e.title,startTime:time(e.start_time),endTime:time(e.end_time),scope:activityScopeLabel(e,profiles),childId:e.child_id||null,source:null});
 for(let i=0;i<events.length;i++)for(let j=i+1;j<events.length;j++){
  const a=events[i],b=events[j];
  if(a.date!==b.date||!a.child_id||a.child_id!==b.child_id)continue;
  const as=time(a.start_time),ae=time(a.end_time),bs=time(b.start_time),be=time(b.end_time);
  if(!as||!ae||!bs||!be||as>=ae||bs>=be||as>=be||bs>=ae)continue;
  push({key:'conflict|'+a.key+'|'+b.key,type:'conflict',rank:110,date:a.date,title:'Overlapp: '+a.title+' og '+b.title,activityKeys:['activity|'+a.key,'activity|'+b.key],scope:activityScopeLabel(a,profiles),childId:a.child_id,source:null});
 }
 // Do not repeat the activities already represented by a conflict.
 const conflictActivities=new Set(insights.filter(x=>x.type==='conflict').flatMap(x=>x.activityKeys||[]));
 const canonical=x=>String(x||'').trim().replace(/\s+/gu,' ').toLocaleLowerCase('nb-NO');
 const identity=x=>x.type==='school'||x.type==='packing'?[x.type,x.childId||x.scope,x.date,canonical(x.title)].join('|'):x.key;
 const unique=[...new Map(insights.filter(x=>(!targetDate||x.date===targetDate)&&!(x.type==='activity'&&conflictActivities.has(x.key))).map(x=>[identity(x),x])).values()].sort((a,b)=>b.rank-a.rank||a.date.localeCompare(b.date)||a.key.localeCompare(b.key));
 const visible=unique.slice(0,3);
 const counts={homework:0,activity:0,packing:0,school:0,weather:0,conflict:0};
 for(const item of visible)counts[item.type]+=item.type==='homework'?item.tasks.length:1;
 const words={homework:['lekse å følge opp','lekser å følge opp'],activity:['aktivitet','aktiviteter'],packing:['ting å pakke','ting å pakke'],school:['skolebeskjed','skolebeskjeder'],weather:['værforslag','værforslag'],conflict:['kalenderkonflikt','kalenderkonflikter']};
 const parts=Object.entries(counts).filter(([,n])=>n>0).map(([type,n])=>n+' '+words[type][n===1?0:1]);
 const concrete=parts.length?parts.join(', ').replace(/, ([^,]+)$/u,' og $1')+'.':'';
 const summary=missing?'Noen opplysninger mangler eller synkroniseres. Her er det vi vet så langt.':unique.length?concrete:'Ingen særskilte punkter funnet for i dag og i morgen.';
 return {insights:visible,total:unique.length,missing,summary,...(targetDate?{targetDate}:{})};
}
