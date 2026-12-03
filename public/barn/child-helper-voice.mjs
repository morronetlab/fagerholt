/** Shared, device-local companion voices. No remote service or microphone. */
import {createWordSpeech,localWordVoices} from '../shared/word-quiz-audio.mjs';
export const VOICE_PROFILES=Object.freeze({
 birk:Object.freeze({rate:.90,pitch:1.03,label:'Varm og rolig',sample:'Hei, jeg er Birk! Dette finner vi ut av sammen.'}),
 luna:Object.freeze({rate:.83,pitch:1.12,label:'Myk og ettertenksom',sample:'Hei, jeg er Luna! Vi tar ett lite steg om gangen.'}),
 flamme:Object.freeze({rate:.98,pitch:1.17,label:'Leken og energisk',sample:'Hei, jeg er Flamme! Jaaa, dette blir gøy!'}),
 pixel:Object.freeze({rate:.92,pitch:.88,label:'Presis og litt robotaktig',sample:'Hei, jeg er Pixel! System klart. Vi løser oppgaven sammen.'})
});
const round=v=>Math.round(v*1000)/1000;
export function companionVoiceProfile(figure,level=1,{grade,speed='normal',word=false}={}){
 const base=Object.hasOwn(VOICE_PROFILES,figure)?VOICE_PROFILES[figure]:VOICE_PROFILES.birk;
 const maturity=(Math.min(12,Math.max(1,Number.isFinite(level)?level:1))-1)/11;
 // Gradual pitch maturation, without switching voices or exaggerating pronunciation.
 const pitch=base.pitch-.12*maturity;
 const rate=base.rate*(Number.parseInt(grade,10)<=2?.90:1)*(speed==='slow'?.78:1);
 return {rate:round(word?Math.min(.94,rate):rate),pitch:round(word?1+(pitch-1)*.65:pitch)};
}
export function localNorwegianVoices(voices=[]){return localWordVoices(voices,'nb');}
export function createHelperVoice({synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,onState=()=>{}}={}){
 const speech=createWordSpeech({synth,Utterance,maxLength:1800,onState:value=>onState(value==='ended'?'idle':value)});
 const available=()=>{try{return speech.supported()&&localNorwegianVoices(synth.getVoices()).length>0;}catch{return false;}};
 return {available,stop:speech.stop,speak:(text,figure,grade,level=1)=>speech.speak(text,'nb','normal',companionVoiceProfile(figure,level,{grade}))};
}
