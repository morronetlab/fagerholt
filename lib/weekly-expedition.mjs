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
const schema={type:'object',additionalProperties:false,properties:{...Object.fromEntries(Object.keys(packFields).map(k=>[k,{type:'string'}])),...Object.fromEntries(Object.keys(packLists).map(k=>[k,{type:'array',items:{type:'string'}}]))},required:[...Object.keys(packFields),...Object.keys(packLists)]};
async function ai(env,fetchImpl,path,body,timeout){
 const res=await fetchImpl('https://api.openai.com/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(timeout)});
 if(!res.ok)throw Error('AI request failed');
 return res.json();
}
async function moderate(env,fetchImpl,input){
 const r=await ai(env,fetchImpl,'moderations',{model:'omni-moderation-latest',input},30000);
 if(!Array.isArray(r.results)||!r.results.length||r.results.some(x=>x.flagged!==false))throw Error('Content not approved by moderation');
}
export async function generateText(env,fetchImpl,calendar){
 const local=localExpeditionPack(calendar);
 const r=await ai(env,fetchImpl,'responses',{model:'gpt-4.1-mini',store:false,max_output_tokens:1800,
 input:'Skriv et kort, varmt norsk fantasieventyr for barn 7–12 år. Uke '+calendar.year+'/'+calendar.week+', verden '+local.title+', sesong '+local.season+'. Fem sammenhengende milepæler og tre små oppdagelser. Ingen vold, skremming, reklame, kontaktoppfordringer, lenker, persondata, skoleoppgaver, belønningsløfter eller krav. Friuke/ferie er kun fiktiv stemning, ikke fakta om skolefri. Hold tittel under 65 tegn, intro under 180, milepælnavn under 30, fortellinger under 130, oppdagelser under 110, øvrig tekst under 150. Returner bare strukturert JSON.',
 text:{format:{type:'json_schema',name:'weekly_expedition',strict:true,schema}}},60000);
 const raw=r.output?.flatMap(x=>x.content||[]).find(x=>x.type==='output_text')?.text;
 const content=validatePackContent(JSON.parse(raw||'null'));
 if(!content)throw Error('Invalid content');
 await moderate(env,fetchImpl,JSON.stringify(content));
 return content;
}
export async function generateImage(env,fetchImpl,calendar){
 // Prompt is deliberately independent of generated text and any child input.
 const local=localExpeditionPack(calendar);
 const r=await ai(env,fetchImpl,'images/generations',{model:'gpt-image-1-mini',n:1,size:'1536x1024',quality:'medium',output_format:'jpeg',output_compression:80,moderation:'auto',
 prompt:'A beautiful illustrated storybook landscape for children ages 7–12, theme '+local.themeId+', season '+local.season+'. Cozy magical adventure, layered painterly scenery, friendly colors, winding path across lower third, inviting landmarks and soft golden light. Wide landscape composition, no text, people, characters, logos, violence, frightening imagery or commercial objects. Keep lower foreground clear for an animated companion overlay.'},180000);
 const b64=r.data?.[0]?.b64_json;
 if(typeof b64!=='string'||b64.length>2700000)throw Error('Invalid image');
 const bytes=Buffer.from(b64,'base64');
 if(bytes.length<100||bytes.length>2000000||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('Invalid JPEG');
 await moderate(env,fetchImpl,[{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+b64}}]);
 return bytes;
}
export async function generateWeek(env,fetchImpl,calendar,{text=generateText,image=generateImage,now=Date.now}={}){
 if(!enabled(env)||!validExpeditionWeek(calendar.year,calendar.week))return 'disabled';
 // Permanent unique claim: no retry after a timeout/crash, even across workers.
 const claim=await scanDb(env,fetchImpl,rowPath+'?on_conflict=year,week',{method:'POST',body:{year:calendar.year,week:calendar.week,status:'generating'},prefer:'resolution=ignore-duplicates,return=representation'});
 if(!Array.isArray(claim)||claim.length!==1)return 'already-claimed';
 const update=body=>scanDb(env,fetchImpl,rowPath+'?'+filters(calendar)+'&status=eq.generating',{method:'PATCH',body,prefer:'return=minimal'});
 try{
  const content=validatePackContent(await text(env,fetchImpl,calendar));
  if(!content)throw Error('Invalid content');
  let has_image=false;
  if(env.SKOLEUKA_EXPEDITION_AI_IMAGE!=='false'){
   try{const bytes=await image(env,fetchImpl,calendar);
    await scanDb(env,fetchImpl,objectPath(calendar),{method:'POST',raw:bytes,contentType:'image/jpeg'});has_image=true;
   }catch{console.warn('weekly_expedition_image_fallback');}
  }
  await update({status:'generated',content,has_image,published_at:new Date(now()).toISOString()});return has_image?'generated':'text-only';
 }catch{await update({status:'failed'}).catch(()=>{});return 'failed';}
}
export async function readWeek(env,fetchImpl,calendar){
 const rows=await scanDb(env,fetchImpl,rowPath+'?'+filters(calendar)+'&status=eq.generated&select=year,week,content,has_image&limit=1');
 const row=Array.isArray(rows)?rows[0]:null;
 if(!row||row.year!==calendar.year||row.week!==calendar.week)return null;
 const local=localExpeditionPack(calendar);
 return normalizeWeeklyPack({...row.content,year:row.year,week:row.week,themeId:local.themeId,season:local.season,source:'ai',hasImage:row.has_image===true},calendar);
}
export const readImage=(env,fetchImpl,calendar)=>scanDb(env,fetchImpl,objectPath(calendar).replace('/object/','/object/authenticated/'),{binary:true});
