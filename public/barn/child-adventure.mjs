import {roomCollectionMarkup,roomDecorLayers,demoRoomClaim,demoRoomEquip,roomSnapshot,ROOM_CATEGORIES} from './room-collection.mjs';
import {roomLayoutFor,toggleRoomObject,changeRoomObject,normalizeRoomObject,MAX_ROOM_OBJECTS} from './room-layout.mjs';
import {ROOM_CATALOG,roomWeek} from './room-rewards-core.mjs';
import {dayDate} from '../shared/calendar.mjs';
import {adventureProgress,readAdventurePrefs,saveAdventurePrefs,unlockAdventureDecor,companionLevel,companionLevelProgress,EVOLUTION_XP,missionXP,normalizeCompanionName,allAdventureMissions,finaleReady} from './child-adventure-core.mjs';

import {destinationScene} from './adventure-art.mjs';
import {expeditionModel,expeditionTransition,verifiedHoliday,expeditionFinale} from './expedition-core.mjs?v=expedition53b';
import {expeditionScene,expeditionAtmosphereMarkup} from './expedition-art.mjs?v=expedition53b';
import {localExpeditionPack,normalizeWeeklyPack,expeditionPresentation,expeditionImagePath,expeditionJourneyPosition} from './expedition-content.mjs?v=expedition53b';
import {quizMission} from './companion-bonus-core.mjs';
import {wardrobe,characterArt,characterLandscape,characterRoom,accessoryArt} from './companion-art.mjs';
import {characters,figureFor,validFigure} from './companion-characters.mjs';
import {createHelperVoice,VOICE_PROFILES} from './child-helper-voice.mjs';
import {createCompanionFeedback} from './companion-feedback.mjs';
import {fitStickyCharacter} from './companion-evolution-art.mjs';
import {syncFrameMotion} from './companion-frame-motion.mjs';
// A mystery egg invites the child to choose, without implying Birk was selected.
const welcomeLauncher='<svg class="companion-welcome-art" viewBox="0 0 70 70" aria-hidden="true" focusable="false"><ellipse cx="35" cy="57" rx="24" ry="7" fill="#214e3926"/><path d="M35 7C22 7 11 29 11 41c0 15 10 23 24 23s24-8 24-23C59 29 48 7 35 7Z" fill="#fff1c5" stroke="#ba8742" stroke-width="2"/><path d="m12 39 11-7 10 9 11-9 14 7" fill="none" stroke="#74a574" stroke-width="4" stroke-linejoin="round"/><path d="M35 21l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill="#d19c36"/><path d="M7 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2ZM61 6l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#f4cb70"/><path d="M24 17q-7 9-8 15" fill="none" stroke="#fffdf4" stroke-width="3" stroke-linecap="round"/></svg><span class="companion-welcome-copy"><strong>Start eventyret!</strong><small>Velg skolekompisen din</small></span><span class="companion-welcome-arrow" aria-hidden="true">›</span>';
const esc=s=>String(s??'').replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));


export function initChildAdventure({host,onSelectDay,onOpenChecklist,storage,demo=false,onPrefs=()=>{},onToggleMission=()=>{},onQuiz=()=>{},onFinale=()=>{},onRoomAction=()=>{},onHelperCompanion=()=>{},onQuizMotion=()=>{},onMotionChange=()=>{}}){
 if(!host)return {render(){},close(){},celebrate(){}}; // Older cached app shells must continue to work.
 let last=null,prefs=null,view='map',demoXP=0,demoSeen=new Set(),lastXP=null,lastAccessory=null,lastUnlocked=null;
 const launcher=document.getElementById('companion-launcher'),dialog=document.getElementById('companion-dialog');
 const motionToggle=document.getElementById('companion-motion-toggle'),motionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
 const motionKey='skoleuka.child.companion-motion.v1';
 let motionAllowed=true,expeditionSnapshot=null;
 let packWeek='',weeklyPack=null,packRequest=null,packFailedAt=0,imageFailedWeek='';
 const packKey=c=>c?.year+':'+c?.week;
 function loadPack(input){
  if(demo||!input?.calendar||!dialog?.open||view!=='map')return;
  const calendar=input.calendar,key=packKey(calendar);
  if(packWeek!==key){packWeek=key;weeklyPack=null;packRequest=null;packFailedAt=0;imageFailedWeek='';}
  if(weeklyPack||packRequest||packFailedAt&&Date.now()-packFailedAt<300000)return;
  const request=fetch('/api/expedition-content?year='+calendar.year+'&week='+calendar.week,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
   .then(r=>r.ok?r.json():null).then(value=>{
    if(packRequest!==request||packWeek!==key)return;
    const pack=normalizeWeeklyPack(value,calendar);
    if(!pack){packFailedAt=Date.now();return;}
    weeklyPack=pack;
    if(last?.child&&packKey(last.calendar)===key&&dialog.open&&view==='map')render(last);
   }).catch(()=>{if(packRequest===request)packFailedAt=Date.now();}).finally(()=>{if(packRequest===request)packRequest=null;});
  packRequest=request;
 }
 // Local device preference, never a child profile or network write.
 if(!demo){try{motionAllowed=(storage??window.localStorage).getItem(motionKey)!=='off';}catch{}}
 function updateMotion(){
  const chosen=Boolean(prefs?.enabled&&launcher?.dataset.figure);
  const enabled=Boolean(chosen&&motionAllowed&&!motionQuery.matches&&!document.hidden);
  host.dataset.expeditionMotion=String(enabled&&Boolean(dialog?.open)&&view==='map');
  const launcherVisible=Boolean(launcher&&!launcher.closest('[hidden]'));
  onQuizMotion(enabled&&!dialog?.open);
  host.dataset.demoIdleEnabled=String(demo&&enabled&&Boolean(dialog?.open));
  if(launcher)launcher.dataset.idleEnabled=String(enabled);
  const typing=Boolean(document.activeElement?.matches?.('input:not([type=checkbox])'));
  syncFrameMotion(launcher,enabled&&launcherVisible&&!dialog?.open&&!typing&&!launcher?.hasAttribute('data-feedback'));
  syncFrameMotion(host.querySelector('.companion-portrait'),demo&&enabled&&Boolean(dialog?.open)&&view!=='room'&&!launcher?.hasAttribute('data-feedback'));
  syncFrameMotion(host.querySelector('.adventure-room-scene'),enabled&&Boolean(dialog?.open)&&view==='room');
  onMotionChange({allowed:motionAllowed&&!motionQuery.matches,reduced:motionQuery.matches,chosen});
  if(motionToggle){
   // Do not replace the focused button's text node during pointer activation.
   // WebKit may otherwise lose the click when focusin updates the same button.
   const pressed=String(motionAllowed&&!motionQuery.matches);
   const label=motionQuery.matches?'Redusert bevegelse':motionAllowed?'Animasjon: på':'Animasjon: av';
   if(motionToggle.hidden===chosen)motionToggle.hidden=!chosen;
   if(motionToggle.disabled!==motionQuery.matches)motionToggle.disabled=motionQuery.matches;
   if(motionToggle.getAttribute('aria-pressed')!==pressed)motionToggle.setAttribute('aria-pressed',pressed);
   if(motionToggle.textContent!==label)motionToggle.textContent=label;
  }
 }
 motionToggle?.addEventListener('click',()=>{
  if(!prefs?.enabled||motionQuery.matches)return;
  motionAllowed=!motionAllowed;
  if(!demo){try{(storage??window.localStorage).setItem(motionKey,motionAllowed?'on':'off');}catch{}}
  updateMotion();
 });
 document.addEventListener('visibilitychange',updateMotion);
 const isTypingTarget=target=>Boolean(target?.matches?.('input:not([type=checkbox])'));
 // Only text-input focus transitions affect playback; ordinary button focus must not
 // mutate the popup header between pointerdown and click.
 document.addEventListener('focusin',e=>{if(isTypingTarget(e.target)||isTypingTarget(e.relatedTarget))updateMotion();});
 document.addEventListener('focusout',e=>{if(isTypingTarget(e.target)||isTypingTarget(e.relatedTarget))queueMicrotask(updateMotion);});
 if(motionQuery.addEventListener)motionQuery.addEventListener('change',updateMotion);else motionQuery.addListener?.(updateMotion);
 let launcherKey='',nameDraft='',demoTestXP=0,roomDemo=null,collectionOpen=false,roomFilter='all',roomPreview='';
 let roomCollectionScroll=0,roomEditing=false,roomSelected='',roomUndo=null,roomDrag=null,layoutMessage='',lastRoomFigure='';
 const stickyFeedback=createCompanionFeedback({launcher,live:document.getElementById('companion-feedback-live'),dialogStatus:document.getElementById('companion-feedback-dialog'),onChange:updateMotion});
 function celebrate(kind){if(prefs?.enabled&&last?.child)stickyFeedback.show(kind);}
 const previewVoice=createHelperVoice({onState:status=>{const node=host.querySelector('[data-companion-voice-status]');if(node)node.textContent=status==='speaking'?'Spiller stemmeprøve …':status==='unavailable'||status==='error'?'Ingen lokal norsk stemme tilgjengelig på denne enheten.':'';}});
 const voiceSamples=()=>'<section class="companion-voice-samples"><h3>Hør stemmene</h3><p>Prøv en stemme før du velger skolekompis.</p><div>'+characters.map(c=>'<button type="button" class="child-outline sk-action sk-action--utility" data-companion-voice="'+c.id+'">🔊 '+c.name+'<small>'+VOICE_PROFILES[c.id].label+'</small></button>').join('')+'</div><p data-companion-voice-status role="status" aria-live="polite"></p></section>';
 function close(){previewVoice.stop();if(dialog?.open)dialog.close();}
 function openSection(section=null){
  if(!dialog||!last?.child)return;
  if(section==='map'||section==='room'){view=section;roomEditing=false;roomSelected='';render(last);}
  if(!dialog.open)dialog.showModal();
  launcher?.setAttribute('aria-expanded','true');updateMotion();loadPack(last);
 }
 window.addEventListener('pagehide',()=>previewVoice.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)previewVoice.stop();});
 launcher?.addEventListener('click',()=>openSection());
 document.getElementById('companion-dialog-close')?.addEventListener('click',close);
 dialog?.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
 dialog?.addEventListener('close',()=>{previewVoice.stop();updateMotion();launcher?.setAttribute('aria-expanded','false');if(document.activeElement===document.body&&launcher&&!launcher.hidden&&!document.querySelector('dialog[open]'))launcher.focus({preventScroll:true});});
 const store=()=>{try{return storage??window.localStorage;}catch{return null;}};
 const persist=()=>saveAdventurePrefs(store(),last.child.id,prefs);
 function render(input){
  roomDrag=null;
  const previousRoom=last?.room;
  const previousScroll=host.querySelector('.room-inventory-grid')?.scrollTop;
  if(previousScroll!=null)roomCollectionScroll=previousScroll;
  if(!input?.child){expeditionSnapshot=null;stickyFeedback.clear();close();if(launcher){launcher.hidden=true;launcher.replaceChildren();}launcherKey='';nameDraft='';demoTestXP=0;roomDemo=null;collectionOpen=false;roomFilter='all';roomPreview='';roomCollectionScroll=0;roomEditing=false;roomSelected='';roomUndo=null;roomDrag=null;layoutMessage='';lastRoomFigure='';host.replaceChildren();last=null;prefs=null;view='map';lastXP=null;lastAccessory=null;lastUnlocked=null;updateMotion();return;}
  if(last?.child?.id!==input.child.id){expeditionSnapshot=null;stickyFeedback.clear();close();launcherKey='';nameDraft='';demoTestXP=0;roomDemo=null;collectionOpen=false;roomFilter='all';roomPreview='';roomCollectionScroll=0;roomEditing=false;roomSelected='';roomUndo=null;roomDrag=null;layoutMessage='';lastRoomFigure='';
   prefs=readAdventurePrefs(store(),input.child.id);view='map';demoSeen=new Set();demoXP=0;lastXP=null;lastAccessory=null;lastUnlocked=null;
   if(demo&&input.companion?.exists){prefs={...input.companion};demoXP=input.companion.xp;
    const initial=adventureProgress(input);for(const m of [...(initial?.days.flatMap(d=>d.missions)||[]),...(initial?.undated||[])])if(m.done)demoSeen.add(m.key);}
  }
  last=input;
  loadPack(input);
  if(demo&&input.room&&!roomDemo)roomDemo=roomSnapshot({...input.room,layouts:input.room.layouts||{}});
  const activeRoom=demo?roomDemo:input.room;
  const model=adventureProgress(input),remote=!demo&&Boolean(input.companion);
  if(remote&&input.companion.exists)prefs={...input.companion};
  if(demo&&prefs.enabled&&model&&!input.busy){for(const m of [...model.days.flatMap(d=>d.missions),...model.undated])if(m.done&&!demoSeen.has(m.key)){demoSeen.add(m.key);demoXP+=missionXP(m.kind);}}
  if(!remote&&prefs.enabled&&model&&!input.busy){
   const updated=unlockAdventureDecor(prefs,model.done);
   if(updated.unlocked.length!==prefs.unlocked.length){prefs=updated;persist();}
  }
  const rawXP=demo?demoXP+(input.demoBonusXP||0)+demoTestXP:input.companion?.xp;
  const settled=!input.busy&&!input.companionBusy;
  const xp=!settled&&lastXP!==null?lastXP:rawXP,hasXP=Number.isSafeInteger(xp);
  const stage=companionLevel(xp),levelState=companionLevelProgress(xp);
  onHelperCompanion(prefs.enabled?{enabled:true,figure:prefs.figure,name:prefs.name,xp:hasXP?xp:0}:null);
  const character=figureFor(prefs.figure),displayName=esc(prefs.name||character.name);
  if(lastRoomFigure!==character.id){roomEditing=false;roomSelected='';roomUndo=null;roomDrag=null;layoutMessage='';lastRoomFigure=character.id;}
  const layout=activeRoom?.layouts?roomLayoutFor(activeRoom,character.id):null;
  if(!layout?.objects.some(o=>o.id===roomSelected))roomSelected='';
  const chosen=Boolean(input.companion?.exists||prefs.chosen||prefs.enabled);
  if(launcher){launcher.hidden=false;const key=chosen?character.id+':'+prefs.accessory+':'+stage:'unselected';if(key!==launcherKey){stickyFeedback.clear();launcher.dataset.idleEnabled='false';launcher.innerHTML=chosen?characterArt(character.id,prefs.accessory,stage,'sticky'):welcomeLauncher;if(chosen)fitStickyCharacter(launcher.querySelector('svg'));launcherKey=key;}launcher.dataset.launcherMode=chosen?'avatar':'welcome';launcher.dataset.figure=chosen?character.id:'';launcher.dataset.level=String(chosen?stage:1);launcher.setAttribute('aria-label',chosen?'Åpne Skolekompisen '+(prefs.name||character.name):'Start eventyret! Velg skolekompisen din');launcher.hidden=false;}
  updateMotion();
  const portrait=()=>characterLandscape(character.id)+characterArt(character.id,prefs.accessory,stage,demo&&prefs.enabled?'demo-motion':'scene');
  if(!prefs.enabled){
   stickyFeedback.clear();
   host.innerHTML=chosen?'<div class="adventure-invite"><div class="companion-invite-copy"><p class="companion-kicker">DIN SKOLEKOMPIS</p><h2>Møt '+displayName+'!</h2><p>Fortsett eventyret med skolekompisen din.</p><button type="button" class="child-outline companion-primary" data-adventure-action="enable" '+(input.companionBusy?'disabled':'')+'>Fortsett</button></div><div class="companion-portrait">'+portrait()+'</div></div>':
    '<section class="companion-onboarding"><p class="companion-kicker">KLAR FOR EVENTYR?</p><h2>Velg din skolekompis</h2><p>Velg den du liker best. Skriv gjerne et eget navn før du velger figuren, eller behold standardnavnet.</p><label class="companion-name-label" for="companion-name">Navn på skolekompisen (valgfritt)</label><input id="companion-name" class="companion-name-input" type="text" maxlength="32" autocomplete="off" placeholder="Bruk figurens navn" value="'+esc(nameDraft)+'" '+(input.companionBusy?'disabled':'')+'><div class="companion-character-grid">'+characters.map(c=>'<button type="button" class="child-outline companion-character-option" data-adventure-onboard="'+c.id+'" '+(input.companionBusy?'disabled':'')+'><span class="companion-character-picture">'+characterLandscape(c.id)+characterArt(c.id)+'</span><strong>'+c.name+'</strong><small>'+c.description+'</small></button>').join('')+'</div>'+voiceSamples()+'<p class="adventure-note">Helt valgfritt. Du kan lukke vinduet og velge senere.</p></section>';
   if(input.companionError)host.insertAdjacentHTML('beforeend','<p role="status" class="adventure-note">'+esc(input.companionError)+'</p>');
   return;
  }
  const selected=Math.min(4,Math.max(0,input.day||0));
  const message=!model?'Jeg venter på ukeplanen og felles avkrysninger.':
   input.busy?'Vi lagrer avkrysningen.':model.total===0?'Ingen oppdrag registrert. Nyt dagen!':
   model.done===model.total?'Så fint – alle registrerte oppdrag er gjort!':'Vi tar ett oppdrag om gangen.';
  const planned=input.plannedHomework||[];
  const plannedPanel=planned.length?'<section class="adventure-bonus-panel companion-planned-homework"><p class="companion-kicker">PLANLAGT MED FORESATTE</p><h3>'+esc(model?.days[selected]?.day||'Dagens lekser')+'</h3><p>'+planned.filter(t=>t.done).length+' av '+planned.length+' planlagte lekser ferdig.</p><ul>'+planned.map(t=>'<li>'+esc((t.done?'✓ ':'')+[t.subject,t.text].filter(Boolean).join(' – '))+'</li>').join('')+'</ul><button type="button" class="child-outline" data-adventure-action="homework">Åpne leksene</button></section>':'';
  const currentExpedition=expeditionModel(model,input.calendar,{holiday:verifiedHoliday(input.child,input.calendar,input.municipal),incomplete:input.plan?.status==='partial'||Boolean(input.plan?.aiStatus&&input.plan.aiStatus!=='ready')});
  const scope=[input.child.id,input.calendar.year,input.calendar.week].join(':');
  const transition=expeditionTransition(expeditionSnapshot,currentExpedition,scope,Boolean(input.busy));
  expeditionSnapshot=transition.snapshot;
  const baseExpedition=transition.display||expeditionModel(null,input.calendar);
  const pack=packWeek===packKey(input.calendar)&&weeklyPack?weeklyPack:localExpeditionPack(input.calendar);
  const expedition=expeditionPresentation(baseExpedition,pack);
  const sceneImage=pack.hasImage&&imageFailedWeek!==packKey(input.calendar)?'<img class="expedition-weekly-image" src="'+esc(expeditionImagePath(input.calendar))+'" alt="" decoding="async" referrerpolicy="no-referrer">':'';
  const percent=expedition.percent;
  const position=expeditionJourneyPosition(pack.visual,percent),fromPosition=expeditionJourneyPosition(pack.visual,transition.fromPercent??percent);
  const allMissions=currentExpedition.missions;
  const celebrateProgress=Boolean(transition.gained&&dialog?.open&&view==='map');
  const revealed=celebrateProgress?transition.revealed:[];
  const missionRow=m=>'<li><button type="button" class="adventure-mission-toggle'+(m.done?' is-done':'')+'" data-adventure-mission="'+esc(m.key)+'" role="checkbox" aria-checked="'+m.done+'" aria-disabled="'+Boolean(input.busy)+'"><span class="adventure-mission-check" aria-hidden="true">'+(m.done?'✓':'')+'</span><span class="adventure-mission-copy"><small>'+ (m.kind==='homework'?'📖 Lekse':'🎒 Pakkeliste')+' · '+esc(m.day?(m.kind==='homework'?'Frist '+m.day.toLowerCase():m.day):'Uten oppgitt frist')+'</small><strong>'+esc(m.label)+'</strong></span><span class="adventure-mission-state" aria-hidden="true">'+(m.done?'Ferdig':'Gjenstår')+'</span></button></li>';
  const group=(kind,title)=>{const items=allMissions.filter(m=>m.kind===kind);return items.length?'<section class="expedition-task-group"><h4>'+title+' <small>'+items.filter(m=>m.done).length+'/'+items.length+'</small></h4><ul class="adventure-mission-list" aria-label="'+title+'">'+items.map(missionRow).join('')+'</ul></section>':'';};
  const symbols={forest:['🏕️','🌉','💎','🌊','🎁'],stars:['🚀','🌙','✨','🪐','🌟'],dragon:['🏕️','⛰️','🐉','💎','🎁'],ocean:['⚓','🐠','🐚','🪸','🎁'],winter:['🏠','❄️','💎','🏔️','🎁'],sky:['🎈','☁️','🪁','☀️','🎁'],robots:['🔧','⚙️','🤖','⚡','🎁'],desert:['⛺','🏜️','🌴','🏛️','🎁']};
  const rest=expedition.state==='rest'||expedition.state==='holiday';
  const waiting=expedition.state==='waiting';
  const freePractice=rest||waiting||expedition.state==='complete';
  const nextStop=expedition.next;
  const map=!waiting?'<section class="expedition-world" data-expedition-state="'+expedition.state+'" data-expedition-world="'+expedition.world.id+'" data-expedition-source="'+pack.source+'" data-season="'+pack.season+'"><div class="expedition-hero" data-expedition-celebrate="'+celebrateProgress+'" data-chapter-reveal="'+Boolean(revealed.length)+'"><div class="expedition-landscape-wrap">'+sceneImage+expeditionScene(expedition.world,expedition.percent,pack.season)+expeditionAtmosphereMarkup(expedition.world,pack.season,expedition.percent,pack)+'<div class="expedition-traveller" style="--journey-position:'+position.x+'%;--journey-y:'+position.y+'%;--journey-from:'+fromPosition.x+'%;--journey-from-y:'+fromPosition.y+'%" aria-hidden="true">'+characterArt(character.id,prefs.accessory,stage,'scene')+'</div></div><div class="expedition-copy"><p class="companion-kicker">UKE '+esc(input.calendar.week)+' · UKENS EKSPEDISJON</p><h3>'+esc(rest?(expedition.state==='holiday'?'Ferieeventyr':'En rolig uke'):pack.title)+'</h3><p>'+esc(rest?(expedition.state==='holiday'?'Skolen har fri. '+pack.holidayText:'Ingen skoleoppdrag registrert. '+pack.freeWeekText):pack.intro)+'</p></div>'+
   (rest?'':'<ol class="expedition-milestones" aria-label="Ekspedisjonens milepæler">'+expedition.milestones.map(m=>'<li data-expedition-stop="'+m.id+'" data-reached="'+m.reached+'" data-new-discovery="'+revealed.includes(m.id)+'" '+(nextStop?.id===m.id?'aria-current="step"':'')+'><span class="expedition-stop-icon" aria-hidden="true">'+(m.reached?(pack.source==='ai'?'✧':symbols[expedition.world.id][m.art]):'✦')+'</span><strong>'+esc(m.name)+'</strong><small>'+ (m.reached?'✓ Oppdaget':m.threshold+' oppdrag')+'</small>'+(m.reached?'<span class="expedition-chapter">'+esc(m.story)+'</span>':'')+'</li>').join('')+'</ol><p class="expedition-next" role="status">'+(input.busy?'Lagrer oppdrag …':nextStop?(revealed.length?'✨ '+esc(expedition.milestones.filter(m=>revealed.includes(m.id)).at(-1).name)+' oppdaget! ':'')+'Neste: '+esc(nextStop.name)+' · '+(nextStop.threshold-expedition.done)+' oppdrag igjen':'✨ Ekspedisjonen er fullført!')+'</p>')+(expedition.discovery&&!rest?'<div class="expedition-story-beat"><span aria-hidden="true">✧</span><div><strong>'+ (expedition.state==='complete'?'Eventyrets avslutning':'En liten oppdagelse')+'</strong><p>'+esc(expedition.state==='complete'?pack.completedText:expedition.discovery)+'</p></div></div>':'')+'</div>'+
   (!rest?'<div class="adventure-missions expedition-board"><div class="expedition-board-title"><h3>Dine oppdrag</h3><span>'+expedition.done+' av '+expedition.total+' ferdig</span></div><p>Velg et oppdrag. Frister står på oppgavene.</p><p class="adventure-note">Lekser gir 5 XP og pakkeoppgaver 2 XP første gang de belønnes. Du får ikke nye XP ved å krysse av samme oppdrag igjen.</p>'+group('homework','Lekser')+group('packing','Pakkeliste')+(input.missionError?'<p class="adventure-note" role="status">'+esc(input.missionError)+'</p>':'')+'<div class="adventure-actions">'+(allMissions.some(m=>m.kind==='homework')?'<button type="button" class="child-outline sk-action sk-action--navigate" data-adventure-action="homework">Vis lekser</button>':'')+'</div></div>':'')+'</section>':'<section class="expedition-world" data-expedition-state="waiting"><p class="adventure-note" role="status">Eventyret vises når ukeplanen og synkroniseringen er tilgjengelige.</p></section>';

  const quizzes=['en','nb'].filter(lang=>quizMission(input.vocabulary,lang));
  const freePanel=freePractice?'<section class="expedition-free-panel"><div><p class="companion-kicker">BARE HVIS DU HAR LYST</p><h3>'+ (expedition.state==='complete'?'Fortsett å utforske':'Tid til å hvile')+'</h3><p>'+ (waiting?'Vi vet ikke hvilke skoleoppdrag som finnes ennå.':expedition.state==='complete'?'Du har gjort alle registrerte skoleoppdrag. Nyt resten av uka!':'Ingen ekstra skoleoppdrag er påkrevd.')+'</p></div><button type="button" class="child-outline sk-action sk-action--navigate" data-adventure-action="room">Utforsk hjemmet ditt</button>'+(quizzes.length?'':'<p class="adventure-note">Ordøving vises når ord fra ukeplanen er tilgjengelige.</p>')+'</section>':'';
  const quizCards=quizzes.length?'<section class="adventure-bonus-panel"><p class="companion-kicker">'+(freePractice?'FRIVILLIG ØVING':'BONUSOPPDRAG')+'</p><h3>Ordskattene</h3><p>Øv på ukas ord. Du får belønning for innsatsen, ikke for å svare perfekt.</p><div class="adventure-quiz-cards">'+quizzes.map(lang=>{
   const done=input.bonus?.visible?.[lang],name=lang==='en'?'Engelsk quiz':'Norsk ordøving';
   return '<button type="button" class="adventure-quiz-card child-outline" data-adventure-action="quiz-'+lang+'" '+(!demo&&!input.companion?.enabled?'disabled':'')+'><span aria-hidden="true">'+(lang==='en'?'🇬🇧':'🇳🇴')+'</span><span><strong>'+name+'</strong><small>'+ (done?'✓ Belønning hentet · øv igjen':'+10 XP · fullfør øvingen')+'</small></span></button>';
  }).join('')+'</div></section>':'';
  const finaleData=input.bonus?.finale;
  const finaleState=expeditionFinale(expedition,input.calendar,input.bonus,{demo,busy:input.busy,companionBusy:input.companionBusy,enabled:input.companion?.enabled});
  const {otherWeek,complete:finaleComplete,available:finaleOpen,claimed:finaleDone}=finaleState;
  const summary=otherWeek?'Uke '+finaleData.week+' · '+finaleData.missions+' belønnede skoleoppdrag':expedition.total?expedition.done+' av '+expedition.total+' skoleoppdrag fullført':'Ukens innsats';
  const finale='<section class="adventure-finale-panel"><div class="adventure-finale-art" aria-hidden="true">'+destinationScene(4)+'</div><div class="adventure-finale-copy"><p class="companion-kicker">UKENS FINALE</p><h3>'+ (finaleDone?'Skattekisten er åpnet!':'Ukens skattekiste')+'</h3><p>'+summary+'. '+(finaleDone?'Flott jobbet denne uka!':finaleComplete?'Alle ukens skoleoppdrag er fullført!':'Fullfør alle ukens lekser og pakkeoppgaver for å åpne kisten.')+'</p><button type="button" class="child-outline companion-primary" data-adventure-action="finale" '+(!finaleOpen?'disabled':'')+'>'+ (finaleDone?'✓ +15 XP hentet':finaleOpen?'Åpne skattekisten · +15 XP':!finaleComplete?'Fullfør ukens oppdrag først':input.busy||input.companionBusy?'Sjekker belønning …':!demo&&!input.companion?.enabled?'Venter på synkronisering':'Åpner fredag')+'</button></div></section>';
  const next=wardrobe.find(item=>!prefs.unlocked.includes(item.id));
  const legacyRoom='<div class="adventure-room"><div class="companion-room-heading"><div><p class="companion-kicker">MITT EGET STED</p><h3>'+character.home+'</h3></div><span class="companion-owned">'+prefs.unlocked.length+' / '+wardrobe.length+' samlet</span></div>'+
   '<div class="adventure-room-scene" data-room-theme="'+character.id+'">'+characterRoom(character.id)+characterArt(character.id,prefs.accessory,stage,'room-motion')+'</div>'+
   '<div class="companion-wardrobe-heading"><div><h3>Garderoben</h3><p class="adventure-note">Velg tilbehøret '+displayName+' skal ha på seg.</p></div></div>'+
   '<div class="adventure-accessories">'+wardrobe.map(item=>{
    const owned=prefs.unlocked.includes(item.id),chosen=prefs.accessory===item.id;
    return '<button type="button" class="child-outline companion-item" data-adventure-accessory="'+item.id+'" aria-pressed="'+chosen+'" '+(owned?'':'disabled')+'><span class="companion-item-picture">'+accessoryArt(item.id)+'</span><strong>'+item.label+'</strong><span class="companion-item-status">'+(chosen?'✓ På '+displayName:owned?'Tilgjengelig':'Låst · '+item.threshold+' oppdrag')+'</span></button>';
   }).join('')+'</div>'+
   (next?'<div class="companion-next-reward"><span class="companion-next-art">'+accessoryArt(next.id)+'</span><div><strong>Neste belønning: '+next.label+'</strong><p>'+next.description+'. Låses opp ved '+next.threshold+' belønnede oppdrag i samme uke.</p></div></div>':'<p class="companion-next-reward">Du har samlet alt tilbehøret som er tilgjengelig nå!</p>')+
   '<p class="adventure-note">'+(demo?'Tilbehør og oppdrag gjelder bare denne demoen.':remote?'Tilbehør og XP synkroniseres mellom enhetene.':'Tilbehør lagres lokalt inntil felles progresjon er tilgjengelig.')+'</p></div>';

  const layoutControls=layout?'<div class="room-layout-toolbar"><button type="button" class="child-outline room-layout-toggle" data-room-layout-action="edit" aria-pressed="'+roomEditing+'">'+(roomEditing?'✓ Ferdig':'✋ Innred rommet')+'</button><small>'+layout.objects.length+' av '+MAX_ROOM_OBJECTS+' plasser</small></div>'+
   (roomEditing?'<p class="adventure-note">Dra en skatt med fingeren eller musen. Du kan også velge en skatt og trykke der den skal stå.</p><div class="room-layout-tools" role="group" aria-label="Innredningsverktøy">'+
   [['smaller','− Mindre'],['larger','+ Større'],['back','Bakover'],['front','Fremover'],['remove','Ta bort'],['undo','↶ Angre']].map(([action,label])=>'<button type="button" class="child-outline" data-room-layout-action="'+action+'" '+(input.roomBusy|| (action==='undo'?!roomUndo:!roomSelected)?'disabled':'')+'>'+label+'</button>').join('')+'</div>':'')+
   '<p class="adventure-note room-layout-status" role="status">'+esc(input.roomError||layoutMessage||(input.roomBusy?'Lagrer rommet …':''))+'</p>':'';
  const room=activeRoom?'<div class="adventure-room"><div class="companion-room-heading"><div><p class="companion-kicker">MITT MAGISKE HJEM</p><h3>'+character.home+'</h3></div><span class="companion-owned">'+activeRoom.items.length+' samlet</span></div><div class="adventure-room-scene" data-room-theme="'+character.id+'" data-room-editing="'+Boolean(roomEditing&&layout)+'">'+characterRoom(character.id)+'<button type="button" class="room-avatar-touch" data-room-avatar aria-label="Hils på '+displayName+'">'+characterArt(character.id,prefs.accessory,stage,'room-motion')+'</button>'+roomDecorLayers(character.id,activeRoom.items,layout,roomEditing,roomSelected)+'</div>'+layoutControls+roomCollectionMarkup({room:activeRoom,figure:character.id,open:collectionOpen,filter:roomFilter,previewId:roomPreview,busy:Boolean(input.roomBusy),error:input.roomError,demo})+'</div>':legacyRoom;
  const focus=document.activeElement?.closest('#child-adventure')?document.activeElement:null;
  const selector=focus?.dataset.roomDecor?'[data-room-decor="'+CSS.escape(focus.dataset.roomDecor)+'"]':focus?.dataset.roomLayoutAction?'[data-room-layout-action="'+CSS.escape(focus.dataset.roomLayoutAction)+'"]':focus?.hasAttribute('data-room-collection')?'[data-room-collection]':focus?.dataset.roomPreview?'[data-room-preview="'+CSS.escape(focus.dataset.roomPreview)+'"]':focus?.dataset.roomEquip?'[data-room-equip="'+CSS.escape(focus.dataset.roomEquip)+'"]':focus?.dataset.roomFilter?'[data-room-filter="'+CSS.escape(focus.dataset.roomFilter)+'"]':focus?.dataset.demoXp?'[data-demo-xp="'+focus.dataset.demoXp+'"]':focus?.dataset.adventureFigure?'[data-adventure-figure="'+focus.dataset.adventureFigure+'"]':focus?.dataset.adventureMission?'[data-adventure-mission="'+CSS.escape(focus.dataset.adventureMission)+'"]':focus?.dataset.adventureAction?'[data-adventure-action="'+focus.dataset.adventureAction+'"]':focus?.dataset.adventureAccessory?'[data-adventure-accessory="'+focus.dataset.adventureAccessory+'"]':null;

  const gained=settled&&hasXP&&lastXP!==null&&xp>lastXP;
  const levelUp=gained&&companionLevel(xp)>companionLevel(lastXP);
  const changedAccessory=settled&&lastAccessory!==null&&lastAccessory!==prefs.accessory;
  const newUnlock=settled&&lastUnlocked!==null&&prefs.unlocked.length>lastUnlocked;
  const feedback=levelUp?'Evolusjon! Nivå '+stage:newUnlock?'Nytt tilbehør!':gained?'+'+(xp-lastXP)+' XP':'';
  if(levelUp||newUnlock)celebrate(levelUp&&newUnlock?'both':levelUp?'level':'reward');
  if(settled){if(hasXP)lastXP=xp;lastAccessory=prefs.accessory;lastUnlocked=prefs.unlocked.length;}
  const level=hasXP?'<div class="companion-level"><div class="companion-level-line"><strong>⭐ Nivå '+stage+' · '+xp+' XP</strong><small>'+(levelState.next===null?'Maksnivå nådd!':levelState.remaining+' XP til neste evolusjon')+'</small></div><progress max="'+levelState.max+'" value="'+levelState.value+'" aria-label="'+(levelState.next===null?'Maksnivå nådd':'XP til neste evolusjon')+'" aria-valuetext="'+levelState.value+' av '+levelState.max+'"></progress></div>':'<p class="companion-level" role="status">XP er ikke tilgjengelig ennå.</p>';
  const demoControls=demo?'<section class="companion-demo-xp" aria-label="Test evolusjon"><div><strong>🧪 Test evolusjon</strong><small>Kun demo · ingen XP lagres på barnets profil.</small></div><div class="companion-demo-xp-actions">'+[['50','+50 XP'],['250','+250 XP'],['next','Neste nivå']].map(([key,label])=>'<button type="button" class="child-outline sk-action sk-action--utility" data-demo-xp="'+key+'" '+(levelState.next===null?'disabled':'')+'>'+label+'</button>').join('')+'</div></section>':'';
  host.innerHTML='<div data-companion-theme="'+character.id+'" data-companion-busy="'+Boolean(input.companionBusy)+'" class="adventure-card'+(gained||changedAccessory||newUnlock?' companion-celebrate':'')+(levelUp?' companion-evolution':'')+'">'+'<div class="adventure-tabs"><button type="button" class="child-outline" data-adventure-action="map" aria-pressed="'+(view==='map')+'"><span aria-hidden="true">🗺️ </span>Ukens eventyr</button><button type="button" class="child-outline" data-adventure-action="room" aria-pressed="'+(view==='room')+'"><span aria-hidden="true">🏡 </span>Rommet mitt</button></div>'+'<div class="adventure-header"><div class="companion-hero-copy"><p class="companion-kicker">DIN SKOLEKOMPIS</p><h2>Hei, jeg er '+displayName+'!</h2><p>'+message+'</p>'+'</div><div class="companion-portrait">'+portrait()+(feedback?'<span class="companion-feedback" role="status">'+feedback+'</span>':'')+'</div></div>'+level+demoControls+
   (expedition.total>0?'<div class="adventure-meter"><div class="companion-week-line"><strong>🗺️ Ukens eventyr</strong><span>'+expedition.done+' av '+expedition.total+' oppdrag</span></div><progress max="100" value="'+percent+'" aria-label="Ukens fullførte oppdrag"></progress></div>':'')+
   (view==='room'?room:plannedPanel+map+freePanel+quizCards+(finaleState.visible?finale:''))+'</div>';
  const art=host.querySelector('.expedition-weekly-image');
  if(art){const ready=()=>{if(art.naturalWidth>0)art.parentElement?.setAttribute('data-image-ready','true');};const failed=()=>{imageFailedWeek=packKey(input.calendar);art.remove();};art.addEventListener('load',ready,{once:true});art.addEventListener('error',failed,{once:true});if(art.complete){if(art.naturalWidth)ready();else failed();}}
  host.querySelectorAll('.room-free-decor').forEach(el=>paintRoomObject(el));
  const inventory=host.querySelector('.room-inventory-grid');if(inventory)inventory.scrollTop=roomCollectionScroll;
  if(!demo&&previousRoom&&input.room&&!input.roomBusy&&((previousRoom.layouts&&layout&&roomLayoutFor(previousRoom,character.id).objects.length<layout.objects.length)||previousRoom.items.some(i=>!i.equipped&&input.room.items.some(n=>n.item_id===i.item_id&&n.equipped)))&&motionAllowed&&!motionQuery.matches)host.querySelector('[data-room-avatar]')?.classList.add('room-avatar-wave');
  updateMotion();

  if(input.companionError)host.insertAdjacentHTML('beforeend','<p role="status" class="adventure-note">'+esc(input.companionError)+'</p>');
  if(input.companionBusy)host.querySelectorAll('[data-adventure-accessory],[data-adventure-action="enable"],[data-adventure-action="disable"]').forEach(b=>b.disabled=true);
  if(selector)host.querySelector(selector)?.focus({preventScroll:true});
 }
 function paintRoomObject(el,object=null){
  const o=object||{x:Number(el.dataset.roomX),y:Number(el.dataset.roomY),size:Number(el.dataset.roomSize),z:Number(el.dataset.roomZ)};
  el.style.setProperty('--room-x',o.x+'%');el.style.setProperty('--room-y',o.y+'%');
  el.style.setProperty('--room-size',String(o.size/100));el.style.zIndex=String(o.z+3);
 }
 function currentLayout(){
  const room=demo?roomDemo:last?.room;
  return room?.layouts?roomLayoutFor(room,prefs.figure):null;
 }
 function saveLayout(objects,{undo=false}={}){
  const room=demo?roomDemo:last?.room,layout=currentLayout();
  if(!layout||!objects||last.roomBusy)return;
  if(!undo)roomUndo=structuredClone(layout.objects);else roomUndo=null;
  layoutMessage='';if(!objects.some(o=>o.id===roomSelected))roomSelected='';
  if(demo){roomDemo={...room,layouts:{...room.layouts,[prefs.figure]:{revision:layout.revision+1,objects}}};render(last);if(objects.length>layout.objects.length&&motionAllowed&&!motionQuery.matches)host.querySelector('[data-room-avatar]')?.classList.add('room-avatar-wave');}
  else onRoomAction({action:'room-layout',theme:prefs.figure,revision:layout.revision,objects});
 }
 function positionInScene(e,scene){
  const b=scene.getBoundingClientRect();
  return {x:(e.clientX-b.left)/b.width*100,y:(e.clientY-b.top)/b.height*100};
 }
 host.addEventListener('pointerdown',e=>{
  const el=e.target.closest('.room-free-decor'),scene=el?.closest('.adventure-room-scene');
  if(!el||!scene||!roomEditing||last?.roomBusy||e.button!==0)return;
  const obj=currentLayout()?.objects.find(o=>o.id===el.dataset.roomDecor);if(!obj)return;
  e.preventDefault();roomSelected=obj.id;
  const p=positionInScene(e,scene);roomDrag={el,scene,id:e.pointerId,object:obj,start:p,next:obj,moved:false};
  el.setPointerCapture(e.pointerId);host.querySelectorAll('.room-free-decor').forEach(n=>{n.classList.toggle('room-decor-selected',n===el);n.setAttribute('aria-pressed',String(n===el));});
 });
 host.addEventListener('pointermove',e=>{
  const drag=roomDrag;if(!drag||drag.id!==e.pointerId)return;
  const p=positionInScene(e,drag.scene);
  if(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)<1&&!drag.moved)return;
  drag.moved=true;drag.next=normalizeRoomObject({...drag.object,x:drag.object.x+p.x-drag.start.x,y:drag.object.y+p.y-drag.start.y});
  paintRoomObject(drag.el,drag.next);
 });
 host.addEventListener('pointerup',e=>{
  const drag=roomDrag;if(!drag||drag.id!==e.pointerId)return;
  roomDrag=null;
  if(drag.moved)saveLayout(changeRoomObject(currentLayout().objects,drag.object.id,drag.next));
  else render(last);
 });
 host.addEventListener('pointercancel',()=>{if(roomDrag){roomDrag=null;render(last);}});
 host.addEventListener('keydown',e=>{
  const el=e.target.closest('.room-free-decor');if(!el||!roomEditing||last?.roomBusy)return;
  const obj=currentLayout()?.objects.find(o=>o.id===el.dataset.roomDecor);if(!obj)return;
  const directions={ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,-3],ArrowDown:[0,3]};
  if(e.key==='Enter'||e.key===' '){e.preventDefault();roomSelected=obj.id;render(last);host.querySelector('[data-room-decor="'+CSS.escape(obj.id)+'"]')?.focus({preventScroll:true});}
  else if(directions[e.key]){e.preventDefault();roomSelected=obj.id;const [dx,dy]=directions[e.key];saveLayout(changeRoomObject(currentLayout().objects,obj.id,{x:obj.x+dx,y:obj.y+dy}));}
 });
 host.addEventListener('input',e=>{if(e.target.id==='companion-name')nameDraft=e.target.value;});
 host.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!last?.child||!prefs)return;
  if(!button){const scene=e.target.closest('.adventure-room-scene');if(scene&&roomEditing&&roomSelected&&!e.target.closest('.room-free-decor')&&!last.roomBusy){const layout=currentLayout();if(layout)saveLayout(changeRoomObject(layout.objects,roomSelected,positionInScene(e,scene)));}return;}
  if(validFigure(button.dataset.companionVoice)){const figure=button.dataset.companionVoice;previewVoice.speak(VOICE_PROFILES[figure].sample,figure,last.child.grade,1);return;}
  previewVoice.stop();
  const remote=!demo&&Boolean(last.companion);
  const action=button.dataset.adventureAction;
  const activeRoom=demo?roomDemo:last.room;
  if(activeRoom&&button.dataset.roomLayoutAction){
   const action=button.dataset.roomLayoutAction,layout=currentLayout();if(!layout||last.roomBusy)return;
   if(action==='edit'){roomEditing=!roomEditing;roomSelected='';render(last);return;}
   if(action==='undo'&&roomUndo){saveLayout(roomUndo,{undo:true});return;}
   const obj=layout.objects.find(o=>o.id===roomSelected);if(!obj)return;
   if(action==='remove'){saveLayout(layout.objects.filter(o=>o.id!==obj.id));return;}
   const patch=action==='smaller'?{size:obj.size-10}:action==='larger'?{size:obj.size+10}:action==='front'?{z:Math.min(MAX_ROOM_OBJECTS,obj.z+1)}:action==='back'?{z:Math.max(1,obj.z-1)}:null;
   if(patch)saveLayout(changeRoomObject(layout.objects,obj.id,patch));return;
  }
  if(activeRoom&&button.hasAttribute('data-room-avatar')){if(!motionAllowed||motionQuery.matches)return;button.classList.remove('room-avatar-wave');void button.offsetWidth;button.classList.add('room-avatar-wave');return;}
  if(activeRoom&&button.hasAttribute('data-room-collection')){collectionOpen=!collectionOpen;roomPreview='';render(last);return;}
  if(activeRoom&&button.dataset.roomFilter){const filter=button.dataset.roomFilter;if(['all','equipped','weekly','new'].includes(filter)||Object.hasOwn(ROOM_CATEGORIES,filter)){roomFilter=filter;roomPreview='';render(last);}return;}
  if(activeRoom&&button.dataset.roomPreview){if(activeRoom.items.some(i=>i.item_id===button.dataset.roomPreview)){roomPreview=button.dataset.roomPreview;render(last);}return;}
  if(activeRoom&&button.hasAttribute('data-room-preview-close')){const previous=roomPreview;roomPreview='';render(last);host.querySelector('[data-room-preview="'+CSS.escape(previous)+'"]')?.focus({preventScroll:true});return;}
  if(activeRoom&&button.dataset.roomEquip){const item=activeRoom.items.find(i=>i.item_id===button.dataset.roomEquip);if(!item||last.roomBusy||button.disabled)return;
   const layout=currentLayout();if(layout){const objects=toggleRoomObject(layout.objects,item.item_id,prefs.figure,item.slot);if(!objects){layoutMessage='Rommet er fullt. Ta bort en skatt først.';render(last);return;}roomSelected=objects.some(o=>o.id===item.item_id)?item.item_id:'';saveLayout(objects);return;}
   if(demo){roomDemo=demoRoomEquip(roomDemo,item.item_id,!item.equipped);render(last);if(!item.equipped&&motionAllowed&&!motionQuery.matches)host.querySelector('[data-room-avatar]')?.classList.add('room-avatar-wave');}else onRoomAction({action:'room-equip',item:item.item_id,equipped:!item.equipped});return;
  }
  if(activeRoom&&button.hasAttribute('data-room-claim')){if(last.roomBusy||button.disabled)return;
   if(demo){const model=adventureProgress(last);if(model&&activeRoom.year===last.calendar.year&&activeRoom.week===last.calendar.week){roomDemo=demoRoomClaim(roomDemo,{done:model.done,total:model.total,verified:true});render(last);}}
   else onRoomAction({action:'room-claim'});return;
  }
  if(demo&&roomDemo&&button.dataset.roomDemo){
   if(button.dataset.roomDemo==='gift'){roomDemo=demoRoomClaim(roomDemo,{done:1,total:1,verified:true});}
   else{const current=new Date(dayDate(roomDemo.year,roomDemo.week,0)+'T12:00:00Z');current.setUTCDate(current.getUTCDate()+(button.dataset.roomDemo==='next'?7:-7));const w=roomWeek(current);if(ROOM_CATALOG.some(i=>i.year===w.year&&i.week===w.week))roomDemo={...roomDemo,year:w.year,week:w.week,returnItem:undefined};}
   render(last);return;
  }
  if(button.dataset.demoXp!==undefined){
   if(!demo||!prefs.enabled||last.busy||last.companionBusy||button.disabled)return;
   const current=demoXP+(last.demoBonusXP||0)+demoTestXP,level=companionLevelProgress(current);
   if(level.next===null)return;
   const add=button.dataset.demoXp==='next'?level.remaining:button.dataset.demoXp==='50'?50:button.dataset.demoXp==='250'?250:0;
   // Purely in-memory and capped at the final evolution; never touches checklist or reward storage.
   if(add>0){const max=EVOLUTION_XP.at(-1);demoTestXP+=Math.min(add,Math.max(0,max-current));render(last);}
   return;
  }
  if(validFigure(button.dataset.adventureOnboard)){if(last.companionBusy)return;const name=normalizeCompanionName(nameDraft);if(name===null){host.querySelector('#companion-name')?.focus();return;}if(remote){onPrefs({figure:button.dataset.adventureOnboard,onboard:true,name});return;}prefs={...prefs,figure:button.dataset.adventureOnboard,enabled:true,chosen:true,name};persist();render(last);}
  else if(action==='enable'||action==='disable'){if(last.companionBusy)return;if(action==='disable')close();if(remote){onPrefs({enabled:action==='enable'});return;}prefs={...prefs,enabled:action==='enable',chosen:true};persist();render(last);}
  else if(action==='map'||action==='room'){view=action;roomEditing=false;roomSelected='';render(last);host.scrollTop=0;}
  else if(validFigure(button.dataset.adventureFigure)){if(last.companionBusy)return;if(remote){onPrefs({figure:button.dataset.adventureFigure});return;}prefs={...prefs,figure:button.dataset.adventureFigure};persist();render(last);}
  else if(action==='quiz-en'||action==='quiz-nb'){close();onQuiz(action.slice(5));}
  else if(action==='finale'&&!button.disabled)onFinale();
  else if(action==='homework'||action==='packing'){close();onOpenChecklist(action);}
  else if(button.dataset.adventureMission&&!last.busy){
   const model=adventureProgress(last);
   const mission=allAdventureMissions(model).find(m=>m.key===button.dataset.adventureMission);
   if(mission)onToggleMission(mission.key,!mission.done);
  }
  else if(prefs.unlocked.includes(button.dataset.adventureAccessory)){if(last.companionBusy)return;if(remote){onPrefs({accessory:button.dataset.adventureAccessory});return;}prefs={...prefs,accessory:button.dataset.adventureAccessory};persist();render(last);}
 });
 return {render,close,celebrate,openSection,refreshMotion:updateMotion,helperCompanion:()=>prefs?.enabled?{figure:prefs.figure,name:prefs.name,enabled:true,xp:(last?.busy||last?.companionBusy)&&lastXP!==null?lastXP:demo?demoXP+(last?.demoBonusXP||0)+demoTestXP:(last?.companion?.xp||0)}:null};
}
