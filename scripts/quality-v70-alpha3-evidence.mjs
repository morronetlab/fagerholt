/** Reuse 5.0 layout; geometry is advisory, never proof of semantic scope. */
import {createHash} from 'node:crypto';
import {CATEGORIES,DAYS} from './quality-v60-schema.mjs';
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains=(a,b)=>!!norm(b)&&(' '+norm(a)+' ').includes(' '+norm(b)+' ');
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0,32);
export const factKey=f=>JSON.stringify([f.category,norm(f.text),f.day,f.group,f.subject,f.kind,f.date,f.time,[...f.repeatDays].sort(),f.requirement,f.condition,f.audience,f.scope,f.selection,f.occurrences,f.timesPerOccurrence,f.submissionDay,f.durationMin,f.durationMax,f.order,f.words,f.listCategory,f.alternative]);
const boxOK=b=>b&&[b.x,b.y,b.width,b.height].every(Number.isFinite)&&b.x>=0&&b.y>=0&&b.width>0&&b.height>0&&b.x+b.width<=1000&&b.y+b.height<=1000;
const isoWeekOf=d=>{
 const thu=new Date(+d);thu.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
 return {year:thu.getUTCFullYear(),week:Math.ceil(((thu-Date.UTC(thu.getUTCFullYear(),0,1))/86400000+1)/7)};
};
// Outside-week dates require explicit, regionally verified source date and
// matching temporal scope. Do not turn future notices into current homework.
function explicitDate(date,evidence,cat){
 const [y,m,d]=date.split('-').map(Number);
 return evidence.some(e=>{
  if(checkEvidence(e,cat)!=='regional_text')return false;
  const q=e.quote;
  const iso=new RegExp('(?:^|[^\\d])'+y+'-0?'+m+'-0?'+d+'(?:$|[^\\d])');
  const numeric=new RegExp('(?:^|[^\\d])0?'+d+'[./]0?'+m+'[./]'+y+'(?:$|[^\\d])');
  return iso.test(q)||numeric.test(q);
 });
}
export function validDayDate(f,year,week,cat){
 const {date,day,category,scope,evidence}=f;
 if(!date)return true;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const d=new Date(date+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)return false;
 if(day&&DAYS[d.getUTCDay()-1]!==day)return false;
 const iso=isoWeekOf(d);
 const diff=iso.year===year?iso.week-week:iso.year-year;
 if(!diff)return scope!=='future'&&scope!=='past';
 if(!['events','notices','dayNotes'].includes(category))return false;
 if(scope!==(diff>0?'future':'past'))return false;
 return explicitDate(date,evidence,cat);
}
export function validAttendance(f,cat){
 if(!f.day||!f.time)return false;
 if(f.group&&f.group.trim())return true;
 // A group-less attendance fact is valid only when explicitly universal.
 return f.evidence.some(e=>checkEvidence(e,cat)==='regional_text'&&/\b(?:alle elever|hele trinnet|hele klassen|begge gruppene)\b/iu.test(e.quote));
}
function intersect(a,b){return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));}
export function catalogue(layout){
 const pages=new Map(),ids=new Map(),prompt=[];
 let size=0,truncated=false;
 for(const p of layout.pages){
  pages.set(p.page,p);
  const items=[];
  for(const x of [...p.lines,...p.blocks,...p.tables.flatMap(t=>t.cells)]){
   const [x0,y0,x1,y1]=x.box;
   const b={x:x0/p.width*1000,y:y0/p.height*1000,width:(x1-x0)/p.width*1000,height:(y1-y0)/p.height*1000};
   const item={id:x.id,page:p.page,text:x.text,box:b};ids.set(x.id,item);
   const compact={id:x.id,text:x.text,box:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,Math.round(v)]))};
   const n=JSON.stringify(compact).length;
   if(size+n<=180000){items.push(compact);size+=n;}else truncated=true;
  }
  prompt.push({page:p.page,state:p.state,rotation:p.rotation,items,headings:p.headings.map(h=>({id:h.lineId,text:h.text})),weekdayBands:p.weekdayBands,scopeCandidates:p.scopeCandidates.map(s=>({kind:s.kind,day:s.day,headerId:s.headerId,cellIds:s.cellIds.slice(0,60),groupCells:s.groupCells.slice(0,60)}))});
 }
 return {pages,ids,prompt,truncated};
}
export function checkEvidence(e,cat){
 if(!cat.pages.has(e.page)||cat.pages.get(e.page).state==='blank'||!boxOK(e.visualBox)||!e.quote.trim())return 'invalid';
 const cited=e.sourceIds.map(id=>cat.ids.get(id));
 if(cited.some(x=>!x||x.page!==e.page||intersect(x.box,e.visualBox)<=0))return 'invalid';
 if(cited.length&&contains(cited.map(x=>x.text).join(' '),e.quote))return 'regional_text';
 const p=cat.pages.get(e.page);
 const local=p.lines.filter(x=>{
  const [x0,y0,x1,y1]=x.box,b={x:x0/p.width*1000,y:y0/p.height*1000,width:(x1-x0)/p.width*1000,height:(y1-y0)/p.height*1000};
  return intersect(b,e.visualBox)>=0.6*b.width*b.height;
 });
 if(local.length&&contains(local.map(x=>x.text).join(' '),e.quote))return 'regional_text';
 if(contains(p.lines.map(x=>x.text).join(' '),e.quote))return 'page_text_only';
 return 'visual_unverified';
}
export function coverageCheck(rows,categories,cat){
 const seen=new Map();
 for(const r of rows){
  const key=r.page+':'+r.category;
  if(!cat.pages.has(r.page)||!categories.includes(r.category)||seen.has(key))throw Error('coverage_invalid');
  seen.set(key,r);
 }
 // Incomplete model coverage is evidence of uncertainty, not absence.
 for(const p of cat.pages.keys())for(const c of categories)if(!seen.has(p+':'+c))
  seen.set(p+':'+c,{page:p,category:c,state:'uncertain',reason:'missing_model_coverage'});

 return seen;
}
export function validateStructure(raw,cat){
 const seen=new Set();
 for(const p of raw.pages){
  if(!cat.pages.has(p.page)||seen.has(p.page))throw Error('structure_page_invalid');
  seen.add(p.page);
  if(p.state==='blank'&&cat.pages.get(p.page).state!=='blank')throw Error('structure_false_blank');
  if(p.state==='blank'&&p.sections.length)throw Error('structure_blank_sections');
  for(const s of p.sections){
   if(s.page!==p.page||!boxOK(s.box)||s.sourceIds.some(id=>cat.ids.get(id)?.page!==p.page))throw Error('structure_region_invalid');
  }
  if(p.unclassifiedRegions.some(b=>!boxOK(b)))throw Error('structure_region_invalid');
 }
 if(seen.size!==cat.pages.size)throw Error('structure_missing_page');
 return raw;
}
export function reconcile(parts,cat,meta){
 const accepted=[],quarantine=[],issues=[],audit=[],coverage=[];
 for(const p of parts){
  coverage.push(...coverageCheck(p.coverage,p.categories,cat).values());
  for(const f of p.facts){
   const reasons=[];
   if(!p.categories.includes(f.category)||!f.text.trim())reasons.push('category_or_text');
   if(f.selection==='self_selected_days'&&(f.day||f.repeatDays.length))reasons.push('self_selected_conflict');
   if(new Set(f.repeatDays).size!==f.repeatDays.length)reasons.push('duplicate_repeat_day');
   if(f.time&&!/^(?:[01]\d|2[0-3]):[0-5]\d(?:[–-](?:[01]\d|2[0-3]):[0-5]\d)?$/.test(f.time))reasons.push('invalid_time');
   if(f.time?.length>5&&f.time.slice(0,5)>=f.time.slice(-5))reasons.push('invalid_time_range');
   if(!validDayDate(f,meta.year,meta.week,cat))reasons.push('date_scope');
   if(f.category==='attendance'&&!validAttendance(f,cat))reasons.push('attendance_scope');
   if(['homework','packing'].includes(f.category)&&f.audience==='parents')reasons.push('parent_action');
   if(f.category==='packing'&&!f.requirement)reasons.push('packing_requirement');
   if(f.category==='vocabulary'&&!f.words.length)reasons.push('empty_words');
   if(!f.evidence.length)reasons.push('missing_evidence');
   const status=f.evidence.map(e=>checkEvidence(e,cat));
   if(status.includes('invalid'))reasons.push('invalid_evidence');
   const item={...f,id:'v60_'+hash([meta.sha256,factKey(f),f.evidence]),sourceStatus:status};
   if(reasons.length){quarantine.push({...item,reasons});continue;}
   if(status.some(s=>s!=='regional_text'))issues.push({type:'source_review',factId:item.id});
   const previous=accepted.find(x=>factKey(x)===factKey(item)&&x.evidence.some(a=>item.evidence.some(b=>a.page===b.page&&norm(a.quote)===norm(b.quote)&&intersect(a.visualBox,b.visualBox)>=.85*Math.min(a.visualBox.width*a.visualBox.height,b.visualBox.width*b.visualBox.height))));
   if(previous){
    for(let i=0;i<item.evidence.length;i++){const e=item.evidence[i];if(!previous.evidence.some(x=>JSON.stringify(x)===JSON.stringify(e))){previous.evidence.push(e);previous.sourceStatus.push(item.sourceStatus[i]);}}
    audit.push({type:'same_source_duplicate',retained:previous.id,removed:item.id});continue;
   }
   accepted.push(item);
  }
 }
 const cov=coverageCheck(coverage,CATEGORIES,cat);
 for(const r of cov.values()){
  const found=accepted.some(f=>f.category===r.category&&f.evidence.some(e=>e.page===r.page));
  if((r.state==='present'&&!found)||(r.state==='absent'&&found)||r.state==='uncertain')issues.push({type:'coverage_review',page:r.page,category:r.category});
 }
 // Never drop same-source facts across categories: an activity and its
 // equipment instruction, or a notice and a day note, may both matter.
 for(let i=0;i<accepted.length;i++)for(const b of accepted.slice(i+1)){
  const a=accepted[i];if(a.category!==b.category||norm(a.text)!==norm(b.text)||a.group!==b.group||a.day!==b.day)continue;
  if(a.category==='packing'&&a.requirement!==b.requirement)issues.push({type:'requirement_conflict',factIds:[a.id,b.id]});
 }
 if(!accepted.length&&[...cat.pages.values()].some(p=>p.state!=='blank'))issues.push({type:'empty_document'});
 return {facts:accepted,quarantine,issues,audit,coverage,publicationAllowed:false};
}
export function checkReview(raw,candidate,cat){
 const rows=coverageCheck(raw.checks,CATEGORIES,cat);
 const ids=new Set(candidate.facts.map(f=>f.id));
 for(const i of raw.issues){
  if(!cat.pages.has(i.page)||i.factIds.some(id=>!ids.has(id))||i.evidence.some(e=>checkEvidence(e,cat)==='invalid'))throw Error('review_issue_invalid');
 }
 const pass=raw.verdict==='pass'&&raw.issues.length===0&&[...rows.values()].every(x=>['complete','absent'].includes(x.state))&&candidate.quarantine.length===0&&candidate.issues.length===0;
 return {...raw,checks:[...rows.values()],coverageMissing:[...rows.values()].filter(x=>x.reason==='missing_model_coverage').length,pass};
}
