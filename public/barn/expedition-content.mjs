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

/** Versioned data-only scene vocabulary. No arbitrary CSS, markup, URLs or code. */
export const VISUAL_EFFECTS=Object.freeze(['fireflies','starlight','embers','bubbles','snow','clouds','sparks','dust','mist','rain','lightbeams','waterfall','spores','petals','aurora','crystals','lanterns','ripples']);
export const VISUAL_MOODS=Object.freeze(['warm','cool','dreamy','bright','twilight']);
const pointSchema={type:'object',additionalProperties:false,properties:{x:{type:'integer',minimum:15,maximum:85},y:{type:'integer',minimum:12,maximum:30}},required:['x','y']};
export const visualSchema={type:'object',additionalProperties:false,properties:{
 version:{type:'integer',enum:[1]},effects:{type:'array',minItems:1,maxItems:3,items:{type:'string',enum:[...VISUAL_EFFECTS]}},
 mood:{type:'string',enum:[...VISUAL_MOODS]},particleColor:{type:'string',pattern:'^#[0-9A-Fa-f]{6}
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const output={};
 for(const [key,max] of Object.entries(packFields)){if(!safeText(input[key],max))return null;output[key]=input[key].trim();}
 for(const [key,[count,max]] of Object.entries(packLists)){const a=input[key];if(!Array.isArray(a)||a.length!==count||!a.every(v=>safeText(v,max)))return null;output[key]=a.map(v=>v.trim());}
 const visual=validateExpeditionVisual(input.visual);if(visual)output.visual=visual;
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
},lightColor:{type:'string',pattern:'^#[0-9A-Fa-f]{6}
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
},
 route:{type:'array',minItems:3,maxItems:3,items:pointSchema}
},required:['version','effects','mood','particleColor','lightColor','route']};
const isColor=v=>typeof v==='string'&&/^#[0-9A-Fa-f]{6}$/.test(v);
const isInt=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export function validateExpeditionVisual(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||v.version!==1||!VISUAL_MOODS.includes(v.mood)||!isColor(v.particleColor)||!isColor(v.lightColor))return null;
 if(!Array.isArray(v.effects)||v.effects.length<1||v.effects.length>3||new Set(v.effects).size!==v.effects.length||!v.effects.every(e=>VISUAL_EFFECTS.includes(e)))return null;
 if(!Array.isArray(v.route)||v.route.length!==3||!v.route.every(p=>p&&typeof p==='object'&&isInt(p.x,15,85)&&isInt(p.y,12,30)))return null;
 return {version:1,effects:[...v.effects],mood:v.mood,particleColor:v.particleColor,lightColor:v.lightColor,route:v.route.map(p=>({x:p.x,y:p.y}))};
}
export const neutralExpeditionVisual=()=>({version:1,effects:['starlight'],mood:'dreamy',particleColor:'#fff2b5',lightColor:'#ffe4a4',route:[{x:15,y:13},{x:50,y:16},{x:85,y:13}]});
export function expeditionJourneyPosition(visual,percent){
 const route=(validateExpeditionVisual(visual)||neutralExpeditionVisual()).route;
 const n=Math.max(0,Math.min(100,Number.isFinite(percent)?percent:0))/50;
 const i=Math.min(1,Math.floor(n)),f=n-i;
 return {x:Math.round(route[i].x+(route[i+1].x-route[i].x)*f),y:Math.round(route[i].y+(route[i+1].y-route[i].y)*f)};
}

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
