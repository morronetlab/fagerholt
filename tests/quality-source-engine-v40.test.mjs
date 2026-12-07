import test from 'node:test';
import assert from 'node:assert/strict';
import {DAYS} from '../public/shared/calendar.mjs';
import {buildSourceCatalogue,linkPlanFacts,resolveSourceIssues,repairFromSourceIds} from '../lib/quality-source-engine-v40.mjs';
const t=(text,x,y,width=text.length*4)=>({text,x,y,width});
const pages=[{width:596,height:842,items:[...DAYS.map((d,i)=>t(d,40+104*i,100,40)),t('Julekonsert',354,130,48),t('Bibliotek',146,145,40),t('Lekser:',40,220,45)]}];
const bytes=Buffer.from('%PDF-1.7 synthetic fixture');
const make=()=>({grade:'3',homework:[],everyday:[],days:Object.fromEntries(DAYS.map(d=>[d,{events:[],bring:[]}]))});
test('source catalogue is deterministic and tied to exact PDF bytes',()=>{
 const c=buildSourceCatalogue(bytes,pages);
 assert.deepEqual(c,buildSourceCatalogue(bytes,pages));
 assert.notEqual(c.hash,buildSourceCatalogue(Buffer.from('changed'),pages).hash);
 assert.ok(c.rows.length>0);
 assert.equal(new Set([...c.rows,...c.facts].map(x=>x.id)).size,c.rows.length+c.facts.length);
 const f=c.facts.find(x=>x.category==='events'&&x.text==='Julekonsert');
 assert.equal(f.day,'Torsdag');
 const p=make();p.days.Torsdag.events=[{title:f.text}];
 assert.equal(linkPlanFacts(p,c)[0].sourceId,f.id);
 p.days.Mandag.events=p.days.Torsdag.events;p.days.Torsdag.events=[];
 assert.equal(linkPlanFacts(p,c)[0].state,'unresolved');
});
test('wrong page, category, unknown ID and group are rejected',()=>{
 const c=buildSourceCatalogue(bytes,pages),f=c.facts.find(x=>x.category==='events');
 const issue={category:f.category,type:'missing',sourcePage:f.page,sourceId:f.id};
 assert.equal(resolveSourceIssues([issue],c).resolved.length,1);
 assert.equal(resolveSourceIssues([{...issue,sourcePage:2},{...issue,category:'packing'},{...issue,sourceId:'fake'}],c).resolved.length,0);
 assert.equal(resolveSourceIssues([issue],{...c,facts:[{...f,group:'Rød'}]}).resolved.length,0);
 assert.throws(()=>repairFromSourceIds(bytes,make(),[issue],pages,{...c,hash:'fake'}),/source_catalogue_mismatch/);
});
test('ID-based repair delegates to deterministic legacy checks and leaves unrelated fields untouched',()=>{
 const c=buildSourceCatalogue(bytes,pages),f=c.facts.find(x=>x.text==='Julekonsert'),p=make();
 p.days.Mandag.events=[{title:f.text,time:null}];
 const r=repairFromSourceIds(bytes,p,[{category:'events',type:'wrong_day',sourcePage:f.page,sourceId:f.id}],pages,c);
 assert.equal(r.applied,1);
 assert.equal(r.plan.days.Torsdag.events[0].title,f.text);
 assert.equal(p.days.Mandag.events.length,1);
 assert.deepEqual(r.plan.homework,p.homework);
});
