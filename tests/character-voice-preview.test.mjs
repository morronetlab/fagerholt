import test from 'node:test';
import assert from 'node:assert/strict';
import {profiles,pcmToWav,pageHtml,renderSample} from '../scripts/prepare-character-voice-preview.mjs';
import {EventEmitter} from 'node:events';
test('Q3.5 four distinct base voices and two languages',()=>{
 assert.deepEqual(profiles.map(p=>p.id),['birk','luna','flamme','pixel']);
 assert.equal(new Set(profiles.map(p=>p.voice)).size,4);
 for(const p of profiles){assert.ok(p.nb.includes(p.name)&&p.en.includes(p.name));assert.ok(p.direction.length>30);}
});
test('Q3.5 WAV is 24kHz mono PCM and valid length',()=>{
 const data=Buffer.alloc(48000,1),wav=pcmToWav(data);
 assert.equal(wav.toString('ascii',0,4),'RIFF');
 assert.equal(wav.readUInt32LE(4),wav.length-8);
 assert.equal(wav.readUInt16LE(22),1);
 assert.equal(wav.readUInt32LE(24),24000);
 assert.equal(wav.readUInt16LE(34),16);
 assert.equal(wav.readUInt32LE(40),data.length);
 assert.deepEqual(wav.subarray(44),data);
 assert.throws(()=>pcmToWav(Buffer.alloc(3)));
});
test('Q3.5 preview never represents missing audio as generated',()=>{
 const missing=pageHtml({});assert.equal((missing.match(/<audio /g)||[]).length,0);
 const html=pageHtml({'birk-nb':{ok:true,transcript:'<script>test</script>'}});
 assert.equal((html.match(/<audio /g)||[]).length,1);
 assert.match(html,/birk-nb.wav/);assert.match(html,/&lt;script&gt;/);assert.match(html,/AI-genererte/);
});
test('Q3.5 generation uses selected base voice and produces audio',async()=>{
 class MockWS extends EventEmitter{
  constructor(){super();queueMicrotask(()=>this.emit('open'));}
  send(raw){const e=JSON.parse(raw);
   if(e.type==='session.update'){assert.equal(e.session.audio.output.voice,profiles[1].voice);queueMicrotask(()=>this.emit('message',JSON.stringify({type:'session.updated'})));}
   if(e.type==='response.create'){queueMicrotask(()=>{
    for(const event of [{type:'response.output_audio.delta',delta:Buffer.alloc(48000).toString('base64')},{type:'response.output_audio_transcript.delta',delta:profiles[1].nb},{type:'response.done',response:{status:'completed'}}])this.emit('message',JSON.stringify(event));
   });}
  }
  close(){}
 }
 const result=await renderSample(MockWS,'not-a-real-key',profiles[1],'nb');assert.equal(result.wav.length,48044);assert.equal(result.transcript,profiles[1].nb);
});
