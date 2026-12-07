import test from 'node:test';
import assert from 'node:assert/strict';
import {buildInterpretationCatalogue,catalogueSchema,inspectInterpretationRefs,prepareReferencedRaw,proposeDirectHomeworkDay} from '../lib/quality-source-engine-v41.mjs';
import {AI_SCHEMA} from '../lib/ai-plan.mjs';
const bytes=Buffer.from('%PDF-1.7 synthetic sample');
const pages=[{width:600,height:800,items:[{text:'Les side 12',x:20,y:100,width:60},{text:'i leseboka',x:20,y:116,width:60},{text:'Urelatert kolonne',x:300,y:116,width:100}]},{width:600,height:800,items:[]}];
test('blocks preserve column and page; IDs bind exact document',()=>{
 const c=buildInterpretationCatalogue(bytes,pages);
 assert.deepEqual(c,buildInterpretationCatalogue(bytes,pages));
 assert.equal(c.pageRefs.length,2);assert.equal(c.pageRefs[1].visualOnly,true);
 assert.ok(c.blocks.some(b=>b.text==='Les side 12 i leseboka'));
 assert.ok(!c.blocks.some(b=>b.text.includes('Urelatert kolonne')&&b.text.includes('Les side')));
 assert.notEqual(c.pageRefs[0].id,buildInterpretationCatalogue(Buffer.from('other'),pages).pageRefs[0].id);
});
test('all sourced schema elements accept a nullable ID without changing legacy schema',()=>{
 const schema=catalogueSchema(AI_SCHEMA);
 for(const field of ['attendance','dayNotes','homework','packing','notices','vocabulary','contacts','learningGoals','subjects','specialContent'])assert.ok(schema.properties[field].items.required.includes('sourceId'));
 assert.ok(schema.properties.days.items.properties.events.items.required.includes('sourceId'));
 assert.ok(schema.properties.weekTheme.required.includes('sourceId'));
 assert.ok(!AI_SCHEMA.properties.homework.items.required.includes('sourceId'));
});
test('references distinguish text anchors, visual-only evidence, wrong page and forged IDs',()=>{
 const c=buildInterpretationCatalogue(bytes,pages),b=c.blocks.find(b=>b.text==='Les side 12 i leseboka');
 const row={sourceId:b.id,sourcePage:1,sourceQuote:'Les side 12 i leseboka'};
 const raw={homework:[row,{...row,sourcePage:2},{...row,sourceId:'fake'},{...row,sourceId:c.pageRefs[1].id,sourcePage:2},{...row,sourceQuote:'Les side 99'}]};
 assert.deepEqual(inspectInterpretationRefs(raw,c),{total:5,textAnchored:1,visualPending:1,unresolved:3});
 const p=prepareReferencedRaw(raw,c);assert.equal(p.homework[0].sourceId,b.id);assert.equal(p.homework[0].sourceRefVerified,true);assert.ok(!('sourceId' in p.homework[1]));assert.ok(!('sourceId' in p.homework[3]));assert.equal(raw.homework[0].sourceId,b.id);
 assert.equal(p.homework[0].sourceQuote,row.sourceQuote);
});
test('direct deadline repair cannot use a forged or page-level ID',()=>{
 const plan={homework:[],days:{}},c=buildInterpretationCatalogue(bytes,pages);
 for(const id of ['fake',c.pageRefs[0].id])assert.equal(proposeDirectHomeworkDay(bytes,pages,plan,id).plan,plan);
});
