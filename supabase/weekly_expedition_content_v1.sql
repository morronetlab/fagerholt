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
notify pgrst,'reload schema';
commit;
