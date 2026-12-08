-- Apply only after disposable PostgreSQL CI passes, before deploying the API.
-- Additive; no existing profile, event, room item or checklist row is rewritten.
begin;
CREATE OR REPLACE FUNCTION public.sync_child_companion(p_child uuid, p_family uuid, p_device uuid, p_year integer, p_week integer, p_homework text[], p_packing text[], p_enabled boolean, p_accessory text, p_legacy jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
 -- First creation only: preserve validated legacy avatar/name/cosmetics, never client XP or events.
 v_unlocked:=array['scarf']::text[];
 if p_legacy->'unlocked' ? 'leaf' then v_unlocked:=array_append(v_unlocked,'leaf');end if;
 if p_legacy->'unlocked' ? 'star' then v_unlocked:=array_append(v_unlocked,'star');end if;
 insert into public.child_companion_profiles(child_id,family_id,enabled,figure,name,accessory,unlocked)
 values(p_child,p_family,coalesce(p_legacy->>'enabled','false')='true',
  case when p_legacy->>'figure' in ('birk','luna','flamme','pixel') and (p_legacy->>'chosen'='true' or p_legacy->>'enabled'='true') then p_legacy->>'figure' else 'birk' end,
  case when (p_legacy->>'chosen'='true' or p_legacy->>'enabled'='true') and char_length(p_legacy->>'name')<=32 and p_legacy->>'name'=btrim(p_legacy->>'name') and p_legacy->>'name' !~ '[[:cntrl:]]' then p_legacy->>'name' else '' end,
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
$function$;
-- Reject unexpected XP decreases instead of silently overwriting earned progress.
create or replace function public.guard_child_companion_progress() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.xp<old.xp or not (old.unlocked <@ new.unlocked) then
  raise exception 'Companion progression cannot decrease';
 end if;
 return new;
end;$$;
revoke all on function public.guard_child_companion_progress() from public,anon,authenticated;
drop trigger if exists guard_child_companion_progress on public.child_companion_profiles;
create trigger guard_child_companion_progress before update on public.child_companion_profiles
for each row execute function public.guard_child_companion_progress();

-- Child-device writes are already source-verified by the API; only these
-- service-role writes earn rewards atomically with their checklist transaction.
-- Guardian/direct client writes are intentionally not trusted by this trigger.
create or replace function public.award_verified_child_checklist() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_kind text; v_points integer; v_count integer; v_profile public.child_companion_profiles%rowtype;
begin
 if current_user <> 'service_role' or not new.completed or new.updated_by_device is null then return new; end if;
 if not exists(select 1 from public.child_device_sessions d where d.id=new.updated_by_device and d.child_id=new.child_id and d.family_id=new.family_id and d.revoked_at is null and d.expires_at>now()) then return new; end if;
 select * into v_profile from public.child_companion_profiles where child_id=new.child_id and family_id=new.family_id and enabled for update;
 if not found then return new; end if;
 v_kind:=case when tg_table_name='homework_progress' then 'homework' else 'packing' end;
 v_points:=case when v_kind='homework' then 5 else 2 end;
 insert into public.child_reward_events(child_id,family_id,school_year,school_week,kind,task_key,xp)
 values(new.child_id,new.family_id,new.school_year,new.school_week,v_kind,new.task_key,v_points)
 on conflict do nothing;
 if not found then return new; end if;
 select count(*) into v_count from public.child_reward_events where child_id=new.child_id and family_id=new.family_id and school_year=new.school_year and school_week=new.school_week and kind in ('homework','packing');
 update public.child_companion_profiles set xp=xp+v_points,updated_at=now(),
 unlocked=case when v_count>=6 then array['scarf','leaf','star']::text[] when v_count>=3 and not ('leaf'=any(unlocked)) then array_append(unlocked,'leaf') else unlocked end
 where child_id=new.child_id and family_id=new.family_id;
 return new;
end;$$;
revoke all on function public.award_verified_child_checklist() from public,anon,authenticated;
drop trigger if exists award_verified_child_checklist on public.homework_progress;
create trigger award_verified_child_checklist after insert or update of completed on public.homework_progress for each row execute function public.award_verified_child_checklist();
drop trigger if exists award_verified_child_checklist on public.packing_progress;
create trigger award_verified_child_checklist after insert or update of completed on public.packing_progress for each row execute function public.award_verified_child_checklist();
notify pgrst,'reload schema';
commit;
