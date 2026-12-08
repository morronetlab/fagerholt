import test from 'node:test';
import assert from 'node:assert/strict';
import {pilotGate} from '../scripts/quality-v606-pilot-gate.mjs';
const source={school:'mosby',grade:'7',sha256:'hash',pages:2};
const make=()=>({productionWrites:0,maxCalls:17,modelCalls:12,engines:['A','B','C','D'],cases:[{...source,status:'completed',engines:Object.fromEntries(['A','B','C','D'].map(e=>[e,{status:'completed',modelCalls:3,candidates:2,judge:{checks:{complete:10,absent:10,uncertain:4},coverageMissing:0,issues:2,pass:false,cleanup:'deleted'}}]))}]});
test('technical pass despite actual semantic issues and uncertain checks',()=>assert.equal(pilotGate(make(),source).technicalPass,true));
test('failed engine blocks remaining corpus',()=>{const r=make();r.cases[0].engines.B.status='failed';assert.throws(()=>pilotGate(r,source),/engine_incomplete/);});
test('omitted evaluator checks block remaining corpus',()=>{const r=make();r.cases[0].engines.B.judge.checks={complete:5,uncertain:19};r.cases[0].engines.B.judge.coverageMissing=19;assert.throws(()=>pilotGate(r,source),/insufficient_explicit_coverage/);});
test('inaccurate accounting and cleanup failures block remaining corpus',()=>{const r=make();r.modelCalls=13;assert.throws(()=>pilotGate(r,source),/call_accounting/);r.modelCalls=12;r.cases[0].engines.C.judge.cleanup='delete_failed';assert.throws(()=>pilotGate(r,source),/cleanup_failed/);});

test('even one omitted check blocks paid corpus',()=>{const r=make();r.cases[0].engines.C.judge.coverageMissing=1;assert.throws(()=>pilotGate(r,source),/insufficient_explicit_coverage/);});
test('explicit but mostly uncertain checks block paid corpus',()=>{const r=make();r.cases[0].engines.A.judge.checks={complete:5,uncertain:19};assert.throws(()=>pilotGate(r,source),/insufficient_determinate_coverage/);});
