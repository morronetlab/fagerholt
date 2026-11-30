import test from 'node:test';
import assert from 'node:assert/strict';
import {quizMission,verifyQuizMission,weekBonus} from '../public/barn/companion-bonus-core.mjs';
const profile={group:'Rød',school:'fagerholt',grade:'3'};
const vocabulary=[{category:'engelske gloser',text:'apple - eple; dog - hund'},{category:'norske øveord',text:'skole, sol'}];
test('Quiz mission validates exact source revision and all attempted answers; no perfect score required',()=>{
 const mission=quizMission(vocabulary,'en');
 assert.equal(mission.rounds.length,2);
 assert.deepEqual(verifyQuizMission({vocabulary},profile,'en',mission.revision,['eple','vet ikke']),{attempted:2,correct:1});
 assert.equal(verifyQuizMission({vocabulary},profile,'en',mission.revision,['eple']),null);
 assert.equal(verifyQuizMission({vocabulary},profile,'en','other',['eple','hund']),null);
 assert.equal(verifyQuizMission({vocabulary},profile,'en',mission.revision,['','hund']),null);
 assert.equal(quizMission([], 'en'),null);
});
test('Weekly bonus snapshot separates homework, quiz and finale',()=>{
 assert.deepEqual(weekBonus([{kind:'homework',task_key:'aaaaaaaaaaaaaaaa',xp:5},{kind:'quiz',task_key:'0000000000000001',xp:10},{kind:'finale',task_key:'0000000000000003',xp:15}]),{en:true,nb:false,finale:true,missions:1,xp:30});
});
