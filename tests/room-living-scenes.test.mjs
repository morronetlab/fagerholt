import test from 'node:test';
import assert from 'node:assert/strict';
import {magicalRoomArt,roomSeason,roomSlots} from '../public/barn/room-scene-art.mjs';
test('Oslo seasonal boundaries',()=>{assert.equal(roomSeason(new Date('2027-02-28T23:30:00Z')),'spring');assert.equal(roomSeason(new Date('2027-07-01T12:00:00Z')),'summer');assert.equal(roomSeason(new Date('2027-10-01T12:00:00Z')),'autumn');});
test('four living rooms preserve six slots',()=>{for(const id of ['birk','luna','flamme','pixel']){const art=magicalRoomArt(id,new Date('2026-12-01T12:00:00Z'));assert.match(art,/data-room-season="winter"/);assert.equal((art.match(/class="room-ambient-particle /g)||[]).length,5);assert.equal(roomSlots(id).length,6);assert.match(art,/<\/svg>$/);}});
