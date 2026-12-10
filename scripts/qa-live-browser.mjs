/** Explicit operator-driven, read-only production acceptance session.
 * npm ci && npx playwright install chromium && node scripts/qa-live-browser.mjs
 * Use only a dedicated test family. No credentials, screenshots or storage state
 * are persisted. Browser is headed; OTP and child pairing are operator actions. */
import {chromium} from 'playwright';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import assert from 'node:assert/strict';
const origin='https://www.skoleuka.no';
const input=createInterface({input:stdin,output:stdout});
const browser=await chromium.launch({headless:false});
const context=await browser.newContext({locale:'nb-NO',timezoneId:'Europe/Oslo',viewport:{width:390,height:844}});
try{
 const confirmation=await input.question('Use a dedicated synthetic production test family only. Type TEST to proceed: ');
 if(confirmation!=='TEST')throw Error('Not confirmed');
 const page=await context.newPage();let jsErrors=0,serverErrors=0;
 page.on('pageerror',()=>jsErrors++);
 page.on('response',r=>{if(new URL(r.url()).origin===origin&&r.status()>=500)serverErrors++;});
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await input.question('Log in via ordinary email OTP as the dedicated test guardian; open family overview. Press Enter: ');
 await page.locator('#family-view').waitFor({state:'visible'});
 await page.locator('#family-cards .family-child').first().waitFor({state:'visible'});
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  for(const view of ['overview','calendar','activities']){
   await page.locator('[data-family-mobile-tab="'+view+'"]').click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Horizontal overflow at '+width+' '+view);
  }
 }
 await page.locator('[data-family-mobile-tab="overview"]').click();
 await page.locator('#family-cards [data-family-open]').first().click();
 await page.locator('#guardian-plan-toolbar').waitFor({state:'visible'});
 await input.question('Inspect plan and scan visibility; do not alter real data. In a separate child device context verify test child QR, plan, XP and room manually. Press Enter to close: ');
 assert.equal(jsErrors,0,'JavaScript errors');
 assert.equal(serverErrors,0,'Same-origin server errors');
 console.log('Guardian read-only browser smoke passed. Child and physical-device observations must be recorded separately.');
}finally{input.close();await context.close();await browser.close();}
