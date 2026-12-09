-- Family-owned scan plans. All data access is server-side, after guardian/device
-- authorization against existing children RLS. Never expose via public plan API.
begin;
create table if not exists public.family_scan_plans (
 id uuid primary key,
 family_id uuid not null references public.families(id) on delete cascade,
 school_id text not null check (school_id ~ '^[a-z0-9-]{1,80}$'),
 grade text not null check (grade ~ '^[1-7][A-Z]?$'),
 school_year integer not null check (school_year between 2020 and 2100),
 school_week integer not null check (school_week between 1 and 53),
 version integer not null check(version between 1 and 4),
 content_hash text not null check(content_hash ~ '^[0-9a-f]{64}$'),
 status text not null check(status in ('uploading','processing','analyzing','review','failed','approved','superseded','revoked')),
 source_files jsonb not null check(jsonb_typeof(source_files)='array' and jsonb_array_length(source_files) between 1 and 4),
 draft jsonb, plan jsonb,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 approved_at timestamptz,
 unique(family_id,school_id,grade,school_year,school_week,version),
 unique(family_id,school_id,grade,school_year,school_week,content_hash)
);
alter table public.family_scan_plans enable row level security;
revoke all on public.family_scan_plans from public,anon,authenticated;
grant select,insert,update,delete on public.family_scan_plans to service_role;
create unique index if not exists family_scan_one_approved on public.family_scan_plans(family_id,school_id,grade,school_year,school_week) where status='approved';
create index if not exists family_scan_retention on public.family_scan_plans(created_at);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('family-week-scans','family-week-scans',false,3145728,array['image/jpeg','application/pdf'])
on conflict(id) do nothing;
-- No public/authenticated storage policy is introduced.
-- Transactional replacement; caller has already verified membership and scope.
create or replace function public.publish_family_scan(p_id uuid,p_family uuid,p_school text,p_grade text,p_year integer,p_week integer,p_plan jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_family::text||'|'||p_school||'|'||p_grade||'|'||p_year||'|'||p_week,0));
 if not exists(select 1 from public.family_scan_plans where id=p_id and family_id=p_family and school_id=p_school and grade=p_grade and school_year=p_year and school_week=p_week and status='review') then
  raise exception 'Invalid scan publication';
 end if;
 update public.family_scan_plans set status='superseded',updated_at=now()
 where family_id=p_family and school_id=p_school and grade=p_grade and school_year=p_year and school_week=p_week and status='approved';
 update public.family_scan_plans set status='approved',plan=p_plan,draft=null,updated_at=now(),approved_at=now()
 where id=p_id and status='review';
 if not found then raise exception 'Invalid scan publication';end if;
 return p_id;
end;$$;
revoke all on function public.publish_family_scan(uuid,uuid,text,text,integer,integer,jsonb) from public,anon,authenticated;
grant execute on function public.publish_family_scan(uuid,uuid,text,text,integer,integer,jsonb) to service_role;
-- Aggregate operational counters only, not family identifiers or source text.
create or replace function public.family_scan_stats() returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('approved',count(*) filter(where status='approved'),
 'review',count(*) filter(where status='review'),'pending',count(*) filter(where status in ('uploading','processing','analyzing')),
 'failed',count(*) filter(where status='failed'))
 from public.family_scan_plans where created_at>=now()-interval '30 days';
$$;
revoke all on function public.family_scan_stats() from public,anon,authenticated;
grant execute on function public.family_scan_stats() to service_role;
-- List only this private bucket's expired/revoked/orphaned files for API
-- deletion. Never delete storage.objects directly (would orphan file bytes).
create or replace function public.family_scan_expired_objects() returns table(name text)
language sql stable security invoker set search_path='' as $$
 select o.name from storage.objects o
 left join public.family_scan_plans p on o.name like p.family_id::text||'/'||p.id::text||'/%'
 where o.bucket_id='family-week-scans' and (p.id is null or p.status='revoked' or p.created_at<now()-interval '30 days')
 order by o.created_at limit 100;
$$;
revoke all on function public.family_scan_expired_objects() from public,anon,authenticated;
grant execute on function public.family_scan_expired_objects() to service_role;
notify pgrst,'reload schema';
commit;
