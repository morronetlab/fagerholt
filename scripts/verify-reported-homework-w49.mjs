import assert from 'node:assert/strict';
import {historicalSourceUnavailable,reportUnavailable,sourceError} from './historical-source-status.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
import {extractHomeworkEvidenceCells} from '../lib/homework-source-truth.mjs';
import {schoolCalendar} from '../lib/calendar.mjs';
import {analyzePdfPages} from '../lib/plan-core.mjs';
import {quizItems,buildQuizRounds} from '../public/shared/word-quiz-core.mjs';
const targets=[['fagerholt','3','https://www.minskole.no/DynamicContent//Documents/854-fagerholt-Ukeplan-uke-49-e6318908-e61e.pdf'],['finsland','6','https://www.minskole.no/DynamicContent//Documents/874-finsland-Uke-49-58bde125-b29e.pdf']];
async function get(url){const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000),headers:{'User-Agent':'Ukeplanen/production-verification'}});if(!r.ok)throw sourceError(r.status);return r;}
let failed=false;const unavailable=[];const current=schoolCalendar(new Date(),'Europe/Oslo');
const strict=process.env.REQUIRE_HISTORICAL_PDFS==='true';
for(const [school,grade,pdf] of targets){
 try{
 const now=schoolCalendar(new Date(),'Europe/Oslo');
 const plan=now.year===2026&&now.week===49?await (await get('https://www.skoleuka.no/api/plan?school='+school+'&grade='+grade+'&statusOnly=1')).json():null;
 if(plan){assert.equal(plan.week,49);assert.equal(plan.year,2026);assert.equal(plan.pdf,pdf);}
 const bytes=new Uint8Array(await (await get(pdf)).arrayBuffer());
 assert.equal(String.fromCharCode(...bytes.slice(0,4)),'%PDF');
 const pages=await pdfPages(bytes);
 const original=plan||analyzePdfPages(pages,grade,pdf,49,2026,'');
 const next=refreshCachedEvidence({...original,homeworkSourceVersion:null,inlineVocabularyVersion:null},pages).plan;
 if(school==='fagerholt'){
  const expected=[['good','god'],['have','ha'],['he','han'],['into','inn i'],['like','like']];
  const quiz=quizItems(next.vocabulary);
  const result={school,expectedPairs:expected.filter(([w,t])=>quiz.some(x=>x.word===w&&x.translation===t&&x.fromPdf)).length,songRetained:next.homework.some(x=>/Jingle Bells/iu.test(x.text))};
  console.log(JSON.stringify(result));
  if(result.expectedPairs!==5||!result.songRetained){
   console.log(JSON.stringify({sourceTokens:pages.flatMap((p,i)=>p.items.filter(t=>t.y>=700&&t.y<=745&&i===1).map(t=>({page:i+1,text:t.text,x:t.x,y:t.y}))),matchingHomework:original.homework.filter(x=>/høyfrekvente/iu.test(x.text))}));failed=true;
  }
 }else{
  const full=next.homework.filter(x=>x.dueDay==='Fredag'&&/^Les minst 20 minutter i en valgfri bok[.!]?$/iu.test(x.text));
  const fragments=next.homework.filter(x=>x.dueDay==='Fredag'&&/^Les minst[.!]?$/iu.test(x.text));
  console.log(JSON.stringify({school,completeFridayTasks:full.length,remainingFragments:fragments.length}));
  if(full.length!==1||fragments.length){
   console.log(JSON.stringify({sourceCells:extractHomeworkEvidenceCells(pages).filter(x=>/Les minst|valgfri bok/iu.test(x.text)),sourceTokens:pages.flatMap((p,i)=>p.items.filter(t=>i===0&&t.y>=480&&t.y<=650).map(t=>({page:i+1,text:t.text,x:t.x,y:t.y,width:t.width}))),matchingHomework:original.homework.filter(x=>/Les minst|valgfri bok/iu.test(x.text))}));failed=true;
  }
 }
 }catch(e){if(historicalSourceUnavailable(e,current,{year:2026,week:49},{strict})){unavailable.push(school+' W49');reportUnavailable(school+' W49','HTTP '+e.status);}else{console.error(school,e.message);failed=true;}}
}
// The reported week-50 source remains a fixed, independently verified original.
try{
 const pdf='https://www.minskole.no/DynamicContent/Documents/854-fagerholt-Ukeplan-uke-50-b01089bc-ca37.pdf';
 const pages=await pdfPages(new Uint8Array(await (await get(pdf)).arrayBuffer()));
 const expected=[['must','må'],['new','ny'],['no','nei'],['now','nå'],['on','på']];
 const p=analyzePdfPages(pages,'3',pdf,50,2026,'https://www.minskole.no/fagerholt/seksjon/22636');
 const items=quizItems(p.vocabulary).filter(x=>x.language==='en');
 assert.deepEqual(items.map(x=>[x.word,x.translation]),expected);
 assert.equal(buildQuizRounds(items,'en').length,10);
 assert.ok(items.every(x=>x.fromPdf));
 assert.ok(p.homework.some(t=>/Rudolph the Red-Nosed Reindeer/i.test(t.text)));
 const cached={...p,parser:'ai',schoolId:'fagerholt',inlineVocabularyVersion:1,vocabulary:[]};
 const repaired=refreshCachedEvidence(cached,pages).plan;
 assert.deepEqual(quizItems(repaired.vocabulary).map(x=>[x.word,x.translation]),expected);
 const gear=(d,re)=>p.days[d].bring.filter(x=>re.test(x.label));
 assert.equal(p.everyday.filter(x=>/pennal/i.test(x.label)).length,1);
 assert.equal(gear('Onsdag',/nisselue/i).length,1);
 assert.ok(gear('Onsdag',/nisselue/i)[0].label.includes('valgfritt'));
 assert.equal(gear('Torsdag',/glass/i).length,1);
 assert.equal(gear('Torsdag',/pose/i).length,1);
 assert.equal(gear('Mandag',/varme klær/i).length,1);
 assert.equal(gear('Tirsdag',/varme klær/i).length,1);
 console.log(JSON.stringify({school:'fagerholt',grade:'3',week:50,sourcePairs:items.length,quizRounds:10,cacheRepair:true,packingVerified:true,packingAudit:p.packingAudit}));
}catch(e){if(historicalSourceUnavailable(e,current,{year:2026,week:50},{strict})){unavailable.push('Fagerholt W50');reportUnavailable('Fagerholt W50','HTTP '+e.status);}else{console.error('Fagerholt W50:',e.message);failed=true;}}
console.log('SOURCE_COVERAGE '+JSON.stringify({state:failed?'failed':unavailable.length?'incomplete':'verified',unavailable}));
if(failed)throw Error('Original PDF acceptance failed');
