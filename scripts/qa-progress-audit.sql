-- QA 3.0: read-only aggregate production audit. No child identifiers or mutations.
-- Execute in a trusted SQL console; nonzero failures block acceptance.
select
 (select count(*) from public.child_companion_profiles) as companion_profiles,
 (select count(*) from public.child_companion_profiles p left join
  (select child_id,family_id,sum(xp) xp from public.child_reward_events group by 1,2) e
  using(child_id,family_id) where p.xp<>coalesce(e.xp,0)) as xp_ledger_mismatches,
 (select count(*) from (values
  ('child_companion_profiles','guard_child_companion_progress'),
  ('homework_progress','award_verified_child_checklist'),
  ('packing_progress','award_verified_child_checklist')
 ) expected(tab,trig) where exists(
  select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid
  where c.relnamespace='public'::regnamespace and c.relname=expected.tab
  and t.tgname=expected.trig and not t.tgisinternal and t.tgenabled in ('O','A')
 )) as active_progress_triggers,
 (select count(*) from pg_class c where c.relnamespace='public'::regnamespace
  and c.relname in ('child_companion_profiles','child_reward_events','homework_progress','packing_progress','family_scan_plans','child_device_sessions')
  and c.relrowsecurity) as protected_tables,
 has_function_privilege('anon','public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb)','EXECUTE') as anon_execute,
 has_function_privilege('authenticated','public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb)','EXECUTE') as auth_execute,
 has_function_privilege('service_role','public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb)','EXECUTE') as service_execute;
