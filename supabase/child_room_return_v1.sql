-- Additive, server-only return-week ledger. Existing ordinary rewards remain unchanged.
begin;
create table public.child_room_returns(
 child_id uuid not null, family_id uuid not null, school_year integer not null, school_week integer not null,
 item_id text not null, earned_at timestamptz not null default now(),
 primary key(child_id,school_year,school_week),
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade,
 foreign key(child_id,item_id) references public.child_room_items(child_id,item_id) on delete cascade
);
alter table public.child_room_returns enable row level security;
revoke all on public.child_room_returns from public,anon,authenticated;
grant select,insert on public.child_room_returns to service_role;
create function public.claim_child_room_week(p_child uuid,p_family uuid,p_device uuid,p_year integer,p_week integer,p_homework text[],p_packing text[],p_verified_empty boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; returned text; target_slot text; current_monday date; new_items jsonb; done_count int; total_count int;
begin
 -- This function verifies device, locks profile and verifies stored checklist completions.
 result:=public.claim_child_room_rewards(p_child,p_family,p_device,p_year,p_week,p_homework,p_packing,p_verified_empty);
 done_count:=(result->>'done')::int; total_count:=(result->>'total')::int;
 if done_count=total_count and exists(select 1 from public.room_reward_catalog where school_year=p_year and school_week=p_week) then
  current_monday:=to_date(p_year::text||lpad(p_week::text,2,'0')||'1','IYYYIWID');
  -- Every fourth campaign week, one earlier unowned object can return without extra tasks.
  if mod((current_monday-date '2026-11-30')/7,4)=3 and not exists(select 1 from public.child_room_returns where child_id=p_child and school_year=p_year and school_week=p_week) then
   select c.item_id,c.slot into returned,target_slot from public.room_reward_catalog c
    where (c.school_year,c.school_week)<(p_year,p_week) and c.school_year is not null
     and not exists(select 1 from public.child_room_items i where i.child_id=p_child and i.item_id=c.item_id)
    order by c.school_year,c.school_week,c.threshold limit 1;
   if found then
    insert into public.child_room_items(child_id,family_id,item_id,slot) values(p_child,p_family,returned,target_slot) on conflict do nothing;
    insert into public.child_room_returns(child_id,family_id,school_year,school_week,item_id) values(p_child,p_family,p_year,p_week,returned) on conflict do nothing;
   end if;
  end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('item_id',item_id,'equipped',equipped,'slot',slot,'earned_at',earned_at) order by earned_at,item_id),'[]'::jsonb) into new_items
 from public.child_room_items where child_id=p_child and family_id=p_family;
 return result||jsonb_build_object('items',new_items,'return_item',returned);
end;$$;
revoke all on function public.claim_child_room_week(uuid,uuid,uuid,integer,integer,text[],text[],boolean) from public,anon,authenticated;
grant execute on function public.claim_child_room_week(uuid,uuid,uuid,integer,integer,text[],text[],boolean) to service_role;
notify pgrst,'reload schema';
commit;
