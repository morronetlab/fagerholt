import test from 'node:test';
import assert from 'node:assert/strict';
import {createSupportHandler,verifySupport,supportRoles,projectChild,liveSupportEnabled} from '../lib/support-admin.mjs';
import {taskFingerprint} from '../public/shared/task-fingerprint.mjs';
const uid='12345678-1234-4234-8234-123456789001',fid='12345678-1234-4234-8234-123456789002',cid='12345678-1234-4234-8234-123456789003',other='12345678-1234-4234-8234-123456789004';
const time=Date.parse('2026-12-08T12:00:00Z'),now=()=>time,seconds=time/1000;
const env={SKOLEUKA_SUPPORT_ENABLED:'true',SKOLEUKA_SUPPORT_ROLES:JSON.stringify({[uid]:'admin'}),SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+'x'.repeat(40),SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+'x'.repeat(24),CONTEXT:'production'};
const url='https://www.skoleuka.no/.netlify/functions/support-admin',ctx={deploy:{context:'production'}};
const req=(body,options={})=>new Request(options.url||url,{method:options.method||'POST',headers:{Origin:options.origin||'https://www.skoleuka.no','Content-Type':'application/json',...(options.headers||{})},body:options.method==='GET'?undefined:JSON.stringify(body)});
const actor={id:uid,role:'admin',expiresAt:time+600000};
const jwt=(claims={})=>'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:uid,role:'authenticated',session_id:other,aal:'aal2',exp:seconds+3600,amr:[{method:'totp',timestamp:seconds-30}],...claims})).toString('base64url')+'.signature';
const user={id:uid,email_confirmed_at:'2026-01-01',is_anonymous:false,factors:[{factor_type:'totp',status:'verified'}]};
const verify=(token,options={})=>verifySupport(req({}, {headers:{'X-Skoleuka-Support-Session':token}}),{env,now,fetchImpl:async()=>new Response(JSON.stringify(options.user||user),{status:options.status||200})});
test('support enablement is independent of shared ops key, only exact production host/context',()=>{
 assert.equal(liveSupportEnabled(req({}),ctx,env),true);
 assert.equal(liveSupportEnabled(req({}),ctx,{...env,SKOLEUKA_SUPPORT_ENABLED:'false'}),false);
 assert.equal(liveSupportEnabled(req({}),{deploy:{context:'deploy-preview'}},env),false);
 assert.equal(liveSupportEnabled(req({},{url:'https://deploy-preview-296--ukeplanen.netlify.app/'}),ctx,env),false);
 assert.equal(supportRoles({SKOLEUKA_SUPPORT_ROLES:'{"fake":"admin"}'}).fake,undefined);
 assert.equal(supportRoles({SKOLEUKA_SUPPORT_ROLES:JSON.stringify({[uid]:'support'})})[uid],undefined);
 assert.equal(liveSupportEnabled(req({}),ctx,{}),true);
});
test('ordinary verified email OTP is sufficient for approved admins; no MFA, invalid/expired/wrong user rejected',async()=>{
 const normal=jwt({aal:'aal1',iat:seconds-30,amr:[{method:'otp',timestamp:seconds-30}]});
 const verified=await verify(normal,{user:{...user,factors:[]}});assert.equal(verified.role,'admin');assert.equal(verified.expiresAt,(seconds-30)*1000+3600000);
 await assert.rejects(verify(jwt(),{status:401}),/backend_unavailable/);
 await assert.rejects(verify(jwt(),{user:{...user,id:other}}),/no_admin_role/);
 await assert.rejects(verify(jwt(),{user:{...user,email_confirmed_at:null}}),/no_admin_role/);
 await assert.rejects(verify(jwt(),{user:{...user,is_anonymous:true}}),/no_admin_role/);
 await assert.rejects(verify(jwt({sub:other})),/login_required/);
 await assert.rejects(verify(jwt({exp:seconds-1})),/login_required/);
 await assert.rejects(verify(jwt({iat:seconds-3601})),/login_required/);
 await assert.rejects(verify('shared-ops-token'),/login_required/);
});
test('disabled/preview, cross-origin, expired session, wrong role and invalid actions never read data',async()=>{
 const never=()=>{throw Error('unexpected');};
 const make=(opts={})=>createSupportHandler({env,now,verify:async()=>actor,auditFactory:never,fetchImpl:never,planStoreFactory:never,...opts});
 assert.equal((await make({env:{...env,SKOLEUKA_SUPPORT_ENABLED:'false'}})(req({action:'list',reason:'qa'}),ctx)).status,403);
 assert.equal((await make()(req({action:'list',reason:'qa'}),{deploy:{context:'deploy-preview'}})).status,403);
 assert.equal((await make()(req({action:'list',reason:'qa'},{origin:'https://evil.example'}),ctx)).status,403);
 assert.equal((await make({verify:async()=>({...actor,expiresAt:time-1})})(req({action:'list',reason:'qa'}),ctx)).status,401);
 assert.equal((await make({verify:async()=>({...actor,role:'support'})})(req({action:'audit',reason:'qa'}),ctx)).status,403);
 assert.equal((await make()(req({action:'update',reason:'qa'}),ctx)).status,400);
 assert.equal((await make()(req({action:'snapshot',familyId:'invalid',reason:'qa'}),ctx)).status,400);
 assert.equal((await make()(req({action:'list',reason:'invalid'}),ctx)).status,400);
 const status=await make()(req({action:'status'}),ctx);
 assert.deepEqual(await status.json(),{role:'admin',expiresAt:actor.expiresAt});
});
test('audit must be durably recorded before returning any family data',async()=>{
 const requests=[],records=[];
 const fake=async(url,o)=>{requests.push([url,o.method]);const u=new URL(url);assert.equal(o.method,'GET');if(u.pathname.endsWith('/families'))return Response.json([{id:fid,name:'Fixture',created_at:'2026-12-01'}]);if(u.pathname.endsWith('/children'))return Response.json([{id:cid,family_id:fid,school_id:'fagerholt',grade:'3'}]);throw Error('unexpected');};
 const opts={env,now,verify:async()=>actor,fetchImpl:fake,auditFactory:async()=>({setJSON:async(k,v)=>{records.push(v);return {modified:true};}})};
 const blocked=createSupportHandler({...opts,auditFactory:async()=>({setJSON:async()=>({modified:false})})});
 assert.equal((await blocked(req({action:'list',reason:'qa'}),ctx)).status,503);assert.equal(requests.length,0);
 const handler=createSupportHandler(opts);
 const result=await handler(req({action:'list',name:'Fixture'}),ctx);
 assert.equal(result.status,200);const d=await result.json();assert.equal(d.families[0].children[0].school,'fagerholt');assert.equal(records.length,1);assert.equal(records[0].actor,uid);assert.equal(records[0].reason,'qa');assert.equal(JSON.stringify(records).includes('Fixture'),false);
 assert.ok(requests.every(x=>x[1]==='GET'));
});
test('child projection uses shared keys and group filtering; no sibling progress and no invented XP',()=>{
 const c={id:cid,family_id:fid,nickname:'Fixture',school_id:'fagerholt',grade:'3',group_name:'Rød'};
 const h={text:'Les side 12',subject:'Norsk',dueDay:'Torsdag',group:'Rød'};
 const plan={parser:'ai',homework:[h,{...h,text:'Blå lekse',group:'Blå'}],days:{Mandag:{events:[],bring:[]}},notices:[]};
 const calendar={year:2026,week:50,capturedAt:new Date(time).toISOString()};
 const k=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:50,task:h});
 const projected=projectChild(c,calendar,{plan,createdAt:'2026-12-07'},{homework:[{child_id:other,task_key:k,completed:true}],companion:{child_id:cid,figure:'pixel',enabled:true,xp:22},devices:[]});
 assert.equal(projected.homework.length,1);assert.equal(projected.homework[0].completed,false);assert.equal(projected.companion.xp,22);assert.equal(projected.companion.level,1);
 const completed=projectChild(c,calendar,{plan},{homework:[{child_id:cid,task_key:k,completed:true}]});assert.equal(completed.homework[0].completed,true);
 const missing=projectChild(c,calendar,null);assert.equal(missing.planStatus,'unavailable');assert.equal(missing.companion,null);
});

test('public availability reveals only flag; never accesses auth or private tables',async()=>{
 const never=()=>{throw Error('unexpected');};
 const handler=createSupportHandler({env,now,verify:never,auditFactory:never,fetchImpl:never,planStoreFactory:never});
 const live=await handler(new Request(url),ctx);assert.deepEqual(await live.json(),{enabled:true});
 const previewResponse=await handler(new Request('https://deploy-preview-296--ukeplanen.netlify.app/.netlify/functions/support-admin'),{deploy:{context:'deploy-preview'}});
 assert.deepEqual(await previewResponse.json(),{enabled:false});
});
test('family snapshot reads only allowed fields and scoped family, logs before data; no live plan or write',async()=>{
 const logs=[],calls=[],child={id:cid,family_id:fid,nickname:'Fixture',school_id:'fagerholt',grade:'3',group_name:'Rød'};
 const fake=async(u,o)=>{
  assert.equal(logs.length,1);
  assert.equal(o.method,'GET');const address=new URL(u),table=address.pathname.split('/').at(-1);calls.push(table);
  assert.equal(address.hostname,'example.supabase.co');
  const select=address.searchParams.get('select');assert.ok(select);assert.doesNotMatch(select,/secret_hash|token_hash|location|responsible|notes|updated_by/);
  if(table==='families'){assert.equal(address.searchParams.get('id'),'eq.'+fid);return Response.json([{id:fid,name:'Fixture'}]);}
  assert.equal(address.searchParams.get('family_id'),'eq.'+fid);
  return Response.json(table==='children'?[child]:table==='child_companion_profiles'?[{child_id:cid,enabled:true,figure:'pixel',xp:22}]:[]);
 };
 const handler=createSupportHandler({env,now,verify:async()=>actor,fetchImpl:fake,auditFactory:async()=>({setJSON:async(k,v)=>{logs.push(v);return {modified:true};}}),planStoreFactory:async()=>({list:async()=>({blobs:[]})})});
 const res=await handler(req({action:'snapshot',familyId:fid,reason:'support'}),ctx);
 assert.equal(res.status,200);const d=await res.json();
 assert.equal(d.readOnly,true);assert.equal(d.children[0].companion.xp,22);assert.equal(d.children[0].planStatus,'unavailable');
 assert.equal(logs[0].target,fid);assert.equal(logs[0].reason,'support');assert.equal(calls.length,10);
});

test('selected owner works without new Netlify config, explicit disable removes access',()=>{
 const defaults=supportRoles({});
 assert.equal(Object.keys(defaults).length,1);
 const [owner]=Object.keys(defaults);
 assert.equal(defaults[owner],'admin');
 assert.equal(supportRoles({SKOLEUKA_SUPPORT_ROLES:JSON.stringify({[owner]:'disabled'})})[owner],undefined);
 assert.equal(supportRoles({SKOLEUKA_SUPPORT_ROLES:'invalid'}).fake,undefined);
 assert.equal(liveSupportEnabled(req({}),ctx,{SKOLEUKA_SUPPORT_ENABLED:'false'}),false);
});
