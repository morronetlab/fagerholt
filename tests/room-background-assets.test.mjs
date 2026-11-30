import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roomAssetPath,magicalRoomArt} from '../public/barn/room-scene-art.mjs';
test('Illustrated backgrounds have valid responsive WebP assets for all four homes',()=>{for(const id of ['birk','luna','flamme','pixel']){for(const mobile of [false,true]){const path=roomAssetPath(id,mobile);const data=readFileSync(new URL('../public'+path,import.meta.url));assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');assert.ok(data.length<(mobile?150000:300000));}const html=magicalRoomArt(id);assert.ok(html.includes(roomAssetPath(id,true)));assert.ok(html.includes(roomAssetPath(id)));assert.match(html,/room-atmosphere-layer/);}});