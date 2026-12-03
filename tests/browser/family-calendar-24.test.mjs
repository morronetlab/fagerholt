import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {startStaticServer} from './static-server.mjs';
const engineName=process.env.QA_BROWSER||'chromium';
const engine={chromium,firefox,webkit}[engineName];
if(!engine)throw Error('Bad engine '+engineName);
let browser,server;
before(async()=>{server=await startStaticServer();browser=await engine.launch({headless:true});});
after(async()=>{await browser?.close();await server?.close();});
test('Calendar child sheet and kind filter remain usable on mobile ('+engineName+')',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:780},serviceWorkers:'block'});
 try{
  const page=await ctx.newPage();
  await page.goto(server.baseURL+'/barn/',{waitUntil:'domcontentloaded'});
  await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/family-calendar-24.css"></head><body class="family-dashboard-active">
  <main id="family-view" data-family-mobile-view="calendar">
   <nav id="family-mobile-nav"><button data-family-mobile-tab="overview">Oversikt</button><button data-family-mobile-tab="calendar">Kalender</button><button data-family-mobile-tab="activities">Aktiviteter</button></nav>
   <section class="family-agenda">
    <button id="family-mobile-child-open" type="button" class="family-mobile-child-open">Alle barn <span aria-hidden="true">⌄</span></button>
    <select id="family-agenda-child"><option value="">Alle barn</option><option value="a">Ailin</option><option value="b">Maya</option></select>
    <div id="family-mobile-days"></div>
    <details id="family-mobile-calendar-options"><summary>Flere</summary><button data-family-mobile-range type="button">Vis uka</button><button data-family-mobile-weekend type="button" hidden>Helg</button></details>
    <p id="family-mobile-day-status"></p>
    <div id="family-mobile-kind-filter"><button type="button" data-family-kind="all">Alle</button><button type="button" data-family-kind="homework">Lekser</button><button type="button" data-family-kind="family">Aktiviteter</button></div>
    <p id="family-mobile-filter-empty" hidden></p>
    <button id="family-agenda-weekend-toggle" hidden aria-expanded="false">Vis helg</button>
    <div id="family-agenda-days">
     <section class="family-agenda-day today" data-date="2026-11-25"><h3>Onsdag 25. nov.</h3>
      <article class="family-agenda-item kind-homework">Matteprøve</article>
      <article class="family-agenda-item kind-family">Klarinett</article>
     </section>
     <section class="family-agenda-day" data-date="2026-11-26"><h3>Torsdag 26. nov.</h3></section>
    </div>
   </section>
   <details id="family-activity-manage"></details><dialog id="family-activity-dialog"></dialog>
  </main>
  <dialog id="family-mobile-child-dialog"><button id="family-mobile-child-close">Lukk</button><div id="family-mobile-child-options"></div></dialog>
  </body></html>`,{waitUntil:'load'});
  await page.evaluate(async()=>{const {initFamilyMobileUI}=await import('/family-mobile.mjs');initFamilyMobileUI().selectView('calendar');});
  assert.equal(await page.locator('#family-mobile-child-open').isVisible(),true);
  await page.locator('#family-mobile-child-open').click();
  assert.equal(await page.locator('#family-mobile-child-dialog').evaluate(x=>x.open),true);
  await page.locator('#family-mobile-child-options [data-child-id="b"]').click();
  assert.equal(await page.locator('#family-agenda-child').inputValue(),'b');
  assert.equal(await page.locator('#family-mobile-child-dialog').evaluate(x=>x.open),false);
  await page.locator('[data-family-kind="homework"]').click();
  assert.equal(await page.locator('.kind-family').evaluate(x=>x.classList.contains('family-mobile-kind-hidden')),true);
  assert.equal(await page.locator('.kind-homework').evaluate(x=>x.classList.contains('family-mobile-kind-hidden')),false);
  assert.equal(await page.locator('#family-mobile-day-status').innerText(),'Onsdag 25. nov. · 1 hendelse');
  await page.locator('[data-family-kind="family"]').click();
  assert.equal(await page.locator('.kind-homework').evaluate(x=>x.classList.contains('family-mobile-kind-hidden')),true);
  await page.locator('#family-mobile-child-open').click();
  await page.locator('#family-mobile-child-options [data-child-id=""]').click();
  assert.equal(await page.locator('#family-agenda-child').inputValue(),'');
  const size=await page.locator('.family-mobile-child-option').first().evaluate(el=>getComputedStyle(el).minHeight);
  assert.ok(parseFloat(size)>=58);
 }finally{await ctx.close();}
});

for(const width of [320,390,1280]){
 test('Calendar 3.0 real styles: compact lanes and no horizontal page overflow at '+width+'px ('+engineName+')',async()=>{
  const ctx=await browser.newContext({viewport:{width,height:800},serviceWorkers:'block'});
  try{
   const page=await ctx.newPage();
   await page.goto(server.baseURL+'/',{waitUntil:'domcontentloaded'});
   const links=await page.locator('link[rel="stylesheet"]').evaluateAll(els=>els.map(el=>el.href));
   await page.setContent('<html><head><meta name="viewport" content="width=device-width,initial-scale=1">'+links.map(url=>'<link rel="stylesheet" href="'+url+'">').join('')+'</head><body class="family-dashboard-active"><main id="family-view" data-family-mobile-view="calendar" style="display:block"><section class="family-agenda"><div id="family-agenda-days" class="family-agenda-days calendar-v3-grid" data-weekend="false"></div><details id="family-agenda-undated" class="family-agenda-undated"><summary class="sk-action sk-action--disclosure" id="family-agenda-undated-summary">4 punkt uten bestemt dag · Vis</summary><div id="family-agenda-undated-list" class="family-agenda-undated-list"><article>En beskjed uten bestemt dag</article></div></details></section></main></body></html>',{waitUntil:'load'});
   await page.evaluate(async width=>{
    const {calendarV3Markup}=await import('/shared/family-calendar-v3-html.mjs');
    const days=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'].map((weekday,i)=>({weekday,date:'2026-12-0'+(i+1),title:weekday,items:[
     {kind:'homework',title:'Norsk: Les i boka',checked:true,scope:'Barn A',date:'2026-12-0'+(i+1)},
     ...(i===3?[{kind:'school',title:'En lang beskjed fra skolen med mange detaljer som ikke skal ta opp hele kalenderen.',childId:'a',scope:'Barn A'},{kind:'family',title:'Turn',time:'16:30',scope:'Barn B',childId:'b'}]:[])
    ]}));
    document.getElementById('family-agenda-days').innerHTML=calendarV3Markup({days,undated:[]},{today:'2026-12-04',profiles:[{id:'a',name:'Barn A'},{id:'b',name:'Barn B'}]}).days;
    if(width<=700)document.querySelectorAll('.calendar-v3-day').forEach((el,i)=>el.classList.toggle('family-mobile-day-hidden',i!==3));
   },width);
   const result=await page.evaluate(()=>{
    const days=[...document.querySelectorAll('.calendar-v3-day')].filter(e=>e.getBoundingClientRect().width>0);
    return {viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
     days:days.length,laneY:days.map(e=>e.querySelector('[data-calendar-lane="family"]').getBoundingClientRect().top),
     height:document.querySelector('.today .calendar-v3-open').getBoundingClientRect().height};
   });
   assert.ok(result.scroll<=result.viewport+2,JSON.stringify(result));
   if(width<=700){assert.equal(result.days,1);assert.ok(result.height>=44);}
   else{assert.equal(result.days,5);assert.ok(Math.max(...result.laneY)-Math.min(...result.laneY)<2,'Desktop lanes must align');}
   const disclosure=page.locator('#family-agenda-undated');
   const summary=page.locator('#family-agenda-undated-summary');
   const list=page.locator('#family-agenda-undated-list');
   assert.equal(await list.isVisible(),false);
   for(const opened of [false,true]){
    const geometry=await disclosure.evaluate(el=>{
     const s=el.querySelector('summary'),a=el.getBoundingClientRect(),b=s.getBoundingClientRect();
     const style=getComputedStyle(el),ss=getComputedStyle(s);
     return {open:el.open,left:b.left-a.left,right:a.right-b.right,
      border:parseFloat(style.borderLeftWidth)+parseFloat(style.borderRightWidth),
      padding:parseFloat(style.paddingLeft)+parseFloat(style.paddingRight),
      summaryBorder:parseFloat(ss.borderLeftWidth),height:b.height};
    });
    assert.equal(geometry.open,opened);
    assert.equal(geometry.border,0);
    assert.equal(geometry.padding,0);
    assert.ok(Math.abs(geometry.left)<1&&Math.abs(geometry.right)<1,JSON.stringify(geometry));
    assert.ok(geometry.summaryBorder>0&&geometry.height>=44,JSON.stringify(geometry));
    if(!opened)await summary.click();
   }
   assert.equal(await list.isVisible(),true);
   await summary.click();
   assert.equal(await list.isVisible(),false);
   await disclosure.evaluate(el=>el.hidden=true);
   assert.equal(await disclosure.isVisible(),false);
  }finally{await ctx.close();}
 });
}
