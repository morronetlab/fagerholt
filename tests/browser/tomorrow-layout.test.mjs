import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {startStaticServer} from './static-server.mjs';
const name=process.env.QA_BROWSER||'chromium';
const engine={chromium,firefox,webkit}[name];
if(!engine)throw Error('Unsupported QA_BROWSER: '+name);
let browser,server;
before(async()=>{server=await startStaticServer();browser=await engine.launch({headless:true});});
after(async()=>{await browser?.close();await server?.close();});
for(const width of [320,390,768]){
 test('Tomorrow briefing precedes weekly notices at '+width+'px in '+name,async()=>{
  const context=await browser.newContext({viewport:{width,height:800},serviceWorkers:'block'});
  try{
   const page=await context.newPage();
   await page.goto(server.baseURL+'/',{waitUntil:'domcontentloaded'});
   const result=await page.evaluate(()=>{
    const root=document.getElementById('family-view');
    const tomorrow=document.getElementById('family-tomorrow-brief');
    const notices=root.querySelector('.family-tomorrow.family-important');
    const actions=[...tomorrow.querySelectorAll('.family-tomorrow-brief-actions button')];
    return {
     order: Boolean(tomorrow.compareDocumentPosition(notices)&Node.DOCUMENT_POSITION_FOLLOWING),
     sameParent:tomorrow.parentElement===notices.parentElement,
     controls:actions.map(el=>({
      minHeight:getComputedStyle(el).minHeight
     }))
    };
   });
   assert.equal(result.sameParent,true);
   assert.equal(result.order,true,'Tomorrow briefing must appear first');
   if(width<=700)for(const control of result.controls)
    assert.ok(parseFloat(control.minHeight)>=44,'Tomorrow action minimum below 44px');
  }finally{await context.close();}
 });
}

for(const width of [320,390,1280]){
 test('Source disclosure is compact, borderless and keyboard accessible at '+width+'px in '+name,async()=>{
  const context=await browser.newContext({viewport:{width,height:800},serviceWorkers:'block'});
  try{
   const page=await context.newPage();
   await page.goto(server.baseURL+'/',{waitUntil:'domcontentloaded'});
   // Use the actual page styles in their original order, but an isolated
   // card fixture without account data, network requests or app rerenders.
   const links=await page.locator('link[rel="stylesheet"]').evaluateAll(els=>els.map(el=>el.href));
   await page.setContent('<html><head>'+links.map(url=>'<link rel="stylesheet" href="'+url+'">').join('')+
    '</head><body><main id="family-view" data-family-mobile-view="overview"><section class="family-important-summary" style="width:100%;max-width:520px"><strong>Lagedag</strong>'+
    '<details class="overview-source-details"><summary class="sk-action sk-action--disclosure">Les hele beskjeden</summary><p>Originaltekst fra skolen.</p></details></section></main></body></html>',{waitUntil:'load'});
   const summary=page.locator('.overview-source-details > summary');
   const style=await summary.evaluate(el=>{
    const css=getComputedStyle(el),arrow=getComputedStyle(el,'::after');
    return {width:el.getBoundingClientRect().width,parent:el.parentElement.getBoundingClientRect().width,
     height:el.getBoundingClientRect().height,border:css.borderTopWidth,background:css.backgroundColor,
     arrow:arrow.content};
   });
   assert.ok(style.width>0&&style.width<style.parent-10,'Disclosure must not fill the card');
   assert.equal(style.border,'0px');
   assert.match(style.background,/^(?:transparent|rgba\(0,\s*0,\s*0,\s*0\))$/);
   assert.notEqual(style.arrow,'none');
   if(width<=700)assert.ok(style.height>=44);
   else assert.ok(style.height<35);
   await summary.focus();
   await page.keyboard.press('Enter');
   assert.equal(await page.locator('.overview-source-details').getAttribute('open'),'');
   assert.equal(await page.locator('.overview-source-details p').isVisible(),true);
   await page.keyboard.press('Enter');
   assert.equal(await page.locator('.overview-source-details').getAttribute('open'),null);
  }finally{await context.close();}
 });
}
