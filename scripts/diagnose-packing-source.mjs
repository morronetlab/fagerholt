/** Read-only diagnosis: statusOnly does not dispatch AI jobs.
 * Log aggregate findings and coordinates, never full PDF or plan content. */
import {schoolCalendar} from '../lib/calendar.mjs';
import {weekRelation,reportUnavailable} from './historical-source-status.mjs';
import {packingFingerprint} from '../public/shared/packing-fingerprint.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {genericPackingFromPages,reconcilePacking,literalPackingInstructions,PACKING_CONSISTENCY_VERSION} from '../lib/packing-consistency.mjs';
const get=async url=>{
 const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000),headers:{'User-Agent':'Ukeplanen/production-verification'}});
 if(!r.ok)throw Error('HTTP '+r.status);return r;
};
const current=schoolCalendar(new Date(),'Europe/Oslo');
const relation=weekRelation(current,{year:2026,week:49});
if(relation!=='current'){
 if(process.env.REQUIRE_LIVE_PACKING==='true')throw Error('Historical live cache unavailable outside target week 49');
 reportUnavailable('Fagerholt week 49 live cache','outside_target_week; deterministic fixture check runs separately');
 process.exit(0);
}
const plan=await (await get('https://www.skoleuka.no/api/plan?school=fagerholt&grade=3&statusOnly=1')).json();
const glass=s=>/syltetøyglass|gjennomsiktig glass/iu.test(s||'');
const packing=plan.days?.Torsdag?.bring||[];
const result={year:plan.year,week:plan.week,aiStatus:plan.aiStatus,parser:plan.parser,version:plan.packingConsistencyVersion??null,audit:plan.packingAudit??null,thursdayPackingCount:packing.length,glassInPacking:packing.some(x=>glass(x.label)),glassInThursdayEvent:(plan.days?.Torsdag?.events||[]).some(x=>glass(x.title)),glassInThursdayNote:(plan.dayNotes?.Torsdag||[]).some(x=>glass(x.text)),sourceQuotes:(plan.provenance||[]).filter(x=>glass(x.sourceQuote)).map(x=>({kind:x.kind,day:x.day,page:x.sourcePage,explicitThursday:/torsdag/iu.test(x.sourceQuote)}))};
if(plan.year!==2026||plan.week!==49||!plan.pdf){console.log(JSON.stringify(result,null,2));throw Error('Target week/source not available');}
const url=new URL(plan.pdf);
if(url.protocol!=='https:'||!['www.minskole.no','minskole.no','www.minskule.no','minskule.no'].includes(url.hostname))throw Error('Unexpected source host');
const bytes=new Uint8Array(await (await get(url)).arrayBuffer());
if(bytes.length>14*1024*1024||String.fromCharCode(...bytes.slice(0,4))!=='%PDF')throw Error('Invalid source PDF');
const pages=await pdfPages(bytes);
result.layout=pages.map((p,i)=>({page:i+1,width:p.width,height:p.height,glassTokens:p.items.filter(t=>glass(t.text)||/\bglass\b/iu.test(t.text)).map(t=>({x:t.x,y:t.y,width:t.width,hasCommand:/ta med|ha med|husk/iu.test(t.text),hasExample:/syltetøyglass/iu.test(t.text)})),dayTokens:p.items.flatMap(t=>{const days=t.text.match(/\b(?:mandag|tirsdag|onsdag|torsdag|fredag)\b/giu);return days?[{days,x:t.x,y:t.y,width:t.width,headingOnly:/^(?:mandag|tirsdag|onsdag|torsdag|fredag)\s*:?$/iu.test(t.text)}]:[];})}));
result.extracted=genericPackingFromPages(pages).filter(x=>glass(x.label)).map(x=>({day:x.day,groupScoped:!!x.group,page:x.sourcePage,optional:x.optional}));
const repaired=reconcilePacking(plan,pages);
result.repaired=!!repaired.days?.Torsdag?.bring?.some(x=>glass(x.label));
result.repairedAudit=repaired.packingAudit;
result.glassCountAfterRepair=(repaired.days?.Torsdag?.bring||[]).filter(x=>glass(x.label)).length;
const preparations=Object.entries(repaired.days||{}).flatMap(([day,entry])=>(entry.bring||[]).filter(x=>glass(x.label)).map(item=>({day,item})));
result.deadlines=[...new Set(preparations.map(x=>x.item.prepareBy??null))];
result.sharedKeys=new Set(preparations.map(({day,item})=>packingFingerprint({school:'fagerholt',grade:'3',year:2026,week:49,day,item}))).size;
result.wrongDatedEvent=(repaired.days?.Torsdag?.events||[]).some(x=>glass(x.title));
result.wrongDatedNote=(repaired.dayNotes?.Torsdag||[]).some(x=>glass(x.text));
result.idempotent=(reconcilePacking(repaired,pages).days?.Torsdag?.bring||[]).filter(x=>glass(x.label)).length===result.glassCountAfterRepair;
// Limited diagnostic for the source paragraph only, no unrelated PDF content.
if(!result.repaired){
 const glassPage=pages[1];
 result.sourceContext=(glassPage?.items||[]).filter(t=>t.y>=538&&t.y<610&&t.x>=70).map(t=>({text:t.text.slice(0,160),x:t.x,y:t.y}));
 result.relevantQuotes=(plan.provenance||[]).filter(x=>glass(x.sourceQuote)).map(x=>({day:x.day,quote:x.sourceQuote}));
}
const scissors=x=>/beskjæringssaks/iu.test(x?.label||'');
const beforeScissors=(plan.days?.Mandag?.bring||[]).filter(scissors);
const afterScissors=(repaired.days?.Mandag?.bring||[]).filter(scissors);
const originalScissors=beforeScissors.find(x=>x.label==='Beskjæringssaks');
const key=item=>packingFingerprint({school:'fagerholt',grade:'3',year:2026,week:49,day:'Mandag',item});
result.scissors={before:beforeScissors.length,after:afterScissors.length,retainedOriginalKey:!originalScissors||afterScissors.some(x=>key(x)===key(originalScissors)),optional:afterScissors.some(x=>/valgfritt|om mulig/iu.test(x.label+' '+(x.note||''))),knife:(repaired.days?.Mandag?.bring||[]).some(x=>/\bkniv\b/iu.test(x.label)),idempotent:(reconcilePacking(repaired,pages).days?.Mandag?.bring||[]).filter(scissors).length===1};
if(result.scissors.after!==1||!result.scissors.optional){
 result.scissors.sourceCandidates=genericPackingFromPages(pages).filter(x=>scissors(x)).map(x=>({label:x.label,day:x.day,optional:x.optional,group:x.group}));
 result.scissors.labels=afterScissors.map(x=>({label:x.label,note:x.note}));
 result.scissors.sourceContext=pages.flatMap((p,i)=>p.items.filter(t=>/beskjæringssaks/iu.test(t.text)).map(anchor=>({page:i+1,lines:p.items.filter(t=>Math.abs(t.y-anchor.y)<=35&&Math.abs(t.x-anchor.x)<=55).map(t=>({text:t.text,x:t.x,y:t.y}))})));
 result.scissors.provenance=(plan.provenance||[]).filter(x=>/beskjæringssaks/iu.test(x.sourceQuote||'')).map(x=>({kind:x.kind,day:x.day,page:x.sourcePage,quote:x.sourceQuote}));
}
console.log(JSON.stringify(result,null,2));
if(result.scissors.after!==1||!result.scissors.retainedOriginalKey||!result.scissors.optional||result.scissors.knife||!result.scissors.idempotent)throw Error('P7.1 failed original PDF deduplication acceptance');
if(!result.repaired||result.glassCountAfterRepair!==1||result.deadlines.length!==1||result.deadlines[0]!=='2026-12-10'||result.sharedKeys!==1||result.wrongDatedEvent||result.wrongDatedNote||!result.idempotent)throw Error('P7 failed original PDF acceptance check');
if(!result.glassInPacking)console.log('::notice::Candidate repairs live cached plan; production has not yet been updated.');
if(process.env.REQUIRE_LIVE_PACKING==='true'&&(!result.glassInPacking||result.version!==PACKING_CONSISTENCY_VERSION||!packing.some(x=>glass(x.label)&&x.prepareBy==='2026-12-10')||result.glassInThursdayEvent||result.glassInThursdayNote||beforeScissors.length!==1))throw Error('Production has not yet repaired the cached plan');
