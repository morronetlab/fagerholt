-- Read-only release schema contract. No family rows, IDs, credentials or writes.
-- Apply after isolated CI, before enabling the mandatory production build gate.
begin;
create function public.qa_release_schema_v1() returns jsonb
language sql stable security invoker set search_path='' as $$
 with expected_tables(name,guardian_read) as (values
 ('child_companion_profiles',false),('child_reward_events',false),
 ('child_device_sessions',false),('child_room_items',false),
 ('child_room_returns',false),('child_room_layouts',false),
 ('family_scan_plans',false),('family_homework_schedule',true),
 ('homework_progress',true),('packing_progress',true)
 ), expected_triggers(tab,name,fn) as (values
 ('child_companion_profiles','guard_child_companion_progress','guard_child_companion_progress'),
 ('homework_progress','award_verified_child_checklist','award_verified_child_checklist'),
 ('packing_progress','award_verified_child_checklist','award_verified_child_checklist')
 ), expected_rpc(sig) as (values
 ('public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb)'),
 ('public.save_child_room_layout(uuid,uuid,uuid,text,integer,jsonb)'),
 ('public.publish_family_scan(uuid,uuid,text,text,integer,integer,jsonb)'),
 ('public.claim_child_room_week(uuid,uuid,uuid,integer,integer,text[],text[],boolean)'),
 ('public.qa_release_schema_v1()')
 ), checks(key,ok) as (
 select 'table:'||e.name,coalesce(c.relrowsecurity and c.relkind='r'
  and not pg_catalog.has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
  and (case when e.guardian_read then pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT')
    else not pg_catalog.has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') end)
  and pg_catalog.has_table_privilege('service_role',c.oid,'SELECT'),false)
 from expected_tables e left join pg_catalog.pg_class c on c.oid=pg_catalog.to_regclass('public.'||e.name)
 union all
 select 'trigger:'||e.tab||'.'||e.name,exists(
  select 1 from pg_catalog.pg_trigger t join pg_catalog.pg_proc p on p.oid=t.tgfoid
  where t.tgrelid=pg_catalog.to_regclass('public.'||e.tab) and t.tgname=e.name and not t.tgisinternal
   and t.tgenabled in ('O','A') and p.proname=e.fn and p.pronamespace='public'::regnamespace)
 from expected_triggers e
 union all
 select 'rpc:'||sig,coalesce(not pg_catalog.has_function_privilege('anon',oid,'EXECUTE')
  and not pg_catalog.has_function_privilege('authenticated',oid,'EXECUTE')
  and pg_catalog.has_function_privilege('service_role',oid,'EXECUTE'),false)
 from (select sig,pg_catalog.to_regprocedure(sig)::oid as oid from expected_rpc) q
 union all
 select 'schedule:guardian_policies',(
  select count(distinct cmd)=4 from pg_catalog.pg_policies
  where schemaname='public' and tablename='family_homework_schedule' and 'authenticated'=any(roles)
   and cmd in ('SELECT','INSERT','UPDATE','DELETE'))
 union all
 select 'storage:private_scan_bucket',exists(select 1 from storage.buckets where id='family-week-scans' and not public)
 )
 select jsonb_build_object('version',1,'checks',jsonb_object_agg(key,ok)) from checks;
$$;
revoke all on function public.qa_release_schema_v1() from public,anon,authenticated;
grant execute on function public.qa_release_schema_v1() to service_role;
notify pgrst,'reload schema';
commit;
