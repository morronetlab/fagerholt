import test from 'node:test';import assert from 'node:assert/strict';
import {ROOM_CATALOG} from '../public/barn/room-rewards-core.mjs';import {treasureArt,treasureArtIds} from '../public/barn/room-treasure-art.mjs';
test('104 new objects plus 3 legacy objects have complete themed illustrations',()=>{assert.equal(treasureArtIds.length,107);assert.deepEqual([...treasureArtIds].sort(),ROOM_CATALOG.map(i=>i.id).sort());const art=new Set();for(const figure of ['birk','luna','flamme','pixel'])for(const item of ROOM_CATALOG){const svg=treasureArt(item.id,figure);assert.match(svg,/viewBox="0 0 96 96"/);assert.doesNotMatch(svg,/<script|foreignObject|onload=|https?:/i);art.add(svg.replace(/data-treasure-(?:art|theme)="[^"]+"/g,''));}assert.ok(art.size>=400);assert.equal(treasureArt('<script>','birk'),'');});

test('Objects retain their individual motifs without repeated avatar emblems',()=>{
 for(const figure of ['birk','luna','flamme','pixel'])for(const item of ROOM_CATALOG){
  const svg=treasureArt(item.id,figure);
  assert.doesNotMatch(svg,/M79 61Q94 76 81 84Q69 85 72 73Q76 77 79 61Z|M81 64A9 9 0 1 0 87 81A8 8 0 0 1 81 64Z|M80 65L89 75L80 85L71 75Z|M78 78q-19 -20 12 -25/);
 }
 assert.match(treasureArt('2026-w49-a','flamme'),/M48 36Q36 49 48 61Q60 49 48 36Z/,'Lantern flame is intrinsic to its illustration');
});
