/** Opt-in comparative runner. Reads official hash-pinned PDFs; never calls Skoleuka endpoints. */
import {readFile,writeFile,mkdir,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {execFile as execFileCb} from 'node:child_process';
import {promisify} from 'node:util';
import {parseArgs} from 'node:util';
import {interpretPdfWithAI} from '../lib/ai-plan.mjs';
import {runQualityGate} from '../lib/ai-quality-gate.mjs';
import {refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {interpretV60} from './quality-v60-engine.mjs';
import {projectLegacy,projectFacts,evaluateBlind} from './quality-v60-blind.mjs';
const exec=promisify(execFileCb),MAX=14*1024*1024;
const BASELINE='23e4eee28a0c3ff79e983108ddfbe4965c7a466b';
const trusted=s=>{try{const u=new URL(s);return u.protocol==='https:'&&u.hostname==='www.minskole.no'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&/\.pdf$/i.test(u.pathname);}catch{return false;}};
async function original(src,dir){
 if(!trusted(src.pdf))throw Error('untrusted_pdf');
 let bytes;
 if(dir){const path=join(dir,basename(decodeURIComponent(new URL(src.pdf).pathname)));if((await stat(path)).size>MAX)throw Error('pdf_too_large');bytes=await readFile(path);}
 else{
  let url=src.pdf;
  for(let i=0;i<4;i++){
   if(!trusted(url))throw Error('untrusted_redirect');
   const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(45000),headers:{'User-Agent':'Skoleuka offline benchmark'}});
   if([301,302,303,307,308].includes(r.status)){const l=r.headers.get('location');await r.body?.cancel();if(!l)throw Error('redirect_missing');url=new URL(l,url).href;continue;}
   if(!r.ok||Number(r.headers.get('content-length')||0)>MAX){await r.body?.cancel();throw Error('pdf_download_failed');}
   const reader=r.body.getReader(),parts=[];let size=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX)throw Error('pdf_too_large');parts.push(value);}}finally{await reader.cancel().catch(()=>{});}
   bytes=Buffer.concat(parts);break;
  }
 }
 if(!bytes||bytes.length>MAX||bytes.subarray(0,4).toString()!=='%PDF'||createHash('sha256').update(bytes).digest('hex')!==src.sha256)throw Error('pdf_hash_mismatch');
 return bytes;
}
const countBy=(xs,k)=>xs.reduce((a,x)=>(a[x[k]]=(a[x[k]]||0)+1,a),{});
const sumUsage=rows=>({callsWithUsage:rows.length,input:rows.reduce((n,x)=>n+(x.input_tokens??x.input??0),0),output:rows.reduce((n,x)=>n+(x.output_tokens??x.output??0),0),cached:rows.reduce((n,x)=>n+(x.input_tokens_details?.cached_tokens??x.cached??0),0)});
const countReview=r=>({pass:r.pass,issues:r.issues,issueCounts:r.issueCounts,checks:countBy(r.checks,'state'),coverageMissing:r.coverageMissing,fullyChecked:r.checks.every(x=>x.state!=='uncertain'),cleanup:r.fileCleanup});
async function main(){
 const {values:a}=parseArgs({options:{live:{type:'boolean',default:false},'prepare-only':{type:'boolean',default:false},dataset:{type:'string',default:'random30'},cases:{type:'string',default:'1'},start:{type:'string',default:'0'},engines:{type:'string',default:'A,B,C,D'},'pdf-dir':{type:'string'},'rules-dir':{type:'string'},output:{type:'string',default:'quality-v60-results/report.json'},'max-calls':{type:'string',default:'20'},'max-repairs':{type:'string',default:'1'}},strict:true});
 if(!['random30','w50'].includes(a.dataset))throw Error('invalid_dataset');
 const n=Number(a.cases),offset=Number(a.start),maxCalls=Number(a['max-calls']),maxRepairs=Number(a['max-repairs']);
 const engines=[...new Set(a.engines.split(','))];
 if(!Number.isInteger(n)||n<1||n>30||!Number.isInteger(offset)||offset<0||!Number.isInteger(maxCalls)||maxCalls<1||maxCalls>540||!Number.isInteger(maxRepairs)||maxRepairs<0||maxRepairs>2||engines.some(x=>!['A','B','C','D'].includes(x)))throw Error('invalid_options');
 const manifest=JSON.parse(await readFile(a.dataset==='random30'?'tests/quality/v60-random30-sources.json':'tests/quality/w50-incident-sources.json','utf8'));
 const sources=manifest.sources.slice(offset,offset+n);
 if(sources.length!==n)throw Error('case_range');
 if(a.live===a['prepare-only'])throw Error('choose --live or --prepare-only');
 const apiKey=process.env.V60_BENCHMARK_API_KEY;
 if(a.live&&!apiKey)throw Error('V60_BENCHMARK_API_KEY required (separate benchmark credential)');
 const rulesDir=a['rules-dir']?resolve(a['rules-dir']):null;
 if(engines.includes('B')){
  if(!rulesDir)throw Error('B requires --rules-dir with pinned 5.0 checkout');
  const {stdout}=await exec('git',['-C',rulesDir,'rev-parse','HEAD']);
  if(stdout.trim()!==BASELINE)throw Error('rules_baseline_commit_mismatch');
  const status=await exec('git',['-C',rulesDir,'status','--porcelain','--untracked-files=no']);
  if(status.stdout.trim())throw Error('rules_baseline_modified');
 }
 const legacyModel=process.env.V60_LEGACY_MODEL||'gpt-4.1-mini',model=process.env.V60_MODEL||'gpt-4.1',reviewModel=process.env.V60_REVIEW_MODEL||model,judgeModel=process.env.V60_JUDGE_MODEL||reviewModel;
 const perCase=engines.reduce((s,e)=>s+({A:4,B:1,C:3,D:7+2*maxRepairs}[e]),0);
 if(a.live&&perCase*n>maxCalls)throw Error('insufficient_explicit_call_budget');
 const report={dataset:a.dataset,sourceRun:manifest.sourceRun??null,referenceStatus:'not_human_adjudicated',accuracyClaim:null,productionWrites:0,models:{legacyModel,model,reviewModel,judgeModel},rulesBaseline:BASELINE,maxCalls,engines,cases:[]};
 let used=0;
 const guardedFetch=async(url,options)=>{
  if(!a.live)throw Error('paid_call_forbidden_in_preparation');
  const u=new URL(url);
  if(u.origin!=='https://api.openai.com'||!/^\/v1\/(?:responses|files(?:\/file-[\w-]+)?)$/.test(u.pathname))throw Error('unexpected_api_destination');
  if(u.pathname==='/v1/responses'){if(used>=maxCalls)throw Error('global_call_budget');used++;}
  return fetch(url,options);
 };
 const tmp=await mkdtemp(join(tmpdir(),'skoleuka-v60-'));
 async function readRules(file,src){
      const code='import json,sys;sys.path.insert(0,sys.argv[1]);from quality_v50_unified import interpret;from pathlib import Path;Path(sys.argv[5]).write_text(json.dumps(interpret(Path(sys.argv[2]).read_bytes(),int(sys.argv[3]),int(sys.argv[4]))),encoding="utf-8")';
      const rulesFile=join(tmp,'rules.json');await rm(rulesFile,{force:true});
      await exec('python',['-c',code,join(rulesDir,'scripts'),file,String(manifest.year),String(manifest.week),rulesFile],{maxBuffer:32*1024*1024,timeout:90000});
      const x=JSON.parse(await readFile(rulesFile,'utf8'));if(x.sha256!==src.sha256)throw Error('rules_hash_mismatch');

      return x;
 }
 try{
  for(const src of sources){
   const row={school:src.school,grade:src.grade,sha256:src.sha256,engines:{}};
   report.cases.push(row);
   let bytes,layout,file;
   try{
    bytes=await original(src,a['pdf-dir']);file=join(tmp,'original.pdf');await writeFile(file,bytes);
    const layoutFile=join(tmp,'layout.json');await rm(layoutFile,{force:true});
    await exec('python',['scripts/quality_v60_layout.py',file,layoutFile],{maxBuffer:32*1024*1024,timeout:90000});
    layout=JSON.parse(await readFile(layoutFile,'utf8'));if(layout.sha256!==src.sha256||layout.pages.length!==src.pages)throw Error('layout_mismatch');
   }catch(e){row.status='source_failed';row.errorType=e.name;row.errorCode=/^[a-z_]+$/.test(e.message)?e.message:'source_preparation_failed';console.log('V60_SOURCE_FAILED '+JSON.stringify(row));continue;}
   if(a['prepare-only']){
    try{
     const pages=await pdfPages(Uint8Array.from(bytes));
     if(pages.length!==src.pages)throw Error('pdfjs_page_mismatch');
     if(engines.includes('B'))await readRules(file,src);
     row.status='prepared';
    }catch(e){row.status='source_failed';row.errorCode=/^[a-z_]+$/.test(e.message)?e.message:'source_preparation_failed';}
    console.log('V60_PREPARE '+JSON.stringify(row));continue;
   }
   // Deterministic rotation reduces evaluation-order bias without revealing engine name to judge.
   const rotation=(offset+report.cases.length-1)%engines.length;
   const order=engines.slice(rotation).concat(engines.slice(0,rotation));
   for(const e of order){
    const stage={status:'failed'},before=used,t=performance.now(),usage=[],judgeUsage=[];
    row.engines[e]=stage;
    try{
     let facts,internal;
     const opts={grade:src.grade,year:manifest.year,week:manifest.week,apiKey,fetchImpl:guardedFetch,onUsage:u=>usage.push(u)};
     if(e==='A'){
      const pageLayouts=await pdfPages(Uint8Array.from(bytes)),pageTexts=pageLayouts.map(p=>p.items.map(x=>x.text).join(' '));
      const o={...opts,source:src.source||src.pdf,pdf:src.pdf,pageCount:pageLayouts.length,pageTexts,pageLayouts,model:legacyModel};
      const initial=refreshCachedEvidence({...await interpretPdfWithAI(bytes,o),schoolId:src.school},pageLayouts).plan;
      const final=await runQualityGate(bytes,initial,o);
      facts=projectLegacy(final);internal={parserStatus:final.status,qualityStatus:final.qualityReview?.status??null};
      if(final.qualityReview?.usage?.known)usage.push({input_tokens:final.qualityReview.usage.inputTokens,output_tokens:final.qualityReview.usage.outputTokens,cached:final.qualityReview.usage.cachedInputTokens});
     }else if(e==='B'){
      const x=await readRules(file,src);
      facts=projectFacts(x.facts);internal={issues:x.issues.length,quarantined:x.quarantined.length};
     }else{
      const r=await interpretV60(bytes,{...opts,layout,model,reviewModel,mode:e==='C'?'direct':'specialized',maxRepairs});
      facts=projectFacts(r.candidate.facts);internal={reviewPass:r.review.pass,reviewIssues:r.review.issues.length,reviewCoverageMissing:r.review.coverageMissing,extractionCoverageMissing:r.candidate.coverage.filter(x=>x.reason==='missing_model_coverage').length,quarantineReasons:countBy(r.candidate.quarantine.flatMap(f=>f.reasons.map(reason=>({reason}))),'reason'),localIssues:r.candidate.issues.length,quarantined:r.candidate.quarantine.length,repairs:r.repairs,cleanup:r.fileCleanup,sourceStatus:countBy(r.candidate.facts.flatMap(f=>f.sourceStatus.map(status=>({status}))),'status')};
     }
     stage.extractionSeconds=Math.round(performance.now()-t)/1000;stage.categories=countBy(facts,'category');stage.candidates=facts.length;stage.internal=internal;
     const review=await evaluateBlind(bytes,facts,{...opts,pageCount:src.pages,model:judgeModel,onUsage:u=>judgeUsage.push(u)});
     stage.judge=countReview(review);stage.status='completed';
    }catch(err){stage.errorType=err.name;stage.errorCode=/^[a-z_]+(?::[a-z0-9_]+)?$/.test(err.message)?err.message:'stage_failed';}
    finally{stage.modelCalls=used-before;stage.extractionUsage=sumUsage(usage);stage.judgeUsage=sumUsage(judgeUsage);stage.totalSeconds=Math.round(performance.now()-t)/1000;}
   }
   row.status=Object.values(row.engines).every(x=>x.status==='completed')?'completed':'partial';
   console.log('V60_CASE '+JSON.stringify(row));
   report.modelCalls=used;await mkdir(resolve(a.output,'..'),{recursive:true});await writeFile(a.output,JSON.stringify(report,null,2)+'\n');
  }
 }finally{await rm(tmp,{recursive:true,force:true});}
 report.modelCalls=used;
 if(a['prepare-only']){
  const prepared=report.cases.filter(r=>r.status==='prepared').length;
  console.log('V60_PREPARE_SUMMARY '+JSON.stringify({prepared,requested:n,modelCalls:used}));
  process.exitCode=prepared===n&&used===0?0:1;return;
 }
 report.summary=Object.fromEntries(engines.map(e=>{
  const rs=report.cases.map(r=>r.engines[e]).filter(Boolean),ok=rs.filter(r=>r.status==='completed');
  return [e,{completed:ok.length,failed:n-ok.length,judgePass:ok.filter(r=>r.judge.pass).length,judgeIssues:ok.reduce((s,r)=>s+r.judge.issues,0),modelCalls:rs.reduce((s,r)=>s+r.modelCalls,0),candidateCounts:ok.reduce((s,r)=>s+r.candidates,0)}];
 }));
 // Pairwise fairness: aggregate judge comparisons only on common completed documents.
 const common=report.cases.filter(r=>engines.every(e=>r.engines[e]?.status==='completed'));
 report.commonCompleted=common.map(r=>r.school+':'+r.grade);
 report.commonSummary=Object.fromEntries(engines.map(e=>[e,{documents:common.length,judgeIssues:common.reduce((s,r)=>s+r.engines[e].judge.issues,0),judgePass:common.filter(r=>r.engines[e].judge.pass).length}]));
 await mkdir(resolve(a.output,'..'),{recursive:true});await writeFile(a.output,JSON.stringify(report,null,2)+'\n');
 console.log('V60_SUMMARY '+JSON.stringify({summary:report.summary,commonCompleted:report.commonCompleted.length,modelCalls:used}));
 process.exitCode=report.commonCompleted.length===n?0:1;
}
main().catch(e=>{console.error('V60 benchmark stopped:',e.message);process.exitCode=1;});
