import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTargetedRepairs} from '../lib/quality-targeted-repair.mjs';
import {privateDiagnostics} from '../lib/quality-operations.mjs';
test('repair diagnostics distinguish unsupported, missing page, short, unmatched and grouped sources',()=>{
 const plan={grade:'3'},pages=[{items:[{text:'Les side 12 i boka'}]},{items:[{text:'Gruppe A: Les side 12 i boka'}]}];
 const issue={category:'homework',type:'missing',sourcePage:1,sourceQuote:'Les side 12 i boka'};
 const result=applyTargetedRepairs(plan,[{...issue,type:'unsupported'},{...issue,sourcePage:null},{...issue,sourceQuote:'Les'},{...issue,sourceQuote:'Les side 99 i boka'},{...issue,sourcePage:2}],pages);
 assert.equal(result.plan,plan);
 assert.equal(result.applied,0);
 assert.equal(result.rejected,5);
 assert.deepEqual(result.decisions.map(x=>x.reason),['unsupported_type','missing_source_page','short_quote','quote_not_in_page_stream','group_scope_ambiguous']);
 const safe=privateDiagnostics({repairDecisions:[...result.decisions,{...issue,reason:'untrusted text'}]},pages);
 assert.equal(safe.repairDecisions.length,5);
 assert.ok(safe.repairDecisions.every(x=>!('sourceQuote' in x)));
});
test('repair diagnostics explicitly report processing limit',()=>{
 const issue={category:'homework',type:'unsupported',sourcePage:null};
 const r=applyTargetedRepairs({},Array.from({length:25},()=>issue),[]);
 assert.equal(r.rejected,20);assert.equal(r.truncated,5);
});
