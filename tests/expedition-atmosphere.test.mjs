import test from 'node:test';
import assert from 'node:assert/strict';
import {expeditionAtmosphere,expeditionAtmosphereMarkup} from '../public/barn/expedition-art.mjs';
test('eight worlds have distinct bounded deterministic effects',()=>{
 const worlds=['forest','stars','dragon','ocean','winter','sky','robots','desert'];
 assert.equal(new Set(worlds.map(id=>expeditionAtmosphere({id},'sommer',0).type)).size,8);
 for(const id of worlds){
  const html=expeditionAtmosphereMarkup({id},'julelys',50);
  assert.equal(html,expeditionAtmosphereMarkup({id},'julelys',50));
  assert.equal((html.match(/<i /g)||[]).length,10);
  assert.match(html,/data-seasonal="true"/);
  assert.match(html,/data-journey-stage="2"/);
  assert.match(html,/--journey-fill:50%/);
 }
});
test('progress bounds, invalid inputs and seasonal decorations',()=>{
 for(const [input,stage] of [[-5,0],[0,0],[25,1],[50,2],[75,3],[100,4],[500,4],[NaN,0],[Infinity,0]]){
  assert.equal(expeditionAtmosphere({id:'winter'},'vinter',input).stage,stage);
 }
 const bad=expeditionAtmosphereMarkup({id:'"><script>'},'"><script>',NaN);
 assert.doesNotMatch(bad,/<script>/);
 assert.match(bad,/data-atmosphere="fireflies"/);
 assert.match(bad,/data-seasonal="false"/);
});
