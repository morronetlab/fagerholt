import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkGolden} from '../scripts/check-w50-golden.mjs';
const load=name=>JSON.parse(readFileSync(new URL('./quality/'+name,import.meta.url),'utf8'));
const manifest=load('w50-incident-sources.json'),golden=load('w50-golden-review.json');
const get=(school,grade)=>golden.cases.find(c=>c.school===school&&c.grade===grade);
test('all seven hash-matched references have complete page and category coverage',()=>{
 const result=checkGolden(manifest,golden);
 assert.equal(result.structureComplete,true,JSON.stringify(result.errors));
 assert.equal(golden.cases.reduce((n,c)=>n+c.pages.length,0),13);
 assert.ok(golden.cases.every(c=>c.facts.length>0));
});
test('pending human review cannot pass the release gate',()=>{
 const pending=structuredClone(golden);
 pending.status='source_reviewed_pending_human';
 pending.cases[0].humanReview={status:'pending'};
 const result=checkGolden(manifest,pending);
 assert.equal(result.structureComplete,true);
 assert.equal(result.ready,false);
});
test('source hash changes fail structural validation',()=>{
 const changed=structuredClone(golden);changed.cases[0].sha256='0'.repeat(64);
 assert.equal(checkGolden(manifest,changed).structureComplete,false);
});
test('blank page is real and no content may be attributed to it',()=>{
 const c=get('sjostrand','2');
 assert.equal(c.pages[1].blank,true);
 assert.equal(c.facts.some(f=>f.page===2),false);
 const changed=structuredClone(golden);changed.cases.find(x=>x.school==='sjostrand'&&x.grade==='2').facts[0].page=2;
 assert.equal(checkGolden(manifest,changed).structureComplete,false);
});
test('source anchors: deadlines, exact group cells, optional tasks and distinct gear',()=>{
 const f=get('fagerholt','7').facts;
 assert.ok(['Gymtøy','Innesko'].every(t=>f.some(x=>x.category==='packing'&&x.day==='Torsdag'&&x.text===t)));
 const n=get('nygaard','6').facts;
 assert.equal(n.filter(x=>x.category==='homework'&&x.deadlineHeader==='Innen torsdag:'&&x.day==='Torsdag').length,3);
 const j=get('justvik','6').facts;
 assert.ok(j.some(x=>x.day==='Tirsdag'&&x.time==='09:00'&&x.text==='M&H'&&x.group==='A'));
 assert.ok(j.some(x=>x.day==='Tirsdag'&&x.time==='09:00'&&x.text==='SF'&&x.group==='B'));
 assert.ok(j.some(x=>x.category==='homework'&&x.subject==='English'&&x.day==='Onsdag'));
 const s=get('sjostrand','2').facts;
 assert.ok(s.some(x=>x.category==='homework'&&x.selection==='self_selected_days'&&x.day===null&&x.repeatDays.length===0));
 assert.ok(s.some(x=>x.category==='packing'&&x.text==='Gymsko'&&x.day==='Fredag'));
 const w=get('wildsminne','3').facts;
 assert.ok(w.some(x=>x.category==='homework'&&x.sourceQuote==='Kan: s. 71'&&x.requirement==='optional'));
 assert.ok(w.some(x=>x.category==='packing'&&x.every===true&&x.repeatDays.length===5));
});
