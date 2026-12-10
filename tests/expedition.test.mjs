import test from 'node:test';
import assert from 'node:assert/strict';
import {expeditionModel,expeditionWorld,expeditionWorlds,expeditionTransition,verifiedHoliday,expeditionFinale} from '../public/barn/expedition-core.mjs';
import {expeditionScene} from '../public/barn/expedition-art.mjs';
const calendar={year:2026,week:50};
const days=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'];
const fixture=(total,done=0,{closed=false,dated=false}={})=>{
 const missions=Array.from({length:total},(_,i)=>({key:'homework:'+i,kind:'homework',label:'Oppdrag '+i,done:i<done}));
 return {days:days.map((day,i)=>({day,closed,missions:dated&&i===3?missions:[]})),undated:dated?[]:missions,total,done};
};
test('Milestone thresholds adapt to every supported mission count; no empty fake days',()=>{
 for(let n=1;n<=120;n++)for(const done of [0,Math.floor(n/2),n]){
  const result=expeditionModel(fixture(n,done),calendar);
  assert.equal(result.milestones.length,Math.min(n+1,5));
  const thresholds=result.milestones.map(m=>m.threshold);
  assert.equal(thresholds[0],0);assert.equal(thresholds.at(-1),n);
  assert.equal(new Set(thresholds).size,thresholds.length);
  assert.equal(result.done,done);assert.equal(result.total,n);
  assert.equal(result.milestones.every(m=>m.reached===(done>=m.threshold)),true);
  assert.equal(result.state,done===n?'complete':'active');
  assert.equal(result.next===null,done===n);
 }
});
test('Undated and dated tasks retain identities, exact dates and completion',()=>{
 const model=fixture(2,1,{dated:true});
 model.undated=[{key:'homework:undated',kind:'homework',label:'Uten frist',done:false}];
 model.days[0].missions=[{key:'packing:bag',kind:'packing',label:'Gymtøy',done:true}];
 const result=expeditionModel(model,calendar);
 assert.equal(result.total,4);assert.equal(result.done,2);
 assert.equal(result.missions.find(m=>m.key==='homework:undated').day,null);
 assert.equal(result.missions.find(m=>m.key==='homework:0').day,'Torsdag');
 assert.equal(result.missions.find(m=>m.key==='packing:bag').day,'Mandag');
 assert.equal(expeditionModel(fixture(2,0),calendar).milestones.filter(m=>m.reached).length,1);
});
test('Unknown plan, quiet week and confirmed school holiday remain distinct, never falsely complete',()=>{
 for(const [model,state] of [[null,'waiting'],[fixture(0),'rest'],[fixture(0,0,{closed:true}),'holiday']]){
  const r=expeditionModel(model,calendar);
  assert.equal(r.state,state);assert.equal(r.milestones.length,0);assert.equal(r.next,null);assert.equal(r.percent,0);
 }
});
test('Eight local worlds rotate consistently across ISO years and contain distinct scenes',()=>{
 assert.equal(expeditionWorlds.length,8);
 const worlds=Array.from({length:8},(_,i)=>expeditionWorld({year:2026,week:40+i}).id);
 assert.equal(new Set(worlds).size,8);
 assert.notEqual(expeditionWorld({year:2026,week:53}).id,expeditionWorld({year:2027,week:1}).id);
 assert.equal(expeditionWorld(calendar).id,expeditionWorld({...calendar}).id);
 const scenes=expeditionWorlds.map(w=>expeditionScene(w,50));
 assert.equal(new Set(scenes).size,8);
 for(const s of scenes){assert.match(s,/<svg/);assert.doesNotMatch(s,/https?:|<script|<image/);}
 assert.notEqual(expeditionScene(expeditionWorld(calendar),0),expeditionScene(expeditionWorld(calendar),100));
});

test('Confirmed transitions never celebrate pending, rejected, initial, changed-task or changed-scope snapshots',()=>{
 const e=(n,done)=>expeditionModel(fixture(n,done),calendar);
 const initial=expeditionTransition(null,e(4,0),'a');
 const pending=expeditionTransition(initial.snapshot,e(4,1),'a',true);
 assert.equal(pending.display.done,0);assert.equal(pending.gained,false);assert.deepEqual(pending.revealed,[]);
 const rejected=expeditionTransition(pending.snapshot,e(4,0),'a');
 assert.equal(rejected.gained,false);
 const saved=expeditionTransition(rejected.snapshot,e(4,1),'a');
 assert.equal(saved.gained,true);assert.deepEqual(saved.revealed,[1]);assert.equal(saved.fromPercent,0);
 assert.equal(expeditionTransition(saved.snapshot,e(4,1),'a').gained,false);
 assert.equal(expeditionTransition(saved.snapshot,e(4,2),'b').gained,false);
 assert.equal(expeditionTransition(saved.snapshot,e(5,2),'a').gained,false);
 assert.equal(expeditionTransition(saved.snapshot,e(4,0),'a').gained,false);
 assert.equal(expeditionModel(fixture(300,299),calendar).percent,99);
});
test('Confirmed full school closure can display a holiday even without a plan; stale and partial calendar cannot',()=>{
 const child={school:'fagerholt'};
 const municipal={schoolId:'fagerholt',year:2026,week:50,sourceStatus:'live',events:Array.from({length:5},(_,i)=>({date:'2026-12-'+String(7+i).padStart(2,'0'),schoolFree:true}))};
 assert.equal(verifiedHoliday(child,calendar,municipal),true);
 for(const bad of [{...municipal,week:49},{...municipal,schoolId:'other'},{...municipal,sourceStatus:'unknown'},{...municipal,events:municipal.events.slice(0,4)}])assert.equal(verifiedHoliday(child,calendar,bad),false);
 assert.equal(expeditionModel(null,calendar,{holiday:true}).state,'holiday');
 assert.equal(expeditionModel(fixture(0),calendar,{incomplete:true}).state,'waiting');
 assert.equal(expeditionModel(fixture(1),calendar,{holiday:true}).state,'active','Real tasks remain available');
});
test('World discoveries are revealed at confirmed thresholds without reward state',()=>{
 for(const w of expeditionWorlds)for(const [percent,count] of [[0,0],[24,0],[25,1],[50,2],[75,3],[100,3]])assert.equal((expeditionScene(w,percent).match(/data-discovery=/g)||[]).length,count);
});
test('Finale preserves server availability, replay, previous week and zero-task rules',()=>{
 const model=fixture(3,3),enabled={enabled:true},bonus={finale:{...calendar,finale:false}};
 assert.equal(expeditionFinale(model,calendar,null,enabled).available,false);
 assert.equal(expeditionFinale(model,calendar,bonus,enabled).available,true);
 for(const opts of [{enabled:false},{enabled:true,busy:true},{enabled:true,companionBusy:true}])assert.equal(expeditionFinale(model,calendar,bonus,opts).available,false);
 assert.equal(expeditionFinale(model,calendar,{finale:{...bonus.finale,finale:true}},enabled).available,false);
 assert.equal(expeditionFinale(fixture(0),calendar,null,enabled).visible,false);
 assert.equal(expeditionFinale(fixture(0),calendar,{finale:{year:2026,week:49,ready:true}},enabled).available,true);
 assert.equal(expeditionFinale(fixture(0),calendar,{finale:{year:2025,week:50,ready:false}},enabled).available,false);
});
