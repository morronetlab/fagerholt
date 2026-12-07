/** Aggregate redacted benchmark artifacts, verify exact sample identity and budgets. */
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const ENGINES=['A','B','C','D'];
const EXPECTED='854a2bfab267edd0be92a0b5289b3363474620730766dc84a2a28b2fb9ac0e1c';
export function checkManifest(m){
 const digest=createHash('sha256').update(m.sources.map(x=>[x.school,x.grade,x.pdf,x.sha256,x.pages].join('|')).join('\n')).digest('hex');
 if(digest!==EXPECTED||m.year!==2026||m.week!==50||m.sources.length!==30||new Set(m.sources.map(x=>x.sha256)).size!==30)throw Error('frozen_manifest_mismatch');
 return digest;
}
const sum=(xs,f)=>xs.reduce((s,x)=>s+(f(x)||0),0);
const mergeCounts=xs=>{const out={};for(const x of xs)for(const [k,v] of Object.entries(x||{})){if(!Number.isSafeInteger(v)||v<0)throw Error('invalid_count');out[k]=(out[k]||0)+v;}return out;};
export function aggregate(manifest,reports){
 const manifestDigest=checkManifest(manifest),cases=[],byHash=new Map();
 for(const r of reports){
  if(r.dataset!=='random30'||r.productionWrites!==0||r.accuracyClaim!==null||r.cases?.length!==1||r.maxCalls!==17||r.engines?.join(',')!==ENGINES.join(','))throw Error('invalid_shard');
  const row=r.cases[0];
  if(!manifest.sources.some(s=>s.sha256===row.sha256&&s.school===row.school&&s.grade===row.grade)||byHash.has(row.sha256))throw Error('unexpected_or_duplicate_case');
  if(!Number.isSafeInteger(r.modelCalls)||r.modelCalls<0||r.modelCalls>17)throw Error('call_budget_exceeded');
  if(sum(Object.values(row.engines||{}),x=>x.modelCalls)!==r.modelCalls)throw Error('call_accounting_mismatch');
  byHash.set(row.sha256,{...row,modelCalls:r.modelCalls,models:r.models});
 }
 for(const s of manifest.sources)cases.push(byHash.get(s.sha256)||{school:s.school,grade:s.grade,sha256:s.sha256,status:'not_reported',engines:{},modelCalls:0});
 const common=cases.filter(r=>ENGINES.every(e=>r.engines[e]?.status==='completed'));
 const summary={};
 for(const e of ENGINES){
  const rows=cases.map(c=>c.engines[e]).filter(Boolean),ok=rows.filter(r=>r.status==='completed'),paired=common.map(c=>c.engines[e]);
  summary[e]={completed:ok.length,failedOrMissing:30-ok.length,modelCalls:sum(rows,r=>r.modelCalls),extractionSeconds:sum(rows,r=>r.extractionSeconds),totalSeconds:sum(rows,r=>r.totalSeconds),extractionUsage:mergeCounts(rows.map(r=>r.extractionUsage)),judgeUsage:mergeCounts(rows.map(r=>r.judgeUsage)),allCompletedJudgeIssues:sum(ok,r=>r.judge.issues),commonCompleted:paired.length,commonJudgePass:paired.filter(r=>r.judge.pass).length,commonFullyChecked:paired.filter(r=>r.judge.fullyChecked===true).length,commonMissingCoverage:sum(paired,r=>r.judge.coverageMissing),commonUncertainChecks:sum(paired,r=>r.judge.checks?.uncertain),commonJudgeIssues:sum(paired,r=>r.judge.issues),commonIssueCounts:mergeCounts(paired.map(r=>r.judge.issueCounts)),commonCheckCounts:mergeCounts(paired.map(r=>r.judge.checks)),commonCategories:mergeCounts(paired.map(r=>r.categories))};
 }
 const modelCalls=sum(cases,c=>c.modelCalls);
 if(modelCalls>510)throw Error('global_budget_exceeded');
 const models=new Set(reports.map(r=>JSON.stringify(r.models)));
 if(models.size>1)throw Error('inconsistent_model_configuration');
 return {version:'6.0.6',dataset:'random30',manifestDigest,referenceStatus:'not_human_adjudicated',accuracyClaim:null,productionWrites:0,requested:30,reported:reports.length,commonCompleted:common.length,modelCalls,maxModelCalls:510,models:reports[0]?.models??null,summary,cases,status:common.length===30?'completed':'partial'};
}
async function main(){
 const [input='quality-v606-shards',output='quality-v606-results/report.json']=process.argv.slice(2);
 const manifest=JSON.parse(await readFile('tests/quality/v60-random30-sources.json','utf8'));
 const reports=[];
 for(const f of await readdir(input,{withFileTypes:true}).catch(()=>[])){
  if(!f.isDirectory()||!/^v606-case-\d+$/.test(f.name))continue;
  try{reports.push(JSON.parse(await readFile(join(input,f.name,'report.json'),'utf8')));}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const report=aggregate(manifest,reports);
 await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n');
 console.log('V606_SUMMARY '+JSON.stringify({status:report.status,reported:report.reported,commonCompleted:report.commonCompleted,modelCalls:report.modelCalls,summary:report.summary}));
 process.exitCode=report.status==='completed'?0:1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('aggregate_failed',e.message);process.exitCode=1;});
