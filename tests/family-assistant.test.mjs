import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyAssistant} from '../public/shared/family-assistant.mjs';
import {selectBriefingDay} from '../public/shared/tomorrow-briefing.mjs';
import {importantFamilyNotices} from '../public/shared/family-important-notices.mjs';
const calendar={year:2026,week:49};
const profiles=[{id:'a',name:'Barn A'},{id:'b',name:'Barn B'}];
const summary={ready:true,todayIndex:2,nextIndex:3,todayBag:[],bag:[{label:'badetøy'},{label:'sekk'},{label:'håndkle',checked:true}],weeklyBag:[{day:'Hver dag',label:'sekk'}],tasks:[{dueDay:'Onsdag',checked:true},{dueDay:'Torsdag',checked:false},{checked:false}]};
const input={calendar,actualToday:'2026-12-02',profiles,summaries:new Map([['a',summary],['b',{ready:true,tasks:[]}]]),agenda:{days:[]}};
test('prioritises real deadlines and non-routine unchecked packing',()=>{
 const m=buildFamilyAssistant(input);
 assert.equal(m.missing,false);
 assert.deepEqual(m.insights.map(x=>x.title),['Husk badetøy','2 lekser gjenstår']);
});
test('does not report progress while syncing or pretend missing plan is complete',()=>{
 const m=buildFamilyAssistant({...input,progressPending:true,summaries:new Map([['a',summary]])});
 assert.equal(m.missing,true);assert.equal(m.insights.length,0);
});
test('detects confirmed overlap for same child only; does not guess missing end time',()=>{
 const event=(id,child_id,start_time,end_time)=>({id,child_id,start_time,end_time,title:id,occurs_on:'2026-12-02',repeat_rule:'none'});
 const m=buildFamilyAssistant({...input,activities:[event('Tennis','a','17:00','18:00'),event('Korps','a','17:30','18:30'),event('Annet','b','17:30','18:30'),event('Ukjent','a','17:30',null)]});
 assert.equal(m.insights[0].type,'conflict');assert.equal(m.insights.filter(x=>x.type==='conflict').length,1);
});
test('week rollover includes actual weekend activity, not future school plan',()=>{
 const m=buildFamilyAssistant({...input,calendar:{year:2026,week:50},actualToday:'2026-12-05',targetDate:'2026-12-06',activities:[{id:'x',title:'Tur',occurs_on:'2026-12-06',repeat_rule:'none'}]});
 assert.equal(m.missing,true);assert.deepEqual(m.insights.map(x=>x.title),['Tur']);
});
test('ignores other family child and undated school notices',()=>{
 const m=buildFamilyAssistant({...input,agenda:{days:[{date:'2026-12-02',items:[{key:'bad',childId:'other',kind:'school',important:true,title:'Privat'}]}],undated:[{title:'Ukjent dag'}]}});
 assert.equal(m.insights.some(x=>x.title==='Privat'||x.title==='Ukjent dag'),false);
});

test('weather advice requires dated outdoor activity, current forecast and correct school',()=>{
 const p={id:'a',name:'Barn A',school:'school-a'},date='2026-12-03';
 const base={...input,profiles:[p],agenda:{days:[{date,items:[{key:'trip',kind:'school',title:'Turdag i skogen',childId:'a',important:false}]}]}};
 const forecast={days:{[date]:{hours:[{hour:10,rainMm:1,rainPeriod:1,description:'Regn eller byger',temperature:5}]}}};
 const withForecast={...base,forecasts:new Map([['school-a',forecast]])};
 assert.equal(buildFamilyAssistant(withForecast).insights.find(x=>x.type==='weather')?.title,'Vurder regntøy til uteaktiviteten');
 for(const forecasts of [new Map(),new Map([['other',forecast]]),new Map([['school-a',{...forecast,stale:true}]])]){
  assert.equal(buildFamilyAssistant({...base,forecasts}).insights.some(x=>x.type==='weather'),false);
 }
 const cancelled={...withForecast,agenda:{days:[{date,items:[{key:'trip',kind:'school',title:'Turdag er avlyst',childId:'a'}]}]}};
 assert.equal(buildFamilyAssistant(cancelled).insights.some(x=>x.type==='weather'),false);
});
test('past school hours and unknown hourly precipitation do not trigger rain advice',()=>{
 const date='2026-12-02',base={...input,profiles:[{id:'a',name:'Barn A',school:'school-a'}],agenda:{days:[{date,items:[{key:'trip',kind:'school',title:'Uteskole',childId:'a'}]}]}};
 const forecast={days:{[date]:{hours:[{hour:9,rainMm:2,rainPeriod:1,description:'Regn'}]}}};
 assert.equal(buildFamilyAssistant({...base,todayHour:12,forecasts:new Map([['school-a',forecast]])}).insights.some(x=>x.type==='weather'),false);
 forecast.days[date].hours[0].rainPeriod=6;
 assert.equal(buildFamilyAssistant({...base,forecasts:new Map([['school-a',forecast]])}).insights.some(x=>x.type==='weather'),false);
});

test('daily assistant selects exact date before applying top-three limit',()=>{
 const model=buildFamilyAssistant({...input,targetDate:'2026-12-03',agenda:{days:[{date:'2026-12-02',items:Array.from({length:4},(_,i)=>({key:'school'+i,kind:'school',important:true,title:'Today '+i,childId:'a'}))}]}});
 assert.equal(model.targetDate,'2026-12-03');assert.ok(model.insights.length>0);
 assert.ok(model.insights.every(x=>x.date===model.targetDate));
 assert.equal(buildFamilyAssistant({...input,targetDate:'2026-12-04'}).missing,true);
});

test('homework is grouped per child before top-three ranking with exact descriptions and dates',()=>{
 const tasks=[{subject:'Matematikk',text:'Oppgave 4–8',dueDay:'Onsdag'},{subject:'Norsk',text:'Les side 24–26',dueDay:'Torsdag'},{subject:'Norsk',text:'Les side 24–26',dueDay:'Torsdag'},{subject:'Engelsk',text:'Fullført',dueDay:'Onsdag',checked:true},{subject:'Naturfag',text:'Udatert'}];
 const m=buildFamilyAssistant({...input,summaries:new Map([['a',{ready:true,tasks}],['b',{ready:true,tasks:[]}]]),activities:[{id:'tennis',child_id:'b',title:'Tennis',occurs_on:'2026-12-02',repeat_rule:'none',start_time:'18:00:00',end_time:'19:00:00'}]});
 assert.equal(m.insights.length,2);
 assert.equal(m.insights[0].title,'3 lekser gjenstår');
 assert.equal(m.insights[0].remainingTasks,1);
 assert.deepEqual(m.insights[0].tasks.map(({subject,text,date})=>({subject,text,date})),[{subject:'Matematikk',text:'Oppgave 4–8',date:'2026-12-02'},{subject:'Norsk',text:'Les side 24–26',date:'2026-12-03'}]);
 assert.equal(m.insights[1].startTime,'18:00');assert.equal(m.insights[1].endTime,'19:00');
 assert.equal(m.summary,'3 lekser å følge opp og 1 aktivitet.');
 const tomorrow=buildFamilyAssistant({...input,summaries:new Map([['a',{ready:true,tasks}],['b',{ready:true,tasks:[]}]]),targetDate:'2026-12-03'});
 assert.equal(tomorrow.insights[0].tasks.length,1);
 assert.equal(tomorrow.insights[0].date,'2026-12-03');
 assert.equal(tomorrow.insights[0].tasks[0].subject,'Norsk');
});
test('quiet complete day has no insights; missing data remains explicit',()=>{
 const summaries=new Map(profiles.map(p=>[p.id,{ready:true,tasks:[]}]));
 const m=buildFamilyAssistant({...input,summaries});
 assert.equal(m.missing,false);assert.equal(m.insights.length,0);
 assert.equal(buildFamilyAssistant({...input,summaries:new Map()}).missing,true);
});
test('activities represented by a conflict are not repeated and identical notices are deduplicated',()=>{
 const date='2026-12-02',event=(id,start_time,end_time)=>({id,title:id,child_id:'a',occurs_on:date,repeat_rule:'none',start_time,end_time});
 const school={kind:'school',childId:'a',important:true,title:'Turdag',scope:'Barn A'};
 const m=buildFamilyAssistant({...input,agenda:{days:[{date,items:[{...school,key:'one'},{...school,key:'two'}]}]},activities:[event('Tennis','17:00','18:00'),event('Korps','17:30','18:30')]});
 assert.equal(m.insights.filter(x=>x.type==='activity').length,0);
 assert.equal(m.insights.filter(x=>x.type==='school').length,1);
 assert.equal(m.insights[0].type,'conflict');
});

test('all children represented despite priority limit, including Friday and undated assignments',()=>{
 const children=Array.from({length:5},(_,i)=>({id:'child-'+i,name:'Barn '+i}));
 const tasks=[{subject:'Norsk',text:'Les',dueDay:'Fredag'},{subject:'Engelsk',text:'Gloser'},{subject:'Matematikk',text:'Regn',dueDay:'Torsdag'}];
 const model=buildFamilyAssistant({...input,profiles:children,summaries:new Map(children.map(p=>[p.id,{ready:true,tasks}]))});
 const groups=model.insights.filter(x=>x.type==='homework');
 assert.equal(groups.length,5);
 assert.ok(groups.every(x=>x.tasks.length===2&&x.taskCount===3&&x.remainingTasks===1));
 assert.ok(groups.every(x=>x.tasks[0].date==='2026-12-03'&&x.tasks[1].date==='2026-12-04'));
 const undated=buildFamilyAssistant({...input,profiles:[children[0]],summaries:new Map([[children[0].id,{ready:true,tasks:[{text:'Les uten frist'}]}]])});
 assert.equal(undated.insights[0].tasks[0].date,null);
});
test('daily reading is visually grouped without merging completion state or separate ordinary deadlines',()=>{
 const tasks=[{subject:'Norsk',text:'Les 10 min',repeatDay:'Mandag',checked:true},{subject:'Norsk',text:'Les 10 min',repeatDay:'Onsdag'},{subject:'Norsk',text:'Les 10 min',repeatDay:'Torsdag'},{subject:'Matte',text:'Oppgaver',dueDay:'Fredag'}];
 const original=JSON.stringify(tasks);
 const base={...input,summaries:new Map([['a',{ready:true,tasks}],['b',{ready:true,tasks:[]}]])};
 const group=buildFamilyAssistant(base).insights.find(x=>x.type==='homework');
 assert.equal(group.taskCount,2);
 assert.deepEqual(group.tasks[0].dates,['2026-12-02','2026-12-03']);
 assert.equal(JSON.stringify(tasks),original);
 const c1=buildFamilyAssistant({...base,targetDate:'2026-12-03',briefingDate:'2026-12-02'});
 assert.equal(c1.insights.find(x=>x.type==='homework').taskCount,1);
 assert.deepEqual(c1.insights.find(x=>x.type==='homework').tasks[0].dates,['2026-12-03']);
});
test('activity switches with existing briefing; next-day packing stays visible; C1 ignores UI focus',()=>{
 const activities=[{id:'today',title:'Tennis',occurs_on:'2026-12-02',repeat_rule:'none'},{id:'tomorrow',title:'Turn',occurs_on:'2026-12-03',repeat_rule:'none'}];
 const before=selectBriefingDay(new Date('2026-12-02T13:59:00Z')).date;
 const after=selectBriefingDay(new Date('2026-12-02T14:00:00Z')).date;
 assert.equal(before,'2026-12-02');assert.equal(after,'2026-12-03');
 for(const [briefingDate,title] of [[before,'Tennis'],[after,'Turn']]){
  const m=buildFamilyAssistant({...input,activities,briefingDate});
  assert.deepEqual(m.insights.filter(x=>x.type==='activity').map(x=>x.title),[title]);
  assert.ok(m.insights.some(x=>x.title==='Husk badetøy'));
 }
 const c1=buildFamilyAssistant({...input,activities,briefingDate:before,targetDate:after});
 assert.deepEqual(c1.insights.filter(x=>x.type==='activity').map(x=>x.title),['Turn']);
 assert.ok(c1.insights.every(x=>x.date===after));
 const friday=selectBriefingDay(new Date('2026-12-04T13:00:00Z'));
 assert.equal(friday.date,'2026-12-07');
});
test('weekly preview drops past dated notices before priority selection, retains general notices and source history',()=>{
 const old={kind:'school',date:'2026-11-30',title:'Vaksinasjon mandag',important:true};
 const general={kind:'school',date:null,title:'Pennal hele uka',important:false,weekWide:true};
 const upcoming={kind:'school',date:'2026-12-03',title:'Gymtøy torsdag',important:false};
 const later={kind:'school',date:'2026-12-04',title:'Tur fredag',important:true};
 const source={days:[{items:[old,upcoming,later]}],undated:[general]};
 const original=JSON.stringify(source);
 const m=importantFamilyNotices(source,{today:'2026-12-02',limit:3,includeOrdinaryWhenEmpty:true});
 assert.deepEqual(m.visible.map(x=>x.title),['Tur fredag','Gymtøy torsdag','Pennal hele uka']);
 assert.equal(m.total,3);
 assert.equal(JSON.stringify(source),original);
 assert.equal(importantFamilyNotices({days:[{items:[old,upcoming]}]},{today:'2026-12-02',includeOrdinaryWhenEmpty:true}).fallback,true);
});
