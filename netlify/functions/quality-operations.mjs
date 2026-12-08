import {authorizedOperations} from '../../lib/operations-monitor.mjs';
import {openAIStore} from '../../lib/ai-runtime.mjs';
import {validQualityTarget,listQualityVersions,readQualityCase,queueQualityReview,isProduction} from '../../lib/quality-operations.mjs';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}});
export function createQualityOperationsHandler({storeFactory=openAIStore,env=process.env,queue=queueQualityReview}={}){
 return async(request,context)=>{
  if(!['GET','POST'].includes(request.method))return reply({error:'Kun GET/POST'},405);
  if(!authorizedOperations(request,env,context))return reply({error:'Ingen tilgang'},401);
  try{
   let data;
   if(request.method==='GET'){
    const q=new URL(request.url).searchParams;data={school:q.get('school'),grade:q.get('grade'),year:Number(q.get('year')),week:Number(q.get('week')),key:q.get('key')};
   }else{
    if(!isProduction(context,env))return reply({error:'Endringer er bare tilgjengelige i produksjon'},403);
    const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return reply({error:'Ugyldig origin'},403);
    if(!request.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON kreves'},415);
    const body=await request.text();if(body.length>3000)return reply({error:'For stor forespørsel'},413);
    try{data=JSON.parse(body);}catch{return reply({error:'Ugyldig JSON'},400);}
   }
   if(!validQualityTarget(data))return reply({error:'Ugyldig skole/trinn/uke'},400);
   const store=await storeFactory();
   if(request.method==='GET'){
    const versions=await listQualityVersions(store,data);
    if(data.key&&!versions.some(v=>v.id===data.key))return reply({error:'Ugyldig PDF-versjon'},404);
    const key=data.key||(versions.length===1?versions[0].id:null);
    return reply({versions,selected:key?await readQualityCase(store,data,key):null,writable:isProduction(context,env)});
   }
   if(!['review','approve'].includes(data.action))return reply({error:'Ugyldig handling'},400);
   const result=await queue({store,request,target:{school:data.school,grade:data.grade,year:data.year,week:data.week},key:data.key,action:data.action,proposalId:data.proposalId,env});
   return reply(result,result.state==='queued'?202:result.state==='failed'?503:409);
  }catch{return reply({error:'Kunne ikke hente kvalitetsdata'},503);}
 };
}
export default createQualityOperationsHandler();
