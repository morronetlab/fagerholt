/** PDF-grounded English and Norwegian quiz for a single child's device.
 * Reuses the ordinary Skoleuka quiz and practice engines, with no external AI.
 */
import {quizItems,buildQuizRounds,isQuizAnswerCorrect,quizExpected} from '../shared/word-quiz-core.mjs';
import {quizMission} from './companion-bonus-core.mjs';
import {practiceKey,practiceRoundId,newPractice,restorePractice,practiceAnswer,practiceNext,practiceSummary} from '../shared/word-practice-core.mjs';

const $=id=>document.getElementById(id);
let state={items:[],rounds:[],session:null,language:'',key:''},peekTimer=null;
let quizStorage=null,demoMode=false,onMissionComplete=async()=>false;
const storage=()=>quizStorage??localStorage;
const store=()=>{try{if(state.key&&state.session&&!state.mission)storage().setItem(state.key,JSON.stringify(state.session));}catch{}};
const byRound=id=>state.rounds.find(round=>practiceRoundId(round)===id);
function hidePeek(){if(peekTimer)clearTimeout(peekTimer);peekTimer=null;$('child-quiz-preview').hidden=true;$('child-quiz-peek').disabled=false;}
function getRound(){return state.session?byRound(state.session.queue[state.session.index]):null;}
function questionFor(round){
 if(round.kind==='recognize')return 'Hva betyr «'+round.word+'» på norsk?';
 if(round.kind==='meaning')return 'Hva betyr «'+round.word+'» på norsk?';
 if(round.kind==='vowels')return 'Hvilke vokaler finnes i «'+round.word+'», i riktig rekkefølge?';
 if(round.kind==='listen')return 'Lytt til ordet «'+round.word+'» og skriv det slik det staves.';
 return 'Se ordet kort, skjul det og skriv det riktig.';
}
function paint(){
 const s=state.session,round=getRound(),game=$('child-quiz-game');
 game.hidden=!s;
 $('child-quiz-choose').hidden=Boolean(s);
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
 state.session=practiceAnswer(state.session,isQuizAnswerCorrect(round,value));
 store();hidePeek();paint();
}
export function initChildQuiz({storage:provided,demo=false,onComplete}={}){
 onMissionComplete=onComplete??(async()=>false);
 quizStorage=provided??null;demoMode=demo;
 $('child-quiz-choose').addEventListener('click',event=>{
  const button=event.target.closest('[data-child-quiz-language]');
  if(!button)return;
  const lang=button.dataset.childQuizLanguage;state.mission=null;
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
  event.preventDefault();saveAnswer($('child-quiz-answer').value.trim());
 });
 $('child-quiz-options').addEventListener('click',event=>{
  const button=event.target.closest('[data-child-quiz-choice]');
  const round=getRound();if(!button||!round)return;
  saveAnswer(round.choices?.[Number(button.dataset.childQuizChoice)]||'');
 });
 $('child-quiz-next').addEventListener('click',async()=>{
  if(state.session?.phase==='done'&&state.mission&&!state.mission.claimed){
   const mission=state.mission;if(mission.busy)return;
   mission.busy=true;mission.error='';paint();
   try{mission.claimed=Boolean(await onMissionComplete({bonus:state.language,revision:mission.revision,answers:[...mission.answers],...state.context}));}
   catch{mission.claimed=false;}
   finally{mission.busy=false;if(!mission.claimed)mission.error='Belønningen kunne ikke hentes. Prøv igjen.';else mission.answers=[];if(state.mission===mission)paint();}
   return;
  }
  if(state.session?.phase==='done'){state.mission=null;state.key=practiceKey(state.context,state.language,state.items);state.session=newPractice(state.rounds);}
  else state.session=practiceNext(state.session);
  store();paint();
 });
 $('child-quiz-pause').addEventListener('click',()=>{
  hidePeek();state.mission=null;state.session=null;$('child-quiz-section').dataset.quizLanguage='';$('child-quiz-section').dataset.quizPhase='';$('child-quiz-game').hidden=true;
  $('child-quiz-choose').hidden=false;
 });
 $('child-quiz-peek').addEventListener('click',()=>{
  const round=getRound();if(!round)return;
  hidePeek();$('child-quiz-preview').textContent=round.word;
  $('child-quiz-preview').hidden=false;
  $('child-quiz-peek').disabled=true;
  peekTimer=setTimeout(()=>{
   $('child-quiz-preview').hidden=true;$('child-quiz-peek').disabled=false;
   $('child-quiz-answer').focus();peekTimer=null;
  },4000);
 });
}
export function renderChildQuiz(vocabulary,{child,school,grade,year,week}){
 const items=quizItems(vocabulary||[]);
 const key=JSON.stringify([child?.id,school,grade,year,week,items]);
 if(state.scopeKey===key)return;
 hidePeek();$('child-quiz-peek').disabled=false;
 state={items,vocabulary,rounds:[],session:null,language:'',key:'',scopeKey:key,
  context:{childId:child?.id,school,grade,year,week}};
 const choices=['en','nb'].filter(lang=>items.some(item=>item.language===lang));
 $('child-quiz-section').hidden=!choices.length;
 $('child-quiz-game').hidden=true;
 $('child-quiz-section').dataset.quizLanguage='';$('child-quiz-section').dataset.quizPhase='';
 $('child-quiz-choose').hidden=false;
 $('child-quiz-choose').innerHTML=choices.map(lang=>{
  const rounds=buildQuizRounds(items,lang),count=items.filter(i=>i.language===lang).length;
  let saved=null;try{saved=restorePractice(storage().getItem(practiceKey(state.context,lang,items)),rounds);}catch{}
  const label=saved&&saved.phase!=='done'?'Fortsett øving':'Start øving';
  return '<button type="button" class="child-quiz-language-card sk-action sk-action--choice" data-child-quiz-language="'+lang+'"><span class="child-quiz-language-icon" aria-hidden="true">'+(lang==='en'?'🇬🇧':'🇳🇴')+'</span><span class="child-quiz-language-copy"><strong>'+(lang==='en'?'Engelsk quiz':'Norsk ordøving')+'</strong><small>'+count+' ord · '+rounds.length+' oppgaver</small></span><span class="child-quiz-language-start">'+label+' →</span></button>';
 }).join('');
}

/** Start the reward-bearing exercise in the existing quiz UI. Raw answers live only in memory. */
export function startAdventureQuiz(language){
 const quiz=quizMission(state.vocabulary,language);if(!quiz)return false;
 hidePeek();$('child-quiz-peek').disabled=false;
 state.language=language;state.rounds=quiz.rounds;state.key='';
 state.session=newPractice(quiz.rounds);state.mission={revision:quiz.revision,answers:[],claimed:false,busy:false,error:''};
 paint();$('child-quiz-section').scrollIntoView({block:'start'});
 $('child-quiz-title').setAttribute('tabindex','-1');$('child-quiz-title').focus({preventScroll:true});
 return true;
}
