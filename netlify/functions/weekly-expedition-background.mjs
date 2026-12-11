import {validSignature,aiConfigured} from '../../lib/ai-runtime.mjs';
import {enabled,production,targetWeek,generateWeek} from '../../lib/weekly-expedition.mjs';
export const config={background:true};
export function createWorker({env=process.env,fetchImpl=fetch,now=Date.now,generate=generateWeek}={}){
 return async(request,context)=>{
  if(request.method!=='POST'||new URL(request.url).origin!=='https://www.skoleuka.no'||!production(context,env)||!enabled(env)||!aiConfigured(env))return new Response(null,{status:403});
  const raw=await request.text();
  if(raw.length>500||!validSignature(raw,request.headers.get('X-Expedition-Signature'),env.AI_JOB_SECRET))return new Response(null,{status:401});
  let job;try{job=JSON.parse(raw);}catch{return new Response(null,{status:400});}
  const target=targetWeek(now());
  if(job.retry!==undefined&&!['full','image','image-repair'].includes(job.retry))return new Response(null,{status:400});
  if(job.year!==target.year||job.week!==target.week||!Number.isFinite(job.expiresAt)||job.expiresAt<now()||job.expiresAt>now()+300000)return new Response(null,{status:400});
  try{const result=await generate(env,fetchImpl,target,{retry:job.retry??null});console.info('weekly_expedition',JSON.stringify({year:target.year,week:target.week,result}));}
  catch{console.warn('weekly_expedition_database_failed');}
  return new Response(null,{status:204});
 };
}
export default createWorker();
