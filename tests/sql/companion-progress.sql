\set ON_ERROR_STOP on
-- Disposable database only. Relevant base-schema constraints reproduced from Skoleuka.
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.children (id uuid primary key,family_id uuid not null,unique(id,family_id));
create table public.child_device_sessions (
 id uuid primary key,child_id uuid not null,family_id uuid not null,revoked_at timestamptz,expires_at timestamptz not null,
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade
);
create table public.homework_progress (
 child_id uuid not null,family_id uuid not null,school_year int not null,school_week int not null,task_key text not null,completed boolean not null,
 primary key(child_id,school_year,school_week,task_key),
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade
);
create table public.packing_progress (like public.homework_progress including all);
alter table public.packing_progress add foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade;
grant usage on schema public to service_role;
grant select on public.child_device_sessions,public.homework_progress,public.packing_progress to service_role;
\ir ../../supabase/migrations/20261130092234_child_companion_progress_v1.sql
\ir ../../supabase/migrations/20261130102351_child_companion_bonus_v1.sql
\ir ../../supabase/migrations/20261130110707_child_companion_characters_v1.sql
\ir ../../supabase/migrations/20261130110710_child_companion_onboarding_v1.sql
\ir ../../supabase/companion_name_finale_v1.sql
 grant update on public.homework_progress,public.packing_progress to service_role;
insert into public.children values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010');
insert into public.child_device_sessions values
 ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',null,now()+interval '1 day'),
 ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',null,now()+interval '1 day'),
 ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',now(),now()+interval '1 day');
insert into public.homework_progress values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',2026,49,'aaaaaaaaaaaaaaaa',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',2026,49,'bbbbbbbbbbbbbbbb',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',2026,49,'cccccccccccccccc',false),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010',2026,49,'dddddddddddddddd',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',2026,49,'eeeeeeeeeeeeeeee',true);
insert into public.packing_progress values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',2026,49,'aaaaaaaaaaaaaaaa',true);
do $$
begin
 if has_table_privilege('authenticated','public.child_companion_profiles','SELECT')
 or has_table_privilege('anon','public.child_reward_events','SELECT')
 or has_function_privilege('authenticated','public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb)','EXECUTE')
 or has_function_privilege('anon','public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb)','EXECUTE')
 then raise exception 'Unexpected direct client grant';end if;
end;$$;
set role service_role;
do $$
declare
 c uuid:='00000000-0000-4000-8000-000000000001';
 sibling uuid:='00000000-0000-4000-8000-000000000002';
 f uuid:='00000000-0000-4000-8000-000000000010';
 d1 uuid:='00000000-0000-4000-8000-000000000003';
 d2 uuid:='00000000-0000-4000-8000-000000000004';
 revoked uuid:='00000000-0000-4000-8000-000000000005';
 h text[]:=array['aaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbb','cccccccccccccccc','dddddddddddddddd'];
 b text[]:=array['aaaaaaaaaaaaaaaa'];
 result jsonb;
begin
 result:=public.sync_child_companion(c,f,d1,2026,49,h,b,true,null,'{"xp":999999}');
 if (result->>'xp')::int<>12 or not (result->'unlocked' ? 'leaf') or result->'unlocked' ? 'star' then
  raise exception 'Incorrect awards %',result;
 end if;
 result:=public.sync_child_companion(c,f,d2,2026,49,h,b,null,'leaf','{}');
 if (result->>'xp')::int<>12 or result->>'accessory'<>'leaf' then raise exception 'Replay or accessory failure';end if;
 if (select count(*) from public.child_reward_events where child_id=c)<>3 then raise exception 'Incorrect ledger count';end if;
 begin
  perform public.sync_child_companion(sibling,f,d1,2026,49,h,b,true,null,'{}');
  raise exception 'cross-child unexpectedly accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
 begin
  perform public.sync_child_companion(c,f,revoked,2026,49,h,b,true,null,'{}');
  raise exception 'revoked unexpectedly accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
 begin
  perform public.sync_child_companion(c,f,d2,2026,49,h,b,null,'star','{}');
  raise exception 'locked accessory unexpectedly accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
end;$$;
reset role;
update public.homework_progress set completed=false where child_id='00000000-0000-4000-8000-000000000001' and task_key='aaaaaaaaaaaaaaaa';
set role service_role;
do $$
declare result jsonb;
begin
 result:=public.sync_child_companion('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000003',2026,49,array['aaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbb'],array['aaaaaaaaaaaaaaaa'],null,null,'{}');
 if (result->>'xp')::int<>12 then raise exception 'Undo removed earned XP';end if;
end;$$;
reset role;
do $$ begin
 if has_function_privilege('authenticated','public.claim_child_companion_bonus(uuid,uuid,uuid,integer,integer,text)','EXECUTE')
 or has_function_privilege('anon','public.claim_child_companion_bonus(uuid,uuid,uuid,integer,integer,text)','EXECUTE')
 then raise exception 'Unexpected bonus client grant'; end if;
end;$$;
set role service_role;
do $$
declare
 c uuid:='00000000-0000-4000-8000-000000000001';
 sibling uuid:='00000000-0000-4000-8000-000000000002';
 f uuid:='00000000-0000-4000-8000-000000000010';
 d1 uuid:='00000000-0000-4000-8000-000000000003';
 d2 uuid:='00000000-0000-4000-8000-000000000004';
 revoked uuid:='00000000-0000-4000-8000-000000000005';
 y int:=extract(isoyear from now() at time zone 'Europe/Oslo');
 w int:=extract(week from now() at time zone 'Europe/Oslo');
 result jsonb;
begin
 result:=public.claim_child_companion_bonus(c,f,d1,y,w,'en');
 if (result->>'xp')::int<>22 then raise exception 'Quiz bonus incorrect %',result;end if;
 result:=public.claim_child_companion_bonus(c,f,d2,y,w,'en');
 if (result->>'xp')::int<>22 then raise exception 'Duplicate quiz XP';end if;
 result:=public.claim_child_companion_bonus(c,f,d2,y,w,'nb');
 if (result->>'xp')::int<>32 then raise exception 'Second language not independent';end if;
 result:=public.sync_child_companion(c,f,d1,2026,49,array['aaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbb'],array['aaaaaaaaaaaaaaaa'],null,null,'{}');
 if (result->>'xp')::int<>32 or result->'unlocked' ? 'star' then raise exception 'Quiz altered ordinary reconciliation';end if;
 if extract(isodow from now() at time zone 'Europe/Oslo')>=5 then
  result:=public.claim_child_companion_bonus(c,f,d1,y,w,'finale');
  if (result->>'xp')::int<>47 then raise exception 'Finale award failed';end if;
  result:=public.claim_child_companion_bonus(c,f,d2,y,w,'finale');
  if (result->>'xp')::int<>47 then raise exception 'Duplicate finale';end if;
 else
  begin
   perform public.claim_child_companion_bonus(c,f,d1,y,w,'finale');
   raise exception 'Early finale accepted' using errcode='P9999';
  exception when sqlstate 'P0001' then null;end;
 end if;
 begin
  perform public.claim_child_companion_bonus(c,f,revoked,y,w,'en');
  raise exception 'Revoked accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
 begin
  perform public.claim_child_companion_bonus(sibling,f,d1,y,w,'en');
  raise exception 'Cross-child accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
end;$$;
reset role;
do $$ begin
 if has_function_privilege('authenticated','public.set_child_companion_figure(uuid,uuid,uuid,text)','EXECUTE')
 or has_function_privilege('anon','public.set_child_companion_figure(uuid,uuid,uuid,text)','EXECUTE') then raise exception 'Unexpected figure grant';end if;
end;$$;
set role service_role;
do $$
declare c uuid:='00000000-0000-4000-8000-000000000001';
 f uuid:='00000000-0000-4000-8000-000000000010';
 d uuid:='00000000-0000-4000-8000-000000000003';
 other uuid:='00000000-0000-4000-8000-000000000002';
 old_xp bigint;result jsonb;choice text;
begin
 select xp into old_xp from public.child_companion_profiles where child_id=c;
 foreach choice in array array['luna','flamme','pixel','birk'] loop
  result:=public.set_child_companion_figure(c,f,d,choice);
  if result->>'figure'<>choice or (result->>'xp')::bigint<>old_xp or result->>'accessory'<>'leaf'
   or not (result->'unlocked' ? 'leaf') then raise exception 'Figure lost progression';end if;
 end loop;
 begin
  perform public.set_child_companion_figure(c,f,d,'invalid');
  raise exception 'Invalid figure accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
 begin
  perform public.set_child_companion_figure(other,f,d,'pixel');
  raise exception 'Cross-child accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
end;$$;
reset role;
insert into public.child_device_sessions values
 ('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010',null,now()+interval '1 day');
do $$ begin
 if has_function_privilege('anon','public.onboard_child_companion(uuid,uuid,uuid,text)','EXECUTE') or has_function_privilege('authenticated','public.onboard_child_companion(uuid,uuid,uuid,text)','EXECUTE') then raise exception 'Unexpected onboarding grant';end if;
end;$$;
set role service_role;
do $$
declare c uuid:='00000000-0000-4000-8000-000000000002';
 f uuid:='00000000-0000-4000-8000-000000000010';
 d uuid:='00000000-0000-4000-8000-000000000006';
 wrong uuid:='00000000-0000-4000-8000-000000000003';
 result jsonb;
begin
 begin
  perform public.onboard_child_companion(c,f,wrong,'pixel');
  raise exception 'Cross-child accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
 result:=public.onboard_named_child_companion(c,f,d,'luna','Måne');
 if result->>'name'<>'Måne' then raise exception 'Name not persisted';end if;
 if result->>'figure'<>'luna' or not (result->>'enabled')::boolean then raise exception 'Onboarding failed';end if;
 result:=public.onboard_named_child_companion(c,f,d,'pixel','Other');
 if result->>'name'<>'Måne' then raise exception 'Replay replaced name';end if;
 begin
 perform public.claim_completed_child_finale(c,f,d,2026,49,array['aaaaaaaaaaaaaaaa'],array[]::text[]);
 raise exception 'Incomplete finale accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
 if result->>'figure'<>'luna' or (result->>'xp')::int<>0 then raise exception 'Onboarding replay changed saved figure';end if;
end;$$;
reset role;
\ir ../../supabase/child_room_rewards_v1.sql
do $$begin
 if has_table_privilege('anon','public.child_room_items','SELECT') or has_table_privilege('authenticated','public.child_room_items','UPDATE') or has_function_privilege('authenticated','public.claim_child_room_rewards(uuid,uuid,uuid,integer,integer,text[],text[],boolean)','EXECUTE') or has_function_privilege('anon','public.equip_child_room_item(uuid,uuid,uuid,text,boolean)','EXECUTE') then raise exception 'Unexpected room grant';end if;
 if (select count(*) from public.room_reward_catalog where school_year is not null)<>104 then raise exception 'Invalid catalogue';end if;
end;$$;
set role service_role;
do $$
declare c uuid:='00000000-0000-4000-8000-000000000001'; other uuid:='00000000-0000-4000-8000-000000000002'; f uuid:='00000000-0000-4000-8000-000000000010'; d uuid:='00000000-0000-4000-8000-000000000003'; result jsonb; xp_before bigint;
begin
 select xp into xp_before from public.child_companion_profiles where child_id=c;
 update public.homework_progress set completed=true where child_id=c and task_key='aaaaaaaaaaaaaaaa';
 update public.homework_progress set completed=false where child_id=c and task_key='cccccccccccccccc';
 result:=public.claim_child_room_rewards(c,f,d,2026,49,array['aaaaaaaaaaaaaaaa','cccccccccccccccc','aaaaaaaaaaaaaaaa'],array[]::text[],false);
 if (result->>'done')::int<>1 or (result->>'total')::int<>2 or not exists(select 1 from public.child_room_items where child_id=c and item_id='2026-w49-a') or exists(select 1 from public.child_room_items where child_id=c and item_id='2026-w49-b') then raise exception 'Half reward incorrect';end if;
 update public.homework_progress set completed=true where child_id=c and task_key='cccccccccccccccc';
 perform public.claim_child_room_rewards(c,f,d,2026,49,array['aaaaaaaaaaaaaaaa','cccccccccccccccc'],array[]::text[],false);
 perform public.claim_child_room_rewards(c,f,d,2026,49,array['aaaaaaaaaaaaaaaa','cccccccccccccccc'],array[]::text[],false);
 if (select count(*) from public.child_room_items where child_id=c and item_id like '2026-w49-%')<>2 then raise exception 'Claim not idempotent';end if;
 perform public.equip_child_room_item(c,f,d,'2026-w49-a',true);
 perform public.equip_child_room_item(c,f,d,'2026-w49-a',false);
 if exists(select 1 from public.child_room_items where child_id=c and item_id='2026-w49-a' and equipped) then raise exception 'Unequip failed';end if;
 begin perform public.claim_child_room_rewards(other,f,d,2026,49,array[]::text[],array[]::text[],true);raise exception 'Cross child' using errcode='P9999';exception when sqlstate 'P0001' then null;end;
 begin perform public.claim_child_room_rewards(c,f,d,2026,50,array[]::text[],array[]::text[],false);raise exception 'Unverified zero' using errcode='P9999';exception when sqlstate 'P0001' then null;end;
 begin perform public.equip_child_room_item(c,f,d,'2026-w50-a',true);raise exception 'Unearned item' using errcode='P9999';exception when sqlstate 'P0001' then null;end;
 perform public.claim_child_room_rewards(c,f,d,2026,50,array[]::text[],array[]::text[],true);
 if (select count(*) from public.child_room_items where child_id=c and item_id like '2026-w50-%')<>2 then raise exception 'Holiday reward incorrect';end if;
 if (select xp from public.child_companion_profiles where child_id=c)<>xp_before then raise exception 'Room changed XP';end if;
end;$$;
reset role;
\ir ../../supabase/child_room_return_v1.sql
do $$begin
 if has_table_privilege('anon','public.child_room_returns','SELECT') or has_function_privilege('authenticated','public.claim_child_room_week(uuid,uuid,uuid,integer,integer,text[],text[],boolean)','EXECUTE') then raise exception 'Unexpected return grant';end if;
end;$$;
set role service_role;
do $$
declare c uuid:='00000000-0000-4000-8000-000000000001'; f uuid:='00000000-0000-4000-8000-000000000010'; d uuid:='00000000-0000-4000-8000-000000000003'; result jsonb;
begin
 result:=public.claim_child_room_week(c,f,d,2026,52,array[]::text[],array[]::text[],true);
 if result->>'return_item'<>'2026-w51-a' then raise exception 'Wrong return item %',result;end if;
 result:=public.claim_child_room_week(c,f,d,2026,52,array[]::text[],array[]::text[],true);
 if result->>'return_item' is not null or (select count(*) from public.child_room_returns where child_id=c)<>1 then raise exception 'Return replay';end if;
 if (select count(*) from public.child_room_items where child_id=c and item_id like '2026-w52-%')<>2 then raise exception 'Ordinary rewards lost';end if;
end;$$;
reset role;
\ir ../../supabase/child_room_layout_v2.sql
do $$begin
 if has_table_privilege('anon','public.child_room_layouts','SELECT') or has_table_privilege('authenticated','public.child_room_layouts','UPDATE') or has_function_privilege('authenticated','public.save_child_room_layout(uuid,uuid,uuid,text,integer,jsonb)','EXECUTE') then raise exception 'Unexpected layout grant';end if;
end;$$;
set role service_role;
do $$
declare c uuid:='00000000-0000-4000-8000-000000000001'; f uuid:='00000000-0000-4000-8000-000000000010'; d uuid:='00000000-0000-4000-8000-000000000003'; other uuid:='00000000-0000-4000-8000-000000000002'; result jsonb;
 objects jsonb:='[{"id":"2026-w49-a","x":20,"y":30,"size":100,"z":1},{"id":"2026-w49-b","x":70,"y":70,"size":100,"z":2}]';
begin
 result:=public.save_child_room_layout(c,f,d,'birk',0,objects);
 if (result->>'revision')::int<>1 then raise exception 'Revision wrong';end if;
 perform public.save_child_room_layout(c,f,d,'luna',0,'[]');
 if (select l.objects from public.child_room_layouts l where l.child_id=c and l.theme='birk')<>objects then raise exception 'Theme layout changed';end if;
 begin perform public.save_child_room_layout(c,f,d,'birk',0,'[]');raise exception 'Stale revision accepted' using errcode='P9999';exception when sqlstate 'P0001' then null;end;
 begin perform public.save_child_room_layout(other,f,d,'birk',0,'[]');raise exception 'Cross child layout' using errcode='P9999';exception when sqlstate 'P0001' then null;end;
 begin perform public.save_child_room_layout(c,f,d,'birk',1,'[{"id":"not-owned","x":50,"y":50,"size":100,"z":1}]');raise exception 'Unowned layout object' using errcode='P9999';exception when sqlstate 'P0001' then null;end;
 begin perform public.save_child_room_layout(c,f,d,'birk',1,'[{"id":"2026-w49-a","x":999,"y":50,"size":100,"z":1}]');raise exception 'Unbounded layout' using errcode='P9999';exception when sqlstate 'P0001' then null;end;
end;$$;
reset role;
-- P0 progress preservation: production checklist writes carry a verified device.
alter table public.homework_progress add column updated_by_device uuid;
alter table public.packing_progress add column updated_by_device uuid;
grant insert on public.homework_progress,public.packing_progress to service_role;
\ir ../../supabase/companion_progress_preservation_v1.sql
insert into public.children values ('00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000010');
insert into public.child_device_sessions values
 ('00000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000010',null,now()+interval '1 day'),
 ('00000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000010',null,now()+interval '1 day');
set role service_role;
do $$
declare c uuid:='00000000-0000-4000-8000-000000000007'; f uuid:='00000000-0000-4000-8000-000000000010'; d uuid:='00000000-0000-4000-8000-000000000008'; d2 uuid:='00000000-0000-4000-8000-000000000009'; result jsonb;
begin
 result:=public.sync_child_companion(c,f,d,2026,49,array[]::text[],array[]::text[],null,null,'{"enabled":true,"chosen":true,"figure":"pixel","name":"Robot","unlocked":["scarf","leaf"],"xp":99999}');
 if result->>'figure'<>'pixel' or (result->>'xp')::int<>0 or (select name from public.child_companion_profiles where child_id=c)<>'Robot' then raise exception 'Legacy choice lost or forged XP accepted';end if;
 insert into public.homework_progress(child_id,family_id,school_year,school_week,task_key,completed,updated_by_device) values(c,f,2026,49,'ffffffffffffffff',true,d);
 insert into public.packing_progress(child_id,family_id,school_year,school_week,task_key,completed,updated_by_device) values(c,f,2026,49,'ffffffffffffffff',true,d);
 update public.homework_progress set completed=false where child_id=c;
 update public.homework_progress set completed=true,updated_by_device=d2 where child_id=c;
 result:=public.sync_child_companion(c,f,d2,2026,50,array[]::text[],array[]::text[],null,null,'{"enabled":true,"figure":"birk"}');
 if (result->>'xp')::int<>7 or result->>'figure'<>'pixel' or not (result->'unlocked' ? 'leaf') then raise exception 'Week change or other device lost progression %',result;end if;
 if (select count(*) from public.child_reward_events where child_id=c)<>2 then raise exception 'Reward replay or missing atomic reward';end if;
 begin
  update public.child_companion_profiles set xp=0 where child_id=c;
  raise exception 'Progress decrease accepted' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
end;$$;
reset role;
delete from public.children where id='00000000-0000-4000-8000-000000000007';
delete from public.children where id='00000000-0000-4000-8000-000000000002';
delete from public.children where id='00000000-0000-4000-8000-000000000001';
do $$begin
 if exists(select 1 from public.child_reward_events) or exists(select 1 from public.child_companion_profiles) then raise exception 'Deletion cascade failed';end if;
end;$$;

do $$begin if exists(select 1 from public.child_room_layouts) then raise exception 'Layout deletion cascade failed';end if;end;$$;

do $$begin if exists(select 1 from public.child_room_items) then raise exception 'Room deletion cascade failed';end if;end;$$;

do $$begin if exists(select 1 from public.child_room_returns) then raise exception 'Return cascade failed';end if;end;$$;

-- Homework schedules: isolated RLS tests with a fixture for the established
-- production private.parent_family_ids() membership helper.
create schema if not exists private;
create function private.parent_family_ids() returns setof uuid language sql stable as $$
 select nullif(current_setting('test.family_id',true),'')::uuid
 where nullif(current_setting('test.family_id',true),'') is not null
$$;
grant usage on schema private to authenticated;
grant execute on function private.parent_family_ids() to authenticated;
\ir ../../supabase/family_homework_schedule_v1.sql
insert into public.children values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000020');
do $$begin
 if has_table_privilege('anon','public.family_homework_schedule','SELECT') or has_table_privilege('service_role','public.family_homework_schedule','INSERT') then raise exception 'Incorrect schedule grants';end if;
end;$$;
set role authenticated;
select set_config('test.family_id','00000000-0000-4000-8000-000000000010',false);
insert into public.family_homework_schedule values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',2026,49,'{"aaaaaaaaaaaaaaaa":1}');
do $$begin
 begin
  insert into public.family_homework_schedule values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000020',2026,49,'{}');
  raise exception 'Cross-family insert allowed';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.family_homework_schedule values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010',2026,49,'{}');
  raise exception 'Mismatched child family accepted';
 exception when foreign_key_violation then null;end;
 begin
  update public.family_homework_schedule set assignments='{"bad":5}';
  raise exception 'Invalid assignment accepted';
 exception when check_violation then null;end;
end;$$;
update public.family_homework_schedule set assignments='{"aaaaaaaaaaaaaaaa":2}';
select set_config('test.family_id','00000000-0000-4000-8000-000000000020',false);
do $$begin
 if exists(select 1 from public.family_homework_schedule) then raise exception 'Cross-family read allowed';end if;
 update public.family_homework_schedule set assignments='{}';
 if found then raise exception 'Cross-family update allowed';end if;
 delete from public.family_homework_schedule;
 if found then raise exception 'Cross-family delete allowed';end if;
end;$$;
reset role;
set role service_role;
do $$begin
 if (select assignments->>'aaaaaaaaaaaaaaaa' from public.family_homework_schedule limit 1)<>'2' then raise exception 'Schedule read or update failed';end if;
end;$$;
reset role;
delete from public.children where id='00000000-0000-4000-8000-000000000001';
do $$begin if exists(select 1 from public.family_homework_schedule) then raise exception 'Schedule deletion cascade failed';end if;end;$$;

-- QA 3.1: release contract against actual feature SQL in disposable Postgres.
-- The minimal earlier fixture deliberately omitted the base RLS and auth/storage
-- schemas; recreate only the base contract necessary for this isolated test.
create table public.families(id uuid primary key);
create schema auth;
create table auth.users(id uuid primary key);
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(name text,bucket_id text,created_at timestamptz);
grant usage on schema storage to service_role;
grant select on storage.buckets to service_role;
\ir ../../supabase/family_scan_plans_v1.sql
alter table public.child_device_sessions enable row level security;
alter table public.homework_progress enable row level security;
alter table public.packing_progress enable row level security;
grant select on public.homework_progress,public.packing_progress to authenticated;
\ir ../../supabase/qa_release_schema_v1.sql
set role service_role;
do $$declare r jsonb; begin
 r:=public.qa_release_schema_v1();
 if (select count(*) from jsonb_each(r->'checks'))<>20 or exists(select 1 from jsonb_each(r->'checks') where value<>'true'::jsonb) then raise exception 'Release contract failed: %',r;end if;
end;$$;
reset role;
begin;
alter table public.homework_progress disable trigger award_verified_child_checklist;
set role service_role;
do $$begin if public.qa_release_schema_v1()->'checks'->>'trigger:homework_progress.award_verified_child_checklist'<>'false' then raise exception 'Disabled trigger not detected';end if;end;$$;
reset role;
rollback;
do $$begin if has_function_privilege('authenticated','public.qa_release_schema_v1()','EXECUTE') or has_function_privilege('anon','public.qa_release_schema_v1()','EXECUTE') then raise exception 'Unauthorized schema RPC access';end if;end;$$;

-- 5.2: the weekly claim is permanent, unique and service-only.
\ir ../../supabase/weekly_expedition_content_v1.sql
set role service_role;
insert into public.weekly_expedition_content(year,week) values(2026,50);
insert into public.weekly_expedition_content(year,week) values(2026,50) on conflict(year,week) do nothing;
do $$begin
 if (select count(*) from public.weekly_expedition_content)<>1 then raise exception 'Weekly claim not unique';end if;
 begin
  update public.weekly_expedition_content set status='generated' where year=2026 and week=50;
  raise exception 'Incomplete publication allowed';
 exception when check_violation then null;end;
end;$$;
update public.weekly_expedition_content set status='generated',content='{"title":"Test"}',published_at=now() where year=2026 and week=50;
reset role;
do $$begin
 if has_table_privilege('anon','public.weekly_expedition_content','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','public.weekly_expedition_content','SELECT,INSERT,UPDATE,DELETE') then raise exception 'Public direct weekly table access';end if;
 if not (select relrowsecurity from pg_class where oid='public.weekly_expedition_content'::regclass) then raise exception 'Weekly RLS disabled';end if;
 if not exists(select 1 from storage.buckets where id='weekly-expedition-scenes' and not public and file_size_limit=2000000) then raise exception 'Weekly private bucket absent';end if;
end;$$;

set role service_role;
do $$begin if public.qa_weekly_expedition_v1() is distinct from true then raise exception 'Weekly expedition release gate failed';end if;end;$$;
reset role;

-- 5.2.1 additive operational diagnostics and bounded retry.
insert into public.weekly_expedition_content(year,week,status) values(2026,51,'failed');
\ir ../../supabase/weekly_expedition_content_v2.sql
set role service_role;
do $weekly_v2_test$begin
 if public.qa_weekly_expedition_v2() is distinct from true then raise exception 'Weekly v2 release gate failed';end if;
 if not exists(select 1 from public.weekly_expedition_content where year=2026 and week=51 and text_status='failed' and attempts->0->>'kind'='legacy') then raise exception 'Legacy failure not retained';end if;
 update public.weekly_expedition_content set attempt_count=2,status='generating' where year=2026 and week=51 and attempt_count=1 and status='failed';
 if not found then raise exception 'Retry not claimed';end if;
 update public.weekly_expedition_content set attempt_count=2,status='generating' where year=2026 and week=51 and attempt_count=1 and status='failed';
 if found then raise exception 'Duplicate retry';end if;
 begin
  update public.weekly_expedition_content set attempt_count=3 where year=2026 and week=51;
  raise exception 'Retry limit not enforced';
 exception when check_violation then null;end;
end;$weekly_v2_test$;
reset role;

-- 5.2.2: single extra image repair is restricted to 2026-W51.
\ir ../../supabase/weekly_expedition_content_v3.sql
set role service_role;
do $weekly_v3_test$begin
 if public.qa_weekly_expedition_v3() is distinct from true then raise exception 'Weekly v3 release gate failed';end if;
 update public.weekly_expedition_content set status='generated',text_status='generated',image_status='failed',content='{"title":"Retained"}',published_at=now() where year=2026 and week=51;
 update public.weekly_expedition_content set manual_image_retry_count=1,image_status='generating' where year=2026 and week=51 and manual_image_retry_count=0 and image_status='failed';
 if not found then raise exception 'Repair claim missing';end if;
 update public.weekly_expedition_content set manual_image_retry_count=1 where year=2026 and week=51 and manual_image_retry_count=0;
 if found then raise exception 'Duplicate image repair';end if;
 begin
  update public.weekly_expedition_content set manual_image_retry_count=2 where year=2026 and week=51;
  raise exception 'Image repair budget not enforced';
 exception when check_violation then null;end;
 begin
  update public.weekly_expedition_content set manual_image_retry_count=1 where year=2026 and week=50;
  raise exception 'Unapproved repair scope';
 exception when check_violation then null;end;
 if not exists(select 1 from public.weekly_expedition_content where year=2026 and week=51 and content->>'title'='Retained' and attempt_count=2) then raise exception 'Existing story changed';end if;
end;$weekly_v3_test$;
reset role;
