/** W50 incident investigation. Fixed public sources; no model calls.
 * statusOnly reads public cached plans. Normal monitoring may record a read.
 * No tokens, family data, raw PDF text or personal identifiers in logs.
 */
import {officialFetch} from './collect-quality-originals.mjs';
import {historicalSourceUnavailable,sourceError,reportUnavailable} from './historical-source-status.mjs';
import {analyzePdfPages} from '../lib/plan-core.mjs';
import {extractHomeworkEvidenceCells} from '../lib/homework-source-truth.mjs';
import {genericPackingFromPages,reconcilePacking} from '../lib/packing-consistency.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {digestPdf} from '../lib/ai-runtime.mjs';
import {schoolCalendar,DAYS} from '../lib/calendar.mjs';
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import {homeworkFacts,eventFacts} from '../lib/quality-source-evidence.mjs';
const manifest=JSON.parse(readFileSync(new URL('../tests/quality/w50-incident-sources.json',import.meta.url),'utf8'));
export const targets=[['fagerholt','7'],['justvik','6'],['nygaard','5'],['nygaard','6'],['sjostrand','2'],['sjostrand','5A'],['wildsminne','3']];
const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/gu,' ').trim();
const summary=p=>({status:p?.status,homework:p?.homework?.length||0,events:DAYS.map(d=>p?.days?.[d]?.events?.length||0),packing:DAYS.map(d=>p?.days?.[d]?.bring?.length||0),everyday:p?.everyday?.length||0,quality:p?.qualityReview?{status:p.qualityReview.status,issues:p.qualityReview.issues,revision:p.qualityReview.revision}:null,packingAudit:p?.packingAudit?{status:p.packingAudit.status,missing:p.packingAudit.missing,unresolved:p.packingAudit.unresolved,ambiguous:p.packingAudit.ambiguous}:null});
const isHeading=s=>/^(?:(?:lekser?|hjemmearbeid|i lekse|på skolen|informasjon|beskjeder|timeplan|dagsprogram|ukelekser?|ukas utfordringer|læringsmål|husk|mandag|tirsdag|onsdag|torsdag|fredag)(?:\s+(?:til\s+)?(?:mandag|tirsdag|onsdag|torsdag|fredag|uke\s*\d+|\d{1,2}[./]\d{1,2}\.?))?|til\s+(?:mandag|tirsdag|onsdag|torsdag|fredag))\s*:?$/iu.test(s);
const load=async url=>new TextDecoder().decode(await officialFetch(url));
const current=schoolCalendar(new Date(),'Europe/Oslo');
const rows=[];
for(const [schoolId,grade] of targets){
 const row={school:schoolId,grade,year:2026,week:50,state:'error'};
 try{
  const expected=manifest.sources.find(t=>t.school===schoolId&&t.grade===grade);
  if(!expected)throw Error('missing_manifest_entry');
  const chosen={url:expected.pdf},source=expected.source||'';
  const bytes=await officialFetch(chosen.url,{pdf:true,fetchImpl:async(url,options)=>{
   const response=await fetch(url,options);if(!response.ok)throw sourceError(response.status);return response;
  }}),hash=digestPdf(bytes),pages=await pdfPages(bytes.slice());
  if(expected.sha256!==hash||expected.pages!==pages.length)throw Error('source_changed');
  row.pdf=chosen.url;row.source=source;row.sha256=hash;row.pages=pages.length;row.state='downloaded';
  const rules=analyzePdfPages(pages,grade,chosen.url,50,2026,source);
  row.rules=summary(rules);
  row.headings=pages.map((p,i)=>({page:i+1,width:p.width,height:p.height,headings:p.items.filter(t=>isHeading(norm(t.text))).slice(0,35).map(t=>({text:norm(t.text),x:Math.round(t.x),y:Math.round(t.y)}))}));
  row.newHomeworkFacts=homeworkFacts(pages).map(x=>({page:x.sourcePage,day:x.dueDay,subject:x.subject,evidence:x.evidence,length:x.text.length}));
  row.eventFacts=eventFacts(pages).reduce((counts,x)=>(counts[x.day]=(counts[x.day]||0)+1,counts),{});
  const gear=genericPackingFromPages(pages);
  row.anchorChecks={};
  if(schoolId==='fagerholt'&&grade==='7')row.anchorChecks.separateThursdayGymGear=['gymtøy','innesko'].every(label=>gear.some(x=>x.day==='Torsdag'&&x.label.toLowerCase()===label));
  if(schoolId==='nygaard'&&grade==='6')row.anchorChecks.sharedThursdayDeadline=homeworkFacts(pages).some(x=>x.dueDay==='Torsdag'&&/oppgavearket du fikk utdelt på mandag/i.test(x.text));
  if(schoolId==='sjostrand'&&grade==='5A')row.anchorChecks.splitThursdayHeader=extractHomeworkEvidenceCells(pages).some(x=>x.dueDay==='Torsdag');
  row.anchorPassed=Object.values(row.anchorChecks).every(Boolean);
  row.homeworkEvidence=extractHomeworkEvidenceCells(pages).map(c=>({page:c.sourcePage,day:c.dueDay,subject:c.subject,length:c.text.length}));
  row.packingEvidence=genericPackingFromPages(pages).map(c=>({page:c.sourcePage,day:c.day||null,groupScoped:Boolean(c.group),every:c.every}));
  if(current.year===2026&&current.week===50){
   try{
    const response=await fetch('https://www.skoleuka.no/api/plan?'+new URLSearchParams({school:schoolId,grade,statusOnly:'1'}),{signal:AbortSignal.timeout(45000)});
    if(!response.ok)throw Error('http_'+response.status);
    const plan=await response.json();
    let info;try{info=JSON.parse(Buffer.from(String(plan.practicalPriorityToken||'').split('.')[0],'base64url').toString('utf8'));}catch{}
    if(plan.parser==='ai'&&plan.aiStatus==='ready'&&plan.year===2026&&plan.week===50&&info?.hash===hash){
     row.cached=summary(plan);row.reconciledPacking=summary(reconcilePacking(plan,pages));row.cacheState='matched_hash';
    }else row.cacheState='no_matching_ready_cache';
   }catch{row.cacheState='read_failed';}
  }else row.cacheState='outside_target_week';
 }catch(e){if(historicalSourceUnavailable(e,current,manifest,{strict:process.env.REQUIRE_HISTORICAL_PDFS==='true'})){row.state='not_verified';row.error='historical_http_'+e.status;reportUnavailable(schoolId+' '+grade+' W50',row.error);}else{row.state='error';row.error=['source_changed','missing_manifest_entry'].includes(e.message)?e.message:'source_unavailable';}}
 rows.push(row);console.log('W50_SOURCE '+JSON.stringify(row));
}
mkdirSync('quality-w50-results',{recursive:true});writeFileSync('quality-w50-results/report.json',JSON.stringify({targets:rows.length,downloaded:rows.filter(x=>x.state==='downloaded').length,rows},null,2));
console.log('SOURCE_COVERAGE '+JSON.stringify({verified:rows.filter(x=>x.state==='downloaded'&&x.anchorPassed).length,notVerified:rows.filter(x=>x.state==='not_verified').length,failed:rows.filter(x=>x.state==='error'||x.anchorPassed===false).length}));
if(rows.some(x=>x.state==='error'||x.anchorPassed===false))process.exitCode=1;
