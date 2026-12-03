/** Device-local word pronunciation, shared by family and child practice. No remote voice fallback. */
export function localWordVoices(voices,language){
 const re=language==='en'?/^en(?:[-_]|$)/i:/^(nb|no|nn)(?:[-_]|$)/i;
 const preferred=language==='en'?/^en[-_]gb$/i:/^nb(?:[-_]|$)/i;
 return Array.from(voices||[]).filter(v=>v.localService===true&&re.test(v.lang||'')).sort((a,b)=>Number(preferred.test(b.lang))-Number(preferred.test(a.lang))||Number(b.default===true)-Number(a.default===true)||String(a.name).localeCompare(String(b.name)));
}
// The browser speech queue is global. One controller owns it at a time.
const owners=new WeakMap();
export function createWordSpeech({synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,onState=()=>{},maxLength=80}={}){
 let current=null;
 const supported=()=>Boolean(synth&&typeof Utterance==='function');
 function stop(){if(!current)return;current=null;if(owners.get(synth)===stop){owners.delete(synth);try{synth.cancel();}catch{}}onState('idle');}
 function speak(word,language,speed='normal',profile=null){
  stop();
  const text=String(word||'').trim();
  if(!supported()||!text||!['en','nb'].includes(language)){onState('unavailable');return false;}
  try{
   const voice=localWordVoices(synth.getVoices(),language)[0];
   if(!voice){onState('unavailable');return false;}
   owners.get(synth)?.();
   const u=new Utterance(text.slice(0,maxLength));u.voice=voice;u.lang=voice.lang;u.rate=profile?.rate??(speed==='slow'?.65:.85);u.pitch=profile?.pitch??1;
   current=u;owners.set(synth,stop);
   const done=status=>{if(current!==u)return;current=null;if(owners.get(synth)===stop)owners.delete(synth);onState(status);};
   u.onend=()=>done('ended');u.onerror=()=>done('error');onState('speaking');synth.speak(u);return true;
  }catch{current=null;if(owners.get(synth)===stop)owners.delete(synth);onState('error');return false;}
 }
 return {supported,speak,stop};
}
export const DEFAULT_QUIZ_AUDIO=Object.freeze({speech:true,effects:false,speed:'normal'});
export function quizAudioSettings(value){
 return {speech:value?.speech!==false,effects:value?.effects===true,speed:value?.speed==='slow'?'slow':'normal'};
}
/** Short original synthesized chimes, only after explicit opt-in. */
export function createQuizChimes({AudioContext=globalThis.AudioContext||globalThis.webkitAudioContext}={}){
 let context=null,active=[];
 function stop(){for(const node of active){try{node.stop();}catch{}}active=[];}
 async function enable(){try{if(typeof AudioContext!=='function')return false;context??=new AudioContext();if(context.state==='suspended')await context.resume();return context.state==='running';}catch{return false;}}
 function play(kind){
  stop();if(context?.state!=='running')return false;
  const notes=kind==='correct'?[523.25,659.25]:kind==='done'?[392,523.25,659.25,783.99]:kind==='reward'?[523.25,783.99,1046.5]:[];
  try{notes.forEach((freq,i)=>{const o=context.createOscillator(),g=context.createGain(),t=context.currentTime+i*.105;o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.045,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.15);o.connect(g);g.connect(context.destination);active.push(o);o.onended=()=>{active=active.filter(n=>n!==o);o.disconnect();g.disconnect();};o.start(t);o.stop(t+.16);});return notes.length>0;}catch{stop();return false;}
 }
 return {enable,play,stop};
}
