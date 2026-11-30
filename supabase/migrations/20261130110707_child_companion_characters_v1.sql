-- Candidate: apply after 3.5 migration and green isolated tests.
begin;
alter table public.child_companion_profiles drop constraint child_companion_profiles_figure_check;
alter table public.child_companion_profiles add constraint child_companion_profiles_figure_check
 check(figure in ('birk','luna','flamme','pixel'));
create function public.set_child_companion_figure(p_child uuid,p_family uuid,p_device uuid,p_figure text)
 returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_profile public.child_companion_profiles%rowtype;
begin
 if p_figure is null or p_figure not in ('birk','luna','flamme','pixel') then raise exception 'Invalid figure';end if;
 if not exists(select 1 from public.child_device_sessions d where d.id=p_device
  and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then
  raise exception 'Invalid child device';end if;
 update public.child_companion_profiles set figure=p_figure,updated_at=now()
  where child_id=p_child and family_id=p_family and enabled returning * into strict v_profile;
 return jsonb_build_object('exists',true,'enabled',v_profile.enabled,'figure',v_profile.figure,
  'accessory',v_profile.accessory,'unlocked',v_profile.unlocked,'xp',v_profile.xp);
end;
$$;
revoke all on function public.set_child_companion_figure(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.set_child_companion_figure(uuid,uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
