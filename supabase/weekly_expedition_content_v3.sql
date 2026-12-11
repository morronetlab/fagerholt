begin;
alter table public.weekly_expedition_content
 add column manual_image_retry_count integer not null default 0 check(manual_image_retry_count between 0 and 1),
 add column image_repair jsonb check(image_repair is null or jsonb_typeof(image_repair)='object'),
 add constraint weekly_image_repair_scope check(manual_image_retry_count=0 or (year=2026 and week=51 and attempt_count=2 and status='generated' and text_status='generated')),
 add constraint weekly_image_repair_history check(image_repair is null or manual_image_retry_count=1);
create function public.qa_weekly_expedition_v3() returns boolean
language sql stable security invoker set search_path='' as $weekly_v3$
 select public.qa_weekly_expedition_v2()
 and (select count(*)=2 from information_schema.columns where table_schema='public' and table_name='weekly_expedition_content' and column_name in ('manual_image_retry_count','image_repair'))
 and exists(select 1 from pg_catalog.pg_constraint where conrelid=pg_catalog.to_regclass('public.weekly_expedition_content') and conname='weekly_image_repair_scope')
 and not pg_catalog.has_function_privilege('anon','public.qa_weekly_expedition_v3()','EXECUTE')
 and not pg_catalog.has_function_privilege('authenticated','public.qa_weekly_expedition_v3()','EXECUTE');
$weekly_v3$;
revoke all on function public.qa_weekly_expedition_v3() from public,anon,authenticated;
grant execute on function public.qa_weekly_expedition_v3() to service_role;
notify pgrst,'reload schema';
commit;
