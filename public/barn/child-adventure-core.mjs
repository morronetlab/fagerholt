import {validFigure} from './companion-characters.mjs';
/** The weekly adventure is a read-only projection of the existing synchronized
 * checklists. No separate completion state, AI calls or extra network requests.
 */
import {DAYS} from '../shared/calendar.mjs';
import {scopedHomeworkItems,scopedPackingItems} from './child-learning.mjs';
import {childTaskKey} from './child-progress.mjs';
import {packingFingerprint} from '../shared/packing-fingerprint.mjs';

export function adventureProgress({child,calendar,plan,progress,packing}){
 if(!child||!calendar||!plan||plan.year!==calendar.year||plan.week!==calendar.week||
  !['ok','partial'].includes(plan.status)||plan.aiStatus==='processing'||
  !(progress instanceof Map)||!(packing instanceof Map))return null;
 const days=DAYS.map(day=>({day,closed:plan.days?.[day]?.closed===true,missions:[]}));
 const undated=[];
 const seen=new Set();
 for(const task of scopedHomeworkItems(plan,child)){
  const key='homework:'+childTaskKey(child,calendar,task);
  if(seen.has(key))continue;
  seen.add(key);
  const item={key,kind:'homework',label:task.text,done:progress.get(key.slice(9))===true};
  const destination=days.find(d=>d.day===task.effectiveDueDay);
  (destination?destination.missions:undated).push(item);
 }
 for(const day of days){
  if(day.closed)continue;
  for(const item of scopedPackingItems(plan,child,day.day)){
   const key='packing:'+packingFingerprint({school:child.school,grade:child.grade,
    year:calendar.year,week:calendar.week,day:day.day,item});
   if(seen.has(key))continue;
   seen.add(key);
   day.missions.push({key,kind:'packing',label:item.label,done:packing.get(key.slice(8))===true});
  }
 }
 const all=[...days.flatMap(d=>d.missions),...undated];
 return {days:days.map(d=>({...d,total:d.missions.length,done:d.missions.filter(m=>m.done).length})),
  undated,total:all.length,done:all.filter(m=>m.done).length};
}
const options=['scarf','leaf','star'];
const initial=()=>({enabled:false,accessory:'scarf',unlocked:['scarf'],figure:'birk',chosen:false});
const prefKey=id=>'skoleuka.child.adventure.v1.'+id;
export function readAdventurePrefs(storage,id){
 if(!/^[a-zA-Z0-9-]{8,80}$/u.test(id||''))return initial();
 try{
  const p=JSON.parse(storage.getItem(prefKey(id))||'null');
  if(!p||typeof p!=='object')return initial();
  const unlocked=options.filter(x=>x==='scarf'||(Array.isArray(p.unlocked)&&p.unlocked.includes(x)));
  return {enabled:p.enabled===true,unlocked,accessory:unlocked.includes(p.accessory)?p.accessory:'scarf',figure:validFigure(p.figure)?p.figure:'birk',chosen:p.chosen===true||p.enabled===true,...(normalizeCompanionName(p.name)?{name:normalizeCompanionName(p.name)}:{})};
 }catch{return initial();}
}
export function saveAdventurePrefs(storage,id,prefs){
 if(!/^[a-zA-Z0-9-]{8,80}$/u.test(id||''))return false;
 try{storage.setItem(prefKey(id),JSON.stringify(prefs));return true;}catch{return false;}
}
export function unlockAdventureDecor(prefs,done){
 const unlocked=options.filter(x=>prefs.unlocked.includes(x)||x==='scarf'||
  (x==='leaf'&&done>=3)||(x==='star'&&done>=6));
 return {...prefs,unlocked};
}

export function companionSnapshot(value){
 if(!value||typeof value.exists!=='boolean'||typeof value.enabled!=='boolean'||!validFigure(value.figure)||
  !Number.isSafeInteger(value.xp)||value.xp<0||!Array.isArray(value.unlocked))return null;
 const unlocked=options.filter(x=>x==='scarf'||value.unlocked.includes(x));
 if(!unlocked.includes(value.accessory))return null;
 return {exists:value.exists,enabled:value.enabled,figure:value.figure,xp:value.xp,accessory:value.accessory,unlocked,...(typeof value.name==='string'&&normalizeCompanionName(value.name)!==null?{name:normalizeCompanionName(value.name)}:{})};
}
export const EVOLUTION_XP=Object.freeze([0,50,130,230,350,490,650,830,1030,1250,1490,1750]);
export function companionLevel(xp){const n=Number.isSafeInteger(xp)&&xp>=0?xp:0;return EVOLUTION_XP.reduce((l,t,i)=>n>=t?i+1:l,1);}
export function companionLevelProgress(xp){const n=Number.isSafeInteger(xp)&&xp>=0?xp:0,level=companionLevel(n),start=EVOLUTION_XP[level-1],next=EVOLUTION_XP[level]??null;return {level,start,next,remaining:next===null?0:next-n,value:next===null?1:n-start,max:next===null?1:next-start};}
export const missionXP=kind=>kind==='homework'?5:kind==='packing'?2:0;

export function normalizeCompanionName(value){
 if(typeof value!=='string')return null;
 const name=value.trim();
 return [...name].length<=32&&!/[\p{Cc}\p{Cf}]/u.test(name)?name:null;
}
export const allAdventureMissions=model=>model?[...model.days.flatMap(d=>d.missions),...model.undated]:[];
export function dayAdventureMissions(model,day){
 const daily=model?.days[day]?.missions||[];
 return daily.length?daily:allAdventureMissions(model);
}
export const finaleReady=model=>Boolean(model&&model.total>0&&model.done===model.total);
