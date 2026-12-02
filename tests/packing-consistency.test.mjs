import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {literalPackingInstructions,genericPackingFromPages,reconcilePacking,PACKING_CONSISTENCY_VERSION} from '../lib/packing-consistency.mjs';
import {refreshCachedEvidence,needsCachedEvidenceRefresh} from '../lib/plan-cache-evidence.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
const token=(text,x,y)=>({text,x,y,width:Math.min(100,text.length*4)});
const page=items=>({width:800,height:600,items});
const reference=JSON.parse(readFileSync(new URL('./quality/packing-screenshot-reference-w49.json',import.meta.url),'utf8'));
const quote=reference.sourceText;
const plan=()=>({year:2026,week:49,grade:'3',schoolId:'fagerholt',days:Object.fromEntries(DAYS.map(day=>[day,{events:[],bring:[]}])),everyday:[],homework:[],notices:[],dayNotes:{Torsdag:[{text:'Lagedag for trinnet. '+quote+' Glassene oppbevares på skolen frem til bruk.'}]},provenance:[]});
// Screenshot-based reproduction of Fagerholt week 49, not a downloaded PDF.
const glassPages=[page([token('Torsdag',50,50),token('Lagedag for trinnet.',50,64),token(quote,50,78)])];
test('Fagerholt screenshot fixture: one glass, not two alternative objects',()=>{
 const input=plan();
 const next=reconcilePacking(input,glassPages);
 assert.equal(next.days[reference.expected.day].bring.length,reference.expected.count);
 assert.ok(next.days[reference.expected.day].bring[0].label.includes(reference.expected.contains));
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
