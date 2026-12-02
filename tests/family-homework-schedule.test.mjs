import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanAssignments,scheduleFingerprint,scheduleRows,scheduledTasks,approvedPlannerModel} from '../public/shared/family-homework-schedule.mjs';
import {buildHomeworkPlanner} from '../public/shared/family-homework-planner.mjs';
import {profileSummary} from '../public/shared/family-core.mjs';
import {scopedHomeworkItems} from '../public/barn/child-learning.mjs';
import {childTaskKey} from '../public/barn/child-progress.mjs';
const calendar={year:2026,week:49,today:'2026-11-30'},a={id:'child-a',name:'A',school:'s',grade:'3',group:''},b={id:'child-b',name:'B',school:'s',grade:'7',group:''};
const plan={year:2026,week:49,status:'ok',homework:[{subject:'Norsk',text:'Les side 2',dueDay:'Fredag'},{subject:'Matte',text:'Les hver dag',repeatDays:['Mandag','Tirsdag'],dueDay:'Fredag'}]};
const summaries=new Map([[a.id,profileSummary(a,plan,calendar)],[b.id,{ready:true,tasks:[]}]]);
test('parent proposal and child source use the identical task fingerprint including repeat days',()=>{
 const childTasks=scopedHomeworkItems(plan,a);
 assert.deepEqual(summaries.get(a.id).tasks.map(t=>scheduleFingerprint(a,t,calendar)),childTasks.map(t=>childTaskKey(a,calendar,t)));
});
test('approval contains only identifiers, valid weekdays and separate child rows',()=>{
 const model=buildHomeworkPlanner({profiles:[a,b],summaries,calendar,actualToday:calendar.today});
 const rows=scheduleRows(model,[a,b],calendar,'family-a');
 assert.equal(rows.length,2);
 assert.equal(Object.keys(rows[0].assignments).length,3);
 assert.deepEqual(rows[1].assignments,{});
 assert.doesNotMatch(JSON.stringify(rows),/Les side|Matte/);
 assert.deepEqual(cleanAssignments({'aaaaaaaaaaaaaaaa':0,'bbbbbbbbbbbbbbbb':5,invalid:2,'cccccccccccccccc':'2'}),{'aaaaaaaaaaaaaaaa':0});
});
test('child resolves only current source tasks, never shows stale tasks, and preserves original deadlines',()=>{
 const tasks=scopedHomeworkItems(plan,a),key=childTaskKey(a,calendar,tasks[0]),repeated=childTaskKey(a,calendar,tasks[1]);
 const assignments={[key]:1,[repeated]:2,'ffffffffffffffff':1};
 const result=scheduledTasks({profile:a,tasks,calendar,assignments,progress:new Map([[key,true]]),day:1});
 assert.equal(result.length,1);assert.equal(result[0].deadline,'Fredag');assert.equal(result[0].done,true);assert.equal(result[0].date,'2026-12-01');
 assert.equal(scheduledTasks({profile:a,tasks,calendar,assignments,day:2}).length,0);
 assert.equal(scheduledTasks({profile:a,tasks:[],calendar,assignments}).length,0);
});
test('saved plan is a static approved snapshot; no automatic rescheduling or new tasks',()=>{
 const key=scheduleFingerprint(a,summaries.get(a.id).tasks[0],calendar);
 const rows=[{child_id:a.id,assignments:{[key]:0}}];
 const model=approvedPlannerModel({profiles:[a,b],summaries,calendar,rows,actualToday:'2026-12-03'});
 assert.equal(model.approved,true);assert.equal(model.entries.length,1);assert.equal(model.entries[0].date,'2026-11-30');assert.equal(model.entries[0].deadline,'2026-12-04');
});
