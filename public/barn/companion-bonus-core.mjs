import {quizItems,buildQuizRounds,isQuizAnswerCorrect} from '../shared/word-quiz-core.mjs';
import {vocabularyForProfile} from '../shared/group-scope.mjs';
import {practiceRoundId} from '../shared/word-practice-core.mjs';
export const bonusKeys={en:'0000000000000001',nb:'0000000000000002',finale:'0000000000000003'};
export function quizMission(vocabulary,language){
 if(!['en','nb'].includes(language))return null;
 const rounds=buildQuizRounds(quizItems(vocabulary),language);
 if(!rounds.length)return null;
 const content=JSON.stringify(rounds.map(practiceRoundId));
 let hash=2166136261;
 for(let i=0;i<content.length;i++)hash=Math.imul(hash^content.charCodeAt(i),16777619)>>>0;
 return {rounds,revision:hash.toString(36)};
}
export function verifyQuizMission(plan,profile,language,revision,answers){
 const quiz=quizMission(vocabularyForProfile(plan?.vocabulary,profile),language);
 if(!quiz||revision!==quiz.revision||!Array.isArray(answers)||answers.length!==quiz.rounds.length||
  !answers.every(answer=>typeof answer==='string'&&answer.trim().length>0&&answer.length<=80))return null;
 return {attempted:answers.length,correct:quiz.rounds.filter((round,i)=>isQuizAnswerCorrect(round,answers[i])).length};
}
export function weekBonus(rows){
 const data=Array.isArray(rows)?rows:[];
 return {en:data.some(r=>r.kind==='quiz'&&r.task_key===bonusKeys.en),
  nb:data.some(r=>r.kind==='quiz'&&r.task_key===bonusKeys.nb),
  finale:data.some(r=>r.kind==='finale'&&r.task_key===bonusKeys.finale),
  missions:data.filter(r=>r.kind==='homework'||r.kind==='packing').length,
  xp:data.reduce((sum,r)=>sum+(Number.isSafeInteger(r.xp)&&r.xp>=0?r.xp:0),0)};
}
