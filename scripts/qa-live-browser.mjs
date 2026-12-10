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
 const build=await context.request.get(origin+'/build-info.json',{timeout:15000});
 assert.equal(build.status(),200);const {commit}=await build.json();assert.match(commit,/^[a-f0-9]{40}$/i);
 if(process.env.EXPECTED_COMMIT)assert.equal(commit,process.env.EXPECTED_COMMIT);
 console.log('Production commit:',commit);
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
 await input.question('Inspect plan and scan visibility. Create a QR link for the synthetic child using the regular guardian UI only. Press Enter to open a separate child browser context: ');
 const childContext=await browser.newContext({locale:'nb-NO',timezoneId:'Europe/Oslo',viewport:{width:390,height:844}});
 try{
  const child=await childContext.newPage();child.on('pageerror',()=>jsErrors++);child.on('response',r=>{if(new URL(r.url()).origin===origin&&r.status()>=500)serverErrors++;});
  await child.goto(origin+'/barn/');
  await input.question('Use the child browser window to activate the synthetic QR link. Do not paste a token into this terminal. Press Enter after activation: ');
  await child.locator('#child-ready').waitFor({state:'visible'});
  for(const width of [320,390,768,1280]){
   await child.setViewportSize({width,height:844});
   for(const route of ['home','week','learn','quiz']){
    await child.locator('#child-app-nav [data-child-route="'+route+'"]').click();
    await child.waitForFunction(route=>document.getElementById('child-ready')?.dataset.route===route,route);
    assert.ok(await child.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Child overflow at '+width+' '+route);
   }
  }
  await input.question('Manually inspect synthetic child XP, room and guardian synchronization. Revoke the test device after the check. Press Enter to close: ');
 }finally{await childContext.close();}
 assert.equal(jsErrors,0,'JavaScript errors');
 assert.equal(serverErrors,0,'Same-origin server errors');
 console.log('Guardian and child navigation smoke passed for '+commit+'. Manual functional and physical-device observations must be recorded separately.');
}finally{input.close();await context.close();await browser.close();}
