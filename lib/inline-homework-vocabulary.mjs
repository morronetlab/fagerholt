/** Explicit bilingual pairs embedded in English homework, verified against
 * the original PDF. Keep the complete homework (including other instructions).
 * Only recover a list if its scoped task and contiguous source agree. */
import {groupNamesInText} from '../public/shared/group-scope.mjs';
import {quizItems} from '../public/shared/word-quiz-core.mjs';
export const INLINE_VOCABULARY_VERSION=2;
const clean=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim();
const norm=s=>clean(s).toLocaleLowerCase('nb-NO');
// The original source may omit either parenthesis (Fagerholt week 50).
// Accept only contiguous, explicitly introduced bilingual pairs; never infer a translation.
const cue=/(?:høyfrekvente\s+ord(?:ene)?|engelske\s+(?:gloser|ord)|glosene|gloser)\s*:?\s*(?:\(\s*)?/giu;
const word=/^[\p{L}]+(?:['-][\p{L}]+)*(?: [\p{L}]+(?:['-][\p{L}]+)*){0,3}$/u;
function lists(value){
 const text=clean(value);
 return [...text.matchAll(cue)].flatMap(m=>{
  const rest=text.slice(m.index+m[0].length);
  // Stop at sentence or closing bracket, not arbitrary words later on the page.
  // Bound the entire source list rather than accepting a valid-looking prefix.
  const body=rest.split(/[.!?()\[\]]/u,1)[0].trim();
  if(!body||body.length>500)return [];
  const pairs=body.split(/[,;]/u).map(x=>clean(x).split(/\s+(?:[-–—])\s+|\s*[=→]\s*/u));
  if(pairs.length<2||pairs.length>35||pairs.some(p=>p.length!==2||!p.every(x=>word.test(x))))return [];
  return [{quote:m[0]+body,index:m.index,pairs:pairs.map(p=>p.join(' - '))}];
 });
}
const englishSubject=/^(?:engelsk|english)(?:\s*lekse(?:r)?(?:\s+til\s+[^:]{1,60})?)?\s*:?$/iu;
const englishHomeworkLabel=/(?:^|\s)(?:engelsk\s*lekse(?:r)?(?:\s+til\s+[^:]{1,60})?|engelsk|english)\s*:/giu;
const homeworkSection=/(?:^|\s)(?:lekser?\s+uke\s*\d{1,2}|lekser\s*:|hjemmearbeid\s*:|lekseplan\s*:)\s*/giu;
const identity=x=>x.pairs.map(norm).join('|');
function pageTexts(page){
 const items=(page?.items||[]).filter(t=>clean(t.text));
 // Prefer the native PDF reading order. Also allow local wrapped lines
 // in a narrow visual column, but never combine distant columns/pages.
 const result=[clean(items.map(t=>t.text).join(' '))];
 for(const start of items.filter(t=>/høyfrekvente|gloser|glosene|engelske ord/iu.test(t.text))){
  if(!Number.isFinite(start.x)||!Number.isFinite(start.y))continue;
  const column=items.filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&
   t.y>=start.y-2&&t.y<=start.y+75&&t.x>=start.x-35&&t.x<=start.x+180)
   .sort((a,b)=>a.y-b.y||a.x-b.x);
  result.push(clean(column.map(t=>t.text).join(' ')));
 }
 return result;
}
export function recoverInlineHomeworkVocabulary(plan,pages){
 const vocabulary=[...(plan.vocabulary||[])];
 const texts=(pages||[]).map(pageTexts);
 for(const task of plan.homework||[]){
  if(!englishSubject.test(clean(task.subject)))continue;
  for(const list of lists(task.text)){
   const selected=Number.isInteger(task.sourcePage)?[texts[task.sourcePage-1]||[]]:texts;
   const matching=selected.flat().flatMap(text=>lists(text).filter(x=>identity(x)===identity(list)).map(x=>({text,match:x})));
   if(!matching.length)continue;
   // Avoid broadening a list if the surrounding source marks a group but
   // the homework is not explicitly scoped to that same group.
   const nearby=matching.map(({text,match})=>text.slice(Math.max(0,match.index-110),match.index+match.quote.length));
   if(nearby.some(text=>groupNamesInText(text).some(g=>norm(g)!==norm(task.group))))continue;
   if(task.group&&!nearby.some(text=>groupNamesInText(text).some(g=>norm(g)===norm(task.group))))continue;
   if(!task.group&&vocabulary.some(v=>v?.group&&/engelsk|gloser/iu.test(v.category||'')))continue;
   const existing=quizItems(vocabulary.filter(v=>norm(v?.group)===norm(task.group)));
   const documented=new Set(existing.filter(x=>x.language==='en'&&x.fromPdf).map(x=>norm(x.word)+'|'+norm(x.translation)));
   const missing=list.pairs.filter(p=>!documented.has(p.split(' - ').map(norm).join('|')));
   if(missing.length)vocabulary.push({category:'Engelske gloser',text:missing.join('\n'),...(task.group?{group:task.group}:{})});
  }
 }
 // Independent recovery when the AI/rules output omits the list or fails to
 // classify "Engelsklekse til neste engelsktime". Require a real homework
 // section followed by an English task heading and an explicit local list.
 // Never broaden group-marked lists or override a conflicting parsed task.
 if(!vocabulary.some(v=>v?.group&&/engelsk|gloser/iu.test(v.category||''))){
  const tasks=(plan.homework||[]).filter(t=>englishSubject.test(clean(t.subject)));
  const parsedLists=tasks.flatMap(t=>lists(t.text));
  for(const page of pages||[]){
   const text=clean((page?.items||[]).map(t=>t.text).join(' '));
   for(const list of lists(text)){
    const prefix=text.slice(0,list.index);
    const section=[...prefix.matchAll(homeworkSection)].at(-1);
    const heading=[...prefix.matchAll(englishHomeworkLabel)].at(-1);
    if(!section||!heading||heading.index<section.index||list.index-heading.index>500)continue;
    const block=text.slice(section.index,list.index+list.quote.length);
    const local=text.slice(heading.index+heading[0].length,list.index);
    if(/(?:^|\s)(?:norsk|matte|matematikk|praktisk lekse|naturfag|krle|samfunnsfag)\s*:/iu.test(local))continue;
    // Limit to a single explicit homework section; other sections and
    // group-specific assignments need their own verified task association.
    if(/(?:læringsmål|ukas tema|ukens tema|informasjon|beskjeder)\s*:/iu.test(block)||
       groupNamesInText(block).length||
       /(?:\b[1-7]\s*[A-F]\b|\b(?:gruppe|klasse|trinn)\s+[A-F]\b)/u.test(block))continue;
    if(parsedLists.length&&!parsedLists.some(x=>identity(x)===identity(list)))continue;
    if(tasks.some(t=>t.group))continue;
    const existing=quizItems(vocabulary);
    const documented=new Set(existing.filter(x=>x.language==='en'&&x.fromPdf).map(x=>norm(x.word)+'|'+norm(x.translation)));
    const missing=list.pairs.filter(p=>!documented.has(p.split(' - ').map(norm).join('|')));
    if(missing.length)vocabulary.push({category:'Engelske gloser',text:missing.join('\n')});
   }
  }
 }
 return {...plan,vocabulary,inlineVocabularyVersion:INLINE_VOCABULARY_VERSION};
}
