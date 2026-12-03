import test from 'node:test';import assert from 'node:assert/strict';
import {localWordVoices,createWordSpeech,quizAudioSettings,createQuizChimes} from '../public/shared/word-quiz-audio.mjs';
const voices=[{name:'Remote UK',lang:'en-GB',localService:false},{name:'US',lang:'en-US',localService:true},{name:'UK',lang:'en-GB',localService:true},{name:'Norwegian',lang:'nb-NO',localService:true},{name:'Nynorsk',lang:'nn-NO',localService:true}];
test('local pronunciation prefers British English and Norwegian Bokmål and excludes remote voices',()=>{
 assert.deepEqual(localWordVoices(voices,'en').map(v=>v.name),['UK','US']);
 assert.deepEqual(localWordVoices(voices,'nb').map(v=>v.name),['Norwegian','Nynorsk']);
 assert.deepEqual(localWordVoices([voices[0]],'en'),[]);
});
test('speech uses explicit language and speed, ignores stale completion and falls back without a local voice',()=>{
 const events=[],calls=[];let cancelled=0;class U{constructor(text){this.text=text;}}
 const synth={getVoices:()=>voices,speak:u=>calls.push(u),cancel:()=>cancelled++};
 const v=createWordSpeech({synth,Utterance:U,onState:s=>events.push(s)});
 assert.equal(v.speak('apple','en','slow'),true);assert.equal(calls[0].voice.name,'UK');assert.equal(calls[0].rate,.65);
 assert.equal(v.speak('hus','nb'),true);assert.equal(cancelled,1);assert.equal(calls[1].voice.name,'Norwegian');
 calls[0].onend();assert.equal(events.at(-1),'speaking');calls[1].onend();assert.equal(events.at(-1),'ended');
 synth.getVoices=()=>[voices[0]];assert.equal(v.speak('apple','en'),false);assert.equal(events.at(-1),'unavailable');assert.equal(calls.length,2);
});
test('audio defaults to silence for effects, validates preferences and degrades without browser audio',async()=>{
 assert.deepEqual(quizAudioSettings(),{speech:true,effects:false,speed:'normal'});
 assert.deepEqual(quizAudioSettings({speech:false,effects:true,speed:'slow'}),{speech:false,effects:true,speed:'slow'});
 const c=createQuizChimes({AudioContext:null});assert.equal(await c.enable(),false);assert.equal(c.play('correct'),false);c.stop();
});
