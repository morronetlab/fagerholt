import {randomUUID,createHash} from 'node:crypto';
import {parentOwnsChild,validChildAccessConfig} from './child-access.mjs';
import {schoolCalendar} from '../public/shared/calendar.mjs';
import {aiConfigured,signJob} from './ai-runtime.mjs';
import {scanScope,scanFilters,scanEnabled,validateScanFiles,stripJpegMetadata,approvedScanPlan,uuid,SCAN_MAX_BYTES,SCAN_MAX_VERSIONS} from './scan-plan-core.mjs';
import {scanRows,scanDb,scanObjects,readApprovedScan} from './scan-plan-db.mjs';
const noStore={'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...noStore,'Content-Type':'application/json; charset=utf-8'}});
const err=(status,error)=>json({error},status);
const publicRow=r=>({id:r.id,status:r.status,version:r.version,createdAt:r.created_at,updatedAt:r.updated_at,approvedAt:r.approved_at,files:r.source_files?.map(f=>({mime:f.mime,size:f.size})),...(r.status==='review'?{draft:r.draft}:{}),...(r.status==='approved'?{plan:r.plan}:{})});
export function scanLive(request,context,env){return scanEnabled(env)&&new URL(request.url).origin==='https://www.skoleuka.no'&&(context?.deploy?.context||env.CONTEXT)==='production';}
function permitted(year,week,now){return [schoolCalendar(now()),schoolCalendar(new Date(now().getTime()+7*86400000))].some(x=>x.year===year&&x.week===week);}
const hashFiles=files=>{const h=createHash('sha256');for(const f of files)h.update(f.mime+'\n'+f.bytes.length+'\n').update(f.bytes);return h.digest('hex');};
export function createScanHandler({env=process.env,fetchImpl=fetch,dispatch=fetch,now=()=>new Date(),authorize=parentOwnsChild,makeId=randomUUID,isLive=scanLive}={}){
 return async(request,context)=>{
  const url=new URL(request.url);
  if(request.method==='GET'&&url.searchParams.get('action')==='capability')return json({enabled:isLive(request,context,env)});
  if(!isLive(request,context,env)||!validChildAccessConfig(env))return err(403,'Skanning er ikke aktivert.');
  if(request.method!=='GET'&&request.method!=='POST')return err(405,'Ugyldig metode.');
  if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return err(403,'Ugyldig forespørsel.');
  const childId=url.searchParams.get('childId'),year=Number(url.searchParams.get('year')),week=Number(url.searchParams.get('week')),action=url.searchParams.get('action');
  if(!uuid(childId)||!permitted(year,week,now))return err(400,'Velg denne eller neste skoleuke.');
  try{
   const child=await authorize(request,fetchImpl,env,childId);if(!child)return err(403,'Logg inn som foresatt.');
   const scope=scanScope(child,year,week),filters=scanFilters(scope);
   const query='select=id,family_id,school_id,grade,school_year,school_week,version,content_hash,status,source_files,draft,plan,created_at,updated_at,approved_at&'+filters;
   if(request.method==='GET'&&action==='read'){
    return json({plan:await readApprovedScan(env,fetchImpl,child,year,week)});
   }
   if(request.method==='GET'&&action==='list'){
    const rows=await scanRows(env,fetchImpl,query+'&order=version.desc&limit=4');
    return json({versions:rows.map(publicRow)});
   }
   if(request.method==='GET'&&action==='original'){
    const id=url.searchParams.get('id'),index=Number(url.searchParams.get('index'));
    if(!uuid(id)||!Number.isInteger(index)||index<0||index>3)return err(400,'Ugyldig dokument.');
    const row=(await scanRows(env,fetchImpl,query+'&id=eq.'+id+'&limit=1'))[0];
    if(!row||!row.source_files?.[index]||row.status==='revoked'||now().getTime()-Date.parse(row.created_at)>30*86400000)return err(404,'Dokumentet finnes ikke.');
    const response=await scanObjects(env,fetchImpl,row,index,{binary:true});
    return new Response(await response.arrayBuffer(),{headers:{...noStore,'Content-Type':row.source_files[index].mime,'Content-Disposition':'attachment; filename="ukeplan-'+(index+1)+(row.source_files[index].mime==='application/pdf'?'.pdf':'.jpg')+'"'}});
   }
   if(request.method!=='POST')return err(400,'Ugyldig handling.');
   if(action==='upload'){
    if(!aiConfigured(env))return err(503,'AI-tolkingen er ikke konfigurert.');
    if(!request.headers.get('content-type')?.startsWith('multipart/form-data;')||Number(request.headers.get('content-length')||0)>SCAN_MAX_BYTES+64000)return err(413,'Velg bilder eller PDF på maks 3 MB.');
    let files,autoPublish=false;try{
     const bytes=await request.arrayBuffer();if(bytes.byteLength>SCAN_MAX_BYTES+64000)return err(413,'Dokumentene er for store.');
     const data=await new Response(bytes,{headers:{'Content-Type':request.headers.get('content-type')}}).formData();
     autoPublish=data.get('autoPublish')==='true';
     const input=data.getAll('file');if(input.some(x=>typeof x==='string'))return err(400,'Ugyldig dokument.');
     files=validateScanFiles(await Promise.all(input.map(async f=>({mime:f.type,bytes:new Uint8Array(await f.arrayBuffer())})))).map(f=>f.mime==='image/jpeg'?{...f,bytes:stripJpegMetadata(f.bytes)}:f);
    }catch(e){return err(400,e.message||'Ugyldig dokument.');}
    const digest=hashFiles(files),previous=await scanRows(env,fetchImpl,query+'&order=version.desc&limit=4');
    const same=previous.find(x=>x.content_hash===digest);
    if(same)return json({version:publicRow(same),reused:true});
    if(previous.length>=SCAN_MAX_VERSIONS)return err(429,'Maks fire dokumentversjoner per klasse og uke.');
    if(previous.some(x=>['uploading','processing','analyzing'].includes(x.status)))return err(409,'En ukeplan tolkes allerede.');
    const id=makeId(),row={id,...scope,version:(previous[0]?.version||0)+1,content_hash:digest,status:'uploading',created_by:child.userId,source_files:files.map(f=>({mime:f.mime,size:f.bytes.length}))};
    try{await scanRows(env,fetchImpl,'',{method:'POST',body:row,prefer:'return=minimal'});}catch(e){return err(e.status===409?409:503,'Kunne ikke opprette ukeplan. Prøv igjen.');}
    const rowFilter='id=eq.'+id+'&'+filters;
    try{
     for(let i=0;i<files.length;i++)await scanObjects(env,fetchImpl,row,i,{method:'POST',raw:files[i].bytes,contentType:files[i].mime});
     await scanRows(env,fetchImpl,rowFilter+'&status=eq.uploading',{method:'PATCH',body:{status:'processing',updated_at:now().toISOString()},prefer:'return=minimal'});
     const payload=JSON.stringify({id,autoPublish,expiresAt:now().getTime()+10*60000});
     const response=await dispatch(url.origin+'/.netlify/functions/scan-plan-background',{method:'POST',headers:{'Content-Type':'application/json','X-Weekplan-Signature':signJob(payload,env.AI_JOB_SECRET)},body:payload,signal:AbortSignal.timeout(10000)});
     if(!response.ok)throw Error('Dispatch failed');
     return json({version:publicRow({...row,status:'processing'}),reused:false},202);
    }catch{
     await scanRows(env,fetchImpl,rowFilter+'&status=in.(uploading,processing)',{method:'PATCH',body:{status:'failed',updated_at:now().toISOString()},prefer:'return=minimal'}).catch(()=>{});
     return err(503,'Opplasting eller tolking kunne ikke startes.');
    }
   }
   if(!['approve','edit','revoke'].includes(action))return err(400,'Ugyldig handling.');
   const raw=await request.text();if(raw.length>300000)return err(413,'Ukeplanen er for stor.');
   let data;try{data=JSON.parse(raw);}catch{return err(400,'Ugyldig ukeplan.');}
   if(!uuid(data.id))return err(400,'Ugyldig dokument.');
   const row=(await scanRows(env,fetchImpl,query+'&id=eq.'+data.id+'&limit=1'))[0];
   if(!row)return err(404,'Dokumentet finnes ikke.');
   if(action==='edit'){
    if(row.status!=='approved'||typeof data.updatedAt!=='string'||data.updatedAt!==row.updated_at)return err(409,'Ukeplanen er endret. Åpne den på nytt.');
    let plan;try{plan=approvedScanPlan(data.plan,scope,row.id);}catch(e){return err(400,e.message);}
    const edited=await scanRows(env,fetchImpl,'id=eq.'+row.id+'&'+filters+'&status=eq.approved&updated_at=eq.'+encodeURIComponent(row.updated_at),{method:'PATCH',body:{plan,updated_at:now().toISOString()},prefer:'return=representation'});
    if(edited.length!==1)return err(409,'Ukeplanen er endret. Åpne den på nytt.');
    return json({plan});
   }
   if(action==='approve'){
    if(row.status!=='review'||data.confirmed!==true)return err(409,'Kontroller originalen og bekreft ukeplanen først.');
    let plan;try{plan=approvedScanPlan(data.plan,scope,row.id);}catch(e){return err(400,e.message);}
    await scanDb(env,fetchImpl,'/rest/v1/rpc/publish_family_scan',{method:'POST',body:{p_id:row.id,p_family:scope.family_id,p_school:scope.school_id,p_grade:scope.grade,p_year:year,p_week:week,p_plan:plan}});
    return json({plan});
   }
   if(!['approved','review','failed','superseded'].includes(row.status))return err(409,'Dokumentet kan ikke fjernes mens det tolkes.');
   const removed=await scanRows(env,fetchImpl,'id=eq.'+row.id+'&'+filters+'&status=eq.'+row.status,{method:'PATCH',body:{status:'revoked',draft:null,plan:null,updated_at:now().toISOString()},prefer:'return=representation'});
   if(removed.length!==1)return err(409,'Ukeplanen er endret. Oppdater og prøv igjen.');
   // No prior version silently becomes active. Original bytes are deleted
   // by the retention worker, or immediately here if available.
   for(let i=0;i<row.source_files.length;i++)await scanObjects(env,fetchImpl,row,i,{method:'DELETE'}).catch(()=>{});
   return json({removed:true});
  }catch(e){return err(e.status===401?401:503,'Ukeplanskanning er midlertidig utilgjengelig.');}
 };
}
