-- Additive candidate, apply only after CI and register actual migration version.
begin;
alter table public.child_reward_events drop constraint child_reward_events_kind_check,
 drop constraint child_reward_events_check;
alter table public.child_reward_events add constraint child_reward_events_kind_check
 check(kind in ('homework','packing','quiz','finale')),
 add constraint child_reward_events_check check(
 (kind='homework' and xp=5) or (kind='packing' and xp=2) or
 (kind='quiz' and xp=10 and task_key in ('0000000000000001','0000000000000002')) or
 (kind='finale' and xp=15 and task_key='0000000000000003'));
create or replace function public.sync_child_companion(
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
  where child_id=p_child and family_id=p_family and school_year=p_year and school_week=p_week and kind in ('homework','packing');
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

-- Same profile row lock as ordinary reconciliation: no lost updates or duplicate rewards.
create function public.claim_child_companion_bonus(p_child uuid,p_family uuid,p_device uuid,
 p_year integer,p_week integer,p_bonus text) returns jsonb
 language plpgsql security invoker set search_path='' as $$
declare
 v_profile public.child_companion_profiles%rowtype;
 v_kind text;
 v_key text;
 v_points int;
 v_xp bigint;
 v_today date:=(now() at time zone 'Europe/Oslo')::date;
 v_monday date;
begin
 if not exists(select 1 from public.child_device_sessions d where d.id=p_device
  and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then
  raise exception 'Invalid child device';
 end if;
 if p_year not between 2020 and 2100 or p_week not between 1 and 53 then raise exception 'Invalid week';end if;
 v_monday:=to_date(p_year::text||lpad(p_week::text,2,'0')||'1','IYYYIWID');
 if extract(isoyear from v_monday)<>p_year or extract(week from v_monday)<>p_week then raise exception 'Invalid week';end if;
 if p_bonus='finale' then
  if v_today<v_monday+4 or v_today>v_monday+6 then raise exception 'Finale not open';end if;
  v_kind:='finale';v_key:='0000000000000003';v_points:=15;
 elsif p_bonus in ('en','nb') then
  if v_monday>v_today+7 or v_monday<v_today-6 then raise exception 'Quiz week not open';end if;
  v_kind:='quiz';v_key:=case when p_bonus='en' then '0000000000000001' else '0000000000000002' end;v_points:=10;
 else raise exception 'Invalid bonus';end if;
 select * into strict v_profile from public.child_companion_profiles where child_id=p_child and family_id=p_family for update;
 if not v_profile.enabled then raise exception 'Companion disabled';end if;
 insert into public.child_reward_events(child_id,family_id,school_year,school_week,kind,task_key,xp)
 values(p_child,p_family,p_year,p_week,v_kind,v_key,v_points) on conflict do nothing;
 select coalesce(sum(xp),0) into v_xp from public.child_reward_events where child_id=p_child and family_id=p_family;
 update public.child_companion_profiles set xp=v_xp,updated_at=now()
 where child_id=p_child and family_id=p_family returning * into v_profile;
 return jsonb_build_object('exists',true,'enabled',v_profile.enabled,'figure',v_profile.figure,
  'accessory',v_profile.accessory,'unlocked',v_profile.unlocked,'xp',v_profile.xp);
end;
$$;
revoke all on function public.claim_child_companion_bonus(uuid,uuid,uuid,integer,integer,text) from public,anon,authenticated;
grant execute on function public.claim_child_companion_bonus(uuid,uuid,uuid,integer,integer,text) to service_role;
notify pgrst,'reload schema';
commit;
