import {dayDate,schoolCalendar} from '../shared/calendar.mjs';
import {expeditionWorld} from './expedition-core.mjs';
export function validExpeditionWeek(year,week){
 if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(week)||week<1||week>53)return false;
 const c=schoolCalendar(new Date(dayDate(year,week,0)+'T12:00:00Z'));
 return c.year===year&&c.week===week;
}
export function expeditionSeason(calendar){
 const date=dayDate(calendar.year,calendar.week,3),month=Number(date.slice(5,7)),day=Number(date.slice(8));
 if(month===12)return 'julelys';
 if(month===10&&day>=25)return 'høstlys';
 return [12,1,2].includes(month)?'vinter':[3,4,5].includes(month)?'vår':[6,7,8].includes(month)?'sommer':'høst';
}
const stories={
 forest:['Et kart ligger ved et gammelt tre.','Små lys danser under broen.','Krystaller glitrer inne i fjellet.','Bak fossen finner dere en hemmelig sti.','Skogen lyser opp. Dere fant veien sammen!'],
 stars:['En stjerne sender et vennlig signal.','Månestøvet glitrer langs veien.','En lilla tåke avslører nye stjerner.','En liten planet skjuler en lysende stein.','Stjernene danner et vakkert mønster.'],
 dragon:['En liten drage venter ved leiren.','Fjellpasset åpner seg mellom skyene.','I grotten gløder varme krystaller.','På toppen skimtes hele dalen.','Dragen viser dere sin hemmelige skatt.'],
 ocean:['En vennlig fisk viser veien fra havnen.','Korallene skinner i mange farger.','En musling skjuler en perle.','Et gammelt havpalass kommer til syne.','Havet glitrer rundt den funne skatten.'],
 winter:['Et varmt lys skinner fra vinterleiren.','Snøfnugg danser over isbroen.','Iskrystaller lyser som små stjerner.','På fjellet ser dere nordlyset.','En vinterjuvel lyser i snøen.'],
 sky:['En liten luftballong venter.','En bro av skyer fører videre.','Vinden spiller på magiske klokker.','Soløya skinner mellom skyene.','En regnbue viser veien hjem.'],
 robots:['En robot vinker fra verkstedet.','Byporten blinker i vennlige farger.','En liten oppfinnelse lyser i laboratoriet.','Energilyset når toppen av tårnet.','Byen feirer med lysende stjerner.'],
 desert:['Et kart viser veien fra teltleiren.','Sanddynene glitrer i sollyset.','En oase gir plass til en liten pause.','Tempelets mønstre avslører en sti.','En gyllen stein skinner i solnedgangen.']
};
export function localExpeditionPack(calendar){
 const w=expeditionWorld(calendar),season=expeditionSeason(calendar);
 return {year:calendar.year,week:calendar.week,themeId:w.id,season,title:w.name,intro:w.story,
 milestoneTitles:[...w.stops],milestoneStoryBeats:stories[w.id],discoveryTexts:[stories[w.id][1],stories[w.id][2],stories[w.id][3]],
 freeWeekText:'Utforsk verdenen i ditt eget tempo, eller ta en god pause.',holidayText:'Nyt ferien. Eventyrverdenen er åpen hvis du har lyst til å utforske.',completedText:stories[w.id][4],hasImage:false,source:'local'};
}
const safeText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[<>\u0000-\u001f\u007f]/u.test(v)&&!/(?:https?:|www\.|mailto:)/iu.test(v);
export const packFields={title:65,intro:180,freeWeekText:150,holidayText:150,completedText:150};
export const packLists={milestoneTitles:[5,30],milestoneStoryBeats:[5,130],discoveryTexts:[3,110]};
export function validatePackContent(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const output={};
 for(const [key,max] of Object.entries(packFields)){if(!safeText(input[key],max))return null;output[key]=input[key].trim();}
 for(const [key,[count,max]] of Object.entries(packLists)){const a=input[key];if(!Array.isArray(a)||a.length!==count||!a.every(v=>safeText(v,max)))return null;output[key]=a.map(v=>v.trim());}
 return output;
}
export function normalizeWeeklyPack(input,calendar){
 if(!validExpeditionWeek(calendar?.year,calendar?.week)||!input||input.year!==calendar.year||input.week!==calendar.week)return null;
 const local=localExpeditionPack(calendar),content=validatePackContent(input);
 if(!content||input.themeId!==local.themeId||input.season!==local.season||input.source!=='ai')return null;
 return {...local,...content,hasImage:input.hasImage===true,source:'ai'};
}
export function expeditionImagePath(calendar){return '/api/expedition-image?year='+calendar.year+'&week='+calendar.week;}
export function expeditionPresentation(expedition,pack){
 const milestones=expedition.milestones.map(m=>({...m,name:pack.milestoneTitles[m.art],story:pack.milestoneStoryBeats[m.art]}));
 const discovery=Math.min(3,Math.floor(expedition.percent/25));
 return {...expedition,milestones,next:milestones.find(m=>!m.reached)||null,discovery:discovery?pack.discoveryTexts[discovery-1]:null};
}
