import {aiConfigured,openAIStore,acquireJob,releaseJob,failureKey} from '../../lib/ai-runtime.mjs';
import {assistantPhrases} from '../../public/shared/family-assistant-summary.mjs';
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
/** Only a finite generic topic is accepted. No family identity, text or dates. */
export function createAssistantSummaryHandler({env=process.env,fetchImpl=fetch,storeFactory=openAIStore,now=Date.now}={}){
 return async request=>{
  if(request.method!=='GET')return reply({status:'invalid'},405);
  const url=new URL(request.url),focus=url.searchParams.get('focus');
  if(!Object.hasOwn(assistantPhrases,focus)||[...url.searchParams].length!==1)return reply({status:'invalid'},400);
  if(!aiConfigured(env))return reply({status:'unavailable'},503);
  const options=assistantPhrases[focus],key='family-assistant-phrasing/v1/'+focus;
  let store,locked=false;
  try{
   store=await storeFactory();
   const cached=await store.get(key,{type:'json',consistency:'strong'});
   if(options.includes(cached?.phrase))return reply({status:'ready',phrase:cached.phrase});
   const failure=await store.get(failureKey(key),{type:'json',consistency:'strong'});
   if(Number(failure?.retryAt)>now())return reply({status:'unavailable'},503);
   locked=await acquireJob(store,key,now());
   if(!locked)return reply({status:'processing'},202);
   const again=await store.get(key,{type:'json',consistency:'strong'});
   if(options.includes(again?.phrase))return reply({status:'ready',phrase:again.phrase});
   const res=await fetchImpl('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),body:JSON.stringify({
    model:env.OPENAI_MODEL||'gpt-4.1-mini',store:false,max_output_tokens:100,
    input:'Velg den mest naturlige og nyttige av de to godkjente norske setningene for en familieoversikt. Ikke legg til fakta. Alternativer: '+JSON.stringify(options),
    text:{format:{type:'json_schema',name:'assistant_phrase',strict:true,schema:{type:'object',additionalProperties:false,properties:{phrase:{type:'string',enum:options}},required:['phrase']}}}
   })});
   if(!res.ok)throw Error('AI unavailable');
   const data=await res.json();
   if(data.status!=='completed')throw Error('Incomplete response');
   const raw=data.output?.flatMap(x=>x.content||[]).find(x=>x.type==='output_text')?.text;
   const phrase=JSON.parse(raw).phrase;
   if(!options.includes(phrase))throw Error('Invalid phrase');
   await store.setJSON(key,{phrase});
   return reply({status:'ready',phrase});
  }catch{
   if(store&&locked)try{await store.setJSON(failureKey(key),{retryAt:now()+3600000});}catch{}
   return reply({status:'unavailable'},503);
  }finally{if(store&&locked)try{await releaseJob(store,key);}catch{}}
 };
}
export default createAssistantSummaryHandler();
