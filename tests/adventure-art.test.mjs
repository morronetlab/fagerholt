import test from 'node:test';
import assert from 'node:assert/strict';
import {destinations,destinationIcon,adventureLandscape,destinationScene} from '../public/barn/adventure-art.mjs';
test('Five unique destination illustrations and local landscape',()=>{
 assert.equal(destinations.length,5);
 assert.equal(new Set(destinations.map(d=>d.name)).size,5);
 assert.equal(new Set(destinations.map((_,i)=>destinationIcon(i))).size,5);
 for(const art of [adventureLandscape(),...destinations.flatMap((_,i)=>[destinationIcon(i),destinationScene(i)]),destinationIcon('<script>')]){
  assert.match(art,/^<svg /);assert.ok(art.endsWith('</svg>'));
  assert.doesNotMatch(art,/<script|foreignObject|https?:|onload=|onclick=/i);
 }
});
