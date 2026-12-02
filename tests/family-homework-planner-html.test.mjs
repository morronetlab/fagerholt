import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildHomeworkPlanner} from '../public/shared/family-homework-planner.mjs';
import {homeworkPlannerMarkup} from '../public/shared/family-homework-planner-html.mjs';
const a={id:'a',name:'A <script>',school:'s',grade:'3'},b={id:'b',name:'Barn B',school:'s',grade:'7'};
const input={profiles:[a,b],calendar:{year:2026,week:49},actualToday:'2026-11-30',summaries:new Map([
 ['a',{ready:true,tasks:[{subject:'Norsk',text:'Les <b>side 4</b>',dueDay:'Fredag'},{subject:'Matte',text:'Øv hver dag',repeatDay:'Mandag'}]}],
 ['b',{ready:true,tasks:[{text:'Uten frist'}]}]])};
test('planner markup displays separate source deadlines, escapes school text, filters child and exposes only allowed moves',()=>{
 const model=buildHomeworkPlanner(input);
 const markup=homeworkPlannerMarkup(model,{actualToday:input.actualToday,childId:'a'});
 assert.match(markup,/Mandag · I dag/);
 assert.match(markup,/Skolens frist: fredag/i);
 assert.match(markup,/Les &lt;b&gt;side 4&lt;\/b&gt;/);
 assert.doesNotMatch(markup,/<script>|Barn B|Uten frist/);
 assert.equal((markup.match(/data-planner-task=/g)||[]).length,1);
 assert.match(markup,/Daglig oppgave – fast dag/);
 assert.doesNotMatch(markup,/value="2026-12-05"/);
});
test('undated assignments are not given a fake school deadline',()=>{
 const html=homeworkPlannerMarkup(buildHomeworkPlanner(input),{actualToday:input.actualToday,childId:'b'});
 assert.match(html,/Skolens frist: Ikke oppgitt/);
});
test('incomplete plans do not claim all homework is done and feature is opt-in',()=>{
 const html=homeworkPlannerMarkup(buildHomeworkPlanner({...input,pending:true}),{actualToday:input.actualToday});
 assert.match(html,/Venter på opplysninger/);
 const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const disclosure=source.match(/<details id="family-homework-planner"[^>]*>/)?.[0];
 assert.ok(disclosure);assert.doesNotMatch(disclosure,/\sopen(?:\s|=|>)/);
 assert.match(source,/id="family-homework-planner-reset" class="sk-action sk-action--utility"/);
 assert.match(source,/id="family-homework-items"/);
});
