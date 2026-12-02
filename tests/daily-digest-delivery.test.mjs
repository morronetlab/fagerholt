import test from 'node:test';
import assert from 'node:assert/strict';
import {deliverDailyBriefing} from '../lib/daily-digest-delivery.mjs';
const userId='12345678-1234-4234-8234-123456789abc',now=new Date('2026-12-02T06:00:00Z'),slot={kind:'morning',targetDate:'2026-12-02'};
const model={targetDate:slot.targetDate,missing:false,insights:[{date:slot.targetDate,type:'packing'}]};
function fixture(){
 const data=new Map(),sent=[];
 return {sent,args:{userId,now,slot,model,env:{FAMILY_DAILY_DIGEST_SEND_ENABLED:'true',RESEND_API_KEY:'re_test1234567890',EMAIL_FROM:'school@example.com'},
  store:{get:async k=>data.get(k),setJSON:async(k,v,o)=>{if(o?.onlyIfNew&&data.has(k))return {modified:false};data.set(k,v);return {modified:true};},delete:async k=>data.delete(k)},
  readPreferences:async()=>({morning:true}),readVerifiedParent:async()=>({id:userId,isParent:true,emailConfirmed:true,email:'parent@example.com'}),
  send:async message=>{sent.push(message);return 'provider-test';}}};
}
test('same recipient, date and kind delivered once even when concurrent',async()=>{
 const {args,sent}=fixture();
 const results=await Promise.all([deliverDailyBriefing(args),deliverDailyBriefing(args)]);
 assert.equal(results.filter(x=>x.status==='sent').length,1);
 assert.equal(sent.length,1);
 assert.equal((await deliverDailyBriefing(args)).status,'duplicate');
});
test('feature off, invalid membership and opt-out before send fail closed',async()=>{
 const {args,sent}=fixture();
 assert.equal((await deliverDailyBriefing({...args,env:{}})).status,'disabled');
 assert.equal((await deliverDailyBriefing({...args,readVerifiedParent:async()=>({id:userId,isParent:false})})).status,'unauthorized');
 let reads=0;
 assert.equal((await deliverDailyBriefing({...args,readPreferences:async()=>({morning:++reads===1})})).status,'unsubscribed');
 assert.equal(sent.length,0);
});
