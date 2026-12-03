-- Additive room layout storage: collection ownership and legacy equipment remain intact.
create table public.child_room_layouts(
 child_id uuid not null, family_id uuid not null,
 theme text not null check(theme in ('birk','luna','flamme','pixel')),
 revision integer not null check(revision>0),
 objects jsonb not null check(jsonb_typeof(objects)='array' and jsonb_array_length(objects)<=20),
 updated_at timestamptz not null default now(),
 primary key(child_id,theme),
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade
);
alter table public.child_room_layouts enable row level security;
revoke all on public.child_room_layouts from public,anon,authenticated;
grant select,insert,update on public.child_room_layouts to service_role;

create function public.save_child_room_layout(p_child uuid,p_family uuid,p_device uuid,p_theme text,p_revision integer,p_objects jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare obj jsonb; item text; seen text[]:=array[]::text[]; x numeric; y numeric; sz numeric; depth numeric; current_revision integer; result jsonb;
begin
 if p_theme is null or p_theme not in ('birk','luna','flamme','pixel') or p_revision is null or p_revision<0 or p_objects is null or jsonb_typeof(p_objects)<>'array' then raise exception 'Invalid room layout'; end if;
 if jsonb_array_length(p_objects)>20 then raise exception 'Too many room objects';end if;
 if not exists(select 1 from public.child_device_sessions d where d.id=p_device and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then raise exception 'Invalid child device';end if;
 perform 1 from public.child_companion_profiles where child_id=p_child and family_id=p_family and enabled for update;
 if not found then raise exception 'Companion not enabled';end if;
 for obj in select value from jsonb_array_elements(p_objects) loop
  if jsonb_typeof(obj)<>'object' or not (obj ?& array['id','x','y','size','z']) or jsonb_typeof(obj->'id')<>'string' or jsonb_typeof(obj->'x')<>'number' or jsonb_typeof(obj->'y')<>'number' or jsonb_typeof(obj->'size')<>'number' or jsonb_typeof(obj->'z')<>'number' then raise exception 'Invalid room object';end if;
  item:=obj->>'id'; x:=(obj->>'x')::numeric;y:=(obj->>'y')::numeric;sz:=(obj->>'size')::numeric;depth:=(obj->>'z')::numeric;
  if item=any(seen) or sz<60 or sz>140 or depth<1 or depth>20 or trunc(depth)<>depth or x<round(.12*sz,1) or x>round(100-.12*sz,1) or y<round(.19*sz,1) or y>round(100-.19*sz,1) then raise exception 'Invalid room object';end if;
  if not exists(select 1 from public.child_room_items i where i.child_id=p_child and i.family_id=p_family and i.item_id=item) then raise exception 'Unowned room object';end if;
  seen:=array_append(seen,item);
 end loop;
 select revision into current_revision from public.child_room_layouts where child_id=p_child and family_id=p_family and theme=p_theme;
 if coalesce(current_revision,0)<>p_revision then raise exception 'Room layout conflict';end if;
 insert into public.child_room_layouts(child_id,family_id,theme,revision,objects)
 values(p_child,p_family,p_theme,p_revision+1,p_objects)
 on conflict(child_id,theme) do update set revision=excluded.revision,objects=excluded.objects,updated_at=now()
 returning jsonb_build_object('revision',revision,'objects',objects) into result;
 return result;
end;$$;
revoke all on function public.save_child_room_layout(uuid,uuid,uuid,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.save_child_room_layout(uuid,uuid,uuid,text,integer,jsonb) to service_role;
