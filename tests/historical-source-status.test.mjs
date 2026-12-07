import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalSourceUnavailable,weekRelation,sourceError} from '../scripts/historical-source-status.mjs';
const old={year:2026,week:49},now={year:2026,week:50};
test('only an explicitly retired past PDF may be marked not verified',()=>{
 for(const n of [404,410])assert.equal(historicalSourceUnavailable(sourceError(n),now,old),true);
 for(const n of [401,403,429,500,502])assert.equal(historicalSourceUnavailable(sourceError(n),now,old),false);
 assert.equal(historicalSourceUnavailable(Error('PDF hash changed'),now,old),false);
 assert.equal(historicalSourceUnavailable(sourceError(404),old,old),false);
 assert.equal(historicalSourceUnavailable(sourceError(404),now,old,{strict:true}),false);
 assert.equal(historicalSourceUnavailable(sourceError(404),old,now),false);
 assert.equal(weekRelation({year:2027,week:1},now),'past');
});
