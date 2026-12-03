/** PDF-grounded English and Norwegian quiz for a single child's device.
 * Reuses the ordinary Skoleuka quiz and practice engines, with no external AI.
 */
import {quizItems,buildQuizRounds,isQuizAnswerCorrect,quizExpected} from '../shared/word-quiz-core.mjs';
import {createWordSpeech,createQuizChimes,quizAudioSettings} from '../shared/word-quiz-audio.mjs';
import {createHelperVoice,companionVoiceProfile} from './child-helper-voice.mjs';
import {quizReaction,quizMessage} from './quiz-companion-core.mjs';
import {characterArt} from './companion-art.mjs';
import {figureFor,validFigure} from './companion-characters.mjs';
import {companionLevel} from './child-adventure-core.mjs';
import {syncFrameMotion} from './companion-frame-motion.mjs';
import {quizMission} from './companion-bonus-core.mjs';
import {practiceKey,practiceRoundId,newPractice,restorePractice,practiceAnswer,practiceNext,practiceSummary} from '../shared/word-practice-core.mjs';

const $=id=>document.getElementById(id);
let state={items:[],rounds:[],session:null,language:'',key:''},peekTimer=null;
let quizStorage=null,demoMode=false,onMissionComplete=async()=>false;
let quizCompanion=null,quizMotion=false,quizVisible=false,avatarKey='',reactionKey='';
function syncQuizMotion(){
 const card=$('child-quiz-companion');if(!card)return;
 const active=Boolean(state.session&&quizVisible&&quizMotion&&!document.hidden&&!card.hidden);
 card.dataset.motion=String(active);syncFrameMotion(card,active);
}
export function setQuizMotion(enabled){quizMotion=Boolean(enabled);syncQuizMotion();}
export function refreshQuizCompanion(companion){if(quizCompanion?.figure!==companion?.figure||!companion?.enabled)avatarVoice.stop();quizCompanion=companion;paintCompanion();}
function paintCompanion(){
 const card=$('child-quiz-companion');if(!card)return;
 const chosen=quizCompanion?.enabled&&validFigure(quizCompanion.figure)?figureFor(quizCompanion.figure):null;
 card.hidden=!chosen||!state.session;
 if(card.hidden){syncQuizMotion();return;}
 const level=companionLevel(quizCompanion.xp),key=chosen.id+':'+level;
 if(avatarKey!==key){$('child-quiz-avatar').innerHTML=characterArt(chosen.id,'scarf',level,'room-motion');avatarKey=key;}
 card.dataset.figure=chosen.id;
 $('child-quiz-companion-name').textContent=quizCompanion.name||chosen.name;
 const kind=quizReaction(state.session,state.mission),nextKey=kind+':'+state.session.index+':'+state.session.answers.length;
 if(reactionKey!==nextKey){card.dataset.reaction=kind;$('child-quiz-companion-message').textContent=quizMessage(kind,state.session.index);reactionKey=nextKey;const avatar=$('child-quiz-avatar');avatar.classList.remove('quiz-reaction');void avatar.offsetWidth;avatar.classList.add('quiz-reaction');}
 syncQuizMotion();
}
const AUDIO_KEY='skoleuka.child.quiz-audio.v1',AVATAR_AUDIO_KEY='skoleuka.child.avatar-reactions.v1';
let avatarAuto=false;
const avatarVoice=createHelperVoice({onState:status=>{const node=$('child-quiz-companion-voice-status');if(node)node.textContent=status==='speaking'?'Snakker …':status==='unavailable'||status==='error'?'Ingen lokal norsk stemme tilgjengelig.':'';}});
function speakReaction(automatic=false){
 if(!quizCompanion?.enabled||!validFigure(quizCompanion.figure)||!state.session||document.hidden||(automatic&&(!avatarAuto||!quizInView)))return false;
 const message=$('child-quiz-companion-message').textContent;
 voice.stop();chimes.stop();
 return avatarVoice.speak(message,quizCompanion.figure,state.context?.grade,companionLevel(quizCompanion.xp));
}
function celebrateWithVoice(kind){if(!speakReaction(true)&&kind)playChime(kind);}
let audioSettings=quizAudioSettings(),audioObserver=null,quizInView=false,audioGeneration=0;
const chimes=createQuizChimes();
const voice=createWordSpeech({onState:status=>{
 const node=$('child-quiz-audio-status');if(!node)return;
 node.textContent=status==='speaking'?'Spiller av ordet …':status==='unavailable'||status==='error'?'Opplesing er ikke tilgjengelig på denne enheten. Bruk «Se ordet» ved lytte- og hukommelsesoppgaver.':'';
 if(status==='ended'&&state.session?.phase==='question'&&!peekTimer)$('child-quiz-answer').disabled=false;
}});
function stopQuizAudio(){audioGeneration++;voice.stop();avatarVoice.stop();chimes.stop();const node=$('child-quiz-audio-status');if(node)node.textContent='';}
function saveAudioSettings(){try{storage().setItem(AUDIO_KEY,JSON.stringify(audioSettings));}catch{}}
function paintAudioSettings(){
 $('child-quiz-speech-enabled').checked=audioSettings.speech;$('child-quiz-speed').value=audioSettings.speed;$('child-quiz-speed').disabled=!audioSettings.speech;$('child-quiz-effects').checked=audioSettings.effects;
 $('child-quiz-speak').hidden=!(state.session?.phase==='question'&&audioSettings.speech&&voice.supported());
}
function playChime(kind){const generation=audioGeneration;if(audioSettings.effects&&!document.hidden&&quizInView){void chimes.enable().then(ok=>{if(ok&&generation===audioGeneration&&audioSettings.effects&&quizInView&&state.session&&!document.hidden)chimes.play(kind);});}}
const storage=()=>quizStorage??localStorage;
const store=()=>{try{if(state.key&&state.session&&!state.mission)storage().setItem(state.key,JSON.stringify(state.session));}catch{}};
const byRound=id=>state.rounds.find(round=>practiceRoundId(round)===id);
export function leaveQuizView(){
 stopQuizAudio();
 if(peekTimer){hidePeek();if(state.session?.phase==='question')$('child-quiz-answer').disabled=true;}
 quizVisible=false;quizInView=false;syncQuizMotion();
}
function hidePeek(){if(peekTimer)clearTimeout(peekTimer);peekTimer=null;$('child-quiz-preview').hidden=true;$('child-quiz-peek').disabled=false;$('child-quiz-answer').disabled=false;}
function getRound(){return state.session?byRound(state.session.queue[state.session.index]):null;}
function questionFor(round){
 if(round.kind==='recognize')return 'Hva betyr «'+round.word+'» på norsk?';
 if(round.kind==='meaning')return 'Hva betyr «'+round.word+'» på norsk?';
 if(round.kind==='vowels')return 'Hvilke vokaler finnes i «'+round.word+'», i riktig rekkefølge?';
 if(round.kind==='listen')return 'Hør ordet og skriv det slik det staves.';
 return 'Se ordet kort eller hør ordet, og skriv det riktig.';
}
function paint(){
 const s=state.session,round=getRound(),game=$('child-quiz-game');
 game.hidden=!s;
 $('child-quiz-choose').hidden=Boolean(s);
 paintCompanion();paintAudioSettings();
 if(!s)return;
 const count=s.queue.length;
 const summary=practiceSummary(s,state.rounds),completed=s.answers.length,ended=s.phase==='done',answered=s.phase==='answered';
 const panel=$('child-quiz-section');panel.dataset.quizLanguage=state.language;panel.dataset.quizPhase=s.phase;
 $('child-quiz-stat-correct').textContent=String(summary.correct);
 $('child-quiz-stat-progress').textContent=completed+' / '+count;
 $('child-quiz-stat-weak').textContent=String(summary.weak);
 $('child-quiz-track').value=ended?100:Math.round(100*completed/count);
 $('child-quiz-kind').textContent=ended?'Økten er fullført':({recognize:'Velg riktig betydning',meaning:'Oversett ordet',vowels:'Finn vokalene',listen:'Lytt og skriv',memory:'Husk og skriv'}[round?.kind]||'Ordøving');
 $('child-quiz-mission').hidden=!state.mission;
 $('child-quiz-mission').textContent=state.mission?.claimed?'✓ XP-belønning hentet':'⭐ Quizoppdrag · +10 XP';
 $('child-quiz-feedback').dataset.result=answered?(s.answers.at(-1)?.ok?'correct':'retry'):ended?'done':'';
 $('child-quiz-progress').textContent=s.phase==='done'?'🏆 Du er ferdig! '+s.answers.filter(x=>x.ok).length+
  ' riktige svar.':'Oppgave '+(s.index+1)+' av '+count+' · ⭐ '+s.answers.filter(x=>x.ok).length+' riktige';
 $('child-quiz-question').textContent=round?questionFor(round):
  'Flott jobbet! Øv gjerne en gang til på ordene du syntes var vanskelige.';
 $('child-quiz-form').hidden=ended||answered||round?.kind==='recognize';
 $('child-quiz-options').hidden=ended||answered||round?.kind!=='recognize';
 $('child-quiz-peek').hidden=ended||answered||!['memory','listen'].includes(round?.kind);
 $('child-quiz-next').hidden=!answered&&!ended;
 $('child-quiz-next').textContent=ended?(state.mission&&!state.mission.claimed?'Hent quizbelønning':'Start på nytt'):'Neste oppgave →';
 $('child-quiz-next').disabled=Boolean(state.mission?.busy);
 $('child-quiz-feedback').textContent=answered?
  (s.answers.at(-1)?.ok?'✅ Riktig! Bra jobbet!':'Prøv å huske: '+quizExpected(round)):
  ended?(state.mission?state.mission.claimed?'Quizoppdrag fullført!':state.mission.error||'Hent belønningen for øvingen din.':demoMode?'Økten gjelder bare denne demoen.':'Økten er lagret på denne enheten.'):'';
 if(round&&!answered&&!ended){
  $('child-quiz-answer').disabled=['memory','listen'].includes(round.kind);
  $('child-quiz-answer').value='';
  $('child-quiz-answer').placeholder=round.kind==='vowels'?'Skriv vokalene':'Skriv ditt svar';
  if(round.kind==='recognize')$('child-quiz-options').innerHTML=(round.choices||[]).map((text,i)=>
   '<button class="sk-action sk-action--choice" type="button" data-child-quiz-choice="'+i+'"></button>').join('');
  if(round.kind==='recognize')$('child-quiz-options').querySelectorAll('button').forEach((b,i)=>{
   b.textContent=round.choices[i];
  });
 }
}
function saveAnswer(value){
 const round=getRound();
 if(!round||state.session.phase!=='question'||!String(value).trim())return;
 if(state.mission&&state.session.index<state.session.baseCount)state.mission.answers.push(String(value).trim());
 const correct=isQuizAnswerCorrect(round,value);
 state.session=practiceAnswer(state.session,correct);
 stopQuizAudio();store();hidePeek();paint();celebrateWithVoice(correct?'correct':null);
}
export function initChildQuiz({storage:provided,demo=false,onComplete}={}){
 onMissionComplete=onComplete??(async()=>false);
 quizStorage=provided??null;demoMode=demo;
 try{audioSettings=quizAudioSettings(JSON.parse(storage().getItem(AUDIO_KEY)||'null'));}catch{audioSettings=quizAudioSettings();}
 try{avatarAuto=storage().getItem(AVATAR_AUDIO_KEY)==='on';}catch{}
 $('child-quiz-avatar-auto').checked=avatarAuto;
 $('child-quiz-avatar-auto').addEventListener('change',()=>{avatarAuto=$('child-quiz-avatar-auto').checked;avatarVoice.stop();try{storage().setItem(AVATAR_AUDIO_KEY,avatarAuto?'on':'off');}catch{}});
 $('child-quiz-companion-speak').addEventListener('click',()=>{stopQuizAudio();speakReaction();});
 document.addEventListener('click',e=>{if(e.target.closest('#companion-launcher,[data-child-help-task]'))stopQuizAudio();},true);
 paintAudioSettings();
 $('child-quiz-speech-enabled').addEventListener('change',()=>{audioSettings.speech=$('child-quiz-speech-enabled').checked;stopQuizAudio();saveAudioSettings();paintAudioSettings();});
 $('child-quiz-speed').addEventListener('change',()=>{audioSettings.speed=$('child-quiz-speed').value==='slow'?'slow':'normal';stopQuizAudio();saveAudioSettings();paintAudioSettings();});
 $('child-quiz-effects').addEventListener('change',()=>{audioSettings.effects=$('child-quiz-effects').checked;saveAudioSettings();if(audioSettings.effects)void chimes.enable();else stopQuizAudio();});
 $('child-quiz-speak').addEventListener('click',()=>{const round=getRound();if(!round||state.session.phase!=='question'||!audioSettings.speech)return;hidePeek();if(['listen','memory'].includes(round.kind))$('child-quiz-answer').disabled=true;stopQuizAudio();const profile=quizCompanion?.enabled?companionVoiceProfile(quizCompanion.figure,companionLevel(quizCompanion.xp),{grade:state.context?.grade,speed:audioSettings.speed,word:true}):null;voice.speak(round.word,round.language,audioSettings.speed,profile);});
 if(typeof IntersectionObserver==='function'){audioObserver=new IntersectionObserver(entries=>{quizInView=entries[0]?.isIntersecting===true;$('child-quiz-section').dataset.quizInView=String(quizInView);if(!quizInView)stopQuizAudio();});audioObserver.observe($('child-quiz-game'));}else{quizInView=true;$('child-quiz-section').dataset.quizInView='true';}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopQuizAudio();});window.addEventListener('pagehide',stopQuizAudio);
 const card=$('child-quiz-companion');if(card&&typeof IntersectionObserver==='function'){new IntersectionObserver(entries=>{quizVisible=entries[0]?.isIntersecting===true;syncQuizMotion();}).observe(card);}else quizVisible=true;
 document.addEventListener('visibilitychange',syncQuizMotion);
 window.addEventListener('pagehide',()=>{quizVisible=false;syncQuizMotion();});
 $('child-quiz-choose').addEventListener('click',event=>{
  const button=event.target.closest('[data-child-quiz-language]');
  if(!button)return;
  stopQuizAudio();hidePeek();const lang=button.dataset.childQuizLanguage;state.mission=null;reactionKey='';
  state.language=lang;
  state.rounds=buildQuizRounds(state.items,lang);
  const context=state.context;
  state.key=practiceKey(context,lang,state.items);
  let saved=null;
  try{saved=restorePractice(storage().getItem(state.key),state.rounds);}catch{}
  state.session=saved?.phase==='done'?newPractice(state.rounds,saved.weak):saved||newPractice(state.rounds);
  store();paint();
 });
 $('child-quiz-form').addEventListener('submit',event=>{
  event.preventDefault();if(!$('child-quiz-answer').disabled)saveAnswer($('child-quiz-answer').value.trim());
 });
 $('child-quiz-options').addEventListener('click',event=>{
  const button=event.target.closest('[data-child-quiz-choice]');
  const round=getRound();if(!button||!round)return;
  saveAnswer(round.choices?.[Number(button.dataset.childQuizChoice)]||'');
 });
 $('child-quiz-next').addEventListener('click',async()=>{
  stopQuizAudio();hidePeek();
  if(state.session?.phase==='done'&&state.mission&&!state.mission.claimed){
   const mission=state.mission;if(mission.busy)return;
   mission.busy=true;mission.error='';paint();
   try{mission.claimed=Boolean(await onMissionComplete({bonus:state.language,revision:mission.revision,answers:[...mission.answers],...state.context}));}
   catch{mission.claimed=false;}
   finally{mission.busy=false;if(!mission.claimed)mission.error='Belønningen kunne ikke hentes. Prøv igjen.';else mission.answers=[];if(state.mission===mission){paint();if(mission.claimed)celebrateWithVoice('reward');}}
   return;
  }
  if(state.session?.phase==='done'){state.mission=null;state.key=practiceKey(state.context,state.language,state.items);state.session=newPractice(state.rounds);}
  else state.session=practiceNext(state.session);
  store();paint();if(state.session?.phase==='done')celebrateWithVoice('done');else speakReaction(true);
 });
 $('child-quiz-pause').addEventListener('click',()=>{
  stopQuizAudio();hidePeek();state.mission=null;state.session=null;paintCompanion();$('child-quiz-section').dataset.quizLanguage='';$('child-quiz-section').dataset.quizPhase='';$('child-quiz-game').hidden=true;
  $('child-quiz-choose').hidden=false;
 });
 $('child-quiz-peek').addEventListener('click',()=>{
  const round=getRound();if(!round)return;
  stopQuizAudio();hidePeek();$('child-quiz-preview').textContent=round.word;$('child-quiz-answer').disabled=true;
  $('child-quiz-preview').hidden=false;
  $('child-quiz-peek').disabled=true;
  peekTimer=setTimeout(()=>{
   $('child-quiz-preview').hidden=true;$('child-quiz-peek').disabled=false;
   $('child-quiz-answer').disabled=false;$('child-quiz-answer').focus();peekTimer=null;
  },4000);
 });
}
export function renderChildQuiz(vocabulary,{child,school,grade,year,week}){
 const items=quizItems(vocabulary||[]);
 const key=JSON.stringify([child?.id,school,grade,year,week,items]);
 if(state.scopeKey===key)return;
 stopQuizAudio();hidePeek();$('child-quiz-peek').disabled=false;
 reactionKey='';
 state={items,vocabulary,rounds:[],session:null,language:'',key:'',scopeKey:key,
  context:{childId:child?.id,school,grade,year,week}};
 paintCompanion();
 const choices=['en','nb'].filter(lang=>items.some(item=>item.language===lang));
 $('child-quiz-section').hidden=!choices.length;
 $('child-quiz-game').hidden=true;
 $('child-quiz-section').dataset.quizLanguage='';$('child-quiz-section').dataset.quizPhase='';
 $('child-quiz-choose').hidden=false;
 $('child-quiz-choose').innerHTML=choices.map(lang=>{
  const rounds=buildQuizRounds(items,lang),count=items.filter(i=>i.language===lang).length;
  let saved=null;try{saved=restorePractice(storage().getItem(practiceKey(state.context,lang,items)),rounds);}catch{}
  const label=saved&&saved.phase!=='done'?'Fortsett øving':'Start øving';
  return '<button type="button" class="child-quiz-language-card sk-action sk-action--choice" data-child-quiz-language="'+lang+'"><span class="child-quiz-language-icon" aria-hidden="true">'+(lang==='en'?'<svg viewBox="0 0 60 36" focusable="false"><rect width="60" height="36" fill="#21468b"/><path d="M0 0L60 36M60 0L0 36" stroke="#fff" stroke-width="8"/><path d="M0 0L60 36M60 0L0 36" stroke="#c8102e" stroke-width="3"/><path d="M30 0V36M0 18H60" stroke="#fff" stroke-width="12"/><path d="M30 0V36M0 18H60" stroke="#c8102e" stroke-width="7"/></svg>':'<svg viewBox="0 0 44 32" focusable="false"><rect width="44" height="32" fill="#ba0c2f"/><path d="M14 0V32M0 16H44" stroke="#fff" stroke-width="8"/><path d="M14 0V32M0 16H44" stroke="#00205b" stroke-width="4"/></svg>')+'</span><span class="child-quiz-language-copy"><strong>'+(lang==='en'?'Engelsk quiz':'Norsk ordøving')+'</strong><small>'+count+' ord · '+rounds.length+' oppgaver</small></span><span class="child-quiz-language-start">'+label+' →</span></button>';
 }).join('');
}

/** Start the reward-bearing exercise in the existing quiz UI. Raw answers live only in memory. */
export function startAdventureQuiz(language){
 const quiz=quizMission(state.vocabulary,language);if(!quiz)return false;
 stopQuizAudio();hidePeek();$('child-quiz-peek').disabled=false;
 reactionKey='';state.language=language;state.rounds=quiz.rounds;state.key='';
 state.session=newPractice(quiz.rounds);state.mission={revision:quiz.revision,answers:[],claimed:false,busy:false,error:''};
 paint();$('child-quiz-section').scrollIntoView({block:'start'});
 $('child-quiz-title').setAttribute('tabindex','-1');$('child-quiz-title').focus({preventScroll:true});
 return true;
}
