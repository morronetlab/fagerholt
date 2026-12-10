/** QA 3.0 public asset smoke. No authentication, private responses or AI work. */
import {schoolCalendar} from '../public/shared/calendar.mjs';
const cleanOrigin=origin=>{
 const u=new URL(origin);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Expected clean HTTPS origin');
 return u;
};
export function frontendAssets(html,base){
 const urls=new Map();
 for(const tag of html.matchAll(/<(?:link|script)\b[^>]*>/gi)){
  const attrs=Object.fromEntries([...tag[0].matchAll(/([\w-]+)\s*=\s*["']([^"']+)["']/g)].map(m=>[m[1].toLowerCase(),m[2]]));
  const kind=attrs.rel==='stylesheet'?'css':attrs.type==='module'&&attrs.src?'js':null;
  if(!kind)continue;
  const u=new URL(kind==='css'?attrs.href:attrs.src,base);
  if(u.origin!==new URL(base).origin||u.username||u.password)continue;
  urls.set(u.href,{url:u.href,kind});
 }
 // Child PWA uses an inline conditional module loader rather than a src.
 for(const match of html.matchAll(/['"](\/barn\/child\.mjs(?:\?[^'"]*)?)['"]/g)){
  const u=new URL(match[1],base);
  urls.set(u.href,{url:u.href,kind:'js'});
 }
 return [...urls.values()];
}
export async function checkFrontendAssets(origin,{fetchImpl=fetch,timeout=12000,slowMs=2500}={}){
 const base=cleanOrigin(origin),checks=[],warnings=[],errors=[],assets=new Map();
 const get=async url=>{
  const start=performance.now();
  const res=await fetchImpl(url,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(timeout)});
  return {res,ms:Math.round(performance.now()-start)};
 };
 for(const path of ['/','/barn/']){
  try{
   const url=new URL(path,base),{res,ms}=await get(url);
   if(res.status!==200)throw Error('HTTP '+res.status);
   if(!/text\/html/i.test(res.headers.get('content-type')||''))throw Error('not HTML');
   const html=await res.text(),found=frontendAssets(html,url);
   const required=path==='/'?['/app.js','/action-system.css','/landing-first-time.css','/family-calendar-v3.css']:['/barn/child.mjs','/action-system.css'];
   for(const file of required)if(!found.some(a=>new URL(a.url).pathname===file))errors.push(path+' missing '+file);
   checks.push({type:'frontend-html',path,ms,assets:found.length});
   for(const a of found)assets.set(a.url,a);
  }catch(e){errors.push(path+': '+e.message);}
 }
 const entries=[...assets.values()];let cursor=0;
 await Promise.all(Array.from({length:Math.min(6,entries.length)},async()=>{
  while(cursor<entries.length){
   const {url,kind}=entries[cursor++],path=new URL(url).pathname;
   try{
    const {res,ms}=await get(url),type=res.headers.get('content-type')||'';
    if(res.status!==200)throw Error('HTTP '+res.status);
    if(!(kind==='css'?/text\/css/i:/(?:javascript|ecmascript)/i).test(type))throw Error('incorrect content type');
    const bytes=(await res.arrayBuffer()).byteLength;
    if(!bytes)throw Error('empty asset');
    checks.push({type:'frontend-asset',path,ms,bytes});
    if(ms>slowMs)warnings.push(path+' response headers slow: '+ms+'ms');
   }catch(e){errors.push(path+': '+e.message);}
  }
 }));
 // No body is read from the anonymous private route.
 try{
  const {year,week}=schoolCalendar();
  const {res}=await get(new URL('/api/scan-plan?action=list&childId=00000000-0000-4000-8000-000000000000&year='+year+'&week='+week,base));
  const denied=[401,403].includes(res.status),noStore=/\bno-store\b/i.test(res.headers.get('cache-control')||'');
  checks.push({type:'scan-anonymous-guard',denied,noStore});
  if(!denied||!noStore)errors.push('Private scan endpoint must deny anonymous access and use no-store');
 }catch(e){errors.push('Scan guard: '+e.message);}
 return {checks,warnings,errors};
}
