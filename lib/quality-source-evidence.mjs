/** Strict source geometry for 3.3. No school-specific offsets or AI-authored values.
 * These facts are candidates for a second independent review, not a replacement plan.
 */
import {DAYS} from '../public/shared/calendar.mjs';
import {groupNamesInText} from '../public/shared/group-scope.mjs';
import {sourceRows} from './homework-shared-deadline.mjs';
import {extractHomeworkEvidenceCells,reconcileHomeworkWithPdf} from './homework-source-truth.mjs';
import {routeHomeworkPieces} from './homework-routing.mjs';
export const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const contains=(a,b)=>Boolean(norm(b))&&(' '+norm(a)+' ').includes(' '+norm(b)+' ');
export const scoped=s=>groupNamesInText(s).length||/\b(?:gruppe|gruppa|klasse|klassen)\s+[a-f]\b|\b[1-7][a-f]\b/iu.test(s);
const clean=s=>String(s??'').replace(/\s+/gu,' ').trim();
const day=s=>DAYS.find(d=>norm(d)===norm(s))||null;
const subject=/^(norsk|matte|matematikk|engelsk|lesing|naturfag|krle|samfunnsfag)\b\s*:?\s*(.*)$/iu;
const homeHeading=/^(?:lekser?|ukelekser?|hjemmearbeid|hjemmelekser?|lekseplan)(?:\s+(?:uke\s*\d+|denne uka))?\s*:?$/iu;
const dueHeading=/^(?:(?:lekser?|hjemmearbeid)\s+)?(?:innen|til|leveres senest)\s+(mandag|tirsdag|onsdag|torsdag|fredag)\s*:?$/iu;
const boundary=/^(?:læringsmål|mål|informasjon|beskjeder|ukens ord|ukas ord|gloser|kontaktlærer|kontaktinformasjon|timeplan|dagsprogram|på skolen|hilsen)\b/iu;
const actionable=/\b(?:les(?:e)?|skriv(?:e)?|regn(?:e)?|gjør(?:e)?|øv(?:e)?|jobb(?:e)?|lag(?:e)?|prat|fyll|oppgave(?:r|arket)?|matteark|julebingo|gloser|lær|tell)\b/iu;
const unsafe=/@|(?:telefon|kontaktlærer|tlf|e-post)\b|\b(?:neste uke|forrige uke)\b/iu;
const subjectKey=s=>norm(s)==='matte'?'matematikk':norm(s);
export function homeworkText(s){return norm(String(s??'').replace(/^(?:(?:lekser?\s+)?(?:til|innen)\s+(?:mandag|tirsdag|onsdag|torsdag|fredag)\s*:\s*)/iu,'').replace(/^(?:norsk|engelsk|matte|matematikk|lesing|naturfag|krle|samfunnsfag)\s*:\s*/iu,''));}
function distinct(items,key){const m=new Map();for(const item of items)if(!m.has(key(item)))m.set(key(item),item);return [...m.values()];}
/** Subject list below an explicit homework heading or a standalone shared cutoff.
 * Require two independent subject anchors, monotonic vertical rows, and one
 * bounded column. Never use a weekday elsewhere in an exercise as its deadline.
 */
export function extractSubjectHomeworkBlocks(pages){
 const out=[];
 for(const [i,p] of (pages||[]).entries()){
  const rows=sourceRows(p);
  for(const heading of rows.filter(x=>homeHeading.test(x.text)||dueHeading.test(x.text))){
   const explicit=dueHeading.exec(heading.text),dueDay=explicit?day(explicit[1]):null;
   const bottom=Math.min(p.height||Infinity,heading.y+260,...rows.filter(x=>x.y>heading.y+8&&x.x<=heading.x+120&&(boundary.test(x.text)||homeHeading.test(x.text)||dueHeading.test(x.text))).map(x=>x.y-2));
   const region=rows.filter(x=>x.y>heading.y+4&&x.y<bottom&&x.x>=heading.x-24&&x.x<=heading.x+Math.min(150,(p.width||600)*.25));
   const anchors=region.filter(x=>subject.test(x.text));
   if(anchors.length<2||new Set(anchors.map(x=>subjectKey(x.text.match(subject)[1]))).size<2)continue;
   if(anchors.some((x,j)=>j&&x.y-anchors[j-1].y<12)||anchors.some(x=>scoped(x.text)))continue;
   for(let j=0;j<anchors.length;j++){
    const a=anchors[j],m=a.text.match(subject),end=anchors[j+1]?.y??Math.min(bottom,a.y+82);
    const lines=region.filter(x=>x.y>=a.y-2&&x.y<end&&x.x>=a.x-8&&x.x<a.x+Math.min(130,(p.width||600)*.24));
    // Join text from wrapped lines only inside this subject's bounded block.
    // Reject competing far-right rows, ambiguous grouping, unrelated notices.
    const parts=[m[2]];
    let last=a;
    for(const x of lines){
     if(x===a||subject.test(x.text)||boundary.test(x.text)||unsafe.test(x.text)||scoped(x.text))continue;
     if(x.y-last.y>24||x.y-last.y<-2)break;
     if(x.y===a.y&&m[2]&&x.x<a.endX-2)continue;
     parts.push(x.text);last=x;
    }
    const text=clean(parts.filter(Boolean).join(' '));
    if(text.length<7||text.length>450||!actionable.test(text)||unsafe.test(text)||scoped(text)||dueHeading.test(text))continue;
    if(/\b(?:ta med|ha med|pakk)\b/iu.test(text))continue;
    // A subject with explicit "Til ..." inside its body overrides only its own cutoff.
    const local=text.match(/^(?:til|innen)\s+(mandag|tirsdag|onsdag|torsdag|fredag)\s*:\s*/iu);
    const actual=local?day(local[1]):dueDay;
    const body=local?text.slice(local[0].length):text;
    // A daily/recurring assignment is not a one-time deadline.
    if(/\b(?:hver dag|daglig|alle dager|mandag\s*[-–]\s*fredag)\b/iu.test(body))continue;
    out.push({subject:m[1],text:body,dueDay:actual,repeatDays:[],sourcePage:i+1,evidence:'subject-homework-block',sourceQuote:clean([heading.text,a.text,...parts.slice(1)].join(' '))});
   }
  }
 }
 return distinct(out,x=>[x.sourcePage,subjectKey(x.subject),homeworkText(x.text),x.dueDay].join('|'));
}
export function homeworkFacts(pages){
 // Reuse the established source parser for physical deadline cells, while
 // retaining their exact source identity. Avoid global fuzzy reconciliation.
 const cells=extractHomeworkEvidenceCells(pages);
 const canonical=reconcileHomeworkWithPdf([],pages).homework;
 const facts=canonical.filter(x=>cells.some(c=>c.sourcePage===x.sourcePage&&contains(c.text,x.text))).map(x=>({...x,evidence:'homework-cell',sourceQuote:x.text}));
 return distinct([...facts,...extractSubjectHomeworkBlocks(pages)],x=>[x.sourcePage,subjectKey(x.subject),homeworkText(x.text),x.dueDay,(x.repeatDays||[]).join(',')].join('|'));
}
const weekdayHeader=s=>DAYS.find(d=>new RegExp('^'+d+'(?:\\s+\\d{1,2}[./]\\d{1,2}\\.?)?\\s*:?$','iu').test(clean(s)));
const blockedEvent=/^(?:norsk|matte|matematikk|engelsk|krle|naturfag|samfunnsfag|musikk|kunst og håndverk|friminutt|spisepause|lekser?|læringsmål|husk|ta med|ha med|kontakt|telefon|uke\s*\d+)\s*:?$/iu;
const notEvent=/^(?:lekser?\s+til|husk|ta med|ha med|les\b|skriv\b|gjør\b|øv\b|læringsmål|jeg kan|jeg skal kunne)/iu;
// Distinct standalone cell lines; join adjacent continuation only when its
// lowercase beginning makes the continuation explicit. Do not split a phrase.
export function eventFacts(pages){
 const out=[];
 for(const [pi,p] of (pages||[]).entries()){
  const tokens=(p.items||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&clean(t.text));
  for(const first of tokens.filter(t=>weekdayHeader(t.text)==='Mandag')){
   const row=[first];
   for(const d of DAYS.slice(1)){
    const h=tokens.find(t=>weekdayHeader(t.text)===d&&Math.abs(t.y-first.y)<5&&t.x>row.at(-1).x+25);if(!h)break;row.push(h);
   }
   if(row.length!==5||tokens.some(t=>homeHeading.test(t.text)&&t.y<=first.y&&first.y-t.y<35))continue;
   const centers=row.map(t=>t.x+(Number(t.width)||0)/2),stride=(centers[4]-centers[0])/4;
   if(stride<=30||centers.slice(1).some((v,j)=>Math.abs(v-centers[j]-stride)>stride*.2))continue;
   const top=Math.max(...row.map(t=>t.y))+6;
   const bottom=Math.min(p.height||Infinity,top+420,...tokens.filter(t=>t.y>top+15&&(homeHeading.test(t.text)||boundary.test(t.text))&&t.x<row[1].x).map(t=>t.y-3));
   for(const [j,h] of row.entries()){
    // Require agreement of two plausible column geometries (left-aligned
    // and centred weekday headings). Edge fragments are not proof of day.
    const left=Math.max(h.x-8,j?(centers[j-1]+centers[j])/2:centers[0]-stride/2,0);
    const right=Math.min(j<4?row[j+1].x-8:p.width,j<4?(centers[j]+centers[j+1])/2:centers[4]+stride/2,p.width);
    const cell=tokens.filter(t=>t.y>=top&&t.y<bottom&&t.x>=left&&t.x+(Number(t.width)||0)<=right+2);
    const lines=sourceRows({...p,items:cell});
    if(scoped(lines.map(x=>x.text).join(' ')))continue;
    for(let k=0;k<lines.length;k++){
     let title=clean(lines[k].text);
     const next=lines[k+1];
     if(next&&next.y-lines[k].y<=19&&Math.abs(next.x-lines[k].x)<14&&/^[\p{Ll}]/u.test(next.text)&&!/[.!?]$/u.test(title)){title+=' '+clean(next.text);k++;}
     if(title.length<5||title.length>180||unsafe.test(title)||blockedEvent.test(title)||notEvent.test(title)||!/\p{L}/u.test(title)||/^\d+[.:]\d+$/u.test(title)||scoped(title))continue;
     const time=title.match(/\b\d{1,2}[.:]\d{2}(?:\s*[-–]\s*\d{1,2}[.:]\d{2})?\b/u)?.[0]||null;
     out.push({title,time,day:DAYS[j],sourcePage:pi+1,sourceQuote:title,evidence:'weekday-cell'});
    }
   }
  }
 }
 return distinct(out,x=>[x.sourcePage,x.day,norm(x.title)].join('|'));
}
