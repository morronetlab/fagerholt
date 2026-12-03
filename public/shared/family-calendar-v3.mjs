/** Calendar 3.0: pure view model. Preserve the source agenda and progress. */
import {overviewExplicitDate} from './family-overview-routing.mjs';
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/\s+/gu,' ').trim();
export const CALENDAR_LANES=[{id:'school',label:'Skole'},{id:'homework',label:'Lekser'},{id:'family',label:'Fritid og avtaler'}];
export const calendarLane=item=>item.kind==='municipal'?'school':item.kind;
export function calendarColor(id){
 if(!id)return 0;
 let n=0;for(const c of String(id))n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
 return 1+n%8;
}
export function calendarDateModel(model,calendar){
 const days=model.days.map(d=>({...d,items:[]})),byDate=new Map(days.map(d=>[d.date,d]));
 const undated=[],upcoming=[],seen=new Set();
 for(const item of [...model.days.flatMap(d=>d.items),...model.undated,...(model.upcoming||[])]){
  let date=item.date||null;
  if(item.kind==='school'){
   const explicit=overviewExplicitDate(item.title,calendar);
   date=explicit.ambiguous?null:explicit.date||date;
   const key=JSON.stringify([item.childId||item.scope,date,norm(item.title)]);
   if(seen.has(key))continue;seen.add(key);
  }
  const entry={...item,date};
  if(byDate.has(date))byDate.get(date).items.push(entry);
  else if(date)upcoming.push(entry);
  else undated.push(entry);
 }
 const order=(a,b)=>Number(b.kind==='municipal')-Number(a.kind==='municipal')||Number(Boolean(b.important))-Number(Boolean(a.important))||(a.time||'').localeCompare(b.time||'')||String(a.title).localeCompare(String(b.title),'nb-NO');
 for(const day of days)day.items.sort(order);
 upcoming.sort((a,b)=>a.date.localeCompare(b.date)||order(a,b));
 return {...model,days,undated,upcoming,count:days.reduce((n,d)=>n+d.items.length,undated.length+upcoming.length)};
}
export function calendarDayLanes(day){
 return CALENDAR_LANES.map(lane=>{
  const entries=day.items.filter(i=>calendarLane(i)===lane.id);
  if(lane.id!=='homework')return {...lane,entries};
  const completed=entries.filter(i=>i.checked),open=entries.filter(i=>!i.checked);
  return {...lane,entries:open,completed,total:entries.length};
 });
}
export function calendarShortTitle(item){
 const title=String(item.title||'').trim();
 if(title.length<=82)return title;
 // Source extract only: do not generate a new interpretation.
 const first=title.match(/^(.{12,82}?[.!?])\s+(?=[A-ZÆØÅ])/u)?.[1];
 if(first&&!/\d\.$/u.test(first))return first;
 return title.slice(0,83).replace(/\s+\S*$/u,'').trim()+' …';
}
