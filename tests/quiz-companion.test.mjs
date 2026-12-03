import test from 'node:test';import assert from 'node:assert/strict';import {QUIZ_MESSAGES,quizReaction,quizMessage} from '../public/barn/quiz-companion-core.mjs';
test('quiz reactions distinguish effort, repeat and confirmed reward without modifying session',()=>{
 const s={phase:'question',index:0,baseCount:2,answers:[]};const before=JSON.stringify(s);
 assert.equal(quizReaction(s),'ready');assert.equal(quizReaction({...s,index:2}),'review');
 assert.equal(quizReaction({...s,phase:'answered',answers:[{ok:true}]}),'correct');
 assert.equal(quizReaction({...s,phase:'answered',answers:[{ok:false}]}),'retry');
 assert.equal(quizReaction({...s,phase:'done'},{claimed:false}),'done');
 assert.equal(quizReaction({...s,phase:'done'},{claimed:true}),'reward');
 assert.equal(JSON.stringify(s),before);
 for(const [kind,messages] of Object.entries(QUIZ_MESSAGES)){assert.equal(new Set(messages).size,10);assert.equal(quizMessage(kind,10),messages[0]);}
});
