import {authorizedOperations} from '../../lib/operations-monitor.mjs';
import {signJob,aiConfigured} from '../../lib/ai-runtime.mjs';
import {enabled,production,targetWeek,expeditionStatus,retryKind} from '../../lib/weekly-expedition.mjs';
const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'}});
export function createExpeditionAdmin({env=process.env,fetchImpl=fetch,now=Date.now,authorization=authorizedOperations}={}){
 return async(request,context)=>{
  if(request.method!=='POST')return response({error:'Kun POST'},405);
  if(new URL(request.url).origin!=='https://www.skoleuka.no'||request.headers.get('origin')!=='https://www.skoleuka.no'||!production(context,env)||!authorization(request,env,context))return response({error:'Ingen tilgang'},403);
  if(!enabled(env)||!aiConfigured(env))return response({error:'AI er ikke aktivert'},409);
  let data;try{const raw=await request.text();if(raw.length>500)return response({error:'Ugyldig forespørsel'},400);data=JSON.parse(raw);}catch{return response({error:'Ugyldig forespørsel'},400);}
  const target=targetWeek(now());
  if(data?.confirmPaid!==true||data.year!==target.year||data.week!==target.week||!['full','image','image-repair'].includes(data.retry))return response({error:'Ugyldig uke eller bekreftelse'},400);
  try{
   const row=await expeditionStatus(env,fetchImpl,target);
   if(retryKind(row,env)!==data.retry)return response({error:'Nytt forsøk er ikke tilgjengelig'},409);
   const body=JSON.stringify({year:target.year,week:target.week,retry:data.retry,expiresAt:now()+300000});
   const r=await fetchImpl('https://www.skoleuka.no/.netlify/functions/weekly-expedition-background',{method:'POST',headers:{'Content-Type':'application/json','X-Expedition-Signature':signJob(body,env.AI_JOB_SECRET)},body,redirect:'error',signal:AbortSignal.timeout(10000)});
   return r.status===202?response({accepted:true},202):response({error:'Jobben ble ikke akseptert'},503);
  }catch{return response({error:'Kunne ikke starte jobben'},503);}
 };
}
export default createExpeditionAdmin();
