import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOM_CATALOG,roomWeek,weeklyRoomItems,earnedRoomItems,roomScopeUsable,confirmedFreeCalendar} from '../public/barn/room-rewards-core.mjs';
test('52 consecutive ISO weeks, 104 unique collectible rewards and 3 legacy objects',()=>{
 assert.equal(ROOM_CATALOG.length,107);assert.equal(new Set(ROOM_CATALOG.map(x=>x.id)).size,107);
 for(let i=0;i<52;i++){const {year,week}=roomWeek(new Date(Date.UTC(2026,10,30+i*7,12)));assert.deepEqual(weeklyRoomItems(year,week).map(x=>x.threshold),[50,100]);}
 assert.equal(weeklyRoomItems(2027,48).length,0);
});
test('Equal opportunity regardless of task count; never interpret unverified zero as holiday',()=>{
 for(const total of [0,1,2,3,8,20,240]){
  assert.equal(earnedRoomItems(2026,49,{done:total,total,verified:true}).length,2);
  assert.equal(earnedRoomItems(2026,49,{done:total,total,verified:false}).length,0);
  if(total>1)assert.equal(earnedRoomItems(2026,49,{done:Math.ceil(total/2),total,verified:true}).length,1);
 }
 assert.equal(earnedRoomItems(2026,49,{done:0,total:0,verified:true}).length,2);
 assert.equal(earnedRoomItems(2026,49,{done:0,total:0}).length,0);
});
test('Real Oslo week does not roll over on Friday',()=>{
 assert.equal(roomWeek(new Date('2026-12-04T14:00:00Z')).week,49);
 assert.equal(roomWeek(new Date('2026-12-06T22:59:59Z')).week,49);
 assert.equal(roomWeek(new Date('2026-12-06T23:00:00Z')).week,50);
});
test('Incomplete source and partial holiday are not verified',()=>{
 const scope={homework:[],packing:[],plan:{status:'ok',parsedFromPdf:true,aiStatus:'ready'}};
 assert.equal(roomScopeUsable(scope),true);
 for(const patch of [{status:'partial'},{parsedFromPdf:false},{aiStatus:'processing'},{aiStatus:'failed'}])assert.equal(roomScopeUsable({...scope,plan:{...scope.plan,...patch}}),false);
 const dates=['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25'];
 const calendar={schoolId:'a',year:2026,week:52,sourceStatus:'snapshot',events:dates.map(date=>({date,schoolFree:true}))};
 assert.equal(confirmedFreeCalendar(calendar,'a',2026,52,dates),true);
 assert.equal(confirmedFreeCalendar({...calendar,events:calendar.events.slice(1)},'a',2026,52,dates),false);
 assert.equal(confirmedFreeCalendar({...calendar,sourceStatus:'unavailable'},'a',2026,52,dates),false);
});

import {roomSnapshot,demoRoomClaim,demoRoomEquip,roomDecorLayers,roomCollectionMarkup} from '../public/barn/room-collection.mjs';
test('Room collection filters untrusted objects, owns permanently, equips one per slot and renders decor',()=>{
 let room=roomSnapshot({year:2026,week:49,items:[{item_id:'legacy-scarf',equipped:true},{item_id:'<script>',equipped:true}]});assert.equal(room.items.length,1);
 room=demoRoomClaim(room,{done:1,total:1,verified:true});assert.equal(room.items.length,3);room=demoRoomClaim(room,{done:1,total:1,verified:true});assert.equal(room.items.length,3);
 room=demoRoomEquip(room,'2026-w49-a',true);assert.match(roomDecorLayers('luna',room.items),/data-room-decor="2026-w49-a"/);
 room=demoRoomEquip(room,'2026-w49-a',false);assert.doesNotMatch(roomDecorLayers('luna',room.items),/2026-w49-a/);assert.equal(room.items.length,3);
 assert.match(roomCollectionMarkup({room,open:true,demo:true}),/Mine skatter · 3 samlet/);assert.doesNotMatch(roomCollectionMarkup({room,open:true}),/data-room-demo/);
});

import {isReturnWeek,nextRoomWeek} from '../public/barn/room-rewards-core.mjs';
test('Every fourth campaign week is a return week, no additional assignments; demo return is idempotent',()=>{
 assert.equal(isReturnWeek(2026,52),true);assert.equal(isReturnWeek(2027,3),true);assert.equal(isReturnWeek(2026,51),false);assert.deepEqual([nextRoomWeek(2026,53).year,nextRoomWeek(2026,53).week],[2027,1]);
 let room={year:2026,week:52,items:[]};room=demoRoomClaim(room,{done:1,total:1,verified:true});assert.equal(room.items.length,3);assert.equal(room.returnItem,'2026-w49-a');room=demoRoomClaim(room,{done:1,total:1,verified:true});assert.equal(room.items.length,3);
 assert.match(roomCollectionMarkup({room}),/Gjensynsuke/);assert.match(roomCollectionMarkup({room}),/Nye skatter neste uke/);
});

test('Returning to a simulated reunion week does not grant a second return',()=>{let room={year:2026,week:52,items:[]};room=demoRoomClaim(room,{done:1,total:1,verified:true});assert.equal(room.items.length,3);room={...room,year:2027,week:1};room=demoRoomClaim(room,{done:1,total:1,verified:true});room={...room,year:2026,week:52};room=demoRoomClaim(room,{done:1,total:1,verified:true});assert.equal(room.items.length,5);});
