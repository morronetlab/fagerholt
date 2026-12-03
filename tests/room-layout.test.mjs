import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRoomObject,validateRoomLayout,roomLayoutFor,toggleRoomObject,changeRoomObject,MAX_ROOM_OBJECTS} from '../public/barn/room-layout.mjs';
const items=[{item_id:'a',slot:'wall',equipped:true},{item_id:'b',slot:'wall',equipped:false}];
test('independent theme layouts preserve legacy equipment and allow two same-category items',()=>{
 const room={items,layouts:{}};
 const old=roomLayoutFor(room,'birk');
 const objects=toggleRoomObject(old.objects,'b','birk','wall');
 assert.equal(objects.length,2);assert.notEqual(objects[0].x,objects[1].x);
 assert.equal(validateRoomLayout(objects,items).length,2);
 const updated=changeRoomObject(objects,'b',{x:999,y:-10,size:140});
 assert.ok(updated[1].x<100&&updated[1].y>0);
 room.layouts.birk={revision:1,objects:updated};
 assert.equal(roomLayoutFor(room,'birk').objects.length,2);
 assert.equal(roomLayoutFor(room,'luna').objects.length,1);
 assert.equal(toggleRoomObject(updated,'a','birk','wall').length,1);
});
test('validation rejects unknown, duplicate, non-finite, out of bounds, too many',()=>{
 const o=normalizeRoomObject({id:'a',x:50,y:50,size:100,z:1});
 assert.deepEqual(validateRoomLayout([o],items),[o]);
 for(const bad of [[{...o,id:'unknown'}],[o,o],[{...o,x:Infinity}],[{...o,y:99}],[{...o,size:300}],Array(MAX_ROOM_OBJECTS+1).fill(o)])assert.equal(validateRoomLayout(bad,items),null);
 assert.equal(validateRoomLayout([],items).length,0);
});
