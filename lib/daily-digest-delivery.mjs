/** Delivery primitive for the future scheduled daily worker.
 * Explicit feature gate, trusted server-side adapters, recipient verification
 * and last-moment consent check. This module is not a public endpoint. */
import {buildDailyDigest,dailyDeliveryKey,dailyDigestSlots} from '../public/shared/family-assistant-daily.mjs';
import {mailConfigured,sendPlainEmail} from './mail-core.mjs';
const emailOk=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);
export async function deliverDailyBriefing({userId,slot,model,now=new Date(),env=process.env,store,
 readPreferences,readVerifiedParent,send=sendPlainEmail,fetchImpl=fetch}={}){
 if(env.FAMILY_DAILY_DIGEST_SEND_ENABLED!=='true'||!mailConfigured(env))return {status:'disabled'};
 const key=dailyDeliveryKey(userId,slot),sent='sent/'+key,lock='locks/'+key;
 const matches=prefs=>dailyDigestSlots(now,prefs).some(s=>s.kind===slot.kind&&s.targetDate===slot.targetDate);
 const prefs=await readPreferences(userId);
 if(!matches(prefs))return {status:'outside-window'};
 const digest=buildDailyDigest({slot,model,prefs});
 if(digest.status!=='ready')return {status:digest.status};
 if(await store.get(sent,{type:'json',consistency:'strong'}))return {status:'duplicate'};
 // A claim lasts beyond the entire daily delivery window. A crashed attempt
 // is not retried automatically unless the claim was released.
 const claim=await store.setJSON(lock,{at:now.toISOString()},{onlyIfNew:true});
 if(!claim.modified)return {status:'claimed'};
 try{
  if(await store.get(sent,{type:'json',consistency:'strong'}))return {status:'duplicate'};
  const parent=await readVerifiedParent(userId);
  if(parent?.id!==userId||parent.isParent!==true||!parent.emailConfirmed||!emailOk(parent.email))return {status:'unauthorized'};
  const latest=await readPreferences(userId);
  if(!matches(latest))return {status:'unsubscribed'};
  const finalDigest=buildDailyDigest({slot,model,prefs:latest});
  if(finalDigest.status!=='ready')return {status:finalDigest.status};
  const providerId=await send({to:parent.email,subject:finalDigest.subject,text:finalDigest.text,
   idempotencyKey:key.replaceAll('/','-')},{env,fetchImpl});
  await store.setJSON(sent,{at:now.toISOString(),providerId});
  return {status:'sent'};
 }finally{try{await store.delete(lock);}catch{}}
}
