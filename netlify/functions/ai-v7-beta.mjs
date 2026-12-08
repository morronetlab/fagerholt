/** Read-only operational view of isolated Beta cache; no paid calls. */
import {authorizedOperations} from '../../lib/operations-monitor.mjs';
import {betaConfig,betaStore,listBetaSummaries} from '../../lib/ai-v7-beta-runtime.mjs';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export function createV7BetaHandler({env=process.env,authorization=authorizedOperations,storeFactory=betaStore}={}){
 return async (request,context)=>{
  if(request.method!=='GET')return reply({error:'Kun GET'},405);
  if(!authorization(request,env,context))return reply({error:'Ingen tilgang'},401);
  const cfg=betaConfig(request,env,context);
  if(!cfg.preview)return reply({mode:'legacy',preview:false,paidAllowed:false,rows:[],publicationAllowed:false});
  if(cfg.mode==='legacy')return reply({mode:'legacy',preview:true,paidAllowed:false,rows:[],publicationAllowed:false});
  try{return reply({mode:cfg.mode,preview:true,paidAllowed:cfg.paidAllowed,rows:await listBetaSummaries(await storeFactory(),cfg),publicationAllowed:false});}
  catch{return reply({error:'Kunne ikke hente isolert AI 7.0-status'},503);}
 };
}
export default createV7BetaHandler();
