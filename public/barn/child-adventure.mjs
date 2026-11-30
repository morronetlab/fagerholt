import {adventureProgress,readAdventurePrefs,saveAdventurePrefs,unlockAdventureDecor,companionLevel,missionXP} from './child-adventure-core.mjs';

const places=['Skogshytta','Den magiske broen','Krystallgrotten','Fossen','Skattkisten'];
const symbols=['🏡','🌉','💎','🌊','🏆'];
const accessories=[['scarf','🧣','Skjerf'],['leaf','🍃','Bladkrone'],['star','⭐','Stjerne']];
const esc=s=>String(s??'').replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const figure=accessory=>'<svg class="adventure-mascot" viewBox="0 0 180 140" role="img" aria-label="Birk, en grønn skogskompis"><ellipse cx="90" cy="124" rx="54" ry="9" fill="#a9c8a1"/><path d="M45 66Q22 32 51 33Q70 35 74 55M135 66Q158 32 129 33Q110 35 106 55" fill="#7eb58a" stroke="#467e5b" stroke-width="3"/><ellipse cx="90" cy="86" rx="52" ry="43" fill="#92c69b" stroke="#467e5b" stroke-width="3"/><ellipse cx="72" cy="83" rx="6" ry="8" fill="#254c3c"/><ellipse cx="108" cy="83" rx="6" ry="8" fill="#254c3c"/><circle cx="74" cy="80" r="2" fill="#fff"/><circle cx="110" cy="80" r="2" fill="#fff"/><path d="M83 97Q90 105 97 97" fill="none" stroke="#254c3c" stroke-width="3" stroke-linecap="round"/><circle cx="61" cy="96" r="5" fill="#e3a7a0"/><circle cx="119" cy="96" r="5" fill="#e3a7a0"/><path d="M56 111Q90 125 124 111L121 121Q90 135 59 121Z" fill="#f4c46b"/><path d="M113 120L120 137L130 130L123 118Z" fill="#f4c46b"/>'+
 (accessory==='leaf'?'<path d="M90 44Q67 12 54 27Q57 48 90 44Q102 14 126 23Q120 44 90 44" fill="#39885a" stroke="#256344" stroke-width="2"/>':accessory==='star'?'<path d="M90 10L96 23L111 25L100 35L103 49L90 42L77 49L80 35L69 25L84 23Z" fill="#f4c46b" stroke="#a87620" stroke-width="2"/>':'')+'</svg>';

export function initChildAdventure({host,onSelectDay,onOpenChecklist,storage,demo=false,onPrefs=()=>{}}){
 if(!host)return {render(){}}; // Older cached app shells must continue to work.
 let last=null,prefs=null,view='map',demoXP=0,demoSeen=new Set();
 const store=()=>{try{return storage??window.localStorage;}catch{return null;}};
 const persist=()=>saveAdventurePrefs(store(),last.child.id,prefs);
 function render(input){
  if(!input?.child){host.replaceChildren();last=null;prefs=null;view='map';return;}
  if(last?.child?.id!==input.child.id){
   prefs=readAdventurePrefs(store(),input.child.id);view='map';demoSeen=new Set();demoXP=0;
   if(demo&&input.companion?.exists){prefs={...input.companion};demoXP=input.companion.xp;
    const initial=adventureProgress(input);for(const m of [...(initial?.days.flatMap(d=>d.missions)||[]),...(initial?.undated||[])])if(m.done)demoSeen.add(m.key);}
  }
  last=input;
  const model=adventureProgress(input),remote=!demo&&Boolean(input.companion);
  if(remote&&input.companion.exists)prefs={...input.companion};
  if(demo&&prefs.enabled&&model&&!input.busy){for(const m of [...model.days.flatMap(d=>d.missions),...model.undated])if(m.done&&!demoSeen.has(m.key)){demoSeen.add(m.key);demoXP+=missionXP(m.kind);}}
  if(!remote&&prefs.enabled&&model&&!input.busy){
   const updated=unlockAdventureDecor(prefs,model.done);
   if(updated.unlocked.length!==prefs.unlocked.length){prefs=updated;persist();}
  }
  if(!prefs.enabled){
   host.innerHTML='<div class="adventure-invite"><div><strong>🌿 Skolekompisen</strong><p>Gjør uka til et lite eventyr. Helt valgfritt!</p></div><button type="button" class="child-outline" data-adventure-action="enable" '+(input.companionBusy?'disabled':'')+'>Prøv</button></div>';
   if(input.companionError)host.insertAdjacentHTML('beforeend','<p role="status" class="adventure-note">'+esc(input.companionError)+'</p>');
   return;
  }
  const selected=Math.min(4,Math.max(0,input.day||0));
  const active=model?.days[selected];
  const message=!model?'Jeg venter på ukeplanen og felles avkrysninger.':
   input.busy?'Vi lagrer avkrysningen.':model.total===0?'Ingen oppdrag registrert. Nyt dagen!':
   model.done===model.total?'Så fint – alle registrerte oppdrag er gjort!':'Vi tar ett oppdrag om gangen.';
  const percent=model?.total?Math.round(model.done/model.total*100):0;
  const map=model?'<div class="adventure-map" aria-label="Ukens eventyr">'+
   model.days.map((day,i)=>'<button type="button" data-adventure-day="'+i+'" aria-pressed="'+(i===selected)+'" class="adventure-stop '+(i===selected?'is-selected ':'')+(day.total>0&&day.done===day.total?'is-complete':'')+'"><span class="adventure-node" aria-hidden="true">'+symbols[i]+'</span><span><strong>'+day.day+'</strong><small>'+places[i]+'</small></span><span class="adventure-count">'+(day.closed&&!day.total?'Fri':day.total?day.done+'/'+day.total:'Pause')+'</span></button>').join('')+'</div>'+
   '<div class="adventure-missions"><h3>'+active.day+' · '+places[selected]+'</h3>'+
   (active.missions.length?'<ul>'+active.missions.map(m=>'<li><span aria-hidden="true">'+(m.done?'✓':m.kind==='homework'?'📖':'🎒')+'</span><span>'+esc(m.label)+'</span><span class="adventure-sr">'+(m.done?'Fullført':'Ikke fullført')+'</span></li>').join('')+'</ul>':'<p>Ingen oppdrag med denne dagen som frist.</p>')+
   (model.undated.length?'<p class="adventure-note">'+model.undated.length+' lekser uten oppgitt frist finnes i ukelista.</p>':'')+
   '<div class="adventure-actions"><button type="button" class="child-outline" data-adventure-action="homework">Vis lekser</button><button type="button" class="child-outline" data-adventure-action="packing">Vis pakkeliste</button></div></div>':'<p class="adventure-note">Eventyret vises når ukeplanen og synkroniseringen er tilgjengelige.</p>';
  const room='<div class="adventure-room"><div class="adventure-room-scene" aria-hidden="true"><span>🪴</span>'+figure(prefs.accessory)+'<span>📚</span></div><h3>Velg tilbehør</h3><div class="adventure-accessories">'+accessories.map(([id,emoji,label])=>'<button type="button" class="child-outline" data-adventure-accessory="'+id+'" aria-pressed="'+(prefs.accessory===id)+'" '+(prefs.unlocked.includes(id)?'':'disabled')+'><span aria-hidden="true">'+emoji+'</span>'+label+(prefs.unlocked.includes(id)?'':id==='leaf'?' · 3 oppdrag':' · 6 oppdrag')+'</button>').join('')+'</div><p class="adventure-note">'+(demo?'Tilbehør og oppdrag gjelder bare denne demoen.':remote?'Tilbehør og XP synkroniseres mellom enhetene.':'Tilbehør lagres lokalt inntil felles progresjon er tilgjengelig.')+'</p></div>';
  const focus=document.activeElement?.closest('#child-adventure')?document.activeElement:null;
  const selector=focus?.dataset.adventureDay!==undefined?'[data-adventure-day="'+focus.dataset.adventureDay+'"]':focus?.dataset.adventureAction?'[data-adventure-action="'+focus.dataset.adventureAction+'"]':focus?.dataset.adventureAccessory?'[data-adventure-accessory="'+focus.dataset.adventureAccessory+'"]':null;
  const xp=demo?demoXP:input.companion?.xp;
  const level=Number.isSafeInteger(xp)?'<p class="adventure-note">⭐ Nivå '+companionLevel(xp)+' · '+xp+' XP</p>':'';
  host.innerHTML='<div class="adventure-card"><div class="adventure-header"><div><p class="eyebrow">MITT UKEEVENTYR</p><h2>Hei, jeg er Birk!</h2><p>'+message+'</p>'+level+'</div>'+figure(prefs.accessory)+'</div>'+
   (model?'<div class="adventure-meter"><strong>⭐ '+model.done+' av '+model.total+' oppdrag</strong><progress max="100" value="'+percent+'" aria-label="Ukens fullførte oppdrag"></progress></div>':'')+
   '<div class="adventure-tabs"><button type="button" class="child-outline" data-adventure-action="map" aria-pressed="'+(view==='map')+'">🗺️ Ukekart</button><button type="button" class="child-outline" data-adventure-action="room" aria-pressed="'+(view==='room')+'">🏡 Rommet mitt</button></div>'+
   (view==='room'?room:map)+'<button type="button" class="adventure-off child-link" data-adventure-action="disable">Skjul eventyret</button></div>';
  if(input.companionError)host.insertAdjacentHTML('beforeend','<p role="status" class="adventure-note">'+esc(input.companionError)+'</p>');
  if(input.companionBusy)host.querySelectorAll('[data-adventure-accessory],[data-adventure-action="enable"],[data-adventure-action="disable"]').forEach(b=>b.disabled=true);
  if(selector)host.querySelector(selector)?.focus({preventScroll:true});
 }
 host.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button||!last?.child||!prefs)return;
  const remote=!demo&&Boolean(last.companion);
  const action=button.dataset.adventureAction;
  if(action==='enable'||action==='disable'){if(last.companionBusy)return;if(remote){onPrefs({enabled:action==='enable'});return;}prefs={...prefs,enabled:action==='enable'};persist();render(last);}
  else if(action==='map'||action==='room'){view=action;render(last);}
  else if(action==='homework'||action==='packing')onOpenChecklist(action);
  else if(button.dataset.adventureDay!==undefined)onSelectDay(Number(button.dataset.adventureDay));
  else if(prefs.unlocked.includes(button.dataset.adventureAccessory)){if(last.companionBusy)return;if(remote){onPrefs({accessory:button.dataset.adventureAccessory});return;}prefs={...prefs,accessory:button.dataset.adventureAccessory};persist();render(last);}
 });
 return {render};
}
