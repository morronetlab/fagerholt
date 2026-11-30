import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {companionSnapshot,companionLevel,missionXP} from '../public/barn/child-adventure-core.mjs';
test('Server snapshot, level and fixed mission XP',()=>{
 const base={exists:true,enabled:true,figure:'birk',accessory:'scarf',unlocked:['scarf'],xp:125};
 assert.deepEqual(companionSnapshot(base),base);
 assert.equal(companionLevel(125),2);assert.equal(companionLevel(150),3);
 assert.equal(missionXP('homework'),5);assert.equal(missionXP('packing'),2);
 assert.equal(companionSnapshot({...base,xp:-1}),null);
 assert.equal(companionSnapshot({...base,accessory:'star'}),null);
});
test('Migration declares service-only access, atomic ledger and deletion cascade',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261130092234_child_companion_progress_v1.sql',import.meta.url),'utf8');
 assert.match(sql,/primary key\(child_id,school_year,school_week,kind,task_key\)/i);
 assert.match(sql,/for update/i);assert.match(sql,/on conflict do nothing/i);
 assert.match(sql,/security invoker/i);assert.match(sql,/from public,anon,authenticated/i);
 assert.match(sql,/on delete cascade/i);assert.match(sql,/enable row level security/i);
});

test('Every figure retains the same profile data',()=>{
 for(const figure of ['birk','luna','flamme','pixel']){const profile={exists:true,enabled:true,figure,accessory:'leaf',unlocked:['scarf','leaf'],xp:125};assert.deepEqual(companionSnapshot(profile),profile);}
 assert.equal(companionSnapshot({exists:true,enabled:true,figure:'invalid',accessory:'scarf',unlocked:['scarf'],xp:0}),null);
});

import {EVOLUTION_XP,companionLevelProgress} from '../public/barn/child-adventure-core.mjs';
test('Twelve stages and exact boundaries',()=>{assert.equal(EVOLUTION_XP.length,12);EVOLUTION_XP.forEach((xp,i)=>{assert.equal(companionLevel(xp),i+1);if(i)assert.equal(companionLevel(xp-1),i);});assert.equal(companionLevel(100000),12);assert.deepEqual(companionLevelProgress(125),{level:2,start:50,next:130,remaining:5,value:75,max:80});assert.deepEqual(companionLevelProgress(1750),{level:12,start:1750,next:null,remaining:0,value:1,max:1});});
