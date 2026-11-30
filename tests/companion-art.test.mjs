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
