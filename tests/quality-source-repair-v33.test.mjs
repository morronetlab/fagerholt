import test from 'node:test';
import assert from 'node:assert/strict';
import {DAYS} from '../public/shared/calendar.mjs';
import {extractSubjectHomeworkBlocks,homeworkFacts,eventFacts} from '../lib/quality-source-evidence.mjs';
import {applyTargetedRepairs} from '../lib/quality-targeted-repair.mjs';
import {extractHomeworkDeadlineCells} from '../lib/homework-grid.mjs';
import {literalPackingInstructions,genericPackingFromPages} from '../lib/packing-consistency.mjs';
import {exportQualityDetails} from '../public/drift/quality-cases.mjs';
const t=(text,x,y,width=text.length*4)=>({text,x,y,width});
const page=(items,width=596,height=842)=>({width,height,items});
const p=()=>({parser:'ai',schoolId:'fagerholt',grade:'7',week:50,year:2026,status:'ok',days:Object.fromEntries(DAYS.map(d=>[d,{events:[],bring:[]}])) ,homework:[],vocabulary:[],everyday:[],notices:[],dayNotes:{},packingAudit:{status:'ok'}});
const hw=page([t('Innen torsdag:',82,564),t('NORSK',82,588,32),t('Gjør oppgavearket du fikk utdelt på mandag.',120,588,199),t('ENGELSK:',85,670,44),t('Øv på gloser.',135,670,70)]);
test('source shared cutoff with separated subject labels, not the weekday in the exercise',()=>{
 const facts=extractSubjectHomeworkBlocks([hw]);assert.equal(facts.length,2);assert.ok(facts.every(x=>x.dueDay==='Torsdag'));assert.match(facts[0].text,/mandag/);
 assert.equal(extractSubjectHomeworkBlocks([page(hw.items.filter(x=>!x.text.includes('Innen')))]).length,0);
});
test('repair exact wrong homework deadline, complete a unique prefix, and collapse only identical duplicates',()=>{
 const text='Gjør oppgavearket du fikk utdelt på mandag.';
 const issue={category:'homework',sourcePage:1,sourceQuote:text,type:'wrong_day'};
 const old={...p(),homework:[{subject:'Norsk',text,dueDay:'Mandag',repeatDays:[]}]};
 const fixed=applyTargetedRepairs(old,[issue],[hw]);assert.equal(fixed.applied,1);assert.equal(fixed.plan.homework[0].dueDay,'Torsdag');assert.equal(old.homework[0].dueDay,'Mandag');
 const dup={...p(),homework:[fixed.plan.homework[0],{...fixed.plan.homework[0]}]};
 assert.equal(applyTargetedRepairs(dup,[{...issue,type:'duplicate'}],[hw]).plan.homework.length,1);
 const incomplete={...p(),homework:[{subject:'Norsk',text:'Gjør oppgavearket',dueDay:'Torsdag',repeatDays:[]}]};
 assert.equal(applyTargetedRepairs(incomplete,[{...issue,type:'incomplete'}],[hw]).plan.homework[0].text,text);
 const grouped={...old,homework:[{...old.homework[0],group:'Rød gruppe'}]};
 assert.equal(applyTargetedRepairs(grouped,[issue],[hw]).applied,0);
});
test('restore only exact unique timetable event to source column, keep other days and group scope',()=>{
 const source=page([...DAYS.map((d,i)=>t(d,40+104*i,100,40)),t('Julekonsert',354,130,48),t('Bibliotek',146,145,40),t('Lekser:',40,220,45)]);
 const facts=eventFacts([source]);assert.ok(facts.some(x=>x.day==='Torsdag'&&x.title==='Julekonsert'));
 const initial=p();initial.days.Mandag.events=[{title:'Julekonsert',time:null}];initial.days.Tirsdag.events=[{title:'Bibliotek',time:null}];
 const issue={category:'events',type:'wrong_day',sourcePage:1,sourceQuote:'Julekonsert'};
 const result=applyTargetedRepairs(initial,[issue],[source]);assert.equal(result.applied,1);assert.deepEqual(result.plan.days.Torsdag.events,[{title:'Julekonsert',time:null}]);assert.deepEqual(result.plan.days.Tirsdag,initial.days.Tirsdag);
 const ambiguous=page([...source.items,t('Julekonsert',40,150,48)]);
 assert.equal(applyTargetedRepairs(initial,[issue],[ambiguous]).applied,0);
});
test('complete split PDF deadline header without borrowing adjacent column text',()=>{
 const source=page([t('Lekser til tirsdag',85,420,82),t('Lekser til onsdag',275,420,83),t('Lekser til torsd',465,420,74),t('ag',540,420,9),t('Lekser til fredag',669,420,80),t('Les side 10.',34,445,70),t('Les side 11.',227,445,75),t('Les side 12.',420,445,70),t('Les side 13.',608,445,70)],842,595);
 const facts=extractHomeworkDeadlineCells([source]);assert.ok(facts.some(x=>x.dueDay==='Torsdag'&&x.text.includes('side 12')));assert.ok(!facts.some(x=>x.dueDay==='Onsdag'&&x.text.includes('side 12')));
});
test('explicit packing lists, optional lunch and plus separator do not create inferred gear',()=>{
 assert.deepEqual(literalPackingInstructions('Innegym - husk gymtøy+innesko',{day:'Torsdag'}).map(x=>x.label),['Gymtøy','Innesko']);
 assert.deepEqual(literalPackingInstructions('Gymsko og gymtøy på mandager').map(x=>[x.label,x.day]),[['Gymsko','Mandag'],['Gymtøy','Mandag']]);
 assert.equal(literalPackingInstructions('Gym på mandag').length,0);
 assert.equal(literalPackingInstructions('Ha gjerne med vanlig niste',{day:'Onsdag'})[0].optional,true);
});
test('detailed export distinguishes legacy, unavailable and ambiguous cases, does not dispatch review',async()=>{
 const summary={schools:[{id:'fagerholt',name:'Fagerholt',grades:['1','2','3'].map(grade=>({grade,year:2026,week:50,status:'partial'}))}]};
 let calls=0;
 const report=await exportQualityDetails(summary,async(t,key,action)=>{calls++;assert.equal(action,undefined);if(t.grade==='1')return {versions:[{},{}],selected:null};if(t.grade==='2')throw Error('unavailable');return {versions:[{}],selected:{pdf:'https://www.minskole.no/x.pdf',quality:{status:'partial'},details:{final:[{category:'homework',type:'wrong_day',sourceQuote:'Les side 12',quoteVerified:true}]},observed:[]}};});
 assert.equal(report.count,3);assert.equal(calls,3);assert.equal(report.cases[0].detailState,'ambiguous_pdf_version');assert.equal(report.cases[1].detailState,'read_failed');assert.equal(report.cases[2].detailState,'available');
});

test('fixed week 50 regression manifest contains the seven hash-verified original sources',async()=>{
 const fs=await import('node:fs/promises');const m=JSON.parse(await fs.readFile(new URL('./quality/w50-incident-sources.json',import.meta.url),'utf8'));
 assert.equal(m.sources.length,7);assert.equal(new Set(m.sources.map(x=>x.school+'/'+x.grade)).size,7);assert.equal(m.sources.reduce((n,x)=>n+x.baselineIssues,0),52);assert.ok(m.sources.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)));
});
