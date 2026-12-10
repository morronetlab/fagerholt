import test from 'node:test';
import assert from 'node:assert/strict';
import {weekForDate,shiftCalendarDate,calendarMonthDays,browseCalendarWeek,sameCalendarWeek} from '../public/shared/family-calendar-navigation.mjs';
test('ISO week navigation crosses the year without local DST arithmetic',()=>{
 const date=shiftCalendarDate('2026-12-28',1);
 assert.equal(date,'2027-01-04');assert.equal(weekForDate(date).week,1);assert.equal(weekForDate(date).year,2027);
 assert.equal(shiftCalendarDate('2026-12-31',1,'month'),'2027-01-01');
 assert.equal(shiftCalendarDate('2027-01-31',-1,'month'),'2026-12-01');
 assert.equal(shiftCalendarDate('2027-03-22',1),'2027-03-29');
});
test('month grid starts Monday and includes every date exactly once',()=>{
 for(const date of ['2026-12-03','2027-02-10','2028-02-01']){
  const days=calendarMonthDays(date);
  assert.equal(new Date(days[0].date+'T12:00:00Z').getUTCDay(),1);
  assert.equal(days.length%7,0);
  assert.equal(new Set(days.map(d=>d.date)).size,days.length);
  assert.equal(days.filter(d=>d.inMonth).length,new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),0)).getUTCDate());
 }
});
test('browse uses only matching dates and never relocates active homework or undated messages',()=>{
 const now=weekForDate('2026-12-03'),target=weekForDate('2026-12-10');
 const active={days:[{date:'2026-12-03',items:[{key:'hw',kind:'homework',checked:true}]}],undated:[{key:'unknown'}],upcoming:[{key:'event',kind:'school',date:'2026-12-10'},{key:'wrong',kind:'school',date:'2026-12-17'}]};
 const other={days:[{date:'2026-12-10',items:[{key:'activity',kind:'family'}]}],undated:[],missingProfiles:['Barn']};
 const before=structuredClone(active);
 const result=browseCalendarWeek(active,other,target,now);
 assert.deepEqual(result.days[0].items.map(x=>x.key),['activity','event']);
 assert.deepEqual(result.undated,[]);assert.equal(result.count,2);
 assert.deepEqual(active,before);assert.equal(browseCalendarWeek(active,other,now,now),active);
 assert.equal(sameCalendarWeek(now,target),false);
});

test('Calendar 3.1 limits weekly browsing, allows twelve months of planning, and enumerates month weeks',async()=>{
 const {calendarBrowseBounds,calendarCanShift,calendarVisibleWeeks}=await import('../public/shared/family-calendar-navigation.mjs');
 const now=weekForDate('2026-12-30');
 assert.equal(calendarCanShift(now.today,-1,'week',now),false);
 assert.equal(calendarCanShift(now.today,1,'week',now),true);
 assert.equal(calendarCanShift('2027-01-04',1,'week',now),false);
 assert.equal(calendarBrowseBounds(now,'month').max,'2027-12-01');
 assert.equal(calendarCanShift('2027-12-01',1,'month',now),false);
 assert.equal(calendarCanShift(now.today,-1,'month',now),false);
 assert.equal(calendarCanShift(now.today,1,'week',{...now,upcoming:true}),false);
 assert.equal(calendarVisibleWeeks('2027-02-01','month').length,4);
});
