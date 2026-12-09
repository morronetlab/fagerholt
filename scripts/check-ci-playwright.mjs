// CI uses a version-pinned Playwright image. Fail clearly on version drift
// or missing executables rather than attempting a slow, implicit download.
import {readFileSync,accessSync,constants} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const expected='1.56.1';
const installed=require('playwright/package.json').version;
const declared=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).devDependencies.playwright;
if(installed!==expected||declared!==expected)throw Error('Playwright CI image/version mismatch: image '+expected+', installed '+installed+', declared '+declared+'. Update the pinned image and check together with package-lock.json.');
for(const [name,browser] of Object.entries({chromium,firefox,webkit})){
 const executable=browser.executablePath();
 accessSync(executable,constants.X_OK);
 console.log(name+' executable present: '+executable);
}
