// One fixed public PDF, only in this specific deploy preview. Never write production blobs.
import {writeFile} from 'node:fs/promises';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {analyzePdfPages} from '../lib/plan-core.mjs';
import {interpretPdfWithAI} from '../lib/ai-plan.mjs';
import {runQualityGate,reviewPdfWithAI} from '../lib/ai-quality-gate.mjs';
import {refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
import {digestPdf} from '../lib/ai-runtime.mjs';
import {quizItems,buildQuizRounds} from '../public/shared/word-quiz-core.mjs';
if(process.env.CONTEXT!=='deploy-preview'||process.env.HEAD!=='test/quality-v3-fagerholt-w50')process.exit(0);
const pdf='https://www.minskole.no/DynamicContent/Documents/854-fagerholt-Ukeplan-uke-50-b01089bc-ca37.pdf';
const source='https://www.minskole.no/fagerholt/seksjon/22636';
const model=process.env.OPENAI_MODEL||'gpt-4.1-mini';
const report={school:'fagerholt',grade:'3',year:2026,week:50,pdf,model,commit:process.env.COMMIT_REF||null,runAt:new Date().toISOString(),state:'started',cached:null,rules:null,first:null,final:null,reviews:[],modelCalls:0};
const expected=[['must','må'],['new','ny'],['no','nei'],['now','nå'],['on','på']];
function score(p){
 const items=quizItems(p.vocabulary||[]).filter(x=>x.language==='en');
 const gear=(day,re)=>[...(p.everyday||[]),...(p.days?.[day]?.bring||[])].filter(x=>re.test(x.label||''));
 const events=(day,re)=>(p.days?.[day]?.events||[]).filter(x=>re.test(x.title||''));
 const homework=(p.homework||[]).map(x=>x.text||'').join(' ');
 const hat=gear('Onsdag',/nisselue/i),glass=gear('Torsdag',/glass/i),bag=gear('Torsdag',/\bpose\b/i);
 const checks={
   five_glossary_pairs:expected.every(([w,t])=>items.some(x=>x.word===w&&x.translation===t&&x.fromPdf)),
   ten_quiz_rounds:buildQuizRounds(items,'en').length===10,
   song_homework:/Rudolph/i.test(homework),
   reading_homework:/les.{0,30}ti minutter|les.{0,30}10 minutter/i.test(homework),
   practical_homework:/tre hyggelige ting|3 hyggelige ting/i.test(homework),
   pencil_case:gear('Mandag',/pennal/i).some(x=>/blyant/i.test(x.label)&&/viskelær/i.test(x.label)),
   monday_warm_clothes:gear('Mandag',/varme klær/i).length===1,
   tuesday_warm_clothes:gear('Tirsdag',/varme klær/i).length===1,
   optional_santa_hat:hat.length===1&&/valgfritt|frivillig|kan|om ønskelig/i.test(hat[0].label+' '+(hat[0].note||'')),
   optional_lunch:gear('Onsdag',/niste|matpakke/i).length===1,
   glass_once:glass.length===1,
   glass_condition:glass.length===1&&/allerede|ikke.*levert|ikke.*tatt med/i.test(glass[0].note||''),
   bag_once:bag.length===1,
   santa_event_once:events('Onsdag',/nissefest/i).length===1,
   library_tuesday:events('Tirsdag',/bibliotek/i).length===1,
   concert_thursday:events('Torsdag',/julekonsert/i).length===1,
   gym_friday:events('Fredag',/gym/i).length===1
 };
 return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,englishPairs:items.length,quizRounds:buildQuizRounds(items,'en').length,homework:(p.homework||[]).length,events:Object.values(p.days||{}).reduce((n,d)=>n+(d.events||[]).length,0),quality:p.qualityReview||null,packingStatus:p.packingAudit?.status||null,sourceStatus:p.sourceAudit?.status||null,status:p.status};
}
try{
 const response=await fetch(pdf,{signal:AbortSignal.timeout(45000)});
 if(!response.ok||response.url!==pdf)throw Error('source_download');
 const bytes=new Uint8Array(await response.arrayBuffer());
 report.sha256=digestPdf(bytes);report.pdfBytes=bytes.length;
 const pages=await pdfPages(bytes.slice());
 report.pageCount=pages.length;
 if(pages.length!==3)throw Error('source_changed');
 try{
  const res=await fetch('https://www.skoleuka.no/api/plan?school=fagerholt&grade=3&nextWeek=1&statusOnly=1',{signal:AbortSignal.timeout(45000),cache:'no-store'});
  const p=await res.json();
  if(res.ok&&p.parser==='ai'&&p.aiStatus==='ready'&&p.year===2026&&p.week===50&&p.pdf===pdf)report.cached=score(p);
  else report.cachedState='no_matching_ready_cache';
 }catch{report.cachedState='cache_read_failed';}
 report.rules=score(analyzePdfPages(pages,'3',pdf,50,2026,source));
 if(!process.env.OPENAI_API_KEY){report.state='missing_build_key';}
 else{
  const opts={grade:'3',year:2026,week:50,pdf,source,pageLayouts:pages,pageTexts:pages.map(p=>p.items.map(x=>x.text).join(' ')),pageCount:pages.length,apiKey:process.env.OPENAI_API_KEY,model};
  const prepare=async(b,o)=>{
   report.modelCalls++;
   return refreshCachedEvidence({...await interpretPdfWithAI(b,o),schoolId:'fagerholt'},pages).plan;
  };
  const initial=await prepare(bytes,opts);
  report.first=score(initial);
  const final=await runQualityGate(bytes,initial,opts,{repair:prepare,review:async(b,o)=>{
   report.modelCalls++;
   const review=await reviewPdfWithAI(b,o);
   report.reviews.push({verdict:review.verdict,pagesChecked:review.pagesChecked,issues:review.issues.map(x=>({category:x.category,type:x.type,sourcePage:x.sourcePage}))});
   return review;
  }});
  report.final=score(final);report.state='completed';
 }
}catch{report.state='failed';}
const safe=JSON.stringify(report,null,2);
await writeFile('public/quality-w50-report.json',safe);
await writeFile('public/quality-w50-report.html','<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Isolert kvalitetskontroll uke 50</title><h1>Isolert kvalitetskontroll uke 50</h1><pre>'+safe.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</pre></html>');
console.log('QUALITY_W50_REPORT '+JSON.stringify(report));
