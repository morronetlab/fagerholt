/** Uses the same anonymous, source-task-only homework helper as the public plan.
 * Never transmits child identity or a device capability to the AI endpoint.
 */
import {figureFor,validFigure} from './companion-characters.mjs';
import {avatarAssetPath} from './companion-evolution-art.mjs';
import {companionLevel} from './child-adventure-core.mjs';
import {createHelperVoice} from './child-helper-voice.mjs';
const $=id=>document.getElementById(id);
// Ephemeral, task-specific guided dialog. No child free text or conversation storage.
const MAX_TURNS=5;
const choices=Object.freeze({explain:'Forklar oppgaven',hint:'Gi meg et hint',simpler:'Forklar enklere',next:'Et lite hint til',stuck:'Jeg står fast',tried:'Jeg har prøvd'});
const demoReplies=Object.freeze({explain:'Les oppgaven rolig og del den opp i mindre steg.',hint:'Prøv å finne nøkkelordene i oppgaven.',simpler:'Finn én ting oppgaven ber deg om å gjøre.',next:'Tenk på hva du allerede vet om dette.',stuck:'Det er greit å stå fast. Prøv å finne ett ord du kjenner, eller spør en voksen.',tried:'Hva vet du allerede, og hva gjenstår? Prøv å forklare det for deg selv.'});
let active=null,controller=null,focused=null,turns=0,previous='',finished=false;
const reactions=Object.freeze({idle:['Klar til å hjelpe','📚'],listening:['Velg hvordan jeg kan hjelpe','👂'],thinking:['Tenker …','💭'],explaining:['Her er et tips','💡'],encouraging:['Prøv ett steg om gangen','🌱'],celebrating:['Fint at du vil prøve selv!','✨']});
let lastReaction='idle',voice=null,voiceState='idle';
function updateVoice(){
 const row=$('child-helper-voice'),play=$('child-helper-read'),stop=$('child-helper-stop');
 row.hidden=!active||turns===0;
 const available=voice?.available()===true;
 play.disabled=!available||Boolean(controller)||voiceState==='speaking';
 stop.hidden=voiceState!=='speaking';
 $('child-helper-voice-status').textContent=voiceState==='speaking'?'Leser opp …':voiceState==='error'?'Kunne ikke lese opp. Du kan lese teksten selv.':!available?'Ingen lokal norsk stemme tilgjengelig på denne enheten.':'';
 $('child-helper').dataset.helperSpeaking=String(voiceState==='speaking');
}
const state=value=>{
 const dialog=$('child-helper'),[label,icon]=reactions[value]||reactions.idle;
 lastReaction=value;
 dialog.dataset.helperState=value;
 $('child-helper-reaction-text').textContent=label;$('child-helper-reaction-icon').textContent=icon;
};
function controls(busy=false){
 const initial=$('child-helper-initial'),follow=$('child-helper-followup');
 initial.hidden=turns>0||finished;
 follow.hidden=turns===0||finished;
 $('child-helper').querySelectorAll('[data-child-help]').forEach(b=>{b.disabled=busy||finished||(turns>=MAX_TURNS&&!['self','understood'].includes(b.dataset.childHelp));});
 $('child-helper-limit').hidden=turns<MAX_TURNS||finished;
 updateVoice();
}
function reset(){
 voice?.stop();voiceState='idle';controller?.abort();controller=null;active=null;turns=0;previous='';finished=false;
 $('child-helper-history').replaceChildren();$('child-helper-result').textContent='';$('child-helper-status').textContent='';
 controls();state('idle');
}
function close(){
 if($('child-helper').open)$('child-helper').close();
 reset();focused?.focus?.({preventScroll:true});focused=null;
}
function bubble(role,message){
 const node=document.createElement('p');node.className='child-helper-bubble child-helper-bubble--'+role;node.textContent=message;$('child-helper-history').append(node);
}
export function initChildHelper({demo=false}={}){
 voice=createHelperVoice({onState:value=>{voiceState=value;updateVoice();}});
 $('child-helper-read').addEventListener('click',()=>{if(active&&turns&&!controller&&voice.available())voice.speak($('child-helper-result').textContent,active.figure,active.grade,active.level);});
 $('child-helper-stop').addEventListener('click',()=>voice.stop());
 globalThis.speechSynthesis?.addEventListener?.('voiceschanged',updateVoice);
 window.addEventListener('pagehide',()=>voice.stop());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)voice.stop();});
 $('child-helper-close').addEventListener('click',close);
 const dialog=$('child-helper');
 // A focused choice represents readiness to listen, not surveillance or evaluation.
 dialog.addEventListener('focusin',event=>{
  if(!active||controller||finished||!event.target.matches('[data-child-help]'))return;
  dialog.dataset.helperState='listening';$('child-helper-reaction-text').textContent=reactions.listening[0];$('child-helper-reaction-icon').textContent=reactions.listening[1];
 });
 dialog.addEventListener('focusout',event=>{
  if(!controller&&dialog.dataset.helperState==='listening'&&!event.relatedTarget?.matches?.('[data-child-help]'))state(lastReaction);
 });
 $('child-helper').addEventListener('click',event=>{if(event.target===$('child-helper'))close();});
 $('child-helper').addEventListener('close',()=>{if($('child-helper').open)return;reset();focused?.focus?.({preventScroll:true});focused=null;});
 $('child-helper').addEventListener('click',async event=>{
  const button=event.target.closest('[data-child-help]');if(!button||!active||button.disabled||controller||finished)return;
  const choice=button.dataset.childHelp;
  voice?.stop();
  if(['self','understood'].includes(choice)){
   if(!turns)return;
   if(previous)bubble('ai',previous); // Preserve last explanation in the transcript.
   bubble('child',choice==='self'?'Jeg vil prøve selv':'Jeg har forstått');
   $('child-helper-result').textContent=choice==='self'?'Lykke til! Ta ett steg om gangen.':'Så fint at du føler du har forstått! Prøv oppgaven selv.';
   $('child-helper-status').textContent='Leksehjelpen er avsluttet. Ingen lekser er markert som ferdige.';
   finished=true;controls();state(choice==='understood'?'celebrating':'encouraging');$('child-helper-close').focus();return;
  }
  if(!Object.hasOwn(choices,choice)||turns>=MAX_TURNS||(!turns&&!['hint','explain'].includes(choice)))return;
  const mode=choice==='explain'||choice==='simpler'?'explain':'hint';
  // Explicit request allowlist: evolution level and other voice metadata stay on-device.
  const payload={text:active.text,subject:active.subject,grade:active.grade,...(active.figure?{figure:active.figure}:{}),mode,...(turns?{followup:{choice,step:turns+1,previous:previous.slice(0,600)}}:{})};
  const ctrl=controller=new AbortController();controls(true);state('thinking');
  $('child-helper-status').textContent='Finner en god forklaring …';
  try{
   let help;
   if(demo){help=demoReplies[choice];}
   else{
    const res=await fetch('/api/homework-helper',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctrl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    const data=await res.json();if(!res.ok)throw Error('Leksehjelpen er utilgjengelig. Prøv igjen.');help=String(data.help||'').trim();if(!help)throw Error('Tomt svar.');
   }
   if(controller!==ctrl)return;
   if(previous)bubble('ai',previous);
   bubble('child',choices[choice]);previous=help;turns++;
   $('child-helper-result').textContent=help;
   $('child-helper-status').textContent=demo?'Demomodus – ingen AI-forespørsel sendt.':'Svar fra AI – sjekk med en voksen hvis noe er uklart.';
   state(['stuck','tried'].includes(choice)?'encouraging':'explaining');
  }catch(error){if(controller===ctrl&&error.name!=='AbortError'){
   $('child-helper-status').textContent='Leksehjelperen kunne ikke svare. Prøv igjen eller spør en voksen.';state('encouraging');
  }}finally{if(controller===ctrl){controller=null;controls();if(turns&&document.activeElement===document.body)$('child-helper-result').focus({preventScroll:true});}}
 });
}
export function openChildHelper(item,grade,companion=null){
 if(!item?.text)return;
 reset();focused=document.activeElement;
 active={text:String(item.text).slice(0,700),
  subject:String(item.subject||'').slice(0,80),
  grade:String(grade||'').slice(0,3)};
 const chosen=companion?.enabled&&validFigure(companion.figure)?figureFor(companion.figure):null;
 if(chosen){active.figure=chosen.id;active.level=companionLevel(companion.xp);}
 const portrait=$('child-helper-portrait'),banner=$('child-helper-companion');
 banner.hidden=!chosen;
 if(chosen)banner.dataset.helperFigure=chosen.id;else delete banner.dataset.helperFigure;
 $('child-helper-title').textContent=chosen?(companion.name||chosen.name)+' – leksehjelp':'✨ Leksehjelper';
 if(chosen){
  portrait.src=avatarAssetPath(chosen.id,companionLevel(companion.xp));
  $('child-helper-intro').textContent='Jeg kan hjelpe deg med å forstå leksen. Du finner svaret selv!';
 }else{portrait.removeAttribute('src');$('child-helper-intro').textContent='';}
 $('child-helper-task').textContent=active.text;
 $('child-helper-result').textContent='Velg om du vil ha en forklaring eller et hint.';
 $('child-helper-status').textContent='';
 controls();state('idle');
 $('child-helper').showModal();
 $('child-helper').querySelector('[data-child-help]')?.focus();
}
