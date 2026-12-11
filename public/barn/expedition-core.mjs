/** A presentation-only projection of confirmed checklist progress.
 * No new rewards, task identities, persistence, or invented due dates. */
const WORLDS=Object.freeze([
 {id:'forest',name:'Den fortryllede skogen',story:'Finn veien til den magiske krystallen.',stops:['Startleir','Magisk bro','Krystallgrotten','Fossen','Skatten'],art:[0,1,2,3,4]},
 {id:'stars',name:'Reisen til stjernene',story:'Utforsk en ny stjerne sammen.',stops:['Romstasjon','Månen','Stjernetåken','Planeten','Stjerneskatt'],art:[0,1,2,3,4]},
 {id:'dragon',name:'Dragenes rike',story:'Oppdag fjellets hemmelige skatt.',stops:['Drageleir','Fjellpass','Dragegrotten','Krystallfjellet','Drageskatt'],art:[0,1,2,3,4]},
 {id:'ocean',name:'Det tapte havriket',story:'Følg strømmen mot den skjulte skatten.',stops:['Havnen','Korallrevet','Perlegrotten','Havriket','Havskatt'],art:[0,1,2,3,4]},
 {id:'winter',name:'Iskrystallenes dal',story:'Se hva som skjuler seg bak snøfjellene.',stops:['Vinterleir','Isbroen','Isgrotten','Snøfjellet','Vinterjuvelen'],art:[0,1,2,3,4]},
 {id:'sky',name:'De svevende øyene',story:'Reis fra øy til øy over skyene.',stops:['Skyhavnen','Skybroen','Vindøya','Soløya','Himmelskatt'],art:[0,1,2,3,4]},
 {id:'robots',name:'Robotbyen',story:'Utforsk byen og finn den lysende energikjernen.',stops:['Verksted','Byporten','Robotlab','Energitårnet','Energikjernen'],art:[0,1,2,3,4]},
 {id:'desert',name:'Den gylne ørkenen',story:'Finn den skjulte oasen og dens skatt.',stops:['Teltleir','Sanddynene','Oasen','Tempelet','Gullskatt'],art:[0,1,2,3,4]}
].map(w=>Object.freeze({...w,stops:Object.freeze(w.stops),art:Object.freeze(w.art)})));
export const expeditionWorlds=WORLDS;
export function expeditionWorld(calendar){
 // ISO week Monday, continuous across New Year. Same week on all devices.
 const year=Number(calendar?.year),week=Number(calendar?.week);
 if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(week)||week<1||week>53)return WORLDS[0];
 const jan4=new Date(Date.UTC(year,0,4)),monday=jan4.getTime()-((jan4.getUTCDay()+6)%7)*86400000;
 const index=Math.floor((monday+(week-1)*604800000-Date.UTC(2020,0,6))/604800000);
 return WORLDS[((index%WORLDS.length)+WORLDS.length)%WORLDS.length];
}
export function expeditionModel(model,calendar,{holiday=false,incomplete=false}={}){
 const world=expeditionWorld(calendar);
 if(!model)return {state:holiday?'holiday':'waiting',world,missions:[],milestones:[],total:0,done:0,percent:0,next:null};
 const missions=[...model.days.flatMap((d,i)=>d.missions.map(m=>({...m,day:d.day,dayIndex:i}))),...model.undated.map(m=>({...m,day:null,dayIndex:null}))];
 const total=missions.length,done=missions.filter(m=>m.done).length;
 const state=total===0?(holiday||model.days.every(d=>d.closed)?'holiday':incomplete?'waiting':'rest'):done===total?'complete':'active';
 const count=total?Math.min(5,total+1):0;
 const milestones=Array.from({length:count},(_,i)=>{
  const art=Math.round(i*4/(count-1)),threshold=Math.ceil(i*total/(count-1));
  return {id:i,name:world.stops[art],art,threshold,reached:done>=threshold};
 });
 return {state,world,missions,milestones,total,done,percent:total?done===total?100:Math.min(99,Math.round(done*100/total)):0,next:milestones.find(m=>!m.reached)||null};
}

/** Only an exact school/week source can establish a full school holiday. */
export function verifiedHoliday(child,calendar,municipal){
 if(!child||!calendar||municipal?.schoolId!==child.school||municipal?.year!==calendar.year||
  municipal?.week!==calendar.week||!['live','snapshot'].includes(municipal.sourceStatus)||!Array.isArray(municipal.events))return false;
 const jan4=new Date(Date.UTC(calendar.year,0,4));
 const monday=jan4.getTime()-((jan4.getUTCDay()+6)%7)*86400000+(calendar.week-1)*604800000;
 return Array.from({length:5},(_,i)=>new Date(monday+i*86400000).toISOString().slice(0,10))
  .every(date=>municipal.events?.some(e=>e.date===date&&e.schoolFree===true));
}
const signature=e=>JSON.stringify(e.missions.map(m=>m.key).sort());
/** Confirmed presentation snapshot only. Busy writes may change the checkboxes,
 * but never unlock/celebrate an uncommitted milestone. Scope changes establish a
 * baseline; changing task sets and initial loads must not replay celebrations. */
export function expeditionTransition(previous,current,scope,busy=false){
 const same=previous?.scope===scope&&previous.signature===signature(current);
 if(busy){
  const snapshot=same?previous:null;
  return {snapshot,display:snapshot?.model??null,revealed:[],gained:false};
 }
 if(current.state==='waiting')return {snapshot:null,display:current,revealed:[],gained:false};
 const snapshot={scope,signature:signature(current),model:current};
 const gained=Boolean(same&&current.done>previous.model.done);
 const revealed=gained?current.milestones.filter(m=>m.reached&&!previous.model.milestones.some(p=>p.id===m.id&&p.reached)).map(m=>m.id):[];
 return {snapshot,display:current,revealed,gained,fromPercent:gained?previous.model.percent:current.percent};
}
export function expeditionFinale(model,calendar,bonus,{demo=false,busy=false,companionBusy=false,enabled=false}={}){
 const data=bonus?.finale,otherWeek=Boolean(data&&(data.week!==calendar.week||data.year!==calendar.year));
 const complete=otherWeek?data.ready===true:Boolean(model&&model.total>0&&model.done===model.total);
 const claimed=Boolean(data?.finale);
 const available=(demo||Boolean(data))&&complete&&!busy&&!companionBusy&&(demo||enabled)&&!claimed;
 return {otherWeek,complete,claimed,available,visible:Boolean(model?.total||otherWeek||claimed)};
}
