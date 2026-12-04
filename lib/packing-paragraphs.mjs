import {DAYS} from '../public/shared/calendar.mjs';
import {groupNamesInText} from '../public/shared/group-scope.mjs';
const clean=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim();
const daysIn=s=>DAYS.filter(d=>new RegExp('\\b'+d+'\\b','iu').test(s));
const unsafeScope=s=>groupNamesInText(s).length||/\b(?:klasse|gruppe|gruppa)\s+[A-F]\b|\b[1-7][A-F]\b/iu.test(s);
const heading=/^(?:[\p{Lu}][\p{L} -]{1,42}):/u;
function paragraphs(page){
 const rows=[];
 for(const t of [...(page?.items||[])].filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&clean(t.text)).sort((a,b)=>a.y-b.y||a.x-b.x)){
  const row=rows.at(-1);
  if(row&&Math.abs(row.y-t.y)<3)row.tokens.push(t);
  else rows.push({y:t.y,tokens:[t]});
 }
 const blocks=[];let current=null;
 for(const row of rows){
  const tokens=row.tokens.sort((a,b)=>a.x-b.x);
  const text=clean(tokens.map(t=>t.text).join(' '));
  const separated=tokens.some((t,i)=>i&&t.x-tokens[i-1].x-(tokens[i-1].width||0)>Math.max(65,(page.width||600)*.12));
  if(separated){current=null;continue;}
  const x=tokens[0].x;
  if(heading.test(text)){
   current={text,y:row.y,x};blocks.push(current);continue;
  }
  if(!current||row.y-current.y>24||Math.abs(x-current.x)>55||/^(?:lekser|informasjon|læringsmål|oversikt|dette skjer fremover)\b/iu.test(text)){current=null;continue;}
  if(current.text.length+text.length>1400){current=null;continue;}
  current.text+=' '+text;current.y=row.y;
 }
 return blocks.map(b=>b.text);
}
export function paragraphPackingFacts(pages){
 const result=[];
 for(const [i,page] of (pages||[]).entries())for(const quote of paragraphs(page)){
  if(unsafeScope(quote))continue;
  const ds=daysIn(quote),day=ds.length===1?ds[0]:null;
  const add=(kind,label,days,note,match)=>result.push({kind,label,days,note,sourcePage:i+1,sourceQuote:quote,match});
  // "skal ha ... tilgjengelig på skolen" is standing equipment, not a guessed weekday.
  if(/\balle (?:elevene|barn(?:a|ene)) skal ha (?:et )?pennal med blyant og viskelær tilgjengelig på skolen\b/iu.test(quote))
   add('stationery','Pennal med blyant og viskelær',[],'Fast utstyr – skal være tilgjengelig på skolen.',/\b(?:pennal|blyant|viskelær)\b/iu);
  // Explicit clothing reminder with named outdoor days; not inferred from weather.
  if(ds.length&&/\b(?:minner|husk)\b.{0,65}\bvarme klær\b/iu.test(quote)&&/\b(?:lue og votter)\b/iu.test(quote)&&/\b(?:ute|utele[kc])\b/iu.test(quote))
   add('warm-clothes','Varme klær, gjerne lue og votter',ds,'Klær etter vær; uteaktivitet hvis været tillater det.',/^(?:varme klær|lue|votter|klær etter vær)(?:\b|$)/iu);
  // Permission to wear an item, even when the event/day is in an earlier sentence.
  if(day&&/\b(?:elevene|barna) kan ha på seg nisselue\b/iu.test(quote)&&/\b(?:hvis de har lyst|valgfritt|frivillig)\b/iu.test(quote)){
   const extra=/\bkle seg litt nissete\b/iu.test(quote);
   const note='Valgfritt'+(/\buten masker eller nisseskjegg\b/iu.test(quote)?' – uten masker eller nisseskjegg.':'.');
   add('santa-hat',extra?'Nisselue og eventuelt nissetøy (valgfritt)':'Nisselue (valgfritt)',[day],note,/\b(?:nisselue|nissetøy|nissete|nissedrakt|nisseskjegg|masker)\b/iu);
  }
  if(day&&/\bta gjerne med vanlig niste\b/iu.test(quote))
   add('lunch','Vanlig niste (valgfritt)',[day],'Anbefalt, også når det serveres mat.',/\b(?:niste|matpakke)\b/iu);
  // Only the explicit conditional reminder plus named glass and deadline qualifies.
  if(day&&/\brent,\s*gjennomsiktig glass\b/iu.test(quote)&&/\bde som ennå ikke har tatt med glass,?\s*må huske dette innen\b/iu.test(quote))
   add('glass','Rent, gjennomsiktig glass, for eksempel et tomt syltetøyglass',[day],'Kun hvis glasset ikke allerede er levert.',/\b(?:syltetøyglass|gjennomsiktig glass|tomt glass|glass)\b/iu);
  if(day&&/\b(?:fint|flott|bra) om alle elevene tar med seg en pose\b/iu.test(quote)&&/\bfrakte\b/iu.test(quote))
   add('carry-bag','Pose til å frakte det som lages (valgfritt)',[day],'Anbefalt av skolen.',/\bpose\b/iu);
 }
 return result;
}
// Remove only aliases corroborated by the same unscoped source paragraph.
// Preserve an already established preparation identity from an earlier repair.
export function applyParagraphPacking(plan,facts){
 const days={...plan.days},everyday=[...(plan.everyday||[])],provenance=[...(plan.provenance||[])];
 let recovered=0;
 const scoped=x=>!x?.group;
 const matches=(item,f)=>scoped(item)&&f.match.test(String(item?.label||''));
 for(const f of facts){
  const all=Object.values(days).flatMap(d=>d?.bring||[]).concat(everyday);
  const previous=all.find(x=>matches(x,f)&&x.prepareBy&&f.kind==='glass');
  const label=previous?.label||f.label;
  const entry={label,note:f.note,...(previous?.prepareBy?{prepareBy:previous.prepareBy}:{})};
  const targets=f.days.length?f.days:[];
  let changed=false;
  for(const d of DAYS){
   if(!days[d])continue;
   const old=days[d].bring||[];
   const filtered=old.filter(x=>!matches(x,f));
   const include=targets.includes(d)&&!days[d].closed;
   if(include)filtered.push(entry);
   if(JSON.stringify(old)!==JSON.stringify(filtered)){days[d]={...days[d],bring:filtered};changed=true;}
  }
  const old=JSON.stringify(everyday);
  const retained=everyday.filter(x=>!matches(x,f));
  if(!targets.length)retained.push(entry);
  everyday.splice(0,everyday.length,...retained);
  if(old!==JSON.stringify(everyday))changed=true;
  if(changed){recovered++;provenance.push({kind:'packing',day:targets.length===1?targets[0]:null,sourcePage:f.sourcePage,sourceQuote:f.sourceQuote});}
 }
 return {plan:{...plan,days,everyday,provenance},recovered};
}
// A repeated short event title can be collapsed only when the source names
// the same event on one day. Keep the detailed school paragraph as a note.
export function reconcileNamedEvents(plan,pages){
 const days={...plan.days},dayNotes={...(plan.dayNotes||{})};
 for(const page of pages||[])for(const quote of paragraphs(page)){
  const m=quote.match(/^([\p{L}][\p{L} -]{2,28}):/u),ds=daysIn(quote);
  if(!m||ds.length!==1||unsafeScope(quote))continue;
  const title=m[1],day=ds[0],value=days[day];
  if(!value||value.closed)continue;
  const key=s=>clean(s).toLocaleLowerCase('nb-NO').replace(/[.!?]+$/u,'');
  const base=key(title);
  const exact=x=>!x?.group&&key(typeof x==='string'?x:x?.title||x?.text)===base;
  const detailed=x=>!x?.group&&key(typeof x==='string'?x:x?.title||x?.text).startsWith(base+':');
  const events=value.events||[],matching=events.filter(x=>exact(x)||detailed(x));
  if(matching.length<2&&!(matching.length&&(dayNotes[day]||[]).some(exact)))continue;
  // Distinct clock times may describe separate activities: leave them alone.
  if(new Set(matching.map(x=>x.time).filter(Boolean)).size>1)continue;
  const first=matching.find(x=>x.time)||matching[0];
  const keep={...first,title};
  days[day]={...value,events:events.filter(x=>!matching.includes(x)).concat(keep)};
  const notes=(dayNotes[day]||[]).filter(x=>!exact(x)&&!detailed(x));
  if(!notes.some(x=>key(x?.text||x)===key(quote)))notes.push({text:quote});
  dayNotes[day]=notes;
 }
 return {...plan,days,dayNotes};
}
