/** Narrow, append-only repairs from independently parsed PDF evidence.
 * The reviewer identifies the category and exact source excerpt; it does
 * not supply trusted replacement text. No arbitrary object paths or edits.
 */
import {extractHomeworkEvidenceCells,reconcileHomeworkWithPdf} from './homework-source-truth.mjs';
import {extractEnglishGlossaries} from './english-glossaries.mjs';
import {recoverInlineHomeworkVocabulary} from './inline-homework-vocabulary.mjs';
import {reconcilePacking} from './packing-consistency.mjs';
import {groupNamesInText} from '../public/shared/group-scope.mjs';
import {quizItems} from '../public/shared/word-quiz-core.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains=(a,b)=>Boolean(norm(b))&&(' '+norm(a)+' ').includes(' '+norm(b)+' ');
const text=p=>(p?.items||[]).map(i=>i.text).join(' ');
const scoped=s=>groupNamesInText(s).length||/\b(?:gruppe|klasse|gruppa)\s+[a-f]\b|\b[1-7][a-f]\b/iu.test(s);
const taskKey=t=>JSON.stringify([norm(t.text),norm(t.subject),t.dueDay||'',norm(t.group),DAYS.filter(d=>t.repeatDays?.includes(d))]);
const gearKey=x=>JSON.stringify([norm(x.label),norm(x.group),x.prepareBy||'']);
const pairKey=x=>JSON.stringify([x.language,norm(x.word),norm(x.translation)]);
const addOnly=(old,items,key)=>{const keys=new Set(old.map(key));return [...old,...items.filter(x=>{const k=key(x);if(keys.has(k))return false;keys.add(k);return true;})];};
export function applyTargetedRepairs(initial,issues,pages){
 let plan=initial,applied=0,rejected=0;
 for(const issue of issues.slice(0,20)){
  const page=pages[issue.sourcePage-1],quote=issue.sourceQuote||'',pageText=text(page);
  if(issue.type!=='missing'||!page||norm(quote).length<6||!contains(pageText,quote)||scoped(pageText)){rejected++;continue;}
  let next=plan;
  if(issue.category==='homework'){
   // Only unambiguous canonical source cells, never a paraphrase or guessed day.
   const cells=extractHomeworkEvidenceCells(pages).filter(c=>c.sourcePage===issue.sourcePage&&contains(quote,c.text)&&!c.group);
   const candidates=reconcileHomeworkWithPdf([],pages).homework.filter(t=>t.sourcePage===issue.sourcePage&&cells.some(c=>contains(c.text,t.text))&&!t.group);
   // Avoid adding a second variant of an existing assignment. Exact task
   // identity includes deadline, subject, repeat days and group.
   const missing=candidates.filter(t=>!plan.homework?.some(x=>norm(x.text)===norm(t.text)||contains(x.text,t.text)||contains(t.text,x.text)));
   const homework=addOnly(plan.homework||[],missing,taskKey);
   if(homework.length>(plan.homework||[]).length)next={...plan,homework};
  }else if(issue.category==='vocabulary'){
   if((plan.vocabulary||[]).some(v=>v.group)){rejected++;continue;}
   const recovered=recoverInlineHomeworkVocabulary({homework:[],vocabulary:extractEnglishGlossaries([page])},[page]).vocabulary;
   const old=quizItems(plan.vocabulary||[]),known=new Set(old.map(pairKey));
   const candidates=[];
   for(const row of recovered||[]){
    if(row.group)continue;
    for(const item of quizItems([row])){
     if(item.language!=='en'||!item.fromPdf||!item.translation||!contains(quote,item.word)||!contains(quote,item.translation)||known.has(pairKey(item)))continue;
     // Never add an alternative translation to an already present word.
     if(old.some(x=>x.language===item.language&&norm(x.word)===norm(item.word)))continue;
     known.add(pairKey(item));candidates.push(item.word+' - '+item.translation);
    }
   }
   if(candidates.length)next={...plan,vocabulary:[...(plan.vocabulary||[]),{category:'Engelske gloser',text:candidates.join('\n')}]};
  }else if(issue.category==='packing'){
   const recovered=reconcilePacking(plan,pages),days={...plan.days};
   const relevant=x=>!x.group&&contains(quote,x.label.replace(/\s*\(valgfritt\)$/iu,''))&&
    !DAYS.some(d=>(plan.days[d]?.bring||[]).some(y=>gearKey(y)===gearKey(x)))&&!(plan.everyday||[]).some(y=>gearKey(y)===gearKey(x));
   let changed=false;
   for(const d of DAYS){
    if(!days[d]||days[d].closed||!contains(quote,d))continue;
    const list=addOnly(days[d].bring||[],(recovered.days[d]?.bring||[]).filter(relevant),gearKey);
    if(list.length>(days[d].bring||[]).length){days[d]={...days[d],bring:list};changed=true;}
   }
   if(changed)next={...plan,days};
  }
  if(next===plan){rejected++;continue;}
  // Do not allow a global reconcile to rewrite other fields. Use only its
  // diagnostics for the exact candidate; if it wants further changes the
  // candidate is not eligible for automatic publication.
  const checked=reconcilePacking(next,pages);
  const unchanged=JSON.stringify(checked.days)===JSON.stringify(next.days)&&JSON.stringify(checked.everyday||[])===JSON.stringify(next.everyday||[])&&JSON.stringify(checked.notices||[])===JSON.stringify(next.notices||[])&&JSON.stringify(checked.dayNotes||{})===JSON.stringify(next.dayNotes||{});
  if(!unchanged){rejected++;continue;}
  plan={...next,packingAudit:checked.packingAudit,packingConsistencyVersion:checked.packingConsistencyVersion};
  applied++;
 }
 return {plan,applied,rejected};
}
