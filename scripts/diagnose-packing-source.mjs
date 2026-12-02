/** Read-only diagnosis: statusOnly does not dispatch AI jobs.
 * Log aggregate findings and coordinates, never full PDF or plan content. */
import {pdfPages} from '../netlify/functions/plan.mjs';
import {genericPackingFromPages,reconcilePacking,literalPackingInstructions} from '../lib/packing-consistency.mjs';
const get=async url=>{
 const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000),headers:{'User-Agent':'Ukeplanen/production-verification'}});
 if(!r.ok)throw Error('HTTP '+r.status);return r;
};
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
result.repaired=!!reconcilePacking(plan,pages).days?.Torsdag?.bring?.some(x=>glass(x.label));
console.log(JSON.stringify(result,null,2));
if(!result.glassInPacking)console.log('::warning::The live Thursday packing checklist still lacks the screenshot instruction.');
