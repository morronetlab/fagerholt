import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer} from './static-server.mjs';

let browser,server;
before(async()=>{server=await startStaticServer();
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});});
after(async()=>{await browser?.close();await server?.close();});
const secret='ops-dashboard-test-0123456789abcdef';
const response={
 checkedAt:'2026-11-01T13:00:00.000Z',totalSchools:2,
 observedGrades:2,attentionGrades:1,alertsAfterConsecutiveFailures:3,
 alertConfigured:false,
 calendar:{status:'verified',stale:false,lastVerifiedAt:'2026-11-01T08:00:00.000Z'},
 schools:[
  {id:'fagerholt',name:'Fagerholt skole',status:'attention',grades:[
   {grade:'3',status:'source_error',consecutiveFailures:3,
    lastCheckedAt:'2026-11-01T12:55:00.000Z',lastSourceOkAt:'2026-10-31T11:00:00.000Z',
    lastPdfFoundAt:'2026-10-31T11:00:00.000Z',lastAIReadyAt:null}]},
  {id:'sjostrand',name:'Sjøstrand skole',status:'not_monitored',grades:[]}
 ]
};
test('Private drift dashboard requires an in-memory token and displays only aggregate school status',async t=>{
 for(const width of [390,1280]){
  const context=await browser.newContext({viewport:{width,height:900},locale:'nb-NO'});
  t.after(()=>context.close());
  const page=await context.newPage(),errors=[],called=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/operations-health',route=>{
   called.push(route.request().headers().authorization);
   if(called.at(-1)!=='Bearer '+secret)return route.fulfill({status:401,
    contentType:'application/json',body:'{"error":"Ingen tilgang"}'});
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)});
  });
  await page.goto(server.baseURL+'/drift/',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#login').isVisible(),true);
  assert.equal(await page.locator('#dashboard').isVisible(),false);
  assert.equal(called.length,0,'No operational request without token');
  await page.locator('#ops-token').fill(secret);
  await page.locator('#credentials button[type="submit"]').click();
  await page.locator('#dashboard').waitFor({state:'visible'});
  assert.equal(await page.locator('#ops-token').inputValue(),'');
  assert.equal(await page.locator('#grades-count').innerText(),'2');
  assert.equal(await page.locator('#attention-count').innerText(),'1');
  assert.match(await page.locator('#calendar-status').innerText(),/verified/);
  assert.match(await page.locator('#alert-info').innerText(),/ikke konfigurert/);
  await page.locator('#school-list').getByText('Fagerholt skole').click();
  assert.match(await page.locator('#school-list').innerText(),/Feil på skolekilde/);
  await page.locator('#school-search').fill('Sjøstrand');
  assert.equal(await page.locator('#school-list .school').count(),1);
  assert.match(await page.locator('#school-list').innerText(),/Ikke kontrollert/);
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[],
   'Administrator secret must never be persisted in browser storage');
  assert.equal(new URL(page.url()).searchParams.has('token'),false);
  await page.locator('#logout').click();
  assert.equal(await page.locator('#dashboard').isVisible(),false);
  assert.equal(await page.locator('#login').isVisible(),true);
  assert.deepEqual(errors,[]);
 }
});

test('quality dashboard exports all observations and opens a protected PDF case on desktop/mobile',async t=>{
 const context=await browser.newContext({viewport:{width:390,height:900},locale:'nb-NO',acceptDownloads:true});t.after(()=>context.close());
 const page=await context.newPage(),calls=[];
 const row={grade:'3',year:2026,week:50,status:'partial',qualityReview:{version:3,revision:1,status:'partial',reason:'remaining_issues',finalIssues:[{category:'packing',type:'missing',sourcePage:2}]},lastCheckedAt:'2026-12-07T08:00:00Z'};
 const mock={...response,schools:[{id:'fagerholt',name:'Fagerholt skole',status:'attention',grades:[row]}]};
 await page.route('**/api/operations-health',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(mock)}));
 await page.route('**/api/quality-operations?*',route=>{calls.push(route.request().headers().authorization);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({versions:[{id:'v21/fagerholt/3/2026-50/mock.json'}],selected:{id:'v21/fagerholt/3/2026-50/mock.json',pdf:'https://www.minskole.no/test.pdf',quality:row.qualityReview,details:{final:[{category:'packing',type:'missing',sourcePage:2,quoteVerified:true,sourceQuote:'Ta med en pose.',detail:'Pose mangler.'}]}},writable:false})});});
 await page.goto(server.baseURL+'/drift/',{waitUntil:'domcontentloaded'});
 await page.locator('#ops-token').fill(secret);await page.locator('#credentials button').click();await page.locator('#dashboard').waitFor({state:'visible'});
 await page.locator('#school-search').fill('Sjøstrand');
 const downloadPromise=page.waitForEvent('download');await page.locator('#export-quality').click();const download=await downloadPromise;
 assert.match(download.suggestedFilename(),/^skoleuka-kvalitetsavvik-.*\.json$/);
 const stream=await download.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
 const data=JSON.parse(Buffer.concat(chunks).toString());assert.equal(data.count,1);assert.equal(data.cases[0].week,50);assert.deepEqual(JSON.parse(await page.locator('#quality-export-json').inputValue()),data);assert.equal(await page.locator('#quality-download').isVisible(),true);assert.doesNotMatch(JSON.stringify(data),new RegExp(secret));
 await page.locator('#quality-list summary').click();
 await page.getByText('Original-PDF (verifisert tekst): Ta med en pose.').waitFor();
 assert.deepEqual(calls,['Bearer '+secret]);assert.equal(await page.getByRole('button',{name:'Kjør kvalitetskontroll på nytt'}).isDisabled(),true);
 await page.locator('#logout').click();assert.equal(await page.locator('#quality-list').innerText(),'');
});

test('export remains visible and copyable when browser refuses Blob download',async t=>{
 const context=await browser.newContext({viewport:{width:1280,height:900}});t.after(()=>context.close());
 const page=await context.newPage();
 await page.addInitScript(()=>{URL.createObjectURL=()=>{throw Error('Blob blocked');};Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('Denied');}}});});
 await page.route('**/api/operations-health',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)}));
 await page.goto(server.baseURL+'/drift/',{waitUntil:'domcontentloaded'});
 await page.locator('#ops-token').fill(secret);await page.locator('#credentials button').click();await page.locator('#dashboard').waitFor({state:'visible'});
 await page.locator('#export-quality').click();
 assert.equal(await page.locator('#quality-export-panel').isVisible(),true);
 assert.equal(JSON.parse(await page.locator('#quality-export-json').inputValue()).count,1);
 assert.match(await page.locator('#quality-export-status').innerText(),/Kopier rapporten/);
 await page.locator('#quality-copy').click();
 await page.getByText(/Rapporten er markert/).waitFor();
 assert.equal(await page.locator('#quality-export-json').evaluate(el=>el.selectionEnd-el.selectionStart), (await page.locator('#quality-export-json').inputValue()).length);
 await page.locator('#logout').click();
 assert.equal(await page.locator('#quality-export-json').inputValue(),'');
 assert.equal(await page.locator('#quality-export-panel').isVisible(),false);
});
