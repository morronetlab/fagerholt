import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {startStaticServer} from './static-server.mjs';
import {evolvedCharacterArt} from '../../public/barn/companion-evolution-art.mjs';
import {measureIdleLift} from './companion-motion-helpers.mjs';
import {frameMotionPath} from '../../public/barn/companion-frame-motion.mjs';
const engine={chromium,firefox,webkit}[process.env.QA_BROWSER||'chromium'];
test('Preflight: all 48 sticky clips visibly move on phone and desktop',async t=>{
 const server=await startStaticServer();t.after(()=>server.close());
 const browser=await engine.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:790},reducedMotion:'no-preference'});
 await page.goto(server.baseURL+'/demo-test-host');
 await page.setContent('<link rel="stylesheet" href="/barn/child-adventure.css"><link rel="stylesheet" href="/barn/companion-idle.css"><main id="child-app"><button id="companion-launcher" class="companion-launcher" data-idle-enabled="true"></button></main>',{waitUntil:'load'});
 for(const width of [320,1064]){
  await page.setViewportSize({width,height:790});
  for(const figure of ['birk','luna','flamme','pixel'])for(let level=1;level<=12;level++){
   const clip=figure+'-'+String(level).padStart(2,'0');
   const art=evolvedCharacterArt(figure,'scarf',level,'sticky');
   await page.evaluate(async({art,base})=>{
    const launcher=document.querySelector('#companion-launcher');launcher.innerHTML=art;
    const {fitStickyCharacter}=await import(base+'/barn/companion-evolution-art.mjs');
    fitStickyCharacter(launcher.querySelector('svg'));
    const {stickyInkBounds}=await import(base+'/barn/companion-evolution-art.mjs');
    const svg=launcher.querySelector('svg'),v=svg.viewBox.baseVal,b=stickyInkBounds(svg.dataset.companionFigure,Number(svg.dataset.companionLevel));
    const rect=svg.getBoundingClientRect();
    if(Math.max(b[2]-b[0],b[3]-b[1])/v.width<.85||rect.width<100||rect.height<100)throw Error('Artwork not fitted to larger launcher');
    if(b[0]<v.x||b[1]<v.y||b[2]>v.x+v.width||b[3]>v.y+v.height)throw Error('Motion bounds clipped');
    const {syncFrameMotion}=await import(base+'/barn/companion-frame-motion.mjs');syncFrameMotion(launcher,true);
   },{art,base:server.baseURL});
   const el=page.locator('.companion-idle-motion');
   if(frameMotionPath(clip)){
    await page.locator('svg[data-frame-playing=true]').waitFor();
    const img=page.locator('img.companion-frame-image');assert.equal(await img.getAttribute('src'),frameMotionPath(clip));
    assert.equal(await img.evaluate(el=>el.naturalWidth===384&&el.naturalHeight===384),true);
    assert.equal(await el.evaluate(el=>getComputedStyle(el).animationName),'none');
    const region=await page.locator('#companion-launcher').boundingBox();const first=await page.screenshot({clip:region});let changed=false;
    for(let i=0;i<14&&!changed;i++){await page.waitForTimeout(180);changed=!(await page.screenshot({clip:region})).equals(first);}
    assert.ok(changed,'No visible frame change: '+clip+' at '+width);
    continue;
   }
   await page.waitForFunction(id=>getComputedStyle(document.querySelector('.companion-idle-motion')).animationName==='companion-idle-'+id,clip);
   const motion=await el.evaluate(measureIdleLift);
   assert.ok(motion.lift>=5,JSON.stringify({engine:process.env.QA_BROWSER||'chromium',width,clip,...motion}));
   assert.ok(motion.returnOffset<1,'Not seamless: '+JSON.stringify({width,clip,...motion}));
  }
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await page.locator('.companion-idle-motion').evaluate(el=>getComputedStyle(el).animationName),'none');
});
