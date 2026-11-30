-- Candidate: apply after CI. Existing profiles use their figure's default name.
begin;
alter table public.child_companion_profiles add column name text not null default ''
 check(char_length(name)<=32 and name=btrim(name) and name !~ '[[:cntrl:]]');
create function public.onboard_named_child_companion(p_child uuid,p_family uuid,p_device uuid,p_figure text,p_name text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_profile public.child_companion_profiles%rowtype;
begin
 if p_figure is null or p_figure not in ('birk','luna','flamme','pixel') or p_name is null or char_length(p_name)>32 or p_name<>btrim(p_name) or p_name ~ '[[:cntrl:]]' then raise exception 'Invalid companion choice';end if;
 if not exists(select 1 from public.child_device_sessions d where d.id=p_device and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then raise exception 'Invalid child device';end if;
 insert into public.child_companion_profiles(child_id,family_id,enabled,figure,name)
 values(p_child,p_family,true,p_figure,p_name) on conflict(child_id) do nothing;
 update public.child_companion_profiles set enabled=true,updated_at=now()
 where child_id=p_child and family_id=p_family returning * into strict v_profile;
 return jsonb_build_object('exists',true,'enabled',v_profile.enabled,'figure',v_profile.figure,'name',v_profile.name,'accessory',v_profile.accessory,'unlocked',v_profile.unlocked,'xp',v_profile.xp);
end;$$;
revoke all on function public.onboard_named_child_companion(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.onboard_named_child_companion(uuid,uuid,uuid,text,text) to service_role;
create function public.claim_completed_child_finale(p_child uuid,p_family uuid,p_device uuid,p_year integer,p_week integer,p_homework text[],p_packing text[])
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_homework is null or p_packing is null or cardinality(p_homework)+cardinality(p_packing)=0 or cardinality(p_homework)>120 or cardinality(p_packing)>120 then raise exception 'Invalid finale scope';end if;
 -- Lock the confirmed checklist rows for the duration of the claim.
 perform 1 from public.homework_progress where child_id=p_child and family_id=p_family and school_year=p_year and school_week=p_week and task_key=any(p_homework) for update;
 perform 1 from public.packing_progress where child_id=p_child and family_id=p_family and school_year=p_year and school_week=p_week and task_key=any(p_packing) for update;
 if exists(select 1 from unnest(p_homework) as k(key) where not exists(select 1 from public.homework_progress h where h.child_id=p_child and h.family_id=p_family and h.school_year=p_year and h.school_week=p_week and h.task_key=k.key and h.completed))
 or exists(select 1 from unnest(p_packing) as k(key) where not exists(select 1 from public.packing_progress b where b.child_id=p_child and b.family_id=p_family and b.school_year=p_year and b.school_week=p_week and b.task_key=k.key and b.completed)) then raise exception 'Incomplete finale';end if;
 return public.claim_child_companion_bonus(p_child,p_family,p_device,p_year,p_week,'finale');
end;$$;
revoke all on function public.claim_completed_child_finale(uuid,uuid,uuid,integer,integer,text[],text[]) from public,anon,authenticated;
grant execute on function public.claim_completed_child_finale(uuid,uuid,uuid,integer,integer,text[],text[]) to service_role;
notify pgrst,'reload schema';
commit;
