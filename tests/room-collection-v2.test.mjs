import test from 'node:test';
import assert from 'node:assert/strict';
import {roomCollectionMarkup} from '../public/barn/room-collection.mjs';
const room={year:2026,week:49,items:[{item_id:'2026-w49-a',slot:'light',equipped:true},{item_id:'2026-w49-b',slot:'treasure',equipped:false}]};
test('collection progress excludes legacy and filters equipped',()=>{const html=roomCollectionMarkup({room,open:true,filter:'equipped'});assert.match(html,/2 av 104 årsskatter/);assert.match(html,/1 av 6 plasser/);assert.match(html,/data-room-preview="2026-w49-a"/);assert.doesNotMatch(html,/data-room-preview="2026-w49-b"/);});
test('preview is explicit and only owned visible items can be equipped',()=>{const html=roomCollectionMarkup({room,open:true,previewId:'2026-w49-b'});assert.match(html,/data-room-equip="2026-w49-b"/);assert.match(html,/Plasser i rommet/);assert.doesNotMatch(roomCollectionMarkup({room,open:true,previewId:'2026-w50-a'}),/data-room-equip=/);});
