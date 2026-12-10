import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html');
const jsApp=read('public/app.js');
const css=read('public/landing-first-time.css');
const welcome=html.slice(html.indexOf('<section id="welcome-view"'),html.indexOf('<section id="family-view"'));
test('Landing offers exactly two primary destinations, with child app as guidance',()=>{
 assert.ok(welcome.length>0);
 assert.equal((welcome.match(/<article class="welcome-choice /g)||[]).length,2);
 assert.match(welcome,/id="landing-create-family"[^>]+>Kom i gang/);
 assert.match(welcome,/id="landing-open-plan"[^>]+>Velg skole/);
 assert.match(welcome,/inviterer barnet med QR-kode fra Min familie/);
 assert.doesNotMatch(welcome,/href="\/barn\/"/);
 assert.ok(!welcome.includes('welcome-child-choice'),'Child app is not a third registration path');
 assert.ok(!welcome.includes('welcome-points'),'No duplicate feature badges');
});
test('Public landing does not promote local-only families or an unpaired child app',()=>{
 assert.doesNotMatch(welcome,/landing-other-options|landing-local-family|welcome-alternatives|welcome-child-link/);
 assert.doesNotMatch(jsApp,/\$\('landing-(?:other-options|local-family)'\)/);
});
test('Navigation is hidden and inert ONLY while the actual welcome screen is visible',()=>{
 assert.match(jsApp,/document\.body\.classList\.toggle\('public-landing-active',welcome\)/);
 assert.match(jsApp,/primaryNav\.hidden=welcome/);
 assert.match(jsApp,/primaryNav\.inert=welcome/);
 assert.match(css,/body\.public-landing-active \.primary-nav/);
 assert.match(css,/@media\(max-width:700px\)/);
 const styles=[...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map(m=>new URL(m[1],'https://fixture.invalid').pathname);
 assert.ok(styles.includes('/action-system.css'),'Action system CSS must be loaded');
 assert.equal(styles.at(-1),'/landing-first-time.css','Landing CSS must be loaded last');
 assert.ok(styles.indexOf('/landing-first-time.css')>styles.indexOf('/action-system.css'),'Landing CSS must follow action CSS');
});
test('All original action ids and QR/back-end integrations remain intact',()=>{
 for(const id of ['nav-home','nav-plan','family-toggle','account-button',
  'landing-create-family','landing-open-plan',
  'welcome-week-number','account-request-form','account-verify-form']){
  assert.ok(html.includes('id="'+id+'"'),id);
 }
 for(const binding of ["$('landing-create-family').addEventListener",
  "$('landing-open-plan').addEventListener"]){
  assert.ok(jsApp.includes(binding),binding);
 }
});
