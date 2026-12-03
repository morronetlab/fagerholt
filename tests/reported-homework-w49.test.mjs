import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverInlineHomeworkVocabulary} from '../lib/inline-homework-vocabulary.mjs';
import {reconcileHomeworkWithPdf} from '../lib/homework-source-truth.mjs';
import {quizItems} from '../public/shared/word-quiz-core.mjs';
const tok=(text,x,y)=>({text,x,y,width:text.length*4});
const page=items=>({width:850,height:800,items});
const text='Øv på de høyfrekvente ordene (good - god, have - ha, he - han, into - inn i, like - like). Dere skal kunne lese/skrive dem og vite hva ordene betyr. Øv på sangen Jingle Bells på s. 73.';
const source=[page([tok('Engelsk:',45,100),tok('Øv på de høyfrekvente ordene (good - god, have - ha,',45,120),tok('he - han, into - inn i, like - like).',45,135),tok('Dere skal kunne lese/skrive dem og vite hva ordene betyr.',45,150),tok('Øv på sangen Jingle Bells på s. 73.',45,165)])];
test('Fagerholt reported inline list becomes quiz, song instruction remains homework',()=>{
 const plan={homework:[{subject:'Engelsk',text}],vocabulary:[]};
 const result=recoverInlineHomeworkVocabulary(plan,source);
 assert.deepEqual(quizItems(result.vocabulary).map(x=>[x.word,x.translation]),[['good','god'],['have','ha'],['he','han'],['into','inn i'],['like','like']]);
 assert.deepEqual(result.homework,plan.homework);
 assert.deepEqual(recoverInlineHomeworkVocabulary(result,source).vocabulary,result.vocabulary);
 assert.deepEqual(recoverInlineHomeworkVocabulary(plan,[]).vocabulary,[]);
 assert.deepEqual(recoverInlineHomeworkVocabulary({...plan,homework:[{subject:'Engelsk',text:text.replace('good - god','good - feil')}]},source).vocabulary,[]);
});
test('Group-specific source list is not broadcast to the class',()=>{
 const scoped=[page([tok('Rød gruppe',45,90),...source[0].items])];
 const plan={homework:[{subject:'Engelsk',text}],vocabulary:[]};
 assert.deepEqual(recoverInlineHomeworkVocabulary(plan,scoped).vocabulary,[]);
 assert.equal(recoverInlineHomeworkVocabulary({...plan,homework:[{...plan.homework[0],group:'Rød gruppe'}]},scoped).vocabulary[0].group,'Rød gruppe');
});
test('Finsland reported short reading prefix is replaced only by unique same-day source cell',()=>{
 const pages=[page([tok('Lekser',40,80),tok('Til torsdag',40,110),tok('Til fredag',440,110),tok('Les minst',440,145),tok('20 minutter i en valgfri bok.',440,160),tok('Matte: Gjør side 12.',40,145),tok('Beskjeder',40,300)])];
 const task={subject:null,text:'Les minst',dueDay:'Fredag',sourcePage:1,repeatDays:[]};
 const result=reconcileHomeworkWithPdf([task],pages);
 assert.equal(result.homework.filter(x=>x.dueDay==='Fredag').length,1);
 assert.equal(result.homework.find(x=>x.dueDay==='Fredag').text,'Les minst 20 minutter i en valgfri bok.');
 assert.ok(!reconcileHomeworkWithPdf([{...task,dueDay:'Mandag'}],pages).homework.some(x=>x.dueDay==='Mandag'&&x.text.startsWith('Les minst 20')));
});

test('actual Finsland layout: centered short headings above left-aligned reading cells',()=>{
 const p={width:595,height:842,items:[
  {text:'Til tirsdag',x:67.084,y:526.088,width:76.064},
  {text:'Til onsdag',x:193.931,y:526.088,width:79.600},
  {text:'Til torsdag',x:321.661,y:526.088,width:81.392},
  {text:'Til fredag',x:455.166,y:526.088,width:71.632},
  ...[49.399,178.019,306.639,435.259].flatMap((x,i)=>[
   {text:'Lesing:',x,y:565.861,width:42.624},
   {text:['Les minst','Les s.','Les','Les minst'][i],x:x+45.992,y:565.861,width:[51.324,31.992,19.344,51.324][i]},
   tok(['15 minutter i en','69-70 i Engelsk 6.','kongens tale på s.','20 minutter i en'][i],x,580.261),
   ...i===1?[]:[tok(i===2?'92-94 i Norsk 6.':'valgfri bok.',x,594.661)]
  ])
 ]};
 const result=reconcileHomeworkWithPdf([{subject:null,text:'Les minst',dueDay:'Fredag',sourcePage:1,repeatDays:[]}],[p]);
 assert.equal(result.homework.filter(x=>x.dueDay==='Fredag').length,1);
 assert.equal(result.homework.find(x=>x.dueDay==='Fredag').text,'Les minst 20 minutter i en valgfri bok.');
 assert.equal(result.homework.find(x=>x.dueDay==='Tirsdag').text,'Les minst 15 minutter i en valgfri bok.');
 assert.equal(result.homework.find(x=>x.dueDay==='Torsdag').text,'Les kongens tale på s. 92-94 i Norsk 6.');
});
