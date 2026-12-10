import {DAYS} from './shared/calendar.mjs';
const MAX=3*1024*1024,MAX_FILES=4;
const base='/api/scan-plan';
const isLiveHost=()=>location.origin==='https://www.skoleuka.no'&&!location.pathname.startsWith('/support-view/');
let capability=null,checkedAt=0;
/** Scanning is a fallback only after a resolved school-week lookup. An active
 * family upload remains manageable; a missing/stale/error response is not evidence
 * that an official document is absent. */
export function shouldShowScan({enabled,plan,calendar,loading=false,error=false}={}){
 if(!enabled||loading||error||!plan||!calendar||plan.year!==calendar.year||plan.week!==calendar.week)return false;
 if(plan.pdf)return false;
 if(plan.sourceType==='family-upload')return plan.guardianApproved===true;
 return ['unpublished','unavailable'].includes(plan.status)&&plan.aiStatus!=='processing';
}
export async function scanCapability(){
 if(!isLiveHost())return false;
 if(capability!==null&&Date.now()-checkedAt<60000)return capability;
 try{const r=await fetch(base+'?action=capability',{cache:'no-store'});const d=r.ok?await r.json():{};capability=d.enabled===true;checkedAt=Date.now();return capability;}catch{return false;}
}
function endpoint(p,calendar,action,extra={}){
 return base+'?'+new URLSearchParams({action,childId:p.id,year:String(calendar.year),week:String(calendar.week),...extra});
}
async function request(cloud,p,calendar,action,{body,extra={},signal,binary=false}={}){
 await cloud.client.ensureSession();
 const headers={Authorization:'Bearer '+cloud.client.session.access_token,Accept:binary?'*/*':'application/json'};
 if(body!==undefined&&!(body instanceof FormData))headers['Content-Type']='application/json';
 const r=await fetch(endpoint(p,calendar,action,extra),{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body),cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});
 if(!r.ok){const error=await r.json().catch(()=>null);throw Error(error?.error||'Ukeplanskanning er midlertidig utilgjengelig.');}
 return binary?r.blob():r.json();
}
export async function readFamilyScan(cloud,p,cal){
 if(!cloud?.familyId||!p?.id||!await scanCapability())return null;
 const data=await request(cloud,p,cal,'read');
 const plan=data.plan;
 if(!plan)return null;
 if(plan.sourceType!=='family-upload'||!plan.guardianApproved||plan.schoolId!==p.school||plan.grade!==p.grade||plan.year!==cal.year||plan.week!==cal.week)throw Error('Ugyldig opplastet ukeplan.');
 return plan;
}
function e(tag,txt,cls){
 const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;
}
function button(label,onClick,cls='scan-secondary'){
 const b=e('button',label,cls+' sk-action');b.type='button';b.addEventListener('click',onClick);return b;
}
const labeled=(label,input)=>{const wrap=e('label',undefined,'scan-field');wrap.append(e('span',label),input);return wrap;};
const field=(value,{multiline=false,options,placeholder='',onChange}={})=>{
 const input=e(options?'select':multiline?'textarea':'input');
 if(options)for(const [v,l] of options){const o=e('option',l);o.value=v;input.append(o);}
 else{input.placeholder=placeholder;if(multiline){input.rows=2;input.maxLength=1200;}else input.maxLength=500;}
 input.value=value??'';input.addEventListener('input',()=>onChange?.(input.value));return input;
};
const days=[['','Ikke angitt'],...DAYS.map(d=>[d,d])];
function imageFromFile(file){
 return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Bildet kunne ikke åpnes. Velg JPG, PNG eller et bilde fra kameraet.'));};img.src=url;
 });
}
/** Canvas re-encoding drops camera metadata and keeps small text readable. */
export async function prepareScanFile(file){
 if(!file||file.size>20*1024*1024)throw Error('Velg en fil på maks 20 MB før komprimering.');
 if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
  if(file.size>MAX)throw Error('PDF-en er for stor. Maks 3 MB.');
  return new File([file],'ukeplan.pdf',{type:'application/pdf'});
 }
 const img=await imageFromFile(file);
 if(img.naturalWidth<200||img.naturalHeight<200)throw Error('Bildet er for lite til at teksten kan leses.');
 const canvas=e('canvas'),scale=Math.min(1,2000/Math.max(img.naturalWidth,img.naturalHeight));
 canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
 const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
 let blob;
 for(const quality of [.88,.78,.65]){
  blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
  if(blob&&blob.size<=MAX/MAX_FILES)break;
 }
 if(!blob||blob.size>MAX)throw Error('Bildet kunne ikke komprimeres.');
 return new File([blob],'ukeplan.jpg',{type:'image/jpeg'});
}
function editor(plan){
 const root=e('div',undefined,'scan-editor');
 const section=(title,rows,fields,{make=()=>({}),open=true}={})=>{
  const details=e('details',undefined,'scan-review-section');details.open=open;
  const heading=e('summary',title+' ('+rows.length+')');details.append(heading);
  const list=e('div',undefined,'scan-review-rows');
  const paint=()=>{
   heading.textContent=title+' ('+rows.length+')';list.replaceChildren();
   rows.forEach((row,i)=>{
    const group=e('div',undefined,'scan-review-row');
    for(const [key,label,opts] of fields){
     if(key==='repeatDays'){
      const check=e('fieldset');check.append(e('legend','Gjentas'));
      for(const d of DAYS){const input=e('input');input.type='checkbox';input.checked=(row.repeatDays||[]).includes(d);input.addEventListener('change',()=>{const set=new Set(row.repeatDays||[]);input.checked?set.add(d):set.delete(d);row.repeatDays=[...set];});check.append(labeled(d,input));}
      group.append(check);continue;
     }
     group.append(labeled(label,field(row[key],{...opts,onChange:v=>{row[key]=v;}})));
    }
    group.append(button('Fjern punkt',()=>{rows.splice(i,1);paint();},'scan-text'));list.append(group);
   });
  };
  paint();details.append(list,button('+ Legg til punkt',()=>{rows.push(make());paint();}));root.append(details);
 };
 const textRows=[['text','Tekst',{multiline:true}],['group','Gruppe (valgfritt)',{}]];
 const gearRows=[['label','Utstyr',{}],['note','Merknad',{}],['group','Gruppe (valgfritt)',{}]];
 section('Lekser',plan.homework,[['subject','Fag',{}],['text','Lekse',{multiline:true}],['dueDay','Frist',{options:days}],['repeatDays','Gjentas',{}],['group','Gruppe (valgfritt)',{}]]);
 section('Viktige beskjeder',plan.notices,textRows);
 section('Utstyr hver dag',plan.everyday,gearRows);
 for(const d of DAYS){
  const details=e('details',undefined,'scan-review-day');details.append(e('summary',d));details.open=plan.days[d].events.length+plan.days[d].bring.length+plan.dayNotes[d].length>0;
  const dayRoot=e('div');
  const closed=e('input');closed.type='checkbox';closed.checked=plan.days[d].closed===true;closed.addEventListener('change',()=>{plan.days[d].closed=closed.checked;});dayRoot.append(labeled('Ingen skole denne dagen (må stå i planen)',closed));
  const before=root.childElementCount;
  section('Dagsprogram',plan.days[d].events,[['title','Aktivitet',{}],['time','Klokkeslett',{}],['group','Gruppe (valgfritt)',{}]]);
  section('Pakkeliste',plan.days[d].bring,gearRows);
  section('Beskjeder',plan.dayNotes[d],textRows);
  while(root.childElementCount>before)dayRoot.append(root.children[before]);
  details.append(dayRoot);root.append(details);
 }
 section('Oppmøte',plan.attendance,[['day','Ukedag',{options:days}],['group','Gruppe',{}],['time','Tid',{}],['text','Beskjed',{multiline:true}]],{open:false});
 section('Læringsmål',plan.learningGoals,textRows,{open:false});
 section('Gloser og øveord',plan.vocabulary,[['category','Kategori',{}],['text','Ord / oversettelser',{multiline:true}],['group','Gruppe (valgfritt)',{}]],{open:false});
 section('Ekstra innhold',plan.specialContent,[['title','Tittel',{}],['description','Beskrivelse',{multiline:true}],['group','Gruppe (valgfritt)',{}]],{open:false});
 root.append(labeled('Ukas tema',field(plan.weekTheme,{onChange:v=>plan.weekTheme=v})),labeled('Frivillig oppdrag',field(plan.optionalMission,{multiline:true,onChange:v=>plan.optionalMission=v})),labeled('Fag denne uka (ett per linje)',field(plan.subjects.join('\n'),{multiline:true,onChange:v=>plan.subjects=v.split('\n').map(s=>s.trim()).filter(Boolean)})));
 return root;
}
export function initScanPlanUI({getCloud,onChanged=()=>{}}){
 let dialog=null,selected=null,sequence=0,controller=null,timer=null,urls=[],files=[],busy=false,polling=false,refreshing=false,observedId=null,lastCheckedAt=null;
 const current=()=>selected&&dialog?.open&&getCloud()?.familyId===selected.cloud.familyId&&getCloud()?.client===selected.cloud.client&&getCloud()?.client?.session?.user?.id===selected.actor;
 const revokeURLs=()=>{for(const u of urls)URL.revokeObjectURL(u);urls=[];};
 function close(){
  if(polling&&selected&&observedId){const s=selected,id=observedId,until=Date.now()+4*60000;const same=()=>getCloud()?.familyId===s.cloud.familyId&&getCloud()?.client===s.cloud.client&&getCloud()?.client?.session?.user?.id===s.actor;const check=async()=>{if(!same()||Date.now()>until)return;try{const result=await request(s.cloud,s.profile,s.cal,'list',{signal:AbortSignal.timeout(10000)});if(!same())return;const row=result.versions?.find(v=>v.id===id);if(row?.status==='approved'){onChanged(s.profile,s.cal);return;}if(!row||!['uploading','processing','analyzing'].includes(row.status)&&!(row.status==='review'&&row.draft?.autoPendingUntil>Date.now()))return;}catch{}setTimeout(check,5000);};setTimeout(check,5000);}
  observedId=null;lastCheckedAt=null;sequence++;clearTimeout(timer);controller?.abort();controller=null;revokeURLs();selected=null;files=[];busy=false;polling=false;refreshing=false;
  if(dialog){const old=dialog;dialog=null;if(old.open)old.close();old.remove();}
 }
 const status=(msg,error=false)=>{const box=dialog?.querySelector('[data-scan-status]');if(box){box.textContent=msg||'';box.dataset.error=String(error);}};
 async function original(row,index,host){
  const s=selected,n=sequence;
  try{
   const blob=await request(s.cloud,s.profile,s.cal,'original',{extra:{id:row.id,index:String(index)},signal:controller.signal,binary:true});
   if(!current()||n!==sequence||!host.isConnected)return;
   const u=URL.createObjectURL(blob);urls.push(u);
   if(blob.type==='image/jpeg'){const img=e('img');img.alt='Original ukeplan, side '+(index+1);img.src=u;host.append(img);}
   const a=e('a','Åpne / last ned original '+(index+1),'scan-text');a.href=u;a.download='ukeplan-'+(index+1)+(blob.type==='application/pdf'?'.pdf':'.jpg');host.append(a);
  }catch(error){if(current()&&n===sequence)status(error.message,true);}
 }
 function updateStatusButton(){
  const b=dialog?.querySelector('[data-scan-check]');
  if(b){b.disabled=refreshing;b.textContent=refreshing?'Sjekker status …':'Sjekk status nå';b.setAttribute('aria-busy',String(refreshing));}
 }
 async function refresh(manual=false){
  if(!current()||refreshing)return;
  clearTimeout(timer);refreshing=true;updateStatusButton();
  if(manual)status('Sjekker status …');
  const s=selected,n=sequence,parent=controller.signal,attempt=new AbortController();
  const abort=()=>attempt.abort();
  parent.addEventListener('abort',abort,{once:true});
  const timeout=setTimeout(abort,12000);
  try{
   const result=await request(s.cloud,s.profile,s.cal,'list',{signal:attempt.signal});
   if(!current()||n!==sequence)return;
   lastCheckedAt=Date.now();
   status('');paint(result.versions||[]);
   if(manual&&polling)status('Status sjekket. AI arbeider fortsatt – resultatet vises automatisk.');
  }catch(error){if(current()&&n===sequence){status(polling?'Midlertidig problem med status. Vi prøver igjen automatisk.':attempt.signal.aborted?'Statuskontrollen tok for lang tid. Prøv igjen.':error.message,true);if(polling)timer=setTimeout(refresh,5000);else {const host=dialog.querySelector('[data-scan-content]');if(!host.querySelector('[data-scan-retry]')){const retry=button('Hent status på nytt',()=>void refresh(true));retry.dataset.scanRetry='';host.append(retry);}}}}
  finally{clearTimeout(timeout);parent.removeEventListener('abort',abort);if(n===sequence){refreshing=false;updateStatusButton();}}
 }
 async function compareOfficial(approved,host){
  const s=selected,n=sequence;
  if(!current())return;
  let box=host.querySelector('.scan-comparison');if(!box){box=e('div',undefined,'scan-comparison');host.append(box);}
  box.textContent='Kontrollerer skolens digitale plan …';
  try{
   const {school,grade}=s.profile,cal=s.cal;
   const query=new URLSearchParams({school,grade,...(cal.upcoming?{nextWeek:'1'}:{})});
   const r=await fetch('/api/plan?'+query,{cache:'no-store',signal:controller.signal});
   if(!r.ok)throw Error('Skolens kilde kunne ikke hentes.');
   const p=await r.json();if(!current()||n!==sequence||!host.isConnected)return;
   if(p.year!==cal.year||p.week!==cal.week||!p.pdf||!['ok','partial'].includes(p.status)||p.aiStatus==='processing'||p.aiStatus==='failed'){box.textContent='Ingen ferdig digital ukeplan for denne uken. Den opplastede planen beholdes.';return;}
   box.replaceChildren(e('strong','Skolens digitale ukeplan er tilgjengelig'));
   const counts=x=>[(x.homework||[]).length,(x.notices||[]).length,Object.values(x.days||{}).reduce((n,d)=>n+(d.bring||[]).length,0)+(x.everyday||[]).length].join(' / ');
   box.append(e('p','Lekser / beskjeder / pakkepunkter: opplastet '+counts(approved.plan||{})+' · skolen '+counts(p)+'. Tallene er bare en oversikt; kontroller innholdet før bytte.'));
   try{const url=new URL(p.pdf);if(url.protocol==='https:'){const a=e('a','Se skolens original-PDF','scan-text');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';box.append(a);}}catch{}
  }catch(error){if(current()&&n===sequence)box.textContent=error.message;}
 }
 function updatePending(box,row){
  const stage=row.status==='uploading'?'Lagrer ukeplanen …':row.status==='processing'?'Ukeplanen er mottatt – venter på AI-tolking …':row.status==='review'?'AI-tolkingen er ferdig – publiserer ukeplanen …':'AI tolker ukeplanen …';
  box.querySelector('[data-scan-stage]').textContent=stage;
  box.querySelector('[data-scan-checked]').textContent=lastCheckedAt?'Sist sjekket kl. '+new Date(lastCheckedAt).toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'Venter på første statuskontroll …';
  updateStatusButton();
 }
 function paint(versions){
  clearTimeout(timer);
  const host=dialog.querySelector('[data-scan-content]');
  const pending=versions.find(x=>['uploading','processing','analyzing'].includes(x.status)||x.status==='review'&&x.draft?.autoPendingUntil>Date.now()),approved=versions.find(x=>x.status==='approved'),review=versions.find(x=>x.status==='review'&&(!approved||x.version>approved.version));
  const previous=host.querySelector('[data-scan-pending]');
  if(pending&&previous?.dataset.scanPending===pending.id&&previous.dataset.approvedId===(approved?.id||'')){
   observedId=pending.id;polling=true;updatePending(previous,pending);timer=setTimeout(refresh,4000);return;
  }
  revokeURLs();host.replaceChildren();
  if(pending)observedId=pending.id;
  if(approved&&observedId===approved.id&&!pending){observedId=null;onChanged(selected.profile,selected.cal);status('Ukeplanen er nå publisert og tilgjengelig for familien.');}
  polling=Boolean(pending);
  if(approved){const b=e('section',undefined,'scan-approved');b.append(e('strong',(approved.plan?.publicationMode==='automatic'?'Automatisk publisert ukeplan':'Godkjent ukeplan')+' · versjon '+approved.version),e('p','Denne planen vises for familiens barn på samme skole og trinn, inntil dere velger skolens digitale plan igjen.'));
   b.append(button('Rediger ukeplan',()=>{if(b.querySelector('.scan-edit-panel'))return;const panel=e('section',undefined,'scan-edit-panel');const plan=structuredClone(approved.plan);panel.append(editor(plan),button('Lagre endringer',()=>void edit(approved,plan),'scan-primary'),button('Avbryt',()=>panel.remove()));b.append(panel);}),button('Se originalen',()=>{const originals=e('div',undefined,'scan-originals');b.append(originals);approved.files.forEach((_,i)=>void original(approved,i,originals));}),button('Sammenlign med skolens plan',()=>void compareOfficial(approved,b)),button('Bruk skolens digitale plan',()=>void remove(approved)));host.append(b);}
  if(pending){const box=e('section',undefined,'scan-pending');box.dataset.scanPending=pending.id;box.dataset.approvedId=approved?.id||'';const stage=e('strong');stage.dataset.scanStage='';const checked=e('p',undefined,'scan-last-checked');checked.dataset.scanChecked='';const check=button('Sjekk status nå',()=>void refresh(true));check.dataset.scanCheck='';box.append(stage,e('p','Ukeplanen publiseres automatisk når tolkingen er klar, med mindre AI finner avvik. Du kan lukke vinduet imens.'),checked,check);host.append(box);updatePending(box,pending);timer=setTimeout(refresh,4000);return;}
  if(review?.draft?.plan){
   const box=e('section',undefined,'scan-review');box.append(e('h3','Ukeplanen trenger en rask kontroll'),e('p','AI fant usikkerhet, eller planen ble lastet opp før automatisk publisering ble innført. Se over eventuelle varsler. Du kan korrigere opplysninger før du bruker planen.'));
   for(const w of review.draft.warnings||[])box.append(e('p',w,'scan-warning'));
   const originals=e('div',undefined,'scan-originals');
   review.files.forEach((_,i)=>originals.append(button('Vis original '+(i+1),()=>void original(review,i,originals))));
   const plan=structuredClone(review.draft.plan);
   const details=e('details',undefined,'scan-review-section');details.append(e('summary','Se eller korriger alle opplysninger'),editor(plan));box.append(originals,details);
   const confirm=e('input');confirm.type='checkbox';
   const publish=button('Godkjenn og bruk ukeplan',()=>void approve(review,plan,confirm.checked),'scan-primary');publish.disabled=true;
   confirm.addEventListener('change',()=>{publish.disabled=!confirm.checked;});
   box.append(labeled('Jeg har kontrollert originalen, valgt uke, trinn og grupper, og bekrefter at planen gjelder familien.',confirm),publish,button('Forkast utkast',()=>void remove(review)));
   host.append(box);return;
  }
  if(versions[0]?.status==='failed')host.append(e('p','Forrige dokument kunne ikke tolkes. Prøv et skarpere bilde eller en annen PDF.','scan-warning'));
  const box=e('section',undefined,'scan-upload');box.append(e('h3',approved?'Ny versjon':'Legg inn ukeplanen'),e('p','Ta tydelige bilder av hele arket, uten elevnavn eller andre private opplysninger. Dokumentet sendes til AI-tolking (OpenAI). Ukeplanen publiseres automatisk for familien når AI-tolkingen er klar og kvalitetskontrollen er bestått. Ved avvik ber vi om en kontroll. Originalfilen slettes etter 30 dager.'));
  const camera=e('input');camera.type='file';camera.accept='image/*';camera.setAttribute('capture','environment');camera.hidden=true;
  const picker=e('input');picker.type='file';picker.accept='image/*,application/pdf';picker.multiple=true;picker.hidden=true;
  const list=e('div',undefined,'scan-file-list');
  const upload=button('Tolk ukeplan med AI',()=>void send(),'scan-primary scan-submit');
  let thumbnails=[];
  const repaint=()=>{for(const u of thumbnails){URL.revokeObjectURL(u);urls=urls.filter(x=>x!==u);}thumbnails=[];list.replaceChildren();files.forEach((f,i)=>{const row=e('div',undefined,'scan-file');if(f.type==='image/jpeg'){const u=URL.createObjectURL(f);urls.push(u);thumbnails.push(u);const img=e('img',undefined,'scan-file-thumb');img.src=u;img.alt='Valgt bilde '+(i+1);row.append(img);}row.append(e('span',(f.type==='application/pdf'?'PDF':'Bilde '+(i+1))+' · '+Math.round(f.size/1024)+' kB'),button('Fjern',()=>{if(!busy){files.splice(i,1);repaint();}},'scan-text'));list.append(row);});upload.disabled=busy||versions.length>=4||!files.length||files.reduce((n,f)=>n+f.size,0)>MAX;};
  const add=async input=>{
   if(busy||!input.files.length)return;
   const n=sequence;busy=true;repaint();status('Klargjør dokument …');
   try{
    if(input.files.length>MAX_FILES)throw Error('Velg maksimalt fire bilder.');
    const prepared=await Promise.all([...input.files].map(prepareScanFile));
    if(!current()||n!==sequence)return;
    const next=[...files,...prepared];
    if(next.length>MAX_FILES||next.some(f=>f.type==='application/pdf')&&next.length>1)throw Error('Velg én PDF eller maksimalt fire bilder.');
    if(next.reduce((n,f)=>n+f.size,0)>MAX)throw Error('Dokumentene kan være maks 3 MB til sammen.');
    files=next;status('Dokumentet er klart. Trykk på «Tolk ukeplan med AI» for å fortsette.');
   }catch(error){if(current()&&n===sequence)status(error.message,true);}
   finally{if(n===sequence){busy=false;input.value='';repaint();if(files.length)upload.scrollIntoView({block:'nearest',behavior:'auto'});}}
  };
  camera.addEventListener('change',()=>void add(camera));picker.addEventListener('change',()=>void add(picker));
  const actions=e('div',undefined,'scan-upload-actions');actions.append(button('📷 Ta bilde',()=>{if(!busy)camera.click();},'scan-secondary'),button('Velg bilde eller PDF',()=>{if(!busy)picker.click();}));
  box.append(camera,picker,actions,list,upload);
  host.append(box);repaint();
  if(versions.length>=4){upload.disabled=true;host.append(e('p','Maks fire versjoner denne skoleuken. Kontakt support hvis du trenger flere.','scan-warning'));}
 }
 async function send(){
  if(!current()||busy||!files.length)return;
  const s=selected,n=sequence,form=new FormData();form.append('autoPublish','true');for(const f of files)form.append('file',f,f.name);
  busy=true;status('Laster opp og starter AI-tolking …');dialog.querySelectorAll('button').forEach(b=>{if(!b.hasAttribute('data-scan-close'))b.disabled=true;});
  try{const result=await request(s.cloud,s.profile,s.cal,'upload',{body:form,signal:controller.signal});if(current()&&n===sequence){files=[];busy=false;polling=true;observedId=result.version?.id||null;status('Dokumentet er mottatt. Henter status …');if(result.version&&['uploading','processing','analyzing'].includes(result.version.status))paint([result.version]);await refresh();}}
  catch(error){if(current()&&n===sequence){busy=false;await refresh();status(error.message,true);}}
  finally{if(n===sequence)busy=false;}
 }
 async function approve(row,plan,confirmed){
  if(!current()||busy||!confirmed)return;
  const s=selected,n=sequence;busy=true;status('Godkjenner ukeplan …');
  try{await request(s.cloud,s.profile,s.cal,'approve',{body:{id:row.id,plan,confirmed:true},signal:controller.signal});if(current()&&n===sequence){close();onChanged(s.profile,s.cal);}}
  catch(error){if(current()&&n===sequence)status(error.message,true);}
  finally{if(n===sequence)busy=false;}
 }
 async function edit(row,plan){
  if(!current()||busy)return;
  const s=selected,n=sequence;busy=true;status('Lagrer endringer …');
  try{await request(s.cloud,s.profile,s.cal,'edit',{body:{id:row.id,updatedAt:row.updatedAt,plan},signal:controller.signal});if(current()&&n===sequence){busy=false;onChanged(s.profile,s.cal);await refresh();status('Endringene er lagret.');}}
  catch(error){if(current()&&n===sequence)status(error.message,true);}
  finally{if(n===sequence)busy=false;}
 }
 async function remove(row){
  if(!current()||busy||!window.confirm(row.status==='approved'?'Bytte tilbake til skolens digitale plan? Opptjente belønninger beholdes.':'Forkaste dette dokumentet?'))return;
  const s=selected,n=sequence;busy=true;
  try{await request(s.cloud,s.profile,s.cal,'revoke',{body:{id:row.id},signal:controller.signal});if(current()&&n===sequence){busy=false;status('');onChanged(s.profile,s.cal);await refresh();}}
  catch(error){if(current()&&n===sequence)status(error.message,true);}
  finally{if(n===sequence)busy=false;}
 }
 async function open(profile,cal){
  const cloud=getCloud();
  if(!cloud?.familyId||!profile||!await scanCapability()||getCloud()?.client!==cloud.client||getCloud()?.familyId!==cloud.familyId)return;
  close();controller=new AbortController();selected={cloud,profile,cal,actor:cloud.client.session?.user?.id};
  dialog=e('dialog',undefined,'scan-dialog');dialog.setAttribute('aria-label','Skann ukeplan');
  const head=e('header',undefined,'scan-heading'),copy=e('div');copy.append(e('h2','Skann ukeplan'),e('p',profile.name+' · '+profile.grade+'. trinn · uke '+cal.week+' / '+cal.year));
  const x=button('Lukk',close,'scan-text');x.setAttribute('data-scan-close','');head.append(copy,x);
  const message=e('p',undefined,'scan-status');message.setAttribute('role','status');message.dataset.scanStatus='';
  const content=e('div',undefined,'scan-content');content.dataset.scanContent='';
  dialog.append(head,message,content);dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  document.body.append(dialog);dialog.showModal();status('Henter ukeplaner …');await refresh();if(current()&&message.textContent==='Henter ukeplaner …')status('');
 }
 return {open,close};
}
