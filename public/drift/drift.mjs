/** This admin-only page does not persist tokens, expose them in URLs or log data. */
import {qualityCases,exportQuality,renderQualityCases} from './quality-cases.mjs';
import {renderComparison} from './beta-comparison.mjs';
const $=id=>document.getElementById(id);
// Netlify protects non-production deploys with a same-origin login cookie.
// Keep the existing bearer-only behavior on the production domain.
const previewCredentials=/^(?:deploy-preview-\d+|[a-f0-9]{24})--ukeplanen\.netlify\.app$/i.test(location.hostname)?'same-origin':'omit';
const operationsHeaders=()=>previewCredentials==='same-origin'?{'X-Skoleuka-Ops-Token':secret}:{Authorization:'Bearer '+secret};
const words={
 ready:'Ukeplan klar',ai_ready:'AI ferdig',pdf_found:'PDF-lenke funnet',
 unpublished:'Ingen PDF funnet',grade_missing:'Trinnside mangler',
 source_error:'Feil på skolekilde',pdf_download_failed:'PDF-hentefeil',
 pdf_parse_failed:'PDF-tolkningsfeil',unreadable:'PDF uten tekst',
 ai_processing:'AI analyserer',ai_failed:'AI-analyse feilet',
 partial:'Delvis tolket'
};
let secret='',summary=null,session=0,exportUrl=null;
const time=x=>x?new Intl.DateTimeFormat('nb-NO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(x)):'–';
const text=(id,value)=>{$(id).textContent=value;};
function cell(row,value){
 const td=document.createElement('td');td.textContent=String(value??'–');row.append(td);
}
function indicator(kind){
 const chip=document.createElement('span');chip.className='chip '+kind;
 chip.textContent=kind==='attention'?'Feil':kind==='not_monitored'?'Ikke kontrollert':
  kind==='processing'?'Pågår':kind==='stale'?'Utdatert':'Kontrollert';
 return chip;
}
function renderExpedition(){
 const box=$('expedition-status');if(!box)return;box.replaceChildren();
 const info=summary?.weeklyExpedition;
 if(!info){box.textContent='Tilgjengelig i produksjon.';return;}
 const p=document.createElement('p'),row=info.row;
 p.textContent='Uke '+info.week+' / '+info.year+' · '+(!info.enabled?'AI deaktivert':info.unavailable?'Status utilgjengelig':row?row.status:'Ikke startet');box.append(p);
 if(!row)return;
 const states={unknown:'Ukjent',pending:'Venter',generating:'Pågår',generated:'Ferdig',failed:'Feilet',disabled:'Deaktivert',not_started:'Ikke startet'};
 const line=document.createElement('p');line.textContent='Fortelling: '+(states[row.text_status]||'Ukjent')+' · Illustrasjon: '+(states[row.image_status]||'Ukjent')+' · Forsøk '+row.attempt_count+'/2'+(row.year===2026&&row.week===51?' · Ekstra bildereparasjon '+(row.manual_image_retry_count??0)+'/1':'')+' · Sist oppdatert: '+time(row.updated_at);box.append(line);
 if((row.status==='generating'||row.image_status==='generating')&&row.updated_at&&Date.now()-Date.parse(row.updated_at)>15*60000){const warn=document.createElement('p');warn.textContent='Jobben kan ha stoppet. Ingen automatisk omkjøring; undersøk funksjonsloggen.';box.append(warn);}
 for(const a of [...(Array.isArray(row.attempts)?row.attempts:[]),...(row.image_repair?[row.image_repair]:[])]){
  const details=document.createElement('details'),label=document.createElement('summary');
  const calls=Array.isArray(a.calls)?a.calls:[],responses=calls.filter(e=>e.outcome==='response'),started=calls.filter(e=>e.outcome==='started');
  const known=responses.filter(e=>typeof e.estimatedUsd==='number'),usd=known.reduce((sum,e)=>sum+e.estimatedUsd,0);
  const tokenResponses=responses.filter(e=>Number.isInteger(e.inputTokens)&&Number.isInteger(e.outputTokens));
  const input=tokenResponses.reduce((sum,e)=>sum+e.inputTokens,0),output=tokenResponses.reduce((sum,e)=>sum+e.outputTokens,0);
  label.textContent='Forsøk '+a.attempt+' · '+started.length+' registrerte API-kall · '+(tokenResponses.length?input+' inn / '+output+' ut tokens':'tokenbruk ukjent')+' · '+(known.length?usd.toFixed(5)+' USD (delestimat)':'kostnad ukjent')+(a.kind==='legacy'?' · eldre kjøring uten måling':'');details.append(label);
  const pre=document.createElement('pre');pre.textContent=JSON.stringify({startedAt:a.startedAt,finishedAt:a.finishedAt,errors:a.errors,calls},null,2);details.append(pre);box.append(details);
 }
 const note=document.createElement('p');note.className='hint';note.textContent='Estimat fra rapportert API-bruk, ikke faktura. Feil, timeout og eldre forsøk kan ha ukjent kostnad.';box.append(note);
 if(!info.retry)return;
 const b=document.createElement('button'),status=document.createElement('p'),current=session;
 b.type='button';b.className='sk-action sk-action--utility';b.textContent=info.retry==='image-repair'?'Reparer illustrasjon (siste bildeforsøk)':info.retry==='image'?'Regenerer illustrasjon (ett betalt forsøk)':'Regenerer eventyr (ett betalt forsøk)';
 status.setAttribute('role','status');
 b.addEventListener('click',async()=>{
  if(!secret||current!==session||!window.confirm('Start ett ekstra betalt '+(info.retry==='image-repair'?'bildeforsøk uten å endre fortellingen':'forsøk')+' for uke '+info.week+'?'))return;
  b.disabled=true;
  try{const r=await fetch('/.netlify/functions/weekly-expedition-admin',{method:'POST',headers:{...operationsHeaders(),'Content-Type':'application/json'},body:JSON.stringify({year:info.year,week:info.week,retry:info.retry,confirmPaid:true}),cache:'no-store',credentials:previewCredentials,referrerPolicy:'no-referrer'});
   if(current!==session)return;
   status.textContent=r.status===202?'Jobben er akseptert. Oppdater driftsstatus for resultat.':'Kunne ikke starte jobben (HTTP '+r.status+'). Oppdater status.';
  }catch{if(current===session)status.textContent='Kunne ikke bekrefte oppstart. Oppdater driftsstatus før nytt forsøk.';}
 });box.append(b,status);
}
function render(){
 if(!summary)return;
 renderExpedition();
 text('last-update','Sist hentet: '+time(summary.checkedAt));
 const current=session;
 const count=renderQualityCases({target:$('quality-list'),summary,active:()=>Boolean(secret)&&current===session,request:qualityRequest});
 text('quality-list-count',count+' observerte trinn med avvik');
 text('schools-count',summary.totalSchools);
 text('grades-count',summary.observedGrades);
 text('attention-count',summary.attentionGrades);
 text('quality-count',(summary.qualityApprovedGrades??0)+' godkjent');
 text('quality-detail',(summary.qualityPartialGrades??0)+' avvik · '+(summary.qualityUnverifiedGrades??0)+' ikke kontrollert');
 if($('scan-metric')){$('scan-metric').hidden=!summary.familyScans;if(summary.familyScans){text('scan-approved-count',summary.familyScans.approved+' godkjent');text('scan-detail-count',summary.familyScans.review+' til kontroll · '+summary.familyScans.pending+' pågår · '+summary.familyScans.failed+' feilet');}}
 text('packing-attention-count',summary.packingAttentionGrades??'–');
 text('packing-unverified-count',(summary.packingUnverifiedGrades??'–')+' ikke verifisert');
 text('calendar-status','Status: '+(summary.calendar?.status||'ikke kontrollert')+
  (summary.calendar?.stale?' (foreldet)':''));
 text('calendar-verified','Sist verifisert: '+time(summary.calendar?.lastVerifiedAt));
 text('alert-info',summary.alertConfigured?
  'E-postvarsling er aktiv ved '+summary.alertsAfterConsecutiveFailures+' påfølgende feilkilder.':
  'E-postvarsling er ikke konfigurert. Sett SOURCE_ALERT_ENABLED=true, SOURCE_ALERT_EMAIL og verifisert e-postleverandør i Netlify.');
 const query=$('school-search').value.trim().toLocaleLowerCase('nb-NO');
 const target=$('school-list');target.replaceChildren();
 const schools=summary.schools.filter(s=>(s.name+' '+s.id).toLocaleLowerCase('nb-NO').includes(query))
  .sort((a,b)=>Number(b.status==='attention')-Number(a.status==='attention')||
   a.name.localeCompare(b.name,'nb-NO'));
 for(const school of schools){
  const details=document.createElement('details');details.className='school';
  const label=document.createElement('summary');
  label.classList.add('sk-action','sk-action--disclosure');
  label.append(document.createTextNode(school.name+' '));
  label.append(indicator(school.status));
  const info=document.createElement('small');
  info.textContent=school.grades.length+' kontrollerte trinn';label.append(info);details.append(label);
  if(!school.grades.length){
   const p=document.createElement('p');p.className='hint';
   p.textContent='Ingen observasjoner ennå. Legg til skolen i OPS_MONITOR_TARGETS, eller avvent bruk av ukeplanen.';
   details.append(p);
  }else{
   const scroll=document.createElement('div');scroll.className='scroll';
   const table=document.createElement('table');
   const head=document.createElement('thead'),tr=document.createElement('tr');
   for(const heading of ['Trinn','Status','Sist kontrollert','Siste vellykkede kilde','Siste PDF-funn','Sist komplett','Siste AI-ferdig','Pakkelistekontroll','AI-kvalitet','Feil på rad']){
    const th=document.createElement('th');th.textContent=heading;tr.append(th);
   }
   head.append(tr);table.append(head);
   const body=document.createElement('tbody');
   for(const grade of school.grades){
    const row=document.createElement('tr');
    for(const value of [grade.grade,(grade.stale?'Utdatert: ':'')+(words[grade.status]||grade.status),time(grade.lastCheckedAt),
     time(grade.lastSourceOkAt),time(grade.lastPdfFoundAt),time(grade.lastPlanReadyAt),time(grade.lastAIReadyAt),
     grade.packingAudit?(grade.packingAudit.status==='unverified'?'Ikke verifisert':grade.packingAudit.missing+' mangler · '+grade.packingAudit.unresolved+' uten sikker dag · '+grade.packingAudit.ambiguous+' uklare · '+grade.packingAudit.recovered+' gjenopprettet')+' · '+time(grade.packingCheckedAt):'Ikke kontrollert',grade.qualityReview?(grade.qualityReview.status==='approved'?'Godkjent'+(grade.qualityReview.repaired?' etter rettelse':''):grade.qualityReview.status==='partial'?'Delvis · '+grade.qualityReview.issues+' registrerte avvik':'Ikke kontrollert')+' · '+(grade.qualityReview.revision===1?'3.1':'3.0')+' · '+(grade.qualityReview.modelCalls||0)+' AI-kall · '+(grade.qualityReview.applied||0)+' rettelser · '+(grade.qualityReview.rejected||0)+' avvist · '+(grade.qualityReview.usage?.known?grade.qualityReview.usage.inputTokens+' inn / '+grade.qualityReview.usage.outputTokens+' ut tokens':'tokenbruk ukjent')+(grade.qualityReview.finalIssues?.length?' · '+grade.qualityReview.finalIssues.map(i=>i.category+'/'+i.type+(i.sourcePage?' s. '+i.sourcePage:'')).join(', '):'')+(grade.qualityReview.rejectedIssues?.length?' · Avvist kandidat: '+grade.qualityReview.rejectedIssues.map(i=>i.category+'/'+i.type).join(', '):''):'Ikke kontrollert',grade.consecutiveFailures||'0'])cell(row,value);
    body.append(row);
   }
   table.append(body);scroll.append(table);details.append(scroll);
  }
  target.append(details);
 }
 if(!schools.length){const p=document.createElement('p');p.textContent='Ingen skoler matcher søket.';target.append(p);}
}
async function qualityRequest(target,key,action){
 const current=session;
 const response=await fetch('/api/quality-operations'+(action?'':'?'+new URLSearchParams({...target,...(key?{key}:{})})),{method:action?'POST':'GET',headers:{...operationsHeaders(),...(action?{'Content-Type':'application/json'}:{})},...(action?{body:JSON.stringify({...target,key,...action})}:{}),cache:'no-store',credentials:previewCredentials,referrerPolicy:'no-referrer'});
 const data=await response.json();if(current!==session)throw Error('Oversikten er låst');
 if(!response.ok)throw Error(data.error||({busy:'Kontroll pågår allerede',cooldown:'Vent minst to minutter mellom kontrollforsøk',stale:'Forslaget er ikke lenger gyldig',not_needed:'Planen er allerede godkjent'}[data.state])||'Kunne ikke starte kontrollen');return data;
}
function clearExport(){
 if(exportUrl){URL.revokeObjectURL(exportUrl);exportUrl=null;}
 const link=$('quality-download');link.removeAttribute('href');link.hidden=true;
 $('quality-export-json').value='';$('quality-export-panel').hidden=true;
 text('quality-export-status','');
}
$('export-quality').addEventListener('click',()=>{
 if(!secret||!summary){text('quality-export-status','Logg inn og hent driftsstatus først.');return;}
 clearExport();
 try{
  const data=exportQuality(summary),json=JSON.stringify(data,null,2);
  // Always present the report as selectable text. Blob download is only an
  // optional enhancement; browsers may silently block synthetic downloads.
  $('quality-export-json').value=json;
  $('quality-export-panel').hidden=false;
  text('quality-export-status',data.count+' trinn med avvik er klare for eksport. Bruk lenken eller kopier JSON.');
  try{
   exportUrl=URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}));
   const link=$('quality-download');
   link.href=exportUrl;link.download='skoleuka-kvalitetsavvik-'+data.exportedAt.slice(0,10)+'.json';link.hidden=false;
   // This anchor is attached to the live document, and its URL remains
   // valid for manual retry until a new export or logout.
   link.click();
  }catch{text('quality-export-status','Nedlasting er ikke tilgjengelig. Kopier rapporten nedenfor.');}
 }catch{text('quality-export-status','Kunne ikke klargjøre rapporten. Oppdater driftsstatus og prøv igjen.');}
});
$('quality-copy').addEventListener('click',async()=>{
 const field=$('quality-export-json'),value=field.value,current=session;
 if(!secret||!value)return;
 try{await navigator.clipboard.writeText(value);if(current===session)text('quality-export-status','JSON kopiert.');}
 catch{if(current!==session)return;field.focus();field.select();text('quality-export-status','Rapporten er markert. Trykk Ctrl+C (Cmd+C på Mac) for å kopiere.');}
});
$('quality-close-export').addEventListener('click',clearExport);
window.addEventListener('pagehide',clearExport);
let comparisonRequest=0;
function clearBetaReview(){
 comparisonRequest++;
 const box=$('beta-manual-review');if(box){box.replaceChildren();box.hidden=true;}
}
async function openBetaReview(current,query){
 clearBetaReview();const seq=comparisonRequest,box=$('beta-manual-review');
 if(!box||current!==session||!secret)return;
 const active=()=>Boolean(secret)&&current===session&&seq===comparisonRequest;
 box.hidden=false;box.textContent='Henter sammenligning …';
 try{
  const response=await fetch('/.netlify/functions/ai-v7-beta?'+new URLSearchParams(query),{method:'GET',headers:operationsHeaders(),cache:'no-store',credentials:previewCredentials,referrerPolicy:'no-referrer'});
  const data=await response.json();if(!active())return;
  if(!response.ok||!data.comparison)throw Error(data.error||'Sammenligning utilgjengelig');
  renderComparison(box,data.comparison,{active});
 }catch(error){if(active())box.textContent=error.message||'Kunne ikke hente sammenligning.';}
}
function reviewButton(label,action){const b=document.createElement('button');b.type='button';b.className='secondary sk-action sk-action--utility';b.textContent=label;b.addEventListener('click',action);return b;}
async function loadBeta(current){
 const target=$('beta-comparisons');
 if(!target)return;
 clearBetaReview();target.replaceChildren();text('beta-status','Henter isolert teststatus …');
 try{
  const response=await fetch('/.netlify/functions/ai-v7-beta',{method:'GET',headers:operationsHeaders(),cache:'no-store',credentials:previewCredentials,referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Beta-status utilgjengelig');
  const data=await response.json();if(current!==session)return;
  text('beta-status',!data.preview&&!data.production?'Produksjon: dagens motor. Beta deaktivert.':data.mode==='legacy'?(data.production?'Produksjon':'Preview')+': dagens motor · betalte Beta-kall sperret.':data.mode+' · '+(data.paidAllowed?'Manuell AI-kjøring kan aktiveres via autorisert forespørsel.':'Betalte AI-kall sperret.')+' · '+data.rows.length+' testresultater.');
  if(data.preview||data.production){const demo=reviewButton('Test sammenligning med eksempeldata',()=>openBetaReview(current,{demo:1}));target.append(demo);if(!data.rows.length){const p=document.createElement('p');p.className='hint';p.textContent='Ingen reelle Beta-kandidater ennå. Eksempeldata tester grensesnittet uten AI-kall.';target.append(p);}}
  if((data.preview||data.production)&&data.sourceLibrary?.length){
   const library=document.createElement('details'),heading=document.createElement('summary'),hint=document.createElement('p');heading.textContent='Kildebibliotek · '+data.sourceLibrary.length+' originale ukeplaner';hint.className='hint';hint.textContent='Uke 50/2026. Originalene ble hash-verifisert i kildeauditen, men fasit og historiske A/C-innholdselementer er ikke lagret. Lenken kan senere endres av skolen.';library.append(heading,hint);
   for(const c of data.sourceLibrary){
    const p=document.createElement('p'),link=document.createElement('a');try{const u=new URL(c.pdf);if(u.protocol!=='https:'||u.hostname!=='www.minskole.no'||!u.pathname.toLowerCase().endsWith('.pdf'))continue;link.href=u.href;}catch{continue;}
    link.target='_blank';link.rel='noopener noreferrer';link.textContent=c.school+' · '+c.grade+'. trinn · '+c.pages+' sider';p.append(link);library.append(p);
   }target.append(library);
  }
  if(data.production&&data.pilot){const p=document.createElement('p');p.className='hint';p.textContent='Produksjonspilot: Fagerholt 3. trinn, uke 50/2026. Dagens motor vises fortsatt til alle familier. '+(data.pilot.cacheFound?'Eksisterende PDF-versjon funnet.':'Mangler tilsvarende lagret ukeplan – ingen AI-kall startes.');target.append(p);}
  if(data.paidAllowed&&data.targets?.length){
   const section=document.createElement('section'),h=document.createElement('h3');h.textContent='Godkjente skyggetester';section.append(h);
   const info=document.createElement('p');info.className='hint';info.textContent=data.production?'Én betalt tolking av Fagerholt 3. trinn, uke 50, maks to AI-kall, også på tvers av deployer. Ingen publisering.':'Maksimalt fem kildeversjoner per preview, én betalt tolking per versjon. Ingen publisering. Oppdater for å se status.';section.append(info);
   for(const t of data.targets){
    const row=document.createElement('div'),label=document.createElement('p'),status=document.createElement('p');label.textContent=t.identity.school+' · '+t.identity.grade+'. trinn · uke '+t.identity.week+' · '+({not_started:'Ikke startet',started:'Forsøk registrert',completed:'Ferdig',failed:'Feilet – ingen automatisk gjentakelse'}[t.status]||t.status);
    const start=reviewButton('Start én betalt skyggetest',async()=>{
     if(current!==session||!secret||!window.confirm('Start én betalt tolking av '+label.textContent+'? Maks '+(data.mode==='shadow-adaptive'?4:2)+' AI-kall. Ingen produksjonsendringer.'))return;
     start.disabled=true;status.textContent='Sender forespørsel …';
     try{const r=await fetch('/.netlify/functions/ai-v7-beta-background',{method:'POST',headers:{...operationsHeaders(),'Content-Type':'application/json'},body:JSON.stringify({...t.identity,confirmPaid:true}),credentials:previewCredentials,cache:'no-store',referrerPolicy:'no-referrer'});if(current!==session)return;status.textContent=r.status===202?'Forespørsel mottatt. Oppdater for å kontrollere om forsøket startet.':'Forespørselen ble ikke bekreftet ('+r.status+').';}catch{if(current===session)status.textContent='Uavklart status. Oppdater før du eventuelt prøver på nytt.';}
    });start.disabled=t.status!=='not_started';row.append(label,start,status);section.append(row);
   }target.append(section);
  }
  for(const entry of (data.rows||[])){
   const article=document.createElement('article'),heading=document.createElement('h3'),summary=document.createElement('p'),details=document.createElement('details'),label=document.createElement('summary'),pre=document.createElement('pre');
   heading.textContent=entry.identity.school+' · '+entry.identity.grade+'. trinn · uke '+entry.identity.week+'/'+entry.identity.year;
   summary.textContent='Motor '+entry.selected+' · A: '+entry.legacy.quality+' / C: '+entry.candidate.quality+' · '+entry.cost.calls+' AI-kall · '+entry.cost.estimatedUsd.toFixed(3)+' USD (estimat) · '+(entry.progress.exact?'Identiske sjekkliste-nøkler':'STOPP: endrede sjekkliste-nøkler');
   const table=document.createElement('table'),head=document.createElement('tr');for(const value of ['Kategori','A – eksisterende','C – kandidat'])cell(head,value);table.append(head);
   for(const [category,title] of Object.entries({homework:'Lekser',packing:'Pakkeliste',events:'Hendelser',notices:'Beskjeder',attendance:'Oppmøte',vocabulary:'Ord/gloser',learningGoals:'Læringsmål'})){
    const row=document.createElement('tr');cell(row,title);cell(row,entry.legacy.counts[category]);cell(row,entry.candidate.counts[category]);table.append(row);
   }
   label.textContent='Diagnostikk og nøkkelkompatibilitet';pre.textContent=JSON.stringify({dateDiagnostics:entry.dateDiagnostics,quality:entry.candidate,projection:entry.projection,progress:entry.progress,layout:entry.layout,selection:entry.selectionReason,durationMs:entry.durationMs},null,2);
   details.append(label,pre);article.append(heading,summary,table,details,reviewButton('Åpne detaljert sammenligning',()=>openBetaReview(current,{case:1,...entry.identity})));target.append(article);
  }
 }catch{if(current===session)text('beta-status','AI 7.0-teststatus utilgjengelig. Ordinær driftsoversikt påvirkes ikke.');}
}
async function load(){
 const current=session;
 const response=await fetch('/api/operations-health',{method:'GET',
  headers:operationsHeaders(),cache:'no-store',credentials:previewCredentials,
  referrerPolicy:'no-referrer'});
 if(response.status===401){
  if(previewCredentials==='same-origin'&&!response.headers.get('content-type')?.includes('application/json'))
   throw Error('Netlify-preview krever innlogging. Åpne preview-siden på nytt og logg inn med Netlify-kontoen.');
  throw Error('Feil eller manglende tilgangsnøkkel.');
 }
 if(!response.ok)throw Error('Kunne ikke hente driftsstatus ('+response.status+').');
 const data=await response.json();if(current!==session)return;clearExport();summary=data;render();await loadBeta(current);
}
$('credentials').addEventListener('submit',async event=>{
 event.preventDefault();session++;secret=$('ops-token').value;$('ops-token').value='';
 try{await load();$('login').hidden=true;$('dashboard').hidden=false;text('auth-error','');}
 catch(error){secret='';text('auth-error',error.message);}
});
$('refresh').addEventListener('click',async()=>{
 try{await load();}catch(error){text('last-update',error.message);}
});
$('school-search').addEventListener('input',render);
$('logout').addEventListener('click',()=>{
 session++;secret='';summary=null;clearExport();$('quality-list').replaceChildren();$('dashboard').hidden=true;$('login').hidden=false;
 $('school-list').replaceChildren();$('expedition-status')?.replaceChildren();$('beta-comparisons')?.replaceChildren();clearBetaReview();text('beta-status','Ikke hentet');$('ops-token').focus();
});
