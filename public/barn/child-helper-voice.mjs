/** Explicit, device-local Norwegian speech only. No remote voice fallback or microphone. */
export const VOICE_PROFILES=Object.freeze({
 birk:Object.freeze({rate:.90,pitch:1.03}),luna:Object.freeze({rate:.83,pitch:1.12}),
 flamme:Object.freeze({rate:.98,pitch:1.17}),pixel:Object.freeze({rate:.92,pitch:.88})
});
export function localNorwegianVoices(voices=[]){
 return Array.from(voices||[]).filter(v=>v.localService===true&&/^(nb|nn|no)(?:[-_]|$)/i.test(v.lang||'')).sort((a,b)=>Number(/^nb(?:[-_]|$)/i.test(b.lang))-Number(/^nb(?:[-_]|$)/i.test(a.lang))||Number(b.default)-Number(a.default)||String(a.name).localeCompare(String(b.name)));
}
export function createHelperVoice({synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,onState=()=>{}}={}){
 let current=null;
 const voices=()=>{try{return synth&&typeof Utterance==='function'?localNorwegianVoices(synth.getVoices()):[];}catch{return [];}};
 function stop(){if(!current)return;current=null;try{synth.cancel();}catch{}onState('idle');}
 function speak(text,figure,grade){
  stop();const options=voices(),message=String(text||'').trim();if(!options.length||!message){onState('unavailable');return false;}
  const profile=Object.hasOwn(VOICE_PROFILES,figure)?VOICE_PROFILES[figure]:VOICE_PROFILES.birk;
  try{const u=new Utterance(message.slice(0,1800));u.voice=options[0];u.lang=u.voice.lang;u.rate=profile.rate*(Number.parseInt(grade,10)<=2?.90:1);u.pitch=profile.pitch;
   current=u;
   const done=value=>{if(current!==u)return;current=null;onState(value);};
   u.onend=()=>done('idle');u.onerror=()=>done('error');onState('speaking');synth.speak(u);return true;
  }catch{current=null;onState('error');return false;}
 }
 return {available:()=>voices().length>0,speak,stop};
}
