import {siteConfig} from './site-config.mjs';
import {initFamilyUI} from './family-ui.mjs?v=20261210-31';
import {shouldShowScan} from './scan-plan-ui.mjs?v=20261210-3';
import {initSchoolWeather} from './shared/school-weather-ui.mjs';
import {childSetupInfo} from './shared/child-setup-state.mjs';
import {initAccountUI} from './account-ui.mjs';
import {SESSION_KEY} from './shared/cloud-account.mjs';
import {childProgressKey,groupApplies} from './shared/family-core.mjs';
import {smartDayChoice} from './shared/smart-day.mjs';
import {initWordQuiz,renderWordQuiz,quizItems} from './shared/word-quiz.mjs';
import {openHomeworkHelper,initHomeworkHelper} from './homework-helper.mjs';
import {initIssueReporter} from './report-issue.mjs';
import {needsHomeworkHelp} from './shared/homework-help-eligibility.mjs';
import {familyWeekCalendar,schoolCalendar,dayDate,DAYS} from './shared/calendar.mjs';
import {schoolSelectionKey,validSchool,gradeSelectionKey,validGrade,progressKey} from './shared/selection.mjs';
import {planFeedback} from './shared/plan-feedback.mjs';
import {normalizeVisualRegion,adjustableVisualRegion,visualCropGeometry,fullPageGeometry} from './shared/visual-region.mjs';
import {homeworkProgress,groupColorClass,vocabularyForProfile} from './shared/group-scope.mjs';
import {expandHomework,repeatDayLabel} from './shared/homework-view.mjs';
import {homeworkDisplayGroups} from './shared/homework-card-groups.mjs';
import {contentCategoryLabel} from './shared/content-categories.mjs';
import {dueDayLabel,packingText} from './shared/plan-display.mjs';
import {uniqueDayEvents,groupSimultaneousEvents,notesWithImportantEvents,isVaccineNotice,noDayScheduleMessage} from './shared/day-view.mjs';
import {estimateAiSeconds,estimatedPercent} from './shared/ai-estimate.mjs';
// This module is served from public/. Calendar and selection modules are mirrored in public/shared/.
const $ = id=>document.getElementById(id);
const safe=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const {brand,features}=siteConfig;
let familyUI=null;
let accountUI=null;
let planSchoolWeather=null;
// Only the visible section changes; existing school, child and progress storage keys stay intact.
let primaryView="welcome";
let guestPicker=null,guestPickerSequence=0;
let navigationReady=false,restoringRoute=false;
const NAV_KEY='skoleukaRouteV1';
const LAST_VIEW_KEY='skoleuka.last-primary-view.v1';
const LAST_ROUTE_KEY='skoleuka.last-route.v1';
function savedRoute(){
 const fromHistory=history.state;
 if(fromHistory?.[NAV_KEY]===true)return fromHistory;
 try{
  const stored=JSON.parse(sessionStorage.getItem(LAST_ROUTE_KEY)||'null');
  if(stored?.[NAV_KEY]===true)return stored;
 }catch{}
 return null;
}
// SPA route changes begin at the top, but opening/closing the account modal
// preserves the exact previous scroll position.
function scrollNewViewToTop(){
 const top=()=>window.scrollTo({top:0,left:0,behavior:'instant'});
 top();
 requestAnimationFrame(top);
}
function navigationSnapshot(){
 return {[NAV_KEY]:true,view:familyUI?.isActive()?'family':primaryView,
  school:state.school?.id||null,grade:state.grade||null,profileId:state.profileId||null,
  upcoming:viewingNextWeek,year:calendar.year,week:calendar.week,day:state.day};
}
function recordNavigation(mode='push'){
 if(!navigationReady||restoringRoute)return;
 const snapshot={...navigationSnapshot(),explicit:true},previous=history.state;
 try{
  sessionStorage.setItem(LAST_VIEW_KEY,snapshot.view);
  sessionStorage.setItem(LAST_ROUTE_KEY,JSON.stringify(snapshot));
 }catch{}
 if(previous?.[NAV_KEY]&&JSON.stringify(previous)===JSON.stringify(snapshot))return;
 try{history[mode==='replace'?'replaceState':'pushState'](snapshot,'',location.href);}
 catch(error){console.warn('Kunne ikke lagre app-navigasjonen',error?.message);}
}

let calendar=schoolCalendar(new Date(),siteConfig.school.timezone);
let actualCalendar=calendar;
let viewingNextWeek=false;
let dayWasSelected=false;
const currentChoice=()=>smartDayChoice(new Date(),siteConfig.school.timezone);
const storageRead=(key)=>{try{return localStorage.getItem(key);}catch{return null;}};
const storageWrite=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
const storageDrop=(key)=>{try{localStorage.removeItem(key);}catch{}};
const state={profileId:null,school:null,grade:null,availableGrades:null,gradeError:null,day:calendar.weekday,plan:null,loading:false,weather:null,weatherError:null,planError:null,requestId:0,aiPolls:0,aiTimer:null,statusChecking:false,analysisStartedAt:null,analysisTicker:null,specialKey:null,specialRenderId:0,expandedSpecial:new Set(),specialAdjustments:new Map()};
const weekDayDate=day=>dayDate(calendar.year,calendar.week,day);
const titleDay=day=>new Date(`${weekDayDate(day)}T12:00:00Z`).toLocaleDateString('nb-NO',{timeZone:'UTC',day:'numeric',month:'short'});
const progress=(section,day='all')=>state.profileId?childProgressKey({id:state.profileId,school:state.school.id,grade:state.grade},calendar.year,calendar.week,section,day):progressKey(state.school.id,state.grade,calendar.year,calendar.week,section,day);
function isChecked(section,index,day='all'){
  if(section==='homework'&&state.profileId&&familyUI?.isCloudProfile(state.profileId)){
   const task=expandHomework(state.plan?.homework||[])[index];
   return task?familyUI.isHomeworkChecked(state.profileId,task):false;
  }
  if(section==='bag'&&state.profileId&&familyUI?.isCloudProfile(state.profileId)){
   const profile=familyUI.profileById(state.profileId);
   const item=getBag().filter(x=>groupApplies(x,profile))[index];
   return item?familyUI.isPackingChecked(profile.id,item,day):false;
  }
  try{return Boolean(JSON.parse(storageRead(progress(section,day))||'{}')[index]);}catch{return false;}
}
function setChecked(section,index,day,checked){
  if(section==='homework'&&state.profileId&&familyUI?.isCloudProfile(state.profileId)){
   const task=expandHomework(state.plan?.homework||[])[index];
   if(!task)return;
   void familyUI.updateHomework(state.profileId,task,checked).then(()=>renderContent())
    .catch(error=>{renderContent();window.alert('Kunne ikke lagre leksen: '+error.message);});
   renderContent();
   return;
  }
  if(section==='bag'&&state.profileId&&familyUI?.isCloudProfile(state.profileId)){
   const profile=familyUI.profileById(state.profileId);
   const item=getBag().filter(x=>groupApplies(x,profile))[index];
   if(!item)return;
   void familyUI.updatePacking(profile.id,item,day,checked).then(()=>renderContent())
    .catch(error=>{renderContent();window.alert('Kunne ikke lagre pakkestatus: '+error.message);});
   renderContent();
   return;
  }
  const key=progress(section,day);
  let data={};try{data=JSON.parse(storageRead(key)||'{}')||{};}catch{}
  data[index]=checked;storageWrite(key,JSON.stringify(data));renderContent();
}
function badge(status){
  return ({loading:'Henter ukeplan …',ok:'Ukeplan hentet',partial:'Delvis tolket PDF',unreadable:'PDF kunne ikke tolkes',unpublished:'Ikke publisert ennå',unavailable:'Finner ikke trinnside',error:'Ukeplan utilgjengelig'})[status]||'Ukeplan';
}
function getBag(){
  const p=state.plan;if(!p||p.days?.[DAYS[state.day]]?.closed)return [];
  const raw=[...(p.everyday||[]),...(p.days?.[DAYS[state.day]]?.bring||[])].filter(x=>x&&typeof x.label==='string');
  return [...new Map(raw.map(x=>[(x.label+'::'+(x.group||'')).toLocaleLowerCase('nb-NO'),x])).values()];
}
function renderSchoolChoices(query=''){
  const normalize=t=>String(t||'').toLocaleLowerCase('nb-NO').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ø/g,'o').replace(/æ/g,'ae');
  const term=normalize(query.trim());
  const list=Object.values(siteConfig.schools).filter(s=>normalize(s.name).includes(term))
    .sort((a,b)=>a.name.localeCompare(b.name,'nb-NO'));
  $('school-match-count').textContent=`${list.length} skoler`;
  $('school-choices').innerHTML=list.length?list.map(s=>`<button class="school-choice sk-action sk-action--choice" type="button" data-school="${safe(s.id)}"><span>${safe(s.name)}${s.kind==='combined'?'<br><small class="school-type">1.–10. skole</small>':''}</span><span class="school-chevron" aria-hidden="true">→</span></button>`).join(''):
    '<p class="school-empty">Fant ingen skoler. Prøv et annet søk.</p>';
}
function renderGradeChoices(selection=state){
  const grades=selection.availableGrades||[];
  $('grade-loading-message').textContent=selection.gradeError||(!selection.availableGrades?'Henter klassetrinn fra skolen …':!grades.length?'Ingen publiserte trinnsider funnet. Sjekk skolens nettside.':'Velg barnets klassetrinn eller gruppe.');
  $('grade-choices').innerHTML=grades.map(g=>`<button type="button" class="grade sk-action sk-action--choice" data-grade="${safe(g.code)}"><strong>${safe(g.code)}</strong><span>${g.code.length>1?'gruppe':'trinn'}</span></button>`).join('');
  $('grade-missing').hidden=!selection.availableGrades||grades.length>0;
  if(selection.school)$('grade-school-link').href=selection.school.homepage;
}
function renderChildAppSetup(){
 const panel=$('plan-child-app-setup');
 const profile=state.profileId?familyUI?.profileById(state.profileId):null;
 const eligible=Boolean(profile&&familyUI?.isCloudProfile(profile.id));
 const info=eligible?childSetupInfo(familyUI.childAppStatus(profile.id)):null;
 panel.hidden=!eligible||info.complete;
 if(!eligible||info.complete)return;
 $('plan-child-app-setup-title').textContent='Legg Skoleuka på telefonen til '+profile.name;
 $('plan-child-app-setup-description').textContent=info.description;
 $('plan-child-app-setup-status').textContent=info.label;
 $('plan-child-app-qr').textContent=info.action||'Vis QR-kode';
}
function renderGuardianToolbar(profile){
 const active=Boolean(profile);
 $('guardian-plan-toolbar').hidden=!active;
 renderGuardianScanAction(profile);
 $('guardian-plan-summary').hidden=!active;
 if(!active)return;
 const children=familyUI.profilesForNavigation();
 $('guardian-plan-profiles').innerHTML=children.map(child=>
  '<button class="sk-action sk-action--choice" type="button" data-guardian-profile="'+safe(child.id)+'" aria-pressed="'+
  String(child.id===profile.id)+'" aria-label="Vis ukeplanen til '+safe(child.name)+'">'+
  safe(child.name)+'</button>').join('');
 $('guardian-plan-week').textContent='Uke '+calendar.week;
}
function renderGuardianScanAction(profile){
 const button=$('guardian-scan-plan');
 button.hidden=!profile||!shouldShowScan({enabled:familyUI?.scanAvailable(),plan:state.plan,calendar,loading:state.loading,error:state.planError});
 button.textContent=state.plan?.sourceType==='family-upload'?'📷 Opplastet ukeplan':'📷 Skann ukeplan';
}
function renderGuardianSummary(){
 const profile=state.profileId?familyUI?.profileById(state.profileId):null;
 renderGuardianScanAction(profile);
 if(!profile||familyUI?.isActive())return;
 $('guardian-plan-day-title').textContent=DAYS[state.day]+' '+titleDay(state.day);
 $('guardian-plan-day-subtitle').textContent=(state.school?.name||'Skole')+
  ' · '+state.grade+'. trinn'+(profile.group?' · '+profile.group:' · Gruppe ikke valgt');
 if(state.loading||!state.plan||state.plan.aiStatus==='processing'||
  !['ok','partial'].includes(state.plan.status)){
  $('guardian-plan-homework-state').textContent='Henter ukeplan …';
  $('guardian-plan-packing-state').textContent='Lekser og utstyr vises når ukeplanen er klar.';
  return;
 }
 const all=expandHomework(state.plan.homework||[]);
 const homework=all.map((task,index)=>({task,index})).filter(x=>groupApplies(x.task,profile));
 // The summary is headed by a selected weekday. Count only that day's
 // source-dated assignments; undated-only plans keep their existing total.
 const dated=homework.some(({task})=>Boolean(task.repeatDay||task.dueDay));
 const shown=dated?homework.filter(({task})=>
   (task.repeatDay||task.dueDay)===DAYS[state.day]):homework;
 const completed=shown.filter(x=>isChecked('homework',x.index)).length;
 $('guardian-plan-homework-state').textContent=shown.length?
  completed+' av '+shown.length+(dated?' lekser i dag':' lekser ferdig'):
  'Ingen lekser i dag';
 const bag=getBag().filter(item=>groupApplies(item,profile));
 const packed=bag.filter((_,index)=>isChecked('bag',index,DAYS[state.day])).length;
 $('guardian-plan-packing-state').textContent=bag.length?
  packed+' av '+bag.length+' ting pakket for '+DAYS[state.day].toLowerCase()+
  '.':'Ingen ekstra utstyr oppgitt for denne dagen.';
}
function renderShell(){
  const hasSchool=Boolean(state.school),chosen=Boolean(state.grade&&hasSchool),inFamily=Boolean(familyUI?.isActive());
  const welcome=primaryView==='welcome'&&!inFamily;
  const hasCloudFamily=Boolean(familyUI?.hasCloudFamily());
  const guardianProfile=chosen&&!inFamily&&!welcome&&state.profileId?
   familyUI?.profileById(state.profileId):null;
  const section=inFamily?'family':welcome?'welcome':'plan';
  const childCloudPlan=Boolean(!inFamily&&!welcome&&chosen&&state.profileId&&
   familyUI?.isCloudProfile(state.profileId));
  // Child plans selected from a signed-in family keep one clear return route.
  document.body.classList.toggle('family-child-plan-active',childCloudPlan);
  document.body.classList.toggle('guardian-plan-active',Boolean(guardianProfile));
  if(!guardianProfile)$('app-view').style.minHeight='';
  renderGuardianToolbar(guardianProfile);
  // Family tabs replace the generic fixed mobile navigation. Keep this state
  // on the body so desktop and the child's own week-plan remain unchanged.
  document.body.classList.toggle('family-dashboard-active',inFamily);
  // The public first-run page already has its own two entry paths. The
  // three-way app navigation belongs to school/family views only, on both
  // desktop and mobile. Hidden also removes it from the accessibility tree.
  document.body.classList.toggle('public-landing-active',welcome);
  const primaryNav=document.querySelector('.primary-nav');
  // Public visitors still need navigation; authenticated family dashboards
  // use their contextual tabs, while a child plan retains its own return link.
  primaryNav.hidden=welcome;
  primaryNav.inert=welcome;
  $('header-family-week').hidden=!inFamily;
  $('family-mobile-nav').hidden=!inFamily;
  $('home-link').setAttribute('aria-label',inFamily?'Gå til toppen av Min familie':
   hasCloudFamily||guardianProfile?'Gå til Min familie':'Gå til forsiden');
  $('welcome-view').hidden=!welcome;
  $('family-view').hidden=!inFamily;
  if(!guestPicker){
    $('school-gate').hidden=inFamily||welcome||hasSchool;
    $('grade-gate').hidden=inFamily||welcome||!hasSchool||chosen;
  }
  $('app-view').hidden=inFamily||welcome||!chosen;
  for(const btn of document.querySelectorAll('[data-nav]')){
    const active=btn.dataset.nav===section;
    if(active)btn.setAttribute('aria-current','page');
    else btn.removeAttribute('aria-current');
  }
  $('family-toggle').setAttribute('aria-pressed',String(inFamily));
  $('footer-school').textContent=inFamily?'Familieoversikt':state.school?.name||'Kristiansand';
  if(inFamily||welcome||!hasSchool)return;
  if(!chosen){
    $('gate-school').textContent=state.school.name;
    renderGradeChoices();
    return;
  }
  const selectedProfile=state.profileId?familyUI?.profileById(state.profileId):null;
  $('plan-context-class').textContent=(selectedProfile?selectedProfile.name+' · ':'')+
   state.school.name+' · '+state.grade+'. trinn';
  for(const id of ['change-school','change-grade','mobile-selection-menu'])
   $(id).hidden=Boolean(selectedProfile);
  $('plan-back-family').hidden=!selectedProfile;
  renderChildAppSetup();
  $('plan-welcome-title').textContent=selectedProfile?'Hei, '+selectedProfile.name+'! ☀️':'Morgenklar! ☀️';
  $('school-name').textContent=`${state.school.name.toLocaleUpperCase('nb-NO')} · ${state.grade}. KLASSE`;
  $('welcome-description').textContent=`Se hva som skjer i ${state.grade}. klasse, og kryss av det du har gjort.`;
  $('school-source').href=state.plan?.source||state.school.grades?.[state.grade]||state.school.homepage;
  $('week-label').textContent=`UKE ${calendar.week}`;
  $('smart-week').hidden=!viewingNextWeek;
  $('smart-week').textContent=viewingNextWeek?'Neste uke · automatisk valgt':'';
  $('back-this-week').hidden=!viewingNextWeek||
    (Boolean(state.profileId)&&familyWeekCalendar(new Date(),siteConfig.school.timezone).upcoming);
  $('day-buttons').innerHTML=DAYS.map((d,i)=>`<button type="button" class="day ${i===state.day?'active':''} ${i<calendar.weekday?'past':''} sk-action sk-action--choice" data-day="${i}" aria-current="${i===state.day?'date':'false'}"><span>${safe(d)}</span><strong>${titleDay(i)}</strong></button>`).join('');
  renderContent();
}
function navigateTo(view,{record=true}={}){
  if(guestPicker)closeGuestPicker();
  if(view==='family'){
    if(familyUI.isActive()){renderShell();scrollNewViewToTop();return;}
    primaryView='plan';
    cancelRequests();
    familyUI.enter();
    if(record)recordNavigation();
    scrollNewViewToTop();
    return;
  }
  // A signed-in family has an already configured school and grade. The header
  // 'Ukeplan' must open a child's real plan, not the first-run school wizard.
  if(view==='plan'&&(!state.school||!state.grade)&&familyUI.hasProfiles()){
    const profile=familyUI.profileById(state.profileId)||familyUI.firstProfile();
    if(profile){
      openFamilyProfile(profile,{upcoming:familyWeekCalendar(new Date(),siteConfig.school.timezone).upcoming,
        cachedPlan:familyUI.cachedReadyPlan(profile.id),record});
      return;
    }
  }
  primaryView=view==='welcome'?'welcome':'plan';
  if(familyUI.isActive())familyUI.leave();
  else renderShell();
  if(primaryView==='plan'&&!state.school)$('school-search').focus({preventScroll:true});
  if(record)recordNavigation();
  scrollNewViewToTop();
}
function groupBadge(group){
  if(!group)return '';
  // Compound labels are rendered as separate, correctly coloured badges.
  return String(group).split(/\s*\/\s*/).map(label=>label.trim()).filter(Boolean)
    .map(label=>`<span class="group-badge ${groupColorClass(label)}">${safe(label)}</span>`).join('');
}
function checklist(items,section,day='all'){
  if(section==='homework'){
  const profile=state.profileId?familyUI?.profileById(state.profileId):null;
  // Keep original source indices intact for shared progress and action IDs.
  return homeworkDisplayGroups(items).filter(x=>
   !profile||groupApplies(x.item,profile)).map(group=>{
    const item=group.item,i=group.index;
    const label=typeof item==='string'?item:(item?.text||item?.label||'');
    const due=dueDayLabel(item,{allowTextFallback:state.plan?.parser!=='ai'});
    const meta=typeof item==='object'&&item?.subject&&
      !(due&&item.subject.toLowerCase()===due.toLowerCase())?
      `<span class="subject">${safe(item.subject)}</span>`:'';
    const dueBadge=due?`<span class="homework-due">📅 ${safe(due)}</span>`:'';
    const groupLabel=groupBadge(item?.group);
    const text=`<span class="homework-card-body">${safe(label)}</span>`;
    const help=needsHomeworkHelp(item)?
      `<button type="button" class="helper-open sk-action sk-action--modal" data-helper-task="${i}" aria-label="Få hjelp til denne leksen">✨ Få hjelp</button>`:'';
    const actions=help?`<div class="homework-card-actions">${help}</div>`:"";
    if(group.kind==='daily'){
      const completed=group.entries.filter(entry=>isChecked('homework',entry.index,day)).length;
      const days=group.entries.map(entry=>{
        const checked=isChecked('homework',entry.index,day);
        return `<label class="homework-daily-day"><input type="checkbox" data-check="homework" data-index="${entry.index}" data-progress-day="${day}" ${checked?'checked':''} aria-label="Ferdig med ${safe(entry.day.toLowerCase())}"><span>${safe(entry.day.slice(0,3))}</span></label>`;
      }).join('');
      return `<div class="homework-daily-card"><div class="homework-daily-header"><span class="homework-daily-title">📖 Daglig oppgave</span><span class="homework-daily-count">${completed} av ${group.entries.length} dager</span></div><div class="homework-card-tags">${groupLabel}${meta}${dueBadge}</div><p class="homework-daily-description">${safe(label)}</p><div class="homework-daily-days" role="group" aria-label="Marker ferdige lesedager">${days}</div>${actions}</div>`;
    }
    const repeatBadge=repeatDayLabel(item)?
      `<span class="homework-repeat">${safe(repeatDayLabel(item))}</span>`:'';
    return `<div class="homework-assist-row"><div class="homework-card-tags">${groupLabel}${dueBadge}${repeatBadge}${meta}</div><label class="checkrow ${isChecked(section,i,day)?'done':''}"><input type="checkbox" data-check="${section}" data-index="${i}" data-progress-day="${day}" ${isChecked(section,i,day)?'checked':''} aria-label="Marker leksen som ferdig"><span class="checktext">${text}</span></label>${actions}</div>`;
  }).join('');
  }
  return items.map((item,i)=>{
    const label=typeof item==='string'?item:(item?.text||item?.label||'');
    const displayLabel=packingText(label);
    const hint=item?.note?`<small>${safe(item.note)}</small>`:'';
    const typeLabel=`<span class="content-type-label content-kind-practical">${contentCategoryLabel('practical')}</span>`;
    return `<label class="checkrow ${isChecked(section,i,day)?'done':''}"><input type="checkbox" data-check="${section}" data-index="${i}" data-progress-day="${day}" ${isChecked(section,i,day)?'checked':''}><span class="checktext">${groupBadge(item?.group)}${typeLabel}<span class="packing-item-label">${safe(displayLabel)}</span>${hint}</span></label>`;
  }).join('');
}
function empty(msg){return `<p class="empty"><span aria-hidden="true">ℹ️</span> ${safe(msg)}</p>`;}
function renderFeedback(){
  const info=planFeedback({school:state.school,grade:state.grade,plan:state.plan,error:state.planError,loading:state.loading});
  const el=$('plan-feedback');
  el.hidden=!info;
  $('plan-body').hidden=Boolean(info?.hideContent);
  if(!info)return;
  el.className=`plan-feedback ${info.kind==='analyzing'?'feedback-analyzing':info.kind==='fetching'?'feedback-fetching':info.kind==='partial'?'feedback-partial':'feedback-missing'}`;
  $('feedback-eyebrow').textContent=info.eyebrow;
  $('feedback-title').textContent=info.title;
  $('feedback-description').textContent=info.description;
  $('feedback-school-link').hidden=!info.showSchool;
  $('feedback-school-link').href=state.school.homepage;
  $('feedback-school-link').setAttribute('aria-label',`Åpne nettsiden til ${state.school.name} i ny fane`);
  const original=state.plan?.pdf||state.plan?.source;
  $('feedback-grade-link').hidden=!info.showGrade||!original;
  if(original){
    $('feedback-grade-link').href=original;
    $('feedback-grade-link').firstChild.textContent=state.plan?.pdf?'Se original-PDF ':'Se trinnsiden ';
  }
  $('analysis-progress').hidden=info.kind!=='analyzing';
  $('feedback-report-issue').hidden=!['missing','partial'].includes(info.kind);
  $('feedback-retry').hidden=!info.showRetry;
  $('feedback-retry').disabled=info.kind==='analyzing'&&state.statusChecking;
  $('feedback-retry').textContent=info.kind==='analyzing'?(state.statusChecking?'Sjekker AI-status …':'↻ Sjekk AI-status'):'↻ Prøv igjen';
}
function updateAnalysisClock(){
 const active=state.plan?.aiStatus==='processing';
 if(!active){
  if(state.analysisTicker)clearInterval(state.analysisTicker);
  state.analysisTicker=null;state.analysisStartedAt=null;return;
 }
 if(state.analysisStartedAt===null)state.analysisStartedAt=Date.now();
 const elapsed=Math.max(0,Math.floor((Date.now()-state.analysisStartedAt)/1000));
 $('analysis-elapsed').textContent=`Tid brukt: ${Math.floor(elapsed/60)}:${String(elapsed%60).padStart(2,'0')}`;
 const seconds=estimateAiSeconds({pages:state.plan?.pdfPageCount,bytes:state.plan?.pdfSizeBytes});
 const estimate=estimatedPercent(elapsed,seconds);
 $('analysis-percent').textContent=`Ca. ${estimate} %`;
 $('analysis-progress-track').setAttribute('aria-valuenow',String(estimate));
 $('analysis-progress-track').setAttribute('aria-valuetext',`Estimert ${estimate} prosent; faktisk fremdrift ukjent`);
 $('analysis-progress-fill').style.width=estimate+'%';
 $('analysis-time-hint').textContent=elapsed>seconds?`Analysen tar lenger tid enn forventet. Beregnet tid var ca. ${seconds} sekunder; vi sjekker fortsatt automatisk.`:`Anslått ca. ${seconds} sekunder basert på PDF-ens størrelse og sidetall. Prosenten er estimert.`;
 if(!state.analysisTicker)state.analysisTicker=setInterval(updateAnalysisClock,1000);
}
function renderContent(){
  if(!state.grade)return;
  const p=state.plan;
  renderGuardianSummary();
  const waitingForPlan=state.loading||p?.aiStatus==='processing';
  // Weather remains visible while the PDF is downloading or AI is working.
  planSchoolWeather?.updateSchools(features.weather&&state.school?.id?[state.school.id]:[]);
  planSchoolWeather?.setDate(weekDayDate(state.day));
  $('app-hero').classList.toggle('is-awaiting',waitingForPlan);
  const status=state.loading?'loading':state.planError?'error':p?.status||'loading';
  $('status-pill').textContent=p?.aiStatus==='processing'?'AI analyserer · foreløpig ukeplan':p?.status==='partial'?'Ukeplan delvis tolket':p?.status==='unreadable'?'PDF kunne ikke tolkes':p?.aiStatus==='ready'?'AI-tolket ukeplan':p?.aiStatus==='failed'?'AI-feil · foreløpig ukeplan':badge(status);
  $('status-pill').className='state-pill '+(p?.aiStatus==='processing'?'state-ai-processing':p?.qualityReview?.status==='partial'?'state-warning':p?.aiStatus==='ready'?'state-ai-ready':['error','unreadable'].includes(status)?'state-error':['partial','unpublished','unavailable'].includes(status)?'state-warning':'');
  renderFeedback();
  const pending=p?.aiStatus==='processing';
  $('plan-body').hidden=state.loading||pending||Boolean(planFeedback({school:state.school,grade:state.grade,plan:p,error:state.planError})?.hideContent);
  $('plan-body').classList.toggle('ai-pending',pending);
  $('plan-body').setAttribute('aria-busy',String(pending));
  updateAnalysisClock();
  const msg=state.planError||p?.warning;
  // The prominent banner already explains the missing PDF or AI processing.
  const feedbackVisible=!$('plan-feedback').hidden;
  $('warning-area').hidden=!msg||feedbackVisible;
  $('warning-area').textContent=!feedbackVisible?msg||'':'';
  $('pdf-source').hidden=!p?.pdf;if(p?.pdf)$('pdf-source').href=p.pdf;
  if(p?.source&&state.school)$('school-source').href=p.source;
  const selectedProfile=state.profileId?familyUI?.profileById(state.profileId):null;
  const allEvents=uniqueDayEvents(p?.days?.[DAYS[state.day]]?.events||[])
   .filter(x=>!selectedProfile||groupApplies(x,selectedProfile));
  // A vaccination is a practical notice, not an additional timetable row.
  const events=allEvents.filter(x=>!isVaccineNotice(x.title));
  const groupedEvents=groupSimultaneousEvents(events);
  const notes=notesWithImportantEvents(allEvents,(p?.dayNotes?.[DAYS[state.day]]||[])
   .filter(x=>x&&x.text&&(!selectedProfile||groupApplies(x,selectedProfile))));
  const groups=[...new Set([...events,...getBag().filter(x=>!selectedProfile||groupApplies(x,selectedProfile))]
   .map(x=>x.group).filter(Boolean))];
  $('day-group-summary').hidden=!groups.length;
  $('day-group-summary').innerHTML=groups.length?`<strong>Husk riktig gruppe denne dagen:</strong> ${groups.map(groupBadge).join(' ')}`:'';
  $('day-program').innerHTML=p?.status==='unpublished'?empty('Ingen ukeplan publisert for denne uken.'):
    groupedEvents.length?groupedEvents.map(block=>`<div class="event"><span class="event-dot">●</span><span class="event-content">
      ${block.time?`<small class="event-time">${safe(block.time)}</small>`:''}
      ${block.entries.map(e=>`<span class="event-subitem">${groupBadge(e.group)}${safe(e.title)}${e.endTime?`<small class="event-endtime">${safe(e.endTime)}</small>`:''}</span>`).join('')}
    </span></div>`).join(''):
    empty(state.loading?'Henter dagsprogram …':noDayScheduleMessage({hasNotes:notes.length>0,complete:p?.status==='ok'&&p?.parser==='ai'}));
  $('day-notes').hidden=!notes.length;
  $('day-notes-list').innerHTML=notes.map(x=>`<p class="${x.important?'day-note-critical':''}"><span class="content-type-label content-kind-practical">${contentCategoryLabel('practical')}</span> ${x.important?'<strong>💉 Viktig: Vaksinasjon</strong>':''}${groupBadge(x.group)}${safe(x.text)}</p>`).join('');
  const attendance=(p?.attendance||[]).filter(x=>x.day===DAYS[state.day]&&x.group&&x.time&&
   (!selectedProfile||groupApplies(x,selectedProfile)));
  $('day-attendance').hidden=!attendance.length;
  $('day-attendance').innerHTML=attendance.length?`<div class="attendance-heading">⏰ Særskilt oppmøte for enkelte grupper</div>${attendance.map(x=>`<div class="attendance-entry">${groupBadge(x.group)}<strong>Kl. ${safe(x.time)}</strong><span>${safe(x.text)}</span></div>`).join('')}`:'';
  const bag=getBag().filter(x=>!selectedProfile||groupApplies(x,selectedProfile));
  $('bag-list').innerHTML=bag.length?checklist(bag,'bag',DAYS[state.day]):empty(state.loading?'Henter pakkelisten …':'Ingen ekstra utstyr oppgitt for denne dagen.');
  $('plan-columns').classList.toggle('bag-empty',!bag.length&&!state.loading);
  const dayDateValue=dayDate(calendar.year,calendar.week,state.day);
  const activities=selectedProfile?
   familyUI.activitiesForProfile(selectedProfile.id,calendar.year,calendar.week,dayDateValue):[];
  $('plan-day-activities').hidden=!selectedProfile||!activities.length;
  $('plan-day-activity-list').innerHTML=activities.map(x=>
   '<article class="plan-day-activity"><span class="plan-day-activity-time">'+
   safe(String(x.start_time||'').slice(0,5)||'Etter skolen')+'</span>'+
   '<div><span class="content-type-label content-kind-activity">'+contentCategoryLabel('activity')+'</span><strong>'+safe(x.title)+'</strong>'+
   (x.location?'<small>'+safe(x.location)+'</small>':'')+
   (x.responsible?'<small>Ansvarlig: '+safe(x.responsible)+'</small>':'')+
   (x.notes?'<p>'+safe(x.notes)+'</p>':'')+'</div></article>').join('');
  const vocabulary=vocabularyForProfile(p?.vocabulary,selectedProfile);
  renderWordQuiz(vocabulary,{school:state.school?.id,grade:state.grade,week:calendar.week,year:calendar.year,...(state.profileId?{childId:state.profileId}:{})});
  const quizVocabulary=quizItems(vocabulary);
  const englishWords=quizVocabulary.filter(x=>x.language==='en');
  const norwegianWords=quizVocabulary.filter(x=>x.language==='nb');
  $('vocabulary-panel').hidden=!englishWords.length;
  $('vocabulary-panel-nb').hidden=!norwegianWords.length;
  $('vocabulary-title').textContent='Engelske gloser';
  $('vocabulary-list').innerHTML=englishWords.length?
    '<div class="practice-words-label">GLOSER FRA UKAS PDF</div><ul class="practice-word-list">'+
    englishWords.map(x=>`<li><strong>${safe(x.word)}</strong><span>${safe(x.translation||'Øv på uttale og staving')}</span></li>`).join('')+'</ul>':'';
  $('vocabulary-list-nb').innerHTML=norwegianWords.length?
    '<div class="practice-words-label">ØVEORD FRA UKAS PDF</div><ul class="practice-word-list practice-word-list-nb">'+
    norwegianWords.map(x=>`<li><strong>${safe(x.word)}</strong></li>`).join('')+'</ul>':'';
  const contacts=Array.isArray(p?.contacts)?p.contacts:[];
  $('contacts-panel').hidden=!contacts.length;
  $('contacts-list').innerHTML=contacts.map(c=>typeof c==='string'?`<p>${safe(c)}</p>`:`<p><strong>${safe(c.name)}</strong> ${safe(c.role)} ${c.email?`<a class="sk-action sk-action--link" href="mailto:${encodeURIComponent(c.email)}">${safe(c.email)}</a>`:''} ${c.phone?`<span>${safe(c.phone)}</span>`:''}</p>`).join('');
  const hw=expandHomework(p?.homework||[]);
  $('homework-list').innerHTML=hw.length?checklist(hw,'homework'):empty(state.loading?'Henter lekser …':'Ingen lekser ble funnet i PDF-en.');
  renderHomeworkProgress(hw,selectedProfile);
  const hasTheme=features.theme&&Boolean(p?.weekTheme);
  // Older cached AI plans can also misclassify vaccination as a school subject.
  const subjects=(Array.isArray(p?.subjects)?p.subjects:[])
    .flatMap(x=>String(x||'').split(/[\n;•]+/))
    .map(x=>x.trim()).filter(x=>x&&!isVaccineNotice(x));
  const missionText=features.optionalMission?(p?.optionalMission||''):'';
  const isSuggestedMission=Boolean(missionText&&!p?.optionalMission);
  const hasMission=Boolean(missionText);
  $('theme-panel').hidden=!(hasTheme||hasMission);
  $('subjects-panel').hidden=false;
  $('subjects-panel').classList.toggle('compact-empty',!subjects.length);
  $('subjects-list').innerHTML=subjects.length?subjects.map(x=>`<p class="subject-item">${safe(x)}</p>`).join(''):empty('Ingen egne fagoversikter oppgitt i denne ukeplanen.');
  $('theme-content').hidden=!hasTheme;$('theme-content').textContent=p?.weekTheme||'';
  $('mission-slot').innerHTML=(!hasMission?'':
    isChecked('mission',0)?`<button type="button" class="mission-done sk-action sk-action--utility" id="undo-mission">✓ Frivillig oppdrag fullført · Vis igjen</button>`:
    `<div class="mission"><div><strong>🌟 Frivillig oppdrag ${isSuggestedMission?'· forslag fra Ukeplanen':''}</strong><p>${safe(missionText)}</p></div><label class="mission-check"><input type="checkbox" data-check="mission" data-index="0" data-progress-day="all"> Fullført</label></div>`);
  const notices=(p?.notices||[]).filter(x=>!selectedProfile||groupApplies(x,selectedProfile));
  $('notices-count').textContent=notices.length?notices.length:'';
  $('notices-panel').classList.toggle('compact-empty',!notices.length);
  $('notices-empty-hint').hidden=Boolean(notices.length);
  if(!notices.length)$('notices-panel').open=false;
  $('notices-list').innerHTML=notices.length?notices.map(x=>`<p><span class="content-type-label content-kind-practical">${contentCategoryLabel('practical')}</span> ${groupBadge(x?.group)}${safe(typeof x==='string'?x:x?.text||x?.detail||x?.title)}</p>`).join(''):empty('Ingen beskjeder ble funnet i PDF-en.');
  const goals=(features.learningGoals?p?.learningGoals||[]:[])
   .filter(x=>!selectedProfile||groupApplies(x,selectedProfile));
  $('goals-panel').hidden=!features.learningGoals;
  $('goals-panel').classList.toggle('compact-empty',!goals.length);
  $('goals-empty-hint').hidden=Boolean(goals.length);
  if(!goals.length)$('goals-panel').open=false;
  $('goals-count').textContent=goals.length;
  $('goals-list').innerHTML=goals.length?goals.map(x=>`<p>${groupBadge(x?.group)}${safe(typeof x==='string'?x:x?.text||x?.detail||'')}</p>`).join(''):empty('Ingen egne læringsmål oppgitt for denne uka.');
  renderSpecialContent();
  renderWeather();
}
function renderHomeworkProgress(homework,profile=null){
 const box=$('homework-progress');
 const visible=homework.map((task,index)=>({task,index}))
  .filter(x=>!profile||groupApplies(x.task,profile));
 const progress=homeworkProgress(visible,i=>isChecked('homework',visible[i].index));
 box.hidden=!progress.total;
 if(!progress.total)return;
 $('homework-progress-bar').style.width=progress.percent+'%';
 $('homework-progress-track').setAttribute('aria-valuenow',String(progress.percent));
 $('homework-progress-count').textContent=`${progress.done} av ${progress.total} lekser ferdig`;
 $('homework-progress-message').textContent=progress.complete?'🏆 Alle lekser er gjort! Du klarte det!':progress.percent>=70?'🌟 Snart i mål!':progress.percent>=30?'🚀 Bra jobbet, fortsett slik!':'✨ Klar for å samle stjerner?';
 box.classList.toggle('is-complete',progress.complete);
 $('homework-progress-stars').textContent=progress.complete?'⭐⭐⭐':progress.percent>=70?'⭐⭐☆':progress.percent>=30?'⭐☆☆':'☆☆☆';
}
function renderSpecialContent(){
  const p=state.plan, items=Array.isArray(p?.specialContent)?p.specialContent.slice(0,4):[];
  const panel=$('special-panel');
  panel.hidden=!items.length;
  if(!items.length){state.specialKey=null;$('special-items').replaceChildren();return;}
  const key=[state.school?.id,state.grade,p?.pdf,items.map(x=>[x.title,x.sourcePage,x.hasVisual,JSON.stringify(x.visualRegion)].join(':')).join('|')].join('::');
  if(state.specialKey===key)return;
  state.specialKey=key;state.expandedSpecial=new Set();state.specialAdjustments=new Map();
  $('special-items').innerHTML=items.map((item,index)=>{
    const page=Number(item.sourcePage);
    const crop=normalizeVisualRegion(item.visualRegion);
    const pageLink=p.pdf&&page>0?`${p.pdf}#page=${page}`:p.pdf;
    return `<article class="special-card">
      <div class="special-copy"><p class="special-type">${item.kind==='knowledge'?'💡 KUNNSKAPSHJØRNET':item.kind==='illustration'?'🖼️ FRA PDF-EN':'✨ EKSTRA FRA SKOLEN'}</p>
      <h3>${groupBadge(item.group)}${safe(item.title)}</h3><p>${safe(item.description)}</p>
      ${p.pdf?`<a class="sk-action sk-action--link" href="${safe(pageLink)}" target="_blank" rel="noopener noreferrer">Se side ${page} i original-PDF ↗</a>`:''}</div>
      ${item.hasVisual&&crop&&p.pdf&&Number.isInteger(page)&&page>=1&&page<=16?`<div id="special-visual-${index}" class="special-visual" data-special-page="${page}" data-special-index="${index}" role="img" aria-label="Utsnitt fra original PDF-side ${page}: ${safe(item.title)}"><span>Henter illustrasjonen fra skolens PDF …</span></div><div class="special-crop-actions"><button type="button" class="special-crop-button sk-action sk-action--utility" data-special-widen="horizontal" data-special-index="${index}">↔ Mer bredde</button><button type="button" class="special-crop-button sk-action sk-action--utility" data-special-widen="vertical" data-special-index="${index}">↕ Mer over/under</button></div><button type="button" class="special-expand sk-action sk-action--disclosure" data-special-expand="${index}" aria-controls="special-visual-${index}" aria-expanded="false">↗ Vis hele PDF-siden</button>`:''}
      </article>`;
  }).join('');
  if(p.pdf)void renderSpecialPdfPages(key);
}
async function renderSpecialPdfPages(key){
  const targets=[...$('special-items').querySelectorAll('[data-special-page]')];
  if(!targets.length)return;
  let pdf;const renderId=++state.specialRenderId;
  try{
    const module=await import('/vendor/pdf.mjs');
    if(state.specialKey!==key||state.specialRenderId!==renderId)return;
    module.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.mjs';
    const proxy=`/api/pdf-preview?school=${encodeURIComponent(state.school.id)}&grade=${encodeURIComponent(state.grade)}`;
    const task=module.getDocument({url:proxy,isEvalSupported:false});
    pdf=await task.promise;
    for(const target of targets){
      if(state.specialKey!==key||state.specialRenderId!==renderId)break;
      const pageNo=Number(target.dataset.specialPage);
      if(pageNo>pdf.numPages){target.textContent='Se illustrasjonen i original-PDF-en.';continue;}
      const page=await pdf.getPage(pageNo);
      const item=state.plan?.specialContent?.[Number(target.dataset.specialIndex)];
      const base=page.getViewport({scale:1});
      const isFull=state.expandedSpecial.has(Number(target.dataset.specialIndex));
      const availableWidth=Math.max(180,target.getBoundingClientRect().width-24||460);
      const adjustment=state.specialAdjustments.get(Number(target.dataset.specialIndex))||{horizontal:0,vertical:0};
      const geometry=isFull?fullPageGeometry(base.width,base.height,availableWidth,window.devicePixelRatio||1):
        visualCropGeometry(adjustableVisualRegion(item?.visualRegion,adjustment),base.width,base.height,availableWidth,window.devicePixelRatio||1);
      if(!geometry){target.textContent='Se illustrasjonen i original-PDF-en.';page.cleanup();continue;}
      const viewport=page.getViewport({scale:geometry.viewportScale});
      const canvas=document.createElement('canvas');
      canvas.width=geometry.pixelWidth;
      canvas.height=geometry.pixelHeight;
      canvas.style.width=`${geometry.cssWidth}px`;
      canvas.style.height=`${geometry.cssHeight}px`;
      const context=canvas.getContext('2d');
      if(!context)throw new Error('Nettleseren støtter ikke PDF-lerret');
      // PDF page remains the real source. Only the local topic bounding box is rendered.
      await page.render({canvasContext:context,viewport,transform:geometry.transform}).promise;
      page.cleanup();
      if(state.specialKey===key&&state.specialRenderId===renderId){target.replaceChildren(canvas);target.classList.add('special-rendered');}
    }
  }catch(error){
    if(state.specialKey!==key||state.specialRenderId!==renderId)return;
    for(const target of targets)if(!target.querySelector('canvas'))target.textContent='Bildet kunne ikke forhåndsvises. Åpne original-PDF-en via lenken.';
    console.warn('PDF-bildevisning utilgjengelig:',error?.message);
  }finally{if(pdf)try{await pdf.destroy();}catch{}}
}
function renderWeather(){
  // The same Weather 2.0 widget now renders the plan; preserve the existing
  // rainwear reminder without a second/legacy weather card.
  const weatherDay=state.weather?.days?.[weekDayDate(state.day)];
  const rainy=Boolean(features.rainReminder&&weatherDay&&
    ((typeof weatherDay.rainMm==='number'&&weatherDay.rainMm>=0.8)||
      /rain|sleet|snow/.test(weatherDay.symbol||'')));
  $('rain-reminder').hidden=!rainy;
  $('rain-reminder').textContent=rainy?'☔ Regntøy kan være lurt å pakke for denne dagen.':'';
}
async function fetchJSON(url,timeoutMs=13000){
  const controller=new AbortController();const t=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const response=await fetch(url,{signal:controller.signal});
    const data=await response.json();if(!response.ok)throw new Error(data.warning||data.error||`Feil ${response.status}`);
    return data;
  }finally{clearTimeout(t);}
}
async function reload({quiet=false,statusOnly=quiet}={}){
  if(!state.grade||(statusOnly&&state.statusChecking))return;
  if(state.aiTimer){clearTimeout(state.aiTimer);state.aiTimer=null;}
  const id=++state.requestId;
  if(statusOnly){
    state.statusChecking=true;
    renderFeedback(); // Do not clear the displayed plan, status or elapsed AI time.
  }else{
    state.statusChecking=false;
  }
  if(!quiet){
    state.plan=null;state.planError=null;state.weather=null;state.weatherError=null;state.loading=true;
    planSchoolWeather?.setForecast(null);
    renderContent();
  }
  const grade=state.grade,schoolId=state.school.id;
  // A status check never queues another AI job or re-runs the PDF parser.
  // Keep the regular plan URL unchanged for new loads and existing bookmarks.
  const requests=[(async()=>{
   const privatePlan=state.profileId?await familyUI?.readScan(state.profileId,calendar):null;
   if(privatePlan)return privatePlan;
   return statusOnly
    ?fetchJSON(state.plan?.jobId?`/api/ai-status?job=${encodeURIComponent(state.plan.jobId)}`:`/api/plan?school=${encodeURIComponent(schoolId)}&grade=${encodeURIComponent(grade)}&statusOnly=1${viewingNextWeek?'&nextWeek=1':''}`,12000)
    :fetchJSON(`/api/plan?school=${encodeURIComponent(schoolId)}&grade=${encodeURIComponent(grade)}${viewingNextWeek?'&nextWeek=1':''}`,60000);
  })()];
  // Fetch the public forecast independently, rather than waiting for a PDF
  // download or AI analysis to finish before showing the temperature.
  if(features.weather&&!quiet){
    void fetchJSON(`/api/weather?school=${encodeURIComponent(schoolId)}`).then(weather=>{
      if(id!==state.requestId||state.grade!==grade||state.school?.id!==schoolId)return;
      state.weather=weather;state.weatherError=null;
      planSchoolWeather?.setForecast(weather);renderWeather();
    }).catch(()=>{
      if(id!==state.requestId||state.grade!==grade||state.school?.id!==schoolId)return;
      state.weatherError='Været er midlertidig utilgjengelig.';
      planSchoolWeather?.setError(state.weatherError);
    });
  }
  const [plan]=await Promise.allSettled(requests);
  if(statusOnly)state.statusChecking=false;
  if(id!==state.requestId||state.grade!==grade||state.school?.id!==schoolId)return;
  if(plan.status==='fulfilled'){
    let fresh=plan.value;
    // A ready AI-status response can hold older, unverified homework data.
    // Read the canonical cached plan through /api/plan, which validates PDF
    // columns and repairs any stale source deadlines before displaying it.
    if(statusOnly&&fresh.sourceType!=='family-upload'&&fresh.aiStatus==='ready'&&
       (fresh.homeworkSourceVersion!==3||fresh.feedbackSourceRepairVersion!==2)){
      try{
        fresh=await fetchJSON(`/api/plan?school=${encodeURIComponent(schoolId)}&grade=${encodeURIComponent(grade)}${viewingNextWeek?'&nextWeek=1':''}`,60000);
      }catch(error){
        fresh={...fresh,homework:[],warning:'Leksefristene kunne ikke kontrolleres mot original-PDF-en. Åpne PDF-en for å se riktige frister.'};
      }
      if(id!==state.requestId||state.grade!==grade||state.school?.id!==schoolId)return;
    }
    if(statusOnly&&state.plan?.aiStatus==='processing'&&fresh.aiStatus==='processing'){
      // Preserve PDF metadata and the existing estimated progress timer.
    }else if(statusOnly&&state.plan?.aiStatus==='processing'&&fresh.aiStatus==='failed'){
      state.plan={...state.plan,aiStatus:'failed',warning:fresh.warning||'AI-analysen ble ikke fullført.'};
    }else state.plan=fresh;
  }else if(!quiet)state.planError='Kunne ikke hente ukeplan. Åpne trinnsiden, eller prøv igjen.';
  state.loading=false;
  if(!quiet && !viewingNextWeek && !dayWasSelected && currentChoice().tryNextWeek && state.plan?.status!=='error'){
    // In weekends show next week only when an actual next-week PDF is published.
    const nextCal=schoolCalendar(new Date(Date.now()+7*86400_000),siteConfig.school.timezone);
    const next=await (async()=>{const scan=state.profileId?await familyUI?.readScan(state.profileId,nextCal):null;return scan||fetchJSON(`/api/plan?school=${encodeURIComponent(schoolId)}&grade=${encodeURIComponent(grade)}&nextWeek=1`,60000);})().catch(()=>null);
    if(id!==state.requestId||state.grade!==grade||state.school?.id!==schoolId)return;
    // Keep homework progress in its real school-week namespace; reject stale nextWeek responses.
    const nextCalendar=schoolCalendar(new Date(Date.now()+7*86400000),siteConfig.school.timezone);
    if((next?.pdf||next?.sourceType==='family-upload') && next.status!=='unpublished' && next.status!=='unavailable' &&
       next.week===nextCalendar.week && next.year===nextCalendar.year){
      viewingNextWeek=true;calendar=nextCalendar;
      state.day=0;state.plan=next;
      renderShell();
    }
  }
  renderContent();
  // Keep the rule-based view visible until the background AI result is ready.
  if(state.plan?.aiStatus==='processing'&&state.aiPolls<240){
    state.aiPolls++;
    state.aiTimer=setTimeout(()=>{
      state.aiTimer=null;
      if(state.grade===grade&&state.school?.id===schoolId&&state.requestId===id)reload({quiet:true,statusOnly:true});
    },3000);
  }else state.aiPolls=0;
}
function cancelRequests(){
  if(state.aiTimer)clearTimeout(state.aiTimer);
  state.aiTimer=null;state.aiPolls=0;state.requestId++;state.statusChecking=false;
  if(state.analysisTicker)clearInterval(state.analysisTicker);
  state.analysisTicker=null;state.analysisStartedAt=null;
}
// The public landing wizard borrows the existing school/grade controls, but
// does not change navigation, persisted selection or family state until commit.
function openGuestPicker(){
 const dialog=$('guest-plan-dialog');
 if(guestPicker||dialog.open)return;
 const school=$('school-gate'),grade=$('grade-gate');
 const markers=[document.createComment('school-gate'),document.createComment('grade-gate')];
 school.before(markers[0]);grade.before(markers[1]);
 guestPicker={markers,focus:document.activeElement,scroll:window.scrollY,school:null,availableGrades:null,gradeError:null};
 $('guest-plan-content').append(school,grade);
 $('school-search').value='';renderSchoolChoices();
 school.hidden=false;grade.hidden=true;
 document.documentElement.classList.add('guest-plan-open');
 dialog.showModal();$('school-search').focus({preventScroll:true});
}
function closeGuestPicker({commit=false}={}){
 const picker=guestPicker;if(!picker)return;
 guestPicker=null;++guestPickerSequence;
 const dialog=$('guest-plan-dialog');
 picker.markers[0].replaceWith($('school-gate'));
 picker.markers[1].replaceWith($('grade-gate'));
 $('school-gate').hidden=true;$('grade-gate').hidden=true;
 document.documentElement.classList.remove('guest-plan-open');
 if(dialog.open)dialog.close();
 if(!commit){renderShell();window.scrollTo({top:picker.scroll,left:0,behavior:'instant'});picker.focus?.focus({preventScroll:true});}
}
function guestSchoolBack(){
 if(!guestPicker)return;
 ++guestPickerSequence;
 Object.assign(guestPicker,{school:null,availableGrades:null,gradeError:null});
 $('school-gate').hidden=false;$('grade-gate').hidden=true;
 $('guest-plan-dialog').scrollTop=0;$('school-search').focus({preventScroll:true});
}
async function chooseGuestSchool(id){
 const picker=guestPicker;if(!picker||!validSchool(id,siteConfig.schools))return;
 const seq=++guestPickerSequence;
 Object.assign(picker,{school:siteConfig.schools[id],availableGrades:null,gradeError:null});
 $('school-gate').hidden=true;$('grade-gate').hidden=false;
 $('gate-school').textContent=picker.school.name;renderGradeChoices(picker);
 $('guest-plan-dialog').scrollTop=0;$('gate-title').tabIndex=-1;$('gate-title').focus({preventScroll:true});
 try{
  const data=await fetchJSON('/api/grades?school='+encodeURIComponent(id),26000);
  if(guestPicker!==picker||seq!==guestPickerSequence)return;
  picker.availableGrades=Array.isArray(data.grades)?data.grades:[];picker.gradeError=data.warning||null;
 }catch{
  if(guestPicker!==picker||seq!==guestPickerSequence)return;
  picker.availableGrades=[];picker.gradeError='Kunne ikke hente klassetrinn. Prøv igjen, eller åpne skolens nettside.';
 }
 renderGradeChoices(picker);
}
function chooseGuestGrade(grade){
 const picker=guestPicker;
 if(!picker?.school||!picker.availableGrades?.some(g=>g.code===grade))return;
 const school=picker.school,grades=picker.availableGrades,error=picker.gradeError;
 closeGuestPicker({commit:true});
 cancelRequests();state.profileId=null;state.school=school;state.grade=null;
 state.availableGrades=grades;state.gradeError=error;
 state.plan=null;state.planError=null;state.weather=null;state.weatherError=null;
 storageWrite(schoolSelectionKey(),school.id);
 selectGrade(grade);
}
function selectSchool(id,{restore=false}={}){
  if(!validSchool(id,siteConfig.schools))return;
  primaryView="plan";
  cancelRequests();state.profileId=null;state.school=siteConfig.schools[id];state.grade=null;
  state.availableGrades=null;state.gradeError=null;
  state.plan=null;state.planError=null;state.weather=null;state.weatherError=null;
  storageWrite(schoolSelectionKey(),id);
  renderShell();
  if(!restore)scrollNewViewToTop();
  loadSchoolGrades(id,restore);
  if(!restore)recordNavigation();
}
async function loadSchoolGrades(schoolId,restore=false){
  const requestId=state.requestId;
  try{
    const data=await fetchJSON(`/api/grades?school=${encodeURIComponent(schoolId)}`,26000);
    if(state.requestId!==requestId||state.school?.id!==schoolId)return;
    state.availableGrades=Array.isArray(data.grades)?data.grades:[];
    state.gradeError=data.warning||null;
    const remembered=storageRead(gradeSelectionKey(schoolId));
    if(restore&&state.availableGrades.some(g=>g.code===remembered)){selectGrade(remembered);return;}
  }catch(error){
    if(state.requestId!==requestId||state.school?.id!==schoolId)return;
    state.gradeError='Kunne ikke hente klassetrinn. Prøv å velge skolen på nytt, eller åpne skolens nettside.';
    state.availableGrades=[];
  }
  renderShell();
}
function clearSchool(){
  cancelRequests();state.profileId=null;state.school=null;state.grade=null;state.availableGrades=null;state.gradeError=null;
  state.plan=null;state.planError=null;state.weather=null;state.weatherError=null;
  storageDrop(schoolSelectionKey());
  $('school-search').value='';renderSchoolChoices();renderShell();
  recordNavigation();scrollNewViewToTop();
}
function selectGrade(grade){
  if(!state.school||!state.availableGrades?.some(g=>g.code===grade))return;
  primaryView="plan";
  storageWrite(gradeSelectionKey(state.school.id),grade);
  const choice=currentChoice();
  viewingNextWeek=false;dayWasSelected=false;calendar=schoolCalendar(new Date(),siteConfig.school.timezone);
  state.aiPolls=0;state.profileId=null;state.grade=grade;state.day=choice.day;
  renderShell();recordNavigation();scrollNewViewToTop();reload();
}
function clearGrade(){
  cancelRequests();state.profileId=null;state.grade=null;state.plan=null;state.weather=null;state.planError=null;
  storageDrop(gradeSelectionKey(state.school.id));renderShell();recordNavigation();
  scrollNewViewToTop();
}
async function showBuildVersion(){
  const node=$('git-version');
  if(!node)return;
  try{
    const response=await fetch('/build-info.json',{cache:'no-store'});
    if(!response.ok)throw new Error('Build metadata unavailable');
    const info=await response.json();
    if(!/^[a-f0-9]{7,40}$/i.test(info.commit||''))return;
    const id=info.commit.toLowerCase();
    node.textContent='Git '+id.slice(0,8);
    node.href='https://github.com/morronetlab/fagerholt/commit/'+id;
    node.hidden=false;
  }catch{node.hidden=true;}
}
function openFamilyProfile(profile,{upcoming=false,cachedPlan=null,record=true,
 preserveDay=false,preserveScroll=false}={}){
  // Switching siblings re-renders the whole plan. Keep the viewport stable
  // even if the next child's content is shorter or a focused control is replaced.
  const preservedY=preserveScroll?window.scrollY:null;
  const planNode=preserveScroll?$('app-view'):null;
  if(planNode)planNode.style.minHeight=Math.ceil(planNode.getBoundingClientRect().height)+'px';
  primaryView="plan";
  const school=siteConfig.schools[profile.school];
  if(!school)return;
  cancelRequests();
  state.school=school;state.grade=profile.grade;state.profileId=profile.id;
  state.availableGrades=[{code:profile.grade}];state.gradeError=null;
  // A source-verified AI plan is already available from the family dashboard.
  // Render it immediately: do not show the loading screen or repeat /api/plan.
  const initial=cachedPlan?.guardianApproved&&cachedPlan?.sourceType==='family-upload'?cachedPlan:cachedPlan?.aiStatus==='ready'&&cachedPlan?.parser==='ai'&&
   cachedPlan.homeworkSourceVersion===3&&cachedPlan.feedbackSourceRepairVersion===2&&cachedPlan.status==='ok' ? cachedPlan:null;
  state.plan=initial;state.loading=!initial;state.planError=null;
  state.weather=null;state.weatherError=null;
  const previousDay=state.day;
  viewingNextWeek=upcoming;dayWasSelected=upcoming||preserveDay;
  calendar=schoolCalendar(new Date(Date.now()+(upcoming?7*86400_000:0)),school.timezone);
  state.day=preserveDay&&Number.isInteger(previousDay)&&previousDay>=0&&previousDay<5?
   previousDay:upcoming?0:currentChoice().day;
  state.aiPolls=0;
  storageWrite(schoolSelectionKey(),profile.school);
  storageWrite(gradeSelectionKey(profile.school),profile.grade);
  if(familyUI.isActive())familyUI.leave();
  renderShell();
  if(record)recordNavigation();
  if(!preserveScroll)scrollNewViewToTop();
  else requestAnimationFrame(()=>{
    // scrollTo is needed after renderShell replaces the sibling controls.
    // Do not scroll when only focus moves between the recreated buttons.
    window.scrollTo({top:preservedY,left:0,behavior:'instant'});
  });
  if(!initial){reload();return;}
  if(features.weather){
   const requestId=state.requestId;
   void fetchJSON('/api/weather?school='+encodeURIComponent(profile.school)).then(weather=>{
    if(state.requestId===requestId&&state.profileId===profile.id&&!familyUI.isActive()){
     state.weather=weather;planSchoolWeather?.setForecast(weather);renderWeather();
    }
   }).catch(()=>{
    // A failed public weather request must never block the cached school plan.
    if(state.profileId===profile.id&&!familyUI.isActive())
     planSchoolWeather?.setError('Været er midlertidig utilgjengelig.');
   });
  }
}
function restoreNavigation(target){
 if(guestPicker)closeGuestPicker();
 if(!target||target[NAV_KEY]!==true)return;
 restoringRoute=true;
 try{
  if(target.view==='family'){navigateTo('family',{record:false});return;}
  if(target.view==='welcome'){navigateTo('welcome',{record:false});return;}
  if(target.view!=='plan')return;
  if(familyUI.isActive())familyUI.leave();
  primaryView='plan';
  const school=target.school&&siteConfig.schools[target.school];
  if(!school){
   cancelRequests();state.school=null;state.grade=null;state.profileId=null;
   state.plan=null;state.availableGrades=null;renderShell();return;
  }
  const profile=target.profileId?familyUI.profileById(target.profileId):null;
  if(profile&&profile.school===target.school&&profile.grade===target.grade){
   openFamilyProfile(profile,{upcoming:Boolean(target.upcoming),
    cachedPlan:familyUI.cachedReadyPlan(profile.id),record:false});
   if(Number.isInteger(target.day)&&target.day>=0&&target.day<=4){
    state.day=target.day;renderShell();
   }
   return;
  }
  const oldSchool=state.school?.id,oldGrade=state.grade;
  state.school=school;state.grade=target.grade||null;state.profileId=null;
  state.availableGrades=state.grade?[{code:state.grade}]:
   oldSchool===school.id?state.availableGrades:null;
  viewingNextWeek=Boolean(target.upcoming);
  calendar=schoolCalendar(new Date(Date.now()+(viewingNextWeek?7*86400_000:0)),school.timezone);
  state.day=Number.isInteger(target.day)&&target.day>=0&&target.day<=4?target.day:calendar.weekday;
  dayWasSelected=true;
  if(oldSchool!==school.id||oldGrade!==state.grade||
    state.plan?.week!==calendar.week||state.plan?.year!==calendar.year){
   cancelRequests();state.plan=null;state.planError=null;
  }
  renderShell();
  if(state.grade&&!state.plan)void reload();
  else if(!state.grade&&!state.availableGrades)void loadSchoolGrades(school.id);
 }finally{restoringRoute=false;scrollNewViewToTop();}
}
function boot(){
  planSchoolWeather=initSchoolWeather({host:$('plan-school-weather'),external:true});
  // Capture the exact SPA route before the asynchronous account recovery may
  // replace history.state while fetching children from Supabase.
  const initialRoute=savedRoute();
  const issueReporter=initIssueReporter();
  familyUI=initFamilyUI({
   onModeChange:()=>{renderShell();recordNavigation();scrollNewViewToTop();},
   onOpenProfile:openFamilyProfile,
   onReportIssue:args=>issueReporter.open(args),
   onChildAppStatusChange:()=>{if(!familyUI?.isActive()){renderChildAppSetup();renderGuardianToolbar(state.profileId?familyUI.profileById(state.profileId):null);}},
   onScanChanged:(profile,cal)=>{if(state.school?.id===profile.school&&state.grade===profile.grade&&calendar.year===cal.year&&calendar.week===cal.week)void reload();},
   onOpenSingle:()=>{primaryView='plan';renderShell();recordNavigation();scrollNewViewToTop();}
  });
  accountUI=initAccountUI({familyUI,onGoFamily:()=>navigateTo('family'),
    onCloudRestored:()=>{
      // A signed-in account must not redirect an explicit homepage or plan
      // route to the family dashboard merely because session restore finished.
      if(initialRoute?.view==='welcome')return initialRoute.explicit===true;
      if(initialRoute?.view!=='plan')return false;
      if(!initialRoute.school){
        restoreNavigation(initialRoute);
        recordNavigation('replace');
        return true;
      }
      if(!siteConfig.schools[initialRoute.school])return false;
      if(initialRoute.profileId){
        const child=familyUI.profileById(initialRoute.profileId);
        if(!child||child.school!==initialRoute.school||
           child.grade!==initialRoute.grade)return false;
      }
      restoreNavigation(initialRoute);
      recordNavigation('replace');
      return true;
    }});

  if('scrollRestoration' in history)history.scrollRestoration='manual';
  window.addEventListener('popstate',event=>restoreNavigation(event.state));
  $('home-link').addEventListener('click',e=>{
    e.preventDefault();
    // On the guardian dashboard the logo is a safe "back to family top" action,
    // never an accidental trip to the public registration landing page.
    navigateTo(familyUI.isActive()||familyUI.hasCloudFamily()||
     (state.profileId&&familyUI.profileById(state.profileId))?'family':'welcome');
  });
  $('nav-home').addEventListener('click',()=>navigateTo('welcome'));
  $('nav-plan').addEventListener('click',()=>navigateTo('plan'));
  $('family-toggle').addEventListener('click',()=>navigateTo(familyUI.isActive()?'plan':'family'));
  $('landing-create-family').addEventListener('click',()=>accountUI.open({onboarding:true}));
  $('landing-open-plan').addEventListener('click',openGuestPicker);
  $('guest-plan-close').addEventListener('click',()=>closeGuestPicker());
  // Search inputs may consume Escape to clear their value before native dialog cancel.
  $('guest-plan-dialog').addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing&&guestPicker){e.preventDefault();e.stopPropagation();closeGuestPicker();}
  },true);
  $('guest-plan-dialog').addEventListener('cancel',e=>{e.preventDefault();closeGuestPicker();});
  $('guest-plan-dialog').addEventListener('close',()=>{if(guestPicker&&!$('guest-plan-dialog').open)closeGuestPicker();});
  $('school-back').addEventListener('click',()=>guestPicker?closeGuestPicker():navigateTo('welcome'));
  $('grade-back').addEventListener('click',()=>{if(guestPicker)guestSchoolBack();else{clearSchool();$('school-search').focus();}});
  initHomeworkHelper();
  initWordQuiz();
  $('back-this-week').addEventListener('click',()=>{viewingNextWeek=false;dayWasSelected=true;calendar=schoolCalendar(new Date(),siteConfig.school.timezone);state.day=calendar.weekday;renderShell();recordNavigation();scrollNewViewToTop();reload();});
  void showBuildVersion();
  document.title=`${brand.title} · Kristiansand`;
  document.documentElement.style.setProperty('--brand',brand.color);
  document.documentElement.style.setProperty('--accent',brand.accent);
  // The canonical Skoleuka lockup is already present in HTML so hydration
  // never swaps green plain text for the orange-accented wordmark.
  if(brand.title.toLocaleLowerCase('nb-NO')!=='skoleuka')
   $('brand-title').textContent=brand.title;
  if($('brand-subtitle').textContent!==brand.subtitle.toLocaleUpperCase('nb-NO'))
   $('brand-subtitle').textContent=brand.subtitle.toLocaleUpperCase('nb-NO');
  $('gate-school').textContent='';
  $('footer-school').textContent='Kristiansand';
  $('today').textContent=new Date().toLocaleDateString('nb-NO',{timeZone:siteConfig.school.timezone,weekday:'long',day:'numeric',month:'long'});
  $('week-label').textContent=`UKE ${calendar.week}`;
  $('welcome-week-number').textContent='Uke '+calendar.week;
  renderSchoolChoices();
  $('school-search').addEventListener('input',e=>renderSchoolChoices(e.target.value));
  document.addEventListener('click',e=>{
    const selectedSchool=e.target.closest('[data-school]');if(selectedSchool){if(guestPicker&&$('guest-plan-dialog').contains(selectedSchool))void chooseGuestSchool(selectedSchool.dataset.school);else selectSchool(selectedSchool.dataset.school);return;}
    const grade=e.target.closest('[data-grade]');if(grade){if(guestPicker&&$('guest-plan-dialog').contains(grade))chooseGuestGrade(grade.dataset.grade);else selectGrade(grade.dataset.grade);return;}
    const day=e.target.closest('[data-day]');if(day){dayWasSelected=true;state.day=Number(day.dataset.day);renderShell();recordNavigation('replace');return;}
    const sectionControl=e.target.closest('[data-report-section]');if(sectionControl){
      if(!state.school?.id||!state.grade)return;
      const section=sectionControl.dataset.reportSection;
      const plan=state.plan||{},profile=state.profileId?familyUI?.profileById(state.profileId):null;
      const homework=expandHomework(plan.homework||[]);
      const list={
        homework:homeworkDisplayGroups(homework).filter(group=>!profile||groupApplies(group.item,profile)).map(group=>({
          text:group.item?.text||group.item?.label||'',
          sourcePage:group.item?.sourcePage,
          homework:{index:group.index,subject:group.item?.subject||'',
            dueDay:DAYS.includes(group.item?.dueDay)?group.item.dueDay:'',
            repeatDay:DAYS.includes(group.item?.repeatDay)?group.item.repeatDay:''}
        })),
        bag:getBag().filter(item=>!profile||groupApplies(item,profile)).map(item=>({
          text:typeof item==='string'?item:item?.text||item?.label||'',sourcePage:item?.sourcePage
        })),
        program:(plan.days?.[DAYS[state.day]]?.events||[]).filter(item=>!profile||groupApplies(item,profile))
          .map(item=>({text:item?.title||'',sourcePage:item?.sourcePage})),
        notices:(plan.notices||[]).filter(item=>!profile||groupApplies(item,profile)).map(item=>({
          text:typeof item==='string'?item:item?.text||item?.detail||item?.title||'',
          sourcePage:item?.sourcePage
        })),
        vocabulary:quizItems(vocabularyForProfile(plan.vocabulary,profile)).filter(x=>x.language==='en')
          .map(item=>({text:item.word||'',sourcePage:item.sourcePage})),
        'vocabulary-nb':quizItems(vocabularyForProfile(plan.vocabulary,profile)).filter(x=>x.language==='nb')
          .map(item=>({text:item.word||'',sourcePage:item.sourcePage}))
      }[section];
      if(plan.sourceType==='family-upload'){familyUI.openScan(state.profileId,calendar);return;}
      if(list)issueReporter.open({
        contexts:[{school:state.school.id,grade:state.grade,
          year:plan.year||calendar.year,week:plan.week||calendar.week,pdf:plan.pdf||null}],
        kind:'wrong_interpretation',section,items:list.filter(x=>x.text)
      });
      return;
    }
    const tutor=e.target.closest('[data-helper-task]');if(tutor){
      const item=expandHomework(state.plan?.homework||[])[Number(tutor.dataset.helperTask)];
      if(item)openHomeworkHelper({text:item.text,subject:item.subject,grade:state.grade});
      return;
    }
    if(e.target.closest('#undo-mission'))setChecked('mission',0,'all',false);
    const widen=e.target.closest('[data-special-widen]');if(widen){
      const index=Number(widen.dataset.specialIndex),axis=widen.dataset.specialWiden;
      const adjustments=state.specialAdjustments.get(index)||{horizontal:0,vertical:0};
      if(['horizontal','vertical'].includes(axis))adjustments[axis]=Math.min(4,adjustments[axis]+1);
      state.specialAdjustments.set(index,adjustments);
      widen.disabled=adjustments[axis]>=4;
      if(state.specialKey)void renderSpecialPdfPages(state.specialKey);
      return;
    }
    const show=e.target.closest('[data-special-expand]');if(show){
      const index=Number(show.dataset.specialExpand);
      if(state.expandedSpecial.has(index))state.expandedSpecial.delete(index);else state.expandedSpecial.add(index);
      const expanded=state.expandedSpecial.has(index);
      show.setAttribute('aria-expanded',String(expanded));
      show.textContent=expanded?'↙ Vis utsnittet':'↗ Vis hele PDF-siden';
      if(state.specialKey)void renderSpecialPdfPages(state.specialKey);
    }
  });
  document.addEventListener('change',e=>{
    const el=e.target.closest('input[data-check]');if(el)setChecked(el.dataset.check,el.dataset.index,el.dataset.progressDay,el.checked);
  });
  $('guardian-scan-plan').addEventListener('click',()=>{if(state.profileId&&!$('guardian-scan-plan').hidden)familyUI.openScan(state.profileId,calendar);});
  $('plan-back-family').addEventListener('click',()=>navigateTo('family'));
  $('guardian-plan-profiles').addEventListener('click',event=>{
    const button=event.target.closest('button[data-guardian-profile]');
    if(!button||button.dataset.guardianProfile===state.profileId)return;
    const profile=familyUI.profileById(button.dataset.guardianProfile);
    if(!profile)return;
    openFamilyProfile(profile,{upcoming:viewingNextWeek,
      cachedPlan:familyUI.cachedReadyPlan(profile.id),
      preserveDay:true,preserveScroll:true});
    // The selected control is recreated by renderShell: restore keyboard focus
    // without moving the scrolled page unexpectedly.
    requestAnimationFrame(()=>{
      const selected=[...$('guardian-plan-profiles').querySelectorAll('button')]
        .find(item=>item.dataset.guardianProfile===profile.id);
      selected?.focus({preventScroll:true});
    });
  });
  $('guardian-plan-summary').addEventListener('click',event=>{
    const button=event.target.closest('button[data-guardian-jump]');
    if(!button||$('plan-body').hidden)return;
    const ids={school:'program-title',packing:'bag-title',
      homework:'homework-title',notices:'notices-panel'};
    const id=ids[button.dataset.guardianJump];if(!id)return;
    if(id==='notices-panel')$('notices-panel').open=true;
    $(id)?.scrollIntoView({block:'start',behavior:'auto'});
  });
  $('plan-child-app-qr').addEventListener('click',()=>{
   if(state.profileId)familyUI.openChildInvite(state.profileId);
  });
  $('change-grade').addEventListener('click',clearGrade);
  $('change-school').addEventListener('click',clearSchool);
  $('mobile-change-grade').addEventListener('click',()=>{$('mobile-selection-menu').open=false;clearGrade();});
  $('mobile-change-school').addEventListener('click',()=>{$('mobile-selection-menu').open=false;clearSchool();});
  const reportCurrentPlan=()=>{
    if(!state.school?.id||!state.grade)return;
    if(state.plan?.sourceType==='family-upload'){familyUI.openScan(state.profileId,calendar);return;}
    issueReporter.open({contexts:[{school:state.school.id,grade:state.grade,
     year:state.plan?.year||calendar.year,week:state.plan?.week||calendar.week,
     pdf:state.plan?.pdf||null}],kind:'wrong_interpretation'});
  };
  $('report-plan-issue').addEventListener('click',reportCurrentPlan);
  $('feedback-report-issue').addEventListener('click',reportCurrentPlan);
  $('reload').addEventListener('click',reload);
  $('feedback-retry').addEventListener('click',()=>state.plan?.aiStatus==='processing'?reload({quiet:true,statusOnly:true}):reload());
  const savedSchool=storageRead(schoolSelectionKey());
  // Route is known before cloud account restoration finishes. Keep the correct
  // section visible instead of briefly painting the plan and welcome pages.
  let previousView=initialRoute?.view||null;
  if(!previousView)try{previousView=sessionStorage.getItem(LAST_VIEW_KEY);}catch{}
  if(initialRoute?.view==='plan'&&initialRoute.school&&
     validSchool(initialRoute.school,siteConfig.schools)){
    restoreNavigation(initialRoute);
  }else if(previousView==='family'||(familyUI.hasProfiles()&&
           (previousView!=='welcome'||initialRoute?.explicit!==true))){
    primaryView='plan';familyUI.enter();
  }else if(previousView==='welcome'){
    primaryView='welcome';renderShell();
  }else if(validSchool(savedSchool,siteConfig.schools)){
    primaryView='plan';selectSchool(savedSchool,{restore:true});
  }else renderShell();
  // A saved guardian session is restored asynchronously. Keep the neutral
  // first-paint loading shell visible until account, family and children have
  // been resolved. Otherwise the temporary 0-child guest dashboard flashes.
  // Guest users have no network wait and can render immediately.
  const hasSavedSession=Boolean(storageRead(SESSION_KEY));
  const startupStarted=performance.now();
  const finishStartup=()=>{
   if(navigationReady)return;
   const startupSnapshot=!hasSavedSession&&initialRoute?.view==='plan'&&initialRoute.profileId?
    initialRoute:{...navigationSnapshot(),explicit:initialRoute?.explicit===true};
   try{
    sessionStorage.setItem(LAST_VIEW_KEY,startupSnapshot.view);
    sessionStorage.setItem(LAST_ROUTE_KEY,JSON.stringify(startupSnapshot));
   }catch{}
   // Preserve the final route as the native Back button's base.
   try{history.replaceState(startupSnapshot,'',location.href);}catch{}
   navigationReady=true;
   document.documentElement.classList.add('skoleuka-route-ready');
   if(hasSavedSession)console.info('skoleuka.first_paint',JSON.stringify({readyMs:Math.round(performance.now()-startupStarted)}));
  };
  if(hasSavedSession){
   // Account restoration handles offline/error cases and always settles.
   void accountUI.ready.then(finishStartup,finishStartup);
  }else finishStartup();
  // If a tablet or fridge display stays open, refresh on week/date rollover.
  setInterval(()=>{
    const next=schoolCalendar(new Date(),siteConfig.school.timezone);
    // Respect the selected upcoming week until it becomes the current week.
    const target=viewingNextWeek?
      schoolCalendar(new Date(Date.now()+7*86400_000),siteConfig.school.timezone):next;
    const upcomingNowCurrent=viewingNextWeek&&next.week===calendar.week&&next.year===calendar.year;
    if(upcomingNowCurrent||target.week!==calendar.week||target.year!==calendar.year||
       (!viewingNextWeek&&target.today!==calendar.today)){
      calendar=upcomingNowCurrent?next:target;
      if(upcomingNowCurrent)viewingNextWeek=false;
      dayWasSelected=false;state.day=viewingNextWeek?0:currentChoice().day;
      $('week-label').textContent=`UKE ${calendar.week}`;
      $('welcome-week-number').textContent='Uke '+next.week;
      $('today').textContent=new Date().toLocaleDateString('nb-NO',{timeZone:siteConfig.school.timezone,weekday:'long',day:'numeric',month:'long'});
      if(familyUI?.isActive()){renderShell();familyUI.refresh();}
      else if(state.grade){renderShell();reload();}
    }else if(familyUI?.isActive())familyUI.refresh();
    else if(state.grade)reload();
  },60*60*1000);
}
boot();
