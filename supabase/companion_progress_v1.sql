-- Additive migration: apply using Supabase migration tooling after review.
begin;
create table public.child_companion_profiles (
 child_id uuid primary key, family_id uuid not null,
 enabled boolean not null default false, figure text not null default 'birk' check(figure='birk'),
 accessory text not null default 'scarf' check(accessory in ('scarf','leaf','star')),
 unlocked text[] not null default array['scarf']::text[],
 xp bigint not null default 0 check(xp>=0),
 updated_at timestamptz not null default now(),
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade,
 check(unlocked <@ array['scarf','leaf','star']::text[] and 'scarf'=any(unlocked) and accessory=any(unlocked))
);
create table public.child_reward_events (
 child_id uuid not null, family_id uuid not null, school_year integer not null check(school_year between 2020 and 2100),
 school_week integer not null check(school_week between 1 and 53),
 kind text not null check(kind in ('homework','packing')),
 task_key text not null check(task_key ~ '^[a-f0-9]{16}$'),
 xp integer not null check((kind='homework' and xp=5) or (kind='packing' and xp=2)),
 earned_at timestamptz not null default now(),
 primary key(child_id,school_year,school_week,kind,task_key),
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade
);
alter table public.child_companion_profiles enable row level security;
alter table public.child_reward_events enable row level security;
revoke all on public.child_companion_profiles,public.child_reward_events from public,anon,authenticated;
grant select,insert,update on public.child_companion_profiles to service_role;
grant select,insert on public.child_reward_events to service_role;
-- Only service_role may execute. Row lock serializes concurrent devices.
create function public.sync_child_companion(
 p_child uuid,p_family uuid,p_device uuid,p_year integer,p_week integer,
 p_homework text[],p_packing text[],p_enabled boolean,p_accessory text,p_legacy jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_profile public.child_companion_profiles%rowtype;
 v_unlocked text[];
 v_count integer;
 v_xp bigint;
begin
 if not exists(select 1 from public.child_device_sessions d where d.id=p_device
  and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then
  raise exception 'Invalid child device';
 end if;
 if p_year not between 2020 and 2100 or p_week not between 1 and 53
  or cardinality(p_homework)>120 or cardinality(p_packing)>120 then raise exception 'Invalid reward scope'; end if;
 -- Preserve legacy cosmetics only; never import client XP or event history.
 v_unlocked:=array['scarf']::text[];
 if p_legacy->'unlocked' ? 'leaf' then v_unlocked:=array_append(v_unlocked,'leaf');end if;
 if p_legacy->'unlocked' ? 'star' then v_unlocked:=array_append(v_unlocked,'star');end if;
 insert into public.child_companion_profiles(child_id,family_id,enabled,accessory,unlocked)
 values(p_child,p_family,coalesce(p_legacy->>'enabled','false')='true',
  case when (p_legacy->>'accessory')=any(v_unlocked) then p_legacy->>'accessory' else 'scarf' end,v_unlocked)
 on conflict(child_id) do nothing;
 select * into strict v_profile from public.child_companion_profiles
 where child_id=p_child and family_id=p_family for update;
 v_profile.enabled:=coalesce(p_enabled,v_profile.enabled);
 if v_profile.enabled then
  insert into public.child_reward_events(child_id,family_id,school_year,school_week,kind,task_key,xp)
  select p_child,p_family,p_year,p_week,'homework',h.task_key,5 from public.homework_progress h
   where h.child_id=p_child and h.family_id=p_family and h.school_year=p_year and h.school_week=p_week
    and h.completed and h.task_key=any(p_homework)
  union all
  select p_child,p_family,p_year,p_week,'packing',b.task_key,2 from public.packing_progress b
   where b.child_id=p_child and b.family_id=p_family and b.school_year=p_year and b.school_week=p_week
    and b.completed and b.task_key=any(p_packing)
  on conflict do nothing;
 end if;
 select count(*) into v_count from public.child_reward_events
  where child_id=p_child and family_id=p_family and school_year=p_year and school_week=p_week;
 select coalesce(sum(xp),0) into v_xp from public.child_reward_events where child_id=p_child and family_id=p_family;
 v_unlocked:=v_profile.unlocked;
 if v_count>=3 and not ('leaf'=any(v_unlocked)) then v_unlocked:=array_append(v_unlocked,'leaf');end if;
 if v_count>=6 and not ('star'=any(v_unlocked)) then v_unlocked:=array_append(v_unlocked,'star');end if;
 if p_accessory is not null and not (p_accessory=any(v_unlocked)) then raise exception 'Accessory locked';end if;
 update public.child_companion_profiles set enabled=v_profile.enabled,unlocked=v_unlocked,
  accessory=coalesce(p_accessory,v_profile.accessory),xp=v_xp,updated_at=now()
  where child_id=p_child and family_id=p_family returning * into v_profile;
 return jsonb_build_object('exists',true,'enabled',v_profile.enabled,'figure',v_profile.figure,
  'accessory',v_profile.accessory,'unlocked',v_profile.unlocked,'xp',v_profile.xp);
end;
$$;
revoke all on function public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb) from public,anon,authenticated;
grant execute on function public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
