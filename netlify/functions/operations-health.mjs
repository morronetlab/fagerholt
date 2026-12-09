/** Private administrative API: never render family, device, or student data. */
import {scanDb} from '../../lib/scan-plan-db.mjs';
import {scanEnabled} from '../../lib/scan-plan-core.mjs';
import {authorizedOperations,operationsSummary} from '../../lib/operations-monitor.mjs';
const response=(data,status=200)=>new Response(JSON.stringify(data),{
 status,headers:{
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'private, no-store, max-age=0',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow'
 }});
export function createOperationsHealthHandler({
 authorization=authorizedOperations,summary=operationsSummary,env=process.env,fetchImpl=fetch
}={}){
 return async (request,context)=>{
  if(request.method!=='GET')return response({error:'Kun GET støttes'},405);
  if(!authorization(request,env,context))return response({error:'Ingen tilgang'},401);
  try{const result=await summary({env});
   if(scanEnabled(env)&&new URL(request.url).origin==='https://www.skoleuka.no')try{result.familyScans=await scanDb(env,fetchImpl,'/rest/v1/rpc/family_scan_stats',{method:'POST',body:{}});}catch{result.familyScans=null;}
   return response(result);}
  catch(error){
   console.warn('Operations dashboard unavailable',String(error?.message||'error').slice(0,80));
   return response({error:'Kunne ikke hente driftsstatus'},503);
  }
 };
}
export default createOperationsHealthHandler();
