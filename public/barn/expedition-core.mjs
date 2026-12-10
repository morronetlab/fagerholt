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
export function expeditionModel(model,calendar){
 const world=expeditionWorld(calendar);
 if(!model)return {state:'waiting',world,missions:[],milestones:[],total:0,done:0,percent:0,next:null};
 const missions=[...model.days.flatMap((d,i)=>d.missions.map(m=>({...m,day:d.day,dayIndex:i}))),...model.undated.map(m=>({...m,day:null,dayIndex:null}))];
 const total=missions.length,done=missions.filter(m=>m.done).length;
 const state=total===0?(model.days.every(d=>d.closed)?'holiday':'rest'):done===total?'complete':'active';
 const count=total?Math.min(5,total+1):0;
 const milestones=Array.from({length:count},(_,i)=>{
  const art=Math.round(i*4/(count-1)),threshold=Math.ceil(i*total/(count-1));
  return {id:i,name:world.stops[art],art,threshold,reached:done>=threshold};
 });
 return {state,world,missions,milestones,total,done,percent:total?Math.round(done*100/total):0,next:milestones.find(m=>!m.reached)||null};
}
