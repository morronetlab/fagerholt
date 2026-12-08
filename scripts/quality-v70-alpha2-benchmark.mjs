/** Paid opt-in diagnostic comparison. Never accesses production APIs, caches or user data. */
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parseArgs} from 'node:util';
import {interpretV70Alpha2} from './quality-v70-alpha2.mjs';
import {projectFacts,evaluateBlind} from './quality-v60-blind.mjs';
import {checkManifest} from './quality-v606-aggregate.mjs';
const exec=promisify(execFile);
const CASES=[2,4,12,19,27,28]; // Mosby pilot, suspect approval, all four C technical failures.
const variants={
 'adaptive-full':{model:'gpt-5.4-mini',repairModel:'gpt-5.4',contextMode:'full',maxRepairs:1},
 'mini-no-repair':{model:'gpt-5.4-mini',repairModel:'gpt-5.4',contextMode:'full',maxRepairs:0}
};
const reviewModel='gpt-5.4-mini',judgeModel='gpt-4.1';
const MAX=14*1024*1024,MAX_CALLS=6;
const price={'gpt-4.1':[2,.5,8],'gpt-5.4-mini':[.75,.075,4.5],'gpt-5.4':[2.5,.25,15]};
const countBy=xs=>xs.reduce((a,x)=>(a[x]=(a[x]||0)+1,a),{});
const safeCode=e=>/^[a-zA-Z0-9_.:$-]{1,120}$/.test(e?.message||'')?e.message:'stage_failed';
const trusted=s=>{try{const u=new URL(s);return u.protocol==='https:'&&u.hostname==='www.minskole.no'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&/\.pdf$/i.test(u.pathname);}catch{return false;}};
async function original(src){
 let url=src.pdf;
 for(let i=0;i<4;i++){
  if(!trusted(url))throw Error('untrusted_pdf');
  const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(45000),headers:{'User-Agent':'Skoleuka isolated alpha benchmark'}});
  if([301,302,303,307,308].includes(r.status)){const l=r.headers.get('location');await r.body?.cancel();if(!l)throw Error('redirect_missing');url=new URL(l,url).href;continue;}
  if(!r.ok||Number(r.headers.get('content-length')||0)>MAX){await r.body?.cancel();throw Error('pdf_download_failed');}
  const reader=r.body.getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX)throw Error('pdf_too_large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=Buffer.concat(chunks);
  if(bytes.subarray(0,4).toString()!=='%PDF'||createHash('sha256').update(bytes).digest('hex')!==src.sha256)throw Error('pdf_hash_mismatch');
  return bytes;
 }
 throw Error('redirect_limit');
}
function usageSummary(rows,calls){
 const known=rows.filter(x=>Number.isFinite(x.input)&&Number.isFinite(x.output)&&price[x.model]);
 const total=known.reduce((n,x)=>{const [input,cached,output]=price[x.model],c=Math.min(x.input,Math.max(0,x.cached||0));return n+((x.input-c)*input+c*cached+x.output*output)/1e6;},0);
 return {calls,callsWithUsage:known.length,input:known.reduce((n,x)=>n+x.input,0),output:known.reduce((n,x)=>n+x.output,0),cached:known.reduce((n,x)=>n+(x.cached||0),0),estimatedUsd:Math.round(total*1e6)/1e6,complete:known.length===calls};
}
async function main(){
 const {values:a}=parseArgs({options:{live:{type:'boolean',default:false},variant:{type:'string'},output:{type:'string',default:'quality-v70-results/report.json'}},strict:true});
 if(!a.live||!Object.hasOwn(variants,a.variant))throw Error('explicit_live_variant_required');
 const apiKey=process.env.V60_BENCHMARK_API_KEY;if(!apiKey)throw Error('benchmark_credential_required');
 const manifest=JSON.parse(await readFile('tests/quality/v60-random30-sources.json','utf8')),manifestDigest=checkManifest(manifest);
 const config=variants[a.variant],report={version:'7.0-alpha2',variant:a.variant,config:{...config,reviewModel,judgeModel},manifestDigest,referenceStatus:'not_human_adjudicated',referenceReviewRequired:true,accuracyClaim:null,productionWrites:0,maxCallsPerCase:MAX_CALLS,maxCalls:CASES.length*MAX_CALLS,cases:[]};
 const temp=await mkdtemp(join(tmpdir(),'skoleuka-alpha-'));
 let usedTotal=0;
 try{
  for(const idx of CASES){
   const src=manifest.sources[idx],row={index:idx,school:src.school,grade:src.grade,sha256:src.sha256,pages:src.pages,status:'failed'};
   report.cases.push(row);
   let used=0,engineCalls=0;const engineUsage=[],judgeUsage=[],t=performance.now();
   const guard=async(url,o)=>{
    const u=new URL(url);
    if(u.origin!=='https://api.openai.com'||!/^\/v1\/(?:responses|files(?:\/file-[\w-]+)?)$/.test(u.pathname))throw Error('unexpected_api_destination');
    if(u.pathname==='/v1/responses'){if(used>=MAX_CALLS||usedTotal>=report.maxCalls)throw Error('benchmark_call_budget');used++;usedTotal++;}
    return fetch(url,o);
   };
   try{
    row.stage='source';
    const bytes=await original(src),file=join(temp,'original.pdf'),out=join(temp,'layout.json');
    await writeFile(file,bytes);await rm(out,{force:true});
    await exec('python',['scripts/quality_v60_layout.py',file,out],{timeout:90000,maxBuffer:32*1024*1024});
    const layout=JSON.parse(await readFile(out,'utf8'));if(layout.sha256!==src.sha256||layout.pages.length!==src.pages)throw Error('layout_mismatch');
    row.stage='engine';const start=performance.now(),opts={layout,grade:src.grade,week:manifest.week,year:manifest.year,apiKey,fetchImpl:guard};
    let result;
    try{result=await interpretV70Alpha2(bytes,{...opts,...config,reviewModel,onUsage:u=>engineUsage.push(u)});}
    finally{engineCalls=used;row.extractionSeconds=Math.round(performance.now()-start)/1000;}
    row.engine={facts:result.candidate.facts.length,categories:countBy(result.candidate.facts.map(f=>f.category)),quarantine:result.candidate.quarantine.length,quarantineReasons:countBy(result.candidate.quarantine.flatMap(f=>f.reasons)),localIssues:result.candidate.issues.length,reviewPass:result.review.pass,reviewChecks:countBy(result.review.checks.map(c=>c.state)),reviewMissing:result.review.coverageMissing,reviewInvalid:result.review.invalid,reviewIssues:result.review.issues.length,repair:result.repairs,diagnostics:result.diagnostics,cleanup:result.fileCleanup};
    row.stage='judge';
    const judge=await evaluateBlind(bytes,projectFacts(result.candidate.facts),{...opts,pageCount:src.pages,model:judgeModel,onUsage:u=>judgeUsage.push(u)});
    row.judge={pass:judge.pass,issues:judge.issues,issueCounts:judge.issueCounts,checks:countBy(judge.checks.map(c=>c.state)),coverageMissing:judge.coverageMissing,cleanup:judge.fileCleanup};
    row.status=result.fileCleanup==='deleted'&&judge.fileCleanup==='deleted'?'completed':'cleanup_failed';
   }catch(e){row.errorCode=safeCode(e);row.errorType=e.name;row.status=row.engine?'partial':'failed';}
   finally{
    row.engineUsage=usageSummary(engineUsage,engineCalls);row.judgeUsage=usageSummary(judgeUsage,used-engineCalls);
    row.modelCalls=used;row.totalSeconds=Math.round(performance.now()-t)/1000;
    console.log('V702_CASE '+JSON.stringify(row));
    report.modelCalls=usedTotal;await mkdir(resolve(a.output,'..'),{recursive:true});await writeFile(a.output,JSON.stringify(report,null,2)+'\n');
   }
  }
 }finally{await rm(temp,{recursive:true,force:true});}
 const ok=report.cases.filter(r=>r.status==='completed');
 report.summary={completed:ok.length,requested:CASES.length,modelCalls:usedTotal,judgeIssues:ok.reduce((s,r)=>s+r.judge.issues,0),judgePass:ok.filter(r=>r.judge.pass).length,internalPass:ok.filter(r=>r.engine.reviewPass).length,missingCoverage:ok.reduce((s,r)=>s+r.judge.coverageMissing,0),estimatedEngineUsd:report.cases.reduce((s,r)=>s+r.engineUsage.estimatedUsd,0),estimatedJudgeUsd:report.cases.reduce((s,r)=>s+r.judgeUsage.estimatedUsd,0),usageComplete:report.cases.every(r=>r.engineUsage.complete&&r.judgeUsage.complete)};
 await writeFile(a.output,JSON.stringify(report,null,2)+'\n');console.log('V702_SUMMARY '+JSON.stringify(report.summary));
 process.exitCode=ok.length===CASES.length?0:1;
}
main().catch(e=>{console.error('V702_STOP '+safeCode(e));process.exitCode=1;});
