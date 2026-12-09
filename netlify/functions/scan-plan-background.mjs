import {validSignature,aiConfigured} from '../../lib/ai-runtime.mjs';
import {scanEnabled,uuid,scanScope,validateScanFiles,approvedScanPlan} from '../../lib/scan-plan-core.mjs';
import {scanRows,scanObjects,scanDb} from '../../lib/scan-plan-db.mjs';
import {interpretScan} from '../../lib/scan-plan-ai.mjs';
import {pdfPages} from './plan.mjs';
export const config={background:true};
export function createScanWorker({env=process.env,fetchImpl=fetch,interpret=interpretScan,now=Date.now}={}){
 return async(request,context)=>{
  if(request.method!=='POST'||!scanEnabled(env)||!aiConfigured(env)||(context?.deploy?.context||env.CONTEXT)!=='production'||new URL(request.url).origin!=='https://www.skoleuka.no')return new Response(null,{status:403});
  const raw=await request.text();
  if(raw.length>1000||!validSignature(raw,request.headers.get('X-Weekplan-Signature'),env.AI_JOB_SECRET))return new Response(null,{status:401});
  let job;try{job=JSON.parse(raw);}catch{return new Response(null,{status:400});}
  if(!uuid(job.id)||!Number.isFinite(job.expiresAt)||job.expiresAt<now()||job.expiresAt>now()+10*60000)return new Response(null,{status:400});
  const filter='id=eq.'+job.id;
  try{
   const rows=await scanRows(env,fetchImpl,filter+'&status=eq.processing',{method:'PATCH',body:{status:'analyzing',updated_at:new Date(now()).toISOString()},prefer:'return=representation'});
   if(rows.length!==1)return new Response(null,{status:204});
   const row=rows[0],scope=scanScope(row,row.school_year,row.school_week);
   const files=validateScanFiles(await Promise.all(row.source_files.map(async(f,i)=>{
    const res=await scanObjects(env,fetchImpl,row,i,{binary:true});return {mime:f.mime,bytes:new Uint8Array(await res.arrayBuffer())};
   })));
   const draft=await interpret(files,scope,row.id,{env,fetchImpl,parsePages:pdfPages});
   const automatic=job.autoPublish===true&&draft.autoEligible===true;
   const reviewRows=await scanRows(env,fetchImpl,filter+'&status=eq.analyzing',{method:'PATCH',body:{status:'review',draft:automatic?{...draft,autoPendingUntil:now()+30000}:draft,updated_at:new Date(now()).toISOString()},prefer:'return=representation'});
   if(automatic&&reviewRows.length===1){
    try{
     const plan=approvedScanPlan(draft.plan,scope,row.id,{automatic:true});
     await scanDb(env,fetchImpl,'/rest/v1/rpc/publish_family_scan',{method:'POST',body:{p_id:row.id,p_family:scope.family_id,p_school:scope.school_id,p_grade:scope.grade,p_year:scope.school_year,p_week:scope.school_week,p_plan:plan}});
    }catch{ /* Keep the existing review draft recoverable if publication fails. */
     await scanRows(env,fetchImpl,filter+'&status=eq.review',{method:'PATCH',body:{draft,updated_at:new Date(now()).toISOString()},prefer:'return=minimal'}).catch(()=>{});
    }
   }
  }catch{
   await scanRows(env,fetchImpl,filter+'&status=eq.analyzing',{method:'PATCH',body:{status:'failed',updated_at:new Date(now()).toISOString()},prefer:'return=minimal'}).catch(()=>{});
  }
  return new Response(null,{status:204});
 };
}
export default createScanWorker();
