/** Q3.5 audition only. Eight fixed, non-personal scripts; no runtime API. */
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
export const profiles=JSON.parse(await readFile(new URL('../docs/q35-voice-profiles.json',import.meta.url),'utf8'));
export const model='gpt-realtime-2.1-mini';
export function pcmToWav(pcm){
 if(!Buffer.isBuffer(pcm)||!pcm.length||pcm.length%2)throw Error('Invalid PCM');
 const h=Buffer.alloc(44);
 h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVE',8);h.write('fmt ',12);h.writeUInt32LE(16,16);
 h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(24000,24);h.writeUInt32LE(48000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
 return Buffer.concat([h,pcm]);
}
export function renderSample(WS,apiKey,p,lang){
 return new Promise((resolve,reject)=>{
  const chunks=[];let length=0,transcript='',settled=false,requested=false;
  const ws=new WS('wss://api.openai.com/v1/realtime?model='+model,{headers:{Authorization:'Bearer '+apiKey},handshakeTimeout:15000,maxPayload:2*1024*1024});
  const timeout=setTimeout(()=>finish(Error('Voice generation timed out')),45000);
  function finish(err,result){if(settled)return;settled=true;clearTimeout(timeout);try{ws.close();}catch{}err?reject(err):resolve(result);}
  const send=(type,rest)=>ws.send(JSON.stringify({type,...rest}));
  ws.on('open',()=>send('session.update',{session:{type:'realtime',output_modalities:['audio'],instructions:'You are an actor auditioning a fictional school companion. Read only the supplied script, exactly, with no additions. '+p.direction+' '+(lang==='nb'?'Speak natural Norwegian Bokmål with clear native Norwegian pronunciation.':'Speak natural British English with clear pronunciation.'),audio:{output:{voice:p.voice,format:{type:'audio/pcm',rate:24000}},input:{turn_detection:null}}}}));
  ws.on('error',()=>finish(Error('Voice connection failed')));
  ws.on('close',()=>finish(Error('Voice connection closed before completion')));
  ws.on('message',raw=>{
   if(settled)return;
   try{
    const e=JSON.parse(raw.toString());
    if(e.type==='error')return finish(Error('Voice API rejected request: '+String(e.error?.code||'unknown').replace(/[^a-zA-Z0-9_-]/g,'')));
    if(e.type==='session.updated'&&!requested){
     requested=true;
     send('conversation.item.create',{item:{type:'message',role:'user',content:[{type:'input_text',text:'Read this exact script aloud: '+p[lang]}]}});
     send('response.create',{response:{output_modalities:['audio'],max_output_tokens:1500}});
    }
    if(e.type==='response.output_audio.delta'){
     const data=Buffer.from(e.delta,'base64');length+=data.length;if(length>24000*2*35)return finish(Error('Audio exceeded 35 seconds'));chunks.push(data);
    }
    if(e.type==='response.output_audio_transcript.delta')transcript+=e.delta;
    if(e.type==='response.done'){
     if(e.response?.status!=='completed'||length<24000||!transcript.trim())return finish(Error('Incomplete voice response'));
     finish(null,{wav:pcmToWav(Buffer.concat(chunks)),transcript});
    }
   }catch{finish(Error('Invalid voice response'));}
  });
 });
}
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function pageHtml(results){
 const cards=profiles.map(p=>'<article><h2>'+esc(p.name)+'</h2><p>'+esc(p.label)+' · '+esc(p.voice)+'</p>'+['nb','en'].map(lang=>{
  const res=results[p.id+'-'+lang],label=lang==='nb'?'Norsk':'English';
  return '<section><h3>'+label+'</h3><p>'+esc(p[lang])+'</p>'+(res?.ok?'<audio controls preload="none" aria-label="'+esc(p.name+' '+label)+'" src="'+p.id+'-'+lang+'.wav"></audio><details><summary>Generert transkripsjon</summary><p>'+esc(res.transcript)+'</p></details>':'<p class="notice">Lyd ikke generert: '+esc(res?.error||'Ikke tilgjengelig')+'</p>')+'</section>';
 }).join('')+'</article>').join('');
 return '<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'self\'; media-src \'self\'; base-uri \'none\'; form-action \'none\'"><title>Skoleuka – stemmeprøver</title><style>body{margin:0;background:#f4f7f3;color:#244b3a;font:16px/1.55 system-ui,sans-serif}main{max-width:900px;margin:auto;padding:24px 16px}h1{line-height:1.2}div.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:16px}article{background:white;border:1px solid #d9e4da;border-radius:18px;padding:18px}section{border-top:1px solid #d9e4da;margin-top:16px}audio{width:100%;min-height:44px}.notice{color:#8b3227}summary{cursor:pointer;padding:8px 0}</style><main><h1>Hvilken stemme passer til skolekompisen?</h1><p>Q3.5.1–Q3.5.2 · Voksengodkjenning. Stemmene er AI-genererte, ikke menneskelige. Hør begge språk og vurder særpreg, uttale og tydelighet. Ingen lyd fra barn eller personopplysninger brukes.</p><div class="grid">'+cards+'</div><p>Kun forhåndsvisning. Stemmene brukes ikke i barneappen før godkjenning. Lydfiler er statiske og avspilling kaller ikke AI.</p></main><script src="player.js" defer></script></html>';
}
export async function main(){
 if(process.env.CONTEXT!=='deploy-preview'||process.env.HEAD!=='feat/q35-character-voice-auditions'){console.log('Q3.5 auditions: skipped outside designated preview');return;}
 const out='public/voice-auditions';await mkdir(out,{recursive:true});
 const results={};let temp;
 try{
  if(!process.env.OPENAI_API_KEY)throw Error('OPENAI_API_KEY mangler i Deploy Preview build context');
  temp=await mkdtemp(join(tmpdir(),'skoleuka-voices-'));
  execFileSync('npm',['install','--prefix',temp,'--no-save','--package-lock=false','--ignore-scripts','--no-audit','--no-fund','ws@8.18.3'],{stdio:'ignore',timeout:60000});
  const {default:WS}=await import(pathToFileURL(join(temp,'node_modules/ws/wrapper.mjs')).href);
  for(const p of profiles)for(const lang of ['nb','en']){
   const id=p.id+'-'+lang;
   try{
    const {wav,transcript}=await renderSample(WS,process.env.OPENAI_API_KEY,p,lang);
    await writeFile(join(out,id+'.wav'),wav);results[id]={ok:true,transcript,bytes:wav.length};
   }catch(e){results[id]={ok:false,error:e.message};}
   console.log('Q3.5 sample '+id+': '+(results[id].ok?'ready':'not generated'));
  }
 }catch(e){
  const msg=process.env.OPENAI_API_KEY?'Kunne ikke starte stemmegenerering':'OPENAI_API_KEY mangler i Deploy Preview build context';
  for(const p of profiles)for(const lang of ['nb','en'])results[p.id+'-'+lang]={ok:false,error:msg};
 }finally{if(temp)await rm(temp,{recursive:true,force:true});}
 await writeFile(join(out,'index.html'),pageHtml(results));
 await writeFile(join(out,'player.js'),"document.addEventListener('play',e=>{if(e.target.tagName==='AUDIO')document.querySelectorAll('audio').forEach(a=>{if(a!==e.target)a.pause();});},true);");
 await writeFile(join(out,'manifest.json'),JSON.stringify({model,results},null,2));
 console.log('Q3.5 audition files ready: '+Object.values(results).filter(r=>r.ok).length+'/8');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
