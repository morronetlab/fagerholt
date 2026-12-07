/** One isolated preview benchmark; never merge this branch. No production cache writes.
 * At most 28 quality model calls; no new original interpretation calls. Only
 * the exact seven published PDF hashes and already existing AI candidates.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {officialFetch} from './collect-quality-originals.mjs';
import {digestPdf} from '../lib/ai-runtime.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {runQualityGate,reviewPdfWithAI} from '../lib/ai-quality-gate.mjs';
import {reconcilePacking} from '../lib/packing-consistency.mjs';
import {reviewCandidate} from '../lib/ai-quality-gate.mjs';
import {buildSourceCatalogue,linkPlanFacts,resolveSourceIssues} from '../lib/quality-source-engine-v40.mjs';
if(process.env.CONTEXT!=='deploy-preview'||process.env.HEAD!=='test/quality-v40-w50-shadow'||String(process.env.REVIEW_ID)!=='277')process.exit(0);
const manifest=JSON.parse(readFileSync(new URL('../tests/quality/w50-incident-sources.json',import.meta.url),'utf8'));
const report={state:'started',year:manifest.year,week:manifest.week,commit:process.env.COMMIT_REF||null,startedAt:new Date().toISOString(),maxModelCalls:28,modelCalls:0,directProductionWrites:0,cacheReadMode:'statusOnly (normal server-side monitoring/evidence refresh may occur)',goldenStatus:'pending_human_review',accuracyClaim:'none; AI review counts are not ground truth',cases:[]};
const emit=()=>{
 const json=JSON.stringify(report,null,2);
 writeFileSync('public/quality-v40-w50-report.json',json);
 console.log('QUALITY_V40_W50_REPORT '+JSON.stringify(report));
};
const q=x=>x?{revision:x.revision,status:x.status,reason:x.reason,issues:x.issues,applied:x.applied||0,rejected:x.rejected||0,modelCalls:x.modelCalls||0,usage:x.usage||null,finalIssues:x.finalIssues||[],rejectedIssues:x.rejectedIssues||[]}:null;
async function test(t){
 const row={school:t.school,grade:t.grade,sha256:t.sha256,reportedIssues:t.baselineIssues,state:'started',modelCalls:0};
 try{
  const bytes=await officialFetch(t.pdf,{pdf:true});
  if(digestPdf(bytes)!==t.sha256)throw Error('source_changed');
  const response=await fetch('https://www.skoleuka.no/api/plan?'+new URLSearchParams({school:t.school,grade:t.grade,statusOnly:'1'}),{signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error('cache_read_failed');
  const old=await response.json();
  let info;try{info=JSON.parse(Buffer.from(String(old.practicalPriorityToken||'').split('.')[0],'base64url').toString('utf8'));}catch{}
  if(old.parser!=='ai'||old.aiStatus!=='ready'||old.schoolId!==t.school||old.grade!==t.grade||old.year!==manifest.year||old.week!==manifest.week||info?.hash!==t.sha256)throw Error('no_matching_cache');
  row.before=q(old.qualityReview);
  row.parserModel=old.model||null;
  const pages=await pdfPages(bytes.slice());
  if(pages.length!==t.pages)throw Error('source_changed');
  const pageTexts=pages.map(p=>(p.items||[]).map(x=>x.text).join(' '));
  const status=old.interpretationStatus||((old.status==='partial'&&old.qualityReview?.status==='partial'&&String(old.warning||'').startsWith('Kvalitetskontrollen fant avvik'))?'ok':old.status);
  const audited=reconcilePacking(old,pages);
  const stable=JSON.stringify(reviewCandidate(old))===JSON.stringify(reviewCandidate(audited));
  const initial={...old,status,interpretationStatus:status,packingAudit:stable?audited.packingAudit:{...audited.packingAudit,status:'attention',pendingSourceRepairs:1}};
  const catalogue=buildSourceCatalogue(bytes,pages);
  const links=linkPlanFacts(initial,catalogue);
  row.catalogue={rows:catalogue.rows.length,facts:catalogue.facts.length,emptyPages:catalogue.emptyPages,linked:links.filter(x=>x.state==='linked').length,totalItems:links.length};
  row.comparisons=[];
  const model='gpt-4.1-mini';
  for(const engine of ['legacy-3.4','source-id-4.0']){
  let diagnostics,proposal;
  let calls=0,idDecisions=[],resolvedIds=0;
  const result=await runQualityGate(bytes,initial,{grade:t.grade,week:manifest.week,year:manifest.year,pdf:old.pdf,source:old.source,pageCount:pages.length,pageLayouts:pages,pageTexts,apiKey:process.env.OPENAI_API_KEY,model,onDiagnostics:x=>{diagnostics=x;},onProposal:x=>{proposal=x;}},{review:async(b,o)=>{if(report.modelCalls>=report.maxModelCalls)throw Error('model_budget_exhausted');calls++;row.modelCalls++;report.modelCalls++;if(engine==='legacy-3.4'||calls>1)return reviewPdfWithAI(b,o);
   const raw=await reviewPdfWithAI(b,{...o,sourceCatalogue:catalogue});
   const issues=raw.issues.map(i=>{const resolution=resolveSourceIssues([i],catalogue);idDecisions.push(...resolution.decisions);if(resolution.resolved.length){resolvedIds++;return {...i,...resolution.resolved[0]};}return {...i,sourcePage:null,sourceQuote:''};});
   return {...raw,issues};}});
  const codes=items=>(items||[]).map(({category,type,sourcePage})=>({category,type,sourcePage}));
  const candidate=proposal?.candidate||result;
  row.comparisons.push({engine,model,resolvedIds,idDecisions,modelCalls:calls,firstReviewIssues:codes(diagnostics?.initial),decisions:diagnostics?.repairDecisions||[],truncated:diagnostics?.repairTruncated||0,after:q(result.qualityReview),stagedPartial:q(proposal?.candidate?.qualityReview),contentChanged:JSON.stringify(reviewCandidate(candidate))!==JSON.stringify(reviewCandidate(initial)),candidateDisposition:result.qualityReview.status==='approved'?'approved':proposal?'partial_proposal':'retained_original',state:result.qualityReview.reason==='review_failed'?'review_failed':'completed'});
  }
  row.state=row.comparisons.every(x=>x.state==='completed')?'completed':'review_failed';
 }catch(e){row.state=['source_changed','cache_read_failed','no_matching_cache'].includes(e.message)?e.message:'failed';}
 return row;
}
if(!process.env.OPENAI_API_KEY){report.state='missing_build_key';emit();process.exit(0);}
emit();
for(let i=0;i<manifest.sources.length;i+=2){
 report.cases.push(...await Promise.all(manifest.sources.slice(i,i+2).map(test)));
 emit();
}
report.state=report.cases.every(x=>x.state==='completed')?'completed':'incomplete';
report.summary={completed:report.cases.filter(x=>x.state==='completed').length,failed:report.cases.filter(x=>x.state!=='completed').length,byEngine:['legacy-3.4','source-id-4.0'].map(engine=>{const rows=report.cases.flatMap(x=>x.comparisons||[]).filter(x=>x.engine===engine);return {engine,completed:rows.filter(x=>x.state==='completed').length,approved:rows.filter(x=>x.candidateDisposition==='approved').length,partialProposals:rows.filter(x=>x.candidateDisposition==='partial_proposal').length,contentChanged:rows.filter(x=>x.contentChanged).length,modelCalls:rows.reduce((n,x)=>n+x.modelCalls,0)};})};
report.finishedAt=new Date().toISOString();emit();
