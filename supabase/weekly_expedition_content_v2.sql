begin;
alter table public.weekly_expedition_content
 add column attempt_count integer not null default 1 check(attempt_count between 1 and 2),
 add column text_status text not null default 'unknown' check(text_status in ('unknown','generating','generated','failed')),
 add column image_status text not null default 'unknown' check(image_status in ('unknown','pending','generating','generated','failed','disabled','not_started')),
 add column attempts jsonb not null default '[]'::jsonb check(jsonb_typeof(attempts)='array' and jsonb_array_length(attempts)<=2),
 add column updated_at timestamptz not null default now();
update public.weekly_expedition_content
 set text_status=case status when 'generated' then 'generated' when 'failed' then 'failed' else 'unknown' end,
 image_status=case when has_image then 'generated' else 'unknown' end,
 attempts=jsonb_build_array(jsonb_build_object('attempt',1,'kind','legacy','startedAt',created_at,'calls','[]'::jsonb,'errors',case when status='failed' then '[{"stage":"unknown","kind":"legacy_failure"}]'::jsonb else '[]'::jsonb end));
create function public.qa_weekly_expedition_v2() returns boolean
language sql stable security invoker set search_path='' as $weekly_v2$
 select public.qa_weekly_expedition_v1()
 and (select count(*)=5 from information_schema.columns where table_schema='public' and table_name='weekly_expedition_content' and column_name in ('attempt_count','text_status','image_status','attempts','updated_at'))
 and not pg_catalog.has_function_privilege('anon','public.qa_weekly_expedition_v2()','EXECUTE')
 and not pg_catalog.has_function_privilege('authenticated','public.qa_weekly_expedition_v2()','EXECUTE');
$weekly_v2$;
revoke all on function public.qa_weekly_expedition_v2() from public,anon,authenticated;
grant execute on function public.qa_weekly_expedition_v2() to service_role;
notify pgrst,'reload schema';
commit;
