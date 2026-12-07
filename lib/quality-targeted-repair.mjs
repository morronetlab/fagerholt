/** Narrow, append-only repairs from independently parsed PDF evidence.
 * The reviewer identifies the category and exact source excerpt; it does
 * not supply trusted replacement text. No arbitrary object paths or edits.
 */
import {extractHomeworkEvidenceCells,reconcileHomeworkWithPdf} from './homework-source-truth.mjs';
import {extractEnglishGlossaries} from './english-glossaries.mjs';
import {recoverInlineHomeworkVocabulary} from './inline-homework-vocabulary.mjs';
import {reconcilePacking,genericPackingFromPages} from './packing-consistency.mjs';
import {groupNamesInText} from '../public/shared/group-scope.mjs';
import {quizItems} from '../public/shared/word-quiz-core.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
import {sourceRows} from './homework-shared-deadline.mjs';
import {homeworkFacts,eventFacts,homeworkText} from './quality-source-evidence.mjs';
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains=(a,b)=>Boolean(norm(b))&&(' '+norm(a)+' ').includes(' '+norm(b)+' ');
const text=p=>(p?.items||[]).map(i=>i.text).join(' ');
// Recover exact quotes from a single geometrically reconstructed line when PDF
// stream order interleaves columns. Never concatenate separate columns or pages.
export function sourceQuoteVerified(page,quote){
 if(!page||norm(quote).length<6)return false;
 if(contains(text(page),quote))return true;
 return sourceRows(page).filter(row=>contains(row.text,quote)).length===1;
}
const scoped=s=>groupNamesInText(s).length||/\b(?:gruppe|klasse|gruppa)\s+[a-f]\b|\b[1-7][a-f]\b/iu.test(s);
const taskKey=t=>JSON.stringify([norm(t.text),norm(t.subject),t.dueDay||'',norm(t.group),DAYS.filter(d=>t.repeatDays?.includes(d))]);
const gearKey=x=>JSON.stringify([norm(x.label),norm(x.group),x.prepareBy||'']);
const pairKey=x=>JSON.stringify([x.language,norm(x.word),norm(x.translation)]);
const addOnly=(old,items,key)=>{const keys=new Set(old.map(key));return [...old,...items.filter(x=>{const k=key(x);if(keys.has(k))return false;keys.add(k);return true;})];};
const comparable=(a,b)=>norm(a)===norm(b);
const taskBody=t=>homeworkText(t.text);
const sameSubject=(a,b)=>!a||!b||norm(a)===norm(b)||['matte','matematikk'].includes(norm(a))&&['matte','matematikk'].includes(norm(b));
const quoteMatches=(issue,f,body)=>contains(issue.sourceQuote,body)||contains(f.sourceQuote,issue.sourceQuote)&&norm(issue.sourceQuote).length>=12&&contains(body,issue.sourceQuote);
const noGroup=(x)=>!x?.group&&!x?.repeatDays?.length;
const uniqueFact=(facts,key)=>{const m=new Map(facts.map(x=>[key(x),x]));return m.size===1?[...m.values()][0]:null;};
function repairHomework(plan,issue,pages){
 const facts=homeworkFacts(pages),candidates=facts.filter(x=>x.sourcePage===issue.sourcePage&&!x.group&&quoteMatches(issue,x,x.text));
 const fact=uniqueFact(candidates,x=>[taskBody(x),norm(x.subject),x.dueDay,(x.repeatDays||[]).join(',')].join('|'));
 if(!fact)return plan;
 const list=plan.homework||[],exact=list.map((x,i)=>({x,i})).filter(({x})=>noGroup(x)&&sameSubject(x.subject,fact.subject)&&taskBody(x)===taskBody(fact));
 const allMatches=facts.filter(x=>sameSubject(x.subject,fact.subject)&&taskBody(x)===taskBody(fact));
 const sameTarget=x=>x.dueDay===fact.dueDay&&JSON.stringify(x.repeatDays||[])===JSON.stringify(fact.repeatDays||[]);
 const uniqueDay=allMatches.every(sameTarget);
 if(issue.type==='wrong_day'&&fact.dueDay&&uniqueDay&&exact.length===1&&!sameTarget(exact[0].x)&&!fact.repeatDays?.length){
  const homework=list.slice();homework[exact[0].i]={...exact[0].x,dueDay:fact.dueDay,sourcePage:fact.sourcePage};return {...plan,homework};
 }
 if(issue.type==='duplicate'&&uniqueDay&&exact.length>=2&&exact.every(({x})=>sameTarget(x))&&!fact.repeatDays?.length){
  // Preserve the first object and its original fingerprint; only identical
  // complete rows for the same documented due day are redundant.
  if(!exact.every(({x})=>JSON.stringify(x)===JSON.stringify(exact[0].x)))return plan;
  const remove=new Set(exact.slice(1).map(x=>x.i));return {...plan,homework:list.filter((_,i)=>!remove.has(i))};
 }
 if(issue.type==='incomplete'&&!fact.repeatDays?.length&&uniqueDay){
  const prefixes=list.map((x,i)=>({x,i})).filter(({x})=>noGroup(x)&&sameSubject(x.subject,fact.subject)&&sameTarget(x)&&taskBody(x).length>=10&&taskBody(fact).startsWith(taskBody(x)+' '));
  if(prefixes.length===1&&!exact.length){const homework=list.slice();homework[prefixes[0].i]={...prefixes[0].x,text:fact.text,sourcePage:fact.sourcePage};return {...plan,homework};}
 }
 if(issue.type==='missing'&&!exact.length&&!fact.repeatDays?.length&&!list.some(x=>contains(x.text,fact.text)||contains(fact.text,x.text))){
  const {evidence,sourceQuote,...item}=fact;return {...plan,homework:[...list,item]};
 }
 return plan;
}
function repairEvent(plan,issue,pages){
 const facts=eventFacts(pages),fact=uniqueFact(facts.filter(x=>x.sourcePage===issue.sourcePage&&quoteMatches(issue,x,x.title)),x=>x.day+'|'+norm(x.title));
 if(!fact||!plan.days?.[fact.day]||plan.days[fact.day].closed)return plan;
 const days={...plan.days},all=DAYS.flatMap(d=>(days[d]?.events||[]).map((x,i)=>({d,x,i})));
 const exact=all.filter(({x})=>!x.group&&comparable(x.title,fact.title)&&(!x.time||!fact.time||comparable(x.time,fact.time)));
 const uniqueDay=facts.filter(x=>comparable(x.title,fact.title)).every(x=>x.day===fact.day);
 const replace=(d,events)=>{days[d]={...days[d],events};};
 if(issue.type==='wrong_day'&&uniqueDay&&exact.length===1&&exact[0].d!==fact.day&&!exact[0].x.group){
  const {d,x,i}=exact[0];if(x.time&&(!fact.time||!comparable(x.time,fact.time)))return plan;
  replace(d,days[d].events.filter((_,j)=>j!==i));replace(fact.day,[...days[fact.day].events,x]);return {...plan,days};
 }
 if(issue.type==='duplicate'&&exact.length>=2&&exact.every(e=>e.d===fact.day&&JSON.stringify(e.x)===JSON.stringify(exact[0].x))){
  const ids=new Set(exact.slice(1).map(x=>x.i));replace(fact.day,days[fact.day].events.filter((_,i)=>!ids.has(i)));return {...plan,days};
 }
 if(issue.type==='incomplete'&&uniqueDay&&!exact.length){
  const matches=all.filter(({d,x})=>d===fact.day&&!x.group&&norm(x.title).length>=8&&norm(fact.title).startsWith(norm(x.title)+' ')&&(!x.time||fact.time&&comparable(x.time,fact.time)));
  if(matches.length===1){const events=days[fact.day].events.slice();events[matches[0].i]={...matches[0].x,title:fact.title,time:matches[0].x.time||fact.time};replace(fact.day,events);return {...plan,days};}
 }
 if(issue.type==='missing'&&uniqueDay&&!all.some(({x})=>contains(x.title,fact.title)||contains(fact.title,x.title))){
  replace(fact.day,[...days[fact.day].events,{title:fact.title,time:fact.time}]);return {...plan,days};
 }
 return plan;
}
export function applyTargetedRepairs(initial,issues,pages){
 let plan=initial,applied=0,rejected=0;
 const decisions=[];
 const reject=(issue,reason)=>{rejected++;decisions.push({category:issue.category,type:issue.type,sourcePage:issue.sourcePage,reason});};
 for(const issue of issues.slice(0,20)){
  const page=pages[issue.sourcePage-1],quote=issue.sourceQuote||'',pageText=text(page);
  const grade=String(plan.grade||'');
  const scopeText=/^[1-7][A-Z]$/.test(grade)?pageText.replace(new RegExp('\\b'+grade+'\\b','giu'),''):pageText;
  if(!['missing','wrong_day','duplicate','incomplete'].includes(issue.type)){reject(issue,'unsupported_type');continue;}
  if(!page){reject(issue,'missing_source_page');continue;}
  if(norm(quote).length<6){reject(issue,'short_quote');continue;}
  if(!sourceQuoteVerified(page,quote)){reject(issue,'quote_not_in_page_stream');continue;}
  if(scoped(scopeText)){reject(issue,'group_scope_ambiguous');continue;}
  let next=plan;
  if(issue.category==='events')next=repairEvent(plan,issue,pages);
  else if(issue.category==='homework'){
   next=repairHomework(plan,issue,pages);
   if(next!==plan||issue.type!=='missing'){if(next===plan){reject(issue,'homework_fact_or_target_not_unique');continue;}}else{
   // Only unambiguous canonical source cells, never a paraphrase or guessed day.
   const cells=extractHomeworkEvidenceCells(pages).filter(c=>c.sourcePage===issue.sourcePage&&contains(quote,c.text)&&!c.group);
   const candidates=reconcileHomeworkWithPdf([],pages).homework.filter(t=>t.sourcePage===issue.sourcePage&&cells.some(c=>contains(c.text,t.text))&&!t.group);
   // Avoid adding a second variant of an existing assignment. Exact task
   // identity includes deadline, subject, repeat days and group.
   const missing=candidates.filter(t=>!plan.homework?.some(x=>norm(x.text)===norm(t.text)||contains(x.text,t.text)||contains(t.text,x.text)));
   const homework=addOnly(plan.homework||[],missing,taskKey);
   if(homework.length>(plan.homework||[]).length)next={...plan,homework};
   }
  }else if(issue.category==='vocabulary'&&issue.type==='missing'){
   if((plan.vocabulary||[]).some(v=>v.group)){reject(issue,'grouped_vocabulary');continue;}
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
  }else if(issue.category==='packing'&&issue.type==='missing'){
   const recovered=reconcilePacking(plan,pages),days={...plan.days};
   const relevant=x=>!x.group&&contains(quote,x.label.replace(/\s*\(valgfritt\)$/iu,''))&&
    !DAYS.some(d=>(plan.days[d]?.bring||[]).some(y=>gearKey(y)===gearKey(x)))&&!(plan.everyday||[]).some(y=>gearKey(y)===gearKey(x));
   let changed=false;
   for(const d of DAYS){
    if(!days[d]||days[d].closed)continue;
    // Day can be established by source geometry, not necessarily repeated in the quote.
    const list=addOnly(days[d].bring||[],(recovered.days[d]?.bring||[]).filter(x=>relevant(x)&&(contains(quote,d)||DAYS.filter(other=>(recovered.days[other]?.bring||[]).some(y=>gearKey(y)===gearKey(x))).length===1)),gearKey);
    if(list.length>(days[d].bring||[]).length){days[d]={...days[d],bring:list};changed=true;}
   }
   const common=addOnly(plan.everyday||[],(recovered.everyday||[]).filter(relevant),gearKey);
   if(changed||common.length>(plan.everyday||[]).length)next={...plan,days,everyday:common};
  }
  if(next===plan){reject(issue,['homework','events','packing','vocabulary'].includes(issue.category)?'no_safe_'+issue.category+'_change':'unsupported_category');continue;}
  // Do not allow a global reconcile to rewrite other fields. Use only its
  // diagnostics for the exact candidate; if it wants further changes the
  // candidate is not eligible for automatic publication.
  const checked=reconcilePacking(next,pages);
  const unchanged=JSON.stringify(checked.days)===JSON.stringify(next.days)&&JSON.stringify(checked.everyday||[])===JSON.stringify(next.everyday||[])&&JSON.stringify(checked.notices||[])===JSON.stringify(next.notices||[])&&JSON.stringify(checked.dayNotes||{})===JSON.stringify(next.dayNotes||{});
  // Do not apply unrelated global changes. Defer them as an explicit pending
  // source-repair diagnostic, so a useful local edit can be reviewed together
  // with other proposed repairs. A pending source repair blocks full approval.
  const audit=unchanged?checked.packingAudit:{...checked.packingAudit,status:'attention',pendingSourceRepairs:1};
  plan={...next,packingAudit:audit,packingConsistencyVersion:checked.packingConsistencyVersion};
  applied++;decisions.push({category:issue.category,type:issue.type,sourcePage:issue.sourcePage,reason:'candidate_applied'});
 }
 return {plan,applied,rejected,decisions,truncated:Math.max(0,issues.length-20)};
}
