/** A disposable guardian snapshot; no child capability or parent JWT enters the frame. */
export function initGuardianPreview({getCloud,getCalendar}){
 let dialog=null,frame=null,snapshot=null,controller=null,previous=null,owner=null;
 const close=()=>{
  controller?.abort();controller=null;frame?.remove();frame=null;snapshot=null;owner=null;
  if(dialog){const old=dialog;dialog=null;if(old.open)old.close();old.remove();}
  if(previous?.isConnected)previous.focus({preventScroll:true});previous=null;
 };
 function mount(){
  if(!dialog?.open||!snapshot)return;
  frame?.remove();frame=document.createElement('iframe');
  frame.title='Demomodus – barneappen';frame.referrerPolicy='no-referrer';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
  frame.src='/barn/?demo=1';
  dialog.querySelector('[data-preview-frame]').replaceChildren(frame);
 }
 window.addEventListener('message',event=>{
  if(!dialog?.open||event.origin!==location.origin||event.source!==frame?.contentWindow||
     event.data?.type!=='skoleuka:guardian-demo-ready'||!snapshot||getCloud()?.familyId!==owner)return;
  frame.contentWindow.postMessage({type:'skoleuka:guardian-demo-snapshot',snapshot},location.origin);
 });
 async function open(profile){
  const cloud=getCloud();
  if(!cloud?.familyId||!cloud.client?.isSignedIn()||!profile?.id)return;
  close();previous=document.activeElement;owner=cloud.familyId;
  const request=controller=new AbortController();
  const current=()=>controller===request&&dialog?.open&&getCloud()?.familyId===owner;
  dialog=document.createElement('dialog');dialog.className='guardian-preview-dialog';
  dialog.setAttribute('aria-labelledby','guardian-preview-heading');
  dialog.innerHTML='<div class="guardian-preview-banner"><div class="guardian-preview-copy"><h2 id="guardian-preview-heading">Demomodus</h2>'+
   '<p data-preview-description></p></div><div class="guardian-preview-actions">'+
   '<button type="button" class="sk-action sk-action--utility" data-preview-reset disabled>Nullstill demo</button>'+
   '<button type="button" class="sk-action sk-action--navigate" data-preview-close>Avslutt demo</button></div></div>'+
   '<p role="status" data-preview-status>Henter en kopi av ukeplanen og progresjonen …</p>'+
   '<div class="guardian-preview-frame" data-preview-frame></div>';
  dialog.querySelector('[data-preview-description]').textContent='Du tester som '+profile.name+
   '. Ingen endringer lagres på barnets profil.';
  dialog.querySelector('[data-preview-close]').addEventListener('click',close);
  dialog.querySelector('[data-preview-reset]').addEventListener('click',mount);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-preview-close]').focus();
  try{
   await cloud.client.ensureSession();if(!current())return;
   const cal=getCalendar(),query=new URLSearchParams({action:'guardian-preview',childId:profile.id,
    year:String(cal.year),week:String(cal.week),room:'1'});
   const read=()=>fetch('/api/child-access?'+query,{method:'GET',headers:{
    Accept:'application/json',Authorization:'Bearer '+cloud.client.session.access_token},
    cache:'no-store',referrerPolicy:'no-referrer',signal:request.signal});
   let response=await read();
   if(response.status===401&&current()){
    await cloud.client.refreshSession(true);if(!current())return;response=await read();
   }
   if(!current())return;
   if(!response.ok)throw Error(response.status===401||response.status===403?
    'Du har ikke tilgang. Logg inn på nytt og prøv igjen.':'Kunne ikke hente demodata. Prøv igjen.');
   const data=await response.json();if(!current())return;
   if(data?.child?.id!==profile.id||data.year!==cal.year||data.week!==cal.week||
     !Array.isArray(data.progress)||!Array.isArray(data.packing))throw Error('Ugyldig demodata.');
   snapshot=data;dialog.querySelector('[data-preview-status]').hidden=true;
   dialog.querySelector('[data-preview-reset]').disabled=false;mount();
  }catch(error){if(current())dialog.querySelector('[data-preview-status]').textContent=error.message||'Kunne ikke åpne demoen.';}
 }
 return {open,close};
}
