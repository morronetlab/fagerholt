/** Manual adjudication of an immutable comparison, kept only in this view.
 * All school/AI strings rendered as text, never as HTML. */
export const categoryLabels={homework:'Lekser',packing:'Pakkeliste',events:'Hendelser',attendance:'Oppmøte',dayNotes:'Dagsbeskjeder',notices:'Beskjeder',vocabulary:'Ord og gloser',learningGoals:'Læringsmål',subjects:'Fag',weekTheme:'Ukas tema',specialContent:'Spesialinnhold',optionalMission:'Frivillig oppdrag'};
const statuses={same:'Identisk innhold',legacy_only:'Kun i dagens motor',candidate_only:'Kun i Beta'};
const sourceLabels={regional_text:'Regionalt kildebelegg',page_text_only:'Kilde på siden, region usikker',visual_unverified:'Visuelt belegg ikke verifisert',possible_provenance:'Mulig kildeutdrag – sjekk sammenheng',review_claim:'AI-kontrollens kildehenvisning',unverified:'Ikke verifisert'};
export const decisions={pending:'Ikke vurdert',legacy:'A er riktig',candidate:'C er riktig',both:'Begge riktige',neither:'Ingen riktige',uncertain:'Usikker'};
export function filteredRows(c,category='all',differences=true){
 return c.rows.filter(r=>(category==='all'||r.category===category)&&(!differences||r.status!=='same'));
}
export function reviewExport(c,judgments,missing,now=new Date()){
 const entries=c.rows.flatMap(r=>{const j=judgments[r.id];return j&&((j.decision&&j.decision!=='pending')||j.note?.trim())?[{rowId:r.id,category:r.category,status:r.status,decision:j.decision||'pending',note:j.note||'',legacy:r.legacy,candidate:r.candidate}]:[];});
 return {version:1,comparisonId:c.id,identity:c.identity,demo:c.demo,sourceUrl:c.sourceUrl,exportedAt:now.toISOString(),publicationAllowed:false,manualReference:false,reviewed:entries.filter(x=>x.decision!=='pending').length,totalRows:c.rows.length,judgments:entries,missingInBoth:missing.filter(x=>x.text.trim()).map(x=>({...x,text:x.text.trim()})),limitation:'Manuelle merknader, ikke fullstendig verifisert fasit. Ingen endring av motor eller brukerdata.'};
}
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function button(label,action,cls='secondary'){const b=el('button',label,cls+' sk-action sk-action--utility');b.type='button';b.addEventListener('click',action);return b;}
function select(options,value){const n=el('select');for(const [k,v] of Object.entries(options)){const o=el('option',v);o.value=k;n.append(o);}n.value=value;return n;}
function sourceLink(url,page){
 if(!url)return null;
 try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||!u.pathname.toLowerCase().endsWith('.pdf'))return null;if(page)u.hash='page='+page;const a=el('a',page?'Åpne original · side '+page:'Åpne original PDF');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return null;}
}
function sourceBlock(sources,url){
 const box=el('div',undefined,'beta-sources');
 if(!sources?.length){box.append(el('p','Ingen sikkert tilknyttet kildehenvisning. Kontroller originalen.','hint'));return box;}
 for(const s of sources){const d=el('div',undefined,'beta-source');d.append(el('small','Side '+s.page+' · '+(sourceLabels[s.status]||s.status)),el('blockquote',s.quote));const link=sourceLink(url,s.page);if(link)d.append(link);box.append(d);}return box;
}
function side(title,item,url){
 const x=el('div',undefined,'beta-side');x.append(el('h4',title));
 if(!item){x.append(el('p','Ikke funnet som identisk element i denne motoren.','hint'));return x;}
 const meta=[item.subject,item.day,item.group,item.time,item.repeatDays?.length?'Gjentas: '+item.repeatDays.join(', '):null,item.prepareBy?'Klargjøres: '+item.prepareBy:null,item.scope==='everyday'?'Hver dag':null].filter(Boolean);
 if(meta.length)x.append(el('small',meta.join(' · '),'hint'));
 x.append(el('p',item.text));if(item.note)x.append(el('p',item.note,'hint'));x.append(sourceBlock(item.sources,url));return x;
}
export function renderComparison(target,c,{active=()=>true}={}){
 if(!active())return;
 target.replaceChildren();
 const judgments=Object.create(null),missing=[];
 let category='all',differences=true;
 const top=el('div',undefined,'beta-review-head');
 top.append(el('h3',c.demo?'Demonstrasjon – oppdiktet ukeplan':c.identity.school+' · '+c.identity.grade+'. trinn · uke '+c.identity.week+'/'+c.identity.year),el('p',c.demo?'Eksempeldata, ikke ekte tolking eller verifisert fasit. Ingen AI-kall.':'To lagrede kandidater fra samme PDF-versjon. Identisk betyr eksakt normalisert innhold, ikke at det er korrekt. Ulik formulering kan være like riktig.','hint'));
 const link=sourceLink(c.sourceUrl);if(link)top.append(link,el('p','SHA-256 ved kjøring: '+c.identity.hash+'. Skolen kan senere ha endret filen.','hint beta-hash'));
 const totals=el('table',undefined,'beta-counts'),tr=el('tr');for(const t of ['Kategori','A','C','Kun A','Kun C'])tr.append(el('th',t));totals.append(tr);
 for(const v of c.categories){const r=el('tr');for(const value of [categoryLabels[v.category]||v.category,v.legacy,v.candidate,v.legacyOnly,v.candidateOnly])r.append(el('td',String(value)));totals.append(r);}top.append(totals);target.append(top);
 const controls=el('div',undefined,'beta-filters'),categoryLabel=el('label','Kategori'),filter=select({all:'Alle kategorier',...categoryLabels},'all');filter.setAttribute('aria-label','Kategori');categoryLabel.append(filter);
 const diffLabel=el('label','Vis bare forskjeller'),check=el('input');check.type='checkbox';check.checked=true;diffLabel.prepend(check);controls.append(categoryLabel,diffLabel);
 const progress=el('p',undefined,'hint'),rows=el('div');target.append(controls,progress,rows);
 function count(){const n=Object.values(judgments).filter(x=>x.decision&&x.decision!=='pending').length;progress.textContent=n+' av '+c.rows.length+' elementer vurdert. Dette er ikke en fullstendig fasit.';}
 function renderRows(){
  rows.replaceChildren();const visible=filteredRows(c,category,differences);
  if(!visible.length)rows.append(el('p','Ingen elementer med dette filteret.','hint'));
  for(const r of visible){
   const card=el('article',undefined,'beta-difference'),heading=el('div',undefined,'beta-difference-heading');heading.append(el('strong',categoryLabels[r.category]||r.category),el('span',statuses[r.status]||r.status,'chip '+(r.status==='same'?'':'attention')));card.append(heading);
   const columns=el('div',undefined,'beta-two');columns.append(side('A · Dagens motor',r.legacy,c.sourceUrl),side('C · Beta',r.candidate,c.sourceUrl));card.append(columns);
   const current=judgments[r.id]||{decision:'pending',note:''},label=el('label','Din vurdering'),decision=select(decisions,current.decision),noteLabel=el('label','Merknad (valgfritt)'),note=el('textarea');note.rows=2;note.maxLength=600;note.value=current.note;
   const update=()=>{if(!active())return;judgments[r.id]={decision:decision.value,note:note.value};count();};
   decision.setAttribute('aria-label','Din vurdering');note.setAttribute('aria-label','Merknad (valgfritt)');decision.addEventListener('change',update);note.addEventListener('input',update);label.append(decision);noteLabel.append(note);card.append(label,noteLabel);rows.append(card);
  }count();
 }
 filter.addEventListener('change',()=>{category=filter.value;renderRows();});check.addEventListener('change',()=>{differences=check.checked;renderRows();});renderRows();
 const issues=el('details',undefined,'beta-extra');issues.append(el('summary','AI-kontrollfunn ('+c.issues.length+') og karantene ('+c.quarantine.length+')'));
 for(const x of c.issues){const item=el('article',undefined,'beta-difference');item.append(el('strong',(categoryLabels[x.category]||x.category)+' · '+x.type),el('p',x.detail),sourceBlock(x.sources,c.sourceUrl));issues.append(item);}
 for(const x of c.quarantine){const item=el('article',undefined,'beta-difference');item.append(el('strong',(categoryLabels[x.category]||x.category)+' · forkastet'),el('p',x.text),el('p',[x.day,x.date,x.group,...x.reasons].filter(Boolean).join(' · '),'hint'),sourceBlock(x.sources,c.sourceUrl));issues.append(item);}
 if(c.coverage?.length){const d=el('details'),table=el('table'),header=el('tr');for(const k of ['Side','Kategori','AI-status'])header.append(el('th',k));table.append(header);for(const k of c.coverage){const tr=el('tr');for(const v of [k.page,categoryLabels[k.category]||k.category,k.state])tr.append(el('td',String(v)));table.append(tr);}d.append(el('summary','Dekningskontroll per side og kategori'),table);issues.append(d);}
 target.append(issues);
 const missingBox=el('div',undefined,'beta-extra'),missingCategory=select(categoryLabels,'homework'),page=el('input'),quote=el('textarea'),missingList=el('div'),msg=el('p',undefined,'hint');page.type='number';page.min=1;page.max=16;page.placeholder='Side (valgfritt)';quote.placeholder='Hva mangler i begge motorer? Siter originalen om mulig.';quote.maxLength=1000;quote.rows=3;
 const redrawMissing=()=>{missingList.replaceChildren();missing.forEach((m,i)=>{const p=el('div',undefined,'beta-missing');p.append(el('p',(categoryLabels[m.category]||m.category)+(m.page?' · side '+m.page:'')+': '+m.text),button('Fjern',()=>{missing.splice(i,1);redrawMissing();}));missingList.append(p);});};
 missingBox.append(el('h4','Innhold som mangler i begge motorer'),missingCategory,page,quote,button('Legg til observasjon',()=>{if(!active()||!quote.value.trim())return;const n=Number(page.value);if(page.value&&(!Number.isInteger(n)||n<1||n>16)){msg.textContent='Oppgi en side mellom 1 og 16.';return;}missing.push({category:missingCategory.value,page:page.value?n:null,text:quote.value.trim()});quote.value='';page.value='';msg.textContent='Observasjon lagt til.';redrawMissing();}),msg,missingList);target.append(missingBox);
 const exportStatus=el('p',undefined,'hint');
 const exportButton=button('Last ned manuell vurdering (JSON)',()=>{if(!active())return;const data=reviewExport(c,judgments,missing),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=el('a');a.href=url;a.download='ai-v7-'+(c.demo?'demo':c.identity.school+'-'+c.identity.week)+'-vurdering.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);exportStatus.textContent='Rapport eksportert. Ingen endringer lagret på serveren.';});
 target.append(el('p','Vurderingene finnes bare i denne visningen. Eksporter før du bytter ukeplan, oppdaterer siden eller logger ut.','hint'),exportButton,exportStatus);
}
