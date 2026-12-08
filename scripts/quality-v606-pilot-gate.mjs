/** Paid-run gate: technical success does not mean semantic approval. */
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function pilotGate(report,source){
 const rows=report.cases||[],row=rows[0];
 if(rows.length!==1||row?.sha256!==source.sha256||row?.school!==source.school||row?.grade!==source.grade||report.productionWrites!==0||report.maxCalls!==17||!Number.isInteger(report.modelCalls)||report.modelCalls<1||report.modelCalls>17)throw Error('pilot_identity_or_budget');
 if(report.engines?.join(',')!=='A,B,C,D'||row.status!=='completed')throw Error('pilot_incomplete');
 const expected=source.pages*12;
 const results=[];
 for(const e of ['A','B','C','D']){
  const r=row.engines?.[e],j=r?.judge;
  if(r?.status!=='completed'||!j||!Number.isInteger(r.modelCalls)||r.modelCalls<1||!Number.isInteger(j.coverageMissing)||j.coverageMissing<0||j.coverageMissing>expected||!j.checks)throw Error('pilot_engine_incomplete:'+e);
  const count=Object.values(j.checks).reduce((s,n)=>s+n,0);
  if(count!==expected||Object.values(j.checks).some(n=>!Number.isInteger(n)||n<0)||(j.checks.uncertain||0)<j.coverageMissing)throw Error('pilot_coverage_accounting:'+e);
  // Every page/category must be explicitly assessed; an uncertain result is not a semantic pass.
  if(j.coverageMissing!==0)throw Error('pilot_insufficient_explicit_coverage:'+e);
  if(expected-(j.checks.uncertain||0)<Math.ceil(expected/2))throw Error('pilot_insufficient_determinate_coverage:'+e);
  if(j.cleanup!=='deleted'||(r.internal?.cleanup&&r.internal.cleanup!=='deleted'))throw Error('pilot_cleanup_failed:'+e);
  results.push({engine:e,candidates:r.candidates,modelCalls:r.modelCalls,judgeIssues:j.issues,missingChecks:j.coverageMissing,uncertainChecks:j.checks.uncertain||0,qualityApproved:j.pass===true});
 }
 if(results.reduce((s,r)=>s+r.modelCalls,0)!==report.modelCalls)throw Error('pilot_call_accounting');
 return {technicalPass:true,school:row.school,grade:row.grade,modelCalls:report.modelCalls,expectedChecksPerEngine:expected,results};
}
async function main(){
 const report=JSON.parse(await readFile(process.argv[2],'utf8'));
 const manifest=JSON.parse(await readFile('tests/quality/v60-random30-sources.json','utf8'));
 console.log('V606_PILOT_GATE '+JSON.stringify(pilotGate(report,manifest.sources[2])));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('V606_PILOT_BLOCKED '+e.message);process.exitCode=1;});
