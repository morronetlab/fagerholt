import {scanEnabled,SCAN_BUCKET} from '../../lib/scan-plan-core.mjs';
import {scanDb,scanRows} from '../../lib/scan-plan-db.mjs';
export const config={schedule:'15 3 * * *'};
const safePath=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-3]\.(?:jpg|pdf)$/i;
export function createRetentionHandler({env=process.env,fetchImpl=fetch,now=Date.now}={}){
 return async(request,context)=>{
  if((context?.deploy?.context||env.CONTEXT)!=='production'||!scanEnabled(env))return new Response(null,{status:204});
  try{
   const old=new Date(now()-30*60000).toISOString();
   await scanRows(env,fetchImpl,'status=in.(uploading,processing,analyzing)&updated_at=lt.'+encodeURIComponent(old),{method:'PATCH',body:{status:'failed',updated_at:new Date(now()).toISOString()},prefer:'return=minimal'});
   const rows=await scanDb(env,fetchImpl,'/rest/v1/rpc/family_scan_expired_objects',{method:'POST',body:{}});
   const paths=rows.map(x=>x.name).filter(x=>safePath.test(x)).slice(0,100);
   if(paths.length)await scanDb(env,fetchImpl,'/storage/v1/object/'+SCAN_BUCKET,{method:'DELETE',body:{prefixes:paths}});
   const threshold=new Date(now()-90*86400000).toISOString();
   await scanRows(env,fetchImpl,'created_at=lt.'+encodeURIComponent(threshold),{method:'DELETE',prefer:'return=minimal'});
   console.info('family_scan_retention',JSON.stringify({objectsRequested:paths.length}));
   return new Response(null,{status:204});
  }catch{console.warn('family_scan_retention_failed');return new Response(null,{status:503});}
 };
}
export default createRetentionHandler();
