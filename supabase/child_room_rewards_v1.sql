-- Reviewed additive schema candidate; run in disposable CI first, register production migration separately.
begin;
create table public.room_reward_catalog(
 item_id text primary key, school_year integer, school_week integer, threshold integer,
 name text not null, slot text not null check(slot in ('light','furniture','plant','wall','treasure','display')),
 check((school_year is null and school_week is null and threshold is null and item_id in ('legacy-scarf','legacy-leaf','legacy-star')) or
 (school_year is not null and school_week is not null and threshold is not null and school_year between 2026 and 2027 and school_week between 1 and 53 and threshold in (50,100))),
 unique(school_year,school_week,threshold)
);
insert into public.room_reward_catalog(item_id,school_year,school_week,threshold,name,slot) values
('2026-w49-a',2026,49,50,'Magisk lykt','light'),
('2026-w49-b',2026,49,100,'Eventyrkrystall','treasure'),
('2026-w50-a',2026,50,50,'Vinterpute','furniture'),
('2026-w50-b',2026,50,100,'Snøkule','display'),
('2026-w51-a',2026,51,50,'Julekrans','wall'),
('2026-w51-b',2026,51,100,'Magisk juletre','plant'),
('2026-w52-a',2026,52,50,'Julegave','display'),
('2026-w52-b',2026,52,100,'Lysende julestjerne','display'),
('2026-w53-a',2026,53,50,'Nyttårslykt','light'),
('2026-w53-b',2026,53,100,'Fyrverkerikule','display'),
('2027-w01-a',2027,1,50,'Varmt teppe','furniture'),
('2027-w01-b',2027,1,100,'Iskrystall','treasure'),
('2027-w02-a',2027,2,50,'Liten bokhylle','display'),
('2027-w02-b',2027,2,100,'Magisk eventyrbok','display'),
('2027-w03-a',2027,3,50,'Kosebamse','display'),
('2027-w03-b',2027,3,100,'Levende lekefigur','display'),
('2027-w04-a',2027,4,50,'Vinterplante','plant'),
('2027-w04-b',2027,4,100,'Glødende vintertre','plant'),
('2027-w05-a',2027,5,50,'Liten lampe','light'),
('2027-w05-b',2027,5,100,'Nordlyslampe','light'),
('2027-w06-a',2027,6,50,'Hjertepute','furniture'),
('2027-w06-b',2027,6,100,'Magisk hjertekrystall','treasure'),
('2027-w07-a',2027,7,50,'Vinterpynt','wall'),
('2027-w07-b',2027,7,100,'Svevende snøfnugg','display'),
('2027-w08-a',2027,8,50,'Skattekiste','treasure'),
('2027-w08-b',2027,8,100,'Fortryllet skatt','treasure'),
('2027-w09-a',2027,9,50,'Lite frø','plant'),
('2027-w09-b',2027,9,100,'Magisk blomsterplante','plant'),
('2027-w10-a',2027,10,50,'Blomsterpotte','plant'),
('2027-w10-b',2027,10,100,'Lysende vårtre','plant'),
('2027-w11-a',2027,11,50,'Fuglefigur','display'),
('2027-w11-b',2027,11,100,'Magisk musikkspiller','display'),
('2027-w12-a',2027,12,50,'Fargerik dekorasjon','display'),
('2027-w12-b',2027,12,100,'Regnbuekrystall','treasure'),
('2027-w13-a',2027,13,50,'Lite påskeegg','display'),
('2027-w13-b',2027,13,100,'Magisk påskeegg','display'),
('2027-w14-a',2027,14,50,'Sommerfuglpynt','wall'),
('2027-w14-b',2027,14,100,'Levende sommerfugl','display'),
('2027-w15-a',2027,15,50,'Lite akvarium','display'),
('2027-w15-b',2027,15,100,'Magisk vannverden','display'),
('2027-w16-a',2027,16,50,'Vårlykt','light'),
('2027-w16-b',2027,16,100,'Svevende lys','light'),
('2027-w17-a',2027,17,50,'Lite bord','furniture'),
('2027-w17-b',2027,17,100,'Fortryllet møbel','furniture'),
('2027-w18-a',2027,18,50,'Flaggpynt','wall'),
('2027-w18-b',2027,18,100,'Festlig lyslenke','light'),
('2027-w19-a',2027,19,50,'Blomsterkrans','plant'),
('2027-w19-b',2027,19,100,'Magisk blomsterportal','plant'),
('2027-w20-a',2027,20,50,'Festdekorasjon','display'),
('2027-w20-b',2027,20,100,'Festfyrverkeri','display'),
('2027-w21-a',2027,21,50,'Liten fontene','display'),
('2027-w21-b',2027,21,100,'Magisk vannfontene','display'),
('2027-w22-a',2027,22,50,'Sommerpute','furniture'),
('2027-w22-b',2027,22,100,'Eventyrhuske','furniture'),
('2027-w23-a',2027,23,50,'Skjellsamling','display'),
('2027-w23-b',2027,23,100,'Magisk perle','treasure'),
('2027-w24-a',2027,24,50,'Solpynt','wall'),
('2027-w24-b',2027,24,100,'Lysende solkrystall','treasure'),
('2027-w25-a',2027,25,50,'Sommerlanterne','display'),
('2027-w25-b',2027,25,100,'Magisk feriekiste','treasure'),
('2027-w26-a',2027,26,50,'Stranddekorasjon','display'),
('2027-w26-b',2027,26,100,'Tropisk plante','plant'),
('2027-w27-a',2027,27,50,'Reiseveske','display'),
('2027-w27-b',2027,27,100,'Magisk verdenskart','wall'),
('2027-w28-a',2027,28,50,'Sommerfugl','display'),
('2027-w28-b',2027,28,100,'Glødende blomstereng','plant'),
('2027-w29-a',2027,29,50,'Liten seilbåt','display'),
('2027-w29-b',2027,29,100,'Magisk skip i flaske','display'),
('2027-w30-a',2027,30,50,'Sommerstein','display'),
('2027-w30-b',2027,30,100,'Regnbuefontene','display'),
('2027-w31-a',2027,31,50,'Stjernekart','wall'),
('2027-w31-b',2027,31,100,'Svevende planet','treasure'),
('2027-w32-a',2027,32,50,'Eventyrminne','display'),
('2027-w32-b',2027,32,100,'Magisk feriealbum','display'),
('2027-w33-a',2027,33,50,'Velkomstskilt','wall'),
('2027-w33-b',2027,33,100,'Skolestartskiste','treasure'),
('2027-w34-a',2027,34,50,'Blyantholder','display'),
('2027-w34-b',2027,34,100,'Magisk skrivebord','furniture'),
('2027-w35-a',2027,35,50,'Boksamling','display'),
('2027-w35-b',2027,35,100,'Levende bokhylle','display'),
('2027-w36-a',2027,36,50,'Liten globus','display'),
('2027-w36-b',2027,36,100,'Svevende jordklode','display'),
('2027-w37-a',2027,37,50,'Høstblader','wall'),
('2027-w37-b',2027,37,100,'Magisk høsttre','plant'),
('2027-w38-a',2027,38,50,'Soppdekorasjon','display'),
('2027-w38-b',2027,38,100,'Lysende sopphage','plant'),
('2027-w39-a',2027,39,50,'Eikenøttskatt','treasure'),
('2027-w39-b',2027,39,100,'Skogens krystall','treasure'),
('2027-w40-a',2027,40,50,'Høstpute','furniture'),
('2027-w40-b',2027,40,100,'Magisk ildsted','light'),
('2027-w41-a',2027,41,50,'Eventyrlykt','light'),
('2027-w41-b',2027,41,100,'Mystisk portal','treasure'),
('2027-w42-a',2027,42,50,'Gresskar','display'),
('2027-w42-b',2027,42,100,'Magisk gresskarlykt','light'),
('2027-w43-a',2027,43,50,'Mystisk kiste','treasure'),
('2027-w43-b',2027,43,100,'Svevende spøkelseslys','display'),
('2027-w44-a',2027,44,50,'Stjernedekorasjon','display'),
('2027-w44-b',2027,44,100,'Magisk månekule','treasure'),
('2027-w45-a',2027,45,50,'Trofé','treasure'),
('2027-w45-b',2027,45,100,'Eventyrmesterens trofé','treasure'),
('2027-w46-a',2027,46,50,'Gullpynt','wall'),
('2027-w46-b',2027,46,100,'Legendarisk krystall','treasure'),
('2027-w47-a',2027,47,50,'Jubileumsdekorasjon','display'),
('2027-w47-b',2027,47,100,'Årets magiske skatt','treasure'),
('legacy-scarf',null,null,null,'Min første eventyrdekorasjon','wall'),
('legacy-leaf',null,null,null,'Skogens blad','plant'),
('legacy-star',null,null,null,'Eventyrstjernen','treasure');
create table public.child_room_items(
 child_id uuid not null, family_id uuid not null, item_id text not null references public.room_reward_catalog(item_id),
 equipped boolean not null default false, slot text not null check(slot in ('light','furniture','plant','wall','treasure','display')),
 earned_at timestamptz not null default now(), primary key(child_id,item_id),
 foreign key(child_id,family_id) references public.children(id,family_id) on delete cascade
);
create unique index child_room_one_per_slot on public.child_room_items(child_id,slot) where equipped;
alter table public.room_reward_catalog enable row level security;
alter table public.child_room_items enable row level security;
revoke all on public.room_reward_catalog,public.child_room_items from public,anon,authenticated;
grant select on public.room_reward_catalog to service_role;
grant select,insert,update on public.child_room_items to service_role;
-- Preserve existing collected cosmetics as room items without changing the old profile or XP.
insert into public.child_room_items(child_id,family_id,item_id,slot)
select p.child_id,p.family_id,c.item_id,c.slot from public.child_companion_profiles p
join public.room_reward_catalog c on c.item_id in (select 'legacy-'||u from unnest(p.unlocked) u)
where p.enabled on conflict do nothing;
-- Server-only RPC. Scope is constructed by trusted API from official plan, never client payload.
-- Current week is determined in Oslo by API; database tests inject a fixed calendar.
create function public.claim_child_room_rewards(p_child uuid,p_family uuid,p_device uuid,p_year integer,p_week integer,p_homework text[],p_packing text[],p_verified_empty boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare h int; b int; done_count int; total_count int; result jsonb;
begin
 if not exists(select 1 from public.child_device_sessions d where d.id=p_device and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then raise exception 'Invalid child device';end if;
 perform 1 from public.child_companion_profiles where child_id=p_child and family_id=p_family and enabled for update;
 if not found then raise exception 'Companion not enabled';end if;
 if p_homework is null or p_packing is null or p_verified_empty is null or cardinality(p_homework)>120 or cardinality(p_packing)>120 or
 exists(select 1 from unnest(p_homework||p_packing) k where k is null or k !~ '^[a-f0-9]{16}$') then raise exception 'Invalid scope';end if;
 select count(distinct k) into h from unnest(p_homework) k;
 select count(distinct k) into b from unnest(p_packing) k;
 total_count:=h+b;
 if total_count=0 and not p_verified_empty then raise exception 'Unverified empty week';end if;
 select (select count(*) from public.homework_progress where child_id=p_child and family_id=p_family and school_year=p_year and school_week=p_week and completed and task_key=any(p_homework))+
 (select count(*) from public.packing_progress where child_id=p_child and family_id=p_family and school_year=p_year and school_week=p_week and completed and task_key=any(p_packing)) into done_count;
 insert into public.child_room_items(child_id,family_id,item_id,slot)
 select p_child,p_family,c.item_id,c.slot from public.room_reward_catalog c
 where c.school_year=p_year and c.school_week=p_week and (total_count=0 or done_count*100>=total_count*c.threshold)
 on conflict(child_id,item_id) do nothing;
 select coalesce(jsonb_agg(jsonb_build_object('item_id',item_id,'equipped',equipped,'slot',slot,'earned_at',earned_at) order by earned_at,item_id),'[]'::jsonb) into result from public.child_room_items where child_id=p_child and family_id=p_family;
 return jsonb_build_object('items',result,'done',done_count,'total',total_count);
end;$$;
create function public.equip_child_room_item(p_child uuid,p_family uuid,p_device uuid,p_item text,p_equipped boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare target_slot text; result jsonb;
begin
 if p_equipped is null or not exists(select 1 from public.child_device_sessions d where d.id=p_device and d.child_id=p_child and d.family_id=p_family and d.revoked_at is null and d.expires_at>now()) then raise exception 'Invalid child device';end if;
 perform 1 from public.child_companion_profiles where child_id=p_child and family_id=p_family and enabled for update;
 if not found then raise exception 'Companion not enabled';end if;
 select slot into target_slot from public.child_room_items where child_id=p_child and family_id=p_family and item_id=p_item;
 if not found then raise exception 'Item not owned';end if;
 if p_equipped then update public.child_room_items set equipped=false where child_id=p_child and family_id=p_family and slot=target_slot and equipped;end if;
 update public.child_room_items set equipped=p_equipped where child_id=p_child and family_id=p_family and item_id=p_item;
 select coalesce(jsonb_agg(jsonb_build_object('item_id',item_id,'equipped',equipped,'slot',slot,'earned_at',earned_at) order by earned_at,item_id),'[]'::jsonb) into result from public.child_room_items where child_id=p_child and family_id=p_family;
 return result;
end;$$;
revoke all on function public.claim_child_room_rewards(uuid,uuid,uuid,integer,integer,text[],text[],boolean),public.equip_child_room_item(uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.claim_child_room_rewards(uuid,uuid,uuid,integer,integer,text[],text[],boolean),public.equip_child_room_item(uuid,uuid,uuid,text,boolean) to service_role;
notify pgrst,'reload schema';
commit;
