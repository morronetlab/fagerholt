import {adventureProgress,readAdventurePrefs,saveAdventurePrefs,unlockAdventureDecor,companionLevel,missionXP} from './child-adventure-core.mjs';

const places=['Skogshytta','Den magiske broen','Krystallgrotten','Fossen','Skattkisten'];
const symbols=['🏡','🌉','💎','🌊','🏆'];
import {wardrobe,birkArt,forestArt,roomArt,accessoryArt} from './companion-art.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));


export function initChildAdventure({host,onSelectDay,onOpenChecklist,storage,demo=false,onPrefs=()=>{}}){
 if(!host)return {render(){}}; // Older cached app shells must continue to work.
 let last=null,prefs=null,view='map',demoXP=0,demoSeen=new Set(),lastXP=null,lastAccessory=null,lastUnlocked=null;
 const store=()=>{try{return storage??window.localStorage;}catch{return null;}};
 const persist=()=>saveAdventurePrefs(store(),last.child.id,prefs);
 function render(input){
  if(!input?.child){host.replaceChildren();last=null;prefs=null;view='map';lastXP=null;lastAccessory=null;lastUnlocked=null;return;}
  if(last?.child?.id!==input.child.id){
   prefs=readAdventurePrefs(store(),input.child.id);view='map';demoSeen=new Set();demoXP=0;lastXP=null;lastAccessory=null;lastUnlocked=null;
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
   host.innerHTML='<div class="adventure-invite"><div class="companion-invite-copy"><p class="companion-kicker">DIN SKOLEKOMPIS</p><h2>Møt Birk!</h2><p>Ta med en skogskompis på skoleeventyr. Lås opp tilbehør, besøk skogshytta og kle opp Birk.</p><button type="button" class="child-outline companion-primary" data-adventure-action="enable" '+(input.companionBusy?'disabled':'')+'>Prøv</button><small>Helt valgfritt. Ukeplanen er alltid tilgjengelig.</small></div><div class="companion-portrait">'+forestArt()+birkArt('scarf')+'</div></div>';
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
  const next=wardrobe.find(item=>!prefs.unlocked.includes(item.id));
  const room='<div class="adventure-room"><div class="companion-room-heading"><div><p class="companion-kicker">MITT EGET STED</p><h3>Birks skogshytte</h3></div><span class="companion-owned">'+prefs.unlocked.length+' / '+wardrobe.length+' samlet</span></div>'+
   '<div class="adventure-room-scene">'+roomArt()+birkArt(prefs.accessory)+'</div>'+
   '<div class="companion-wardrobe-heading"><div><h3>Garderoben</h3><p class="adventure-note">Velg tilbehøret Birk skal ha på seg.</p></div></div>'+
   '<div class="adventure-accessories">'+wardrobe.map(item=>{
    const owned=prefs.unlocked.includes(item.id),chosen=prefs.accessory===item.id;
    return '<button type="button" class="child-outline companion-item" data-adventure-accessory="'+item.id+'" aria-pressed="'+chosen+'" '+(owned?'':'disabled')+'><span class="companion-item-picture">'+accessoryArt(item.id)+'</span><strong>'+item.label+'</strong><span class="companion-item-status">'+(chosen?'✓ På Birk':owned?'Tilgjengelig':'Låst · '+item.threshold+' oppdrag')+'</span></button>';
   }).join('')+'</div>'+
   (next?'<div class="companion-next-reward"><span class="companion-next-art">'+accessoryArt(next.id)+'</span><div><strong>Neste belønning: '+next.label+'</strong><p>'+next.description+'. Låses opp ved '+next.threshold+' belønnede oppdrag i samme uke.</p></div></div>':'<p class="companion-next-reward">Du har samlet alt tilbehøret som er tilgjengelig nå!</p>')+
   '<p class="adventure-note">'+(demo?'Tilbehør og oppdrag gjelder bare denne demoen.':remote?'Tilbehør og XP synkroniseres mellom enhetene.':'Tilbehør lagres lokalt inntil felles progresjon er tilgjengelig.')+'</p></div>';

  const focus=document.activeElement?.closest('#child-adventure')?document.activeElement:null;
  const selector=focus?.dataset.adventureDay!==undefined?'[data-adventure-day="'+focus.dataset.adventureDay+'"]':focus?.dataset.adventureAction?'[data-adventure-action="'+focus.dataset.adventureAction+'"]':focus?.dataset.adventureAccessory?'[data-adventure-accessory="'+focus.dataset.adventureAccessory+'"]':null;
  const xp=demo?demoXP:input.companion?.xp;
  const hasXP=Number.isSafeInteger(xp);
  // Observe only settled snapshots: a response can be rendered while saving is still active.
  const settled=!input.busy&&!input.companionBusy;
  const gained=settled&&hasXP&&lastXP!==null&&xp>lastXP;
  const levelUp=gained&&companionLevel(xp)>companionLevel(lastXP);
  const changedAccessory=settled&&lastAccessory!==null&&lastAccessory!==prefs.accessory;
  const newUnlock=settled&&lastUnlocked!==null&&prefs.unlocked.length>lastUnlocked;
  const feedback=levelUp?'Nytt nivå!':newUnlock?'Nytt tilbehør!':gained?'+'+(xp-lastXP)+' XP':'';
  if(settled){if(hasXP)lastXP=xp;lastAccessory=prefs.accessory;lastUnlocked=prefs.unlocked.length;}
  const level=hasXP?'<div class="companion-level"><div class="companion-level-line"><strong>⭐ Nivå '+companionLevel(xp)+' · '+xp+' XP</strong><small>'+(50-xp%50)+' XP til neste nivå</small></div><progress max="50" value="'+xp%50+'" aria-label="XP til neste nivå" aria-valuetext="'+xp%50+' av 50 XP"></progress></div>':'';
  host.innerHTML='<div class="adventure-card'+(gained||changedAccessory||newUnlock?' companion-celebrate':'')+'"><div class="adventure-header"><div class="companion-hero-copy"><p class="companion-kicker">DIN SKOLEKOMPIS</p><h2>Hei, jeg er Birk!</h2><p>'+message+'</p>'+level+'</div><div class="companion-portrait">'+forestArt()+birkArt(prefs.accessory)+(feedback?'<span class="companion-feedback" role="status">'+feedback+'</span>':'')+'</div></div>'+
   (model?'<div class="adventure-meter"><div class="companion-week-line"><strong>🗺️ Ukens eventyr</strong><span>'+model.done+' av '+model.total+' oppdrag</span></div><progress max="100" value="'+percent+'" aria-label="Ukens fullførte oppdrag"></progress></div>':'')+
   '<div class="adventure-tabs"><button type="button" class="child-outline" data-adventure-action="map" aria-pressed="'+(view==='map')+'"><span aria-hidden="true">🗺️ </span>Ukekart</button><button type="button" class="child-outline" data-adventure-action="room" aria-pressed="'+(view==='room')+'"><span aria-hidden="true">🏡 </span>Rommet mitt</button></div>'+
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
