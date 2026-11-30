-- Candidate; apply after companion_characters_v1 and CI verification.
begin;
create function public.onboard_child_companion(p_child uuid,p_family uuid,p_device uuid,p_figure text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_profile public.child_companion_profiles%rowtype;
begin
 if p_figure is null or p_figure not in ('birk','luna','flamme','pixel') then raise exception 'Invalid figure';end if;
 if not exists(select 1 from public.child_device_sessions d where d.id=p_device and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then raise exception 'Invalid child device';end if;
 insert into public.child_companion_profiles(child_id,family_id,enabled,figure)
 values(p_child,p_family,true,p_figure) on conflict(child_id) do nothing;
 -- Concurrent first choices never replace an already saved avatar or award XP.
 update public.child_companion_profiles set enabled=true,updated_at=now()
 where child_id=p_child and family_id=p_family returning * into strict v_profile;
 return jsonb_build_object('exists',true,'enabled',v_profile.enabled,'figure',v_profile.figure,'accessory',v_profile.accessory,'unlocked',v_profile.unlocked,'xp',v_profile.xp);
end;$$;
revoke all on function public.onboard_child_companion(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.onboard_child_companion(uuid,uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
