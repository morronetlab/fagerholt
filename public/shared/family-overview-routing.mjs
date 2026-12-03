/** A+B.5: presentation-only routing. Never mutate the calendar, PDF cache,
 * progress keys or the source text. Critical parent-impact alerts may appear
 * in both previews; normal school communications have one primary home. */
import {DAYS,dayDate} from './calendar.mjs';
import {adultImpactType} from './adult-impact.mjs';
import {importantFamilyNotices} from './family-important-notices.mjs';

const clean=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim();
const norm=s=>clean(s).toLocaleLowerCase('nb-NO');
const tokens=s=>norm(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const school=x=>['school','municipal'].includes(x.kind);
const months=['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];
const dateRx=new RegExp('\\b('+DAYS.join('|')+')\\s+(\\d{1,2})\\.\\s*('+months.join('|')+')\\b','giu');
// Explicit calendar dates outrank weekday-only projection in the existing
// agenda. If several dates occur, retain the full notice without guessing.
export function overviewExplicitDate(text,calendar){
 const first=dayDate(calendar.year,calendar.week,0);
 const matches=[...clean(text).matchAll(dateRx)];
 if(!matches.length)return {date:null,ambiguous:false};
 const dates=new Set();
 for(const m of matches){
  const month=months.indexOf(norm(m[3])),number=Number(m[2]);
  const candidates=[calendar.year-1,calendar.year,calendar.year+1].map(y=>new Date(Date.UTC(y,month,number))).filter(d=>d.getUTCMonth()===month&&d.getUTCDate()===number);
  candidates.sort((a,b)=>Math.abs(a-Date.parse(first))-Math.abs(b-Date.parse(first)));
  const d=candidates[0];
  if(!d||DAYS[(d.getUTCDay()+6)%7]!==DAYS.find(x=>norm(x)===norm(m[1])))return {date:null,ambiguous:true};
  dates.add(d.toISOString().slice(0,10));
 }
 return dates.size===1?{date:[...dates][0],ambiguous:false}:{date:null,ambiguous:true};
}
const ordinary=/\b(?:innegym|utegym|gym|gymtøy|kroppsøving|svømming|svømmetime|lekser|leksebok|pennal|blyant|viskelær|matpakke|drikkeflaske|lue og votter)\b/iu;
const exceptional=/\b(?:lagedag|foreldremøte|utviklingssamtale|elevsamtale|fotografering|klassebilde|konsert|forestilling|turdag|utflukt|skogstur|skoletur|besøk|leirskole|karneval|avslutning|idrettsdag|skidag|påmelding|samtykke|frist|innleveringsfrist|avlyst|avlyses|utgår|flyttet|flyttes|endret|utsettes)\b/iu;
const routine=x=>ordinary.test(x.title)&&!exceptional.test(x.title);
const critical=x=>x.kind==='municipal'||!!adultImpactType(x.title)||x.important===true;
const shorten=(text,max=125)=>{
 const full=clean(text);
 if(full.length<=max)return full;
 // Do not split a numeric date, time, abbreviation or negate an instruction.
 const sentences=full.split(/(?<=[!?])\s+|(?<=[.])\s+(?=[A-ZÆØÅ])/u).filter(Boolean);
 const first=sentences[0]||full;
 if(first.length<=max&&first.length<full.length&&!/\d\.$/u.test(first))return first;
 // Keep the exact source fragment, visibly abbreviated, with a full-text disclosure.
 const cut=full.slice(0,max+1).replace(/\s+\S*$/u,'').trim();
 return cut&&cut.length<full.length?cut+' …':full;
};
function matchingGear(item,gear){
 const body=' '+tokens(item.title)+' ';
 const label=tokens(gear?.label).replace(/\s+(?:valgfritt|om mulig)$/u,'');
 return label.length>=5&&body.includes(' '+label+' ');
}
function compactSchool(item,gear=[]){
 const original=clean(item.title);
 // Only trim a packing suffix when the exact gear is already represented
 // by the same child's checklist. Full original remains accessible.
 const m=original.match(/^(.+?)\s*[-–:]\s*(?:husk|ta med)\s+(.+)$/iu);
 const covered=m&&gear.some(g=>matchingGear(item,g));
 const display=critical(item)?original:covered?m[1]:shorten(original);
 return {...item,fullTitle:original,displayTitle:display};
}
export function routeFamilyOverview({agenda,calendar,actualToday,briefingDate,summaries=new Map()}){
 const all=[...(agenda?.days||[]).flatMap(d=>(d.items||[]).map(x=>({...x,date:x.date??d.date}))),...(agenda?.undated||[])];
 const weekly=[],daily=[],seen=new Set();
 for(const item of all){
  if(!school(item)){if(item.date===briefingDate)daily.push(item);continue;}
  const explicit=overviewExplicitDate(item.title,calendar);
  const date=explicit.ambiguous?null:explicit.date||item.date||null;
  const entry={...item,date,weekWide:!date&&item.weekWide===true};
  const identity=[entry.kind,entry.childId||entry.scope,date||'',tokens(entry.title)].join('|');
  if(seen.has(identity))continue;seen.add(identity);
  const important=critical(entry),special=exceptional.test(entry.title)&&!routine(entry);
  const summary=summaries.get(entry.childId);
  const dayIndex=DAYS.findIndex((_,i)=>dayDate(calendar.year,calendar.week,i)===briefingDate);
  const gear=dayIndex===summary?.todayIndex?summary.todayBag:dayIndex===summary?.nextIndex?summary.bag:[];
  // A future explicit date cannot become a today's school activity.
  if(date===briefingDate||(explicit.ambiguous&&important&&item.date===briefingDate))daily.push(compactSchool({...entry,date:briefingDate},gear));
  // No ordinary fallback: future events/important communications have their
  // own slot; today's normal activities and routine notices stay in the day.
  if((!date||date>=actualToday)&&(important||(special&&date!==briefingDate))){
   const preparation=(summary?.weeklyBag||[]).find(g=>g.prepareBy&&(!date||g.prepareBy===date)&&matchingGear(entry,g));
   weekly.push({...compactSchool(entry),important:true,
    ...(preparation?{preparation:{label:preparation.label,checked:preparation.checked===true,due:preparation.prepareBy}}:{})});
  }
 }
 // Existing preview grouping preserves same-date municipal planning-day
 // coalescing and reserves a slot for medical information.
 const weeklyModel={days:[],undated:weekly,missingProfiles:agenda?.missingProfiles||[]};
 const notices=importantFamilyNotices(weeklyModel,{limit:3,today:actualToday});
 const dailyAgenda={...agenda,days:(agenda?.days||[]).map(d=>({...d,items:d.date===briefingDate?daily:[]}))};
 return {dailyAgenda,notices};
}
