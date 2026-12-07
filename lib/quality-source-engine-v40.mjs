/** Experimental, read-only source engine. No storage or production routing. */
import {createHash} from 'node:crypto';
import {sourceRows} from './homework-shared-deadline.mjs';
import {homeworkFacts,eventFacts,norm} from './quality-source-evidence.mjs';
import {genericPackingFromPages} from './packing-consistency.mjs';
import {applyTargetedRepairs} from './quality-targeted-repair.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
const digest=x=>createHash('sha256').update(x).digest('hex');
const clean=x=>String(x??'').normalize('NFKC').replace(/\s+/gu,' ').trim();
export function buildSourceCatalogue(bytes,pages){
 if(!Array.isArray(pages)||!pages.length||pages.length>16)throw Error('invalid_source_pages');
 const hash=digest(bytes),rows=[],facts=[],seen=new Set();
 const insert=(array,record)=>{
  const key=JSON.stringify(record),id='s_'+digest(hash+'|'+key).slice(0,32);
  if(!seen.has(id)){seen.add(id);array.push({id,...record});}
 };
 for(const [i,page] of pages.entries()){
  for(const r of sourceRows(page)){
   if(!clean(r.text))continue;
   insert(rows,{kind:'row',page:i+1,box:[r.x,r.y,r.endX],text:clean(r.text)});
  }
 }
 const add=(category,x,value,day)=>{if(!Number.isInteger(x.sourcePage)||x.sourcePage<1||x.sourcePage>pages.length||!clean(value)||!clean(x.sourceQuote))return;
  insert(facts,{kind:'fact',category,page:x.sourcePage,text:clean(value),quote:clean(x.sourceQuote),day:day||null,group:x.group||null,subject:x.subject||null,time:x.time||null,repeatDays:x.repeatDays||[],every:x.every===true,optional:x.optional===true,evidence:x.evidence||'explicit-packing'});
 };
 for(const x of homeworkFacts(pages))add('homework',x,x.text,x.dueDay);
 for(const x of eventFacts(pages))add('events',x,x.title,x.day);
 for(const x of genericPackingFromPages(pages))add('packing',x,x.label,x.day);
 if(rows.length>5000||facts.length>1000)throw Error('source_catalogue_limit');
 return {version:1,hash,pageCount:pages.length,rows,facts,emptyPages:pages.map((_,i)=>i+1).filter(i=>!rows.some(r=>r.page===i))};
}
/** Exact existing item identity; ambiguous or missing links remain unresolved. */
export function linkPlanFacts(plan,catalogue){
 const items=[];
 for(const [i,x] of (plan.homework||[]).entries())items.push({category:'homework',index:i,text:x.text,day:x.dueDay||null,group:x.group||null,subject:x.subject||null,repeatDays:x.repeatDays||[]});
 for(const day of DAYS){for(const [i,x] of (plan.days?.[day]?.events||[]).entries())items.push({category:'events',index:i,text:x.title,day,group:x.group||null,time:x.time||null});for(const [i,x] of (plan.days?.[day]?.bring||[]).entries())items.push({category:'packing',index:i,text:x.label,day,group:x.group||null});}
 for(const [i,x] of (plan.everyday||[]).entries())items.push({category:'packing',index:i,text:x.label,day:null,group:x.group||null,every:true});
 return items.map(item=>{
  const candidates=catalogue.facts.filter(f=>f.category===item.category&&norm(f.text)===norm(item.text)&&f.day===item.day&&norm(f.group)===norm(item.group)&&(!item.every||f.every)&&(!f.every||item.every)&&(!item.subject||norm(f.subject)===norm(item.subject))&&(!item.time||norm(f.time)===norm(item.time))&&(!item.repeatDays||JSON.stringify(f.repeatDays)===JSON.stringify(item.repeatDays)));
  const {text,...identity}=item;
  return {...identity,sourceId:candidates.length===1?candidates[0].id:null,state:candidates.length===1?'linked':candidates.length?'ambiguous':'unresolved'};
 });
}
/** Convert model-supplied IDs, never model-generated replacement text, to
 * canonical excerpts. The established repair engine still checks scope,
 * uniqueness, dates, actual plan identity and deterministic audits. */
export function resolveSourceIssues(issues,catalogue){
 const facts=new Map(catalogue.facts.map(f=>[f.id,f])),resolved=[],decisions=[];
 for(const issue of issues.slice(0,20)){
  const f=facts.get(issue.sourceId);
  if(!f||f.category!==issue.category||f.page!==issue.sourcePage||f.group){
   decisions.push({category:issue.category,type:issue.type,reason:'unresolved_source_id'});continue;
  }
  resolved.push({category:issue.category,type:issue.type,sourcePage:f.page,sourceQuote:f.quote,detail:'Source ID '+f.id});
 }
 return {resolved,decisions};
}
export function repairFromSourceIds(bytes,plan,issues,pages,catalogue){
 // Rebuild from the original input; never trust a caller's catalogue.
 const actual=buildSourceCatalogue(bytes,pages);
 if(JSON.stringify(actual)!==JSON.stringify(catalogue))throw Error('source_catalogue_mismatch');
 const {resolved,decisions}=resolveSourceIssues(issues,actual);
 const result=applyTargetedRepairs(plan,resolved,pages);
 return {...result,rejected:result.rejected+decisions.length,decisions:[...decisions,...result.decisions]};
}
