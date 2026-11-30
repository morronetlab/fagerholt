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

import {readFileSync} from 'node:fs';
import {avatarAssetPath} from '../public/barn/companion-evolution-art.mjs';
test('Every evolution has its own real WebP asset; refuse incomplete releases',()=>{
 const missing=[],invalid=[],hashes=new Set();
 for(const c of characters)for(let n=1;n<=12;n++){
  const path=avatarAssetPath(c.id,n);
  assert.match(characterArt(c.id,'scarf',n),new RegExp('href="'+path+'"'));
  let b;try{b=readFileSync(new URL('../public'+path,import.meta.url));}catch{missing.push(path);continue;}
  if(b.length<1000||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP')invalid.push(path);
  hashes.add(b.toString('base64'));
 }
 assert.deepEqual(missing,[],'Missing illustrated avatar assets: upload the complete 48-file pack before release');
 assert.deepEqual(invalid,[]);assert.equal(hashes.size,48);
});

import {stickyInkBounds,fitStickyCharacter} from '../public/barn/companion-evolution-art.mjs';
test('All 48 sticky illustrations fit their visible alpha bounds across complete loops',()=>{
 for(const c of characters)for(let level=1;level<=12;level++)for(const accessory of ['scarf','leaf','star']){
  const b=stickyInkBounds(c.id,level,accessory);let view;
  fitStickyCharacter({dataset:{companionFigure:c.id,companionLevel:String(level),birkAccessory:accessory},setAttribute:(name,value)=>{assert.equal(name,'viewBox');view=value.split(' ').map(Number);}});
  const [x,y,w,h]=view;assert.equal(w,h);assert.ok(w<=160);assert.ok(x<=b[0]&&y<=b[1]&&x+w>=b[2]&&y+h>=b[3]);assert.ok(Math.max(b[2]-b[0],b[3]-b[1])/w>=.85);
 }
});

import {magicalRoomArt,roomSlots} from '../public/barn/room-scene-art.mjs';
test('Four distinct room architectures, with six bounded decoration slots outside central avatar space',()=>{
 const scenes=new Set();for(const c of characters){const svg=magicalRoomArt(c.id);scenes.add(svg);assert.match(svg,new RegExp('data-room-theme="'+c.id+'"'));assert.equal(characterRoom(c.id),svg);const slots=roomSlots(c.id);assert.equal(slots.length,6);assert.equal(new Set(slots.map(s=>s.slot)).size,6);for(const {x,y} of slots){assert.ok(x>=45&&x<=435&&y>=45&&y<=255);assert.ok(x<150||x>330);}}assert.equal(scenes.size,4);
});
