import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDLE_CLIPS,idleClip,idleEffects} from '../public/barn/companion-idle-motion.mjs';
import {evolvedCharacterArt,avatarAssetPath} from '../public/barn/companion-evolution-art.mjs';
const css=readFileSync(new URL('../public/barn/companion-idle.css',import.meta.url),'utf8');
test('48 distinct, allowlisted idle clips use exact existing stage and original illustration',()=>{
 const seen=new Set(),frames=new Set();
 for(const figure of ['birk','luna','flamme','pixel'])for(let level=1;level<=12;level++){
  const id=idleClip(figure,level),sticky=evolvedCharacterArt(figure,'scarf',level,'sticky');
  assert.ok(id&&!seen.has(id));seen.add(id);
  assert.ok(sticky.includes('data-idle-clip="'+id+'"'));assert.ok(sticky.includes('href="'+avatarAssetPath(figure,level)+'"'));
  assert.doesNotMatch(evolvedCharacterArt(figure,'scarf',level),/data-idle-clip|companion-idle-motion/);
  const line=css.split('\n').find(l=>l.startsWith('@keyframes companion-idle-'+id+'{'));assert.ok(line);
  frames.add(line.slice(line.indexOf('{')));
  assert.equal((idleEffects(figure,level).match(/translate\(/g)||[]).length,level<=2?0:level<=6?1:level<=10?2:3);
 }
 assert.equal(seen.size,48);assert.equal(frames.size,48);assert.equal(IDLE_CLIPS.length,48);
 assert.equal(idleClip('unknown',1),null);assert.equal(idleClip('birk',13),null);
 assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/:not\(\[data-feedback\]\)/);
});

test('Guardian preview uses the current clip without discarding scene growth',()=>{const art=evolvedCharacterArt('luna','scarf',4,'demo-motion');assert.match(art,/data-idle-clip="luna-04"/);assert.match(art,/class="companion-art-body" transform=/);assert.match(css,/data-demo-idle-enabled="true"/);});

test('All clips have generous early lift and a neutral resting phase',()=>{
 for(const id of IDLE_CLIPS){const line=css.split('\n').find(l=>l.startsWith('@keyframes companion-idle-'+id+'{'));const match=line.match(/28%\{transform:translate\([\d.]+px,-([\d.]+)px\)\}/);assert.ok(match&&Number(match[1])>=30,id+' needs sufficient lift at the designed peak');assert.match(line,/0%,5%,65%,100%\{transform:none\}/);}
});
