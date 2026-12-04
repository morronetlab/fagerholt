import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcilePacking,PACKING_CONSISTENCY_VERSION} from '../lib/packing-consistency.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
import {refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
const lines=[
 'Nissefest: På onsdag skal vi ha nissefest! Vi skal gå rundt juletreet, og det blir servert grøt til de',
 'som ønsker det. Ta gjerne med vanlig niste også. Elevene kan ha på seg nisselue og kle seg litt',
 'nissete denne dagen (hvis de har lyst), men uten masker eller nisseskjegg.',
 'Lagedag: Torsdag 10. desember skal vi ha lagedag på trinnet. Mange har allerede tatt med et',
 'rent, gjennomsiktig glass, for eksempel et tomt syltetøyglass. Vi minner om at de som ennå ikke',
 'har tatt med glass, må huske dette innen torsdag. Det er også fint om alle elevene tar med seg en',
 'pose som de kan bruke til å frakte det de lager på lagedagen, hjem.',
 'Pennal: De fleste elevene har nå pennal med blyant og viskelær på plass, noe som er veldig',
 'positivt! Det er likevel fortsatt noen som mangler dette. Vi minner derfor om at alle elevene skal',
 'ha et pennal med blyant og viskelær tilgjengelig på skolen.',
 'Klær etter vær: Vi minner igjen om varme klær, gjerne lue og votter. Vi er ute i siste time både',
 'mandag og tirsdag, så lenge været tillater det.'
];
const pages=[{width:595,height:842,items:lines.map((text,i)=>({text,x:70,y:100+14*i,width:450}))}];
const make=()=>({year:2026,week:50,grade:'3',schoolId:'fagerholt',days:Object.fromEntries(DAYS.map(d=>[d,{events:[],bring:[]}])),homework:[],everyday:[],notices:[],dayNotes:{},packingConsistencyVersion:3});
test('source paragraphs recover required and optional packing, remove duplicate glass/hat, keep unrelated equipment',()=>{
 const p=make();p.days.Onsdag.events=[{title:'Nissefest'},{title:'Nissefest: På onsdag skal vi ha nissefest!'}];p.days.Onsdag.bring=[{label:'Nisselue'},{label:'Nissetøy'}];p.days.Torsdag.bring=[{label:'Syltetøyglass'},{label:'Tomt glass'},{label:'Pose'},{label:'Gymsko'}];
 const n=reconcilePacking(p,pages);
 assert.equal(n.packingConsistencyVersion,PACKING_CONSISTENCY_VERSION);
 assert.equal(n.everyday.filter(x=>/pennal/i.test(x.label)).length,1);
 for(const d of ['Mandag','Tirsdag'])assert.equal(n.days[d].bring.filter(x=>/varme klær/i.test(x.label)).length,1);
 assert.equal(n.days.Onsdag.bring.filter(x=>/nisselue/i.test(x.label)).length,1);
 assert.ok(n.days.Onsdag.bring.some(x=>/nisselue.*valgfritt/i.test(x.label)));
 assert.ok(n.days.Onsdag.bring.some(x=>/vanlig niste/i.test(x.label)));
 assert.equal(n.days.Onsdag.events.filter(x=>/nissefest/i.test(x.title)).length,1);
 assert.equal(n.days.Torsdag.bring.filter(x=>/glass/i.test(x.label)).length,1);
 assert.ok(n.days.Torsdag.bring.some(x=>/ikke allerede er levert/i.test(x.note||'')));
 assert.equal(n.days.Torsdag.bring.filter(x=>/pose/i.test(x.label)).length,1);
 assert.ok(n.days.Torsdag.bring.some(x=>x.label==='Gymsko'));
 const again=reconcilePacking(n,pages);
 assert.deepEqual(again.days,n.days);assert.deepEqual(again.everyday,n.everyday);
 assert.deepEqual(refreshCachedEvidence(p,pages).plan.days.Torsdag.bring.filter(x=>/glass/i.test(x.label)).length,1);
});
test('never infer seasonal equipment from an event name alone or broaden group instructions',()=>{
 const p=make();
 const q=[{width:595,height:842,items:[{text:'Nissefest: Onsdag har vi nissefest.',x:70,y:100,width:350},{text:'Nissefest: Rød gruppe kan ha på seg nisselue hvis de har lyst på onsdag.',x:70,y:140,width:450}]}];
 assert.deepEqual(reconcilePacking(p,q).days.Onsdag.bring,[]);
});
