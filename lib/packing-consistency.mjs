/** General conservative recovery of literal packing instructions.
 * No equipment dictionary. Source geometry establishes day; unknown context is
 * diagnostic, not a guessed packing task. Preserve original school wording. */
import {DAYS,dayDate} from '../public/shared/calendar.mjs';
import {groupNamesInText,groupLabel,targetGroupIds} from '../public/shared/group-scope.mjs';
import {paragraphPackingFacts,applyParagraphPacking,reconcileNamedEvents} from './packing-paragraphs.mjs';
export const PACKING_CONSISTENCY_VERSION=5;
const clean=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim();
const norm=s=>clean(s).toLocaleLowerCase('nb-NO');
const words=s=>norm(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const dayNames=s=>DAYS.filter(d=>new RegExp('(?:^|\\s)'+norm(d)+'(?:\\s|$)','u').test(words(s)));
const command=/\b(?:(?:ta|tar)\s+(?:gjerne\s+)?med(?:\s+seg)?|ha\s+med|husk(?:\s+å\s+(?:ta|ha)\s+med)?|pakk(?:\s+med)?|legg\s+i\s+sekken)\b/giu;
const optional=/\b(?:kan|gjerne|valgfritt|frivillig|om mulig|hvis mulig|(?:om|hvis|dersom) (?:du|dere|de|elevene) har mulighet|de som har mulighet|om dere ønsker|hvis (?:du|dere) (?:har|vil))\b/iu;
const negative=/\b(?:ikke|aldri|uten|trenger ikke|slipper)\b/iu;
const unclearAction=/^(?:å(?:\s|$)|at\b|dere\b|du\b|vi\b|det\b|les\b|lese\b|skriv\b|skrive\b|gjør\b|gjøre\b|øv\b|øve\b|møt\b|møte\b|kom\b|komme\b|lever\b|levere\b|svar\b|svare\b|meld\b|melde\b|sjekk\b|sjekke\b|signer\b|signere\b|hent\b|hente\b|gå\b|se\b|betal\b|betaling\b|frist\b|foreldremøte\b|utviklingssamtale\b|elevsamtale\b|påmelding\b|samtykke\b|oppmøte\b|tid\b|kl(?:okka)?\b|innen\b|seg\b|den\b|dem\b|på\b|til\b|av\b|med\b|for\b|ikke\b)/iu;
function localGroup(text){
 const groups=groupNamesInText(text);
 const classes=[...text.matchAll(/\b(?:klasse\s+|gruppe\s+)?([1-7][A-F])\b/gu)].map(m=>groupLabel(m[1],text)).filter(Boolean);
 const all=[...new Set([...groups,...classes])];
 if(all.length>1)return {ambiguous:true};
 if(all.length===1)return {group:all[0]};
 if(/\b(?:gruppe|gruppa|klasse|klassen)\s+[A-F]\b/iu.test(text)){
  const letter=text.match(/\b(?:gruppe|gruppa|klasse|klassen)\s+([A-F])\b/iu)?.[1];
  return {group:groupLabel(letter,text)||null,ambiguous:!groupLabel(letter,text)};
 }
 if(/\b(?:gruppe|gruppa|klasse|klassen)\b/iu.test(text)&&!/\b(?:hele klassen|alle grupper|alle i klassen)\b/iu.test(text))return {ambiguous:true};
 return {group:null};
}
export function literalPackingInstructions(text,{day=null,group=null,sourcePage=null}={}){
 const result=[];
 for(const sentence of clean(text).split(/(?<=[.!?;])\s+|\n/gu)){
  const matches=[...sentence.matchAll(command)];
  for(let i=0;i<matches.length;i++){
   const m=matches[i],before=sentence.slice(0,m.index),tail=sentence.slice(m.index+m[0].length,matches[i+1]?.index??sentence.length);
   const clause=before.slice(Math.max(0,before.length-90));
   if(negative.test(clause)||/\b(?:ikke|aldri)\b/iu.test(tail))continue;
   // Do not turn a narrative about what adults/teachers bring into pupil gear.
   if(/\b(?:lærer(?:en|ne)?|skolen|vi voksne|foresatte)\s+(?:skal|vil|må|kan)\s*$/iu.test(clause))continue;
   const direct=m[0].toLocaleLowerCase('nb-NO');
   if(direct==='husk'&&unclearAction.test(tail.trim()))continue;
   if(direct==='ha med'&&!/\b(?:må|skal|kan|bør|husk å)\s*$/iu.test(clause)&&clause.trim()&&!/(?:^|:)\s*$/u.test(clause))continue;
   const scope=localGroup(sentence);
   if(scope.ambiguous||(group&&scope.group&&norm(group)!==norm(scope.group)))continue;
   const mentioned=dayNames(sentence);
   if(mentioned.length>1||(day&&mentioned.length&&mentioned[0]!==day))continue;
   if(/\b(?:neste|forrige)\s+uke\b/iu.test(sentence))continue;
   let object=clean(tail).replace(/[.!?;:]+$/u,'').replace(/\s+(?:på|til|innen)\s+(?:mandag|tirsdag|onsdag|torsdag|fredag)\b.*$/iu,'')
    .replace(/\s+(?:hver(?: eneste)? dag|daglig|alle (?:skole)?dager|hele uka)\b.*$/iu,'')
    .replace(/\s+(?:slik at|fordi|sånn at|som vi skal|som skal brukes|til bruk|til lagedagen|til det du lager)\b.*$/iu,'')
    .replace(/\s*,?\s*(?:om mulig|hvis mulig|(?:om|hvis|dersom) (?:du|dere|de|elevene) har mulighet)\s*$/iu,'')
    .replace(/\s+denne\s+(?:mandagen|tirsdagen|onsdagen|torsdagen|fredagen)(?:\s+også)?\s*$/iu,'').replace(/\s*,?\s*(?:hvis|dersom)\b.*$/iu,'').replace(/^[\s:–-]+/u,'').trim();
   if(!object||/[,;:]$/u.test(object)||unclearAction.test(object)||object.length>150||object.split(/\s+/u).length>24||!/\p{L}/u.test(object))continue;
   // An example is not an additional item. Keep alternatives and modifiers verbatim.
   const parts=/\b(?:for eksempel|f\.?\s*eks\.?|eller)\b/iu.test(object)?[object]:object.split(/\s+og\s+/iu);
   const every=/\b(?:hver(?: eneste)? dag|daglig|alle (?:skole)?dager|hele uka)\b/iu.test(sentence);
   const isOptional=optional.test(sentence);
   for(let part of parts){
    part=part.replace(/^(?:en|et|ei)\s+/iu,'').trim();
    if(!part||/^(?:en|et|ei|tom|tomt|tomme|rent|ren|rene|varm|varme|vanlig)$/iu.test(part)||unclearAction.test(part)||part.length<2)continue;
    const label=part[0].toLocaleUpperCase('nb-NO')+part.slice(1)+(isOptional?' (valgfritt)':'');
    result.push({label,day:mentioned[0]||day,group:scope.group||group||null,every,sourcePage,sourceQuote:sentence,optional:isOptional});
   }
  }
 }
 return result;
}
const plain=s=>words(String(s||'').replace(/\s*\(valgfritt\)$/iu,'').replace(/^(?:en|et|ei)\s+/iu,'')).replace(/\b(for eksempel|f eks) (?:en|et|ei) /gu,'$1 ');
// Ignore only grammatical wrappers, not arbitrary adjectives, substrings,
// quantities, specific alternatives or different kinds of equipment.
const packingIdentity=label=>plain(label)
 .replace(/^(?:ta med |ha med |husk |egen |eget |egne |en |et |ei )+/u,'')
 .replace(/(?: om mulig| hvis mulig| valgfritt)$/u,'')
 .replace(/ eller lignende(?: denne(?: uka| uken| dagen)?)?$/u,'').trim();
const equivalent=(a,b)=>{
 const x=plain(a),y=plain(b);
 if(!x||!y)return false;
 const aKey=packingIdentity(a),bKey=packingIdentity(b);
 if(aKey&&aKey===bKey)return true;
 // An example may match a more concise original AI label. Never merge by a
 // single shared adjective or short substring.
 return x===y||(Math.min(x.length,y.length)>=5&&(' '+x+' ').includes(' '+y+' ')&&/\b(?:for eksempel|f eks)\b/u.test(x))||
  (Math.min(x.length,y.length)>=5&&(' '+y+' ').includes(' '+x+' ')&&/\b(?:for eksempel|f eks)\b/u.test(y));
};
const scopeKey=g=>{const ids=targetGroupIds(g);return ids?.sort().join('|')||norm(g);};
const sameScope=(a,b)=>scopeKey(a)===scopeKey(b);
function sourceLines(items){
 const rows=[];
 for(const token of [...items].sort((a,b)=>a.y-b.y||a.x-b.x)){
  const last=rows.at(-1);
  if(last&&Math.abs(last.y-token.y)<3)last.parts.push(token);
  else rows.push({y:token.y,parts:[token]});
 }
 return rows.map(row=>({...row,x:Math.min(...row.parts.map(t=>t.x)),text:row.parts.sort((a,b)=>a.x-b.x).map(t=>t.text).join(' ')}));
}
// A weekday header may include its numeric date. Never treat narrative
// text as a header. Complete five-column alignment is still required.
const exactDay=s=>DAYS.find(d=>new RegExp('^'+norm(d)+'(?:\\s+\\d{1,2}\\.\\d{1,2}(?:\\.\\d{2,4})?\\.?)?[:.]?
export function genericPackingFromPages(pages){
 const candidates=[];
 for(const [pi,page] of (pages||[]).entries()){
  const tokens=(page.items||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&clean(t.text));
  if(!tokens.length)continue;
  const headers=tokens.filter(t=>exactDay(t.text));
  const consumed=new Set();
  // Only complete weekday header rows establish a table. Split by geometric
  // column boundaries, never combine neighboring columns.
  for(const first of headers.filter(t=>exactDay(t.text)==='Mandag')){
   const row=[first];
   for(const day of DAYS.slice(1)){
    const next=headers.find(t=>exactDay(t.text)===day&&Math.abs(t.y-first.y)<4&&t.x>row.at(-1).x+25);
    if(!next)break;row.push(next);
   }
   if(row.length!==5)continue;
   const bounds=[Math.max(0,row[0].x-8),...row.slice(1).map(h=>h.x-8),Math.min(page.width||Infinity,row[4].x+(row[4].x-row[3].x))];
   const nextHeader=headers.filter(t=>t.y>first.y+12).reduce((min,t)=>Math.min(min,t.y),Infinity);
   for(let i=0;i<5;i++){
    const cell=tokens.filter(t=>t.x>=bounds[i]&&t.x<bounds[i+1]&&t.y>first.y+8&&t.y<Math.min(first.y+180,nextHeader));
    for(const t of cell)consumed.add(t);
    const lines=sourceLines(cell);
    for(const line of lines){
     // Join only a tightly aligned continuation; do not borrow another instruction.
     let combined=line.text,prev=line;
     for(const next of lines.slice(lines.indexOf(line)+1,lines.indexOf(line)+4)){
      if(next.y-prev.y>16||Math.abs(next.x-line.x)>18||/[.!?;]$/u.test(combined)||/\b(?:ta med|husk|ha med)\b/iu.test(next.text)||/^[\p{Lu}]/u.test(next.text))break;
      combined+=' '+next.text;prev=next;
     }
     const cellScope=localGroup(lines.map(l=>l.text).join(' '));
     if(cellScope.ambiguous)continue;
     candidates.push(...literalPackingInstructions(combined,{day:DAYS[i],group:cellScope.group,sourcePage:pi+1}));
    }
   }
  }
  const lines=sourceLines(tokens.filter(t=>!consumed.has(t)));
  // Direct weekday instructions and adjacent weekday heading/paragraph only.
  // Do not carry a day or a group across a distant section.
  for(let i=0;i<lines.length;i++){
   const line=lines[i],prior=lines.slice(Math.max(0,i-2),i).filter(prev=>line.y-prev.y<=32&&Math.abs(line.x-prev.x)<=22);
   const anchor=[...prior].reverse().find(prev=>exactDay(prev.text)||dayNames(prev.text).length===1&&/^(?:mandag|tirsdag|onsdag|torsdag|fredag)\b/iu.test(prev.text));
   const local=anchor?prior.slice(prior.indexOf(anchor)):[],context=[...local.map(x=>x.text),line.text].join(' ');
   const mentioned=dayNames(context),heading=anchor&&mentioned.length===1?mentioned[0]:null;
   if(anchor&&!heading)continue;
   // Multiple horizontally distinct pieces are unsafe as a prose paragraph.
   if(line.parts.some((t,j)=>j&&t.x-(line.parts[j-1].x+(line.parts[j-1].width||0))>Math.max(70,(page.width||600)*.15)))continue;
   const scope=localGroup(context);
   if(scope.ambiguous)continue;
   candidates.push(...literalPackingInstructions(line.text,{day:heading,group:scope.group,sourcePage:pi+1}).map(x=>({...x,sourceQuote:heading?context:x.sourceQuote})));
  }
 }
 const unique=new Map();
 for(const item of candidates){
  const key=[item.day||'',item.every,scopeKey(item.group),plain(item.label)].join('|');
  if(!unique.has(key))unique.set(key,item);
 }
 return [...unique.values()];
}
// Verify existing event/day-note provenance against a bounded block of the
// original positioned text. The AI's chosen day or item alone is never proof.
// The text on the page must contain the actual instruction and weekday in
// the same local block. This also handles hanging indents and line wrapping.
function localSourceBlocks(page){
 const lines=sourceLines((page.items||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&clean(t.text)));
 const blocks=[];
 const separated=line=>line.parts.some((t,j)=>j&&t.x-(line.parts[j-1].x+(line.parts[j-1].width||0))>Math.max(65,(page.width||600)*.12));
 for(let i=0;i<lines.length;i++){
  const first=lines[i];
  if(separated(first))continue;
  const parts=[first.text];
  blocks.push(first.text);
  for(let j=i+1;j<Math.min(lines.length,i+5);j++){
   const prev=lines[j-1],line=lines[j];
   if(separated(line)||line.y-prev.y>23||line.y-prev.y<3||Math.abs(line.x-first.x)>55)break;
   // Never cross a different weekday or a new explicit group paragraph.
   if(dayNames(line.text).some(d=>!dayNames(parts.join(' ')).includes(d))&&dayNames(parts.join(' ')).length)break;
   if(/^(?:mandag|tirsdag|onsdag|torsdag|fredag)\b/iu.test(line.text))break;
   const scope=localGroup(parts.join(' ')),nextScope=localGroup(line.text);
   if(scope.ambiguous||nextScope.ambiguous||nextScope.group&&!sameScope(scope.group,nextScope.group))break;
   parts.push(line.text);blocks.push(parts.join(' '));
  }
 }
 return blocks;
}
const months=['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];
function explicitDates(text,plan){
 if(!Number.isInteger(plan.year)||!Number.isInteger(plan.week))return [];
 const start=dayDate(plan.year,plan.week,0);
 const found=[];
 const pattern=new RegExp('\\b('+DAYS.join('|')+')\\s+(\\d{1,2})\\.\\s*('+months.join('|')+')\\b','giu');
 for(const m of text.matchAll(pattern)){
  const month=months.indexOf(norm(m[3])),date=Number(m[2]);
  // Select nearest calendar year, including ISO-week rollover.
  const candidates=[plan.year-1,plan.year,plan.year+1].map(year=>new Date(Date.UTC(year,month,date))).filter(d=>d.getUTCMonth()===month&&d.getUTCDate()===date);
  candidates.sort((a,b)=>Math.abs(a-Date.parse(start))-Math.abs(b-Date.parse(start)));
  if(candidates[0]&&DAYS[(candidates[0].getUTCDay()+6)%7]===DAYS.find(day=>norm(day)===norm(m[1])))found.push(candidates[0].toISOString().slice(0,10));
  else found.push('invalid');
 }
 return [...new Set(found)];
}
function flexibleDeadline(block,plan){
 const dates=explicitDates(block,plan);
 if(dates.length!==1||dates[0]==='invalid')return null;
 const due=dates[0];
 if(due<dayDate(plan.year,plan.week,0))return null;
 // Resolve an explicit reference to the named event in the same paragraph.
 // Do not use a future event date alone as an equipment deadline.
 const named=block.match(/^([\p{L}][\p{L}\s-]{1,30}):/u)?.[1]?.trim();
 const until=block.match(/\binnen\s+([\p{L}]+)\b/iu)?.[1];
 const base=s=>norm(s).replace(/(?:en|et|a)$/u,'');
 if(named&&until&&base(named)===base(until))return due;
 return null;
}
function provenancePacking(plan,pages){
 const result=[],byPage=new Map();
 for(const ref of plan.provenance||[]){
  if(!['event','day-note','notice'].includes(ref.kind)||!DAYS.includes(ref.day)||!Number.isInteger(ref.sourcePage))continue;
  const page=pages[ref.sourcePage-1];
  const quote=clean(ref.sourceQuote),quoteWords=words(quote);
  if(!page||quoteWords.length<12||dayNames(quote).length!==1||dayNames(quote)[0]!==ref.day)continue;
  if(!byPage.has(ref.sourcePage))byPage.set(ref.sourcePage,localSourceBlocks(page));
  const matches=byPage.get(ref.sourcePage).filter(block=>(' '+words(block)+' ').includes(' '+quoteWords+' '));
  // Match the whole literal quote locally, not separate keywords anywhere on a page.
  for(const block of matches){
   if(dayNames(block).length!==1||dayNames(block)[0]!==ref.day)continue;
   const scope=localGroup(block);
   if(scope.ambiguous)continue;
   const dates=explicitDates(block,plan);
   if(dates.length>1||dates.includes('invalid'))continue;
   const preparation=flexibleDeadline(block,plan);
   const expected=dayDate(plan.year,plan.week,DAYS.indexOf(ref.day));
   if(dates.length&&dates[0]!==expected&&!preparation)continue;
   const quoted=literalPackingInstructions(quote,{day:ref.day,group:scope.group,sourcePage:ref.sourcePage});
   const actual=literalPackingInstructions(block,{day:ref.day,group:scope.group,sourcePage:ref.sourcePage});
   for(const item of actual){
    if(!quoted.some(q=>sameScope(q.group,item.group)&&equivalent(q.label,item.label)&&q.optional===item.optional))continue;
    const notes=[...(plan.days[ref.day]?.events||[]),...(plan.dayNotes?.[ref.day]||[])];
    if(!notes.some(note=>{
     const value=typeof note==='string'?note:note.title||note.text||'';
     // Require an existing day-scoped instruction with matching source group;
     // a missing or wrong group in AI output cannot broaden a source instruction.
     if(!sameScope(note?.group, item.group))return false;
     return literalPackingInstructions(value,{day:ref.day,group:item.group}).some(n=>equivalent(n.label,item.label)&&n.optional===item.optional);
    }))continue;
    result.push({...item,sourceQuote:quote,...(preparation?{prepareBy:preparation,sourceBlock:block}: {})});
   }
  }
 }
 return result;
}
export function reconcilePacking(plan,pages=[]){
 if(!plan?.days)return plan;
 const recoveredProvenance=provenancePacking(plan,pages);
 const original=[...recoveredProvenance,...genericPackingFromPages(pages)];
 const days={...plan.days},everyday=[...(plan.everyday||[])],provenance=[...(plan.provenance||[])],dayNotes={...(plan.dayNotes||{})},notices=[...(plan.notices||[])];
 let recovered=0;
 const pending=[];
 const coverage=[];
 const has=(list,item)=>list.some(x=>sameScope(x.group,item.group)&&equivalent(x.label,item.label));
 const add=(list,item)=>{if(has(list,item))return false;list.push({label:item.label,...(item.group?{group:item.group}:{} )});return true;};
 for(const item of original){
  if(item.prepareBy){
   const due=item.prepareBy;
   const note='Leveres én gang innen '+new Intl.DateTimeFormat('nb-NO',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(due+'T12:00:00Z'))+'.';
   // A preparation may be done on any open school day before its real deadline.
   // All eligible rows share one completion key (prepareBy), not five tasks.
   let added=false;
   for(const [i,d] of DAYS.entries()){
    if(dayDate(plan.year,plan.week,i)>due||!days[d]||days[d].closed)continue;
    const bring=[...(days[d].bring||[])];
    const index=bring.findIndex(x=>sameScope(x.group,item.group)&&equivalent(x.label,item.label));
    if(index<0){bring.push({label:item.label,note,prepareBy:due,...(item.group?{group:item.group}:{})});added=true;}
    else if(bring[index].prepareBy!==due){bring[index]={...bring[index],note,prepareBy:due};added=true;}
    days[d]={...days[d],bring};
   }
   if(added){recovered++;provenance.push({kind:'packing',day:null,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
   // Move an AI event wrongly placed in this week into a source-backed
   // general reminder. Do not alter unrelated events/notes.
   const expected=dayDate(plan.year,plan.week,DAYS.indexOf(item.day));
   if(due!==expected){
    const related=n=>sameScope(n?.group,item.group)&&literalPackingInstructions(typeof n==='string'?n:n?.title||n?.text||'',{day:item.day,group:item.group}).some(x=>equivalent(x.label,item.label));
    days[item.day]={...days[item.day],events:(days[item.day].events||[]).filter(n=>!related(n))};
    dayNotes[item.day]=(dayNotes[item.day]||[]).filter(n=>!related(n));
    const text=item.sourceBlock;
    if(!notices.some(n=>norm(typeof n==='string'?n:n.text)===norm(text)))notices.push(item.group?{text,group:item.group}:text);
   }
   coverage.push(item);continue;
  }
  // Do not let a generic weekday-only extractor override a verified deadline.
  if(recoveredProvenance.some(p=>p.prepareBy&&sameScope(p.group,item.group)&&equivalent(p.label,item.label)))continue;
  const dates=explicitDates(item.sourceQuote||'',plan);
  if(dates.length&&(!item.day||dates.length!==1||dates[0]!==dayDate(plan.year,plan.week,DAYS.indexOf(item.day)))){pending.push({item,reason:'ambiguous'});continue;}
  // A group-scoped or ambiguous day must never become common equipment.
  if(!item.day&&!item.every){
   // A wrapped source instruction may have been resolved by verified provenance.
   if(!original.some(other=>other.day&&sameScope(other.group,item.group)&&equivalent(other.label,item.label)))pending.push({item,reason:'unresolved'});
   continue;
  }
  if(item.day&&(!days[item.day]||days[item.day].closed)){pending.push({item,reason:'ambiguous'});continue;}
  if(item.every&&!item.day){
   if(add(everyday,item)){recovered++;provenance.push({kind:'packing',day:null,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
  }else{
   const day=days[item.day];
   const bring=[...(day.bring||[])];
   if(!has(everyday,item)&&add(bring,item)){days[item.day]={...day,bring};recovered++;provenance.push({kind:'packing',day:item.day,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
  }
  coverage.push(item);
 }
 // Repair duplicates already present in older caches, but only when a
 // day/group/period-specific literal PDF candidate corroborates the identity.
 // Retain an existing concise label exactly: packingFingerprint uses it.
 const dedupe=(list,day)=>{
  const eligible=coverage.filter(x=>day===null?x.every&&!x.day:!x.every&&x.day===day&&!x.prepareBy);
  const result=[];
  for(const item of list){
   const key=packingIdentity(item.label);
   const source=key&&eligible.find(x=>sameScope(x.group,item.group)&&packingIdentity(x.label)===key);
   if(!source||item.prepareBy){result.push(item);continue;}
   const at=result.findIndex(x=>!x.prepareBy&&sameScope(x.group,item.group)&&packingIdentity(x.label)===key);
   const withOptional=x=>source.optional&&!/\bvalgfritt\b/iu.test(x.label)&&!/\b(?:valgfritt|om mulig)\b/iu.test(x.note||'')?
    {...x,note:[x.note,'Valgfritt – om mulig.'].filter(Boolean).join(' ')}:x;
   if(at<0){result.push(withOptional(item));continue;}
   const previous=result[at];
   // Keep the shorter existing label (tie: original order); preserve its
   // exact spelling and group so existing completion keys still resolve.
   const preferred=clean(item.label).length<clean(previous.label).length?item:previous;
   result[at]=withOptional(preferred);
  }
  return result;
 };
 for(const day of DAYS){
  if(!Array.isArray(days[day]?.bring))continue;
  days[day]={...days[day],bring:dedupe(days[day].bring,day)};
 }
 const uniqueEveryday=dedupe(everyday,null);
 everyday.splice(0,everyday.length,...uniqueEveryday);
 // Audit AFTER all source-backed repairs; require actual item coverage,
 // not merely the existence of a matching paragraph rule.
 const facts=paragraphPackingFacts(pages);
 const fixed=applyParagraphPacking({...plan,days,everyday,dayNotes,notices,provenance},facts);
 const normalized=reconcileNamedEvents(fixed.plan,pages);
 const finalDays=normalized.days,finalEveryday=normalized.everyday;
 const factsCover=(item,day,sourceOnly=false)=>facts.some(f=>{
  if(item.group||!f.match.test(item.label)||!f.match.test(f.label))return false;
  // A broad equipment alias alone is not enough to resolve an undated fact.
  // Both instructions must refer to the same documented paragraph.
  if(sourceOnly&&(item.sourcePage!==f.sourcePage||!words(f.sourceQuote).includes(words(item.sourceQuote))))return false;
  if(day&&!f.days.includes(day)&&f.days.length)return false;
  if(item.every&&f.days.length)return false;
  const targets=f.days.length?f.days:[null];
  return targets.every(d=>d&&finalDays[d]?.closed?false:
   (d?finalDays[d]?.bring||[]:finalEveryday).some(x=>!x.group&&f.match.test(x.label)&&
    (equivalent(x.label,f.label)||f.kind==='glass'&&x.prepareBy)));
 });
 const actuallyCovered=(item,day)=>has(finalEveryday,item)||Boolean(day&&has(finalDays[day]?.bring||[],item))||factsCover(item,day);
 const containsSourceFragment=(a,b)=>words(a.sourceQuote).includes(words(b.sourceQuote))&&equivalent(a.label,b.label);
 const unresolvedKeys=new Set(),ambiguousKeys=new Set(),missingKeys=new Set(),details=[];
 const addDetail=(set,kind,item,day)=>{const key=[day||'',scopeKey(item.group),plain(item.label)].join('|');if(set.has(key))return;set.add(key);
  // Private diagnostic metadata only. No original quotes/labels in public audit.
  details.push({kind,day:day||null,sourcePage:item.sourcePage||null,groupScoped:Boolean(item.group)});
 };
 for(const {item,reason} of pending){
  if(factsCover(item,item.day,true))continue;
  if(reason==='unresolved'&&!item.group&&original.some(x=>x.day&&x.sourcePage===item.sourcePage&&containsSourceFragment(x,item)&&actuallyCovered(x,x.day)))continue;
  // A future-date/closed-day ambiguity must never be excused by another day's item.
  if(reason==='unresolved'&&coverage.some(x=>sameScope(x.group,item.group)&&equivalent(x.label,item.label)&&actuallyCovered(x,x.day)))continue;
  addDetail(reason==='ambiguous'?ambiguousKeys:unresolvedKeys,reason,item,item.day);
 }
 for(const day of DAYS){
  for(const note of [...(finalDays[day]?.events||[]),...(normalized.dayNotes?.[day]||[])]){
   const text=typeof note==='string'?note:note.title||note.text||'';
   for(const item of literalPackingInstructions(text,{day,group:note?.group||null})){
    if(actuallyCovered(item,day))continue;
    addDetail(missingKeys,'missing',item,day);
   }
  }
 }
 const missing=missingKeys.size,unresolved=unresolvedKeys.size,ambiguous=ambiguousKeys.size;
 const verified=pages.some(p=>(p.items||[]).some(x=>clean(x.text)));
 return {...normalized,packingConsistencyVersion:PACKING_CONSISTENCY_VERSION,
  packingAudit:{status:!verified?'unverified':missing||unresolved||ambiguous?'attention':'ok',recovered:recovered+fixed.recovered,missing,unresolved,ambiguous,sourceFacts:coverage.length+facts.length,details:details.slice(0,60)}};
}
,'u').test(norm(s)))||null;
export function genericPackingFromPages(pages){
 const candidates=[];
 for(const [pi,page] of (pages||[]).entries()){
  const tokens=(page.items||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&clean(t.text));
  if(!tokens.length)continue;
  const headers=tokens.filter(t=>exactDay(t.text));
  const consumed=new Set();
  // Only complete weekday header rows establish a table. Split by geometric
  // column boundaries, never combine neighboring columns.
  for(const first of headers.filter(t=>exactDay(t.text)==='Mandag')){
   const row=[first];
   for(const day of DAYS.slice(1)){
    const next=headers.find(t=>exactDay(t.text)===day&&Math.abs(t.y-first.y)<4&&t.x>row.at(-1).x+25);
    if(!next)break;row.push(next);
   }
   if(row.length!==5)continue;
   const bounds=[Math.max(0,row[0].x-(row[1].x-row[0].x)*.48),...row.slice(1).map((h,i)=>(row[i].x+h.x)/2),Math.min(page.width||Infinity,row[4].x+(row[4].x-row[3].x)*.55)];
   const nextHeader=headers.filter(t=>t.y>first.y+12).reduce((min,t)=>Math.min(min,t.y),Infinity);
   for(let i=0;i<5;i++){
    const cell=tokens.filter(t=>t.x>=bounds[i]&&t.x<bounds[i+1]&&t.y>first.y+8&&t.y<Math.min(first.y+180,nextHeader));
    for(const t of cell)consumed.add(t);
    const lines=sourceLines(cell);
    for(const line of lines){
     // Join only a tightly aligned continuation; do not borrow another instruction.
     const next=lines[lines.indexOf(line)+1];
     const combined=next&&next.y-line.y<=16&&Math.abs(next.x-line.x)<=18&&!/[.!?;]$/u.test(line.text)&&!/\b(?:ta med|husk|ha med)\b/iu.test(next.text)?line.text+' '+next.text:line.text;
     const cellScope=localGroup(lines.map(l=>l.text).join(' '));
     if(cellScope.ambiguous)continue;
     candidates.push(...literalPackingInstructions(combined,{day:DAYS[i],group:cellScope.group,sourcePage:pi+1}));
    }
   }
  }
  const lines=sourceLines(tokens.filter(t=>!consumed.has(t)));
  // Direct weekday instructions and adjacent weekday heading/paragraph only.
  // Do not carry a day or a group across a distant section.
  for(let i=0;i<lines.length;i++){
   const line=lines[i],prior=lines.slice(Math.max(0,i-2),i).filter(prev=>line.y-prev.y<=32&&Math.abs(line.x-prev.x)<=22);
   const anchor=[...prior].reverse().find(prev=>exactDay(prev.text)||dayNames(prev.text).length===1&&/^(?:mandag|tirsdag|onsdag|torsdag|fredag)\b/iu.test(prev.text));
   const local=anchor?prior.slice(prior.indexOf(anchor)):[],context=[...local.map(x=>x.text),line.text].join(' ');
   const mentioned=dayNames(context),heading=anchor&&mentioned.length===1?mentioned[0]:null;
   if(anchor&&!heading)continue;
   // Multiple horizontally distinct pieces are unsafe as a prose paragraph.
   if(line.parts.some((t,j)=>j&&t.x-(line.parts[j-1].x+(line.parts[j-1].width||0))>Math.max(70,(page.width||600)*.15)))continue;
   const scope=localGroup(context);
   if(scope.ambiguous)continue;
   candidates.push(...literalPackingInstructions(line.text,{day:heading,group:scope.group,sourcePage:pi+1}).map(x=>({...x,sourceQuote:heading?context:x.sourceQuote})));
  }
 }
 const unique=new Map();
 for(const item of candidates){
  const key=[item.day||'',item.every,scopeKey(item.group),plain(item.label)].join('|');
  if(!unique.has(key))unique.set(key,item);
 }
 return [...unique.values()];
}
// Verify existing event/day-note provenance against a bounded block of the
// original positioned text. The AI's chosen day or item alone is never proof.
// The text on the page must contain the actual instruction and weekday in
// the same local block. This also handles hanging indents and line wrapping.
function localSourceBlocks(page){
 const lines=sourceLines((page.items||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&clean(t.text)));
 const blocks=[];
 const separated=line=>line.parts.some((t,j)=>j&&t.x-(line.parts[j-1].x+(line.parts[j-1].width||0))>Math.max(65,(page.width||600)*.12));
 for(let i=0;i<lines.length;i++){
  const first=lines[i];
  if(separated(first))continue;
  const parts=[first.text];
  blocks.push(first.text);
  for(let j=i+1;j<Math.min(lines.length,i+5);j++){
   const prev=lines[j-1],line=lines[j];
   if(separated(line)||line.y-prev.y>23||line.y-prev.y<3||Math.abs(line.x-first.x)>55)break;
   // Never cross a different weekday or a new explicit group paragraph.
   if(dayNames(line.text).some(d=>!dayNames(parts.join(' ')).includes(d))&&dayNames(parts.join(' ')).length)break;
   if(/^(?:mandag|tirsdag|onsdag|torsdag|fredag)\b/iu.test(line.text))break;
   const scope=localGroup(parts.join(' ')),nextScope=localGroup(line.text);
   if(scope.ambiguous||nextScope.ambiguous||nextScope.group&&!sameScope(scope.group,nextScope.group))break;
   parts.push(line.text);blocks.push(parts.join(' '));
  }
 }
 return blocks;
}
const months=['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];
function explicitDates(text,plan){
 if(!Number.isInteger(plan.year)||!Number.isInteger(plan.week))return [];
 const start=dayDate(plan.year,plan.week,0);
 const found=[];
 const pattern=new RegExp('\\b('+DAYS.join('|')+')\\s+(\\d{1,2})\\.\\s*('+months.join('|')+')\\b','giu');
 for(const m of text.matchAll(pattern)){
  const month=months.indexOf(norm(m[3])),date=Number(m[2]);
  // Select nearest calendar year, including ISO-week rollover.
  const candidates=[plan.year-1,plan.year,plan.year+1].map(year=>new Date(Date.UTC(year,month,date))).filter(d=>d.getUTCMonth()===month&&d.getUTCDate()===date);
  candidates.sort((a,b)=>Math.abs(a-Date.parse(start))-Math.abs(b-Date.parse(start)));
  if(candidates[0]&&DAYS[(candidates[0].getUTCDay()+6)%7]===DAYS.find(day=>norm(day)===norm(m[1])))found.push(candidates[0].toISOString().slice(0,10));
  else found.push('invalid');
 }
 return [...new Set(found)];
}
function flexibleDeadline(block,plan){
 const dates=explicitDates(block,plan);
 if(dates.length!==1||dates[0]==='invalid')return null;
 const due=dates[0];
 if(due<dayDate(plan.year,plan.week,0))return null;
 // Resolve an explicit reference to the named event in the same paragraph.
 // Do not use a future event date alone as an equipment deadline.
 const named=block.match(/^([\p{L}][\p{L}\s-]{1,30}):/u)?.[1]?.trim();
 const until=block.match(/\binnen\s+([\p{L}]+)\b/iu)?.[1];
 const base=s=>norm(s).replace(/(?:en|et|a)$/u,'');
 if(named&&until&&base(named)===base(until))return due;
 return null;
}
function provenancePacking(plan,pages){
 const result=[],byPage=new Map();
 for(const ref of plan.provenance||[]){
  if(!['event','day-note','notice'].includes(ref.kind)||!DAYS.includes(ref.day)||!Number.isInteger(ref.sourcePage))continue;
  const page=pages[ref.sourcePage-1];
  const quote=clean(ref.sourceQuote),quoteWords=words(quote);
  if(!page||quoteWords.length<12||dayNames(quote).length!==1||dayNames(quote)[0]!==ref.day)continue;
  if(!byPage.has(ref.sourcePage))byPage.set(ref.sourcePage,localSourceBlocks(page));
  const matches=byPage.get(ref.sourcePage).filter(block=>(' '+words(block)+' ').includes(' '+quoteWords+' '));
  // Match the whole literal quote locally, not separate keywords anywhere on a page.
  for(const block of matches){
   if(dayNames(block).length!==1||dayNames(block)[0]!==ref.day)continue;
   const scope=localGroup(block);
   if(scope.ambiguous)continue;
   const dates=explicitDates(block,plan);
   if(dates.length>1||dates.includes('invalid'))continue;
   const preparation=flexibleDeadline(block,plan);
   const expected=dayDate(plan.year,plan.week,DAYS.indexOf(ref.day));
   if(dates.length&&dates[0]!==expected&&!preparation)continue;
   const quoted=literalPackingInstructions(quote,{day:ref.day,group:scope.group,sourcePage:ref.sourcePage});
   const actual=literalPackingInstructions(block,{day:ref.day,group:scope.group,sourcePage:ref.sourcePage});
   for(const item of actual){
    if(!quoted.some(q=>sameScope(q.group,item.group)&&equivalent(q.label,item.label)&&q.optional===item.optional))continue;
    const notes=[...(plan.days[ref.day]?.events||[]),...(plan.dayNotes?.[ref.day]||[])];
    if(!notes.some(note=>{
     const value=typeof note==='string'?note:note.title||note.text||'';
     // Require an existing day-scoped instruction with matching source group;
     // a missing or wrong group in AI output cannot broaden a source instruction.
     if(!sameScope(note?.group, item.group))return false;
     return literalPackingInstructions(value,{day:ref.day,group:item.group}).some(n=>equivalent(n.label,item.label)&&n.optional===item.optional);
    }))continue;
    result.push({...item,sourceQuote:quote,...(preparation?{prepareBy:preparation,sourceBlock:block}: {})});
   }
  }
 }
 return result;
}
export function reconcilePacking(plan,pages=[]){
 if(!plan?.days)return plan;
 const recoveredProvenance=provenancePacking(plan,pages);
 const original=[...recoveredProvenance,...genericPackingFromPages(pages)];
 const days={...plan.days},everyday=[...(plan.everyday||[])],provenance=[...(plan.provenance||[])],dayNotes={...(plan.dayNotes||{})},notices=[...(plan.notices||[])];
 let recovered=0;
 const pending=[];
 const coverage=[];
 const has=(list,item)=>list.some(x=>sameScope(x.group,item.group)&&equivalent(x.label,item.label));
 const add=(list,item)=>{if(has(list,item))return false;list.push({label:item.label,...(item.group?{group:item.group}:{} )});return true;};
 for(const item of original){
  if(item.prepareBy){
   const due=item.prepareBy;
   const note='Leveres én gang innen '+new Intl.DateTimeFormat('nb-NO',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(due+'T12:00:00Z'))+'.';
   // A preparation may be done on any open school day before its real deadline.
   // All eligible rows share one completion key (prepareBy), not five tasks.
   let added=false;
   for(const [i,d] of DAYS.entries()){
    if(dayDate(plan.year,plan.week,i)>due||!days[d]||days[d].closed)continue;
    const bring=[...(days[d].bring||[])];
    const index=bring.findIndex(x=>sameScope(x.group,item.group)&&equivalent(x.label,item.label));
    if(index<0){bring.push({label:item.label,note,prepareBy:due,...(item.group?{group:item.group}:{})});added=true;}
    else if(bring[index].prepareBy!==due){bring[index]={...bring[index],note,prepareBy:due};added=true;}
    days[d]={...days[d],bring};
   }
   if(added){recovered++;provenance.push({kind:'packing',day:null,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
   // Move an AI event wrongly placed in this week into a source-backed
   // general reminder. Do not alter unrelated events/notes.
   const expected=dayDate(plan.year,plan.week,DAYS.indexOf(item.day));
   if(due!==expected){
    const related=n=>sameScope(n?.group,item.group)&&literalPackingInstructions(typeof n==='string'?n:n?.title||n?.text||'',{day:item.day,group:item.group}).some(x=>equivalent(x.label,item.label));
    days[item.day]={...days[item.day],events:(days[item.day].events||[]).filter(n=>!related(n))};
    dayNotes[item.day]=(dayNotes[item.day]||[]).filter(n=>!related(n));
    const text=item.sourceBlock;
    if(!notices.some(n=>norm(typeof n==='string'?n:n.text)===norm(text)))notices.push(item.group?{text,group:item.group}:text);
   }
   coverage.push(item);continue;
  }
  // Do not let a generic weekday-only extractor override a verified deadline.
  if(recoveredProvenance.some(p=>p.prepareBy&&sameScope(p.group,item.group)&&equivalent(p.label,item.label)))continue;
  const dates=explicitDates(item.sourceQuote||'',plan);
  if(dates.length&&(!item.day||dates.length!==1||dates[0]!==dayDate(plan.year,plan.week,DAYS.indexOf(item.day)))){pending.push({item,reason:'ambiguous'});continue;}
  // A group-scoped or ambiguous day must never become common equipment.
  if(!item.day&&!item.every){
   // A wrapped source instruction may have been resolved by verified provenance.
   if(!original.some(other=>other.day&&sameScope(other.group,item.group)&&equivalent(other.label,item.label)))pending.push({item,reason:'unresolved'});
   continue;
  }
  if(item.day&&(!days[item.day]||days[item.day].closed)){pending.push({item,reason:'ambiguous'});continue;}
  if(item.every&&!item.day){
   if(add(everyday,item)){recovered++;provenance.push({kind:'packing',day:null,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
  }else{
   const day=days[item.day];
   const bring=[...(day.bring||[])];
   if(!has(everyday,item)&&add(bring,item)){days[item.day]={...day,bring};recovered++;provenance.push({kind:'packing',day:item.day,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
  }
  coverage.push(item);
 }
 // Repair duplicates already present in older caches, but only when a
 // day/group/period-specific literal PDF candidate corroborates the identity.
 // Retain an existing concise label exactly: packingFingerprint uses it.
 const dedupe=(list,day)=>{
  const eligible=coverage.filter(x=>day===null?x.every&&!x.day:!x.every&&x.day===day&&!x.prepareBy);
  const result=[];
  for(const item of list){
   const key=packingIdentity(item.label);
   const source=key&&eligible.find(x=>sameScope(x.group,item.group)&&packingIdentity(x.label)===key);
   if(!source||item.prepareBy){result.push(item);continue;}
   const at=result.findIndex(x=>!x.prepareBy&&sameScope(x.group,item.group)&&packingIdentity(x.label)===key);
   const withOptional=x=>source.optional&&!/\bvalgfritt\b/iu.test(x.label)&&!/\b(?:valgfritt|om mulig)\b/iu.test(x.note||'')?
    {...x,note:[x.note,'Valgfritt – om mulig.'].filter(Boolean).join(' ')}:x;
   if(at<0){result.push(withOptional(item));continue;}
   const previous=result[at];
   // Keep the shorter existing label (tie: original order); preserve its
   // exact spelling and group so existing completion keys still resolve.
   const preferred=clean(item.label).length<clean(previous.label).length?item:previous;
   result[at]=withOptional(preferred);
  }
  return result;
 };
 for(const day of DAYS){
  if(!Array.isArray(days[day]?.bring))continue;
  days[day]={...days[day],bring:dedupe(days[day].bring,day)};
 }
 const uniqueEveryday=dedupe(everyday,null);
 everyday.splice(0,everyday.length,...uniqueEveryday);
 // Audit AFTER all source-backed repairs; require actual item coverage,
 // not merely the existence of a matching paragraph rule.
 const facts=paragraphPackingFacts(pages);
 const fixed=applyParagraphPacking({...plan,days,everyday,dayNotes,notices,provenance},facts);
 const normalized=reconcileNamedEvents(fixed.plan,pages);
 const finalDays=normalized.days,finalEveryday=normalized.everyday;
 const factsCover=(item,day,sourceOnly=false)=>facts.some(f=>{
  if(item.group||!f.match.test(item.label)||!f.match.test(f.label))return false;
  // A broad equipment alias alone is not enough to resolve an undated fact.
  // Both instructions must refer to the same documented paragraph.
  if(sourceOnly&&(item.sourcePage!==f.sourcePage||!words(f.sourceQuote).includes(words(item.sourceQuote))))return false;
  if(day&&!f.days.includes(day)&&f.days.length)return false;
  if(item.every&&f.days.length)return false;
  const targets=f.days.length?f.days:[null];
  return targets.every(d=>d&&finalDays[d]?.closed?false:
   (d?finalDays[d]?.bring||[]:finalEveryday).some(x=>!x.group&&f.match.test(x.label)&&
    (equivalent(x.label,f.label)||f.kind==='glass'&&x.prepareBy)));
 });
 const actuallyCovered=(item,day)=>has(finalEveryday,item)||Boolean(day&&has(finalDays[day]?.bring||[],item))||factsCover(item,day);
 const unresolvedKeys=new Set(),ambiguousKeys=new Set(),missingKeys=new Set(),details=[];
 const addDetail=(set,kind,item,day)=>{const key=[day||'',scopeKey(item.group),plain(item.label)].join('|');if(set.has(key))return;set.add(key);
  // Private diagnostic metadata only. No original quotes/labels in public audit.
  details.push({kind,day:day||null,sourcePage:item.sourcePage||null,groupScoped:Boolean(item.group)});
 };
 for(const {item,reason} of pending){
  if(factsCover(item,item.day,true))continue;
  // A future-date/closed-day ambiguity must never be excused by another day's item.
  if(reason==='unresolved'&&coverage.some(x=>sameScope(x.group,item.group)&&equivalent(x.label,item.label)&&actuallyCovered(x,x.day)))continue;
  addDetail(reason==='ambiguous'?ambiguousKeys:unresolvedKeys,reason,item,item.day);
 }
 for(const day of DAYS){
  for(const note of [...(finalDays[day]?.events||[]),...(normalized.dayNotes?.[day]||[])]){
   const text=typeof note==='string'?note:note.title||note.text||'';
   for(const item of literalPackingInstructions(text,{day,group:note?.group||null})){
    if(actuallyCovered(item,day))continue;
    addDetail(missingKeys,'missing',item,day);
   }
  }
 }
 const missing=missingKeys.size,unresolved=unresolvedKeys.size,ambiguous=ambiguousKeys.size;
 const verified=pages.some(p=>(p.items||[]).some(x=>clean(x.text)));
 return {...normalized,packingConsistencyVersion:PACKING_CONSISTENCY_VERSION,
  packingAudit:{status:!verified?'unverified':missing||unresolved||ambiguous?'attention':'ok',recovered:recovered+fixed.recovered,missing,unresolved,ambiguous,sourceFacts:coverage.length+facts.length,details:details.slice(0,60)}};
}
