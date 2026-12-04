import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTargetedRepairs} from '../lib/quality-targeted-repair.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
const p=()=>({parser:'ai',status:'ok',year:2026,week:50,days:Object.fromEntries(DAYS.map(d=>[d,{events:[],bring:[]}])) ,homework:[],everyday:[],dayNotes:{},notices:[],vocabulary:[]});
const page=text=>({width:595,height:842,items:[{text,x:40,y:100,width:450}]});
const text='Lekser uke 50 Engelsk: Øv på de høyfrekvente ordene must - må, new - ny.';
const issue={category:'vocabulary',type:'missing',sourcePage:1,sourceQuote:'must - må, new - ny'};
test('only exact source-backed additions, preserve existing arrays and no mutation',()=>{
 const old=p(),copy=structuredClone(old);const result=applyTargetedRepairs(old,[issue],[page(text)]);
 assert.equal(result.applied,1);assert.equal(result.plan.vocabulary[0].text,'must - må\nnew - ny');
 assert.deepEqual(result.plan.days,old.days);assert.deepEqual(old,copy);
 assert.equal(applyTargetedRepairs(result.plan,[issue],[page(text)]).applied,0);
});
test('do not broaden grouped source, apply wrong translation, remove items, or guess a day',()=>{
 for(const [i,s] of [[issue,'Rød gruppe '+text],[{...issue,sourceQuote:'must - feil'},text],[{...issue,type:'unsupported'},text],[{...issue,sourcePage:2},text]]){
  assert.equal(applyTargetedRepairs(p(),[i],[page(s)]).applied,0);
 }
});
test('existing word translation is not overwritten or silently duplicated',()=>{
 const old={...p(),vocabulary:[{category:'Engelske gloser',text:'must - måtte'}]};
 const result=applyTargetedRepairs(old,[issue],[page(text)]);
 assert.deepEqual(result.plan.vocabulary[0],old.vocabulary[0]);
 assert.ok(!result.plan.vocabulary.slice(1).some(v=>v.text.includes('must')));
});
