import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createChildAccessHandler,PAIRING_VALID_MS,DEVICE_VALID_MS,INSTALL_TRANSFER_SECONDS} from '../lib/child-access.mjs';
import {taskFingerprint} from '../public/shared/task-fingerprint.mjs';
import {quizMission} from '../public/barn/companion-bonus-core.mjs';
import {packingFingerprint} from '../public/shared/packing-fingerprint.mjs';
const family='00000000-0000-4000-8000-000000000011';
const child='00000000-0000-4000-8000-000000000022';
const parent='00000000-0000-4000-8000-000000000033';
const other='00000000-0000-4000-8000-000000000044';
const env={SUPABASE_URL:'https://testproject.supabase.co',
 SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+'p'.repeat(40),
 SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+'s'.repeat(40)};
const jwt='eyJ.'+'a'.repeat(60)+'.sig';
const now=()=>new Date('2026-10-31T15:00:00Z');
const schoolPlan={year:2026,week:45,grade:'3',schoolId:'fagerholt',
 parser:'ai',aiStatus:'ready',status:'ready',vocabulary:[{category:'engelske gloser',text:'apple - eple; dog - hund',group:'Rød'}],homework:[
  {text:'Les kapittel 1',subject:'Norsk',group:'Rød',dueDay:'Torsdag'},
  {text:'Regn side 12',subject:'Matte',group:'Blå',dueDay:'Fredag'}
 ],days:{Mandag:{bring:[{label:'Matboks',group:'Rød'},{label:'Svømmetøy',group:'Blå'}]}}};
const taskKey=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:45,
 task:schoolPlan.homework[0]});
const otherGroupKey=taskFingerprint({school:'fagerholt',grade:'3',year:2026,week:45,
 task:schoolPlan.homework[1]});
const packingKey=packingFingerprint({school:'fagerholt',grade:'3',year:2026,week:45,
 day:'Mandag',item:schoolPlan.days.Mandag.bring[0]});
const otherPackingKey=packingFingerprint({school:'fagerholt',grade:'3',year:2026,week:45,
 day:'Mandag',item:schoolPlan.days.Mandag.bring[1]});
const ok=(payload,status=200)=>new Response(payload==null?null:JSON.stringify(payload),{
 status,headers:{'Content-Type':'application/json'}});
function fixture({authStatus=200,planError=false,companionEnabled=false,clock=now,roomPlan=null,roomCalendar=null}={}){
 const pairs=[],devices=[],calls=[],progress=[],packing=[];let sequence=0;
 const secret=()=>String(++sequence).padStart(64,'a');
 const fetchImpl=async(raw,options={})=>{
  const url=new URL(raw),pathname=url.pathname,params=url.searchParams;
  calls.push({path:pathname,method:options.method||'GET',query:url.search,
   headers:options.headers,body:options.body&&JSON.parse(options.body)});
  if(pathname==='/api/plan'){
   assert.equal(url.origin,'https://skoleuka.no');
   assert.equal(params.get('school'),'fagerholt');
   assert.equal(params.get('grade'),'3');
   assert.equal(params.get('nextWeek'),clock===now?'1':null);
   return planError?ok({error:'Ukeplan ikke klar'},503):ok(roomPlan||schoolPlan);
  }
  if(pathname==='/api/school-calendar')return roomCalendar?ok(roomCalendar):ok({sourceStatus:'unavailable'});
  if(pathname==='/rest/v1/child_room_items')return ok([{item_id:'legacy-scarf',equipped:false,slot:'wall'}]);
  if(pathname==='/rest/v1/rpc/claim_child_room_week')return ok({items:[],done:0,total:JSON.parse(options.body).p_homework.length+JSON.parse(options.body).p_packing.length});
  if(pathname==='/rest/v1/rpc/equip_child_room_item')return ok([{item_id:'legacy-scarf',equipped:true,slot:'wall'}]);
  if(pathname==='/auth/v1/user')return authStatus===200?ok({
   id:parent,email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false}):
   ok({code:'session_not_found'},authStatus);
  if(pathname==='/rest/v1/children'){
   if(options.headers?.Authorization==='Bearer '+jwt&&params.get('id')==='eq.'+child)
    return ok([{id:child,family_id:family,nickname:'Barn A',
     school_id:'fagerholt',grade:'3',group_name:'Rød'}]);
   if(options.headers?.apikey===env.SUPABASE_SERVICE_ROLE_KEY){
    return ok([{id:child,family_id:family,nickname:'Barn A',
     school_id:'fagerholt',grade:'3',group_name:'Rød'}]);
   }
   return ok([]);
  }
  if(pathname==='/rest/v1/child_pairings'){
   if(options.method==='POST'){
    const data=JSON.parse(options.body);pairs.push({...data,id:'pair-id',redeemed_at:null});
    return ok(null,201);
   }
   if(options.method==='PATCH'){
    const hash=params.get('token_hash')?.replace('eq.','');
    const pair=pairs.find(x=>x.token_hash===hash&&!x.redeemed_at);
    if(!pair)return ok([]);
    pair.redeemed_at=JSON.parse(options.body).redeemed_at;
    return ok([{id:pair.id,family_id:family,child_id:child}]);
   }
   return ok(pairs.filter(x=>!x.redeemed_at).map(x=>({id:x.id})));
  }
  if(pathname==='/rest/v1/child_device_sessions'){
   if(options.method==='POST'){
    const data=JSON.parse(options.body);devices.push({...data,
     id:'00000000-0000-4000-8000-000000000055',revoked_at:null,
     created_at:now().toISOString()});return ok(null,201);
   }
   if(options.method==='PATCH'){
    const id=params.get('id')?.replace('eq.',''),hash=params.get('secret_hash')?.replace('eq.','');
    const d=devices.find(x=>!x.revoked_at&&
      (id?x.id===id:hash?x.secret_hash===hash:false));
    if(d)Object.assign(d,JSON.parse(options.body));
    return options.headers?.Prefer==='return=representation'?ok(d?[{id:d.id}]:[]):ok(null,204);
   }
   const hash=params.get('secret_hash')?.replace('eq.','');
   if(hash)return ok(devices.filter(x=>x.secret_hash===hash&&!x.revoked_at));
   return ok(devices.filter(x=>!x.revoked_at&&
    (!params.get('child_id')||params.get('child_id')==='eq.'+x.child_id)));
  }
  if(pathname==='/rest/v1/child_reward_events')return ok([]);
  if(pathname==='/rest/v1/rpc/claim_completed_child_finale'){
   const body=JSON.parse(options.body);assert.ok(companionEnabled);
   assert.equal(body.p_child,child);assert.equal(body.p_family,family);
   assert.deepEqual(body.p_homework,[taskKey]);assert.deepEqual(body.p_packing,[packingKey]);
   return ok({exists:true,enabled:true,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:15});
  }
  if(pathname==='/rest/v1/rpc/claim_child_companion_bonus'){
   const body=JSON.parse(options.body);assert.ok(companionEnabled);
   assert.equal(body.p_child,child);assert.equal(body.p_family,family);
   assert.equal(body.p_device,devices[0]?.id);assert.equal(body.p_bonus,'en');
   assert.equal(body.answers,undefined);assert.equal(body.xp,undefined);
   return ok({exists:true,enabled:true,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:10});
  }
  if(pathname==='/rest/v1/rpc/set_child_companion_figure'||pathname==='/rest/v1/rpc/onboard_child_companion'||pathname==='/rest/v1/rpc/onboard_named_child_companion'){
   const body=JSON.parse(options.body);assert.ok(companionEnabled);
   assert.equal(body.p_child,child);assert.equal(body.p_family,family);
   assert.equal(body.p_device,devices[0]?.id);assert.equal(body.p_figure,'pixel');
   assert.equal(body.xp,undefined);
   return ok({exists:true,enabled:true,figure:'pixel',accessory:'leaf',unlocked:['scarf','leaf'],xp:125});
  }
  if(pathname==='/rest/v1/child_companion_profiles')return companionEnabled?ok([]):ok({error:'missing'},404);
  if(pathname==='/rest/v1/rpc/sync_child_companion'){
   assert.ok(companionEnabled);
   const body=JSON.parse(options.body);
   assert.equal(body.p_child,child);assert.equal(body.p_family,family);
   assert.equal(body.p_device,devices[0]?.id);
   assert.equal(body.p_homework.includes(otherGroupKey),false);
   assert.equal(body.p_packing.includes(otherPackingKey),false);
   assert.equal(body.p_legacy.xp,undefined);
   return ok({exists:true,enabled:true,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:0});
  }
  if(pathname==='/rest/v1/packing_progress'){
   if(options.method==='POST'){
    const row=JSON.parse(options.body);
    assert.equal(row.family_id,family);assert.equal(row.child_id,child);
    assert.equal(row.updated_by_device,devices[0]?.id);
    const existing=packing.find(x=>x.task_key===row.task_key);
    if(existing)Object.assign(existing,row);else packing.push(row);
    return ok([{task_key:row.task_key,completed:row.completed}],201);
   }
   return ok(packing.filter(row=>row.child_id===child&&row.family_id===family)
    .map(x=>({task_key:x.task_key,completed:x.completed})));
  }
  if(pathname==='/rest/v1/homework_progress'){
   const matches=row=>row.child_id===child&&row.family_id===family&&
    row.school_year===Number(params.get('school_year')?.replace('eq.',''))&&
    row.school_week===Number(params.get('school_week')?.replace('eq.',''));
   if(options.method==='POST'){
    const row=JSON.parse(options.body);
    assert.equal(row.family_id,family,'Server must determine family, never trust client');
    assert.equal(row.child_id,child,'Server must determine child, never trust client');
    assert.equal(row.updated_by_device,devices[0]?.id,'Device attribution must be enforced');
    const existing=progress.find(x=>x.task_key===row.task_key&&
     x.school_year===row.school_year&&x.school_week===row.school_week);
    if(existing)Object.assign(existing,row);
    else progress.push({...row});
    return ok([{task_key:row.task_key,completed:row.completed}],201);
   }
   return ok(progress.filter(matches).map(x=>({task_key:x.task_key,completed:x.completed})));
  }
  if(pathname==='/rest/v1/family_activities'){
   return ok([
    {id:'family',child_id:null,title:'Felles middag',occurs_on:'2026-11-02',repeat_rule:'none'},
    {id:'mine',child_id:child,title:'Korps',occurs_on:'2026-11-02',repeat_rule:'weekly'},
    {id:'sibling',child_id:other,title:'Privat søskenaktivitet',
     occurs_on:'2026-11-02',repeat_rule:'none'}
   ]);
  }
  throw Error('Unexpected mocked URL '+pathname);
 };
 const handler=createChildAccessHandler({env,fetchImpl,now:clock,secret});
 const request=(action,body=null,{token=jwt,origin='https://skoleuka.no',cookie=null}={})=>
  handler(new Request('https://skoleuka.no/api/child-access'+
    (body===null?'?action='+action+'&childId='+child+(['child','progress','packing','guardian-preview'].includes(action)?'&year=2026&week=45':''):''),{
   method:body===null?'GET':'POST',
   headers:{Origin:origin,Authorization:'Bearer '+token,...(cookie?{Cookie:cookie}:{}), ...(body!==null?{'Content-Type':'application/json'}:{})},
   body:body===null?undefined:JSON.stringify({action,...body})
  }));
 return {request,handler,pairs,devices,calls,progress,packing};
}
test('A confirmed guardian may mint one-use 10-minute QR; data and QR SVG never expose service key',async()=>{
 const f=fixture(),r=await f.request('create',{childId:child});
 assert.equal(r.status,201);
 const result=await r.json();
 assert.match(result.link,/^https:\/\/skoleuka\.no\/barn\/\?pair=[a-f0-9]{64}$/);
 assert.match(result.qr,/^data:image\/svg\+xml;base64,/);
 assert.match(Buffer.from(result.qr.split(',')[1],'base64').toString(),/<svg/);
 assert.ok(new Date(result.expiresAt)-now()===PAIRING_VALID_MS);
 assert.equal(f.pairs.length,1);
 assert.equal(f.pairs[0].token_hash.length,64);
 assert.ok(!JSON.stringify(f.pairs).includes(result.link.split('pair=')[1]));
 assert.ok(!JSON.stringify(result).includes(env.SUPABASE_SERVICE_ROLE_KEY));
 assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');
});
test('Guardian setup status advances only after home-screen PWA confirmation',async()=>{
 const f=fixture();
 assert.deepEqual(await (await f.request('status')).json(),{status:'not_invited'});
 const qr=await (await f.request('create',{childId:child})).json();
 assert.deepEqual(await (await f.request('status')).json(),{status:'invited'});
 const token=(await (await f.request('redeem',{token:qr.link.split('pair=')[1]})).json()).session;
 assert.deepEqual(await (await f.request('status')).json(),{status:'activated'},
  'QR redemption is not proof of app installation');
 assert.equal(f.devices[0].installed_at,undefined);
 const marked=await f.request('mark-installed',{}, {token});
 assert.equal(marked.status,200);
 assert.equal((await marked.json()).installed,true);
 assert.match(f.devices[0].installed_at,/^2026-10-31/);
 assert.deepEqual(await (await f.request('status')).json(),{status:'installed'});
 assert.ok((await (await f.request('devices')).json()).devices[0].installed_at);
 await f.request('revoke',{childId:child,deviceId:f.devices[0].id});
 assert.deepEqual(await (await f.request('status')).json(),{status:'not_invited'},
  'Revoked installations must not suppress setup CTA');
 assert.equal((await f.request('mark-installed',{}, {token})).status,401);
});
test('Guardian setup state cannot be read with device tokens or anonymous calls',async()=>{
 const f=fixture();
 assert.equal((await f.request('status',null,{token:'a'.repeat(64)})).status,403);
 assert.equal((await f.request('status',null,{token:'invalid'})).status,403);
 assert.equal((await f.request('mark-installed',{}, {token:'f'.repeat(64)})).status,401);
});
test('Redeem is single-use, child may only read child/family events, and guardian can revoke',async()=>{
 const f=fixture();
 const invite=await (await f.request('create',{childId:child})).json();
 const code=invite.link.split('pair=')[1];
 const issued=await f.request('redeem',{token:code});
 assert.equal(issued.status,201);
 const session=(await issued.json()).session;
 assert.match(session,/^[a-f0-9]{64}$/);
 assert.equal((await f.request('redeem',{token:code})).status,410);
 const data=await f.request('child',null,{token:session});
 assert.equal(data.status,200);
 const view=await data.json();
 assert.deepEqual(view.child,{id:child,name:'Barn A',school:'fagerholt',grade:'3',group:'Rød'});
 assert.equal(view.activities.length,2);
 assert.ok(view.activities.every(x=>x.child_id===null||x.child_id===child));
 assert.ok(!JSON.stringify(view).includes('Privat søskenaktivitet'));
 assert.ok(!JSON.stringify(view).includes('family_id'));
 assert.equal((await f.request('devices')).status,200);
 const revoked=await f.request('revoke',{childId:child,deviceId:f.devices[0].id});
 assert.equal(revoked.status,200);
 assert.equal((await f.request('child',null,{token:session})).status,401);
 assert.equal(f.devices[0].secret_hash.length,64);
 assert.ok(new Date(f.devices[0].expires_at)-now()===DEVICE_VALID_MS);
});
test('Pair creation is denied without authenticated parent RLS visibility',async()=>{
 const f=fixture();
 assert.equal((await f.request('create',{childId:other})).status,403);
 assert.equal((await f.request('create',{childId:child},{token:''})).status,403);
 assert.equal(f.pairs.length,0);
});
test('Reject cross-origin posts and invalid, expired, or replayed QR before any session',async()=>{
 const f=fixture();
 assert.equal((await f.request('create',{childId:child},{origin:'https://malicious.example'})).status,403);
 assert.equal((await f.request('redeem',{token:'short'})).status,400);
 assert.equal(f.devices.length,0);
});
test('Migration denies anon/authenticated direct access and makes child sessions revocable',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261031150237_child_pairing_v1.sql',import.meta.url),'utf8');
 assert.match(sql,/alter table public\.child_pairings enable row level security/);
 assert.match(sql,/alter table public\.child_device_sessions enable row level security/);
 assert.match(sql,/revoke all on public\.child_device_sessions from public,anon,authenticated/);
 assert.match(sql,/foreign key \(child_id,family_id\)/);
 assert.match(sql,/revoked_at timestamptz/);
});

test('A child can revoke the exact current device session without a guardian JWT',async()=>{
 const f=fixture();
 const link=(await (await f.request('create',{childId:child})).json()).link;
 const token=link.split('pair=')[1];
 const issued=(await (await f.request('redeem',{token})).json()).session;
 assert.equal(f.devices.length,1);
 const revoked=await f.request('self-revoke',{}, {token:issued});
 assert.equal(revoked.status,200);
 assert.equal((await revoked.json()).revoked,true);
 assert.ok(f.devices[0].revoked_at);
 assert.equal((await f.request('child',null,{token:issued})).status,401);
 assert.equal((await f.request('self-revoke',{}, {token:issued})).status,401);
 assert.equal((await f.request('self-revoke',{}, {token:'bad'})).status,401);
 assert.ok(f.calls.filter(x=>x.path==='/auth/v1/user').length===1,
  'Only parent QR creation may require a guardian JWT');
});
test('Deployed migration version matches Supabase history and grants only server-side API access',()=>{
 const service=readFileSync(new URL('../supabase/migrations/20261031150326_child_pairing_service_access.sql',import.meta.url),'utf8');
 assert.match(service,/grant select, insert, update, delete\s+on table public\.child_pairings, public\.child_device_sessions\s+to service_role/);
 assert.doesNotMatch(service,/grant [^;]+ to (?:anon|authenticated)\s*;/i);
 assert.match(service,/child_pairings_child_family_idx/);
});

test('Guardian may issue a fresh QR after the previous code was redeemed and the device remains active',async()=>{
 const f=fixture();
 const first=await (await f.request('create',{childId:child})).json();
 assert.equal((await f.request('redeem',{token:first.link.split('pair=')[1]})).status,201);
 assert.equal(f.devices.length,1,'The first child device stays active');
 const second=await f.request('create',{childId:child});
 assert.equal(second.status,201);
 const newLink=(await second.json()).link;
 assert.notEqual(newLink,first.link,'New QR must have a fresh token');
 assert.equal(f.pairs.length,2,'Both QR records remain auditably distinct');
 assert.equal(f.devices.length,1,'Creating a new QR must not revoke the old device');
});

test('Supabase session_not_found 403 returns actionable 401 without leaking backend details',async()=>{
 const f=fixture({authStatus:403});
 const r=await f.request('create',{childId:child});
 assert.equal(r.status,401);
 const result=await r.json();
 assert.match(result.error,/logg inn på nytt/i);
 assert.doesNotMatch(JSON.stringify(result),/session_not_found|Bearer|sb_secret_/);
 assert.equal(f.pairs.length,0,'Invalid guardian session must not create a pairing');
});
test('Service-only activity read migration is recorded and does not broaden client RLS',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261031170017_child_access_read_family_activities.sql',import.meta.url),'utf8');
 assert.match(sql,/grant select on public\.family_activities to service_role/i);
 assert.doesNotMatch(sql,/grant\s+select[^;]+to\s+(?:anon|authenticated)/i);
});

async function childLogin(f){
 const invite=await (await f.request('create',{childId:child})).json();
 const redeemed=await f.request('redeem',{token:invite.link.split('pair=')[1]});
 assert.equal(redeemed.status,201);
 return (await redeemed.json()).session;
}
test('QR child updates only their own shared homework row and guardian can read it',async()=>{
 const f=fixture(),token=await childLogin(f);
 const write=await f.request('set-progress',{
  year:2026,week:45,taskKey,completed:true,childId:other,familyId:other
 },{token});
 assert.equal(write.status,200);
 assert.deepEqual(await write.json(),{key:taskKey,completed:true});
 assert.equal(f.progress.length,1);
 assert.equal(f.progress[0].child_id,child);
 assert.equal(f.progress[0].family_id,family);
 const read=await f.request('progress',null,{token});
 assert.equal(read.status,200);
 assert.deepEqual((await read.json()).progress,[{key:taskKey,completed:true}]);
 assert.ok(!JSON.stringify(await f.request('progress',null,{token})).includes('secret'));
 assert.ok(!f.calls.filter(c=>c.path==='/rest/v1/homework_progress')
  .some(c=>JSON.stringify(c.query||'').includes(other)));
 assert.ok(!f.calls.filter(c=>c.path==='/rest/v1/homework_progress')
  .some(c=>JSON.stringify(c.body||'').includes(other)));
 const undone=await f.request('set-progress',{year:2026,week:45,taskKey,completed:false},{token});
 assert.equal(undone.status,200);
 assert.equal(f.progress.length,1,'Upsert must update instead of duplicate');
 assert.equal(f.progress[0].completed,false);
});
test('Missing, malformed or revoked QR sessions cannot read or write shared progress',async()=>{
 const f=fixture(),token=await childLogin(f);
 const attempts=[
  f.request('set-progress',{year:2026,week:45,taskKey,completed:true},{token:''}),
  f.request('set-progress',{year:2026,week:45,taskKey:'bad',completed:true},{token}),
  f.request('set-progress',{year:2026,week:45,taskKey,completed:'true'},{token}),
  f.request('set-progress',{year:2026,week:1,taskKey,completed:true},{token}),
  f.request('set-progress',{year:2026,week:45,taskKey,completed:true},{token,
   origin:'https://other.example'})
 ];
 const responses=await Promise.all(attempts);
 assert.deepEqual(responses.map(x=>x.status),[401,400,400,400,403]);
 assert.equal(f.progress.length,0);
 assert.equal((await f.request('revoke',{childId:child,deviceId:f.devices[0].id})).status,200);
 assert.equal((await f.request('progress',null,{token})).status,401);
 assert.equal((await f.request('set-progress',{year:2026,week:45,taskKey,completed:true},{token})).status,401);
 assert.equal(f.progress.length,0);
});
test('Child progress queries and writes have one-child/family scoping, no bypass token sent to client',async()=>{
 const f=fixture(),token=await childLogin(f);
 await f.request('progress',null,{token});
 await f.request('set-progress',{year:2026,week:45,taskKey,completed:true},{token});
 const calls=f.calls.filter(c=>c.path==='/rest/v1/homework_progress');
 assert.ok(calls.length>=3);
 for(const call of calls){
  if(call.method==='GET'){
   assert.match(call.query,/family_id=eq\./);
   assert.match(call.query,/child_id=eq\./);
   assert.match(call.query,/school_year=eq\.2026/);
   assert.match(call.query,/school_week=eq\.45/);
  }
  assert.equal(call.headers?.apikey,env.SUPABASE_SERVICE_ROLE_KEY);
 }
 const json=JSON.stringify(await (await f.request('progress',null,{token})).json());
 assert.doesNotMatch(json,/family_id|child_id|sb_secret_|device|Authorization/);
});
test('Homework migration keeps parents RLS and grants only service role the required actions',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261031180805_child_homework_progress_sync.sql',import.meta.url),'utf8');
 assert.match(sql,/alter column updated_by drop not null/i);
 assert.match(sql,/updated_by_device uuid/i);
 assert.match(sql,/grant select, insert, update on public\.homework_progress to service_role/i);
 assert.match(sql,/d\.child_id = new\.child_id/i);
 assert.match(sql,/d\.family_id = new\.family_id/i);
 assert.match(sql,/d\.revoked_at is null/i);
 assert.match(sql,/d\.expires_at > now\(\)/i);
 assert.doesNotMatch(sql,/grant [^;]+ to (?:anon|authenticated)\s*;/i);
 assert.doesNotMatch(sql,/drop policy|disable row level security/i);
});

test('Server rejects fabricated keys and another school group before writing homework',async()=>{
 const f=fixture(),token=await childLogin(f);
 const fake=await f.request('set-progress',{year:2026,week:45,
  taskKey:'deadbeefdeadbeef',completed:true},{token});
 assert.equal(fake.status,403);
 const wrongGroup=await f.request('set-progress',{year:2026,week:45,
  taskKey:otherGroupKey,completed:true},{token});
 assert.equal(wrongGroup.status,403);
 const priorWeek=await f.request('set-progress',{year:2026,week:43,
  taskKey,completed:true},{token});
 assert.equal(priorWeek.status,400);
 assert.equal(f.progress.length,0);
 assert.equal(f.calls.filter(x=>x.path==='/rest/v1/homework_progress'&&x.method==='POST').length,0);
});
test('Server fails closed if authoritative school plan cannot be loaded',async()=>{
 const f=fixture({planError:true}),token=await childLogin(f);
 const attempt=await f.request('set-progress',{year:2026,week:45,
  taskKey,completed:true},{token});
 assert.equal(attempt.status,503);
 assert.equal(f.progress.length,0);
});

test("Shared packing checks use the child's real group, can be undone, and reject forged keys",async()=>{
 const f=fixture(),token=await childLogin(f);
 const forged=await f.request('set-packing',{year:2026,week:45,
  taskKey:'deadbeefdeadbeef',completed:true},{token});
 const otherGroup=await f.request('set-packing',{year:2026,week:45,
  taskKey:otherPackingKey,completed:true},{token});
 assert.deepEqual([forged.status,otherGroup.status],[403,403]);
 assert.equal(f.packing.length,0);
 const saved=await f.request('set-packing',{year:2026,week:45,
  taskKey:packingKey,completed:true},{token});
 assert.equal(saved.status,200);
 assert.equal(f.packing.length,1);assert.equal(f.packing[0].completed,true);
 const read=await f.request('packing',null,{token});
 assert.deepEqual((await read.json()).progress,[{key:packingKey,completed:true}]);
 const undone=await f.request('set-packing',{year:2026,week:45,
  taskKey:packingKey,completed:false},{token});
 assert.equal(undone.status,200);
 assert.equal(f.packing[0].completed,false);
 await f.request('revoke',{childId:child,deviceId:f.devices[0].id});
 assert.equal((await f.request('set-packing',{year:2026,week:45,
  taskKey:packingKey,completed:true},{token})).status,401);
});
test('Packing policy migration limits guardian access and device stamp checks family and child',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261031184318_packing_progress_sync.sql',import.meta.url),'utf8');
 assert.match(sql,/packing_progress enable row level security/i);
 assert.match(sql,/d\.child_id=new\.child_id/);
 assert.match(sql,/d\.family_id=new\.family_id/);
 assert.match(sql,/d\.revoked_at is null/);
 assert.match(sql,/parent_family_ids\(\)/);
 assert.match(sql,/grant select,insert,update on public\.packing_progress to service_role/i);
});

test('iPadOS handoff cookie is HttpOnly, short-lived, scoped, and revocation-safe',async()=>{
 const f=fixture(),invite=await (await f.request('create',{childId:child})).json();
 const issued=await f.request('redeem',{token:invite.link.split('pair=')[1]});
 assert.equal(issued.status,201);
 const {session}=await issued.json(),cookie=issued.headers.get('set-cookie');
 assert.match(cookie,/^__Secure-skoleuka-child-install=[a-f0-9]{64};/);
 for(const flag of ['HttpOnly','Secure','SameSite=Strict','Path=/api/child-access',
   'Max-Age='+INSTALL_TRANSFER_SECONDS])assert.ok(cookie.includes(flag),flag);
 assert.doesNotMatch(cookie,/sb_secret_/);
 assert.match(issued.headers.get('cache-control'),/no-store/);
 assert.equal((await f.request('restore-install',{})).status,401,
  'Other auth headers must not substitute for a transfer cookie');
 const copied=cookie.split(';')[0];
 const restored=await f.request('restore-install',{}, {token:'',cookie:copied});
 assert.equal(restored.status,200);
 assert.equal((await restored.json()).session,session);
 assert.match(restored.headers.get('set-cookie'),/Max-Age=0/);
 await f.request('revoke',{childId:child,deviceId:f.devices[0].id});
 const revoked=await f.request('restore-install',{}, {token:'',cookie:copied});
 assert.equal(revoked.status,401);
 assert.match(revoked.headers.get('set-cookie'),/Max-Age=0/);
});
test('iPadOS handoff rejects invalid cookies and cross-origin requests',async()=>{
 const f=fixture();
 for(const cookie of ['__Secure-skoleuka-child-install=short',
  '__Secure-skoleuka-child-install='+('b'.repeat(64))])
  assert.equal((await f.request('restore-install',{}, {token:'',cookie})).status,401);
 assert.equal((await f.request('restore-install',{}, {
  origin:'https://other.example',cookie:'__Secure-skoleuka-child-install='+('b'.repeat(64))
 })).status,403);
 assert.equal(f.devices.length,0);
});

test('Guardian preview returns a scoped, read-only snapshot without creating device sessions',async()=>{
 const f=fixture();
 f.progress.push({child_id:child,family_id:family,school_year:2026,school_week:45,task_key:taskKey,completed:true});
 f.packing.push({child_id:child,family_id:family,task_key:packingKey,completed:true});
 const response=await f.request('guardian-preview');
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.child.id,child);assert.equal(data.week,45);
 assert.deepEqual(data.progress,[{key:taskKey,completed:true}]);
 assert.deepEqual(data.packing,[{key:packingKey,completed:true}]);
 assert.ok(data.activities.every(x=>x.child_id===null||x.child_id===child));
 assert.equal(data.session,undefined);assert.equal(response.headers.get('set-cookie'),null);
 assert.ok(f.calls.every(c=>c.method==='GET'));assert.equal(f.devices.length,0);assert.equal(f.pairs.length,0);
 const denied=await f.request('guardian-preview',null,{token:'invalid'});
 assert.equal(denied.status,403);
 const write=await f.request('guardian-preview',{childId:child});
 assert.ok(write.status>=400);
});

test('Guardian preview rejects a child outside guardian RLS before reading private progress',async()=>{
 const f=fixture();
 const r=await f.handler(new Request('https://skoleuka.no/api/child-access?action=guardian-preview&childId='+other+'&year=2026&week=45',
  {headers:{Origin:'https://skoleuka.no',Authorization:'Bearer '+jwt}}));
 assert.equal(r.status,403);
 assert.ok(f.calls.every(c=>c.path==='/auth/v1/user'||c.path==='/rest/v1/children'));
 assert.equal(f.devices.length,0);
});

test('Companion sync derives reward keys and identity on server, rejects guardian and ignores client XP',async()=>{
 const f=fixture({companionEnabled:true});
 const created=await (await f.request('create',{childId:child})).json();
 const token=new URL(created.link).searchParams.get('pair');
 const redeemed=await (await f.request('redeem',{token})).json();
 const result=await f.request('companion-sync',{year:2026,week:45,enabled:true,childId:other,xp:999999,
  legacy:{xp:999999,figure:'pixel',name:'Robot',chosen:true,enabled:true,unlocked:['scarf','star','invalid']},homework:[otherGroupKey]},{token:redeemed.session});
 assert.equal(result.status,200);
 const rpc=f.calls.find(x=>x.path==='/rest/v1/rpc/sync_child_companion');
 assert.ok(rpc.body.p_homework.includes(taskKey));assert.ok(rpc.body.p_packing.includes(packingKey));
 assert.equal(rpc.body.p_legacy.figure,'pixel');assert.equal(rpc.body.p_legacy.name,'Robot');assert.equal(rpc.body.p_legacy.chosen,true);
 assert.deepEqual(rpc.body.p_legacy.unlocked,['scarf','star']);assert.equal(rpc.body.p_legacy.xp,undefined);
 assert.equal((await result.json()).companion.xp,0);
 assert.equal((await f.request('companion-sync',{year:2026,week:45,enabled:true})).status,401);
});

test('Quiz bonus validates source attempts, does not forward answers or accept guardian credentials',async()=>{
 const f=fixture({companionEnabled:true});
 const created=await (await f.request('create',{childId:child})).json();
 const token=new URL(created.link).searchParams.get('pair');
 const redeemed=await (await f.request('redeem',{token})).json();
 const quiz=quizMission(schoolPlan.vocabulary,'en');
 const payload={year:2026,week:45,bonus:'en',revision:quiz.revision,answers:['eple','vet ikke'],childId:other,xp:999999};
 assert.equal((await f.request('companion-bonus',payload)).status,401);
 assert.equal((await f.request('companion-bonus',{...payload,answers:['eple']},{token:redeemed.session})).status,400);
 assert.equal((await f.request('companion-bonus',{...payload,bonus:'finale'},{token:redeemed.session})).status,400);
 assert.equal(f.calls.filter(c=>c.path==='/rest/v1/rpc/claim_child_companion_bonus').length,0);
 const response=await f.request('companion-bonus',payload,{token:redeemed.session});
 assert.equal(response.status,200);assert.equal((await response.json()).companion.xp,10);
 assert.equal(f.calls.filter(c=>c.path==='/rest/v1/rpc/claim_child_companion_bonus').length,1);
});

test('Figure selection uses device identity, preserves XP and rejects invalid options',async()=>{
 const f=fixture({companionEnabled:true});
 const created=await (await f.request('create',{childId:child})).json();
 const token=new URL(created.link).searchParams.get('pair');
 const redeemed=await (await f.request('redeem',{token})).json();
 const payload={year:2026,week:45,figure:'pixel',childId:other,xp:999999};
 assert.equal((await f.request('companion-sync',payload)).status,401);
 assert.equal((await f.request('companion-sync',{...payload,figure:'bad'},{token:redeemed.session})).status,400);
 const result=await f.request('companion-sync',payload,{token:redeemed.session});
 assert.equal(result.status,200);assert.equal((await result.json()).companion.xp,125);
 assert.equal(f.calls.filter(c=>c.path==='/rest/v1/rpc/set_child_companion_figure').length,1);
});

test('First avatar selection is device scoped and uses dedicated atomic RPC',async()=>{
 const f=fixture({companionEnabled:true});
 const created=await (await f.request('create',{childId:child})).json();
 const token=new URL(created.link).searchParams.get('pair');
 const redeemed=await (await f.request('redeem',{token})).json();
 const input={year:2026,week:45,figure:'pixel',onboard:true,childId:other,xp:999999};
 assert.equal((await f.request('companion-sync',input)).status,401);
 assert.equal((await f.request('companion-sync',{...input,figure:'unknown'},{token:redeemed.session})).status,400);
 const response=await f.request('companion-sync',input,{token:redeemed.session});
 assert.equal(response.status,200);assert.equal((await response.json()).companion.figure,'pixel');
 assert.equal(f.calls.filter(c=>c.path==='/rest/v1/rpc/onboard_child_companion').length,1);
});

test('Custom avatar name is normalized and sent only to authenticated onboarding RPC',async()=>{
 const f=fixture({companionEnabled:true});const created=await (await f.request('create',{childId:child})).json();const token=new URL(created.link).searchParams.get('pair');const redeemed=await (await f.request('redeem',{token})).json();
 const input={year:2026,week:45,figure:'pixel',onboard:true,name:'  Måne  '};
 assert.equal((await f.request('companion-sync',{...input,name:'a'.repeat(33)},{token:redeemed.session})).status,400);
 assert.equal((await f.request('companion-sync',input,{token:redeemed.session})).status,200);
 assert.equal(f.calls.find(c=>c.path==='/rest/v1/rpc/onboard_named_child_companion').body.p_name,'Måne');
});

test('Friday finale requires every scoped checklist item, independent of client claims',async()=>{
 const f=fixture({companionEnabled:true,clock:()=>new Date('2026-11-06T10:00:00Z')});
 const created=await (await f.request('create',{childId:child})).json();
 const token=new URL(created.link).searchParams.get('pair');
 const redeemed=await (await f.request('redeem',{token})).json();
 const input={year:2026,week:45,bonus:'finale',completed:true,homework:[],packing:[]};
 const auth={token:redeemed.session};
 assert.equal((await f.request('companion-bonus',input,auth)).status,400);
 f.progress.push({child_id:child,family_id:family,school_year:2026,school_week:45,task_key:taskKey,completed:true});
 assert.equal((await f.request('companion-bonus',input,auth)).status,400);
 f.packing.push({child_id:child,family_id:family,school_year:2026,school_week:45,task_key:packingKey,completed:true});
 assert.equal((await f.request('companion-bonus',input,auth)).status,200);
 assert.equal(f.calls.filter(c=>c.path==='/rest/v1/rpc/claim_completed_child_finale').length,1);
 f.progress[0].completed=false;
 assert.equal((await f.request('companion-bonus',input,auth)).status,400);
});

test('Room claim ignores client year and scope; guardians only read, locked items rejected',async()=>{
 const clock=()=>new Date('2026-12-04T15:00:00Z');
 const f=fixture({clock,roomPlan:{...schoolPlan,week:49,status:'ok',parsedFromPdf:true}});
 const created=await (await f.request('create',{childId:child})).json();
 const redeemed=await (await f.request('redeem',{token:created.link.split('pair=')[1]})).json();
 // Existing redemption returns a device token; derive from deterministic fixture if transfer cookie is used.
 const token=redeemed.token||redeemed.deviceToken||String(2).padStart(64,'a');
 const preview=await f.request('guardian-room-preview');
 assert.equal(preview.status,200);
 assert.equal((await preview.json()).week,49);
 assert.equal((await f.request('room-claim',{})).status,401);
 const response=await f.request('room-claim',{year:2027,week:1,homework:[],packing:[],verifiedEmpty:true,childId:other},{token});
 assert.equal(response.status,200);
 const call=f.calls.find(x=>x.path==='/rest/v1/rpc/claim_child_room_week');
 assert.equal(call.body.p_child,child);assert.equal(call.body.p_family,family);assert.equal(call.body.p_year,2026);assert.equal(call.body.p_week,49);
 assert.equal(call.body.p_homework.length,1);assert.equal(call.body.p_packing.length,1);assert.equal(call.body.p_verified_empty,false);
 assert.equal((await f.request('room-equip',{item:'2026-w49-b',equipped:true},{token})).status,403);
 assert.equal((await f.request('room-equip',{item:'legacy-scarf',equipped:true},{token})).status,200);
});
test('Missing school source cannot mint zero-task room rewards',async()=>{
 const f=fixture({clock:()=>new Date('2026-12-01T12:00:00Z'),planError:true});
 const created=await (await f.request('create',{childId:child})).json();
 const redeemed=await (await f.request('redeem',{token:created.link.split('pair=')[1]})).json();
 const token=redeemed.token||redeemed.deviceToken||String(2).padStart(64,'a');
 assert.equal((await f.request('room-claim',{verifiedEmpty:true},{token})).status,409);
 assert.equal(f.calls.some(x=>x.path==='/rest/v1/rpc/claim_child_room_week'),false);
});
