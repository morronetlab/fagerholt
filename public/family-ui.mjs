import {initScanPlanUI,scanCapability,readFamilyScan,shouldShowScan} from './scan-plan-ui.mjs?v=20261210-3';
import {qualityWarning} from './shared/quality-warning.mjs';
/** Device-local family UI; one source-grounded weekly plan per class. */
import {siteConfig} from './site-config.mjs';
import {initSchoolWeather} from './shared/school-weather-ui.mjs';
import {initChildPairingUI} from './child-pairing-ui.mjs';
import {initGuardianPreview} from './guardian-preview.mjs';
import {childSetupInfo} from './shared/child-setup-state.mjs';
import {planAvailability} from './shared/plan-availability.mjs';
import {activityOccurrences} from './shared/family-activities.mjs';
import {initFamilyActivitiesUI} from './family-activities-ui.mjs';
import {familyWeekCalendar,schoolCalendar,DAYS,dayDate} from './shared/calendar.mjs';
import {FAMILY_STORAGE_KEY,FAMILY_MAX_PROFILES,readFamily,familyDocument,putProfile,profileSummary,
 familyHighlights,schoolDayIndices,childProgressKey} from './shared/family-core.mjs';
import {quizItems,buildQuizRounds} from './shared/word-quiz-core.mjs';
import {practiceKey,restorePractice,practiceSummary} from './shared/word-practice-core.mjs';
import {taskFingerprint} from './shared/cloud-account.mjs';
import {packingFingerprint} from './shared/packing-fingerprint.mjs';
import {scopedPackingItems} from './barn/child-learning.mjs';
import {vocabularyForProfile} from './shared/group-scope.mjs';
import {contentCategoryLabel} from './shared/content-categories.mjs';
import {expandHomework} from './shared/homework-view.mjs';
import {practicalHighlights} from './shared/practical-highlights.mjs';
import {priorityKey,applyPracticalPriority} from './shared/practical-priority.mjs';
import {practicalDigest} from './shared/practical-digest.mjs';
import {calendarHighlights} from './shared/school-calendar-highlights.mjs';
import {buildFamilyWeekAgenda} from './shared/family-week-agenda.mjs';
import {focusedFamilyCalendar} from './shared/family-calendar-viewport.mjs';
import {buildFamilyAssistant} from './shared/family-assistant.mjs';
import {buildHomeworkPlanner} from './shared/family-homework-planner.mjs';
import {approvedPlannerModel,scheduleRows,cleanAssignments} from './shared/family-homework-schedule.mjs';
import {homeworkPlannerMarkup} from './shared/family-homework-planner-html.mjs';
import {peekSchoolForecast,needsSchoolForecast,loadSchoolForecast} from './shared/school-forecast-cache.mjs';
import {buildTomorrowBriefing,selectBriefingDay} from './shared/tomorrow-briefing.mjs';
import {initFamilyMobileUI} from './family-mobile.mjs';
import {firstRunGuideState} from './shared/first-run-guide.mjs';
import {calendarDateModel} from './shared/family-calendar-v3.mjs';
import {weekForDate,sameCalendarWeek,shiftCalendarDate,calendarMonthDays,calendarWeekLabel,calendarMonthLabel,browseCalendarWeek,calendarBrowseBounds,calendarCanShift,calendarVisibleWeeks} from './shared/family-calendar-navigation.mjs?v=20261210-31';
import {calendarV3Markup,calendarDetailMarkup} from './shared/family-calendar-v3-html.mjs?v=20261210-31';
import {familyAgendaMarkup,familyAgendaItemHtml} from './shared/family-week-agenda-html.mjs';
import {routeFamilyOverview} from './shared/family-overview-routing.mjs';
import {FAMILY_OVERVIEW_BATCH_MS,holdInitialHighlights,readCalendarCache,storeCalendarCache,cacheableCalendar,stableHighlightOrder,highlightIdentity} from './shared/family-overview-load.mjs';
import {readPublicPlanSnapshot,storePublicPlanSnapshot} from './shared/public-plan-snapshot.mjs';

const el=id=>document.getElementById(id);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=k=>{try{return localStorage.getItem(k);}catch{return null;}};
const write=(k,v)=>{try{localStorage.setItem(k,v);return true;}catch{return false;}};
const getJson=async(url,timeout=40000)=>{
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),timeout);
 try{const response=await fetch(url,{signal:abort.signal});
  if(!response.ok)throw Error('Skoledata utilgjengelig ('+response.status+').');
  return response.json();
 }finally{clearTimeout(timer);}
};
function wordStatus(profile,plan,calendar){
 if(!plan?.vocabulary)return null;
 const items=quizItems(vocabularyForProfile(plan.vocabulary,profile));
 let total=0,attempted=0,weak=0;
 for(const language of ['en','nb']){
  const rounds=buildQuizRounds(items,language);
  if(!rounds.length)continue;
  const key=practiceKey({school:profile.school,grade:profile.grade,year:calendar.year,
   week:calendar.week,childId:profile.id},language,items);
  const progress=practiceSummary(restorePractice(read(key),rounds),rounds);
  total+=progress.total;attempted+=progress.done;weak+=progress.weak;
 }
 return total?{total,attempted,weak}:null;
}
export function initFamilyUI({onModeChange,onOpenProfile,onOpenSingle,onReportIssue,onChildAppStatusChange=()=>{},onScanChanged=()=>{}}){
 let active=false,profiles=readFamily(read(FAMILY_STORAGE_KEY),siteConfig.schools);
 const homeworkDialog=el('family-homework-dialog');
 const schoolWeather=initSchoolWeather({host:el('family-school-weather')});
 let homeworkFilter='remaining',homeworkChild='',homeworkReturnFocus=null;
 const homeworkSaving=new Set(),plannerManual=new Map();
 let plannerScope='',plannerModel=null,plannerRows=null,plannerLoading=false,plannerSaving=false,plannerDraft=true,plannerError='',plannerGeneration=0;
 const resetPlanner=()=>{plannerGeneration++;plannerManual.clear();plannerModel=null;plannerScope='';plannerRows=null;plannerLoading=false;plannerSaving=false;plannerDraft=true;plannerError='';el('family-homework-planner').open=false;};
 const mobileUI=initFamilyMobileUI();
 let mobileMoreOpen=new Set(),childAppMenusOpen=new Set();
 const FIRST_RUN_KEY='skoleuka.first-run-guide.v1';
 let firstRunFamilyId='';
 try{firstRunFamilyId=sessionStorage.getItem(FIRST_RUN_KEY)||'';}catch{}
 let cloud=null,cloudChecks=new Map(),bagChecks=new Map(),focus='next',lastSynced=null,syncError='';
 const guardianPreview=initGuardianPreview({getCloud:()=>cloud,getCalendar:()=>calendar()});
 let scanAvailable=false;
 const scanUI=initScanPlanUI({getCloud:()=>cloud,onChanged:(profile,cal)=>{if(active)void fetchPlans();else onScanChanged(profile,cal);}});
 let initialProgressPending=false;
 // A stale read must not overwrite optimistic child/guardian writes.
 let cloudReadSequence=0,cloudWriteRevision=0,cloudWrites=0,cloudResyncPending=false;
 let lastAutoProgressCheck=0;
 // Public/guest family mode still needs the bottom navigation. Only a
 // signed-in family account uses the three dashboard tabs exclusively.
 const syncCloudChrome=()=>{
  // Account navigation depends on whether a guardian has a family, even
  // while looking at an individual child's plan (when the family view is inactive).
  document.body.classList.toggle('family-account-ready',Boolean(cloud?.familyId));
  document.body.classList.toggle('family-cloud-active',Boolean(active&&cloud?.familyId));
 };
 const plans=new Map(),loading=new Set(),errors=new Map();
 // Public municipal dates are independent of individual PDF availability.
 const calendars=new Map(),calendarFetchAt=new Map(),calendarInFlight=new Set();
 const calendarStage=new Map();
 // Keep child cards interactive while briefly batching first reminders paint.
 let overviewBatch=null,overviewTimer=null,lastReminderOrder=null;
 const previousHtml=new Map();
 const setHtml=(id,markup)=>{
  if(previousHtml.get(id)===markup)return;
  el(id).innerHTML=markup;previousHtml.set(id,markup);
 };
 const clearOverviewTimer=()=>{if(overviewTimer)clearTimeout(overviewTimer);overviewTimer=null;};
 function releaseOverviewIfReady(){
  if(!overviewBatch||overviewBatch.pairs.size)return;
  const cal=calendar();
  if(overviewBatch.schools.some(s=>!cacheableCalendar(calendars.get(s),s,cal.year,cal.week)))return;
  clearOverviewTimer();overviewBatch=null;render();
 }
 let sourceHealth=null,sourceHealthFetchedAt=0,sourceHealthBusy=false;
 // Poll one server-side AI job per unique school/grade, not once per child.
 const pendingJobs=new Map(),pollTimers=new Map(),autoRetries=new Map();
 const priorityStates=new Map(),priorityTimers=new Map();
 let run=0,editing=null,gradeRun=0,lastPlanCheckAt=0,loadedWeekKey=null,showAllHighlights=false;
 let agendaChildId='',showWeekend=false,showAllTomorrow=false,lastTomorrowBriefing=null;
 let calendarEntries=new Map(),calendarReturnFocus=null;
 let calendarBrowseDate=null,calendarBrowseMode='week';
 const browseMunicipal=new Map(),browseMunicipalRequests=new Map(),previewPlans=new Map();
 let previewScope='',previewBusy=false,previewFetchedAt=0;
 const browseKey=(school,w)=>school+'|'+weekKey(w);
 const nextWeekOf=now=>weekForDate(dayDate(now.year,now.week,7));
 const calendarDetail=el('family-calendar-detail');
 let tomorrowDisplayedKey=null,importantDisplayedKey=null;
 // Do not publish an incomplete "tomorrow" list while the first PDF,
 // activity or municipal-calendar source is still being resolved.
 function overviewContentKey(now){
  return weekKey(now)+'|'+profiles.map(p=>p.id+':'+p.school+':'+p.grade).join(',');
 }
 function overviewSourcesPending(now){
  if(!profiles.length)return false;
  const key=weekKey(now);
  if(loadedWeekKey!==key||loading.size||activityUI.isLoading())return true;
  return [...new Set(profiles.map(p=>p.school))].some(school=>{
   const marker=school+'|'+key;
   return calendarInFlight.has(marker)&&
    !cacheableCalendar(calendars.get(school),school,now.year,now.week);
  });
 }
 let expandedChildren=new Set(),expandedPacking=new Set();
 let reportCards=[];
 const AUTO_CHECK_MS=15*60_000, RETRY_COOLDOWN_MS=5*60_000+5000;
 const pairOf=p=>p.school+'|'+p.grade;
 const pairProfiles=pair=>profiles.filter(p=>pairOf(p)===pair);
 const pollDelay=attempt=>Math.min(15000,4000+Math.max(0,attempt)*1500);
 function stopPollTimers(){
  for(const timer of pollTimers.values())clearTimeout(timer);
  pollTimers.clear();
  for(const timer of priorityTimers.values())clearTimeout(timer);
  priorityTimers.clear();
 }
 const priorityIdentity=plan=>[plan.pdf,plan.createdAt||'',plan.year,plan.week].join('|');
 function schedulePriority(pair,plan,sequence,delay=4000){
  if(!active||sequence!==run||document.visibilityState==='hidden')return;
  const timer=priorityTimers.get(pair);if(timer)clearTimeout(timer);
  priorityTimers.set(pair,setTimeout(()=>{
   priorityTimers.delete(pair);void fetchPriority(pair,plan,sequence);
  },delay));
 }
 async function fetchPriority(pair,plan,sequence){
  if(!active||sequence!==run||!plan?.practicalPriorityToken)return;
  const identity=priorityIdentity(plan),old=priorityStates.get(pair);
  if(old?.identity!==identity)return;
  let response;
  try{response=await getJson('/api/practical-priority?job='+
    encodeURIComponent(plan.practicalPriorityToken),26000);}
  catch{response={status:'unavailable'};}
  if(!active||sequence!==run||priorityStates.get(pair)?.identity!==identity)return;
  if(response.status==='ready'&&response.scores&&typeof response.scores==='object'){
   priorityStates.set(pair,{identity,status:'ready',scores:response.scores});
   render();
  }else if(response.status==='processing'){
   const attempt=(old.attempt||0)+1;
   priorityStates.set(pair,{identity,status:'processing',attempt});
   if(attempt<8)schedulePriority(pair,plan,sequence,Math.min(10000,3000+attempt*1000));
  }else{
   priorityStates.set(pair,{identity,status:'unavailable'});
  }
 }
 function requestPriority(pair,plan,sequence){
  const old=priorityStates.get(pair),identity=priorityIdentity(plan||{});
  if(plan?.aiStatus!=='ready'||!plan.practicalPriorityToken){
   priorityStates.delete(pair);return;
  }
  if(old?.identity===identity&&old.status==='ready')return;
  if(old?.identity===identity&&priorityTimers.has(pair))return;
  priorityStates.set(pair,{identity,status:'processing',attempt:0});
  void fetchPriority(pair,plan,sequence);
 }

 const calendar=()=>familyWeekCalendar(new Date(),'Europe/Oslo');
 const activityUI=initFamilyActivitiesUI({getProfiles:()=>profiles,getCloud:()=>cloud,getCalendar:calendar,
  onChange:()=>{if(active)render();}});
 const childPairingUI=initChildPairingUI({getCloud:()=>cloud,onStatusChange:()=>{
  if(active)render();
  onChildAppStatusChange();
 }});
 const weekKey=now=>now.year+'-'+String(now.week).padStart(2,'0');
 async function refreshSourceHealth(){
  if(!active||sourceHealthBusy||Date.now()-sourceHealthFetchedAt<20*60_000)return;
  sourceHealthBusy=true;
  try{
   sourceHealth=await getJson('/api/source-health',9000);
   sourceHealthFetchedAt=Date.now();
  }catch{sourceHealth={status:'unavailable',stale:true};sourceHealthFetchedAt=Date.now();}
  finally{sourceHealthBusy=false;if(active)render();}
 }
 async function fetchCalendars(){
  void refreshSourceHealth();
  if(!active||!profiles.length)return;
  const now=calendar(),week=weekKey(now);
  for(const school of new Set(profiles.map(p=>p.school))){
   const marker=school+'|'+week;
   const current=calendars.get(school);
   if(calendarInFlight.has(marker)||
      cacheableCalendar(current,school,now.year,now.week)&&
      Date.now()-(calendarFetchAt.get(marker)||0)<15*60_000){
    releaseOverviewIfReady();continue;
   }
   let stored=null;
   try{stored=readCalendarCache(sessionStorage,school,now.year,now.week);}catch{}
   if(stored){
    calendars.set(school,stored);calendarFetchAt.set(marker,Date.now());
    calendarStage.set(marker,2);releaseOverviewIfReady();render();continue;
   }
   calendarInFlight.add(marker);
   calendarStage.set(marker,0);
   void (async()=>{
    const url='/api/school-calendar?school='+encodeURIComponent(school)+
     '&year='+now.year+'&week='+now.week;
    const accept=(response,stage)=>{
     if(!active||weekKey(calendar())!==week||
        !cacheableCalendar(response,school,now.year,now.week)||
        (calendarStage.get(marker)||0)>stage)return;
     calendarStage.set(marker,stage);
     calendars.set(school,response);
     // Only public dates, scoped to this school and week, are retained.
     try{storeCalendarCache(sessionStorage,response,school,now.year,now.week);}catch{}
     calendarFetchAt.set(marker,Date.now());
     releaseOverviewIfReady();render();
    };
    // Fast official reserve copy first; the regular live-checked response
    // runs in parallel and supersedes it even if it resolves earlier.
    const snapshot=getJson(url+'&mode=snapshot',4000).then(
     response=>accept(response,1)).catch(()=>{});
    const live=getJson(url,12500).then(
     response=>accept(response,2)).catch(()=>{});
    await Promise.allSettled([snapshot,live]);
    calendarInFlight.delete(marker);
    if(!active||weekKey(calendar())!==week)return;
    if(!cacheableCalendar(calendars.get(school),school,now.year,now.week)){
     calendars.set(school,{schoolId:school,year:now.year,week:now.week,
      sourceStatus:'unavailable',events:[]});
     calendarFetchAt.set(marker,Date.now()-50*60_000);
    }
    releaseOverviewIfReady();render();
   })();
  }
 }
 const byId=id=>profiles.find(p=>p.id===id);
 function cachedReadyPlan(p){
  const plan=plans.get(p.id),now=calendar();
  // Only pass source-verified AI plans, not old/provisional parser results.
  if(plan?.sourceType==='family-upload'&&plan.guardianApproved&&plan.year===now.year&&plan.week===now.week)return plan;
  return plan?.parser==='ai'&&plan?.aiStatus==='ready'&&plan.homeworkSourceVersion===3&&plan.feedbackSourceRepairVersion===2&&
   plan.status==='ok'&&plan.week===now.week&&plan.year===now.year?plan:null;
 }
 function openChildProfile(p){
  onOpenProfile(p,{upcoming:calendar().upcoming,cachedPlan:cachedReadyPlan(p)});
 }
 const setStatus=message=>{el('family-form-status').textContent=message||'';};
 const persist=()=>{
  if(cloud)return;
  if(!write(FAMILY_STORAGE_KEY,familyDocument(profiles)))
   setStatus('Lagring er blokkert i nettleseren. Endringene kan forsvinne.');
 };
 const cloudKey=(p,task,now)=>taskFingerprint({school:p.school,grade:p.grade,
   year:now.year,week:now.week,task});
 const cloudIsChecked=(p,task,now)=>cloudChecks.get(p.id)?.get(cloudKey(p,task,now))===true;
 const bagKey=(p,item,now,day)=>packingFingerprint({school:p.school,grade:p.grade,
  year:now.year,week:now.week,day,item});
 const cloudBagChecked=(p,item,now,day)=>bagChecks.get(p.id)?.get(bagKey(p,item,now,day))===true;
 async function syncCloud(){
  if(!cloud)return;
  if(cloudWrites){cloudResyncPending=true;return;}
  const current=cloud,now=calendar(),revision=cloudWriteRevision;
  const readSequence=++cloudReadSequence;
  try{
   const [rows,bags]=await Promise.all([
    current.client.progress(current.familyId,now.year,now.week),
    current.client.packingProgress(current.familyId,now.year,now.week)
   ]);
   if(cloud!==current||readSequence!==cloudReadSequence)return;
   if(cloudWrites||revision!==cloudWriteRevision){
    cloudResyncPending=true;
    if(!cloudWrites)void syncCloud();
    return;
   }
   cloudChecks=new Map();bagChecks=new Map();
   syncError='';lastSynced=new Date();initialProgressPending=false;
   for(const row of rows){
    if(!cloudChecks.has(row.child_id))cloudChecks.set(row.child_id,new Map());
    cloudChecks.get(row.child_id).set(row.task_key,row.completed);
   }
   for(const row of bags){
    if(!bagChecks.has(row.child_id))bagChecks.set(row.child_id,new Map());
    bagChecks.get(row.child_id).set(row.task_key,row.completed);
   }
   render();
  }catch(error){
   if(cloud!==current||readSequence!==cloudReadSequence)return;
   if(cloudWrites||revision!==cloudWriteRevision){
    cloudResyncPending=true;
    if(!cloudWrites)void syncCloud();
    return;
   }
   initialProgressPending=false;
   syncError='Kunne ikke synkronisere: '+error.message;render();
  }
 }
 function finishCloudWrite(){
  cloudWrites=Math.max(0,cloudWrites-1);
  if(!cloudWrites&&cloudResyncPending){cloudResyncPending=false;void syncCloud();}
 }
 async function updateCloud(p,task,checked){
  if(!cloud)throw Error('Ingen familiekonto aktiv.');
  if(initialProgressPending)throw Error('Venter på synkronisering av lekser.');
  const current=cloud,now=calendar(),key=cloudKey(p,task,now);
  cloudWrites++;cloudWriteRevision++;
  const previous=cloudChecks.get(p.id)?.get(key);
  if(!cloudChecks.has(p.id))cloudChecks.set(p.id,new Map());
  cloudChecks.get(p.id).set(key,checked);render();
  try{
   await current.client.setTask({familyId:current.familyId,childId:p.id,
    year:now.year,week:now.week,key,completed:checked});
   lastSynced=new Date();syncError='';render();
  }catch(error){
   if(previous===undefined)cloudChecks.get(p.id)?.delete(key);
   else cloudChecks.get(p.id)?.set(key,previous);
   render();throw error;
  }finally{finishCloudWrite();}
 }
 async function updateBag(p,item,day,checked){
  if(!cloud)throw Error('Ingen familiekonto aktiv.');
  if(initialProgressPending)throw Error('Venter på synkronisering av pakkeliste.');
  const current=cloud,now=calendar(),key=bagKey(p,item,now,day);
  cloudWrites++;cloudWriteRevision++;
  const previous=bagChecks.get(p.id)?.get(key);
  if(!bagChecks.has(p.id))bagChecks.set(p.id,new Map());
  bagChecks.get(p.id).set(key,checked);render();
  try{
   await current.client.setPacking({familyId:current.familyId,childId:p.id,
    year:now.year,week:now.week,key,completed:checked});
   lastSynced=new Date();syncError='';render();
  }catch(error){
   if(previous===undefined)bagChecks.get(p.id)?.delete(key);
   else bagChecks.get(p.id)?.set(key,previous);
   render();throw error;
  }finally{finishCloudWrite();}
 }
 function getSummaries(){
  const now=calendar(),summaries=new Map();
  for(const p of profiles)summaries.set(p.id,profileSummary(p,plans.get(p.id),now,read,cloud?cloudIsChecked:null,
   cloud?cloudBagChecked:null));
  return {now,summaries};
 }
 function plannerIdentity(now){return [cloud?.familyId||'local',cloud?.client?.session?.user?.id||'',now.year,now.week,profiles.map(p=>[p.id,p.school,p.grade,p.group].join(':')).sort().join(',')].join('|');}
 async function loadPlanner(now){
  if(!cloud||plannerLoading||plannerSaving)return;
  const context=cloud,scope=plannerScope,seq=++plannerGeneration;
  plannerLoading=true;plannerError='';plannerRows=null;plannerManual.clear();
  try{
   const rows=await context.client.homeworkSchedule(context.familyId,now.year,now.week);
   if(seq!==plannerGeneration||context!==cloud||scope!==plannerIdentity(calendar()))return;
   if(!Array.isArray(rows))throw Error('Ugyldig svar');
   plannerRows=rows.filter(row=>profiles.some(p=>p.id===row.child_id)&&row.school_year===now.year&&row.school_week===now.week);
   plannerDraft=!plannerRows.length;
  }catch{if(seq===plannerGeneration)plannerError='Kunne ikke hente delt lekseplan. Prøv igjen.';}
  finally{if(seq===plannerGeneration){plannerLoading=false;const {now,summaries}=getSummaries();renderPlanner(now,summaries);}}
 }
 async function savePlanner(clear=false){
  const {now,summaries}=getSummaries();
  if(!cloud||plannerLoading||plannerSaving||!plannerRows||plannerScope!==plannerIdentity(now))return;
  if(clear&&!window.confirm('Fjerne den delte lekseplanen for alle barna denne uka?'))return;
  if(!clear&&(!plannerDraft||!plannerModel||plannerModel.missing||plannerModel.approved||!plannerModel.entries.some(x=>x.date)))return;
  const context=cloud,seq=++plannerGeneration,scope=plannerScope;
  const rows=clear?[]:scheduleRows(plannerModel,profiles,now,context.familyId);
  // Keep already completed entries from the previous approval when editing.
  if(!clear)for(const old of plannerRows){
   const row=rows.find(r=>r.child_id===old.child_id),p=profiles.find(p=>p.id===old.child_id),summary=summaries.get(old.child_id);
   if(!row||!p||!summary?.ready)continue;
   for(const task of summary.tasks.filter(t=>t.checked)){
    const key=taskFingerprint({school:p.school,grade:p.grade,year:now.year,week:now.week,task:{...task,dueDay:task.sourceDueDay}});
    const day=cleanAssignments(old.assignments)[key];
    if(Number.isInteger(day))row.assignments[key]=day;
   }
  }
  plannerSaving=true;plannerError='';renderPlanner(now,summaries);
  try{
   const saved=clear?await context.client.clearHomeworkSchedule(context.familyId,now.year,now.week):await context.client.saveHomeworkSchedule(rows);
   if(seq!==plannerGeneration||context!==cloud||scope!==plannerIdentity(calendar()))return;
   if(!Array.isArray(saved)||(!clear&&saved.length!==rows.length))throw Error('Ufullstendig svar');
   plannerRows=clear?[]:saved;plannerDraft=clear;plannerManual.clear();
  }catch{if(seq===plannerGeneration)plannerError='Kunne ikke lagre. Hent lagret plan for å kontrollere status.';}
  finally{if(seq===plannerGeneration){plannerSaving=false;const {now,summaries}=getSummaries();renderPlanner(now,summaries);}}
 }
 function renderPlanner(now,summaries){
  const panel=el('family-homework-planner');
  if(!homeworkDialog.open||!panel.open)return;
  const scope=plannerIdentity(now);
  if(scope!==plannerScope){plannerGeneration++;plannerManual.clear();plannerScope=scope;plannerRows=null;plannerLoading=false;plannerSaving=false;plannerDraft=true;plannerError='';if(cloud)void loadPlanner(now);}
  const actualToday=schoolCalendar(new Date()).today;
  const ready=!cloud||Array.isArray(plannerRows);
  const approved=ready&&Boolean(cloud&&plannerRows.length&&!plannerDraft);
  const pending=initialProgressPending||Boolean(syncError)||homeworkSaving.size>0;
  plannerModel=approved?approvedPlannerModel({profiles,summaries,calendar:now,rows:plannerRows,actualToday}):
   buildHomeworkPlanner({profiles,summaries,activities:activityUI.isReady()?activityUI.getRows():[],calendar:now,actualToday,manual:plannerManual,pending:pending||!ready,activitiesUnavailable:!activityUI.isReady()});
  if(pending&&approved)plannerModel.missing=true;
  const valid=new Set(plannerModel.entries.map(x=>x.key));
  if(!plannerModel.missing&&!approved)for(const key of plannerManual.keys())if(!valid.has(key))plannerManual.delete(key);
  const focused=document.activeElement?.dataset?.plannerTask;
  setHtml('family-homework-planner-items',homeworkPlannerMarkup(plannerModel,{actualToday,childId:homeworkChild}));
  if(focused)Array.from(panel.querySelectorAll('[data-planner-task]')).find(x=>x.dataset.plannerTask===focused)?.focus({preventScroll:true});
  const busy=plannerLoading||plannerSaving;
  el('family-homework-planner-status').textContent=plannerError||(plannerLoading?'Henter delt lekseplan …':plannerSaving?'Lagrer …':approved?'Godkjent plan · delt med familien.':cloud?'Forslag – ikke delt før godkjenning.':'Kun denne appøkten.');
  for(const [name,show,disabled] of [['save',Boolean(cloud&&ready&&plannerDraft),busy||pending||plannerModel.missing||!plannerModel.entries.some(x=>x.date)],['edit',approved,busy||pending],['reload',Boolean(cloud),busy],['clear',Boolean(cloud&&plannerRows?.length),busy],['reset',!approved,busy||!plannerManual.size]]){
   const button=el('family-homework-planner-'+name);button.hidden=!show;button.disabled=Boolean(disabled);
  }
 }
 function renderHomeworkModal(now,summaries){
  if(!homeworkDialog.open)return;
  el('family-homework-week').textContent=' · UKE '+now.week+' · '+now.year;
  const ready=profiles.filter(p=>summaries.get(p.id)?.ready);
  const done=ready.reduce((n,p)=>n+summaries.get(p.id).done,0);
  const total=ready.reduce((n,p)=>n+summaries.get(p.id).total,0);
  el('family-homework-total').textContent=done+' av '+total;
  const pct=total?Math.round(100*done/total):0;
  el('family-homework-percent').textContent=pct+' %';
  el('family-homework-track-fill').style.width=pct+'%';
  const childSelect=el('family-homework-child'),selected=homeworkChild;
  childSelect.replaceChildren();
  const all=document.createElement('option');all.value='';all.textContent='Alle barn';childSelect.append(all);
  for(const p of profiles){
   const option=document.createElement('option');option.value=p.id;option.textContent=p.name;
   childSelect.append(option);
  }
  homeworkChild=profiles.some(p=>p.id===selected)?selected:'';
  childSelect.value=homeworkChild;
  renderPlanner(now,summaries);
  for(const button of homeworkDialog.querySelectorAll('[data-homework-filter]'))
   button.setAttribute('aria-pressed',String(button.dataset.homeworkFilter===homeworkFilter));
  const unavailable=profiles.filter(p=>!summaries.get(p.id)?.ready).map(p=>p.name);
  el('family-homework-status').textContent=initialProgressPending?'Synkroniserer lekser. Avkryssing er midlertidig låst.':
   unavailable.length?'Ukeplan er ikke klar for '+unavailable.join(', ')+'. Oversikten kan være ufullstendig.':'';
  const sections=profiles.filter(p=>!homeworkChild||p.id===homeworkChild).map(p=>{
   const summary=summaries.get(p.id);
   const header='<div class="family-homework-child-heading"><h3>'+escape(p.name)+'</h3>'+
    (summary?.ready?'<small>'+summary.done+' av '+summary.total+' fullført</small>':'')+'</div>';
   if(!summary?.ready)return '<section>'+header+'<p class="family-homework-empty">Ukeplanen er ikke tilgjengelig ennå.</p></section>';
   const tasks=summary.tasks.filter(task=>homeworkFilter==='all'||
     (homeworkFilter==='remaining'?!task.checked:task.checked)).sort((a,b)=>{
      const dayA=DAYS.indexOf(a.dueDay),dayB=DAYS.indexOf(b.dueDay);
      return (dayA<0?8:dayA)-(dayB<0?8:dayB)||a.index-b.index;
     });
   const cards=tasks.map(task=>{
    const due=task.repeatDay||task.dueDay;
    const disabled=Boolean(cloud&&initialProgressPending)||homeworkSaving.has(p.id+':'+task.index);
    return '<article class="family-homework-task'+(task.checked?' is-done':'')+'">'+
     '<div class="family-homework-tags">'+
      (task.subject?'<span class="family-homework-tag">'+escape(task.subject)+'</span>':'')+
      (due?'<span class="family-homework-tag family-homework-due">'+escape(task.repeatDay?'Daglig · '+due:'Til '+due.toLowerCase())+'</span>':'')+
     '</div><label><input type="checkbox" data-modal-homework-child="'+escape(p.id)+
     '" data-modal-homework-index="'+task.index+'" '+(task.checked?'checked ':'')+
     (disabled?'disabled ':'')+'aria-label="Lekse for '+escape(p.name)+'">'+
     '<span>'+escape(task.text||task.label||'')+'</span></label>'+
     '<div class="family-homework-task-actions"><button type="button" class="sk-action sk-action--navigate" data-modal-homework-open="'+escape(p.id)+'">Åpne ukeplan →</button></div></article>';
   }).join('');
   return '<section>'+header+(cards?'<div class="family-homework-task-grid">'+cards+'</div>':
    '<p class="family-homework-empty">'+(homeworkFilter==='remaining'?'Ingen gjenstående lekser 🎉':'Ingen lekser i denne visningen.')+'</p>')+'</section>';
  }).join('');
  el('family-homework-items').innerHTML=sections||'<p class="family-homework-empty">Ingen barn lagt til.</p>';
 }
 async function changeHomeworkCheck(p,index,value){
  if(!Number.isInteger(index)||index<0)return;
  const task=expandHomework(plans.get(p.id)?.homework||[])[index];
  if(!task)return;
  if(cloud){
   if(initialProgressPending)return;
   const key=p.id+':'+index;
   if(homeworkSaving.has(key))return;
   homeworkSaving.add(key);
   try{await updateCloud(p,task,value);}
   catch(error){el('family-load-status').textContent='Endringen ble ikke lagret: '+error.message;}
   finally{homeworkSaving.delete(key);render();}
  }else{
   const now=calendar(),key=childProgressKey(p,now.year,now.week,'homework');
   let checked={};try{checked=JSON.parse(read(key)||'{}')||{};}catch{}
   checked[index]=value;
   if(!write(key,JSON.stringify(checked)))
    el('family-load-status').textContent='Kunne ikke lagre avkrysning lokalt.';
   render();
  }
 }
 function renderImportantNotices(model,notices){
  const now=calendar(),today=schoolCalendar(new Date()).today,key=overviewContentKey(now)+'|'+today;
  if(overviewSourcesPending(now)){
   if(importantDisplayedKey===key)return; // keep last verified content on refresh
   setHtml('family-important-cards','<p class="family-important-empty" role="status">'+
    'Samler viktige beskjeder fra skolen …</p>');
   el('family-mobile-important-more').hidden=true;
   el('family-important-count').hidden=true;
   return;
  }
  importantDisplayedKey=key;
  el('family-tomorrow-title').textContent='Viktige beskjeder';
  el('family-important-count').textContent=notices.visible.length+' beskjed'+(notices.visible.length===1?'':'er');
  el('family-important-count').hidden=notices.visible.length===0;
  const html=notices.visible.map(item=>{
   const when=item.date?new Intl.DateTimeFormat('nb-NO',{
    timeZone:'UTC',weekday:'long',day:'numeric',month:'short'
   }).format(new Date(item.date+'T12:00:00Z')):'Informasjon denne uka';
   return '<div class="family-important-entry" data-notice-timing="'+(item.date?'dated':'general')+'">'+
    '<span class="family-important-date">'+escape(when)+'</span>'+
    '<article class="family-important-summary"><strong>'+escape(item.displayTitle||item.title)+'</strong>'+
    '<small>'+escape(item.scope||'')+'</small>'+
    (item.preparation?'<small class="overview-preparation-status">'+escape(item.preparation.checked?'✓ Pakkeoppgave fullført':'Husk '+item.preparation.label)+'</small>':'')+
    '<details class="overview-source-details"><summary class="sk-action sk-action--disclosure">'+(item.displayTitle&&item.displayTitle!==(item.fullTitle||item.title)?'Les hele beskjeden':'Se kilde')+'</summary>'+
    (item.displayTitle&&item.displayTitle!==(item.fullTitle||item.title)?'<p>'+escape(item.fullTitle||item.title)+'</p>':'')+
    (item.source?.url&&/^https:\/\//i.test(item.source.url)?'<a class="sk-action sk-action--link" target="_blank" rel="noopener noreferrer" href="'+escape(item.source.url)+'">Kilde: '+escape(item.source.name||'Skolens PDF')+' ↗</a>':'')+
    '</details></article></div>';
  }).join('');
  const message=!profiles.length?'Legg til barn for å se viktige skolebeskjeder.':
   model.missingProfiles.length===profiles.length?
    'Ukeplanene er ikke tilgjengelige ennå. Sjekk status for hvert barn.':
    'Ingen særskilte beskjeder å følge opp. Se alle skolebeskjeder og utstyr nedenfor.';
  setHtml('family-important-cards',html||
   '<p class="family-important-empty">'+escape(message)+'</p>');
  const moreButton=el('family-mobile-important-more');
  const hiddenPreviewCount=Math.max(0,notices.visible.length-2);
  const expanded=document.querySelector('#family-view .family-tomorrow')
   ?.classList.contains('mobile-important-expanded')||false;
  moreButton.hidden=hiddenPreviewCount===0;
  moreButton.dataset.moreCount=String(hiddenPreviewCount);
  moreButton.setAttribute('aria-expanded',String(expanded));
  moreButton.textContent=expanded?'Vis færre':'Vis '+hiddenPreviewCount+' til';
  // Full checklist is separate from the compact preview, not another
  // "show more important notices" button.
  el('family-practical-label').textContent=el('family-practical-details').open?
   'Skjul beskjeder og praktisk informasjon':'Alle beskjeder og praktisk informasjon';
 }
 function renderTomorrowBriefing(now,summaries,fullAgenda){
  const section=el('family-tomorrow-brief');
  section.hidden=!profiles.length;
  if(!profiles.length){lastTomorrowBriefing=null;tomorrowDisplayedKey=null;return;}
  const briefingDay=selectBriefingDay(new Date());
  const key=overviewContentKey(now)+'|'+briefingDay.date;
  const nextMonday=!briefingDay.isToday&&
   new Date(briefingDay.date+'T12:00:00Z').getUTCDay()===1&&
   [5,6,0].includes(new Date(briefingDay.actualToday+'T12:00:00Z').getUTCDay());
  el('family-tomorrow-brief-title').textContent=briefingDay.isToday?
   'Hva skjer i dag?':nextMonday?'Hva skjer mandag?':'Hva skjer i morgen?';
  section.querySelector('.family-tomorrow-eyebrow').textContent=briefingDay.isToday?
   'OVERSIKT FOR I DAG':'FORBERED MORGENDAGEN';
  if(overviewSourcesPending(now)){
   if(tomorrowDisplayedKey===key)return; // retain complete contents during revalidation
   section.dataset.loading='true';
   el('family-tomorrow-brief-date').textContent=briefingDay.isToday?
    'Klargjør dagens oversikt':'Klargjør morgendagens oversikt';
   el('family-tomorrow-brief-count').textContent='Sjekker …';
   el('family-tomorrow-brief-notice').textContent='Samler ukeplaner, skolerute og familieaktiviteter.';
   setHtml('family-tomorrow-brief-items',
    Array.from({length:window.matchMedia('(max-width:700px)').matches?2:4},()=>'<li class="tomorrow-loading-item" aria-hidden="true">'+
     '<span class="tomorrow-loading-line"></span></li>').join(''));
   el('family-tomorrow-brief-more').hidden=true;
   el('family-tomorrow-brief-calendar').hidden=true;
   return;
  }
  tomorrowDisplayedKey=key;
  section.dataset.loading='false';
  const next=buildTomorrowBriefing({actualToday:briefingDay.actualToday,
   targetDate:briefingDay.date,calendar:now,agenda:fullAgenda,
   profiles,summaries,activities:activityUI.getRows(),includeTodayHomework:true});
  if(lastTomorrowBriefing?.date!==next.date)showAllTomorrow=false;
  lastTomorrowBriefing=next;
  const count=next.items.length,completed=next.completed||0;
  el('family-tomorrow-brief-date').textContent=next.label;
  el('family-tomorrow-brief-count').textContent=
   completed?completed+' av '+count+' ferdig':count+' punkt'+(count===1?'':'er');
  const status=el('family-tomorrow-brief-notice');
  if(status.textContent!==next.notice)status.textContent=next.notice||'';
  const previewLimit=window.matchMedia('(max-width:700px)').matches?2:4;
  const visible=showAllTomorrow?next.items:next.items.slice(0,previewLimit);
  const icons={municipal:'🏫',school:'📌',family:'⚽',homework:'📚',packing:'🎒'};
  setHtml('family-tomorrow-brief-items',visible.map(item=>{
   const meta=[item.time||'',item.scope||'',item.checked?'✓ Ferdig':'',item.prepareBy?item.note:''].filter(Boolean).join(' · ');
   const child=item.childId?byId(item.childId):null;
   // The whole homework/packing row opens the right child's plan.
   // Family activities and municipal notices remain informational.
   const actionable=child&&['homework','packing'].includes(item.kind);
   const tag=actionable?'button':'span';
   const attrs=actionable?' type="button" data-family-tomorrow-child="'+escape(child.id)+
    '" aria-label="'+escape('Åpne ukeplanen til '+child.name+': '+item.title)+'"':'';
   return '<li class="kind-'+escape(item.kind)+(item.checked?' is-checked':'')+'">'+
    '<'+tag+' class="tomorrow-item-content"'+attrs+'>'+
    '<span class="tomorrow-item-icon" aria-hidden="true">'+(icons[item.kind]||'📌')+'</span>'+
    '<span class="tomorrow-item-body"><strong>'+escape(item.title)+'</strong>'+
    '<small'+(item.checked?' class="is-done"':'')+'>'+escape(meta||'Skoleinformasjon')+'</small></span>'+
    '</'+tag+'>'+
    (item.kind==='school'&&item.fullTitle&&item.fullTitle!==item.title?'<details class="overview-source-details"><summary class="sk-action sk-action--disclosure">Les hele beskjeden</summary><p>'+escape(item.fullTitle)+'</p>'+
     (item.source?.url&&/^https:\/\//i.test(item.source.url)?'<a class="sk-action sk-action--link" target="_blank" rel="noopener noreferrer" href="'+escape(item.source.url)+'">Kilde: '+escape(item.source.name||'Skolens PDF')+' ↗</a>':'')+'</details>':'')+'</li>';
  }).join(''));
  const more=el('family-tomorrow-brief-more');
  more.hidden=count<=previewLimit;
  more.setAttribute('aria-expanded',String(showAllTomorrow));
  more.textContent=showAllTomorrow?'Vis færre':'Vis alle '+count+' punkter';
  el('family-tomorrow-brief-calendar').hidden=!next.inDisplayedWeek;
 }
 const assistantWeatherWatching=new Set();
 function watchAssistantWeather(school){
  if(assistantWeatherWatching.has(school))return;
  assistantWeatherWatching.add(school);
  void loadSchoolForecast(school).then(data=>{assistantWeatherWatching.delete(school);if(active&&data)render();});
 }
 function renderFamilyAssistant(now,summaries,agenda){
  const section=el('family-assistant');
  section.hidden=!profiles.length;
  if(!profiles.length){setHtml('family-assistant-items','');el('family-assistant-summary').textContent='';el('family-assistant-more').hidden=true;return;}
  const pending=overviewSourcesPending(now),date=new Date(),actualToday=schoolCalendar(date).today;
  const todayHour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',hour:'2-digit',hourCycle:'h23'}).format(date));
  const forecasts=new Map();
  if(siteConfig.features.weather&&!pending){
   for(const school of new Set(profiles.map(p=>p.school))){
    forecasts.set(school,peekSchoolForecast(school));
    if(needsSchoolForecast(school))watchAssistantWeather(school);
    else if(!forecasts.get(school)){
     // The shared weather widget may already be fetching this school.
     // Attach a single listener per in-flight request below.
     watchAssistantWeather(school);
    }
   }
  }
  const model=buildFamilyAssistant({profiles,summaries,agenda,activities:activityUI.getRows(),calendar:now,
   actualToday,todayHour,briefingDate:selectBriefingDay(date).date,forecasts,progressPending:initialProgressPending||Boolean(syncError)});
  section.hidden=!pending&&!model.missing&&!model.insights.length;
  el('family-assistant-summary').textContent=pending?'Samler familiens skoleinformasjon …':model.summary;
  const label={school:'Skolebeskjed',packing:'Pakkeliste',activity:'Aktivitet',conflict:'Kalenderkonflikt',weather:'Værforslag'};
  setHtml('family-assistant-items',(pending?[]:model.insights).map(item=>{
   const tomorrow=dayDate(schoolCalendar(date).year,schoolCalendar(date).week,(new Date(actualToday+'T12:00:00Z').getUTCDay()+6)%7+1);
   const when=d=>!d?'Denne uka':d===actualToday?'I dag':d===tomorrow?'I morgen':d<actualToday?'Frist passert ('+new Intl.DateTimeFormat('nb-NO',{weekday:'short',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'))+')':new Intl.DateTimeFormat('nb-NO',{weekday:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
   const taskWhen=task=>{const dates=task.dates||[];if(dates.length<2)return when(task.date);const labels=dates.map(when);return labels.join(', ').replace(/, ([^,]+)$/u,' og $1');};
   const isHomework=item.type==='homework';
   const isActivity=item.type==='activity';
   const title=[item.scope,item.title].filter(Boolean).join(' – ');
   const timeLabel=item.startTime?item.startTime+(item.endTime?'–'+item.endTime:''):'';
   const meta=[timeLabel,when(item.date),label[item.type],item.forecastSource].filter(Boolean).join(' · ');
   const tasks=isHomework?'<span class="assistant-tasks">'+item.tasks.map(task=>{
    const description=[task.subject,task.text].filter(Boolean).join(' – ')||'Se oppgaven i ukeplanen';
    return '<span class="assistant-task"><span class="assistant-task-text">'+escape(description)+'</span><span class="assistant-due'+(task.date===actualToday?' due-today':'')+'">'+escape(taskWhen(task))+'</span></span>';
   }).join('')+(item.remainingTasks?'<span class="assistant-extra">+'+item.remainingTasks+' '+(item.remainingTasks===1?'lekse':'lekser')+' til</span>':'')+'</span>':'';
   const childAction=item.childId&&!isActivity&&item.type!=='conflict';
   const attrs=childAction?' data-assistant-child="'+escape(item.childId)+'"':
    ' data-assistant-calendar="'+escape(item.date)+'" data-assistant-kind="'+escape(item.type)+'"';
   return '<li><button type="button" class="assistant-row sk-action sk-action--card"'+attrs+'><span class="assistant-kind" aria-hidden="true">'+({school:'📌',homework:'📚',packing:'🎒',activity:'📅',conflict:'⚠️',weather:'🌦️'}[item.type]||'•')+'</span><span class="assistant-body"><strong>'+escape(title)+'</strong>'+(isHomework?tasks:'<small>'+escape(meta)+'</small>')+'</span><span class="assistant-chevron" aria-hidden="true">›</span></button></li>';
  }).join(''));
  const more=el('family-assistant-more');
  more.hidden=pending||model.total<=model.insights.length;
  more.textContent='Flere punkter finner du i ukeplanene og kalenderen.';
 }
 function fetchBrowseMunicipal(now,anchor){
  // Only public school-calendar data; no PDF or AI calls for remote dates.
  const weeks=calendarVisibleWeeks(anchor,calendarBrowseMode);
  const schools=[...new Set(profiles.filter(p=>!agendaChildId||p.id===agendaChildId).map(p=>p.school))];
  for(const target of weeks)for(const school of schools){
   if(sameCalendarWeek(now,target))continue;
   const key=browseKey(school,target),known=browseMunicipal.get(key);
   if(browseMunicipalRequests.has(key)||known&&Date.now()-known.at<15*60_000)continue;
   let cached=null;try{cached=readCalendarCache(sessionStorage,school,target.year,target.week);}catch{}
   if(cached){browseMunicipal.set(key,{data:cached,at:Date.now()});continue;}
   const pending=getJson('/api/school-calendar?school='+encodeURIComponent(school)+'&year='+target.year+'&week='+target.week,12500)
    .then(data=>{
     const valid=cacheableCalendar(data,school,target.year,target.week);
     browseMunicipal.set(key,{data:valid?data:null,at:Date.now()});
     if(valid)try{storeCalendarCache(sessionStorage,data,school,target.year,target.week);}catch{}
    }).catch(()=>browseMunicipal.set(key,{data:null,at:Date.now()}))
    .finally(()=>{browseMunicipalRequests.delete(key);if(active)render();});
   browseMunicipalRequests.set(key,pending);
  }
 }
 function previewIdentity(now){return [cloud?.familyId||'local',cloud?.client?.session?.user?.id||'',weekKey(now),profiles.map(p=>[p.id,p.school,p.grade].join(':')).sort().join(',')].join('|');}
 function loadNextCalendarPlans(now){
  if(now.upcoming)return; // the active plan is already next week on weekends
  const scope=previewIdentity(now);
  if(scope!==previewScope){previewScope=scope;previewPlans.clear();previewBusy=false;previewFetchedAt=0;}
  if(previewBusy||previewFetchedAt&&Date.now()-previewFetchedAt<60000)return;
  const account=cloud,target=nextWeekOf(now),children=[...profiles];
  previewBusy=true;
  // Read a published or already-interpreted next-week plan; do not trigger AI
  // from browsing a calendar. The normal week-plan view owns AI generation.
  const pairs=new Map();
  for(const p of children){const key=pairOf(p);if(!pairs.has(key))pairs.set(key,(async()=>{
   const scan=account?await readFamilyScan(account,p,target):null;
   return scan||getJson('/api/plan?school='+encodeURIComponent(p.school)+'&grade='+encodeURIComponent(p.grade)+'&nextWeek=1&statusOnly=1',12500);
  })().catch(()=>null));}
  void Promise.all(children.map(async p=>[p.id,await pairs.get(pairOf(p))])).then(results=>{
   if(!active||previewIdentity(calendar())!==scope||previewScope!==scope||account!==cloud)return;
   previewPlans.clear();
   for(const [id,plan] of results)if(plan?.year===target.year&&plan?.week===target.week&&
    ['ok','partial'].includes(plan.status)&&plan.aiStatus==='ready'&&(plan.pdf||plan.sourceType==='family-upload'))previewPlans.set(id,plan);
   previewFetchedAt=Date.now();
  }).finally(()=>{if(previewScope===scope){previewBusy=false;if(active)render();}});
 }
 function renderAgenda(now,summaries){
  const filter=el('family-agenda-child'),selected=agendaChildId;
  const option='<option value="">Alle i familien</option>'+
   profiles.map(p=>'<option value="'+escape(p.id)+'">'+escape(p.name)+'</option>').join('');
  if(filter.innerHTML!==option)filter.innerHTML=option;
  agendaChildId=profiles.some(p=>p.id===selected)?selected:'';
  filter.value=agendaChildId;
  const model=buildFamilyWeekAgenda({profiles,summaries,plans,calendars,
   activities:activityUI.getRows(),calendar:now,childId:agendaChildId});
  const activeDated=calendarDateModel(model,now);
  const bounds=calendarBrowseBounds(now,calendarBrowseMode);
  if(calendarBrowseDate){const date=calendarBrowseMode==='month'?calendarBrowseDate.slice(0,7)+'-01':dayDate(weekForDate(calendarBrowseDate).year,weekForDate(calendarBrowseDate).week,0);if(date<bounds.min||date>bounds.max)calendarBrowseDate=null;}
  const anchor=calendarBrowseDate||now.today;
  const selectedWeek=calendarBrowseDate?weekForDate(anchor):now;
  if(mobileUI.view()==='calendar'&&(calendarBrowseDate||calendarBrowseMode==='month'))fetchBrowseMunicipal(now,anchor);
  const nextTarget=nextWeekOf(now),nextSelected=!now.upcoming&&sameCalendarWeek(selectedWeek,nextTarget);
  if(nextSelected&&mobileUI.view()==='calendar')loadNextCalendarPlans(now);
  const previewValid=previewScope===previewIdentity(now);
  const isActiveWeek=sameCalendarWeek(now,selectedWeek);
  const weekModels=new Map();
  const modelAt=target=>{
   const key=weekKey(target);
   if(weekModels.has(key))return weekModels.get(key);
   if(sameCalendarWeek(now,target))return activeDated;
   // Future school closures are loaded independently of week-plan availability.
   const knownCalendars=new Map();
   for(const p of profiles){
    try{
     const cached=browseMunicipal.get(browseKey(p.school,target))?.data||readCalendarCache(sessionStorage,p.school,target.year,target.week);
     if(cached)knownCalendars.set(p.school,cached);
    }catch{}
   }
   const isNext=!now.upcoming&&sameCalendarWeek(target,nextTarget)&&previewValid;
   const otherPlans=isNext?previewPlans:new Map();
   // Preview next week's tasks without inferring completion from this week's data.
   const otherSummaries=new Map(profiles.map(p=>[p.id,profileSummary(p,otherPlans.get(p.id),target,()=>null)]));
   const other=buildFamilyWeekAgenda({profiles,calendars:knownCalendars,plans:otherPlans,summaries:otherSummaries,
    activities:activityUI.getRows(),calendar:target,childId:agendaChildId});
   const datedOther=calendarDateModel(other,target);
   if(isNext)for(const day of datedOther.days)for(const item of day.items)if(item.kind==='homework')item.preview=true;
   const result=browseCalendarWeek(activeDated,datedOther,target,now);
   if(isNext){result.undated=datedOther.undated;result.count+=result.undated.length;}
   weekModels.set(key,result);return result;
  };
  const dated=modelAt(selectedWeek);
  const selectedWeekend=calendarBrowseDate&&[0,6].includes(new Date(anchor+'T12:00:00Z').getUTCDay());
  const visible=selectedWeekend?{...dated,weekendVisible:true,
   weekendCount:dated.days.slice(5).reduce((n,d)=>n+d.items.length,0),
   count:dated.days.reduce((n,d)=>n+d.items.length,dated.undated.length)}:focusedFamilyCalendar(dated,{showWeekend});
  const actualToday=schoolCalendar(new Date()).today;
  const hasWeekPlan=isActiveWeek||nextSelected&&previewValid&&profiles.some(p=>(!agendaChildId||p.id===agendaChildId)&&previewPlans.has(p.id));
  const markup=calendarV3Markup(visible,{today:actualToday,profiles,selectedChildId:agendaChildId,showHomework:hasWeekPlan});
  el('family-agenda-days').dataset.homework=String(hasWeekPlan);
  const nav=el('family-calendar-nav'),month=el('family-calendar-month'),coverage=el('family-calendar-coverage');
  if(nav&&month&&coverage){
   el('family-calendar-period').textContent=calendarBrowseMode==='month'?calendarMonthLabel(anchor):calendarWeekLabel(selectedWeek);
   for(const button of nav.querySelectorAll('[data-calendar-nav]')){
    const action=button.dataset.calendarNav;
    if(action==='week'||action==='month')button.setAttribute('aria-pressed',String(action===calendarBrowseMode));
    if(action==='prev'||action==='next'){button.setAttribute('aria-label',(action==='prev'?'Forrige ':'Neste ')+(calendarBrowseMode==='month'?'måned':'uke'));button.disabled=!calendarCanShift(anchor,action==='prev'?-1:1,calendarBrowseMode,now);}
   }
   month.hidden=calendarBrowseMode!=='month';
   if(!month.hidden){
    const headers=['Man','Tir','Ons','Tor','Fre','Lør','Søn'].map(d=>'<span class="calendar-v3-month-weekday">'+d+'</span>').join('');
    const cells=calendarMonthDays(anchor).map(d=>{
     const items=modelAt(weekForDate(d.date)).days.find(day=>day.date===d.date)?.items||[];
     const label=new Intl.DateTimeFormat('nb-NO',{dateStyle:'full',timeZone:'UTC'}).format(new Date(d.date+'T12:00:00Z'));
     const closures=items.filter(i=>i.kind==='municipal');
     const closureTitle=[...new Set(closures.map(i=>i.title))].join(' · ');
     return '<button type="button" class="sk-action sk-action--choice calendar-v3-month-day'+(d.inMonth?'':' outside')+(closures.length?' has-school-closure':'')+'" data-calendar-date="'+d.date+'" aria-label="'+escape(label+', '+items.length+' kjente hendelser'+(closureTitle?', '+closureTitle:''))+'" aria-pressed="'+String(d.date===anchor)+'"'+(d.date===actualToday?' aria-current="date"':'')+(d.inMonth?'':' disabled')+'><strong>'+Number(d.date.slice(-2))+'</strong><small>'+ (closureTitle?escape(closureTitle):items.length?items.length+'':'–')+'</small></button>';
    }).join('');
    month.innerHTML=headers+cells;
   }
   coverage.hidden=isActiveWeek&&month.hidden;
   const schools=[...new Set(profiles.filter(p=>!agendaChildId||p.id===agendaChildId).map(p=>p.school))];
   const keys=calendarVisibleWeeks(anchor,calendarBrowseMode).filter(w=>!sameCalendarWeek(w,now)).flatMap(w=>schools.map(s=>browseKey(s,w)));
   const pending=keys.some(k=>browseMunicipalRequests.has(k)),unknown=keys.some(k=>!browseMunicipal.get(k)?.data)||calendarVisibleWeeks(anchor,calendarBrowseMode).some(w=>sameCalendarWeek(w,now)&&schools.some(s=>!cacheableCalendar(calendars.get(s),s,now.year,now.week)));
   const municipalInfo=pending?' Henter skoleruta …':unknown?' Skoleruta er ikke bekreftet for hele perioden.':' Skoleruta viser kommunale datoer; lokale avvik kan forekomme.';
   coverage.textContent=(nextSelected?(previewBusy?'Sjekker om neste ukes ukeplan er klar …':hasWeekPlan?'Neste ukes tilgjengelige ukeplaner. Lekseprogresjon er ikke hentet.':'Neste ukes ukeplan er ikke klar. Viser kjente avtaler og skolefridager.'):'Månedsplanlegging: skolerute, kjente daterte beskjeder og familieaktiviteter. Ukeplaner vises bare for aktuell eller neste skoleuke.')+municipalInfo;
  }
  calendarEntries=markup.entries;
  el('family-agenda-days').dataset.weekend=String(visible.weekendVisible);
  setHtml('family-calendar-legend',markup.legend);
  setHtml('family-calendar-upcoming-list',markup.upcoming);
  el('family-calendar-upcoming').hidden=!dated.upcoming.length;
  setHtml('family-agenda-days',markup.days);
  setHtml('family-agenda-undated-list',markup.undated);
  const weekend=el('family-agenda-weekend-toggle');
  weekend.hidden=visible.weekendCount===0;
  weekend.setAttribute('aria-expanded',String(visible.weekendVisible));
  weekend.textContent=visible.weekendVisible?'Skjul helg':
   'Vis helg ('+visible.weekendCount+' hendelse'+(visible.weekendCount===1?'':'r')+')';
  mobileUI.refreshDays();
  el('family-agenda-undated').hidden=!dated.undated.length;
  const importantUndated=dated.undated.filter(item=>item.important).length;
  setHtml('family-agenda-undated-summary','<span>'+dated.undated.length+' '+(dated.undated.length===1?'beskjed':'beskjeder')+' uten bestemt dag</span>'+(importantUndated?'<span class="calendar-v31-important">'+importantUndated+' viktig'+(importantUndated===1?'':'e')+'</span>':''));
  el('family-agenda-status').textContent=
   visible.count+' hendelser'+(visible.weekendVisible?' mandag–søndag':' mandag–fredag')+
   ' i uke '+selectedWeek.week+
   (agendaChildId?' for '+(profiles.find(p=>p.id===agendaChildId)?.name||'valgt barn'):' for familien');
  // The overview alert strip always covers every child, regardless of
  // which child is currently selected within the week calendar.
  const fullModel=agendaChildId?buildFamilyWeekAgenda({profiles,summaries,plans,calendars,
   activities:activityUI.getRows(),calendar:now,childId:''}):model;
  renderFamilyAssistant(now,summaries,fullModel);
  const briefing=selectBriefingDay(new Date());
  const routed=routeFamilyOverview({agenda:fullModel,calendar:now,actualToday:briefing.actualToday,briefingDate:briefing.date,summaries});
  renderImportantNotices(fullModel,routed.notices);
  renderTomorrowBriefing(now,summaries,routed.dailyAgenda);
  const pending=isActiveWeek?model.missingProfiles:[];
  el('family-agenda-missing').hidden=!pending.length;
  el('family-agenda-missing').textContent=pending.length?
   'Ukeplan ikke klar for '+pending.join(', ')+'. Skolens opplysninger kan mangle. Sjekk original-PDF-en.':'';
 }
 const taskList=(p,items,message)=>items.length?
  '<ul class="family-checklist">'+items.map(x=>
    '<li class="content-kind-homework"><label><input type="checkbox" data-family-check="'+escape(p.id)+'" data-family-index="'+x.index+'" '+
    (x.checked?'checked ':'')+'aria-label="Marker lekse ferdig for '+escape(p.name)+'"><span>'+
    '<span class="content-type-label content-kind-homework">'+contentCategoryLabel('homework')+'</span> '+
    escape((x.subject?x.subject+': ':'')+x.text)+'</span></label></li>').join('')+'</ul>':
  '<p class="family-muted">'+escape(message)+'</p>';
 function childSetupMarkup(p){
  if(!cloud)return '';
  const info=childSetupInfo(childPairingUI.getStatus(p.id));
  const title=info.status==='not_invited'?'Barneapp ikke aktivert':info.complete?'Barneapp aktiv':info.label;
  return '<div class="family-child-setup'+(info.complete?' is-complete':'')+'" data-setup-status="'+escape(info.status)+'">'+
   '<span class="family-child-setup-info"><strong><span aria-hidden="true">▣</span> '+escape(title)+'</strong></span></div>';
 }
 function childAppMenu(p){
  if(!cloud)return '';
  const info=childSetupInfo(childPairingUI.getStatus(p.id));
  return '<details class="nordic-child-app-menu"'+(childAppMenusOpen.has(p.id)?' open':'')+'>'+
   '<summary class="sk-action sk-action--disclosure" aria-label="Barneapp for '+escape(p.name)+'">Barneapp</summary>'+
   '<div class="nordic-child-app-options">'+
   '<button type="button" class="family-demo-trigger sk-action sk-action--modal" data-family-demo="'+escape(p.id)+'" aria-label="Forhåndsvis barneappen til '+escape(p.name)+'">Forhåndsvis barneappen</button>'+
   (info.complete||info.action?'<button type="button" class="'+(info.complete?'family-child-invite':'family-child-qr')+' sk-action sk-action--modal" data-family-pair="'+escape(p.id)+'" aria-label="'+escape((info.complete?'Administrer tilkoblinger':info.action)+' for '+p.name)+'">'+escape(info.complete?'Administrer tilkoblinger':info.action)+'</button>':'<p class="family-muted" role="status">Sjekker tilkobling …</p>')+
   '<button type="button" class="family-child-help sk-action sk-action--link" data-family-help="'+escape(p.id)+'">Hjelp med barneappen</button></div></details>';
 }
 function childCard(p,s,now){
  const school=siteConfig.schools[p.school],stored=plans.get(p.id);
  const plan=stored?.year===now.year&&stored?.week===now.week?stored:null;
  const availability=planAvailability({plan,error:errors.get(p.id),loading:loading.has(p.id)});
  const aiLabel=plan?.qualityReview?.status==='partial'?'⚠ '+qualityWarning(plan):plan?.qualityReview?.status==='approved'?'✓ AI-kvalitetskontroll godkjent':plan?.aiStatus==='ready'?'AI-tolket PDF · lagret':
   plan?.aiStatus==='processing'?'✦ AI tolker PDF automatisk …':
   plan?.aiStatus==='failed'?'⚠ AI-tolkingen feilet':
   plan?.aiStatus==='disabled'||plan?.aiStatus==='unavailable'?'Regelbasert PDF-lesing':null;
  const pct=s.ready&&s.total?Math.round(100*s.done/s.total):0;
  const practice=s.ready?wordStatus(p,plan,now):null;
  const packingList=(items,day)=>items.length?
   '<ul class="family-checklist">'+items.map(x=>'<li><label>'+
    '<input type="checkbox" data-family-bag="'+escape(p.id)+'" data-family-bag-day="'+escape(day)+'" '+
    'data-family-bag-key="'+escape(bagKey(p,x,now,day))+'" '+((cloud?bagChecks.get(p.id)?.get(bagKey(p,x,now,day)):x.checked)?'checked ':'')+
    (!cloud?'disabled ':'')+'aria-label="Pakket '+escape(x.label)+' for '+escape(p.name)+'">'+
    '<span>'+escape(x.label)+'</span></label></li>').join('')+'</ul>':
   '<p class="family-muted">Ingen ekstra utstyr denne dagen</p>';
  const allPacking=plan?DAYS.map(day=>({day,items:scopedPackingItems(plan,p,day)})):[];
  const nearbyDay=now.upcoming?DAYS[0]:s.nextIndex==null?null:DAYS[s.nextIndex];
  const nearbyBag=now.upcoming?s.todayBag:s.bag;
  const hasWeekPacking=allPacking.some(({items})=>items.length>0);
  const taskHeading=now.upcoming?'Lekser denne uka':'Lekser i dag';
  const details=s.ready?[
   '<div class="family-child-progress"><div class="family-mobile-progress"><span class="family-mobile-progress-label">Ukens lekser</span><b>'+s.done+' av '+s.total+' fullført</b></div>',
   '<div class="family-progress-track" role="progressbar" aria-label="Fullført for '+escape(p.name)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><span style="width:'+pct+'%"></span></div>'+ (s.total>0&&s.done===s.total&&!initialProgressPending&&!syncError&&plan?.qualityReview?.status!=='partial'?'<small class="nordic-progress-complete">✓ Alle lekser fullført</small>':s.total===0?'<small class="nordic-progress-empty">Ingen lekser registrert</small>':'')+'</div>',
   '<details class="family-child-extra"'+(expandedChildren.has(p.id)?' open':'')+
    '><summary class="sk-action sk-action--disclosure">Lekser og pakkeliste</summary><div class="family-child-extra-content">',
   '<div class="family-child-columns"><div><h4>'+taskHeading+'</h4>'+
    taskList(p,now.upcoming?s.tasks:s.today,now.upcoming?'Ingen lekser denne uka':'Ingen lekser i dag')+'</div>'+
    (nearbyDay&&nearbyBag?.length?'<div><h4>Utstyr til '+escape(nearbyDay)+'</h4>'+
      packingList(nearbyBag,nearbyDay)+'</div>':'')+'</div>',
   hasWeekPacking?'<details class="family-packing-week"'+(expandedPacking.has(p.id)?' open':'')+
    '><summary class="sk-action sk-action--disclosure">Utstyr alle dager</summary><div class="family-packing-days">'+
    allPacking.filter(({items})=>items.length).map(({day,items})=>'<section><h4>'+escape(day)+'</h4>'+
     packingList(items,day)+'</section>').join('')+'</div></details>':'',
   practice?'<p class="family-word-state">Ordøving: '+practice.attempted+' av '+practice.total+
    (practice.weak?' · '+practice.weak+' trenger øving':'')+'</p>':'',
   '</div></details>'
  ].join(''):'<div class="family-not-ready" role="status">'+
    escape(availability.label+'. '+(errors.get(p.id)||s.reason||availability.detail))+'</div>';
  const nextHomework=s.ready?s.tasks.find(task=>!task.checked):null;
  const nextHomeworkText=nextHomework?
   (nextHomework.subject?nextHomework.subject+': ':'')+(nextHomework.text||nextHomework.label||''):
   s.ready?(s.total?'Alle lekser fullført':'Ingen lekser registrert'):'';
  const warning=plan?.aiStatus==='failed'||plan?.aiStatus==='processing'||plan?.qualityReview?.status==='partial';
  const source=typeof plan?.pdf==='string'&&/^https:\/\//i.test(plan.pdf)?
   '<a class="sk-action sk-action--link" target="_blank" rel="noopener noreferrer" href="'+escape(plan.pdf)+'">Åpne original-PDF ↗</a>':'';
  return '<article class="family-child nordic-child-card'+(mobileMoreOpen.has(p.id)?' mobile-more-open':'')+'" data-child-id="'+escape(p.id)+'">'+
   '<div class="family-child-heading">'+
   '<span class="family-avatar" aria-hidden="true">'+escape(p.name.slice(0,1).toUpperCase())+'</span>'+
   '<div class="nordic-child-identity"><h3>'+escape(p.name)+'</h3><p>'+escape(school?.name||'Skole')+' · '+escape(p.grade)+'. klasse'+(p.group?' · '+escape(p.group):'')+'</p></div>'+
   '<button type="button" class="family-mobile-more nordic-child-more sk-action sk-action--disclosure" data-sk-chevron="off" data-family-more="'+escape(p.id)+'" aria-label="Flere valg for '+escape(p.name)+'" aria-expanded="'+String(mobileMoreOpen.has(p.id))+'"><svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg></button></div>'+
   '<div class="nordic-child-admin">'+
   '<button type="button" class="family-soft sk-action sk-action--modal" data-family-edit="'+escape(p.id)+'">Endre barneprofil</button>'+
   (aiLabel&&!warning?'<p class="family-ai-label">'+escape(aiLabel)+'</p>':'')+source+
   '<button type="button" class="family-remove sk-action sk-action--danger" data-family-remove="'+escape(p.id)+'">Fjern barn</button></div>'+
   childSetupMarkup(p)+
   (warning?'<p class="family-ai-label nordic-plan-warning" role="status">'+escape(aiLabel)+'</p>':'')+
   details+
   (plan?.sourceType==='family-upload'?'<p class="scan-source-label">📷 '+(plan.publicationMode==='automatic'?'Ukeplan tolket av AI':'Ukeplan godkjent av foresatt')+'</p>':'')+
   (shouldShowScan({enabled:cloud&&scanAvailable,plan,calendar:now,loading:loading.has(p.id),error:errors.get(p.id)})?'<button type="button" class="family-soft scan-plan-action sk-action sk-action--modal" data-family-scan="'+escape(p.id)+'">'+(plan?.sourceType==='family-upload'?'Administrer opplastet ukeplan':'📷 Skann ukeplan')+'</button>':'')+
   (nextHomework?'<p class="family-mobile-next-task">'+escape(nextHomeworkText)+'</p>':'')+
   (plan?.aiStatus==='failed'?'<button type="button" class="family-soft nordic-retry sk-action sk-action--utility" data-family-retry="'+escape(pairOf(p))+'">Prøv AI-tolkning igjen</button>':'')+
   '<div class="family-child-actions">'+
   '<button type="button" class="family-open sk-action sk-action--navigate" data-family-open="'+escape(p.id)+'">Åpne ukeplan →</button>'+
   childAppMenu(p)+'</div></article>';
 }

 function dismissFirstRunGuide(){
  firstRunFamilyId='';
  try{sessionStorage.removeItem(FIRST_RUN_KEY);}catch{}
  el('family-first-run').hidden=true;
 }
 function renderFirstRunGuide(){
  const visible=Boolean(cloud?.familyId&&firstRunFamilyId===cloud.familyId);
  el('family-first-run').hidden=!visible;
  if(!visible)return;
  const state=firstRunGuideState(profiles);
  el('family-first-run-title').textContent=state.heading;
  el('family-first-run-description').textContent=state.description;
  el('family-first-run-next').textContent=state.primary+' →';
  el('family-first-run-calendar').hidden=!state.childId;
  for(const [i,li] of [...el('family-first-run').querySelectorAll('[data-first-run-step]')].entries()){
   li.classList.toggle('is-done',state.checklist[i]===true);
   li.setAttribute('aria-label',li.textContent+': '+(state.checklist[i]?'ferdig':'neste steg'));
  }
 }
 function render(){
  if(!active)return;
  renderFirstRunGuide();
  schoolWeather.updateSchools(profiles.map(p=>p.school));
  const {now,summaries}=getSummaries();
  el('family-week').textContent='Uke '+now.week+' · '+now.year+(now.upcoming?' · neste uke':'');
  el('family-count').textContent=profiles.length+' barn';
  el('family-children-context').textContent=profiles.length+' barn · Uke '+now.week+(now.upcoming?' · neste uke':'');
  el('family-mobile-week').textContent='Uke '+now.week;
  el('header-family-week').textContent='Uke '+now.week;
  el('family-storage-label').textContent=cloud?'☁ Synkronisert familie · lekser deles mellom foresatte':'🔒 Kun på denne enheten';
  const ready=[...summaries.values()].filter(x=>x.ready);
  const done=ready.reduce((n,x)=>n+x.done,0),total=ready.reduce((n,x)=>n+x.total,0);
  el('family-week-progress').textContent=initialProgressPending?
   'Synkroniserer lekser …':ready.length?done+' av '+total+' lekser fullført':
   now.upcoming?'Avventer ukeplan':'Ukeoversikt';
  el('family-homework-meter-fill').style.width=(total?Math.round(done/total*100):0)+'%';
  el('family-homework-mobile-count').textContent=initialProgressPending?'Synkroniserer …':ready.length?(total-done)+' gjenstår':'Se lekser';
  renderHomeworkModal(now,summaries);
  const qualityIncomplete=profiles.some(p=>plans.get(p.id)?.qualityReview?.status==='partial');
  const allReady=profiles.length>0&&ready.length===profiles.length&&!initialProgressPending&&!qualityIncomplete;
  const allDone=allReady&&total>0&&done===total;
  const dateLabel=new Intl.DateTimeFormat('nb-NO',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Oslo'}).format(new Date(now.today+'T12:00:00Z'));
  el('family-hero-date').textContent=(now.upcoming?'Neste skoleuke · ':'')+dateLabel;
  el('family-title').textContent=now.upcoming?'Klar for neste skoleuke?':
   allDone&&now.weekday===4?'Alt klart for helga!':allDone?'Alle ukens lekser er ferdige!':
   now.weekday===0?'Klar for en ny skoleuke?':'Familieoversikt';
  el('family-week-context').textContent='Uke '+now.week+' · '+profiles.length+' barn';
  el('family-homework-open').dataset.complete=String(allDone);
  el('family-homework-open').dataset.pending=String(initialProgressPending||!allReady);
  // Preserve errors and loading messages while allowing success text to stay
  // unobtrusive on mobile (the account panel still exposes sync details).
  el('family-sync-status').dataset.syncState=cloud?
   (syncError?'error':initialProgressPending?'loading':lastSynced?'ok':'loading'):'local';
  el('family-sync-status').textContent=cloud?
    (syncError|| (initialProgressPending?'Henter synkronisert progresjon …':lastSynced?'Sist synkronisert kl. '+lastSynced.toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'}):'Henter synkronisert progresjon …')) :
    'Avkrysninger lagres lokalt i nettleseren';
  const accountSync=el('account-family-sync');
  accountSync.hidden=!cloud;
  accountSync.textContent=cloud?'Synkronisering: '+el('family-sync-status').textContent:'';
  el('family-form-tip').textContent=cloud?
   'Bruk gjerne kallenavn. Profilene synkroniseres mellom foresatte i familien.':
   'Bruk gjerne kallenavn. Profilene lagres bare i denne nettleseren.';
  el('family-bottom-note').textContent=cloud?
   'Opplysninger hentes fra skolens egne ukeplaner. Ved tvil er original-PDF fasit. Lekseavkrysninger synkroniseres, mens ordøving lagres lokalt.':
   'Opplysninger hentes fra skolens egne ukeplaner. Ved tvil er original-PDF fasit. Uten familiekonto lagres avkrysningene bare på denne enheten.';
  activityUI.render();
  renderAgenda(now,summaries);
  el('family-add').disabled=profiles.length>=FAMILY_MAX_PROFILES;
  el('family-mobile-add').disabled=profiles.length>=FAMILY_MAX_PROFILES;
  el('family-add').textContent=profiles.length>=FAMILY_MAX_PROFILES?'Maks seks barn':'+ Legg til barn';
  el('family-empty').hidden=profiles.length!==0;
  // Preserve manually expanded child details after a checkbox saves progress.
  // The content is refreshed but the parent's place in the UI is retained.
  const presentCards=[...el('family-cards').querySelectorAll('.family-child[data-child-id]')];
  if(presentCards.length)mobileMoreOpen=new Set(presentCards.filter(card=>
   card.classList.contains('mobile-more-open')).map(card=>card.dataset.childId));
  if(presentCards.length)childAppMenusOpen=new Set(presentCards.filter(card=>card.querySelector('.nordic-child-app-menu')?.open).map(card=>card.dataset.childId));
  if(presentCards.length)expandedChildren=new Set(presentCards.filter(card=>
   card.querySelector('.family-child-extra')?.open).map(card=>card.dataset.childId));
  if(presentCards.length)expandedPacking=new Set(presentCards.filter(card=>
   card.querySelector('.family-packing-week')?.open).map(card=>card.dataset.childId));
  setHtml('family-cards',profiles.map(p=>childCard(p,summaries.get(p.id),now)).join(''));
  // Never permit an unverified unchecked state to overwrite cloud progress.
  for(const input of el('family-cards').querySelectorAll('input[type="checkbox"]'))
   input.disabled=Boolean(cloud&&initialProgressPending);
  for(const card of el('family-cards').querySelectorAll('.family-child[data-child-id]'))
   card.classList.toggle('mobile-more-open',mobileMoreOpen.has(card.dataset.childId));
  const {next}=schoolDayIndices(now);
  const shownFocus=now.upcoming?'week':focus;
  const selector=el('family-focus-filter');
  selector.closest('.family-focus-tabs').hidden=now.upcoming;
  selector.value=shownFocus;
  el('family-next-day').textContent=now.upcoming?'i uke '+now.week:
   shownFocus==='today'?'i dag':
   shownFocus==='week'?'denne uka':next==null?'neste skoleuke':'til '+DAYS[next].toLocaleLowerCase('nb-NO');
  const pdfCandidates=now.upcoming||!(shownFocus==='next'&&next==null)?
   practicalHighlights({profiles,summaries,plans,calendar:now,focus:shownFocus}):[];
  const municipalCandidates=calendarHighlights({profiles,calendars,calendar:now,focus:shownFocus});
  const pendingReveal=overviewBatch&&holdInitialHighlights({
   startedAt:overviewBatch.startedAt,now:Date.now(),
   pendingPairs:overviewBatch.pairs.size,
   pendingCalendars:overviewBatch.schools.filter(s=>
    !cacheableCalendar(calendars.get(s),s,now.year,now.week)).length});
  const rankedCards=applyPracticalPriority([...municipalCandidates,...pdfCandidates],item=>{
   const p=byId(item.id),state=p&&priorityStates.get(pairOf(p));
   return state?.status==='ready'?state.scores?.[priorityKey(item)]:null;
  });
  const orderKey=weekKey(now)+'|'+shownFocus+'|'+profiles.map(p=>p.id).join(',');
  const cards=lastReminderOrder?.key===orderKey&&!pendingReveal?
   stableHighlightOrder(rankedCards,lastReminderOrder.ids):rankedCards;
  if(!pendingReveal)lastReminderOrder={key:orderKey,ids:cards.map(highlightIdentity)};
  reportCards=cards;
  const statuses=[...new Set(profiles.map(p=>p.school))]
   .map(school=>calendars.get(school))
   .filter(x=>x&&x.year===now.year&&x.week===now.week);
  const absent=profiles.length&&statuses.length<new Set(profiles.map(p=>p.school)).size;
  const unusable=statuses.some(x=>x.sourceStatus==='unavailable');
  const snapshots=statuses.filter(x=>x.sourceStatus==='snapshot');
  el('family-calendar-source').hidden=!profiles.length;
  const monitored=sourceHealth?.status==='verified'&&!sourceHealth?.stale;
  const sourceWarning=sourceHealth?.status==='changed'?
   'Endringer i kommunens kilde må kontrolleres. Reserveversjonen brukes der datoene er uavklarte.':
   sourceHealth?.stale?
   'Kommunens kilde er ikke nylig verifisert. Reserveversjonen fra sist kontrollerte kilde kan være utdatert.':
   '';
  el('family-calendar-status').textContent=!profiles.length?'':absent?
   'Sjekker den offisielle skoleruta for aktuelle skoler …':
   unusable?'Skoleruta er ikke tilgjengelig for alle skoler. Sjekk kommunens oversikt direkte.':
   sourceWarning|| (snapshots.length?
    'Kommunal skolerute: reserveversjon med dato for siste kontroll. Lokale avvik kan forekomme.':
    monitored?'Kommunens kilde er nylig verifisert. Lokale avvik kan forekomme.':
    'Kommunal skolerute: automatisk kildekontroll er ikke bekreftet. Sjekk originalen ved tvil.');
  el('family-report-missing').hidden=profiles.length===0;
  const limit=5,displayed=showAllHighlights?cards:cards.slice(0,limit);
  const reminderMarkup=displayed.map(x=>{
   if(x.sourceType==='municipal'){
    const dateLabel=new Date(x.date+'T12:00:00Z').toLocaleDateString('nb-NO',{
     timeZone:'UTC',weekday:'long',day:'numeric',month:'long'});
    const authority='https://www.kristiansand.kommune.no/navigasjon/barnehage-og-skole/skole-og-sfo/skoleruta/';
    const schoolLink=siteConfig.schools[x.schoolId]?.homepage||authority;
    const sfo=x.sfoStatus==='closed'?
     'SFO: kommunen bekrefter stengt denne dagen.':
     'SFO: åpning eller stenging er ikke oppgitt for denne dagen. Sjekk skolens SFO.';
    const summary=x.schoolFree?'Elevene har fri ifølge kommunens skolerute.':'SFO er stengt ifølge kommunens skolerute.';
    const sourceName=x.sourceStatus==='snapshot'?'Kommunal skolerute (sist kontrollert '+escape(x.checkedAt||'2026-10-30')+')':
     'Kommunal skolerute';
    return '<article class="family-reminder family-reminder-priority family-reminder-workday family-reminder-municipal content-kind-municipal">'+
     '<span aria-hidden="true">🏫</span><div><span class="content-type-label content-kind-municipal">'+contentCategoryLabel('municipal')+'</span><strong>'+escape(x.name)+'</strong>'+
     '<span class="family-reminder-importance">Påvirker arbeidsdagen</span>'+
     '<span class="family-reminder-date">'+escape(dateLabel)+'</span>'+
     '<p class="family-reminder-short">'+escape(x.label.replace(/^\\S+\\s*:\\s*/u,''))+'</p>'+
     '<p class="family-municipal-context">'+escape(summary)+' '+escape(sfo)+'</p>'+
     '<p class="family-municipal-caution">Kommunal standard: skolen kan ha lokale avvik.</p>'+
     '<span class="family-municipal-source">'+sourceName+'</span>'+
     '<a class="family-reminder-pdf sk-action sk-action--link" href="'+escape(authority)+
     '" target="_blank" rel="noopener noreferrer">Se offisiell skolerute ↗</a> · '+
     '<a class="family-reminder-pdf sk-action sk-action--link" href="'+escape(schoolLink)+
     '" target="_blank" rel="noopener noreferrer">Se skolens nettside ↗</a>'+
     '</div><div class="family-reminder-actions">'+
     '<button class="sk-action sk-action--navigate" type="button" data-family-open="'+escape(x.id)+'">Se ukeplan →</button>'+
     '<button type="button" class="family-report-button sk-action sk-action--modal" data-family-report="'+cards.indexOf(x)+'">Rapporter feil</button>'+
     '</div></article>';
   }
   const impact=x.adultImpact;
   const emphasized=Boolean(impact)||x.aiImportance===3;
   const tag=impact==='workday'?'Påvirker arbeidsdagen':
    impact==='health'?'Viktig helseinformasjon':
    emphasized?(x.aiPrepareAhead?'Forbered i forkant':'Viktig beskjed'):null;
   const p=plans.get(x.id);
   const digest=practicalDigest(x,{year:now.year,week:now.week,pdf:p?.pdf});
   const shortened=digest.shortText!==digest.fullText;
   const sourceQuote=digest.sourceQuote&&digest.sourceQuote!==digest.fullText?
    '<p class="family-reminder-quote"><span>Kildeutdrag:</span> '+escape(digest.sourceQuote)+'</p>':'';
   const pdfLink=digest.pdfUrl?'<a class="family-reminder-pdf sk-action sk-action--link" href="'+escape(digest.pdfUrl)+
    '" target="_blank" rel="noopener noreferrer">Se original PDF ↗</a>':'';
   const details='<details class="family-reminder-detail"><summary class="sk-action sk-action--disclosure">'+
    (shortened?'Les hele beskjeden':'Se kildedetaljer')+'</summary>'+
    '<p>'+escape(digest.fullText)+'</p>'+sourceQuote+pdfLink+'</details>';
   return '<article class="family-reminder content-kind-practical'+(emphasized?' family-reminder-priority':'')+
    (impact==='workday'?' family-reminder-workday':'')+'">'+
    '<span aria-hidden="true">'+x.icon+'</span><div><span class="content-type-label content-kind-practical">'+
    contentCategoryLabel('practical')+'</span><strong>'+escape(x.name)+'</strong>'+
    (tag?'<span class="family-reminder-importance">'+escape(tag)+'</span>':'')+
    (digest.dateLabel?'<span class="family-reminder-date">'+escape(digest.dateLabel)+'</span>':'')+
    '<p class="family-reminder-short">'+escape(digest.shortText)+'</p>'+
    details+'</div><div class="family-reminder-actions"><button class="sk-action sk-action--navigate" type="button" data-family-open="'+escape(x.id)+
    '" aria-label="Åpne ukeplan for '+escape(x.name)+'">Se ukeplan →</button>'+
    '<button type="button" class="family-report-button sk-action sk-action--modal" data-family-report="'+cards.indexOf(x)+
    '" aria-label="Rapporter feil i beskjeden for '+escape(x.name)+'">Rapporter feil</button></div></article>';
  }).join('');
  const expand=cards.length>limit?
   '<button id="family-reminders-more" class="family-reminders-more sk-action sk-action--disclosure" type="button" aria-expanded="'+
   String(showAllHighlights)+'">'+(showAllHighlights?'Vis færre':'Vis alle '+cards.length+' praktiske beskjeder')+'</button>':'';
  const noPlan=now.upcoming?'Ukeplan for uke '+now.week+' er ikke tilgjengelig ennå. Vi sjekker automatisk når skolen publiserer PDF-en.':
   'Ingen tilgjengelige ukeplaner akkurat nå.';
  const empty=loading.size?'Sjekker ukeplan for uke '+now.week+' …':
   !profiles.length?'Legg til et barn for å se huskelisten.':
   ready.length?'Ingen spesielle beskjeder eller ekstra ting å pakke i denne perioden. Se hvert barns ukeplan for lekser.':noPlan;
  const hold=pendingReveal;
  const reminderBody=!now.upcoming&&shownFocus==='next'&&next==null?
   '<p class="family-muted">Neste ukes oppgaver blir tilgjengelige når skolen publiserer ny ukeplan.</p>':
   reminderMarkup+expand||
   '<p class="family-muted">'+escape(empty)+'</p>';
  setHtml('family-reminders',hold?
   '<p class="family-muted family-reminders-loading" role="status">Samler ukeplaner og skolerute …</p>':
   reminderBody);
  const analyzing=[...pendingJobs.values()].filter(job=>job.mode==='poll').length;
  el('family-load-status').textContent=loading.size?'Sjekker '+loading.size+' ukeplan(er) for nye PDF-er …':
   analyzing?'AI tolker '+analyzing+' ukeplan(er) automatisk. Resultatet vises når analysen er ferdig.':
   errors.size||profiles.some(p=>plans.get(p.id)?.status==='error')?
    'Noen skolekilder kunne ikke hentes eller tolkes. Prøv Oppdater.':syncError;
 }
 // /api/plan finds the newest PDF and checks the content-hash against the
 // site-wide, durable Netlify Blobs AI cache. It queues the job only on a miss.
 function applyPair(pair,plan,error,sequence){
  if(!active||sequence!==run)return;
  const now=calendar();
  for(const p of pairProfiles(pair)){
   loading.delete(p.id);
   if(error||!plan||plan.year!==now.year||plan.week!==now.week){
    plans.delete(p.id);
    errors.set(p.id,error||'Skolens ukeplan gjelder ikke aktuell uke.');
   }else{
    plans.set(p.id,plan);errors.delete(p.id);
   }
  }
  render();
 }
 function clearPairJob(pair){
  const timer=pollTimers.get(pair);
  if(timer)clearTimeout(timer);
  pollTimers.delete(pair);pendingJobs.delete(pair);
 }
 function schedulePoll(pair,sequence,delay){
  if(!active||sequence!==run||document.visibilityState==='hidden')return;
  const job=pendingJobs.get(pair);
  if(!job)return;
  const existing=pollTimers.get(pair);
  if(existing)clearTimeout(existing);
  const timer=setTimeout(()=>{
   pollTimers.delete(pair);
   if(job.mode==='cooldown')void fetchPair(pair,sequence);
   else void pollPair(pair,sequence);
  },delay);
  pollTimers.set(pair,timer);
 }
 function setPending(pair,plan,sequence){
  if(!active||sequence!==run)return;
  if(plan?.aiStatus==='processing'){
   const existing=pendingJobs.get(pair);
   const same=existing?.jobId===plan.jobId&&existing.mode==='poll';
   pendingJobs.set(pair,{mode:'poll',jobId:plan.jobId||null,
    attempt:same?existing.attempt:0,startedAt:same?existing.startedAt:Date.now()});
   schedulePoll(pair,sequence,pollDelay(0));
  }else if(plan?.aiStatus==='failed'&&(autoRetries.get(pair)||0)<1){
   // A prior visitor may have triggered the failed analysis. Respect the
   // server's five-minute failure cooldown, then start one fresh attempt.
   autoRetries.set(pair,(autoRetries.get(pair)||0)+1);
   pendingJobs.set(pair,{mode:'cooldown',retryAt:Date.now()+RETRY_COOLDOWN_MS});
   schedulePoll(pair,sequence,RETRY_COOLDOWN_MS);
  }else{
   clearPairJob(pair);
  }
  render();
 }
 async function fetchPair(pair,sequence){
  if(!active||sequence!==run)return;
  const [school,grade]=pair.split('|');
  // A full request checks the school site and PDF bytes. A cached AI result
  // is reused; an updated PDF (even at the same URL) gets a new hash and job.
  let plan=null,error=null;
  try{const profile=pairProfiles(pair)[0],cal=calendar(),account=cloud;
   plan=account?await readFamilyScan(account,profile,cal):null;
   if(account!==cloud)return;
   if(!plan)plan=await getJson('/api/plan?school='+encodeURIComponent(school)+
    '&grade='+encodeURIComponent(grade)+(calendar().upcoming?'&nextWeek=1':''),60000);}
  catch(e){error=e.message||'Klarte ikke hente ukeplan.';}
  if(!active||sequence!==run||!pairProfiles(pair).length)return;
  applyPair(pair,plan,error,sequence);
  if(!error&&plan&&plan.sourceType!=='family-upload'){
   const now=calendar();
   try{storePublicPlanSnapshot(sessionStorage,plan,school,grade,now.year,now.week);}catch{}
  }
  setPending(pair,plan,sequence);
  if(overviewBatch?.sequence===sequence){
   overviewBatch.pairs.delete(pair);releaseOverviewIfReady();
  }
  if(!error&&plan?.aiStatus==='ready')requestPriority(pair,plan,sequence);
 }
 async function pollPair(pair,sequence){
  if(!active||sequence!==run||document.visibilityState==='hidden')return;
  const job=pendingJobs.get(pair);
  if(!job||job.mode!=='poll')return;
  const [school,grade]=pair.split('|');
  let response;
  try{
   const url=job.jobId?'/api/ai-status?job='+encodeURIComponent(job.jobId):
    '/api/plan?school='+encodeURIComponent(school)+'&grade='+encodeURIComponent(grade)+
    '&statusOnly=1'+(calendar().upcoming?'&nextWeek=1':'');
   response=await getJson(url,16000);
  }catch{
   if(!active||sequence!==run||pendingJobs.get(pair)!==job)return;
   job.attempt++;
   if(Date.now()-job.startedAt<16*60_000){
    schedulePoll(pair,sequence,pollDelay(job.attempt));
   }else{
    clearPairJob(pair);
    const previous=plans.get(pairProfiles(pair)[0]?.id);
    applyPair(pair,{...previous,aiStatus:'failed',
     warning:'Klarte ikke kontrollere AI-status. Prøv på nytt.'},null,sequence);
   }
   return;
  }
  if(!active||sequence!==run||pendingJobs.get(pair)!==job)return;
  if(response.aiStatus==='processing'){
   job.attempt++;
   if(Date.now()-job.startedAt<16*60_000)schedulePoll(pair,sequence,pollDelay(job.attempt));
   else{
    clearPairJob(pair);
    const previous=plans.get(pairProfiles(pair)[0]?.id);
    applyPair(pair,{...previous,aiStatus:'failed',
     warning:'AI-tolkingen bruker for lang tid. Prøv på nytt.'},null,sequence);
   }
   return;
  }
  if(response.aiStatus==='ready'){
   // AI-status is only a fast cache lookup. Fetch the canonical plan once
   // to validate extracted homework deadlines and detect a newer PDF.
   await fetchPair(pair,sequence);
   return;
  }
  if(response.aiStatus==='failed'){
   const oldPlan=plans.get(pairProfiles(pair)[0]?.id);
   applyPair(pair,{...oldPlan,aiStatus:'failed',
    warning:response.warning||'AI-analysen feilet. Vi prøver igjen etter en kort pause.'},null,sequence);
   const retries=autoRetries.get(pair)||0;
   if(retries<1){
    autoRetries.set(pair,retries+1);
    pendingJobs.set(pair,{mode:'cooldown',retryAt:Date.now()+RETRY_COOLDOWN_MS});
    schedulePoll(pair,sequence,RETRY_COOLDOWN_MS);
   }else clearPairJob(pair);
   render();
   return;
  }
  // An unexpected status is not treated as a completed AI analysis.
  job.attempt++;
  schedulePoll(pair,sequence,pollDelay(job.attempt));
 }
 async function fetchPlans(){
  if(!active)return;
  const sequence=++run,now=calendar();
  const targetKey=weekKey(now);
  if(loadedWeekKey!==targetKey){
   loadedWeekKey=targetKey;plans.clear();autoRetries.clear();cloudChecks.clear();bagChecks.clear();
   priorityStates.clear();showAllHighlights=false;showAllTomorrow=false;
   if(cloud)void syncCloud();
  }
  lastPlanCheckAt=Date.now();
  stopPollTimers();pendingJobs.clear();
  loading.clear();errors.clear();
  for(const p of profiles)loading.add(p.id);
  const pairs=[...new Set(profiles.map(pairOf))];
  // Immediate first paint from verified public school content only.
  // Keep fresh in-memory plans, and never cache private progress.
  for(const pair of pairs){
   const [school,grade]=pair.split('|');
   let snapshot=null;
   try{snapshot=readPublicPlanSnapshot(sessionStorage,school,grade,now.year,now.week);}catch{}
   if(snapshot)for(const p of pairProfiles(pair)){
    const current=plans.get(p.id);
    if(!current||current.year!==now.year||current.week!==now.week||current.aiStatus!=='ready')plans.set(p.id,snapshot);
   }
  }
  clearOverviewTimer();
  if(pairs.length&&profiles.some(p=>{
   const value=plans.get(p.id);
   return !value||value.year!==now.year||value.week!==now.week;
  })){
   const batch={sequence,startedAt:Date.now(),pairs:new Set(pairs.filter(pair=>
    !pairProfiles(pair).every(p=>plans.get(p.id)?.aiStatus==='ready'))),
    schools:[...new Set(profiles.map(p=>p.school))]};
   overviewBatch=batch;
   overviewTimer=setTimeout(()=>{
    if(overviewBatch===batch){overviewBatch=null;render();}
   },FAMILY_OVERVIEW_BATCH_MS);
  }else overviewBatch=null;
  // Start both integrations together. Do not serialize municipal with PDF.
  void fetchCalendars();render();
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(2,pairs.length)},async()=>{
   while(cursor<pairs.length){
    const pair=pairs[cursor++];
    await fetchPair(pair,sequence);
   }
  }));
 }
 function resumeAnalysis(){
  if(!active||document.visibilityState==='hidden')return;
  if(weekKey(calendar())!==loadedWeekKey||
     Date.now()-lastPlanCheckAt>=2*60_000){void api.refresh();return;}
  for(const [pair,job] of pendingJobs){
   if(pollTimers.has(pair))continue;
   const delay=job.mode==='cooldown'?Math.max(1000,job.retryAt-Date.now()):1000;
   schedulePoll(pair,run,delay);
  }
 }
 const childDialog=el('family-child-dialog');
 let childReturnFocus=null,childReturnScrollY=0,originalChildLockTop='';
 function cleanupChildDialog(){
  // Native dialogs also close on Escape. Always release scroll lock and
  // restore focus, including when the guardian cancels an edit.
  document.documentElement.classList.remove('account-modal-open');
  document.body.classList.remove('account-modal-open');
  if(originalChildLockTop)document.body.style.setProperty('--account-lock-top',originalChildLockTop);
  else document.body.style.removeProperty('--account-lock-top');
  window.scrollTo({top:childReturnScrollY,left:0,behavior:'instant'});
  if(active){
   const fallback=window.matchMedia('(max-width:700px)').matches?
    el('family-mobile-add'):el('family-add');
   const target=childReturnFocus?.isConnected&&childReturnFocus.getClientRects().length?
    childReturnFocus:fallback;
   if(target?.getClientRects().length)target.focus({preventScroll:true});
  }
  childReturnFocus=null;editing=null;setStatus('');
 }
 function closeForm(){
  if(childDialog.open)childDialog.close();
  editing=null;setStatus('');
 }
 async function loadGrades(current=''){
  const i=++gradeRun,school=el('family-school').value,select=el('family-grade');
  select.disabled=true;select.replaceChildren(new Option('Velg skole først',''));
  if(!school)return;
  select.replaceChildren(new Option('Henter klassetrinn …',''));
  try{
   const data=await getJson('/api/grades?school='+encodeURIComponent(school),26000);
   if(i!==gradeRun)return;
   select.replaceChildren(new Option('Velg klassetrinn',''));
   for(const g of data.grades||[]){
    if(/^[1-7](?:[A-F])?$/i.test(g.code||''))select.add(new Option(g.code+'. klasse',g.code));
   }
   select.disabled=select.options.length<=1;
   if(current)select.value=current;
   if(select.disabled)setStatus('Ingen publiserte klassetrinn er tilgjengelige.');
  }catch{
   if(i===gradeRun){select.replaceChildren(new Option('Prøv å velge skole på nytt',''));setStatus('Klarte ikke hente klassetrinn.');}
  }
 }
 function openForm(p=null){
  if(childDialog.open)return;
  editing=p?.id||null;
  el('family-form-title').textContent=p?'Rediger barneprofil':'Legg til barn';
  el('family-name').value=p?.name||'';
  el('family-school').value=p?.school||'';
  el('family-group').value=p?.group||'';
  el('family-save').textContent=p?'Lagre endringer':'Legg til i familien';
  setStatus('');void loadGrades(p?.grade||'');
  childReturnFocus=document.activeElement;
  childReturnScrollY=window.scrollY;
  originalChildLockTop=document.body.style.getPropertyValue('--account-lock-top');
  childDialog.showModal();
  document.body.style.setProperty('--account-lock-top','-'+childReturnScrollY+'px');
  document.documentElement.classList.add('account-modal-open');
  document.body.classList.add('account-modal-open');
  childDialog.scrollTop=0;
  // Do not force the software keyboard to cover half the modal on open.
  // Desktop users can start typing immediately.
  const initialFocus=window.matchMedia('(max-width:700px)').matches?
   el('family-cancel'):el('family-name');
  initialFocus.focus({preventScroll:true});
 }
 const schools=Object.values(siteConfig.schools).sort((a,b)=>a.name.localeCompare(b.name,'nb-NO'));
 el('family-school').innerHTML='<option value="">Velg skole</option>'+schools.map(s=>
  '<option value="'+escape(s.id)+'">'+escape(s.name)+'</option>').join('');
 const api={
  isActive:()=>active,hasCloudFamily:()=>Boolean(cloud?.familyId),
  hasProfiles:()=>profiles.length>0,profileById:byId,
  // Used by the guardian's sibling switcher; never expose cloud credentials.
  profilesForNavigation:()=>profiles.map(p=>({id:p.id,name:p.name})),
  firstProfile:()=>profiles[0]||null,
  activitiesForProfile:(id,year,week,date)=>activityOccurrences(activityUI.getRows(),year,week)
   .filter(x=>x.date===date&&(!x.child_id||x.child_id===id)),
  scanAvailable:()=>Boolean(cloud&&scanAvailable),
  openScan:(id,cal=calendar())=>{const p=byId(id);if(cloud&&p)void scanUI.open(p,cal);},
  readScan:async(id,cal)=>{const p=byId(id),account=cloud;if(!p||!account)return null;const plan=await readFamilyScan(account,p,cal);if(account!==cloud)throw Error('Familien er endret.');return plan;},
  cachedReadyPlan:id=>{const p=byId(id);return p?cachedReadyPlan(p):null;},
  isCloudProfile:id=>Boolean(cloud&&byId(id)),
  childAppStatus:id=>childPairingUI.getStatus(id),
  openChildInvite:id=>{const p=byId(id);if(cloud&&p)childPairingUI.open(p);},
  isInitialProgressPending:()=>Boolean(cloud&&initialProgressPending),
  isHomeworkChecked:(id,task)=>{
    const p=byId(id);return Boolean(p&&cloud&&cloudIsChecked(p,task,calendar()));
  },
  updateHomework:async(id,task,checked)=>{
    const p=byId(id);if(!p||!task)throw Error('Fant ikke denne leksen.');
    await updateCloud(p,task,checked);
  },
  // Use the same per-child cloud packing keys as the family overview and
  // child app; local family profiles continue using the existing local keys.
  isPackingChecked:(id,item,day)=>{
    const p=byId(id);return Boolean(p&&cloud&&cloudBagChecked(p,item,calendar(),day));
  },
  updatePacking:async(id,item,day,checked)=>{
    const p=byId(id);
    if(!p||!item||!DAYS.includes(day))throw Error('Fant ikke pakkelistepunktet.');
    await updateBag(p,item,day,checked);
  },
  setCloud:async(client,familyId,remoteChildren)=>{
    if(cloud?.familyId!==familyId||cloud?.client?.session?.user?.id!==client.session?.user?.id){guardianPreview.close();scanUI.close();resetPlanner();if(homeworkDialog.open)homeworkDialog.close();}
    cloud={client,familyId};scanAvailable=false;const scanContext=cloud;
    void scanCapability().then(enabled=>{if(cloud!==scanContext)return;scanAvailable=enabled;if(active)render();else onChildAppStatusChange();});
    cloudReadSequence++;cloudWriteRevision++;cloudResyncPending=false;
    syncCloudChrome();
    profiles=remoteChildren.map(x=>({id:x.id,name:x.nickname,school:x.school_id,
      grade:x.grade,group:x.group_name||''})).filter(x=>Object.hasOwn(siteConfig.schools,x.school));
    // Credentials, family membership and children are already verified at this point.
    // Progress and QR device status are independent; neither should keep the
    // entire dashboard behind the startup gate on a slow network.
    initialProgressPending=true;lastSynced=null;syncError='';
    plans.clear();cloudChecks.clear();bagChecks.clear();loadedWeekKey=null;activityUI.onFamilyChanged();
    if(active){render();void fetchPlans();}
    void syncCloud();
    void childPairingUI.loadStatuses(profiles);
  },
  clearCloud:()=>{
    guardianPreview.close();scanUI.close();resetPlanner();if(homeworkDialog.open)homeworkDialog.close();
    cloud=null;scanAvailable=false;
    cloudReadSequence++;cloudWriteRevision++;cloudResyncPending=false;
    initialProgressPending=false;syncCloudChrome();childPairingUI.clearStatuses();cloudChecks.clear();bagChecks.clear();lastSynced=null;syncError='';profiles=readFamily(read(FAMILY_STORAGE_KEY),siteConfig.schools);
    plans.clear();loadedWeekKey=null;activityUI.onFamilyChanged();if(active){render();void fetchPlans();}
  },
  refreshCloud:async()=>{await Promise.all([syncCloud(),activityUI.refresh()]);},
  showFirstRunGuide:()=>{
   if(!cloud?.familyId)return;
   firstRunFamilyId=cloud.familyId;
   try{sessionStorage.setItem(FIRST_RUN_KEY,firstRunFamilyId);}catch{}
   if(active)render();
  },
  enter:()=>{
    if(active)return;
    active=true;syncCloudChrome();activityUI.enter();onModeChange();
    if(cloud){
     void childPairingUI.loadStatuses(profiles);
    }
    // Returning from an already-open child plan should restore instantly,
    // not re-download the same school PDF seconds later.
    const now=calendar();
    const recentlyChecked=loadedWeekKey===weekKey(now)&&
      Date.now()-lastPlanCheckAt<2*60_000&&profiles.every(p=>{
       const plan=plans.get(p.id);
       return plan?.year===now.year&&plan?.week===now.week&&plan.aiStatus==='ready';
      });
    if(!recentlyChecked)void fetchPlans();
    else{render();void fetchCalendars();}
  },
  leave:()=>{resetPlanner();if(homeworkDialog.open)homeworkDialog.close();if(childDialog.open)closeForm();active=false;syncCloudChrome();activityUI.leave();run++;clearOverviewTimer();overviewBatch=null;
   stopPollTimers();pendingJobs.clear();autoRetries.clear();
    for(const [pair,state] of priorityStates)if(state.status!=='ready')priorityStates.delete(pair);
    loading.clear();onModeChange();},
  refresh:()=>{if(active){if(cloud){void syncCloud();void childPairingUI.loadStatuses(profiles);}
   void activityUI.refresh();void fetchPlans();}}
 };
 el('family-first-run-dismiss').addEventListener('click',dismissFirstRunGuide);
 el('family-first-run-next').addEventListener('click',()=>{
  const state=firstRunGuideState(profiles);
  if(state.childId){
   const child=byId(state.childId);
   if(!child)return;
   dismissFirstRunGuide();
   openChildProfile(child);
  }else{
   mobileUI.selectView('overview');
   openForm();
  }
 });
 el('family-first-run-calendar').addEventListener('click',()=>{
  dismissFirstRunGuide();
  mobileUI.selectView('calendar',{scroll:true});
 });
 el('family-add').addEventListener('click',()=>openForm());
 el('family-mobile-add').addEventListener('click',()=>openForm());
 el('family-empty-add').addEventListener('click',()=>openForm());
 el('family-assistant-items').addEventListener('click',event=>{
  const target=event.target.closest('[data-assistant-child]');
  if(target){const profile=byId(target.dataset.assistantChild);if(profile)openChildProfile(profile);return;}
  const calendarButton=event.target.closest('[data-assistant-calendar]');
  if(!calendarButton)return;
  const date=calendarButton.dataset.assistantCalendar,now=calendar();
  // On a week rollover, current weekend activities belong to the activity manager.
  const inWeek=date>=dayDate(now.year,now.week,0)&&date<=dayDate(now.year,now.week,6);
  if(!inWeek){mobileUI.selectView('activities',{scroll:true});return;}
  calendarBrowseDate=null;calendarBrowseMode='week';
  agendaChildId='';showWeekend=new Date(date+'T12:00:00Z').getUTCDay()%6===0;
  render();
  mobileUI.selectView('calendar',{scroll:true});
  if(showWeekend)mobileUI.showAllDays();else mobileUI.selectCalendarDate(date);
  if(!window.matchMedia('(max-width:700px)').matches)el('family-agenda-title').scrollIntoView({behavior:'auto',block:'start'});
 });
 el('family-tomorrow-brief-items').addEventListener('click',event=>{
  const target=event.target.closest('[data-family-tomorrow-child]');
  if(!target)return;
  const profile=byId(target.dataset.familyTomorrowChild);
  if(profile)openChildProfile(profile);
 });
 el('family-tomorrow-brief-more').addEventListener('click',()=>{
  showAllTomorrow=!showAllTomorrow;render();
 });
 el('family-tomorrow-brief-calendar').addEventListener('click',()=>{
  const briefing=lastTomorrowBriefing;
  if(!briefing?.inDisplayedWeek)return;
  calendarBrowseDate=null;calendarBrowseMode='week';
  if(briefing.weekend)showWeekend=true;
  render();
  mobileUI.selectView('calendar',{scroll:true});
  if(briefing.weekend)mobileUI.showAllDays();
  else mobileUI.selectCalendarDate(briefing.date);
  if(!window.matchMedia('(max-width:700px)').matches)
   el('family-agenda-title').scrollIntoView({behavior:'auto',block:'start'});
 });
 el('family-mobile-important-more').addEventListener('click',()=>{
  const section=document.querySelector('#family-view .family-tomorrow');
  const expanded=section.classList.toggle('mobile-important-expanded');
  el('family-mobile-important-more').setAttribute('aria-expanded',String(expanded));
  const button=el('family-mobile-important-more');
  button.textContent=expanded?'Vis færre':'Vis '+(button.dataset.moreCount||1)+' til';
 });
 el('family-important-cards').addEventListener('click',event=>{
  const button=event.target.closest('[data-family-agenda-details]');
  if(!button)return;
  const card=button.closest('.family-agenda-item');
  if(!card)return;
  const expanded=card.classList.toggle('is-expanded');
  button.setAttribute('aria-expanded',String(expanded));
  button.textContent=expanded?'Skjul detaljer':'Mer info';
 });
 el('family-focus-filter').addEventListener('change',event=>{
  if(!['today','next','week'].includes(event.target.value))return;
  focus=event.target.value;showAllHighlights=false;render();
 });
 // Recheck when the parent returns to the tab; automatically inspect
 // the source every 15 minutes while the family screen stays visible.
 document.addEventListener('visibilitychange',()=>{
   if(document.visibilityState==='hidden')stopPollTimers();
   else{
    resumeAnalysis();
    if(active)render(); // update day focus when returning to an inactive tab
    if(active&&cloud)void syncCloud();
    // A child may install the PWA on another phone while the guardian is away.
    if(cloud)void childPairingUI.loadStatuses(profiles);
   }
  });
 setInterval(()=>{
  if(active&&document.visibilityState==='visible'){
   // A date-only change needs no new PDF request; update when school ends.
   if(lastTomorrowBriefing&&lastTomorrowBriefing.date!==selectBriefingDay(new Date()).date)
    render();
   if(cloud&&(!lastSynced||Date.now()-lastSynced.getTime()>12_000))void syncCloud();
   if(weekKey(calendar())!==loadedWeekKey||Date.now()-lastPlanCheckAt>=AUTO_CHECK_MS)
    api.refresh();
  }
 },15_000);
 const reportingContexts=()=>[...new Map(profiles.filter(p=>plans.get(p.id)?.sourceType!=='family-upload').map(p=>{
  const cal=calendar(),plan=plans.get(p.id);
  const value={school:p.school,grade:p.grade,year:cal.year,week:cal.week,
   pdf:plan?.pdf||null};
  return [p.school+'|'+p.grade,value];
 })).values()];
 el('family-report-missing').addEventListener('click',()=>{
  const contexts=reportingContexts();
  if(contexts.length)onReportIssue?.({contexts,kind:'missing_notice'});
 });
 el('family-practical-details').addEventListener('toggle',()=>{
  if(el('family-practical-details').open){
   // The expanded view must include ALL critical notices, not only the
   // original 'next school day' focus.
   focus='week';
  }
  render();
 });
 el('family-mobile-nav')?.addEventListener('click',event=>{if(event.target.closest('[data-family-mobile-tab="calendar"]'))render();});
 el('family-calendar-nav')?.addEventListener('click',event=>{
  const action=event.target.closest('[data-calendar-nav]')?.dataset.calendarNav;
  if(!action)return;
  const now=calendar(),anchor=calendarBrowseDate||now.today;
  if(action==='current'){calendarBrowseDate=null;calendarBrowseMode='week';}
  else if(action==='week'||action==='month'){calendarBrowseMode=action;if(action==='week'){const target=weekForDate(anchor),bounds=calendarBrowseBounds(now,'week'),start=dayDate(target.year,target.week,0);if(start<bounds.min||start>bounds.max)calendarBrowseDate=null;}}
  else if(action==='prev'||action==='next'){const step=action==='prev'?-1:1;if(!calendarCanShift(anchor,step,calendarBrowseMode,now))return;calendarBrowseDate=shiftCalendarDate(anchor,step,calendarBrowseMode);}
  else return;
  showWeekend=false;render();
  mobileUI.selectCalendarDate(calendarBrowseDate||calendar().today);
 });
 el('family-calendar-month')?.addEventListener('click',event=>{
  const date=event.target.closest('[data-calendar-date]')?.dataset.calendarDate;
  if(!date||event.target.closest('[data-calendar-date]')?.disabled)return;
  calendarBrowseDate=date;showWeekend=false;render();mobileUI.selectCalendarDate(date);
  el('family-calendar-month').querySelector('[data-calendar-date="'+date+'"]')?.focus({preventScroll:true});
 });
 el('family-agenda-child').addEventListener('change',event=>{
  agendaChildId=event.target.value;showWeekend=false;render();
 });
 el('family-agenda-weekend-toggle').addEventListener('click',()=>{
  showWeekend=!showWeekend;render();
 });
 el('family-calendar-detail-close').addEventListener('click',()=>calendarDetail.close());
 calendarDetail.addEventListener('close',()=>{if(calendarReturnFocus?.isConnected)calendarReturnFocus.focus({preventScroll:true});calendarReturnFocus=null;});
 calendarDetail.addEventListener('click',event=>{
  if(event.target===calendarDetail){const r=calendarDetail.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)calendarDetail.close();return;}
  const edit=event.target.closest('[data-family-agenda-edit]');
  if(edit){calendarReturnFocus=null;calendarDetail.close();mobileUI.selectView('activities');activityUI.editActivity(edit.dataset.familyAgendaEdit);return;}
  const child=event.target.closest('[data-calendar-child]');
  if(child){const p=byId(child.dataset.calendarChild);if(p){calendarReturnFocus=null;calendarDetail.close();openChildProfile(p);}}
 });
 for(const id of ['family-agenda-days','family-agenda-undated','family-calendar-upcoming-list']){
  el(id).addEventListener('click',event=>{
   const entry=event.target.closest('[data-calendar-entry]');
   if(entry){const item=calendarEntries.get(entry.dataset.calendarEntry);if(item&&!calendarDetail.open){calendarReturnFocus=entry;el('family-calendar-detail-body').innerHTML=calendarDetailMarkup(item);calendarDetail.showModal();}return;}
   const details=event.target.closest('[data-family-agenda-details]');
   if(details){
    const card=details.closest('.family-agenda-item');
    if(!card)return;
    const expanded=card.classList.toggle('is-expanded');
    details.setAttribute('aria-expanded',String(expanded));
    details.textContent=expanded?'Skjul detaljer':'Mer info';
    return;
   }
   const button=event.target.closest('[data-family-agenda-edit]');
   if(button){
    mobileUI.selectView('activities');
    activityUI.editActivity(button.dataset.familyAgendaEdit);
   }
  });
 }
 el('family-reminders').addEventListener('click',e=>{
  if(e.target.closest('#family-reminders-more')){
   showAllHighlights=!showAllHighlights;render();return;
  }
  const report=e.target.closest('[data-family-report]');
  if(report){
   const x=reportCards[Number(report.dataset.familyReport)],p=x&&byId(x.id);
   if(p&&plans.get(p.id)?.sourceType==='family-upload'){api.openScan(p.id);return;}
   if(p)onReportIssue?.({contexts:[{school:p.school,grade:p.grade,
    year:calendar().year,week:calendar().week,pdf:plans.get(p.id)?.pdf||null}],
    kind:'wrong_interpretation',sourceItem:x.label,sourcePage:x.sourcePage||null});
   return;
  }
  const button=e.target.closest('[data-family-open]');
  if(button){const p=byId(button.dataset.familyOpen);if(p)openChildProfile(p);}
 });
 for(const id of ['family-homework-open','family-homework-open-mobile']){
  el(id).addEventListener('click',()=>{
   if(!active)return;
   homeworkFilter='remaining';homeworkChild='';
   homeworkReturnFocus=el(id);
   homeworkDialog.showModal();
   const {now,summaries}=getSummaries();renderHomeworkModal(now,summaries);
   el('family-homework-close').focus();
  });
 }
 el('family-homework-planner').addEventListener('toggle',()=>{
  if(!homeworkDialog.open||!el('family-homework-planner').open)return;
  const {now,summaries}=getSummaries();renderPlanner(now,summaries);
 });
 el('family-homework-planner-save').addEventListener('click',()=>void savePlanner());
 el('family-homework-planner-clear').addEventListener('click',()=>void savePlanner(true));
 el('family-homework-planner-reload').addEventListener('click',()=>void loadPlanner(calendar()));
 el('family-homework-planner-edit').addEventListener('click',()=>{
  if(!plannerRows||plannerSaving||plannerLoading)return;
  const {now,summaries}=getSummaries();plannerManual.clear();
  for(const row of plannerRows)for(const [key,day] of Object.entries(cleanAssignments(row.assignments)))plannerManual.set(row.child_id+'|'+key,dayDate(now.year,now.week,day));
  plannerDraft=true;renderPlanner(now,summaries);
 });
 el('family-homework-planner-reset').addEventListener('click',()=>{
  plannerManual.clear();const {now,summaries}=getSummaries();renderPlanner(now,summaries);
 });
 el('family-homework-planner-items').addEventListener('change',e=>{
  const select=e.target.closest('select[data-planner-task]');
  if(!select||!plannerModel)return;
  const item=plannerModel.entries.find(x=>x.key===select.dataset.plannerTask);
  if(item&&!item.fixed&&item.allowed.includes(select.value))plannerManual.set(item.key,select.value);
  const {now,summaries}=getSummaries();renderPlanner(now,summaries);
 });
 el('family-homework-close').addEventListener('click',()=>homeworkDialog.close());
 homeworkDialog.addEventListener('close',()=>{resetPlanner();homeworkReturnFocus?.focus({preventScroll:true});});
 el('family-homework-child').addEventListener('change',e=>{
  homeworkChild=e.target.value;const {now,summaries}=getSummaries();renderHomeworkModal(now,summaries);
 });
 homeworkDialog.addEventListener('click',e=>{
  const filter=e.target.closest('[data-homework-filter]');
  if(filter){homeworkFilter=filter.dataset.homeworkFilter;
   const {now,summaries}=getSummaries();renderHomeworkModal(now,summaries);return;}
  const open=e.target.closest('[data-modal-homework-open]');
  if(open){const p=byId(open.dataset.modalHomeworkOpen);
   if(p){homeworkDialog.close();openChildProfile(p);}return;}
 });
 homeworkDialog.addEventListener('change',e=>{
  const input=e.target.closest('input[data-modal-homework-child]');
  if(!input)return;
  const p=byId(input.dataset.modalHomeworkChild),index=Number(input.dataset.modalHomeworkIndex);
  if(p)void changeHomeworkCheck(p,index,input.checked);
 });
 childDialog.addEventListener('close',cleanupChildDialog);
 el('family-cancel').addEventListener('click',closeForm);
 el('family-refresh').addEventListener('click',api.refresh);
 el('family-return').addEventListener('click',()=>{api.leave();onOpenSingle();});
 el('family-school').addEventListener('change',()=>{setStatus('');void loadGrades();});
 el('family-form').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!el('family-school').value||!el('family-grade').value){setStatus('Velg skole og klassetrinn.');return;}
  const p={id:editing||crypto.randomUUID(),name:el('family-name').value,
   school:el('family-school').value,grade:el('family-grade').value,group:el('family-group').value};
  const button=el('family-save');button.disabled=true;
  try{
   if(cloud){
    const fields={nickname:p.name,school_id:p.school,grade:p.grade,group_name:p.group};
    const rows=editing?await cloud.client.updateChild(editing,cloud.familyId,fields):
      await cloud.client.createChild({...fields,family_id:cloud.familyId});
    const row=rows?.[0];if(!row)throw Error('Kunne ikke lagre profilen. Kontroller tilgangen.');
    profiles=putProfile(profiles,{id:row.id,name:row.nickname,school:row.school_id,
     grade:row.grade,group:row.group_name||''},siteConfig.schools);
   }else{profiles=putProfile(profiles,p,siteConfig.schools);persist();}
   closeForm();activityUI.render();render();if(cloud)void childPairingUI.loadStatuses(profiles);
   void fetchPlans();
  }catch(error){setStatus(error.message);}
  finally{button.disabled=false;}
 });
 el('family-cards').addEventListener('change',e=>{
  const input=e.target.closest('input[data-family-check]');
  if(!input)return;
  const p=byId(input.dataset.familyCheck),index=Number(input.dataset.familyIndex);
  if(p)void changeHomeworkCheck(p,index,input.checked);
 });
 el('family-cards').addEventListener('change',e=>{
  const input=e.target.closest('input[data-family-bag]');
  if(!input||!cloud)return;
  const p=byId(input.dataset.familyBag),day=input.dataset.familyBagDay;
  if(!p)return;
  const plan=plans.get(p.id);
  const item=plan&&DAYS.includes(day)?scopedPackingItems(plan,p,day).find(x=>
   bagKey(p,x,calendar(),day)===input.dataset.familyBagKey):null;
  if(!item)return;
  void updateBag(p,item,day,input.checked).catch(error=>{
   el('family-load-status').textContent='Pakkestatus ble ikke lagret: '+error.message;
  });
 });
 el('family-cards').addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const card=e.target.closest('.nordic-child-card');if(!card)return;
  const app=card.querySelector('.nordic-child-app-menu');
  if(app?.open&&app.contains(e.target)){e.preventDefault();app.open=false;app.querySelector('summary').focus();return;}
  if(card.classList.contains('mobile-more-open')){e.preventDefault();card.querySelector('[data-family-more]').click();card.querySelector('[data-family-more]').focus();}
 });
 el('family-cards').addEventListener('click',e=>{
  const more=e.target.closest('[data-family-more]');
  if(more){
   const id=more.dataset.familyMore;
   if(mobileMoreOpen.has(id))mobileMoreOpen.delete(id);else mobileMoreOpen.add(id);
   more.setAttribute('aria-expanded',String(mobileMoreOpen.has(id)));
   more.closest('.family-child')?.classList.toggle('mobile-more-open',mobileMoreOpen.has(id));
   return;
  }
  const retry=e.target.closest('[data-family-retry]');
  if(retry){
   autoRetries.delete(retry.dataset.familyRetry);
   api.refresh();
   return;
  }
  const scan=e.target.closest('[data-family-scan]');if(scan){api.openScan(scan.dataset.familyScan);return;}
  const open=e.target.closest('[data-family-compact-open], [data-family-open]');
  if(open){const p=byId(open.dataset.familyCompactOpen||open.dataset.familyOpen);if(p)openChildProfile(p);return;}
  const demo=e.target.closest('[data-family-demo]');
  if(demo){const p=byId(demo.dataset.familyDemo);if(p&&cloud)void guardianPreview.open(p);return;}
  const help=e.target.closest('[data-family-help]');
  if(help){const p=byId(help.dataset.familyHelp);if(p&&cloud)childPairingUI.open(p,{showHelp:true});return;}
  const pair=e.target.closest('[data-family-pair]');
  if(pair){const p=byId(pair.dataset.familyPair);if(p&&cloud)childPairingUI.open(p);return;}
  const edit=e.target.closest('[data-family-edit]');
  if(edit){const p=byId(edit.dataset.familyEdit);if(p)openForm(p);return;}
  const remove=e.target.closest('[data-family-remove]');
  if(remove){
   const p=byId(remove.dataset.familyRemove);
   if(p&&confirm(cloud?'Fjerne '+p.name+'? Da slettes også progresjonen i familiekontoen.':
    'Fjerne '+p.name+' fra familien? Avkrysninger på denne enheten slettes ikke.')){
    if(cloud){
     void cloud.client.removeChild(p.id,cloud.familyId).then(()=>{
      profiles=profiles.filter(x=>x.id!==p.id);plans.delete(p.id);cloudChecks.delete(p.id);
      activityUI.render();void childPairingUI.loadStatuses(profiles);
      render();void fetchPlans();
     }).catch(error=>{el('family-load-status').textContent=error.message;});
    }else{
     profiles=profiles.filter(x=>x.id!==p.id);plans.delete(p.id);loading.delete(p.id);
     persist();activityUI.render();render();void fetchPlans();
    }
   }
  }
 });
 // Recheck when a guardian returns after the child has marked work complete.
 // Avoid background polling and avoid rereading over an in-flight write.
 function refreshProgressOnReturn(){
  if(!active||!cloud||document.visibilityState!=='visible'||!navigator.onLine)return;
  const now=Date.now();
  if(now-lastAutoProgressCheck<15_000)return;
  lastAutoProgressCheck=now;
  void syncCloud();
 }
 document.addEventListener('visibilitychange',refreshProgressOnReturn);
 window.addEventListener('focus',refreshProgressOnReturn);
 window.addEventListener('online',refreshProgressOnReturn);
 window.addEventListener('storage',e=>{
  if(e.key!==FAMILY_STORAGE_KEY||cloud)return;
  profiles=readFamily(e.newValue,siteConfig.schools);
  if(active){activityUI.render();render();void fetchPlans();}
 });
 return api;
}
