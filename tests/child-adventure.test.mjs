import test from 'node:test';
import assert from 'node:assert/strict';
import {adventureProgress,readAdventurePrefs,saveAdventurePrefs,unlockAdventureDecor} from '../public/barn/child-adventure-core.mjs';
import {scopedHomeworkItems,scopedPackingItems} from '../public/barn/child-learning.mjs';
import {childTaskKey} from '../public/barn/child-progress.mjs';
import {packingFingerprint} from '../public/shared/packing-fingerprint.mjs';
const child={id:'child-0001',school:'fagerholt',grade:'3',group:'Rød'};
const calendar={year:2026,week:49};
const plan={...calendar,status:'ok',parser:'ai',aiStatus:'ready',homework:[
 {text:'Les bok',subject:'Norsk',group:'Rød',dueDay:'Mandag'},
 {text:'Les bok',subject:'Norsk',group:'Rød',dueDay:'Mandag'},
 {text:'Blå oppgave',subject:'Norsk',group:'Blå',dueDay:'Mandag'},
 {text:'Uten frist',subject:'Matte'}
 ],days:{Mandag:{bring:[{label:'Gymtøy',group:'Rød'},{label:'Badetøy',group:'Blå'}]},
 Tirsdag:{closed:true,bring:[{label:'Gymtøy'}]}},everyday:[]};
const progress=new Map(),packing=new Map();
const inputs={child,calendar,plan,progress,packing};
test('Uses same fingerprint, excludes other groups and deduplicates identical tasks',()=>{
 const done=new Map([[childTaskKey(child,calendar,scopedHomeworkItems(plan,child)[0]),true]]);
 const item=scopedPackingItems(plan,child,'Mandag')[0];
 const p=new Map([[packingFingerprint({...calendar,school:child.school,grade:child.grade,day:'Mandag',item}),true]]);
 const model=adventureProgress({...inputs,progress:done,packing:p});
 assert.equal(model.total,3);assert.equal(model.done,2);
 assert.equal(model.days[0].total,2);assert.equal(model.days[0].done,2);
 assert.equal(model.days[1].total,0);assert.equal(model.days[1].closed,true);
 assert.equal(model.undated.length,1);
 assert.equal(adventureProgress(inputs).done,0,'undo uses current synchronized truth, no duplicate points');
});
test('Unavailable, wrong-week, processing or unsynced plan is not falsely complete',()=>{
 for(const bad of [{plan:null},{plan:{...plan,week:48}},{plan:{...plan,aiStatus:'processing'}},{progress:null},{packing:null}])
  assert.equal(adventureProgress({...inputs,...bad}),null);
});
test('Opt-in and cosmetic unlocks are per-device, isolated by child and never lost on undo',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const prefs=readAdventurePrefs(storage,child.id);
 assert.equal(prefs.enabled,false);
 const unlocked=unlockAdventureDecor({...prefs,enabled:true},6);
 assert.deepEqual(unlocked.unlocked,['scarf','leaf','star']);
 assert.deepEqual(unlockAdventureDecor(unlocked,0).unlocked,unlocked.unlocked);
 saveAdventurePrefs(storage,child.id,{...unlocked,accessory:'star'});
 assert.equal(readAdventurePrefs(storage,child.id).accessory,'star');
 assert.equal(readAdventurePrefs(storage,'child-0002').enabled,false);
 assert.equal(readAdventurePrefs(null,child.id).enabled,false);
});

import {normalizeCompanionName,dayAdventureMissions,finaleReady} from '../public/barn/child-adventure-core.mjs';
test('Name validation and complete-week gate',()=>{
 assert.equal(normalizeCompanionName('  Måne  '),'Måne');assert.equal(normalizeCompanionName(''),'');assert.equal(normalizeCompanionName('a'.repeat(33)),null);assert.equal(normalizeCompanionName('a\n b'),null);
 const model=adventureProgress(inputs);assert.equal(dayAdventureMissions(model,1).length,3);assert.equal(finaleReady(model),false);assert.equal(finaleReady({total:0,done:0}),false);assert.equal(finaleReady({total:3,done:3}),true);
});
