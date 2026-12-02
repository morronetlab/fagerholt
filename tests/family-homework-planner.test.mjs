import test from 'node:test';
import assert from 'node:assert/strict';
import {buildHomeworkPlanner,plannerTaskKey} from '../public/shared/family-homework-planner.mjs';
const calendar={year:2026,week:49},a={id:'child-a',name:'A',school:'s',grade:'3'},b={id:'child-b',name:'B',school:'s',grade:'7'};
const task=(text,dueDay,extra={})=>({subject:'Norsk',text,dueDay,...extra});
const input={profiles:[a,b],calendar,actualToday:'2026-11-30',summaries:new Map([[a.id,{ready:true,tasks:[task('Les','Fredag')]}],[b.id,{ready:true,tasks:[]} ]])};
const plan=overrides=>buildHomeworkPlanner({...input,...overrides});
const activity=(id,child_id,date,start_time='16:00',end_time='18:00')=>({id,child_id,occurs_on:date,repeat_rule:'none',title:id,start_time,end_time});
test('deterministic allocation avoids busy days and prefers before the school deadline',()=>{
 const activities=[activity('sport',a.id,'2026-11-30'),activity('other',b.id,'2026-12-01')];
 const result=plan({activities});
 assert.equal(result.entries[0].date,'2026-12-01');assert.equal(result.entries[0].deadline,'2026-12-04');
 assert.deepEqual(result,plan({activities}));
 assert.equal(result.estimatedMinutes,15);
});
test('manual choice is respected, invalid or late moves are ignored and never mutate deadlines',()=>{
 const key=plannerTaskKey(a,input.summaries.get(a.id).tasks[0],calendar);
 const result=plan({manual:new Map([[key,'2026-12-04']])});
 assert.equal(result.entries[0].date,'2026-12-04');assert.equal(result.entries[0].manual,true);
 assert.equal(result.entries[0].deadline,'2026-12-04');
 assert.equal(plan({manual:new Map([[key,'2026-12-05']])}).entries[0].manual,false);
});
test('daily repeated work is fixed; completed work and exact duplicates are excluded',()=>{
 const tasks=[task('Daglig','Tirsdag',{repeatDay:'Tirsdag'}),task('Daglig','Onsdag',{repeatDay:'Onsdag'}),task('Ferdig','Fredag',{checked:true}),task('Les','Fredag'),task('Les','Fredag')];
 const result=plan({summaries:new Map([[a.id,{ready:true,tasks}],[b.id,{ready:true,tasks:[]}]])});
 assert.equal(result.total,3);
 assert.deepEqual(result.entries.filter(x=>x.fixed).map(x=>x.date).sort(),['2026-12-01','2026-12-02']);
 assert.ok(!result.entries.some(x=>x.text==='Ferdig'));
});
test('overdue tasks are not moved after the source deadline; undated work remains explicitly undated',()=>{
 const tasks=[task('Forsinket','Mandag'),task('Uten frist',null),task('I dag','Onsdag')];
 const result=plan({actualToday:'2026-12-02',summaries:new Map([[a.id,{ready:true,tasks}],[b.id,{ready:true,tasks:[]}]])});
 assert.equal(result.unscheduled[0].reason,'overdue');
 assert.equal(result.entries.find(x=>x.text==='Uten frist').deadline,null);
 assert.equal(result.entries.find(x=>x.text==='I dag').date,'2026-12-02');
 assert.ok(result.days.filter(x=>x.past).every(x=>!x.items.length));
});
test('family activities affect all children; other-family events are ignored; work is balanced',()=>{
 const tasks=Array.from({length:4},(_,i)=>task('Oppgave '+i,'Fredag'));
 const result=plan({activities:[activity('family',null,'2026-11-30'),activity('foreign','unknown','2026-12-01')],summaries:new Map([[a.id,{ready:true,tasks}],[b.id,{ready:true,tasks:[]}]])});
 assert.equal(result.days[0].items.length,0);
 assert.ok(result.days[1].items.length>0);assert.ok(result.days[2].items.length>0);
});
test('next school week and incomplete data are explicit, no scheduling during progress sync',()=>{
 assert.equal(plan({actualToday:'2026-11-29'}).entries[0].date,'2026-11-30');
 assert.equal(plan({pending:true}).entries.length,0);
 assert.equal(plan({summaries:new Map()}).missing,true);
 assert.equal(plan({activitiesUnavailable:true}).missing,true);
});
