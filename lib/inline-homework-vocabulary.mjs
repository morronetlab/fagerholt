/** Explicit bilingual pairs embedded in English homework, verified against
 * the original PDF. Keep the complete homework (including other instructions).
 * Only recover a list if its scoped task and contiguous source agree. */
import {groupNamesInText} from '../public/shared/group-scope.mjs';
import {quizItems} from '../public/shared/word-quiz-core.mjs';
export const INLINE_VOCABULARY_VERSION=1;
const clean=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,' ').trim();
const norm=s=>clean(s).toLocaleLowerCase('nb-NO');
const cue=/(?:høyfrekvente\s+ord(?:ene)?|engelske\s+(?:gloser|ord)|glosene|gloser)\s*:?\s*\(([^()]{8,500})\)/giu;
const word=/^[\p{L}]+(?:['-][\p{L}]+)*(?: [\p{L}]+(?:['-][\p{L}]+)*){0,3}$/u;
function lists(value){
 return [...clean(value).matchAll(cue)].flatMap(m=>{
  const pairs=m[1].split(/[,;]/u).map(x=>clean(x).split(/\s*[-–—=→]\s*/u));
  if(pairs.length<2||pairs.length>35||pairs.some(p=>p.length!==2||!p.every(x=>word.test(x))))return [];
  return [{quote:m[0],index:m.index,pairs:pairs.map(p=>p.join(' - '))}];
 });
}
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
  if(!/^(?:engelsk|english)$/iu.test(clean(task.subject)))continue;
  for(const list of lists(task.text)){
   const selected=Number.isInteger(task.sourcePage)?[texts[task.sourcePage-1]||[]]:texts;
   const identity=x=>x.pairs.map(norm).join('|');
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
 return {...plan,vocabulary,inlineVocabularyVersion:INLINE_VOCABULARY_VERSION};
}
