import test from 'node:test';
import assert from 'node:assert/strict';
import {expeditionModel,expeditionWorld,expeditionWorlds} from '../public/barn/expedition-core.mjs';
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
