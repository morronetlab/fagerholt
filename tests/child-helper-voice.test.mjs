import test from 'node:test';
import assert from 'node:assert/strict';
import {localNorwegianVoices,createHelperVoice,VOICE_PROFILES,companionVoiceProfile} from '../public/barn/child-helper-voice.mjs';
const local={name:'Local NB',lang:'nb-NO',localService:true,default:true};
test('Only local Norwegian voices are eligible',()=>{assert.deepEqual(localNorwegianVoices([{name:'Remote',lang:'nb-NO',localService:false},{name:'English',lang:'en-US',localService:true},local]),[local]);assert.equal(new Set(Object.values(VOICE_PROFILES).map(v=>v.pitch)).size,4);});
test('Speech is explicitly started, age adapted and stopped; stale callbacks ignored',()=>{const states=[],spoken=[];let cancels=0;class U{constructor(text){this.text=text;}}const v=createHelperVoice({synth:{getVoices:()=>[local],speak:u=>spoken.push(u),cancel:()=>cancels++},Utterance:U,onState:s=>states.push(s)});assert.equal(v.available(),true);assert.equal(spoken.length,0);assert.equal(v.speak('Hint','luna','2'),true);assert.equal(spoken[0].voice,local);assert.ok(spoken[0].rate<VOICE_PROFILES.luna.rate);v.stop();spoken[0].onend();assert.equal(cancels,1);assert.deepEqual(states,['speaking','idle']);assert.equal(v.speak('Nytt hint','pixel','7'),true);spoken[1].onend();assert.equal(states.at(-1),'idle');});
test('No local voice means no speech, no cloud fallback',()=>{const v=createHelperVoice({synth:{getVoices:()=>[{lang:'nb-NO',localService:false}],speak:()=>assert.fail('remote speech')},Utterance:class{}});assert.equal(v.available(),false);assert.equal(v.speak('Hint','birk','3'),false);});

test('Every avatar has a distinct voice profile that matures gradually across 12 levels',()=>{
 for(const figure of Object.keys(VOICE_PROFILES)){
  const first=companionVoiceProfile(figure,1),last=companionVoiceProfile(figure,12);
  assert.ok(first.pitch>last.pitch);
  for(let level=2;level<=12;level++)assert.ok(companionVoiceProfile(figure,level).pitch<companionVoiceProfile(figure,level-1).pitch);
  assert.ok(companionVoiceProfile(figure,1,{speed:'slow',word:true}).rate<companionVoiceProfile(figure,1,{word:true}).rate);
  assert.ok(VOICE_PROFILES[figure].sample.includes(figure[0].toUpperCase()+figure.slice(1)));
 }
 assert.equal(new Set(Object.keys(VOICE_PROFILES).map(f=>companionVoiceProfile(f,1).pitch)).size,4);
});
test('A new voice controller cancels the former owner without stale cancellation',()=>{
 const spoken=[];let cancels=0;class U{constructor(text){this.text=text;}}
 const synth={getVoices:()=>[local],speak:u=>spoken.push(u),cancel:()=>cancels++};
 const a=createHelperVoice({synth,Utterance:U}),b=createHelperVoice({synth,Utterance:U});
 assert.ok(a.speak('A','birk',3));assert.ok(b.speak('B','pixel',3,12));
 assert.equal(cancels,1);a.stop();spoken[0].onend();assert.equal(cancels,1);
 b.stop();assert.equal(cancels,2);
});
