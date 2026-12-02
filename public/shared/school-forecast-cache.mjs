/** Shared public forecast cache; no family data or persistent storage. */
const cache=new Map(),TTL=5*60_000,FAIL_TTL=60_000;
export function peekSchoolForecast(school,now=Date.now()){
 const entry=cache.get(school);return entry&&entry.until>now?entry.data:null;
}
export function needsSchoolForecast(school,now=Date.now()){
 const entry=cache.get(school);return !entry||(!entry.promise&&entry.until<=now);
}
export function loadSchoolForecast(school,{fetchImpl=fetch,now=Date.now}={}){
 const old=cache.get(school);
 if(old?.promise)return old.promise;
 if(old&&old.until>now())return Promise.resolve(old.data);
 const promise=(async()=>{
  try{
   const res=await fetchImpl('/api/weather?school='+encodeURIComponent(school),{headers:{Accept:'application/json'}});
   if(!res.ok)throw Error('Værmelding midlertidig utilgjengelig.');
   const data=await res.json();
   if(!data?.days||!Object.keys(data.days).length)throw Error('Ingen værdata.');
   cache.set(school,{data,until:now()+TTL});return data;
  }catch{cache.set(school,{data:null,until:now()+FAIL_TTL});return null;}
 })();
 cache.set(school,{promise,until:0,data:null});return promise;
}
