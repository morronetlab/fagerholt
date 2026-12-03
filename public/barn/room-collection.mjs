import {treasureArt} from './room-treasure-art.mjs';
import {ROOM_CATALOG,weeklyRoomItems,earnedRoomItems,isReturnWeek,nextRoomWeek,returningRoomItem} from './room-rewards-core.mjs';
import {ROOM_THEMES,validateRoomLayout,roomLayoutFor,MAX_ROOM_OBJECTS} from './room-layout.mjs';
import {roomSlots} from './room-scene-art.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ROOM_CATEGORIES=Object.freeze({light:'Belysning',furniture:'Møbler',plant:'Planter',wall:'Veggpynt',treasure:'Magiske skatter',display:'Andre skatter'});
export function roomSnapshot(value){
 if(!value||!Number.isInteger(value.year)||!Number.isInteger(value.week)||value.week<1||value.week>53||!Array.isArray(value.items))return null;
 const used=new Set(),equipped=new Set(),items=[];
 for(const row of value.items){
  const item=ROOM_CATALOG.find(i=>i.id===row?.item_id);
  if(!item||used.has(item.id))continue;used.add(item.id);
  const on=row.equipped===true&&!equipped.has(item.slot);if(on)equipped.add(item.slot);
  items.push({item_id:item.id,slot:item.slot,equipped:on});
 }
 const layouts=value.layouts&&typeof value.layouts==='object'?{}:null;
 if(layouts)for(const theme of ROOM_THEMES){const row=value.layouts[theme];if(!row)continue;const objects=validateRoomLayout(row.objects,items);if(objects&&Number.isSafeInteger(row.revision)&&row.revision>0)layouts[theme]={revision:row.revision,objects};}
 return {year:value.year,week:value.week,items,layouts,...(items.some(i=>i.item_id===value.return_item)?{returnItem:value.return_item}:{}),...(Array.isArray(value.demoReturnWeeks)?{demoReturnWeeks:[...value.demoReturnWeeks]}:{})};
}
export function demoRoomClaim(room,progress){
 const items=earnedRoomItems(room.year,room.week,progress),owned=new Set(room.items.map(x=>x.item_id));
 const next={...room,items:[...room.items,...items.filter(i=>!owned.has(i.id)).map(i=>({item_id:i.id,slot:i.slot,equipped:false}))]};
 const key=room.year+'-'+room.week;
 if(progress.verified&&progress.done===progress.total&&isReturnWeek(room.year,room.week)&&!room.demoReturnWeeks?.includes(key)){
  const returning=returningRoomItem(next);
  if(returning){next.items.push({item_id:returning.id,slot:returning.slot,equipped:false});next.demoReturnWeeks=[...(room.demoReturnWeeks||[]),key];next.returnItem=returning.id;}
 }
 return next;
}
export function demoRoomEquip(room,id,on){
 const target=room.items.find(i=>i.item_id===id);if(!target)return room;
 return {...room,items:room.items.map(i=>i.item_id===id?{...i,equipped:on}:on&&i.slot===target.slot?{...i,equipped:false}:i)};
}
export function roomDecorLayers(figure,items,layout=null,editing=false,selected=''){
 if(layout)return [...layout.objects].sort((a,b)=>a.z-b.z).map(o=>{const item=ROOM_CATALOG.find(i=>i.id===o.id);if(!item)return '';return '<span class="room-decor room-free-decor'+(item.threshold===100?' room-decor-magical':'')+(selected===o.id?' room-decor-selected':'')+'" data-room-decor="'+esc(o.id)+'" data-room-x="'+o.x+'" data-room-y="'+o.y+'" data-room-size="'+o.size+'" data-room-z="'+o.z+'" '+(editing?'role="button" tabindex="0" aria-pressed="'+(selected===o.id)+'"':'role="img"')+' aria-label="'+esc(item.name)+'">'+treasureArt(item.id,figure)+'</span>';}).join('');
 return roomSlots(figure).map(({slot,x,y})=>{
  const owned=items.find(i=>i.slot===slot&&i.equipped);
  if(!owned)return '';
  const item=ROOM_CATALOG.find(i=>i.id===owned.item_id);if(!item)return '';
  return '<span class="room-decor room-decor-'+slot+(item.threshold===100?' room-decor-magical':'')+'" data-room-decor="'+item.id+'" role="img" aria-label="'+esc(item.name)+'">'+treasureArt(item.id,figure)+'</span>';
 }).join('');
}
export function roomCollectionMarkup({room,figure='birk',open=false,filter='all',busy=false,error='',demo=false,previewId=''}){
 const layout=room.layouts?roomLayoutFor(room,figure):null;
 const placed=layout?new Set(layout.objects.map(o=>o.id)):null;
 const displayItems=placed?room.items.map(i=>({...i,equipped:placed.has(i.item_id)})):room.items;
 const weekly=weeklyRoomItems(room.year,room.week),owned=new Map(displayItems.map(i=>[i.item_id,i]));
 const visible=ROOM_CATALOG.filter(i=>owned.has(i.id)&&(filter==='all'||(filter==='equipped'?owned.get(i.id).equipped:filter==='weekly'?i.year===room.year&&i.week===room.week:filter==='new'?!owned.get(i.id).equipped&&i.year===room.year&&i.week===room.week:i.slot===filter)));
 const collected=ROOM_CATALOG.filter(i=>i.year!=null&&owned.has(i.id)).length,total=ROOM_CATALOG.filter(i=>i.year!=null).length;
 const equipped=displayItems.filter(i=>i.equipped).length;
 const summary='<div class="room-collection-summary"><strong>'+collected+' av '+total+' årsskatter samlet</strong><progress max="'+total+'" value="'+collected+'" aria-label="Årets samling"></progress><small>'+equipped+' av '+(layout?MAX_ROOM_OBJECTS:6)+' plasser i rommet</small></div>';
 const all=weekly.length&&weekly.every(i=>owned.has(i.id));
 const next=nextRoomWeek(room.year,room.week),upcoming=weeklyRoomItems(next.year,next.week);
 const returned=ROOM_CATALOG.find(i=>i.id===room.returnItem);
 const reunion=isReturnWeek(room.year,room.week)?'<div class="room-reunion"><strong>✨ Gjensynsuke</strong><p class="adventure-note">En tidligere skatt kan komme tilbake når alle ukens oppdrag er fullført. Ingen ekstra oppgaver.</p></div>':'';
 const returnNotice=returned?'<p class="room-return-notice" role="status">✨ '+esc(returned.name)+' er tilbake i samlingen!</p>':'';
 const teaser=upcoming.length?'<div class="room-teaser"><div><strong>Nye skatter neste uke</strong><p class="adventure-note">Et lite glimt av neste eventyr.</p></div><div class="room-teaser-silhouettes" aria-hidden="true">'+upcoming.map(i=>treasureArt(i.id,figure)).join('')+'</div></div>':'';
 const controls=demo?'<div class="room-demo-controls"><strong>Test rommet (kun demo)</strong><div><button type="button" data-room-demo="prev" class="child-outline">← Forrige uke</button><button type="button" data-room-demo="next" class="child-outline">Neste uke →</button><button type="button" data-room-demo="gift" class="child-outline">Lås opp ukens skatter</button></div></div>':'';
 const weeklyMarkup='<section class="room-week-rewards"><p class="companion-kicker">UKE '+room.week+' · '+room.year+'</p><h3>Ukens skatter</h3><p class="adventure-note">To nye skatter hver uke. Fullfør halvparten og deretter alle skoleoppdragene. Oppgavefrie uker har ukegaver.</p>'+
 (weekly.length?'<div class="room-reward-grid">'+weekly.map(i=>'<div class="room-reward-card" data-room-weekly="'+i.id+'"><span aria-hidden="true">'+treasureArt(i.id,figure)+'</span><strong>'+esc(i.name)+'</strong><small>'+i.threshold+' % fullført</small><small class="room-reward-status">'+(owned.has(i.id)?'✓ Samlet':'Ikke samlet ennå')+'</small></div>').join('')+'</div>':'<p class="adventure-note">Ingen ny kolleksjon i denne uka.</p>')+
 '<button type="button" class="child-outline room-claim" data-room-claim '+(busy||(all&&!isReturnWeek(room.year,room.week))||!weekly.length?'disabled':'')+'>'+(busy?'Oppdaterer …':all&&!isReturnWeek(room.year,room.week)?'✓ Begge skattene er samlet':'Hent tilgjengelige skatter')+'</button>'+
 (error?'<p role="status" class="adventure-note">'+esc(error)+'</p>':'')+returnNotice+reunion+teaser+controls+'</section>';
 const inventory='<section class="room-collection room-inventory"><button type="button" class="child-outline room-collection-toggle" data-room-collection aria-expanded="'+open+'"><span>🎒 Mine skatter · '+room.items.length+' samlet</span><span aria-hidden="true">'+(open?'−':'+')+'</span></button>'+
 (open?(error?'<p role="status" class="adventure-note">'+esc(error)+'</p>':'')+summary+'<div class="room-filters" role="group" aria-label="Filtrer skatter">'+[['all','Alle'],['new','Nye denne uka'],['equipped','I rommet'],...Object.entries(ROOM_CATEGORIES)].map(([k,v])=>'<button type="button" class="child-outline" data-room-filter="'+k+'" aria-pressed="'+(filter===k)+'">'+v+'</button>').join('')+'</div><p class="adventure-note">Trykk på en skatt for å legge den til eller ta den bort.</p><div class="room-reward-grid room-inventory-grid">'+visible.map(i=>'<button type="button" class="child-outline room-reward-card" data-room-equip="'+i.id+'" aria-pressed="'+owned.get(i.id).equipped+'" '+(busy?'disabled':'')+'><span aria-hidden="true">'+treasureArt(i.id,figure)+'</span><strong>'+esc(i.name)+'</strong><small>'+(owned.get(i.id).equipped?'✓ I rommet · Ta bort':'+ Plasser')+'</small></button>').join('')+'</div>'+(visible.length?'':'<p class="adventure-note">Ingen skatter i denne kategorien ennå.</p>'):'')+'</section>';
 return inventory+weeklyMarkup;
}
