import assert from 'node:assert/strict';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
import {extractHomeworkEvidenceCells} from '../lib/homework-source-truth.mjs';
import {quizItems} from '../public/shared/word-quiz-core.mjs';
const targets=[['fagerholt','3','https://www.minskole.no/DynamicContent//Documents/854-fagerholt-Ukeplan-uke-49-e6318908-e61e.pdf'],['finsland','6','https://www.minskole.no/DynamicContent//Documents/874-finsland-Uke-49-58bde125-b29e.pdf']];
async function get(url){const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000),headers:{'User-Agent':'Ukeplanen/production-verification'}});if(!r.ok)throw Error('HTTP '+r.status);return r;}
let failed=false;
for(const [school,grade,pdf] of targets){
 try{
 const plan=await (await get('https://www.skoleuka.no/api/plan?school='+school+'&grade='+grade+'&statusOnly=1')).json();
 assert.equal(plan.week,49);assert.equal(plan.year,2026);assert.equal(plan.pdf,pdf);
 const bytes=new Uint8Array(await (await get(pdf)).arrayBuffer());
 assert.equal(String.fromCharCode(...bytes.slice(0,4)),'%PDF');
 const pages=await pdfPages(bytes);
 const next=refreshCachedEvidence({...plan,homeworkSourceVersion:null,inlineVocabularyVersion:null},pages).plan;
 if(school==='fagerholt'){
  const expected=[['good','god'],['have','ha'],['he','han'],['into','inn i'],['like','like']];
  const quiz=quizItems(next.vocabulary);
  const result={school,expectedPairs:expected.filter(([w,t])=>quiz.some(x=>x.word===w&&x.translation===t&&x.fromPdf)).length,songRetained:next.homework.some(x=>/Jingle Bells/iu.test(x.text))};
  console.log(JSON.stringify(result));
  if(result.expectedPairs!==5||!result.songRetained){
   console.log(JSON.stringify({sourceTokens:pages.flatMap((p,i)=>p.items.filter(t=>/høyfrekvente|good|into|Jingle Bells/iu.test(t.text)).map(t=>({page:i+1,text:t.text,x:t.x,y:t.y}))),matchingHomework:plan.homework.filter(x=>/høyfrekvente/iu.test(x.text))}));failed=true;
  }
 }else{
  const full=next.homework.filter(x=>x.dueDay==='Fredag'&&/^Les minst 20 minutter i en valgfri bok[.!]?$/iu.test(x.text));
  const fragments=next.homework.filter(x=>x.dueDay==='Fredag'&&/^Les minst[.!]?$/iu.test(x.text));
  console.log(JSON.stringify({school,completeFridayTasks:full.length,remainingFragments:fragments.length}));
  if(full.length!==1||fragments.length){
   console.log(JSON.stringify({sourceCells:extractHomeworkEvidenceCells(pages).filter(x=>/Les minst|valgfri bok/iu.test(x.text)),sourceTokens:pages.flatMap((p,i)=>p.items.filter(t=>/Les minst|valgfri bok|20 minutter/iu.test(t.text)).map(t=>({page:i+1,text:t.text,x:t.x,y:t.y,width:t.width}))),matchingHomework:plan.homework.filter(x=>/Les minst|valgfri bok/iu.test(x.text))}));failed=true;
  }
 }
 }catch(e){console.error(school,e.message);failed=true;}
}
if(failed)throw Error('Original PDF acceptance failed');
