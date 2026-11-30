import test from 'node:test';
import assert from 'node:assert/strict';
import {wardrobe,birkArt,forestArt,roomArt,accessoryArt} from '../public/barn/companion-art.mjs';
test('Companion SVG layers are self-contained and accessory identifiers are allowlisted',()=>{
 assert.deepEqual(wardrobe.map(x=>x.id),['scarf','leaf','star']);
 for(const item of wardrobe){
  assert.match(birkArt(item.id),new RegExp('data-birk-accessory="'+item.id+'"'));
  assert.match(accessoryArt(item.id),/<svg /);
 }
 const invalid=birkArt('<script>alert(1)</script>');
 assert.match(invalid,/data-birk-accessory="scarf"/);
 for(const svg of [invalid,forestArt(),roomArt(),...wardrobe.map(x=>accessoryArt(x.id))]){
  assert.doesNotMatch(svg,/<script|foreignObject|https?:|onload=|onclick=/i);
  assert.ok(svg.endsWith('</svg>'));
 }
});

import {characterArt,characterLandscape,characterRoom} from '../public/barn/companion-art.mjs';
import {characters,validFigure} from '../public/barn/companion-characters.mjs';
test('All four figures have safe local artwork and shared accessories',()=>{
 assert.deepEqual(characters.map(c=>c.id),['birk','luna','flamme','pixel']);
 for(const c of characters){for(const svg of [characterArt(c.id,'leaf'),characterLandscape(c.id),characterRoom(c.id)]){assert.doesNotMatch(svg,/<script|foreignObject|https?:|onload=/i);assert.ok(svg.endsWith('</svg>'));}assert.match(characterArt(c.id,'leaf'),/data-birk-accessory="leaf"/);}
 assert.equal(validFigure('unknown'),false);
 assert.equal(characterArt('<script>','scarf'),characterArt('birk','scarf'));
});

test('All 48 evolution forms are distinct and render only requested stage',()=>{const all=new Set();for(const c of characters){for(let level=1;level<=12;level++){const art=characterArt(c.id,'leaf',level);assert.match(art,new RegExp('data-companion-level="'+level+'"'));assert.match(art,/data-birk-accessory="leaf"/);assert.doesNotMatch(art,/<script|foreignObject|https?:|onload=/i);all.add(art.replace(/data-companion-level="\d+"/g,'').replace(/nivå \d+/g,''));}}assert.equal(all.size,48);assert.match(characterArt('luna','scarf',999),/data-companion-level="12"/);});

test('Sticky artwork omits the scene scale and ground shadow, preserving current form',()=>{
 for(const c of characters)for(let n=1;n<=12;n++){
  const sticky=characterArt(c.id,'scarf',n,'sticky'),scene=characterArt(c.id,'scarf',n);
  assert.match(sticky,/class="companion-art-body">/);assert.doesNotMatch(sticky,/opacity="\.14"/);
  assert.match(scene,/class="companion-art-body" transform=/);
  assert.match(sticky,new RegExp('data-companion-level="'+n+'"'));
 }
});
