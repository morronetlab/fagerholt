/** Pure presentation helpers for the child dashboard. Never creates assignments or XP. */
import {DAYS,dayDate,schoolCalendar} from '../shared/calendar.mjs';
export const CHILD_ROUTES=['home','week','learn','quiz','buddy','settings'];
export function routeFromHash(hash){
 const name=String(hash||'').replace(/^#/,'');
 return CHILD_ROUTES.includes(name)?name:'home';
}
export function dashboardContext(calendar,now=new Date()){
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',hour:'2-digit',hourCycle:'h23'}).format(now));
 const upcoming=calendar.upcoming===true||calendar.today!==date;
 const actualCalendar=schoolCalendar(now,'Europe/Oslo');
 const weekday=calendar.weekday;
 const day=upcoming?0:weekday;
 const evening=!upcoming&&hour>=18;
 const tomorrow=evening&&day<4?day+1:null;
 return {date,actualCalendar,day,dayName:DAYS[day],schoolDate:dayDate(calendar.year,calendar.week,day),upcoming,period:upcoming?'upcoming':hour<12?'morning':hour<18?'afternoon':'evening',tomorrow,
  title:upcoming?'Neste skoleuke':hour<12?'God morgen!':hour<18?'Hva gjenstår i dag?':'Klar for i morgen?'};
}
export function homeworkForDay(tasks,day,scheduled=[]){
 const assigned=new Set(scheduled.map(t=>t.index));
 return tasks.filter(t=>t.effectiveDueDay===day||assigned.has(t.index));
}
export function dailySummary(model,day){
 const d=model?.days?.[day];
 return d?{done:d.done,total:d.total,remaining:d.total-d.done,closed:d.closed}:null;
}

/** The dashboard counts the same distinct, day-specific tasks as its two cards.
 * An evening packing preview for tomorrow is deliberately not today's total.
 * Unknown sync state must never be presented as zero or completed. */
export function homeTaskSummary({homework=[],packing=[],homeworkKey,packingKey,homeworkDone,packingDone,available=true}){
 const summarize=(items,key,done)=>{
  const distinct=[...new Map(items.map(item=>[key(item),item])).values()];
  return {total:distinct.length,done:typeof done==='function'?distinct.filter(done).length:null};
 };
 if(!available)return null;
 const h=summarize(homework,homeworkKey,homeworkDone),p=summarize(packing,packingKey,packingDone);
 return {homework:h,packing:p,total:h.total+p.total,done:h.done===null||p.done===null?null:h.done+p.done};
}
