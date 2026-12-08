/** Load the exact production app modules only after receiving a support copy.
 * Standalone navigation never loads either app or reads the real session. */
import {snapshotFetch,memoryStorage,fakeSession} from './snapshot-transport.mjs';
const kind=location.pathname.includes('/child/')?'child':'guardian';
const parentOrigin=location.origin,nonce=new URL(location.href).searchParams.get('view');
let started=false,serial=0;
const pending=new Map();
function fail(message){document.body.replaceChildren(Object.assign(document.createElement('p'),{textContent:message}));}
function publicRead(path){
 return new Promise(resolve=>{
  const id=++serial;
  const timer=setTimeout(()=>{pending.delete(id);resolve(new Response('{}',{status:503}));},15000);
  pending.set(id,{resolve,timer});
  parent.postMessage({type:'skoleuka:support-public-read',id,path},parentOrigin);
 });
}
window.addEventListener('message',async event=>{
 if(event.source!==parent||event.origin!==parentOrigin)return;
 if(event.data?.type==='skoleuka:support-public-result'){
  const request=pending.get(event.data.id);if(!request)return;
  clearTimeout(request.timer);pending.delete(event.data.id);
  request.resolve(new Response(JSON.stringify(event.data.body??{}),{status:event.data.status,headers:{'Content-Type':'application/json'}}));return;
 }
 if(started||event.data?.type!=='skoleuka:support-view-data'||event.data.nonce!==nonce)return;
 started=true;
 try{
  const v=event.data.view;if(!v?.family?.id||!Array.isArray(v.children)||!Array.isArray(v.plans))throw Error('invalid snapshot');
  const local=memoryStorage(),session=memoryStorage();
  Object.defineProperty(window,'localStorage',{value:local,configurable:false});
  Object.defineProperty(window,'sessionStorage',{value:session,configurable:false});
  if(window.localStorage!==local||window.sessionStorage!==session)throw Error('storage isolation');
  const transport=snapshotFetch(v,{origin:location.origin,publicRead});
  Object.defineProperty(window,'fetch',{value:transport,configurable:false,writable:false});
  // All real HTTP requests from the frame are additionally blocked by CSP.
  // No forms/popups/top-level navigation, and never start the normal app at
  // a different route where storage isolation would no longer apply.
  document.addEventListener('submit',e=>e.preventDefault(),true);
  document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a&&!a.getAttribute('href')?.startsWith('#'))e.preventDefault();},true);
  window.open=()=>null;
  if(kind==='guardian'){
   local.setItem('ukeplanen.cloud.session.v1',JSON.stringify(fakeSession()));
   session.setItem('skoleuka.last-primary-view.v1','family');
   await import('/mobile-keyboard.mjs');
   await import('/app.js');
   await import('/family-overview-child-picker.mjs');
  }else{
   if(new URL(location.href).searchParams.get('demo')!=='1')throw Error('child snapshot mode required');
   await import('/mobile-keyboard.mjs');
   await import('/barn/child.mjs?support-view=v1');
  }
 }catch{fail('Supportvisningen kunne ikke åpnes sikkert. Lukk visningen og prøv igjen.');}
});
if(parent===window||!nonce||!/^[a-f0-9-]{36}$/i.test(nonce))fail('Åpne denne visningen fra brukeradministrasjonen.');
else parent.postMessage({type:'skoleuka:support-view-ready',kind,nonce},parentOrigin);
