import test from 'node:test';
import assert from 'node:assert/strict';
import {frontendAssets,checkFrontendAssets} from '../scripts/qa-production-assets.mjs';
const origin='https://www.skoleuka.no';
const link=path=>'<link rel="stylesheet" href="'+path+'">';
const script=path=>'<script type="module" src="'+path+'"></script>';
const html=path=>path==='/'?link('/action-system.css?v=1')+link('/landing-first-time.css?v=2')+link('/family-calendar-v3.css')+script('/app.js?v=1'):link('/action-system.css')+`<script type="module">import(demo?'/barn/child.mjs?guardian-preview=v22':'/barn/child.mjs')</script>`;
function fixture(bad=false){
 const calls=[];
 const fetchImpl=async(input,options)=>{
  const u=new URL(input);calls.push({u,options});
  if(u.pathname==='/api/scan-plan')return {status:bad?200:401,headers:new Headers({'cache-control':bad?'public':'private, no-store'}),arrayBuffer(){throw Error('Never read private body');}};
  if(['/', '/barn/'].includes(u.pathname))return new Response(html(u.pathname),{headers:{'content-type':'text/html'}});
  return new Response('content',{status:bad&&u.pathname==='/app.js'?404:200,headers:{'content-type':u.pathname.endsWith('.css')?'text/css':'text/javascript'}});
 };
 return {calls,fetchImpl};
}
test('asset extraction preserves version query and excludes third-party resources',()=>{
 const entries=frontendAssets(link('/a.css?v=7')+script('https://external.example/app.js')+script('/app.js?v=2'),origin);
 assert.deepEqual(entries.map(x=>x.url),[origin+'/a.css?v=7',origin+'/app.js?v=2']);
});
test('public QA smoke checks real entrypoints, never posts, sends credentials or reads private body',async()=>{
 const {calls,fetchImpl}=fixture();
 const result=await checkFrontendAssets(origin,{fetchImpl});
 assert.deepEqual(result.errors,[]);
 assert.ok(result.checks.some(c=>c.path==='/app.js'&&c.bytes>0));
 assert.ok(calls.every(c=>c.options.method==='GET'&&!c.options.headers&&c.options.redirect==='manual'));
 assert.ok(calls.every(c=>c.u.origin===origin));
});
test('broken assets and permissive private API are release failures',async()=>{
 const result=await checkFrontendAssets(origin,{fetchImpl:fixture(true).fetchImpl});
 assert.ok(result.errors.some(x=>x.includes('/app.js: HTTP 404')));
 assert.ok(result.errors.some(x=>x.includes('Private scan endpoint')));
});
