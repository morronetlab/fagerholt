/** Paid opt-in diagnostic comparison. Never accesses production APIs, caches or user data. */
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parseArgs} from 'node:util';
import {interpretV70Alpha3,chooseAlternative} from './quality-v70-alpha3.mjs';
import {readSample} from './quality-v70-alpha3-sample.mjs';
import {interpretPdfWithAI} from '../lib/ai-plan.mjs';
import {runQualityGate} from '../lib/ai-quality-gate.mjs';
import {refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {projectLegacy,projectFacts,evaluateBlind} from './quality-v60-blind.mjs';
import {checkManifest} from './quality-v606-aggregate.mjs';
const exec=promisify(execFile);
const reviewModel='gpt-5.4-mini',judgeModel='gpt-4.1';
const MAX=14*1024*1024,MAX_CALLS=10;
const price={'gpt-4.1-mini':[.4,.1,1.6],'gpt-4.1':[2,.5,8],'gpt-5.4-mini':[.75,.075,4.5],'gpt-5.4':[2.5,.25,15]};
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
 const {values:a}=parseArgs({options:{live:{type:'boolean',default:false},output:{type:'string',default:'quality-v703-results/report.json'}},strict:true});
 if(!a.live)throw Error('explicit_live_required');
 const apiKey=process.env.V60_BENCHMARK_API_KEY;if(!apiKey)throw Error('benchmark_credential_required');
 const sample=await readSample();
 const report={version:'7.0-alpha3',referenceStatus:'not_human_adjudicated',accuracyClaim:null,productionWrites:0,seed:sample.seed,year:sample.year,week:sample.week,models:{A:'gpt-4.1-mini',C2:'gpt-5.4-mini',C3:'gpt-5.4',reviewModel,judgeModel},maxCallsPerCase:MAX_CALLS,maxCalls:sample.cases.length*MAX_CALLS,cases:[]};
 const temp=await mkdtemp(join(tmpdir(),'skoleuka-alpha3-'));
 let usedTotal=0;
 const engines=['A','C2','C3','C4'];
 const save=async()=>{report.modelCalls=usedTotal;await mkdir(resolve(a.output,'..'),{recursive:true});await writeFile(a.output,JSON.stringify(report,null,2)+'\n');};
 try{
  for(const src of sample.cases){
   const row={index:src.index,school:src.school,grade:src.grade,sha256:src.sha256,pages:src.pages,status:'failed',engines:{}};
   report.cases.push(row);
   let used=0;
   const guard=async(url,o)=>{
    const u=new URL(url);
    if(u.origin!=='https://api.openai.com'||!/^\/v1\/(?:responses|files(?:\/file-[\w-]+)?)$/.test(u.pathname))throw Error('unexpected_api_destination');
    if(u.pathname==='/v1/responses'){if(used>=MAX_CALLS||usedTotal>=report.maxCalls)throw Error('benchmark_call_budget');used++;usedTotal++;}
    return fetch(url,o);
   };
   try{
    const bytes=await original(src),file=join(temp,'original.pdf'),out=join(temp,'layout.json');
    await writeFile(file,bytes);await rm(out,{force:true});
    await exec('python',['scripts/quality_v60_layout.py',file,out],{timeout:90000,maxBuffer:32*1024*1024});
    const layout=JSON.parse(await readFile(out,'utf8'));if(layout.sha256!==src.sha256||layout.pages.length!==src.pages)throw Error('layout_mismatch');
    const opts={layout,grade:src.grade,week:sample.week,year:sample.year,apiKey,fetchImpl:guard};
    const candidates={};
    // Generate both candidates once. Adaptive policy selects before external judging.
    for(const name of ['C2','C3','A']){
     const stage={status:'failed'},before=used,t=performance.now(),usage=[];
     row.engines[name]=stage;
     try{
      if(name==='A'){
       const pageLayouts=await pdfPages(Uint8Array.from(bytes)),pageTexts=pageLayouts.map(p=>p.items.map(x=>x.text).join(' '));
       const o={...opts,source:src.pdf,pdf:src.pdf,pageCount:pageLayouts.length,pageTexts,pageLayouts,model:'gpt-4.1-mini',onUsage:u=>usage.push({model:'gpt-4.1-mini',input:u.input_tokens??u.input,output:u.output_tokens??u.output,cached:u.input_tokens_details?.cached_tokens??u.cached??0})};
       const initial=refreshCachedEvidence({...await interpretPdfWithAI(bytes,o),schoolId:src.school},pageLayouts).plan;
       const final=await runQualityGate(bytes,initial,o);
       if(final.qualityReview?.usage?.known&&usage.length<used-before)usage.push({model:'gpt-4.1-mini',input:final.qualityReview.usage.inputTokens,output:final.qualityReview.usage.outputTokens,cached:final.qualityReview.usage.cachedInputTokens});
       candidates.A={facts:projectLegacy(final)};
       stage.internal={status:final.status,qualityStatus:final.qualityReview?.status??null};
      }else{
       const v=await interpretV70Alpha3(bytes,{...opts,model:report.models[name],reviewModel,onUsage:u=>usage.push(u)});
       if(v.fileCleanup!=='deleted')throw Error('cleanup_failed');
       candidates[name]={facts:projectFacts(v.candidate.facts),result:v};
       stage.internal={reviewPass:v.review.pass,reviewChecks:countBy(v.review.checks.map(c=>c.state)),reviewMissing:v.review.coverageMissing,reviewInvalid:v.review.invalid,reviewIssues:v.review.issues.length,quarantine:v.candidate.quarantine.length,quarantineReasons:countBy(v.candidate.quarantine.flatMap(f=>f.reasons)),localIssues:v.candidate.issues.length,diagnostics:v.diagnostics};
      }
      stage.facts=candidates[name].facts.length;stage.categories=countBy(candidates[name].facts.map(f=>f.category));stage.status='interpreted';
     }catch(e){stage.errorCode=safeCode(e);stage.errorType=e.name;}
     finally{stage.engineUsage=usageSummary(usage,used-before);stage.extractionSeconds=Math.round(performance.now()-t)/1000;}
    }
    const mini=candidates.C2?.result,advanced=candidates.C3?.result;
    const decision=mini?chooseAlternative(mini,advanced):{selected:advanced?'advanced':null,reason:'primary_failed',escalation:{needed:true,reasons:['primary_failed']}};
    row.adaptive=decision;
    for(const name of ['C2','C3','A']){
     const stage=row.engines[name],c=candidates[name];if(!c)continue;
     const before=used,t=performance.now(),usage=[];
     try{
      const judge=await evaluateBlind(bytes,c.facts,{...opts,pageCount:src.pages,model:judgeModel,onUsage:u=>usage.push(u)});
      stage.judge={pass:judge.pass,issues:judge.issues,issueCounts:judge.issueCounts,checks:countBy(judge.checks.map(c=>c.state)),coverageMissing:judge.coverageMissing,cleanup:judge.fileCleanup};
      stage.status=judge.fileCleanup==='deleted'?'completed':'cleanup_failed';
     }catch(e){stage.status='partial';stage.errorCode=safeCode(e);}
     finally{stage.judgeUsage=usageSummary(usage,used-before);stage.judgeSeconds=Math.round(performance.now()-t)/1000;}
    }
    const selected=decision.selected==='advanced'?'C3':decision.selected==='mini'?'C2':null;
    const pick=selected&&row.engines[selected];
    const components=decision.escalation.needed?['C2','C3']:['C2'];
    const sum=(f)=>components.reduce((n,k)=>n+(f(row.engines[k])||0),0);
    row.engines.C4=pick?{status:pick.status,selected,internal:pick.internal,facts:pick.facts,categories:pick.categories,judge:pick.judge,extractionSeconds:sum(x=>x.extractionSeconds),engineUsage:{calls:sum(x=>x.engineUsage?.calls),estimatedUsd:sum(x=>x.engineUsage?.estimatedUsd),complete:components.every(k=>row.engines[k]?.engineUsage?.complete)},judgeUsage:pick.judgeUsage,simulation:true}:{status:'failed',simulation:true};
    row.status=engines.every(k=>row.engines[k]?.status==='completed')?'completed':'partial';
   }catch(e){row.errorCode=safeCode(e);row.errorType=e.name;}
   row.modelCalls=used;console.log('V703_CASE '+JSON.stringify(row));await save();
  }
 }finally{await rm(temp,{recursive:true,force:true});}
 const common=report.cases.filter(c=>engines.every(e=>c.engines[e]?.status==='completed'));
 report.summary=Object.fromEntries(engines.map(e=>{
  const all=report.cases.map(c=>c.engines[e]).filter(Boolean),ok=all.filter(x=>x.status==='completed');
  return [e,{completed:ok.length,requested:sample.cases.length,judgeIssues:ok.reduce((s,r)=>s+r.judge.issues,0),judgePass:ok.filter(r=>r.judge.pass).length,commonCompleted:common.length,commonJudgeIssues:common.reduce((s,c)=>s+c.engines[e].judge.issues,0),estimatedEngineUsd:all.reduce((s,r)=>s+(r.engineUsage?.estimatedUsd||0),0),estimatedJudgeUsd:all.reduce((s,r)=>s+(r.judgeUsage?.estimatedUsd||0),0),usageComplete:all.every(r=>r.engineUsage?.complete&&r.judgeUsage?.complete)}];
 }));
 report.actualEstimatedUsd=report.cases.reduce((s,c)=>s+['A','C2','C3'].reduce((n,k)=>n+(c.engines[k]?.engineUsage?.estimatedUsd||0)+(c.engines[k]?.judgeUsage?.estimatedUsd||0),0),0);
 report.adaptiveSimulation={escalated:report.cases.filter(c=>c.adaptive?.escalation.needed).length,selectedAdvanced:report.cases.filter(c=>c.adaptive?.selected==='advanced').length,usesSameCandidatesAndJudge:true};
 await save();console.log('V703_SUMMARY '+JSON.stringify({summary:report.summary,actualEstimatedUsd:report.actualEstimatedUsd,modelCalls:usedTotal,adaptive:report.adaptiveSimulation}));
 process.exitCode=common.length===sample.cases.length?0:1;
}
main().catch(e=>{console.error('V703_STOP '+safeCode(e));process.exitCode=1;});
