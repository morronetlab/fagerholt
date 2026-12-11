import {signJob,aiConfigured} from '../../lib/ai-runtime.mjs';
import {enabled,production,targetWeek} from '../../lib/weekly-expedition.mjs';
// Daily dispatch makes initial enablement easy; DB claim caps actual generation to once per ISO week.
// Friday prepares next week before the family calendar switches at 14:00 Oslo.
export const config={schedule:'0 9 * * *'};
export function createSchedule({env=process.env,fetchImpl=fetch,now=Date.now}={}){
 return async(request,context)=>{
  if(!production(context,env)||!enabled(env)||!aiConfigured(env))return new Response(null,{status:204});
  const {year,week}=targetWeek(now()),body=JSON.stringify({year,week,expiresAt:now()+300000});
  try{
   const r=await fetchImpl('https://www.skoleuka.no/.netlify/functions/weekly-expedition-background',{method:'POST',headers:{'Content-Type':'application/json','X-Expedition-Signature':signJob(body,env.AI_JOB_SECRET)},body,redirect:'error',signal:AbortSignal.timeout(10000)});
   return new Response(null,{status:r.status===202?204:503});
  }catch{return new Response(null,{status:503});}
 };
}
export default createSchedule();
