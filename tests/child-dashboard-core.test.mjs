import test from 'node:test';
import assert from 'node:assert/strict';
import {familyWeekCalendar} from '../public/shared/calendar.mjs';
import {routeFromHash,dashboardContext,homeworkForDay,dailySummary,homeTaskSummary} from '../public/barn/child-dashboard-core.mjs';
test('Child navigation only accepts known routes',()=>{
 for(const route of ['home','week','learn','quiz','buddy','settings'])assert.equal(routeFromHash('#'+route),route);
 for(const hash of ['', '#unknown','#https://example.com','#<img>'])assert.equal(routeFromHash(hash),'home');
});
test('Oslo dashboard distinguishes mornings, evenings and upcoming school week',()=>{
 for(const [iso,period,day,tomorrow] of [
  ['2026-12-03T07:00:00Z','morning',3,null],
  ['2026-12-03T14:00:00Z','afternoon',3,null],
  ['2026-12-03T19:00:00Z','evening',3,4],
  ['2026-12-04T13:00:00Z','upcoming',0,null],
  ['2026-12-06T12:00:00Z','upcoming',0,null]
 ]){
  const date=new Date(iso),cal=familyWeekCalendar(date),ctx=dashboardContext(cal,date);
  assert.equal(ctx.period,period);assert.equal(ctx.day,day);assert.equal(ctx.tomorrow,tomorrow);
  if(period==='upcoming'){assert.equal(ctx.schoolDate,'2026-12-07');assert.notEqual(ctx.date,ctx.schoolDate);}
 }
});
test('Daily homework combines actual deadline and approved plan without inventing dates',()=>{
 const tasks=[{index:0,effectiveDueDay:'Onsdag'},{index:1,effectiveDueDay:'Fredag'},{index:3,effectiveDueDay:null},{index:4,effectiveDueDay:'Torsdag'}];
 assert.deepEqual(homeworkForDay(tasks,'Onsdag',[{index:1},{index:0}]).map(t=>t.index),[0,1]);
 assert.deepEqual(homeworkForDay(tasks,'Onsdag').map(t=>t.index),[0]);
 assert.equal(dailySummary(null,0),null);
 assert.deepEqual(dailySummary({days:[{done:1,total:3,closed:false}]},0),{done:1,total:3,remaining:2,closed:false});
});

test('Home task counts use identical day-specific keys and never conflate packing and homework',()=>{
 const h={key:'same',done:true},p={key:'same',done:true},options={homework:[h,h],packing:[p],homeworkKey:x=>x.key,packingKey:x=>x.key,homeworkDone:x=>x.done,packingDone:x=>x.done};
 assert.deepEqual(homeTaskSummary(options),{homework:{total:1,done:1},packing:{total:1,done:1},total:2,done:2});
 assert.equal(homeTaskSummary({...options,packingDone:null}).done,null);
 assert.equal(homeTaskSummary({...options,available:false}),null);
});
