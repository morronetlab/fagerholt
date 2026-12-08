/** Read-only operational view of isolated Beta cache; no paid calls. */
import {openAIStore} from '../../lib/ai-runtime.mjs';
import {authorizedOperations} from '../../lib/operations-monitor.mjs';
import {betaConfig,betaStore,listBetaSummaries,betaIdentity,betaKey,safeBetaPdf,betaTargetStatuses,resolveProductionPilot,sameProductionPilot,PROD_PILOT} from '../../lib/ai-v7-beta-runtime.mjs';
import {demoComparison} from '../../lib/ai-v7-comparison.mjs';
import {siteConfig} from '../../public/site-config.mjs';
import {betaSourceLibrary} from '../../lib/ai-v7-source-library.mjs';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export function createV7BetaHandler({env=process.env,authorization=authorizedOperations,storeFactory=betaStore,legacyStoreFactory=openAIStore}={}){
 return async (request,context)=>{
  if(request.method!=='GET')return reply({error:'Kun GET'},405);
  if(!authorization(request,env,context))return reply({error:'Ingen tilgang'},401);
  const cfg=betaConfig(request,env,context);
  const query=new URL(request.url).searchParams;
  if(!cfg.preview&&!cfg.production)return query.has('demo')||query.has('case')?reply({error:'Kun preview'},403):reply({mode:'legacy',preview:false,paidAllowed:false,rows:[],publicationAllowed:false});
  if(query.get('demo')==='1')return reply({comparison:demoComparison(),paidAllowed:false,publicationAllowed:false});
  if(query.has('case')){
   if(cfg.mode==='legacy')return reply({error:'Beta er deaktivert'},403);
   try{
    const identity=betaIdentity({school:query.get('school'),grade:query.get('grade'),year:Number(query.get('year')),week:Number(query.get('week')),hash:query.get('hash')});
    if(cfg.production&&!sameProductionPilot(identity))return reply({error:'Ikke godkjent produksjonspilot'},403);
    const store=await storeFactory(),record=await store.get(betaKey(cfg,identity),{type:'json',consistency:'strong'});
    if(record?.publicationAllowed!==false||record?.comparison?.publicationAllowed!==false||!record.comparison)return reply({error:'Ingen detaljert sammenligning lagret. Eldre kjøringer har kun sammendrag.'},404);
    const c=record.comparison;if(c.demo||JSON.stringify(c.identity)!==JSON.stringify(identity))return reply({error:'Ugyldig testkandidat'},409);
    return reply({comparison:{...c,sourceUrl:safeBetaPdf(c.sourceUrl,siteConfig.allowedSourceHosts)?c.sourceUrl:null},paidAllowed:cfg.paidAllowed,publicationAllowed:false});
   }catch{return reply({error:'Kunne ikke hente sammenligning'},400);}
  }
  if(cfg.mode==='legacy')return reply({mode:'legacy',preview:cfg.preview,production:cfg.production,paidAllowed:false,rows:[],sourceLibrary:betaSourceLibrary,publicationAllowed:false});
  try{const store=await storeFactory();const rows=await listBetaSummaries(store,cfg);let pilot=null;if(cfg.production&&cfg.paidAllowed){pilot=await resolveProductionPilot(await legacyStoreFactory(),env);cfg.targets=pilot?[pilot]:[];}return reply({mode:cfg.mode,preview:cfg.preview,production:cfg.production,paidAllowed:cfg.paidAllowed,sourceLibrary:betaSourceLibrary,rows,targets:cfg.paidAllowed?await betaTargetStatuses(store,cfg):[],pilot:cfg.production?{...PROD_PILOT,cacheFound:!!pilot}:null,publicationAllowed:false});}
  catch{return reply({error:'Kunne ikke hente isolert AI 7.0-status'},503);}
 };
}
export default createV7BetaHandler();
