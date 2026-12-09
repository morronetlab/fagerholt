import {scanEnabled,scanScope,scanFilters,scanPath,SCAN_BUCKET,uuid} from './scan-plan-core.mjs';
export async function scanDb(env,fetchImpl,path,{method='GET',body,raw,prefer,contentType='application/json',binary=false}={}){
 const base=new URL(env.SUPABASE_URL);
 if(base.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(base.hostname))throw Error('Database unavailable');
 const key=env.SUPABASE_SERVICE_ROLE_KEY;
 if(typeof key!=='string'||key.length<32)throw Error('Database unavailable');
 const headers={apikey:key,Accept:binary?'*/*':'application/json'};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 if(body!==undefined||raw!==undefined)headers['Content-Type']=contentType;
 if(prefer)headers.Prefer=prefer;
 const r=await fetchImpl(new URL(path,base).href,{method,headers,body:raw??(body===undefined?undefined:JSON.stringify(body)),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Object.assign(Error('Scan database unavailable'),{status:r.status});
 if(binary)return r;
 const text=await r.text();return text?JSON.parse(text):[];
}
export const scanRows=(env,fetchImpl,query,opts)=>scanDb(env,fetchImpl,'/rest/v1/family_scan_plans?'+query,opts);
export const scanObjects=(env,fetchImpl,row,index,opts={})=>{
 const file=row.source_files?.[index];if(!file)throw Error('Invalid scan file');
 const path=scanPath(row.family_id,row.id,index,file.mime);
 return scanDb(env,fetchImpl,'/storage/v1/object/'+(opts.binary?'authenticated/':'')+SCAN_BUCKET+'/'+path,opts);
};
export async function readApprovedScan(env,fetchImpl,child,year,week){
 if(!scanEnabled(env))return null;
 const scope=scanScope(child,year,week);
 const rows=await scanRows(env,fetchImpl,'select=id,plan,source_files&'+scanFilters(scope)+'&status=eq.approved&limit=1');
 if(!Array.isArray(rows)||rows.length>1)throw Error('Invalid scan scope');
 if(!rows.length)return null;
 const plan=rows[0].plan;
 if(!plan?.guardianApproved||plan.sourceType!=='family-upload'||plan.scanId!==rows[0].id||plan.schoolId!==scope.school_id||plan.grade!==scope.grade||plan.year!==year||plan.week!==week)throw Error('Invalid approved scan');
 return {...plan,scanFileCount:rows[0].source_files?.length||0};
}
