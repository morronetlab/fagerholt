import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarDateModel,calendarDayLanes} from '../public/shared/family-calendar-v3.mjs';
import {calendarV3Markup,calendarDetailMarkup} from '../public/shared/family-calendar-v3-html.mjs';
import {dayDate} from '../public/shared/calendar.mjs';
import {focusedFamilyCalendar} from '../public/shared/family-calendar-viewport.mjs';
const calendar={year:2026,week:49,today:'2026-12-03'};
const profiles=[{id:'a',name:'Barn A'},{id:'b',name:'Barn B'}];
const dates=Array.from({length:7},(_,i)=>dayDate(2026,49,i));
const long='Lagedag: Torsdag 10. desember skal vi ha lagedag på trinnet. I den forbindelse ønsker vi at alle elevene tar med seg et rent, gjennomsiktig glass.';
const item=(key,kind,title,extra={})=>({key,kind,title,date:dates[3],childId:'a',scope:'Barn A',source:{name:'Skolens PDF',url:'https://www.minskole.no/plan.pdf'},...extra});
const fixture=()=>({days:dates.map((date,i)=>({date,weekday:['Mandag','Tirsdag','Onsdag','Torsdag','Fredag','Lørdag','Søndag'][i],title:date,items:i===3?[
 item('event','school',long),item('note','school',long),item('other','school',long,{childId:'b',scope:'Barn B'}),
 item('ambiguous','school','Foreldremøte fredag 10. desember'),
 item('hw1','homework','Norsk: Les ti minutter',{checked:true}),item('hw2','homework','Matte: Gjør side 4',{checked:true}),
 item('hw3','homework','Engelsk: Øv på ordene',{checked:false}),item('sport','family','Turn',{time:'16:30',timeLabel:'16:30–17:30',activityId:'activity-1',details:'Ansvarlig: Mamma'}),
 item('sport2','family','Hip Hop',{time:'18:00',activityId:'activity-2',childId:'b',scope:'Barn B'})
 ]:i===6?[item('weekend','family','Korps',{date,time:'12:00'})]:[]})),undated:[item('unknown','school','Melding uten dato',{date:null})],missingProfiles:[]});
test('Explicit future date, ambiguous dates and per-child dedupe do not mutate source agenda',()=>{
 const model=fixture(),before=structuredClone(model),next=calendarDateModel(model,calendar);
 assert.deepEqual(model,before);
 assert.equal(next.days[3].items.some(x=>x.title===long),false);
 assert.deepEqual(next.upcoming.map(x=>[x.date,x.childId]),[['2026-12-10','a'],['2026-12-10','b']]);
 assert.equal(next.undated.length,2);
 assert.equal(next.undated.find(x=>x.key==='ambiguous').date,null);
 assert.equal(next.days[6].items.length,1);
 assert.deepEqual(calendarDateModel(next,calendar),next);
});
test('Three aligned lanes group finished homework without dropping source and preserve activities',()=>{
 const next=calendarDateModel(fixture(),calendar),lanes=calendarDayLanes(next.days[3]);
 assert.deepEqual(lanes.map(x=>x.id),['school','homework','family']);
 assert.equal(lanes[1].total,3);assert.equal(lanes[1].completed.length,2);assert.equal(lanes[1].entries.length,1);
 const view=focusedFamilyCalendar(next),html=calendarV3Markup(view,{today:calendar.today,profiles});
 assert.equal((html.days.match(/class="family-agenda-day calendar-v3-day/g)||[]).length,5);
 assert.match(html.days,/✓ 2 av 3 ferdig/);
 assert.doesNotMatch(html.days,/Les ti minutter|Endre aktivitet|Kilde: Skolens PDF/);
 assert.match(html.upcoming,/10\. desember/);
 assert.doesNotMatch(html.upcoming.match(/<strong>[^<]*<\/strong>/g).join(' '),/gjennomsiktig glass/);
 const complete=[...html.entries.values()].find(x=>x.kind==='homework-group');
 assert.match(calendarDetailMarkup(complete),/Les ti minutter/);
 assert.match(calendarDetailMarkup(complete),/Gjør side 4/);
 const sport=[...html.entries.values()].find(x=>x.key==='sport');
 assert.match(calendarDetailMarkup(sport),/data-family-agenda-edit="activity-1"/);
 assert.match(calendarDetailMarkup(sport),/Ansvarlig: Mamma/);
 assert.match(calendarDetailMarkup(next.upcoming[0]),/gjennomsiktig glass/);
 assert.match(calendarDetailMarkup(next.upcoming[0]),/https:\/\/www.minskole.no\/plan.pdf/);
 assert.equal((calendarV3Markup(focusedFamilyCalendar(next,{showWeekend:true}),{profiles}).days.match(/class="family-agenda-day calendar-v3-day/g)||[]).length,7);
});
test('Child colors remain distinct under filtering and detail HTML is escaped',()=>{
 const next=calendarDateModel(fixture(),calendar);
 const full=calendarV3Markup(next,{profiles});
 const filtered=calendarV3Markup(next,{profiles,selectedChildId:'b'});
 assert.match(full.legend,/cal-color-1/);assert.match(full.legend,/cal-color-2/);
 assert.match(filtered.legend,/cal-color-2/);assert.doesNotMatch(filtered.legend,/Barn A/);
 const detail=calendarDetailMarkup(item('x','family','<script>bad</script>',{activityId:'" onclick="x',source:{url:'javascript:alert(1)'},details:'<img onerror=x>'}));
 assert.doesNotMatch(detail,/<script>|<img |href="javascript:| onclick="/);
 assert.match(detail,/&lt;script&gt;/);
});

test('Completed homework is compact but remains accessible, remote weeks omit the homework lane',()=>{
 const model=calendarDateModel(fixture(),calendar);
 for(const day of model.days)for(const item of day.items)if(item.kind==='homework')item.checked=true;
 const compact=calendarV3Markup(model,{profiles});
 assert.match(compact.days,/Alle ferdig/);assert.doesNotMatch(compact.days,/Se fullførte lekser/);
 assert.ok([...compact.entries.values()].some(x=>x.kind==='homework-group'&&x.items.length===3));
 const remote=calendarV3Markup(model,{profiles,showHomework:false});
 assert.doesNotMatch(remote.days,/data-calendar-lane="homework"/);assert.match(remote.days,/data-calendar-lane="family"/);
});
