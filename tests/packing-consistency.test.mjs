import test from 'node:test';
import assert from 'node:assert/strict';
import {literalPackingInstructions,genericPackingFromPages,reconcilePacking,PACKING_CONSISTENCY_VERSION} from '../lib/packing-consistency.mjs';
import {refreshCachedEvidence,needsCachedEvidenceRefresh} from '../lib/plan-cache-evidence.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
import {packingFingerprint} from '../public/shared/packing-fingerprint.mjs';
import {scopedPackingItems} from '../public/barn/child-learning.mjs';
const token=(text,x,y)=>({text,x,y,width:Math.min(100,text.length*4)});
const page=items=>({width:800,height:600,items});
const quote='Ta med et rent, gjennomsiktig glass, for eksempel et tomt syltetøyglass.';
const plan=()=>({year:2026,week:49,grade:'3',schoolId:'fagerholt',days:Object.fromEntries(DAYS.map(day=>[day,{events:[],bring:[]}])),everyday:[],homework:[],notices:[],dayNotes:{Torsdag:[{text:'Lagedag for trinnet. '+quote+' Glassene oppbevares på skolen frem til bruk.'}]},provenance:[]});
// Screenshot-based reproduction of Fagerholt week 49, not a downloaded PDF.
const glassPages=[page([token('Torsdag',50,50),token('Lagedag for trinnet.',50,64),token(quote,50,78)])];
test('Fagerholt screenshot fixture: one glass, not two alternative objects',()=>{
 const input=plan();
 const next=reconcilePacking(input,glassPages);
 assert.equal(next.days.Torsdag.bring.length,1);
 assert.match(next.days.Torsdag.bring[0].label,/syltetøyglass/u);
 assert.equal(next.days.Fredag.bring.length,0);
 assert.equal(next.packingAudit.missing,0);
 assert.equal(input.days.Torsdag.bring.length,0);
 assert.equal(reconcilePacking(next,glassPages).days.Torsdag.bring.length,1);
});
test('arbitrary objects, multiple objects, permission, and negation',()=>{
 const labels=text=>literalPackingInstructions(text).map(x=>x.label);
 assert.deepEqual(labels('Ta med en tom melkekartong og en lommelykt.'),['Tom melkekartong','Lommelykt']);
 assert.deepEqual(labels('Dere kan gjerne ta med en bamse.'),['Bamse (valgfritt)']);
 for(const text of ['Ikke ta med kniv.','Husk å lese side 2.','Vi skal ha svømming.','Læreren skal ta med papir.'])assert.deepEqual(labels(text),[]);
});
test('table geometry establishes day without borrowing another column',()=>{
 const pages=[page([...DAYS.map((d,i)=>token(d,70+140*i,20)),token('Ta med en dorull.',490,45),token('Svømming',630,45)])];
 const items=genericPackingFromPages(pages);
 assert.deepEqual(items.map(x=>[x.day,x.label]),[['Torsdag','Dorull']]);
});
test('group label is preserved; ambiguity is not silently made common',()=>{
 const items=literalPackingInstructions('Rød gruppe må ha med en lommelykt.',{day:'Torsdag'});
 assert.equal(items[0].group,'Rød gruppe');
 assert.deepEqual(literalPackingInstructions('Rød gruppe og blå gruppe må ha med en lommelykt.',{day:'Torsdag'}),[]);
 const next=reconcilePacking(plan(),[page([token('Torsdag',50,50),token('Rød gruppe må ha med en lommelykt.',50,64)])]);
 assert.equal(next.days.Torsdag.bring[0].group,'Rød gruppe');
});
test('unknown day or AI-only instruction is diagnosed, not invented',()=>{
 const next=reconcilePacking(plan(),[page([token(quote,50,50)])]);
 assert.equal(next.days.Torsdag.bring.length,0);assert.equal(next.packingAudit.status,'attention');
 assert.equal(next.packingAudit.missing,1);assert.equal(next.packingAudit.unresolved,1);
 const noText=reconcilePacking(plan(),[]);
 assert.equal(noText.packingAudit.status,'unverified');
 assert.equal(noText.days.Torsdag.bring.length,0);
});
test('existing cache receives new source verification without a new AI request',()=>{
 const input=plan();assert.equal(needsCachedEvidenceRefresh(input),true);
 const {plan:next,changed}=refreshCachedEvidence(input,glassPages);
 assert.equal(changed,true);assert.equal(next.packingConsistencyVersion,PACKING_CONSISTENCY_VERSION);
 assert.match(next.days.Torsdag.bring[0].label,/syltetøyglass/u);
});

// Coordinates reconstructed from the live diagnosis in #239 (page 2).
// Text reconstructed from the displayed school instruction, not a full PDF fixture.
const wrappedPages=[{width:596,height:842,items:[]},{width:596,height:842,items:[
 {text:'Lagedag',x:76.1,y:538.7875,width:44},
 {text:'Torsdag har vi lagedag for trinnet. Ta med et rent,',x:122.7758,y:538.7875,width:411.5332},
 {text:'gjennomsiktig glass, for eksempel et tomt syltetøyglass.',x:76.1,y:553.4359,width:464.8125},
 {text:'Glassene oppbevares på skolen frem til bruk.',x:76.1,y:568.0843,width:466.1133}
]}];
const wrappedQuote='Lagedag Torsdag har vi lagedag for trinnet. '+quote;
function wrappedPlan(){
 const p=plan();
 p.packingConsistencyVersion=1;
 p.days.Torsdag.events=[{title:'Lagedag for trinnet. '+quote}];
 p.provenance=[{kind:'event',day:'Torsdag',sourcePage:2,sourceQuote:wrappedQuote},{kind:'day-note',day:'Torsdag',sourcePage:2,sourceQuote:wrappedQuote}];
 return p;
}
test('P7 repairs a v1 cached plan using wrapped source text and explicit weekday provenance',()=>{
 const p=wrappedPlan();
 assert.equal(needsCachedEvidenceRefresh(p),true);
 const next=refreshCachedEvidence(p,wrappedPages).plan;
 assert.equal(next.packingConsistencyVersion,PACKING_CONSISTENCY_VERSION);
 assert.equal(next.days.Torsdag.bring.length,1);
 assert.match(next.days.Torsdag.bring[0].label,/syltetøyglass/u);
 assert.equal(next.packingAudit.missing,0);
 assert.equal(reconcilePacking(next,wrappedPages).days.Torsdag.bring.length,1);
 assert.equal(p.days.Torsdag.bring.length,0);
 for(const day of DAYS.filter(d=>d!=='Torsdag'))assert.equal(next.days[day].bring.length,0);
});
test('P7 cannot reuse a fabricated or wrong-day quote, even with the item on the page',()=>{
 const p=wrappedPlan();
 p.provenance=p.provenance.map(x=>({...x,sourceQuote:x.sourceQuote.replace('lagedag','svømming')}));
 assert.equal(reconcilePacking(p,wrappedPages).days.Torsdag.bring.length,0);
 const q=wrappedPlan();
 q.provenance=q.provenance.map(x=>({...x,day:'Fredag'}));
 assert.equal(reconcilePacking(q,wrappedPages).days.Fredag.bring.length,0);
});
test('P7 does not broaden group scope or override a source negation',()=>{
 const p=wrappedPlan();
 const source='Torsdag: Rød gruppe må ha med en lommelykt.';
 p.days.Torsdag.events=[{title:'Ta med en lommelykt.'}];
 p.dayNotes={};
 p.provenance=[{kind:'event',day:'Torsdag',sourcePage:1,sourceQuote:source}];
 const next=reconcilePacking(p,[page([token(source,50,50)])]);
 assert.ok(next.days.Torsdag.bring.every(x=>x.group==='Rød gruppe'));
 const neg='Torsdag: Ikke ta med en lommelykt.';
 p.provenance[0].sourceQuote=neg;
 assert.equal(reconcilePacking(p,[page([token(neg,50,50)])]).days.Torsdag.bring.length,0);
});

// Exact relevant source paragraph and positions from live diagnostic 46904120391.
// Date is next Thursday, not Thursday of the source document's school week.
const actualSource=[{width:596,height:842,items:[]},{width:596,height:842,items:[
 {text:'Lagedag:',x:76.099998,y:538.7874775,width:44},
 {text:'Torsdag 10. desember skal vi ha lagedag på trinnet. I den forbindelse ønsker vi at alle',x:122.77577925,y:538.7874775,width:411.5332013100001},
 {text:'elevene tar med seg et rent, gjennomsiktig glass, for eksempel et tomt syltetøyglass. Mange har',x:76.099998,y:553.4359175,width:464.8124982000005},
 {text:'allerede tatt med glass, men vi minner om at de som ennå ikke har gjort det, må huske å ta med',x:76.099998,y:568.0843475,width:466.1132832000005},
 {text:'et innen lagedagen. Glassene oppbevares på skolen frem til de skal brukes.',x:76.099998,y:582.7327875,width:360}
]}];
const actualQuote='Lagedag: Torsdag 10. desember skal vi ha lagedag på trinnet. I den forbindelse ønsker vi at alle elevene tar med seg et rent, gjennomsiktig glass, for eksempel et tomt syltetøyglass.';
const actualPlan=()=>{const p=wrappedPlan();p.provenance=p.provenance.map(x=>({...x,sourceQuote:actualQuote}));return p;};
test('actual Fagerholt source: preparation has real next-week deadline, one shared completion key, no wrongly dated event',()=>{
 const next=refreshCachedEvidence(actualPlan(),actualSource).plan;
 const keys=[];
 for(const day of DAYS){
  const items=scopedPackingItems(next,{group:'Rød gruppe'},day).filter(x=>/syltetøyglass/u.test(x.label));
  assert.equal(items.length,1);
  assert.equal(items[0].prepareBy,'2026-12-10');
  assert.match(items[0].note,/10\. desember/u);
  keys.push(packingFingerprint({school:'fagerholt',grade:'3',year:2026,week:49,day,item:items[0]}));
 }
 assert.equal(new Set(keys).size,1);
 assert.equal(next.days.Torsdag.events.length,0);
 assert.equal(next.dayNotes.Torsdag.length,0);
 assert.ok(next.notices.some(x=>String(x?.text||x).includes('10. desember')));
 const again=reconcilePacking(next,actualSource);
 assert.equal(again.days.Torsdag.bring.filter(x=>/syltetøyglass/u.test(x.label)).length,1);
});
test('a future event alone does not establish a current-week packing date',()=>{
 const noDeadline=structuredClone(actualSource);
 noDeadline[1].items=noDeadline[1].items.slice(0,3);
 const next=reconcilePacking(actualPlan(),noDeadline);
 assert.equal(next.days.Torsdag.bring.length,0);
});

test('P7.1 repairs screenshot duplicate in v2 cache and retains original checked key',()=>{
 const p=plan();
 p.packingConsistencyVersion=2;
 const existing={label:'Beskjæringssaks'};
 p.days.Mandag.bring=[existing,{label:'Egen beskjæringssaks eller lignende denne'}];
 const source=[page([token('Mandag',50,50),token('Ta med egen beskjæringssaks eller lignende denne uka om mulig. Ikke bruk kniv.',50,64)])];
 const key=item=>packingFingerprint({school:'fagerholt',grade:'3',year:2026,week:49,day:'Mandag',item});
 assert.equal(needsCachedEvidenceRefresh(p),true);
 const next=refreshCachedEvidence(p,source).plan;
 assert.equal(next.packingConsistencyVersion,PACKING_CONSISTENCY_VERSION);
 assert.equal(next.days.Mandag.bring.length,1);
 assert.equal(next.days.Mandag.bring[0].label,existing.label);
 assert.match(next.days.Mandag.bring[0].note,/valgfritt/iu);
 assert.equal(key(next.days.Mandag.bring[0]),key(existing));
 assert.equal(p.days.Mandag.bring.length,2);
 assert.equal(reconcilePacking(next,source).days.Mandag.bring.length,1);
 assert.ok(!next.days.Mandag.bring.some(x=>/kniv/iu.test(x.label)));
});
test('P7.1 prevents a second candidate on fresh repair; optional source remains optional',()=>{
 const p=plan();p.days.Mandag.bring=[{label:'Lommelykt'}];
 const source=[page([token('Mandag',50,50),token('Ta med egen lommelykt om mulig.',50,64)])];
 const next=reconcilePacking(p,source);
 assert.deepEqual(next.days.Mandag.bring,[{label:'Lommelykt',note:'Valgfritt – om mulig.'}]);
});
test('P7.1 preserves distinct equipment, quantities, alternatives, groups, dates and preparation identity',()=>{
 const p=plan();
 p.days.Mandag.bring=[{label:'Lommelykt'},{label:'Egen lommelykt'},{label:'To lommelykter'},{label:'Lommelykt eller hodelykt'},{label:'Hodelykt'},{label:'Egen lommelykt',group:'Rød gruppe'},{label:'Egen lommelykt',prepareBy:'2026-12-10'}];
 p.days.Tirsdag.bring=[{label:'Egen lommelykt'}];
 const source=[page([token('Mandag',50,50),token('Ta med egen lommelykt.',50,64)])];
 const next=reconcilePacking(p,source);
 assert.equal(next.days.Mandag.bring.length,6);
 assert.equal(next.days.Tirsdag.bring.length,1);
 assert.ok(next.days.Mandag.bring.some(x=>x.group==='Rød gruppe'));
 assert.ok(next.days.Mandag.bring.some(x=>x.prepareBy==='2026-12-10'));
 assert.ok(next.days.Mandag.bring.some(x=>x.label==='Lommelykt eller hodelykt'));
 assert.ok(next.days.Mandag.bring.some(x=>x.label==='To lommelykter'));
 assert.deepEqual(reconcilePacking(p,[]).days.Mandag.bring,p.days.Mandag.bring);
});

test('P7.1 actual page-2 line wrapping and conditional school wording preserve existing scissors key',()=>{
 const p=plan();p.packingConsistencyVersion=2;
 p.days.Mandag.bring=[{label:'Beskjæringssaks'},{label:'Egen beskjæringssaks eller lignende denne'}];
 // Coordinates and conditional clause from live diagnosis 46919278477.
 const source=[page([
  token('Mandag:',76.099998,236.4671675),
  token('Elevene gjorde en super innsats med å sanke pinner til lagedagen forrige mandag, men',123.02773275,236.4671675),
  token('vi trenger fortsatt flere før vi har nok. Vi fortsetter derfor sankingen denne mandagen. Det hadde',76.099998,251.1155975),
  token('vært flott om de som har mulighet, kunne ta med egen beskjæringssaks eller lignende denne',76.099998,265.7640375),
  token('mandagen også. Vi bruker ikke kniv.',76.099998,280.4124775)
 ])];
 const result=reconcilePacking(p,source);
 assert.deepEqual(result.days.Mandag.bring,[{label:'Beskjæringssaks',note:'Valgfritt – om mulig.'}]);
 assert.deepEqual(reconcilePacking(result,source).days.Mandag.bring,result.days.Mandag.bring);
 assert.deepEqual(literalPackingInstructions('Ta med en lommelykt om du har mulighet.').map(x=>x.label),['Lommelykt (valgfritt)']);
 assert.deepEqual(literalPackingInstructions('Elevene må ta med en lommelykt.').map(x=>x.optional),[false]);
});

test('dated weekday header and wrapped reminder keep source day and do not create a bare adjective',()=>{
 const rows=[...DAYS.map((d,i)=>token(d+' '+(7+i)+'.12',70+140*i,20)),
  token('Utelek',70,45),token('Bibliotek',210,45),token('Nissefest',350,45),
  token('Lagedag: Husk tomt',490,45),token('syltetøyglass og pose',490,58),token('til det du lager.',490,71),token('Julekonsert',490,97),token('Gym',630,45)];
 const items=genericPackingFromPages([page(rows)]);
 assert.deepEqual(items.map(x=>[x.day,x.label]),[['Torsdag','Tomt syltetøyglass'],['Torsdag','Pose']]);
 assert.deepEqual(literalPackingInstructions('Husk tomt').map(x=>x.label),[]);
 const p={...plan(),year:2026,week:50,dayNotes:{Torsdag:[{text:'Lagedag: Husk tomt syltetøyglass og pose til det du lager.'}]}};
 const result=reconcilePacking(p,[page(rows)]);
 assert.equal(result.packingAudit.status,'ok');
 assert.equal(result.days.Torsdag.bring.length,2);
 assert.equal(result.days.Onsdag.bring.length,0);
});
