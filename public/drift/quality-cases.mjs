const labels={grade_missing:'Trinnside mangler',source_error:'Feil på skolekilde',pdf_download_failed:'PDF-henting feilet',pdf_parse_failed:'PDF-tolking feilet',unreadable:'PDF uten tekst',ai_failed:'AI-tolking feilet',partial:'Delvis tolket',homework:'Lekser',vocabulary:'Gloser',packing:'Pakkeliste',events:'Dagsprogram',attendance:'Oppmøte',notices:'Beskjeder',learning_goals:'Læringsmål',other:'Annet',missing:'Mangler',unsupported:'Uten kilde',wrong_day:'Feil dag',wrong_group:'Feil gruppe',wrong_requirement:'Feil krav',duplicate:'Duplikat',incomplete:'Ufullstendig',unresolved:'Uten sikker dag',ambiguous:'Tvetydig',remaining_issues:'Gjenværende avvik',review_failed:'Kontroll kunne ikke fullføres',source_unverified:'Kilde ikke fullt verifisert',legacy:'Eldre rapport',passed:'Godkjent'};
export const label=x=>labels[x]||x||'Ukjent';
export function qualityCases(summary){
 return (summary?.schools||[]).flatMap(s=>(s.grades||[]).filter(g=>g.qualityReview?.status==='partial'||g.packingAudit?.status==='attention'||g.status==='partial'||g.status==='ai_failed'||['grade_missing','source_error','pdf_download_failed','pdf_parse_failed','unreadable'].includes(g.status)).map(g=>({school:s.id,schoolName:s.name,grade:g.grade,year:g.year,week:g.week,status:g.status,stale:g.stale===true,lastCheckedAt:g.lastCheckedAt,qualityReview:g.qualityReview||null,packingAudit:g.packingAudit||null}))).sort((a,b)=>Number(a.stale)-Number(b.stale)||b.year-a.year||b.week-a.week||a.schoolName.localeCompare(b.schoolName,'nb-NO')||a.grade.localeCompare(b.grade,'nb-NO'));
}
export const exportQuality=summary=>({schemaVersion:1,exportedAt:new Date().toISOString(),checkedAt:summary?.checkedAt||null,scope:'Latest observed school/grade records; not all historical PDFs',count:qualityCases(summary).length,cases:qualityCases(summary)});
export async function exportQualityDetails(summary,request,active=()=>true){
 const report=exportQuality(summary);
 const rows=report.cases.slice(0,500);
 for(let i=0;i<rows.length;i+=3){
  if(!active())throw Error('Export cancelled');
  await Promise.all(rows.slice(i,i+3).map(async c=>{
   try{
    const data=await request({school:c.school,grade:c.grade,year:c.year,week:c.week},null);
    if(!active())return;
    if(!data.selected){c.detailState=data.versions?.length>1?'ambiguous_pdf_version':'no_cached_version';return;}
    const x=data.selected;
    c.detailState=x.details?'available':'legacy_or_stale_details';
    c.pdf=x.pdf;
    c.currentQuality=x.quality;
    c.sourceAudit=x.sourceAudit||null;
    c.observed=Array.isArray(x.observed)?x.observed.map(({category,text,day})=>({category,text,day})):[];
    c.details=x.details?{checkedAt:x.details.checkedAt,initial:x.details.initial,final:x.details.final,rejected:x.details.rejected,repairDecisions:x.details.repairDecisions||[],repairTruncated:x.details.repairTruncated||0}:null;
    if(x.proposal)c.proposal={changes:x.proposal.changes,quality:x.proposal.quality,safePartial:x.proposal.safePartial};
   }catch{c.detailState='read_failed';}
  }));
 }
 return {...report,schemaVersion:2,detailScope:'Authenticated stored source excerpts and AI assessments only; no new model calls. Ambiguous or unavailable sources are identified.'};
}
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const add=(target,tag,text,cls)=>{const node=el(tag,text,cls);target.append(node);return node;};
const time=x=>x?new Intl.DateTimeFormat('nb-NO',{dateStyle:'short',timeStyle:'short'}).format(new Date(x)):'–';
function renderIssues(target,items,title){
 if(!items?.length)return;
 add(target,'h4',title);
 for(const i of items){
  const row=add(target,'div',null,'quality-issue');
  add(row,'strong',label(i.category)+' · '+label(i.type)+(i.sourcePage?' · Side '+i.sourcePage:''));
  if(i.sourceQuote&&i.quoteVerified)add(row,'p','Original-PDF (verifisert tekst): '+i.sourceQuote);
  if(i.detail)add(row,'p','AI-vurdering (må vurderes): '+i.detail);
 }
}
const jobLabels={queued:'Kontroll i kø',running:'Kontroll pågår',approved:'Godkjent',partial:'Avvik gjenstår',proposal:'Rettelse klar til godkjenning',failed:'Kontroll feilet',expired:'Kontroll utløpt'};
const errors={pdf_changed:'PDF-en er endret siden cache ble lagret. Åpne gjeldende ukeplan først.',pdf_unavailable:'Original-PDF kunne ikke hentes.',stale_plan:'Ukeplanen er endret. Hent status på nytt.',stale_proposal:'Rettelsen er utløpt eller ikke lenger gyldig.',review_failed:'Kontrollen kunne ikke fullføres.',dispatch_failed:'Kunne ikke starte kontrollen.'};
export function renderQualityCases({target,summary,request,active=()=>true,onChange=()=>{}}){
 target.replaceChildren();
 const cases=qualityCases(summary);
 for(const c of cases){
  const wrapper=add(target,'details',null,'quality-case');
  const head=add(wrapper,'summary',null,'sk-action sk-action--disclosure');
  add(head,'strong',c.schoolName+' · '+c.grade+'. trinn · Uke '+c.week+' / '+c.year);
  add(head,'span',c.stale?'Utdatert':label(c.qualityReview?.reason||c.status),'chip attention');
  const body=add(wrapper,'div',null,'quality-case-body');
  if(c.packingAudit?.status==='attention')add(body,'p','Pakkeliste: '+c.packingAudit.missing+' mangler, '+c.packingAudit.unresolved+' uten sikker dag, '+c.packingAudit.ambiguous+' uklare.');
  renderIssues(body,c.qualityReview?.finalIssues,'Registrerte avvik');
  if(!c.qualityReview?.finalIssues?.length)add(body,'p','Ingen detaljerte AI-avvik er tilgjengelige i denne rapporten.','hint');
  const detail=add(body,'div',null,'quality-case-detail');
  const params={school:c.school,grade:c.grade,year:c.year,week:c.week};
  let selected=null,busy=false;
  async function load(key=selected){
   if(busy||!active())return;
   busy=true;detail.replaceChildren();add(detail,'p','Henter PDF-versjoner …');
   try{
    const data=await request(params,key);
    if(!active()||!wrapper.isConnected)return;
    detail.replaceChildren();
    if(!data.versions.length){add(detail,'p','Ingen matchende AI-cache for denne skoleuken. Åpne ukeplanen først.');return;}
    if(data.versions.length>1){
     const sel=add(detail,'select');sel.setAttribute('aria-label','Velg eksakt PDF-versjon');
     const blank=add(sel,'option','Velg PDF-versjon');blank.value='';
     for(const v of data.versions){const opt=add(sel,'option',time(v.createdAt)+' · '+v.pdf.split('/').at(-1));opt.value=v.id;}
     sel.value=data.selected?.id||'';sel.addEventListener('change',()=>{if(sel.value)load(sel.value);});
    }
    if(!data.selected)return;
    const x=data.selected;selected=x.id;
    const link=add(detail,'a','Åpne original-PDF');link.href=x.pdf;link.target='_blank';link.rel='noopener noreferrer';
    if(x.sourceAudit?.status==='attention')add(detail,'p','Praktisk kildekontroll: '+(x.sourceAudit.missing||0)+' mangler, '+(x.sourceAudit.unsupported||0)+' uten kilde.');
    if(x.observed?.length){add(detail,'h4','Nåværende tolkning · aktuelle kategorier');for(const item of x.observed)add(detail,'p',label(item.category)+(item.day?' · '+item.day:'')+': '+item.text);}
    if(x.details){renderIssues(detail,x.details.final,'Avvik i beholdt plan');renderIssues(detail,x.details.rejected,'Avvik i avvist kandidat');if(x.details.repairDecisions?.length){add(detail,'h4','Reparasjonsdiagnostikk');for(const d of x.details.repairDecisions)add(detail,'p',label(d.category)+' · '+label(d.type)+' · '+d.reason+(d.sourcePage?' · side '+d.sourcePage:''));if(x.details.repairTruncated)add(detail,'p',x.details.repairTruncated+' avvik utenfor reparasjonsgrensen.','hint');}}
    else add(detail,'p','Detaljer fra eldre kontroll er ikke lagret. En ny kontroll kan gi konkrete kildeutdrag.','hint');
    add(detail,'p','Gjeldende kvalitetsstatus: '+(x.quality.status==='approved'?'Godkjent':x.quality.status==='partial'?label(x.quality.reason):'Ikke kontrollert'));
    if(x.job){add(detail,'p',jobLabels[x.job.state]||x.job.state);if(x.job.error)add(detail,'p',errors[x.job.error]||'Kontroll feilet.','error');}
    const controls=add(detail,'div',null,'quality-controls');
    const refresh=add(controls,'button','Oppdater kontrollstatus','secondary');refresh.type='button';refresh.onclick=()=>load(selected);
    const working=['queued','running'].includes(x.job?.state);
    const action=async(act,proposalId)=>{
     if(busy)return;
     busy=true;
     try{await request(params,selected,{action:act,proposalId});busy=false;await load(selected);onChange();}
     catch(e){add(detail,'p',e.message,'error');}finally{busy=false;}
    };
    if(x.proposal){
     add(detail,'h4','Kildeverifisert forslag · må godkjennes');
     for(const v of x.proposal.changes)add(detail,'p',(v.operation==='remove'?'Før / fjernes: ':'Etter / legges til: ')+label(v.category)+(v.day?' · '+v.day:'')+': '+v.text);
     if(x.proposal.safePartial)add(detail,'p','Kontrollen viser en avgrenset forbedring, men det gjenstår avvik. Advarselen beholdes.','hint');
     if(x.proposal.changes.some(v=>v.operation==='remove'&&['homework','packing'].includes(v.category)))add(detail,'p','Endrede lekser eller pakkelistedager kan få ny avkrysningsnøkkel. Eksisterende progresjon slettes ikke, men en rettet oppgave kan måtte krysses av på nytt.','hint');
     renderIssues(detail,x.proposal.details?.initial,'Grunnlag for foreslått rettelse');
     const approve=add(controls,'button','Godkjenn rettelse');approve.type='button';approve.disabled=!data.writable||working;approve.onclick=()=>{if(confirm('Godkjenn de viste rettelsene? Original-PDF og cacheversjon kontrolleres på nytt. Endrede avkrysningsnøkler kan kreve ny avkryssing.'))action('approve',x.proposal.id);};
    }
    if(x.quality.status!=='approved'){
     const review=add(controls,'button','Kjør kvalitetskontroll på nytt');review.type='button';review.disabled=!data.writable||working;review.onclick=()=>action('review');
    }
    if(!data.writable)add(detail,'p','Deploy Preview er skrivebeskyttet. Kjør kontroll i produksjon.','hint');
   }catch(e){if(active()&&wrapper.isConnected){detail.replaceChildren();add(detail,'p',e.message,'error');const retry=add(detail,'button','Prøv igjen','secondary');retry.onclick=()=>load(selected);}}
   finally{busy=false;}
  }
  wrapper.addEventListener('toggle',()=>{if(wrapper.open&&!detail.childNodes.length)load();});
 }
 if(!cases.length)add(target,'p','Ingen observerte kvalitetsavvik. Dette er ikke en garanti for ukontrollerte skoler.','hint');
 return cases.length;
}
