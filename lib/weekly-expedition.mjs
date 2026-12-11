import {schoolCalendar} from '../public/shared/calendar.mjs';
import {localExpeditionPack,validatePackContent,normalizeWeeklyPack,validExpeditionWeek,packFields,packLists} from '../public/barn/expedition-content.mjs';
import {scanDb} from './scan-plan-db.mjs';
export const enabled=env=>env.SKOLEUKA_EXPEDITION_AI_ENABLED==='true';
export const production=(context,env)=>(context?.deploy?.context||env.CONTEXT)==='production';
export const targetWeek=now=>{
 const c=schoolCalendar(new Date(now)),d=new Date(c.today+'T12:00:00Z').getUTCDay();
 return [5,6,0].includes(d)?schoolCalendar(new Date(now+7*86400000)):c;
};
export const keyFor=c=>c.year+'-W'+String(c.week).padStart(2,'0')+'.jpg';
const rowPath='/rest/v1/weekly_expedition_content';
const filters=c=>'year=eq.'+c.year+'&week=eq.'+c.week;
const objectPath=c=>'/storage/v1/object/weekly-expedition-scenes/'+keyFor(c);
export const TEXT_MODEL='gpt-5.4-mini';
export const IMAGE_MODEL='gpt-image-1-mini';
export const schema={type:'object',additionalProperties:false,properties:{...Object.fromEntries(Object.entries(packFields).map(([k,max])=>[k,{type:'string',minLength:1,maxLength:max}])),...Object.fromEntries(Object.entries(packLists).map(([k,[count,max]])=>[k,{type:'array',minItems:count,maxItems:count,items:{type:'string',minLength:1,maxLength:max}}]))},required:[...Object.keys(packFields),...Object.keys(packLists)]};
const number=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const code=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v)?v:null;
function fail(stage,kind,extra={}){return Object.assign(Error(stage+': '+kind),{diagnostic:{stage,kind,...extra}});}
export function safeDiagnostic(error,stage){
 const d=error?.diagnostic;
 return {stage:code(d?.stage)||stage,kind:code(d?.kind)||'unexpected_error',httpStatus:number(d?.httpStatus??error?.status),providerCode:code(d?.providerCode),requestId:code(d?.requestId)};
}
function usageFor(path,body,r){
 const u=r?.usage,input=number(u?.input_tokens),output=number(u?.output_tokens);
 const cached=number(u?.input_tokens_details?.cached_tokens)||0;
 let estimatedUsd=null;
 if(path==='responses'&&input!==null&&output!==null)estimatedUsd=(Math.max(0,input-cached)*.75+Math.min(input,cached)*.075+output*4.5)/1e6;
 if(path==='images/generations'&&input!==null)estimatedUsd=.015+input*2/1e6;
 if(path==='moderations')estimatedUsd=0;
 return {model:body.model,inputTokens:input,outputTokens:output,totalTokens:number(u?.total_tokens),estimatedUsd};
}
async function ai(env,fetchImpl,path,body,timeout,stage,record=async()=>{}){
 // Record the attempt before dispatch: a timeout can still incur charges.
 await record({stage,model:body.model,outcome:'started'});
 let res;try{res=await fetchImpl('https://api.openai.com/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(timeout)});}
 catch(e){throw fail(stage,e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'network_error');}
 const requestId=code(res.headers.get('x-request-id'));
 let r;try{r=await res.json();}catch{throw fail(stage,'invalid_response',{httpStatus:res.status,requestId});}
 if(!res.ok)throw fail(stage,'http_error',{httpStatus:res.status,providerCode:code(r?.error?.code)||code(r?.error?.type),requestId});
 await record({stage,outcome:'response',requestId,...usageFor(path,body,r)});
 return r;
}
async function moderate(env,fetchImpl,input,stage,record){
 const r=await ai(env,fetchImpl,'moderations',{model:'omni-moderation-latest',input},30000,stage,record);
 if(!Array.isArray(r.results)||!r.results.length||r.results.some(x=>x.flagged!==false))throw fail(stage,'moderation_rejected');
}
export async function generateText(env,fetchImpl,calendar,record){
 const local=localExpeditionPack(calendar);
 const r=await ai(env,fetchImpl,'responses',{model:TEXT_MODEL,reasoning:{effort:'none'},store:false,max_output_tokens:2200,
 input:'Skriv et kort, varmt norsk fantasieventyr for barn 7–12 år. Uke '+calendar.year+'/'+calendar.week+', verden '+local.title+', sesong '+local.season+'. Fem sammenhengende milepæler og tre små oppdagelser. Ingen vold, skremming, reklame, kontaktoppfordringer, lenker, persondata, skoleoppgaver, belønningsløfter eller krav. Friuke/ferie er kun fiktiv stemning, ikke fakta om skolefri. Skriv korte setninger godt innenfor grensene i schemaet. Returner bare strukturert JSON.',
 text:{format:{type:'json_schema',name:'weekly_expedition',strict:true,schema}}},60000,'text',record);
 const parts=r.output?.flatMap(x=>x.content||[])||[];
 if(parts.some(x=>x.type==='refusal'))throw fail('text','refusal');
 if(r.status==='incomplete')throw fail('text','incomplete',{providerCode:code(r.incomplete_details?.reason)});
 const raw=parts.filter(x=>x.type==='output_text').map(x=>x.text).join('');
 let parsed;try{parsed=JSON.parse(raw);}catch{throw fail('text_validation','invalid_json');}
 const content=validatePackContent(parsed);
 if(!content)throw fail('text_validation','schema_mismatch');
 await moderate(env,fetchImpl,JSON.stringify(content),'text_moderation',record);
 return content;
}
export async function generateImage(env,fetchImpl,calendar,record){
 const local=localExpeditionPack(calendar);
 const r=await ai(env,fetchImpl,'images/generations',{model:IMAGE_MODEL,n:1,size:'1536x1024',quality:'medium',output_format:'jpeg',output_compression:80,moderation:'auto',
 prompt:'A beautiful illustrated storybook landscape for children ages 7–12, theme '+local.themeId+', season '+local.season+'. Cozy magical adventure, layered painterly scenery, friendly colors, winding path across lower third, inviting landmarks and soft golden light. Wide landscape composition, no text, people, characters, logos, violence, frightening imagery or commercial objects. Keep lower foreground clear for an animated companion overlay.'},180000,'image',record);
 const b64=r.data?.[0]?.b64_json;
 if(typeof b64!=='string'||b64.length>2700000)throw fail('image_validation','invalid_image');
 const bytes=Buffer.from(b64,'base64');
 if(bytes.length<100||bytes.length>2000000||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw fail('image_validation','invalid_JPEG');
 await moderate(env,fetchImpl,[{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+b64}}],'image_moderation',record);
 return bytes;
}
export async function expeditionStatus(env,fetchImpl,calendar){
 const rows=await scanDb(env,fetchImpl,rowPath+'?'+filters(calendar)+'&select=year,week,status,text_status,image_status,attempt_count,attempts,has_image,updated_at,published_at&limit=1');
 return Array.isArray(rows)&&rows.length===1?rows[0]:null;
}
export function retryKind(row,env){
 if(!row||row.attempt_count!==1)return null;
 if(row.status==='failed')return 'full';
 if(row.status==='generated'&&!row.has_image&&row.image_status==='failed'&&env.SKOLEUKA_EXPEDITION_AI_IMAGE!=='false')return 'image';
 return null;
}
export async function generateWeek(env,fetchImpl,calendar,{text=generateText,image=generateImage,now=Date.now,retry=null}={}){
 if(!enabled(env)||!validExpeditionWeek(calendar.year,calendar.week))return 'disabled';
 if(retry!==null&&!['full','image'].includes(retry))return 'disabled';
 const stamp=()=>new Date(now()).toISOString();
 let claim,attempt=retry?2:1,history=[],imageOnly=retry==='image';
 if(retry){
  const previous=await expeditionStatus(env,fetchImpl,calendar);
  if(retryKind(previous,env)!==retry)return 'already-claimed';
  history=Array.isArray(previous.attempts)?previous.attempts:[];
  const query=filters(calendar)+'&attempt_count=eq.1&status=eq.'+(imageOnly?'generated&image_status=eq.failed&has_image=eq.false':'failed');
  claim=await scanDb(env,fetchImpl,rowPath+'?'+query,{method:'PATCH',body:{attempt_count:2,...(imageOnly?{}:{status:'generating',text_status:'generating'}),image_status:imageOnly?'generating':'pending',updated_at:stamp()},prefer:'return=representation'});
 }else{
  claim=await scanDb(env,fetchImpl,rowPath+'?on_conflict=year,week',{method:'POST',body:{year:calendar.year,week:calendar.week,status:'generating',text_status:'generating',image_status:'pending',attempt_count:1,updated_at:stamp()},prefer:'resolution=ignore-duplicates,return=representation'});
 }
 if(!Array.isArray(claim)||claim.length!==1)return 'already-claimed';
 const entry={attempt,kind:retry||'initial',startedAt:stamp(),calls:[],errors:[]};
 history=[...history,entry];
 const update=body=>scanDb(env,fetchImpl,rowPath+'?'+filters(calendar)+'&attempt_count=eq.'+attempt,{method:'PATCH',body:{...body,attempts:history,updated_at:stamp()},prefer:'return=minimal'});
 const record=async event=>{entry.calls.push(event);await update({});};
 const errorRecord=(e,stage)=>{const d=safeDiagnostic(e,stage);entry.errors.push(d);console.warn('weekly_expedition_failure',JSON.stringify({year:calendar.year,week:calendar.week,attempt,...d}));};
 let content;
 await update({});
 if(!imageOnly){
  try{
   content=validatePackContent(await text(env,fetchImpl,calendar,record));
   if(!content)throw fail('text_validation','schema_mismatch');
   // Publish the approved text immediately; an image failure cannot lose it.
   await update({status:'generated',text_status:'generated',content,has_image:false,published_at:stamp(),image_status:env.SKOLEUKA_EXPEDITION_AI_IMAGE==='false'?'disabled':'generating'});
  }catch(e){
   errorRecord(e,'text');entry.finishedAt=stamp();await update({status:'failed',text_status:'failed',image_status:'not_started'});return 'failed';
  }
 }
 if(env.SKOLEUKA_EXPEDITION_AI_IMAGE==='false'){
  entry.finishedAt=stamp();await update({image_status:'disabled'});return 'text-only';
 }
 try{
  const bytes=await image(env,fetchImpl,calendar,record);
  try{await scanDb(env,fetchImpl,objectPath(calendar),{method:'POST',raw:bytes,contentType:'image/jpeg'});}catch(e){throw fail('image_storage','upload_failed',{httpStatus:number(e?.status)});}
  entry.finishedAt=stamp();await update({has_image:true,image_status:'generated'});return 'generated';
 }catch(e){errorRecord(e,'image');entry.finishedAt=stamp();await update({image_status:'failed'});return 'text-only';}
}
export async function readWeek(env,fetchImpl,calendar){
 const rows=await scanDb(env,fetchImpl,rowPath+'?'+filters(calendar)+'&status=eq.generated&select=year,week,content,has_image&limit=1');
 const row=Array.isArray(rows)?rows[0]:null;
 if(!row||row.year!==calendar.year||row.week!==calendar.week)return null;
 const local=localExpeditionPack(calendar);
 return normalizeWeeklyPack({...row.content,year:row.year,week:row.week,themeId:local.themeId,season:local.season,source:'ai',hasImage:row.has_image===true},calendar);
}
export const readImage=(env,fetchImpl,calendar)=>scanDb(env,fetchImpl,objectPath(calendar).replace('/object/','/object/authenticated/'),{binary:true});
