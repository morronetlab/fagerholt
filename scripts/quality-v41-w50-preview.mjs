/** Isolated preview comparison. Aggregate diagnostics only; no plan publication. */
import {readFileSync,writeFileSync} from 'node:fs';
import {officialFetch} from './collect-quality-originals.mjs';
import {digestPdf} from '../lib/ai-runtime.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {interpretPdfWithAI} from '../lib/ai-plan.mjs';
import {refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
import {reviewCandidate,reviewPdfWithAI,validateQualityReview} from '../lib/ai-quality-gate.mjs';
import {auditPracticalSource} from '../lib/practical-source-audit.mjs';
if(process.env.CONTEXT!=='deploy-preview'||process.env.HEAD!=='test/quality-v41-w50-first-parse'||String(process.env.REVIEW_ID)!=='279')process.exit(0);
const manifest=JSON.parse(readFileSync(new URL('../tests/quality/w50-incident-sources.json',import.meta.url),'utf8'));
const golden=JSON.parse(readFileSync(new URL('../tests/quality/w50-golden-review.json',import.meta.url),'utf8'));
const report={state:'started',year:manifest.year,week:manifest.week,commit:process.env.COMMIT_REF||null,model:'gpt-4.1-mini',startedAt:new Date().toISOString(),maxModelCalls:28,modelCalls:0,directProductionWrites:0,goldenStatus:golden.status,accuracyClaim:'none: independent model review and reference anchoring are not visual goldens',cases:[]};
const emit=()=>writeFileSync('public/quality-v41-w50-report.json',JSON.stringify(report,null,2));
const call=async fn=>{if(report.modelCalls>=report.maxModelCalls)throw Error('budget');report.modelCalls++;return fn();};
const usage=()=>({inputTokens:0,outputTokens:0,cachedInputTokens:0,known:false});
const tally=(a,u)=>{if(!u)return;a.known=true;a.inputTokens+=u.input_tokens||0;a.outputTokens+=u.output_tokens||0;a.cachedInputTokens+=u.input_tokens_details?.cached_tokens||0;};
const codes=issues=>issues.map(({category,type,sourcePage})=>({category,type,sourcePage}));
const counts=p=>({homework:p.homework?.length||0,events:Object.values(p.days||{}).reduce((n,d)=>n+(d.events?.length||0),0),packing:Object.values(p.days||{}).reduce((n,d)=>n+(d.bring?.length||0),p.everyday?.length||0),notices:p.notices?.length||0,dayNotes:Object.values(p.dayNotes||{}).reduce((n,d)=>n+d.length,0),attendance:p.attendance?.length||0,vocabulary:p.vocabulary?.length||0,learningGoals:p.learningGoals?.length||0,subjects:p.subjects?.length||0,specialContent:p.specialContent?.length||0});
async function compare(t){
 const row={school:t.school,grade:t.grade,sha256:t.sha256,state:'started',comparisons:[]};
 try{
  const bytes=await officialFetch(t.pdf,{pdf:true});
  if(digestPdf(bytes)!==t.sha256)throw Error('source_changed');
  const pages=await pdfPages(bytes.slice());
  if(pages.length!==t.pages)throw Error('source_changed');
  const pageTexts=pages.map(p=>(p.items||[]).map(x=>x.text).join(' '));
  const base={grade:t.grade,year:manifest.year,week:manifest.week,source:t.source,pdf:t.pdf,pageCount:pages.length,pageLayouts:pages,pageTexts,apiKey:process.env.OPENAI_API_KEY,model:report.model};
  let previous=null,legacy=null;
  try{
   const res=await fetch('https://www.skoleuka.no/api/plan?'+new URLSearchParams({school:t.school,grade:t.grade,statusOnly:'1'}),{signal:AbortSignal.timeout(45000)});
   if(res.ok){const p=await res.json();let info;try{info=JSON.parse(Buffer.from(String(p.practicalPriorityToken||'').split('.')[0],'base64url').toString('utf8'));}catch{}
    if(p.parser==='ai'&&p.aiStatus==='ready'&&p.schoolId===t.school&&p.grade===t.grade&&p.year===manifest.year&&p.week===manifest.week&&info?.hash===t.sha256){previous=reviewCandidate(p);row.cached={state:'matched_hash',counts:counts(p),qualityIssues:p.qualityReview?.issues??null};}}
  }catch{}
  if(!previous)row.cached={state:'unavailable'};
  for(const engine of ['legacy-fresh','source-id-4.1']){
   const result={engine,state:'started',interpretationUsage:usage(),reviewUsage:usage()};
   row.comparisons.push(result);
   try{
    const parsed=await call(()=>interpretPdfWithAI(bytes,{...base,sourceIdMode:engine==='source-id-4.1',onSourceDiagnostics:x=>{result.rawReferences=x;},onUsage:u=>tally(result.interpretationUsage,u)}));
    const plan=refreshCachedEvidence({...parsed,schoolId:t.school},pages).plan;
    const candidate=reviewCandidate(plan);
    result.parserStatus=plan.status;result.counts=counts(plan);
    result.normalizedProvenance={total:(plan.provenance||[]).length,withSourceId:(plan.provenance||[]).filter(x=>typeof x.sourceId==='string').length};
    result.differsFromCached=previous?JSON.stringify(previous)!==JSON.stringify(candidate):null;
    result.differsFromLegacy=legacy?JSON.stringify(legacy)!==JSON.stringify(candidate):null;
    if(engine==='legacy-fresh')legacy=candidate;
    const raw=await call(()=>reviewPdfWithAI(bytes,{...base,plan,onUsage:u=>tally(result.reviewUsage,u)}));
    const checked=validateQualityReview(raw,pages.length);
    const sourceAudit=auditPracticalSource(plan,pageTexts);
    result.review={verdict:checked.verdict,allPages:checked.allPages,issues:checked.issues.length,codes:codes(checked.issues)};
    result.audits={source:{status:sourceAudit.status,missing:sourceAudit.missing,unsupported:sourceAudit.unsupported},packing:{status:plan.packingAudit?.status||'unverified',missing:plan.packingAudit?.missing||0,unresolved:plan.packingAudit?.unresolved||0,ambiguous:plan.packingAudit?.ambiguous||0}};
    result.state='completed';
   }catch{result.state='interpretation_or_review_failed';}
  }
  row.state=row.comparisons.every(x=>x.state==='completed')?'completed':'incomplete';
 }catch(e){row.state=e.message==='source_changed'?'source_changed':'source_unavailable';}
 return row;
}
if(!process.env.OPENAI_API_KEY){report.state='missing_build_key';emit();process.exit(0);}
emit();
for(const t of manifest.sources){report.cases.push(await compare(t));emit();}
report.state=report.cases.every(x=>x.state==='completed')?'completed':'incomplete';
report.summary={completed:report.cases.filter(x=>x.state==='completed').length,byEngine:['legacy-fresh','source-id-4.1'].map(engine=>{const rows=report.cases.flatMap(x=>x.comparisons).filter(x=>x.engine===engine);return {engine,completed:rows.filter(x=>x.state==='completed').length,reviewIssues:rows.reduce((n,x)=>n+(x.review?.issues||0),0),allPagePasses:rows.filter(x=>x.review?.allPages&&x.review.verdict==='pass'&&x.review.issues===0).length,rawReferences:rows.reduce((a,x)=>{for(const k of ['total','textAnchored','visualPending','unresolved'])a[k]+=x.rawReferences?.[k]||0;return a;},{total:0,textAnchored:0,visualPending:0,unresolved:0})};})};
report.finishedAt=new Date().toISOString();emit();
