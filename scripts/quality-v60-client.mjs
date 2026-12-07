/** Private experimental API session. Upload original PDF once; always attempt cleanup. */
import {validate} from './quality-v60-schema.mjs';
const ENDPOINT='https://api.openai.com/v1';
export async function withPdfSession(bytes,options,run){
 const {apiKey,fetchImpl=fetch,maxCalls=10,onUsage=()=>{}}=options;
 const content=Buffer.from(bytes);
 if(!apiKey)throw Error('benchmark_api_key_missing');
 if(content.length<20||content.length>14*1024*1024||content.subarray(0,4).toString('ascii')!=='%PDF')throw Error('invalid_pdf');
 const headers={Authorization:'Bearer '+apiKey};let fileId=null,calls=0;
 const usage=[];const started=performance.now();let cleanup='not_uploaded';
 try{
  const form=new FormData();form.append('purpose','user_data');form.append('file',new Blob([content],{type:'application/pdf'}),'original.pdf');
  const upload=await fetchImpl(ENDPOINT+'/files',{method:'POST',headers,body:form,signal:AbortSignal.timeout(45000)});
  if(!upload.ok)throw Error('pdf_upload_http_'+upload.status);
  const u=await upload.json();if(!/^file-[\w-]+$/.test(u.id||''))throw Error('invalid_file_id');
  fileId=u.id;
  const request=async({name,model,schema,system,data,maxOutputTokens=8000})=>{
   if(calls>=maxCalls)throw Error('model_call_budget');
   const context=JSON.stringify(data);
   if(context.length>450000)throw Error('context_limit');
   if(!Number.isInteger(maxOutputTokens)||maxOutputTokens<1||maxOutputTokens>16000)throw Error('output_limit');
   calls++;
   const before=performance.now();
   const body={model,store:false,max_output_tokens:maxOutputTokens,input:[
    {role:'system',content:[{type:'input_text',text:system}]},
    {role:'user',content:[{type:'input_text',text:context},{type:'input_file',file_id:fileId,detail:'high'}]}
   ],text:{format:{type:'json_schema',name,strict:true,schema}}};
   const response=await fetchImpl(ENDPOINT+'/responses',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)});
   if(!response.ok)throw Error('model_http_'+response.status);
   const output=await response.json();
   const row={stage:name,model,ms:Math.round(performance.now()-before),input:output.usage?.input_tokens??null,output:output.usage?.output_tokens??null,cached:output.usage?.input_tokens_details?.cached_tokens??null};
   usage.push(row);onUsage(row);
   if(output.status!=='completed'||output.error||output.output?.some(x=>x.content?.some(y=>y.type==='refusal')))throw Error('model_incomplete:'+name);
   const result=output.output?.flatMap(x=>x.type==='message'?x.content||[]:[]).find(x=>x.type==='output_text')?.text;
   if(!result)throw Error('model_empty:'+name);
   const parsed=JSON.parse(result);validate(parsed,schema);return parsed;
  };
  const result=await run(request);
  return {...result,usage,modelCalls:calls,seconds:Math.round(performance.now()-started)/1000,cleanup:()=>cleanup};
 }finally{
  if(fileId){
   try{const r=await fetchImpl(ENDPOINT+'/files/'+encodeURIComponent(fileId),{method:'DELETE',headers,signal:AbortSignal.timeout(15000)});cleanup=r.ok?'deleted':'delete_failed';}
   catch{cleanup='delete_failed';}
  }
 }
}
