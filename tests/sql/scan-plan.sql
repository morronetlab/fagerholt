\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key);
create table public.families(id uuid primary key);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key,name text,bucket_id text,created_at timestamptz default now());
grant usage on schema storage to service_role;
grant select on storage.objects to service_role;
\ir ../../supabase/family_scan_plans_v1.sql
insert into public.families values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
do $$
begin
 if has_table_privilege('anon','public.family_scan_plans','SELECT') or has_table_privilege('authenticated','public.family_scan_plans','SELECT') then raise exception 'scan exposed';end if;
 if has_function_privilege('authenticated','public.publish_family_scan(uuid,uuid,text,text,integer,integer,jsonb)','EXECUTE') then raise exception 'publication exposed';end if;
 if (select public from storage.buckets where id='family-week-scans') then raise exception 'public bucket';end if;
 if not (select relrowsecurity from pg_class where oid='public.family_scan_plans'::regclass) then raise exception 'RLS missing';end if;
end;$$;
set role service_role;
insert into public.family_scan_plans(id,family_id,school_id,grade,school_year,school_week,version,content_hash,status,source_files)
values
('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','fagerholt','3',2026,50,1,repeat('a',64),'review','[{"mime":"image/jpeg"}]'),
('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','fagerholt','3',2026,50,2,repeat('b',64),'review','[{"mime":"image/jpeg"}]'),
('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000002','fagerholt','3',2026,50,1,repeat('a',64),'review','[{"mime":"image/jpeg"}]');
select public.publish_family_scan('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','fagerholt','3',2026,50,'{"guardianApproved":true}');
select public.publish_family_scan('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','fagerholt','3',2026,50,'{"guardianApproved":true}');
do $$ begin
 if (select count(*) from public.family_scan_plans where status='approved')<>1 then raise exception 'multiple active versions';end if;
 if (select status from public.family_scan_plans where id='00000000-0000-4000-8000-000000000003')<>'superseded' then raise exception 'old version retained as active';end if;
 begin
  perform public.publish_family_scan('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','fagerholt','3',2026,50,'{}');
  raise exception 'cross-family approval' using errcode='P9999';
 exception when sqlstate 'P0001' then null;end;
 if (select status from public.family_scan_plans where id='00000000-0000-4000-8000-000000000005')<>'review' then raise exception 'cross family state change';end if;
 if (public.family_scan_stats()->>'approved')::int<>1 then raise exception 'aggregate incorrect';end if;
end;$$;
reset role;
