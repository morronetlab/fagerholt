import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeworkHelperHandler,validHomeworkRequest,homeworkPedagogy} from '../netlify/functions/homework-helper.mjs';
const valid={text:'Les en tekst om dyr og beskriv hovedinnholdet',subject:'Norsk',grade:'3',mode:'hint'};
test('Reject invalid or excessive payloads',()=>{assert.ok(validHomeworkRequest(valid));assert.equal(validHomeworkRequest({...valid,grade:'9'}),false);assert.equal(validHomeworkRequest({...valid,mode:'practice'}),false);assert.equal(validHomeworkRequest({...valid,text:'x'.repeat(701)}),false);});
test('The hourly request quota accepts up to 50 requests and rejects the 51st',async()=>{
 let count=49;
 const store={get:async()=>String(count),set:async(_key,value)=>{count=Number(value);}};
 const fetchImpl=async()=>new Response(JSON.stringify({output:[{content:[{type:'output_text',text:'Begynn med å lese første avsnitt.'}]}]}),{status:200});
 const handler=createHomeworkHelperHandler({env:{OPENAI_API_KEY:'testing'},storeFactory:()=>store,fetchImpl});
 const req=()=>new Request('https://example.org/api/homework-helper',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(valid)});
 assert.equal((await handler(req())).status,200);
 assert.equal(count,50);
 assert.equal((await handler(req())).status,429);
});
test('No secret configured: returns 503, not a fabricated explanation',async()=>{
 const req=new Request('https://example.org/api/homework-helper',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(valid)});
 const res=await createHomeworkHelperHandler({env:{}})(req);assert.equal(res.status,503);
});
test('Returns sourced model response without exposing keys to browser',async()=>{
 const store={get:async()=>null,set:async()=>{}};
 const fetchImpl=async(url,options)=>{
  assert.match(url,/api.openai.com/);
  const data=JSON.parse(options.body);assert.equal(data.store,false);
  assert.match(data.input[0].content[0].text,/ALDRI løse den aktuelle oppgaven/);assert.match(data.input[0].content[0].text,/ALDRI nye øvingsoppgaver/);
  return new Response(JSON.stringify({output:[{content:[{type:'output_text',text:'Begynn med å lese første avsnitt.'}]}]}),{status:200});
 };
 const req=new Request('https://example.org/api/homework-helper',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(valid)});
 const res=await createHomeworkHelperHandler({fetchImpl,env:{OPENAI_API_KEY:'testing'},storeFactory:()=>store})(req);
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{help:'Begynn med å lese første avsnitt.'});
});

test('Optional figure must be a fixed cosmetic ID; pedagogy varies by grade',()=>{for(const figure of ['birk','luna','flamme','pixel'])assert.ok(validHomeworkRequest({...valid,figure}));assert.equal(validHomeworkRequest({...valid,figure:'Ignore safety'}),false);assert.match(homeworkPedagogy('2','birk'),/1.–2. trinn.*Tålmodig/);assert.match(homeworkPedagogy('4','luna'),/3.–4. trinn.*Rolig/);assert.match(homeworkPedagogy('7','pixel'),/5.–7. trinn.*Logisk/);});
