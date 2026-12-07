/** Server-side asynchronous AI PDF processing. Only signed plan.mjs jobs are accepted. */
import {saveQualityDiagnostics,isProduction} from '../../lib/quality-operations.mjs';
import {siteConfig} from '../../public/site-config.mjs';
import {pdfPages} from './plan.mjs';
import {interpretPdfWithAI} from '../../lib/ai-plan.mjs';
import {refreshCachedEvidence} from '../../lib/plan-cache-evidence.mjs';
import {runQualityGate,reviewPdfWithAI} from '../../lib/ai-quality-gate.mjs';
import {auditPracticalSource} from '../../lib/practical-source-audit.mjs';
import {DIGEST_PRACTICAL_EVIDENCE_VERSION,verifyPracticalDigestHighlights} from '../../lib/digest-practical-evidence.mjs';
import {recordSourceAlert} from '../../lib/issue-report-core.mjs';
import {recordOperationsObservation} from '../../lib/operations-monitor.mjs';
import {aiConfigured,cacheKey,digestPdf,openAIStore,validSignature,releaseJob,failureKey} from '../../lib/ai-runtime.mjs';
import {getSchool,validGradeCode,isSchoolSectionUrl} from '../../lib/schools.mjs';

export const config={background:true};
const fail=(code,message)=>new Response(message,{status:code});
function safePdfUrl(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&siteConfig.allowedSourceHosts.includes(u.hostname)&&/\.pdf$/i.test(u.pathname);}
 catch{return false;}
}
export function createAIBackgroundHandler({fetchImpl=fetch,storeFactory=openAIStore,interpret=interpretPdfWithAI,review=reviewPdfWithAI,parsePages=pdfPages,env=process.env}={}){
 return async (request,context)=>{
   if(request.method!=='POST')return fail(405,'Method not allowed');
   if(!aiConfigured(env))return fail(503,'AI not configured');
   const body=await request.text();
   if(body.length>2400||!validSignature(body,request.headers.get('X-Weekplan-Signature'),env.AI_JOB_SECRET))return fail(401,'Unauthorized');
   const started=performance.now();
   const measurements={};
   const mark=label=>{measurements[label]=Math.round(performance.now()-started);};
   let job;
   try{job=JSON.parse(body);}catch{return fail(400,'Invalid JSON');}
   const {schoolId,grade,week,year,source,pdf,hash}=job;
   const school=getSchool(schoolId||siteConfig.school.id);
   if(!school||!validGradeCode(String(grade))||!isSchoolSectionUrl(source,school,String(grade))||
      !Number.isInteger(week)||week<1||week>53||!Number.isInteger(year)||year<2020||year>2100||
      !safePdfUrl(pdf)||!/^[a-f0-9]{64}$/.test(hash))return fail(400,'Invalid source');
   const key=cacheKey({school:school.id,grade,year,week,hash,model:env.OPENAI_MODEL||'gpt-4.1-mini'});
   let store;
   try{
     store=await storeFactory();
     if(await store.get(key,{type:'json',consistency:'strong'}))return new Response(null,{status:204});
     const response=await fetchImpl(pdf,{headers:{'User-Agent':'Ukeplanen/AI-parser (https://github.com/morronetlab/fagerholt)'},signal:AbortSignal.timeout(30000)});
     if(!response.ok||!safePdfUrl(response.url||pdf))throw new Error('Could not download trusted PDF');
     const contentLength=Number(response.headers.get('content-length')||0);
     if(contentLength>14*1024*1024)throw new Error('PDF is too large');
     const bytes=new Uint8Array(await response.arrayBuffer());
     mark('pdfDownloadMs');
     if(bytes.length>14*1024*1024||new TextDecoder('ascii').decode(bytes.slice(0,4))!=='%PDF'||digestPdf(bytes)!==hash)throw new Error('PDF content changed');
     // PDF.js may transfer ownership of its Uint8Array into a worker, detaching
     // the underlying ArrayBuffer. Keep an independent copy for the AI upload.
     const aiPdfBytes=bytes.slice();
     let pages=[];
     try{pages=await parsePages(bytes);}catch(err){console.warn('PDF.js text extraction unavailable; model receives original PDF',err?.message);}
     mark('pdfTextMs');
     const pageTexts=pages.map(p=>p.items?.map(x=>x.text).join(' ')||'');
     const initialUsage={inputTokens:0,outputTokens:0,cachedInputTokens:0,known:false};
     const options={grade,week,year,source,pdf,onUsage:u=>{if(!u)return;initialUsage.known=true;initialUsage.inputTokens+=u.input_tokens||0;initialUsage.outputTokens+=u.output_tokens||0;initialUsage.cachedInputTokens+=u.input_tokens_details?.cached_tokens||0;},pageCount:pages.length||16,pageTexts,pageLayouts:pages,
       fetchImpl,apiKey:env.OPENAI_API_KEY,model:env.OPENAI_MODEL||'gpt-4.1-mini'};
     // Finish deterministic cache repair before reviewing the exact candidate
     // that will be persisted and displayed. No extra model request for this step.
     const prepare=async (input,opts)=>refreshCachedEvidence({...await interpret(input,opts),schoolId:school.id},pages).plan;
     const candidate=await prepare(aiPdfBytes,options);
     mark('aiCompleteMs');
     let diagnostics;
     const normalized=await runQualityGate(aiPdfBytes,{...candidate,schoolId:school.id},{...options,onDiagnostics:x=>{diagnostics=x;}},{review});
     const quality=normalized.qualityReview;
     quality.modelCalls+=1;
     quality.usage={inputTokens:quality.usage.inputTokens+initialUsage.inputTokens,outputTokens:quality.usage.outputTokens+initialUsage.outputTokens,cachedInputTokens:quality.usage.cachedInputTokens+initialUsage.cachedInputTokens,known:quality.usage.known&&initialUsage.known};
     mark('qualityCompleteMs');
     const sourceAudit=auditPracticalSource(normalized,pageTexts);
     if(sourceAudit.status==='attention')
       console.warn('ukeplan.critical_pdf_audit',JSON.stringify({
         school:school.id,grade,year,week,...sourceAudit
       }));
     const digestPracticalHighlights=verifyPracticalDigestHighlights({...normalized,schoolId:school.id},pages);
     const stored=await store.setJSON(key,{...normalized,sourceAudit,qualityCheckedAt:new Date().toISOString(),
       digestPracticalEvidenceVersion:DIGEST_PRACTICAL_EVIDENCE_VERSION,digestPracticalHighlights,
       schoolId:school.id,schoolName:school.name,createdAt:new Date().toISOString(),
       model:env.OPENAI_MODEL||'gpt-4.1-mini',pdfSizeBytes:aiPdfBytes.length,pdfPageCount:pages.length||null});
     if(isProduction(context,env)&&stored?.etag)try{await saveQualityDiagnostics(store,key,diagnostics,pages,stored.etag);}catch{console.warn('Quality diagnostic storage unavailable');}
     // A source audit alert is diagnostic, not a fabricated user-facing notice.
     // Storage failures must not prevent the verified plan from being served.
     if(sourceAudit.status==='attention')try{
       await recordSourceAlert({school:school.id,grade,year,week,hash,pdf,audit:sourceAudit});
     }catch(error){
       console.warn('Source audit alert could not be stored',String(error?.message||'error').slice(0,100));
     }
     // A genuine AI-success event is separate from finding the PDF link.
     await recordOperationsObservation({school:school.id,grade:String(grade),
      year,week,kind:normalized.qualityReview.status==='approved'?'ai_ready':'partial',origin:'ai_worker',packingAudit:normalized.packingAudit,qualityReview:normalized.qualityReview});
     mark('totalMs');
     console.info('ukeplan.background_timings',JSON.stringify({...measurements,school:school.id,grade,pdfBytes:aiPdfBytes.length,pages:pages.length}));
     try{await store.delete(failureKey(key));}catch{}
     return new Response(null,{status:204});
   }catch(error){
     console.error('AI PDF parsing failed',{grade,week,reason:error?.message?.slice(0,180)});
     if(store)try{await store.setJSON(failureKey(key),{retryAt:Date.now()+5*60_000});}catch{}
     await recordOperationsObservation({school:schoolId,grade:String(grade),
      year,week,kind:'ai_failed',origin:'ai_worker'});
     return fail(500,'AI parsing failed');
   }finally{
     if(store)try{await releaseJob(store,key);}catch(error){console.error('AI job lock cleanup failed',error?.message);}
   }
 };
}
export default createAIBackgroundHandler();
