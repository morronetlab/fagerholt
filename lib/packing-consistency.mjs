/** General conservative recovery of literal packing instructions.
 * No equipment dictionary. Source geometry establishes day; unknown context is
 * diagnostic, not a guessed packing task. Preserve original school wording. */
import {DAYS} from '../public/shared/calendar.mjs';
import {groupNamesInText,groupLabel,targetGroupIds} from '../public/shared/group-scope.mjs';
export const PACKING_CONSISTENCY_VERSION=1;
const clean=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim();
const norm=s=>clean(s).toLocaleLowerCase('nb-NO');
const words=s=>norm(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const dayNames=s=>DAYS.filter(d=>new RegExp('(?:^|\\s)'+norm(d)+'(?:\\s|$)','u').test(words(s)));
const command=/\b(?:ta\s+(?:gjerne\s+)?med|ha\s+med|husk(?:\s+å\s+(?:ta|ha)\s+med)?|pakk(?:\s+med)?|legg\s+i\s+sekken)\b/giu;
const optional=/\b(?:kan|gjerne|valgfritt|frivillig|om dere ønsker|hvis (?:du|dere) (?:har|vil))\b/iu;
const negative=/\b(?:ikke|aldri|uten|trenger ikke|slipper)\b/iu;
const unclearAction=/^(?:å(?:\s|$)|at\b|dere\b|du\b|vi\b|det\b|les\b|lese\b|skriv\b|skrive\b|gjør\b|gjøre\b|øv\b|øve\b|møt\b|møte\b|kom\b|komme\b|lever\b|levere\b|svar\b|svare\b|meld\b|melde\b|sjekk\b|sjekke\b|signer\b|signere\b|hent\b|hente\b|gå\b|se\b|betal\b|betaling\b|frist\b|foreldremøte\b|utviklingssamtale\b|elevsamtale\b|påmelding\b|samtykke\b|oppmøte\b|tid\b|kl(?:okka)?\b|på\b|til\b|av\b|med\b|for\b|ikke\b)/iu;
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
    .replace(/\s+(?:slik at|fordi|sånn at|som vi skal|som skal brukes|til bruk|til lagedagen)\b.*$/iu,'')
    .replace(/\s*,?\s*(?:hvis|dersom)\b.*$/iu,'').replace(/^[\s:–-]+/u,'').trim();
   if(!object||unclearAction.test(object)||object.length>150||object.split(/\s+/u).length>24||!/\p{L}/u.test(object))continue;
   // An example is not an additional item. Keep alternatives and modifiers verbatim.
   const parts=/\b(?:for eksempel|f\.?\s*eks\.?|eller)\b/iu.test(object)?[object]:object.split(/\s+og\s+/iu);
   const every=/\b(?:hver(?: eneste)? dag|daglig|alle (?:skole)?dager|hele uka)\b/iu.test(sentence);
   const isOptional=optional.test(sentence);
   for(let part of parts){
    part=part.replace(/^(?:en|et|ei)\s+/iu,'').trim();
    if(!part||unclearAction.test(part)||part.length<2)continue;
    const label=part[0].toLocaleUpperCase('nb-NO')+part.slice(1)+(isOptional?' (valgfritt)':'');
    result.push({label,day:mentioned[0]||day,group:scope.group||group||null,every,sourcePage,sourceQuote:sentence,optional:isOptional});
   }
  }
 }
 return result;
}
const plain=s=>words(String(s||'').replace(/\s*\(valgfritt\)$/iu,'').replace(/^(?:en|et|ei)\s+/iu,''));
const equivalent=(a,b)=>{
 const x=plain(a),y=plain(b);
 if(!x||!y)return false;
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
const exactDay=s=>DAYS.find(d=>norm(d)===norm(s).replace(/[:.]$/u,''))||null;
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
export function reconcilePacking(plan,pages=[]){
 if(!plan?.days)return plan;
 const original=genericPackingFromPages(pages);
 const days={...plan.days},everyday=[...(plan.everyday||[])],provenance=[...(plan.provenance||[])];
 let recovered=0,unresolved=0,ambiguous=0;
 const coverage=[];
 const has=(list,item)=>list.some(x=>sameScope(x.group,item.group)&&equivalent(x.label,item.label));
 const add=(list,item)=>{if(has(list,item))return false;list.push({label:item.label,...(item.group?{group:item.group}:{} )});return true;};
 for(const item of original){
  // A group-scoped or ambiguous day must never become common equipment.
  if(!item.day&&!item.every){unresolved++;continue;}
  if(item.day&&(!days[item.day]||days[item.day].closed)){ambiguous++;continue;}
  if(item.every&&!item.day){
   if(add(everyday,item)){recovered++;provenance.push({kind:'packing',day:null,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
  }else{
   const day=days[item.day];
   const bring=[...(day.bring||[])];
   if(!has(everyday,item)&&add(bring,item)){days[item.day]={...day,bring};recovered++;provenance.push({kind:'packing',day:item.day,sourcePage:item.sourcePage,sourceQuote:item.sourceQuote});}
  }
  coverage.push(item);
 }
 // Cross-category coverage audit. AI text alone never creates a packing task.
 const gaps=new Set();
 for(const day of DAYS){
  for(const note of [...(plan.days[day]?.events||[]),...(plan.dayNotes?.[day]||[])]){
   const text=typeof note==='string'?note:note.title||note.text||'';
   for(const item of literalPackingInstructions(text,{day,group:note?.group||null})){
    if(has(everyday,item)||has(days[day]?.bring||[],item))continue;
    gaps.add([day,scopeKey(item.group),plain(item.label)].join('|'));
   }
  }
 }
 const missing=gaps.size;
 const verified=pages.some(p=>(p.items||[]).some(x=>clean(x.text)));
 return {...plan,days,everyday,provenance,packingConsistencyVersion:PACKING_CONSISTENCY_VERSION,
  packingAudit:{status:!verified?'unverified':missing||unresolved||ambiguous?'attention':'ok',recovered,missing,unresolved,ambiguous,sourceFacts:coverage.length}};
}
