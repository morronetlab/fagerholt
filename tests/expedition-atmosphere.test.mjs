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

import {VISUAL_EFFECTS,validateExpeditionVisual,expeditionJourneyPosition,neutralExpeditionVisual} from '../public/barn/expedition-content.mjs';
test('AI scenarios combine independent effects and route; legacy AI is not forced into a static world',()=>{
 assert.equal(VISUAL_EFFECTS.length,18);
 const visual={...neutralExpeditionVisual(),effects:['bubbles','aurora','spores'],mood:'cool',route:[{x:80,y:15},{x:50,y:25},{x:20,y:13}]};
 const p={source:'ai',visual};
 const a=expeditionAtmosphereMarkup({id:'forest'},'julelys',50,p);
 const b=expeditionAtmosphereMarkup({id:'desert'},'sommer',50,p);
 assert.equal(a,b);assert.match(a,/data-visual-mode="configured"/);
 for(const effect of visual.effects)assert.ok(a.includes('data-effect="'+effect+'"'));
 assert.deepEqual(expeditionJourneyPosition(visual,25),{x:65,y:20});
 assert.deepEqual(expeditionJourneyPosition(visual,100),{x:20,y:13});
 assert.equal(expeditionAtmosphere({id:'dragon'},'julelys',0,{source:'ai'}).mode,'legacy');
 assert.equal(expeditionAtmosphere({id:'dragon'},'julelys',0,{source:'ai'}).type,'starlight');
 for(const bad of [{...visual,particleColor:'red;display:none'},{...visual,effects:['snow','snow']},{...visual,route:[{x:0,y:30},...visual.route.slice(1)]}]){
  assert.equal(validateExpeditionVisual(bad),null);
  assert.doesNotMatch(expeditionAtmosphereMarkup({id:'forest'},'sommer',0,{source:'ai',visual:bad}),/display:none/);
 }
});
