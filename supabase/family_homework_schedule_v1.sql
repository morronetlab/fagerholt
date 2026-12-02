-- Approved guardian homework schedule. Only stable task keys and weekday indices.
-- Apply separately after review and isolated SQL tests; no existing data migration.
create table public.family_homework_schedule (
 child_id uuid not null,
 family_id uuid not null,
 school_year integer not null check (school_year between 2020 and 2100),
 school_week integer not null check (school_week between 1 and 53),
 assignments jsonb not null default '{}'::jsonb check (
  jsonb_typeof(assignments)='object' and octet_length(assignments::text)<=8192
  and not jsonb_path_exists(assignments, '$.keyvalue() ? (!(@.key like_regex "^[a-f0-9]{16}$") || !(@.value == 0 || @.value == 1 || @.value == 2 || @.value == 3 || @.value == 4))')
 ),
 primary key(child_id,school_year,school_week),
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade
);
create index family_homework_schedule_week on public.family_homework_schedule(family_id,school_year,school_week);
alter table public.family_homework_schedule enable row level security;
revoke all on public.family_homework_schedule from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.family_homework_schedule to authenticated;
grant select on public.family_homework_schedule to service_role;
create policy "guardians read homework schedules" on public.family_homework_schedule for select to authenticated
 using (family_id in (select private.parent_family_ids()));
create policy "guardians create homework schedules" on public.family_homework_schedule for insert to authenticated
 with check (family_id in (select private.parent_family_ids()));
create policy "guardians update homework schedules" on public.family_homework_schedule for update to authenticated
 using (family_id in (select private.parent_family_ids()))
 with check (family_id in (select private.parent_family_ids()));
create policy "guardians delete homework schedules" on public.family_homework_schedule for delete to authenticated
 using (family_id in (select private.parent_family_ids()));
