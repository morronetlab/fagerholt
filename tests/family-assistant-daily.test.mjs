import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDailyPreferences,dailyDigestSlots,dailyDeliveryKey,buildDailyDigest} from '../public/shared/family-assistant-daily.mjs';
const both={morning:true,evening:true};
const at=s=>new Date(s);
test('new daily preferences require explicit opt-in and validate quarter-hour choices',()=>{
 assert.equal(normalizeDailyPreferences({}).morning,false);
 assert.equal(normalizeDailyPreferences({morning:'true'}).morning,false);
 assert.equal(normalizeDailyPreferences({morningTime:'99:00',eveningTime:'19:07'}).eveningTime,'19:00');
 assert.equal(normalizeDailyPreferences({morningTime:'08:15'}).morningTime,'08:15');
});
test('Oslo winter and summer time, with Sunday preparation and no Saturday sends',()=>{
 assert.equal(dailyDigestSlots(at('2026-12-02T06:00:00Z'),both)[0].kind,'morning');
 assert.equal(dailyDigestSlots(at('2026-07-01T05:00:00Z'),both)[0].kind,'morning');
 assert.equal(dailyDigestSlots(at('2026-12-06T18:00:00Z'),both)[0].targetDate,'2026-12-07');
 assert.deepEqual(dailyDigestSlots(at('2026-12-05T06:00:00Z'),both),[]);
 assert.deepEqual(dailyDigestSlots(at('2026-12-04T18:00:00Z'),both),[]);
 assert.deepEqual(dailyDigestSlots(at('2026-12-02T07:00:00Z'),both),[]);
});
test('retry and changed sending time preserve one delivery identity per target and kind',()=>{
 const user='12345678-1234-4234-8234-123456789abc';
 const a=dailyDigestSlots(at('2026-12-02T06:00:00Z'),both)[0];
 const b=dailyDigestSlots(at('2026-12-02T06:45:00Z'),{...both,morningTime:'07:30'})[0];
 assert.equal(dailyDeliveryKey(user,a),dailyDeliveryKey(user,b));
 assert.notEqual(dailyDeliveryKey(user,a),dailyDeliveryKey(user,{...a,kind:'evening'}));
 assert.throws(()=>dailyDeliveryKey('anonymous',a));
});
test('daily email only includes categories for target date, never private title or names',()=>{
 const slot={kind:'morning',targetDate:'2026-12-02'};
 const model={targetDate:slot.targetDate,missing:false,insights:[
  {date:slot.targetDate,type:'packing',title:'Private item',scope:'Private name'},
  {date:'2026-12-03',type:'homework',title:'Tomorrow only'},
  {date:slot.targetDate,type:'packing',title:'Duplicate category'}
 ]};
 const digest=buildDailyDigest({slot,model,prefs:both});
 assert.equal(digest.status,'ready');assert.deepEqual(digest.types,['packing']);
 assert.doesNotMatch(digest.text,/Private|Tomorrow only|Duplicate category/);
});
test('incomplete, stale, quiet or disabled digests are not delivered by default',()=>{
 const slot={kind:'morning',targetDate:'2026-12-02'},model={targetDate:slot.targetDate,missing:false,insights:[]};
 assert.equal(buildDailyDigest({slot,model,prefs:both}).status,'quiet');
 assert.equal(buildDailyDigest({slot,model:{...model,missing:true},prefs:both}).status,'deferred');
 assert.equal(buildDailyDigest({slot,model:{...model,targetDate:'2026-12-01'},prefs:both}).status,'deferred');
 assert.equal(buildDailyDigest({slot,model}).status,'disabled');
 assert.equal(buildDailyDigest({slot,model,prefs:{...both,quietWhenEmpty:false}}).status,'ready');
});
