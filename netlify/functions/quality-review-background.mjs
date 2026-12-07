import {validSignature,openAIStore,aiConfigured} from '../../lib/ai-runtime.mjs';
import {executeQualityJob,isProduction} from '../../lib/quality-operations.mjs';
import {pdfPages} from './plan.mjs';
export const config={background:true};
export function createQualityBackgroundHandler({storeFactory=openAIStore,parsePages=pdfPages,env=process.env,execute=executeQualityJob}={}){
 return async(request,context)=>{
  if(request.method!=='POST'||!isProduction(context,env)||!aiConfigured(env))return new Response(null,{status:403});
  const body=await request.text();
  if(body.length>4000||!validSignature(body,request.headers.get('X-Weekplan-Signature'),env.AI_JOB_SECRET))return new Response(null,{status:401});
  let payload;try{payload=JSON.parse(body);}catch{return new Response(null,{status:400});}
  try{await execute({store:await storeFactory(),payload,parsePages,env});}catch{console.warn('Quality admin background job could not complete');}
  return new Response(null,{status:204});
 };
}
export default createQualityBackgroundHandler();
