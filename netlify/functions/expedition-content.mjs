import {schoolCalendar} from '../../public/shared/calendar.mjs';
import {validExpeditionWeek} from '../../public/barn/expedition-content.mjs';
import {enabled,production,readWeek,readImage} from '../../lib/weekly-expedition.mjs';
export function createRead({env=process.env,fetchImpl=fetch,now=Date.now,image=false}={}){
 const empty=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
 return async(request,context)=>{
  if(request.method!=='GET')return empty(405);
  if(!production(context,env)||!enabled(env))return empty(404);
  const u=new URL(request.url),year=Number(u.searchParams.get('year')),week=Number(u.searchParams.get('week')),cal={year,week};
  if(!validExpeditionWeek(year,week)||[...u.searchParams.keys()].some(k=>!['year','week'].includes(k)))return empty(400);
  const allowed=[schoolCalendar(new Date(now())),schoolCalendar(new Date(now()+7*86400000))];
  if(!allowed.some(c=>c.year===year&&c.week===week))return empty(404);
  try{
   const pack=await readWeek(env,fetchImpl,cal);if(!pack)return empty(404);
   if(!image)return Response.json(pack,{headers:{'Cache-Control':'public, max-age=300, s-maxage=3600','X-Content-Type-Options':'nosniff'}});
   if(!pack.hasImage)return empty(404);
   const r=await readImage(env,fetchImpl,cal),bytes=await r.arrayBuffer();
   if(bytes.byteLength>2000000||bytes.byteLength<100)return empty(404);
   return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=86400, s-maxage=86400','X-Content-Type-Options':'nosniff'}});
  }catch{return empty(503);}
 };
}
export default createRead();
