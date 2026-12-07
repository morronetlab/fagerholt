/** Held-out sample selection: deterministic random rank, no parser-based selection. */
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {siteConfig} from '../public/site-config.mjs';
import {locateGradeSections,isSchoolSectionUrl} from '../lib/schools.mjs';
import {findPdfLinks,choosePdf} from '../lib/plan-core.mjs';
const year=2026,week=50,seed='skoleuka-v508-2026-W50-random30-v1';
const excluded=new Set(['fagerholt','justvik','nygaard','sjostrand','wildsminne']);
const root='quality-v508-private';
const rank=x=>createHash('sha256').update(seed+':'+x).digest('hex');
const valid=(s,pdf=false)=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&siteConfig.allowedSourceHosts.includes(u.hostname)&&(!pdf||/\.pdf$/i.test(u.pathname));}catch{return false;}};
async function fetchBytes(url,pdf=false){
 const max=pdf?14*1024*1024:1_000_000;
 for(let i=0;i<4;i++){
  if(!valid(url,pdf))throw Error('unsafe_source');
  const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(14000),headers:{'User-Agent':'Skoleuka read-only school document benchmark','Accept':pdf?'application/pdf':'text/html'}});
  if([301,302,303,307,308].includes(res.status)){
   const loc=res.headers.get('location');await res.body?.cancel();if(!loc)throw Error('redirect_missing');
   url=new URL(loc,url).href;continue;
  }
  if(!res.ok){await res.body?.cancel();throw Error('http_'+res.status);}
  if(Number(res.headers.get('content-length')||0)>max){await res.body?.cancel();throw Error('too_large');}
  const chunks=[];let size=0;const reader=res.body.getReader();
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max)throw Error('too_large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const data=Buffer.concat(chunks);
  if(pdf&&data.subarray(0,4).toString()!=='%PDF')throw Error('not_pdf');
  return data;
 }
 throw Error('redirect_limit');
}
const html=async u=> (await fetchBytes(u)).toString('utf8');
const schools=Object.values(siteConfig.schools).filter(s=>!excluded.has(s.id)).sort((a,b)=>rank(a.id).localeCompare(rank(b.id)));
const discovery=[],pool=[];
await mkdir(root,{recursive:true});
for(let start=0;start<schools.length;start+=4){
 await Promise.all(schools.slice(start,start+4).map(async s=>{
  try{
   const grades=await locateGradeSections(s,html);
   const pairs=Object.entries(grades).filter(([g,u])=>/^[1-7][A-Z]?$/.test(g)&&isSchoolSectionUrl(u,s,g));
   discovery.push({school:s.id,grades:pairs.length});
   for(const [grade,section] of pairs)pool.push({school:s.id,grade,section});
  }catch{discovery.push({school:s.id,grades:0});}
 }));
}
pool.sort((a,b)=>rank(a.school+':'+a.grade).localeCompare(rank(b.school+':'+b.grade)));
const selected=[],attempts=[],hashes=new Set();
for(let start=0;start<pool.length&&selected.length<30;start+=4){
 const batch=await Promise.all(pool.slice(start,start+4).map(async p=>{
  try{
   const links=findPdfLinks(await html(p.section),p.section,siteConfig.allowedSourceHosts);
   const pick=choosePdf(links,week);
   if(!pick)return {...p,status:'week_unpublished'};
   const bytes=await fetchBytes(pick.url,true);
   const sha256=createHash('sha256').update(bytes).digest('hex');
   return {...p,status:'downloaded',pdf:pick.url,sha256,bytes};
  }catch(e){return {...p,status:'source_failed',reason:String(e.message).slice(0,70)};}
 }));
 for(const r of batch){
  const {bytes,...record}=r;
  if(r.status==='downloaded'){
   if(hashes.has(r.sha256)){record.status='duplicate_pdf';}
   else if(selected.length<30){
    hashes.add(r.sha256);
    const file=r.school+'-'+r.grade+'.pdf';await writeFile(root+'/'+file,bytes);
    selected.push({...record,file});record.status='selected';
   }else record.status='not_needed';
  }
  attempts.push(record);
 }
 console.log('V508_SELECTION_PROGRESS '+JSON.stringify({attempted:attempts.length,selected:selected.length,pool:pool.length}));
}
const manifest={year,week,seed,method:'SHA256 seeded ordering of discovered grade pairs; select first 30 distinct downloadable week-50 PDFs; no replacement based on parser results',excludedSchools:[...excluded],registrySchools:schools.length,discovery:discovery.sort((a,b)=>a.school.localeCompare(b.school)),poolSize:pool.length,attempts,selected};
await writeFile(root+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
console.log('V508_SELECTION '+JSON.stringify({pool:pool.length,selected:selected.length,schools:new Set(selected.map(s=>s.school)).size,attempts:attempts.reduce((o,x)=>(o[x.status]=(o[x.status]||0)+1,o),{})}));
