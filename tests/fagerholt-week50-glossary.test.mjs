import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverInlineHomeworkVocabulary,INLINE_VOCABULARY_VERSION} from '../lib/inline-homework-vocabulary.mjs';
import {needsCachedEvidenceRefresh,refreshCachedEvidence} from '../lib/plan-cache-evidence.mjs';
import {normalizeAIPlan} from '../lib/ai-plan.mjs';
import {quizItems,buildQuizRounds} from '../public/shared/word-quiz-core.mjs';
// Visually verified original: Fagerholt grade 3, ISO 2026-W50, page 2.
// https://www.minskole.no/DynamicContent/Documents/854-fagerholt-Ukeplan-uke-50-b01089bc-ca37.pdf
// Synthetic coordinates, verbatim relevant source passage, not original PDF bytes.
const words='Øv på de høyfrekvente ordene must - må, new - ny, no - nei, now - nå, on - på).';
const song='Øv på sangen "Rudolph the Red-Nosed Reindeer" s. 74.';
const lines=['Utviklingssamtaler: rød, grønn, blå og rosa gruppe.','Lekser uke 50','Norsk: Les ti minutter hver dag i valgfri bok.','Praktisk lekse: Gjør minst tre hyggelige ting hjemme.','Engelsklekse til neste engelsktime: '+song,words,'Dere skal kunne lese/skrive dem og vite hva ordene betyr.'];
const page=lines=>({width:595,height:842,items:lines.map((text,i)=>({text,x:72,y:570+i*17,width:text.length*4}))});
const pages=[page([]),page(lines)];
const expected=[['must','må'],['new','ny'],['no','nei'],['now','nå'],['on','på']];
const items=p=>quizItems(p.vocabulary).map(x=>[x.word,x.translation]);
const task={subject:'Engelsk',text:song+' '+words+' Dere skal kunne lese/skrive dem og vite hva ordene betyr.',sourcePage:2};
test('Week 50 missing opening parenthesis produces all five exact pairs and ten English quiz rounds',()=>{
 const p=recoverInlineHomeworkVocabulary({homework:[task],vocabulary:[]},pages);
 assert.deepEqual(items(p),expected);
 assert.equal(buildQuizRounds(quizItems(p.vocabulary),'en').length,10);
 assert.deepEqual(p.homework,[task]);
 assert.deepEqual(recoverInlineHomeworkVocabulary(p,pages).vocabulary,p.vocabulary);
 assert.equal(p.inlineVocabularyVersion,INLINE_VOCABULARY_VERSION);
});
test('Recover explicit source English homework when model omits or misclassifies glossary',()=>{
 for(const homework of [[],[{subject:'Norsk',text:song}], [{subject:'Engelsklekse til neste engelsktime',text:song}]]){
  assert.deepEqual(items(recoverInlineHomeworkVocabulary({homework,vocabulary:[]},pages)),expected);
 }
});
test('Both, neither or one parenthesis are supported; prose and false translations remain excluded',()=>{
 for(const value of [words,words.replace('på).','på.'),words.replace('ordene must','ordene (must'),words.replace('ordene must','ordene (must').replace('på).','på.')]){
  const source=[page(['Lekser uke 50','Engelsk: '+value])];
  assert.deepEqual(items(recoverInlineHomeworkVocabulary({homework:[{subject:'Engelsk',text:value}]},source)),expected);
 }
 assert.deepEqual(items(recoverInlineHomeworkVocabulary({homework:[{...task,text:task.text.replace('must - må','must - feil')}]},pages)),[]);
 assert.deepEqual(items(recoverInlineHomeworkVocabulary({homework:[]},[page(['Læringsmål: Engelsk: '+words])])),[]);
 assert.deepEqual(items(recoverInlineHomeworkVocabulary({homework:[]},[page(['Lekser uke 50','Rød gruppe','Engelsk: '+words])])),[]);
 assert.deepEqual(items(recoverInlineHomeworkVocabulary({homework:[]},[page(['Lekser uke 50','Engelsk: Øv på de høyfrekvente ordene must, new, no.'])])),[]);
});
test('Already cached week-50 AI plan is repaired from the same PDF without model calls or homework changes',()=>{
 const old={parser:'ai',schoolId:'fagerholt',grade:'3',year:2026,week:50,homework:[task],vocabulary:[],inlineVocabularyVersion:1,days:{},notices:[]};
 assert.equal(needsCachedEvidenceRefresh(old),true);
 const result=refreshCachedEvidence(old,pages);
 assert.equal(result.changed,true);
 assert.deepEqual(items(result.plan),expected);
 assert.equal(result.plan.homework[0].text,task.text);
 assert.equal(result.plan.inlineVocabularyVersion,2);
});
test('AI normalization recovers missing glossary from source layouts even if model vocabulary is empty',()=>{
 const p=normalizeAIPlan({days:[],homework:[],packing:[],notices:[{day:null,text:'Praktisk lekse: Gjør minst tre hyggelige ting hjemme.',sourcePage:2,sourceQuote:'Praktisk lekse: Gjør minst tre hyggelige ting hjemme.'}],vocabulary:[],coverage:{state:'partial',reason:'omitted list'}},{grade:'3',year:2026,week:50,source:'https://www.minskole.no/fagerholt/seksjon/22636',pdf:'https://www.minskole.no/DynamicContent/Documents/854-fagerholt-Ukeplan-uke-50-b01089bc-ca37.pdf',pageCount:2,pageTexts:['',lines.join(' ')],pageLayouts:pages});
 assert.deepEqual(items(p),expected);
});

test('A group earlier in the same homework section or a later non-English task cannot leak a glossary',()=>{
 for(const lines of [['Lekser uke 50','Rød gruppe','Praktisk lekse: Rydd.','Engelsk: '+words],['Lekser uke 50','Engelsk: Les.','Norsk: '+words]]){
  assert.deepEqual(items(recoverInlineHomeworkVocabulary({homework:[]},[page(lines)])),[]);
 }
});
