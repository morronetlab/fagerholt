/** Guardian calendar navigation is read-only and independent of the active school week. */
import {dayDate,schoolCalendar} from './calendar.mjs';
const parse=date=>new Date(date+'T12:00:00Z');
const iso=date=>date.toISOString().slice(0,10);
export const weekForDate=date=>schoolCalendar(parse(date),'UTC');
export const sameCalendarWeek=(a,b)=>a.year===b.year&&a.week===b.week;
export function shiftCalendarDate(date,step,mode='week'){
 const d=parse(date);
 if(mode==='month')return iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+step,1,12)));
 d.setUTCDate(d.getUTCDate()+step*7);return iso(d);
}
export function calendarMonthDays(date){
 const d=parse(date),first=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1,12));
 const start=new Date(first);start.setUTCDate(1-(first.getUTCDay()+6)%7);
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0,12));
 const count=Math.ceil(((first-start)/86400000+last.getUTCDate())/7)*7;
 return Array.from({length:count},(_,i)=>{
  const day=new Date(start);day.setUTCDate(start.getUTCDate()+i);
  return {date:iso(day),inMonth:day.getUTCMonth()===d.getUTCMonth()};
 });
}
/** Other weeks are intentionally not given the active week's homework or undated notices.
 * Only explicitly dated notices from that plan, plus independently generated
 * activities and verified school-calendar records for the selected week, may appear.
 */
export function browseCalendarWeek(active,other,target,activeWeek){
 if(sameCalendarWeek(target,activeWeek))return active;
 const dated=active.upcoming||[];
 const days=other.days.map(day=>{
  const identity=x=>x.kind==='school'?JSON.stringify([x.kind,x.childId||x.scope,x.date,x.title]):x.key;
  const items=[...day.items],seen=new Set(items.map(identity));
  for(const item of dated)if(item.kind==='school'&&item.date===day.date&&!seen.has(identity(item))){
   items.push(item);seen.add(identity(item));
  }
  return {...day,items};
 });
 return {...other,days,undated:[],upcoming:[],count:days.reduce((sum,d)=>sum+d.items.length,0)};
}
export function calendarWeekLabel(week){
 const format=date=>new Intl.DateTimeFormat('nb-NO',{day:'numeric',month:'short',timeZone:'UTC'}).format(parse(date));
 return 'Uke '+week.week+' · '+format(dayDate(week.year,week.week,0))+' – '+format(dayDate(week.year,week.week,6))+' '+week.year;
}
export function calendarMonthLabel(date){
 return new Intl.DateTimeFormat('nb-NO',{month:'long',year:'numeric',timeZone:'UTC'}).format(parse(date));
}

/** Weekly detail stops at next school week; month planning spans the next 12
 * months, not an invented archive. ISO week dates also work over New Year. */
export function calendarBrowseBounds(now,mode='week'){
 const first=dayDate(now.year,now.week,0);
 if(mode==='month')return {min:now.today.slice(0,7)+'-01',max:shiftCalendarDate(now.today,12,'month').slice(0,7)+'-01'};
 return {min:first,max:now.upcoming?first:shiftCalendarDate(first,1)};
}
export function calendarCanShift(anchor,step,mode,now){
 const {min,max}=calendarBrowseBounds(now,mode);
 const next=shiftCalendarDate(mode==='week'?dayDate(weekForDate(anchor).year,weekForDate(anchor).week,0):anchor,step,mode);
 return next>=min&&next<=max;
}
export function calendarVisibleWeeks(anchor,mode){
 const dates=mode==='month'?calendarMonthDays(anchor).map(d=>d.date):[anchor];
 return [...new Map(dates.map(date=>{const w=weekForDate(date);return [w.year+'-'+w.week,w];})).values()];
}
