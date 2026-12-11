begin;
create table public.weekly_expedition_content (
 year integer not null check(year between 2020 and 2100),
 week integer not null check(week between 1 and 53),
 status text not null default 'generating' check(status in ('generating','generated','failed')),
 content jsonb,
 has_image boolean not null default false,
 created_at timestamptz not null default now(),
 published_at timestamptz,
 primary key(year,week),
 check(status<>'generated' or (content is not null and jsonb_typeof(content)='object' and published_at is not null)),
 check(not has_image or status='generated')
);
alter table public.weekly_expedition_content enable row level security;
revoke all on public.weekly_expedition_content from public,anon,authenticated;
grant select,insert,update on public.weekly_expedition_content to service_role;
-- Private object storage: public content served only by the read endpoint.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('weekly-expedition-scenes','weekly-expedition-scenes',false,2000000,array['image/jpeg']);
create function public.qa_weekly_expedition_v1() returns boolean
language sql stable security invoker set search_path='' as $weekly_check$
 select coalesce((select relrowsecurity from pg_catalog.pg_class where oid=pg_catalog.to_regclass('public.weekly_expedition_content')),false)
 and not pg_catalog.has_table_privilege('anon','public.weekly_expedition_content','SELECT,INSERT,UPDATE,DELETE')
 and not pg_catalog.has_table_privilege('authenticated','public.weekly_expedition_content','SELECT,INSERT,UPDATE,DELETE')
 and pg_catalog.has_table_privilege('service_role','public.weekly_expedition_content','SELECT')
 and pg_catalog.has_table_privilege('service_role','public.weekly_expedition_content','INSERT')
 and pg_catalog.has_table_privilege('service_role','public.weekly_expedition_content','UPDATE')
 and exists(select 1 from pg_catalog.pg_constraint where conrelid=pg_catalog.to_regclass('public.weekly_expedition_content') and contype='p' and pg_catalog.pg_get_constraintdef(oid)='PRIMARY KEY (year, week)')
 and exists(select 1 from storage.buckets where id='weekly-expedition-scenes' and not public and file_size_limit=2000000)
 and not pg_catalog.has_function_privilege('anon','public.qa_weekly_expedition_v1()','EXECUTE')
 and not pg_catalog.has_function_privilege('authenticated','public.qa_weekly_expedition_v1()','EXECUTE');
$weekly_check$;
revoke all on function public.qa_weekly_expedition_v1() from public,anon,authenticated;
grant execute on function public.qa_weekly_expedition_v1() to service_role;
notify pgrst,'reload schema';
commit;
