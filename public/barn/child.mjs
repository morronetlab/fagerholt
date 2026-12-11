import {figureFor,validFigure} from './companion-characters.mjs';
import {avatarAssetPath} from './companion-evolution-art.mjs';
import {companionLevel} from './child-adventure-core.mjs';
import {roomSnapshot} from './room-collection.mjs';
/** A separate, child-only UI. No parent account, Supabase key or sibling data. */
import {siteConfig} from '../site-config.mjs';
import {initSchoolWeather} from '../shared/school-weather-ui.mjs';
import {planAvailability} from '../shared/plan-availability.mjs';
import {DAYS,dayDate,familyWeekCalendar} from '../shared/calendar.mjs';
import {groupColorClass,vocabularyForProfile} from '../shared/group-scope.mjs';
import {CHILD_ROUTES,routeFromHash,dashboardContext,homeworkForDay,homeTaskSummary} from './child-dashboard-core.mjs';
import {homeworkDisplayGroups} from '../shared/homework-card-groups.mjs';
import {needsHomeworkHelp} from '../shared/homework-help-eligibility.mjs';
import {scopedHomeworkItems,scopedPackingItems,childSchoolDayDetails,
 childCheckedKey,readChildChecks,setChildCheck,homeworkItemKey} from './child-learning.mjs';
import {childTaskKey,checkedProgress,importCandidates} from './child-progress.mjs';
import {scheduledTasks} from '../shared/family-homework-schedule.mjs';
import {packingFingerprint} from '../shared/packing-fingerprint.mjs';
import {activityOccurrences,activityTimeLabel} from '../shared/family-activities.mjs';
import {contentCategoryLabel} from '../shared/content-categories.mjs';
import {adventureProgress,companionSnapshot,readAdventurePrefs,finaleReady} from './child-adventure-core.mjs';
const demo=new URL(location.href).searchParams.get('demo')==='1';
const [{renderChildQuiz,initChildQuiz,startAdventureQuiz,refreshQuizCompanion,setQuizMotion,leaveQuizView},{initChildHelper,openChildHelper},{initChildAdventure}]=await Promise.all([
 import(demo?'./child-quiz.mjs?guardian-preview=v3':'./child-quiz.mjs'),
 import(demo?'./child-helper.mjs?guardian-preview=v1':'./child-helper.mjs'),
 import(demo?'./child-adventure.mjs?guardian-preview=v29':'./child-adventure.mjs?v=expedition53b')
]);
const demoData=new Map();
const demoStorage={getItem:key=>demoData.get(key)??null,setItem:(key,value)=>demoData.set(key,String(value)),
 removeItem:key=>demoData.delete(key)};

const $=id=>document.getElementById(id);
const KEY='skoleuka.child.device.v1';
const schoolWeather=initSchoolWeather({host:$('child-school-weather')});
const esc=s=>String(s??'').replace(/[&<>"']/gu,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const safeURL=raw=>{try{const u=new URL(raw);return u.protocol==='https:'?u.href:null;}catch{return null;}};
const state={child:null,plan:null,planError:null,activities:[],municipal:null,day:0,calendar:null,session:null,installer:null,
 homework:[],homeworkSchedule:null,bag:[],progress:null,progressBusy:false,progressError:'',
 packing:null,packingBusy:false,packingError:'',companion:null,companionBusy:false,companionError:'',bonus:null,demoBonusXP:0,room:null,roomBusy:false,roomError:''};
let activeRoute=routeFromHash(location.hash),lastRoutedChild=null;
function applyMotionSettings(value){
 const b=$('child-settings-motion');if(!b)return;
 b.disabled=!value.chosen||value.reduced;b.setAttribute('aria-pressed',String(value.allowed));b.textContent=value.reduced?'Redusert bevegelse er aktivert':value.allowed?'Animasjoner: på':'Animasjoner: av';
}
function showRoute(route,{push=false,focus=false,section=null}={}){
 if(!CHILD_ROUTES.includes(route)||!state.child)return;
 const legacyBuddy=route==='buddy';if(legacyBuddy)route='home';
 const previous=activeRoute;
 if(previous==='quiz'&&route!=='quiz')leaveQuizView();
 activeRoute=route;
 adventure.close();
 $('child-ready').dataset.route=route;
 const floating=$('child-floating-avatar-slot'),slot=route==='home'?$('child-home-avatar-slot'):floating;
 const launcher=$('companion-launcher');if(launcher.parentElement!==slot)slot.prepend(launcher);
 floating.hidden=!['week','learn'].includes(route);
 if(route==='settings')$('child-settings-button').setAttribute('aria-current','page');else $('child-settings-button').removeAttribute('aria-current');
 for(const view of document.querySelectorAll('[data-child-view]'))view.hidden=view.dataset.childView!==route;
 for(const b of $('child-app-nav').querySelectorAll('[data-child-route]')){
  if(b.dataset.childRoute===route)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 const audio=document.querySelector('.child-quiz-audio-settings');
 if(audio){if(route==='settings'){$('child-settings-audio').append(audio);audio.open=true;}else if(audio.parentElement===$('child-settings-audio')){$('child-quiz-audio-anchor').after(audio);audio.open=false;}}
 if(legacyBuddy){history.replaceState(null,'',location.pathname+location.search+'#home');adventure.openSection(section);}
 adventure.refreshMotion();
 if(push&&location.hash!=='#'+route){const url=new URL(location.href);url.hash=route;history.pushState(null,'',url);}
 if(focus){window.scrollTo({top:0,behavior:'instant'});const h=$('child-view-'+route).querySelector('[tabindex="-1"]')||(route==='home'?$('child-home-heading'):null);h?.focus({preventScroll:true});}
}
function go(route,options={}){showRoute(route,{push:true,focus:true,...options});}
function selectHomeDay(day){if(Number.isInteger(day)&&day>=0&&day<5){state.day=day;render();}}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-child-route]');if(!b||!state.child)return;
 if(b.dataset.buddySection){adventure.openSection(b.dataset.buddySection);return;}
 if(b.dataset.homeDay!==undefined)selectHomeDay(Number(b.dataset.homeDay));
 go(b.dataset.childRoute,{section:b.dataset.buddySection||null});
 if(b.dataset.homeBag!==undefined)$('child-bag-heading').scrollIntoView({block:'start'});
});
window.addEventListener('popstate',()=>showRoute(routeFromHash(location.hash),{focus:true}));
window.addEventListener('hashchange',()=>{const route=routeFromHash(location.hash);if(route!==activeRoute)showRoute(route,{focus:true});});
document.querySelector('.child-brand')?.addEventListener('click',e=>{if(state.child){e.preventDefault();go('home');}});
$('child-settings-motion').addEventListener('click',()=>{$('companion-motion-toggle').click();});
const adventure=initChildAdventure({host:$('child-adventure'),storage:demo?demoStorage:undefined,demo,onHelperCompanion:paintHomeworkHelpEntries,onQuizMotion:setQuizMotion,onMotionChange:applyMotionSettings,onPrefs:patch=>void syncCompanion(patch),
 onRoomAction:patch=>void updateRoom(patch),onToggleMission:toggleAdventureMission,onQuiz:language=>{go('quiz');startAdventureQuiz(language);},onFinale:()=>void claimBonus({bonus:'finale'}),
 onSelectDay:day=>{if(Number.isInteger(day)&&day>=0&&day<5){state.day=day;render();}},
 onOpenChecklist:kind=>{go(kind==='homework'?'learn':'week');const target=$(kind==='homework'?'child-homework-heading':'child-bag-heading');target?.scrollIntoView({block:'start'});target?.setAttribute('tabindex','-1');target?.focus({preventScroll:true});}});
// The task-level entry uses the actual selected figure and confirmed evolution.
function paintHomeworkHelpEntries(companion){
 refreshQuizCompanion(companion);
 const chosen=companion?.enabled&&validFigure(companion.figure)?figureFor(companion.figure):null;
 const name=chosen?(companion.name||chosen.name):'';
 const stage=chosen?companionLevel(companion.xp):1;
 $('child-home-companion-label').textContent=chosen?name+' · Nivå '+stage:'';
 for(const button of $('child-homework').querySelectorAll('[data-child-help-task]')){
  const key=JSON.stringify([chosen?.id||'',name,stage]);
  if(button.dataset.helperEntryKey===key)continue;
  button.dataset.helperEntryKey=key;
  button.dataset.helperFigure=chosen?.id||'none';
  const icon=document.createElement(chosen?'img':'span');icon.className='child-help-entry-avatar';
  if(chosen){icon.src=avatarAssetPath(chosen.id,stage);icon.alt='';icon.width=64;icon.height=64;icon.loading='lazy';icon.decoding='async';}
  else{icon.textContent='💡';icon.setAttribute('aria-hidden','true');}
  const copy=document.createElement('span');copy.className='child-help-entry-copy';
  const title=document.createElement('strong');title.textContent=chosen?'Få leksehjelp med '+name:'Få leksehjelp';
  const sub=document.createElement('small');sub.textContent='Få et hint eller en forklaring';
  const arrow=document.createElement('span');arrow.className='child-help-entry-arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');
  copy.append(title,sub);button.replaceChildren(icon,copy,arrow);
  button.setAttribute('aria-label',title.textContent);
 }
}
const getToken=()=>{if(demo)return null;try{return localStorage.getItem(KEY);}catch{return null;}};
function setToken(token){
 if(demo)return;
 try{if(token)localStorage.setItem(KEY,token);else localStorage.removeItem(KEY);}catch{}
}
function status(message){$('child-status').textContent=message||'';}
const empty=message=>'<p class="child-empty">'+esc(message)+'</p>';
const groupBadge=group=>group?'<span class="child-group '+groupColorClass(group)+'">'+esc(group)+'</span>':'';
const packStore=()=>childCheckedKey(state.child,state.calendar.year,state.calendar.week,'bag',DAYS[state.day]);
const homeworkStore=()=>childCheckedKey(state.child,state.calendar.year,state.calendar.week,'homework');
const checks=key=>{try{return readChildChecks(demo?demoStorage:localStorage,key);}catch{return {};}};
const timeline=events=>events.map(block=>
 '<div class="child-timeblock content-kind-practical">'+(block.time?'<time class="child-time">'+esc(block.time)+'</time>':'<span class="child-time">📌</span>')+
 '<div class="child-timeentries">'+block.entries.map(item=>
   '<div class="child-timeentry">'+groupBadge(item.group)+
   '<span class="content-type-label content-kind-practical">'+contentCategoryLabel('practical')+'</span>'+
   '<strong>'+esc(item.title||'Skoleaktivitet')+'</strong>'+
   (item.endTime?'<small>'+esc(item.endTime)+'</small>':'')+
   (item.description?'<small>'+esc(item.description)+'</small>':'')+
   '</div>').join('')+'</div></div>').join('');
async function get(path,{method='GET',body,token=null}={}){
 // No demo capability, private API, or mutation can leave this transport.
 if(demo&&(method!=='GET'||token||!/^\/api\/(plan|school-calendar)\?/.test(path)))throw Error('Demomodus er skrivebeskyttet.');
 const headers={Accept:'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',
  credentials:demo?'omit':'same-origin',referrerPolicy:'no-referrer'});
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(Error(data?.error||'Kunne ikke hente ukeplanen.'),{status:r.status});
 return data;
}
let companionGeneration=0,companionQueue=Promise.resolve();
function setup(message){
 state.homeworkSchedule=null;
 companionGeneration++;state.companion=null;state.companionBusy=false;state.companionError='';state.bonus=null;state.demoBonusXP=0;state.room=null;state.roomBusy=false;state.roomError='';
 schoolWeather.updateSchools([]);
 adventure.render(null);leaveQuizView();lastRoutedChild=null;
 state.child=null;state.plan=null;state.planError=null;state.activities=[];state.municipal=null;state.progress=null;
 state.progressBusy=false;state.progressError='';state.packing=null;state.packingBusy=false;state.packingError='';
 $('child-settings-button').hidden=true;$('child-ready').hidden=true;$('child-setup').hidden=false;
 $('child-setup-message').textContent=message||
  'Be en foresatt åpne «Inviter barn» under din profil og skann QR-koden med denne enheten.';
 status('');
}
const schoolDay=day=>dayDate(state.calendar.year,state.calendar.week,day);
const isPresent=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let confirmedToken=null;
async function reportInstalled(fromInstallEvent=false){
 // A QR scan only activates access. Installation is confirmed when launched
 // from the standalone home-screen app or the OS fires appinstalled.
 if(demo||!state.child||(!fromInstallEvent&&!isPresent()))return;
 const token=getToken();
 if(!token||token===confirmedToken||!/^[a-f0-9]{64}$/u.test(token))return;
 try{
  await get('/api/child-access',{method:'POST',token,
   body:{action:'mark-installed'}});
  confirmedToken=token;
 }catch{/* Offline or unsupported network: retry next time child app opens. */}
}

async function updateRoom(patch){
 if(demo||!state.room||!state.child||!state.session||state.roomBusy)return;
 const generation=companionGeneration,session=state.session,id=state.child.id;
 const current=()=>generation===companionGeneration&&state.child?.id===id&&state.session===session;
 state.roomBusy=true;state.roomError='';render();
 const run=async()=>{
 if(!current())return;
 try{
  const response=await get('/api/child-access',{method:'POST',token:session,body:patch});
  if(!current())return;
  const next=roomSnapshot({year:response.year??state.room.year,week:response.week??state.room.week,items:response.items,layouts:response.layouts??state.room.layouts,return_item:response.return_item});
  if(!next)throw Error('Samlingen kunne ikke oppdateres.');
  const newItems=next.items.length>state.room.items.length;
  state.room=next;if(newItems)adventure.celebrate('reward');
 }catch(error){if(current())state.roomError=error.message||'Kunne ikke oppdatere samlingen.';}
 finally{if(current()){state.roomBusy=false;render();}}
 };
 companionQueue=companionQueue.then(run,run);return companionQueue;
}
function syncCompanion(patch={},bonus=null){
 if(demo||!state.companion||!state.child||!state.session||!state.calendar)return Promise.resolve(false);
 const generation=companionGeneration,session=state.session,id=state.child.id,{year,week}=state.calendar;
 const current=()=>generation===companionGeneration&&state.child?.id===id&&state.session===session;
 const run=async()=>{
  if(!current())return false;
  state.companionBusy=true;state.companionError='';render();
  try{
   let legacy;
   if(!state.companion.exists){try{legacy=readAdventurePrefs(localStorage,id);}catch{}}
   const response=await get('/api/child-access',{method:'POST',token:session,body:bonus?{action:'companion-bonus',...bonus,displayYear:year,displayWeek:week}:{action:'companion-sync',year,week,...patch,legacy,...(state.room?{roomEnabled:true}:{})}});
   if(!current())return;
   const next=companionSnapshot(response.companion);
   if(!next?.exists||(state.companion.exists&&next.xp<state.companion.xp))throw Error('Ugyldig progresjon');
   if(bonus&&next.xp>state.companion.xp)adventure.celebrate(bonus.bonus==='finale'?'finale':'quiz');
   state.companion={...next,...(next.name===undefined&&state.companion?.name!==undefined?{name:state.companion.name}:{})};if(response.bonus)state.bonus=response.bonus;if(response.room){const room=roomSnapshot(response.room);if(room){if(room.items.length>(state.room?.items.length||0))adventure.celebrate('reward');state.room=room;}}
   if(!response.verified)state.companionError='Belønninger oppdateres når ukeplanen er tilgjengelig.';
   return true;
  }catch{if(current())state.companionError='Kunne ikke synkronisere skolekompisen. Prøv å oppdatere ukeplanen.';return false;}
  finally{if(current()){state.companionBusy=false;render();}}
 };
 companionQueue=companionQueue.then(run,run);
 return companionQueue;
}
async function claimBonus(input){
 const {child,calendar}=state;if(!child||!calendar)return false;
 if(input.childId&&input.childId!==child.id)return false;
 const kind=input.bonus;
 const finale=kind==='finale'?state.bonus?.finale:null;
 const year=finale?.year??calendar.year,week=finale?.week??calendar.week;
 if(kind!=='finale'&&(input.year!==year||input.week!==week))return false;
 if(kind==='finale'&&(state.progressBusy||state.packingBusy||state.companionBusy||!(finale&&(finale.year!==calendar.year||finale.week!==calendar.week)?finale.ready===true:finaleReady(adventureProgress(state)))))return false;
 if(demo){
  if(!state.bonus)state.bonus={year,week,visible:{en:false,nb:false,finale:false,missions:0,xp:0},finale:null};
  if(kind==='finale'&&!state.bonus.finale)state.bonus.finale={year,week,...state.bonus.visible};
  const target=kind==='finale'?state.bonus.finale:state.bonus.visible;
  if(!target[kind]){target[kind]=true;state.demoBonusXP+=kind==='finale'?15:10;adventure.celebrate(kind==='finale'?'finale':'quiz');}
  if(kind==='finale'&&year===calendar.year&&week===calendar.week)state.bonus.visible.finale=true;
  render();return true;
 }
 if(kind==='finale'&&!finale)return false;
 if(!state.companion?.enabled)return false;
 const payload={bonus:kind,year,week,...(kind==='finale'?{}:{revision:input.revision,answers:input.answers})};
 return syncCompanion({},payload);
}
function paintDashboard({ok,homeContext,todayHomework,isDone}){
 const {child,calendar,plan}=state,ctx=homeContext;
 $('child-view-home').dataset.period=ctx.period;
 const companion=adventure.helperCompanion(),chosen=companion&&figureFor(companion.figure);
 $('child-home-companion-label').textContent=chosen?(companion.name||chosen.name)+' · Nivå '+companionLevel(companion.xp):'';
 const schoolClosed=(d)=>Boolean(ok&&plan.days?.[DAYS[d]]?.closed||state.municipal?.schoolId===child.school&&state.municipal?.year===calendar.year&&state.municipal?.week===calendar.week&&['live','snapshot'].includes(state.municipal.sourceStatus)&&state.municipal.events?.some(x=>x.date===schoolDay(d)&&x.schoolFree));
 const packFor=d=>ok&&!schoolClosed(d)?scopedPackingItems(plan,child,DAYS[d]):[];
 const packKey=(d,item)=>packingFingerprint({school:child.school,grade:child.grade,year:calendar.year,week:calendar.week,day:DAYS[d],item});
 const summarize=d=>homeTaskSummary({available:ok,homework:todayHomework,packing:packFor(d),homeworkKey:task=>childTaskKey(child,calendar,task),packingKey:item=>packKey(d,item),homeworkDone:state.progress instanceof Map?isDone:null,packingDone:state.packing instanceof Map?item=>state.packing.get(packKey(d,item))===true:null});
 const daily=summarize(ctx.day);
 const planDay=ctx.tomorrow??ctx.day,date=schoolDay(planDay),dayName=DAYS[planDay];
 const details=childSchoolDayDetails(ok?plan:null,child,dayName);
 const official=state.municipal;
 const closed=Boolean(ok&&plan.days?.[dayName]?.closed||official?.schoolId===child.school&&official?.year===calendar.year&&official?.week===calendar.week&&['live','snapshot'].includes(official.sourceStatus)&&official.events?.some(x=>x.date===date&&x.schoolFree));
 const rows=[];
 if(ok&&!closed){for(const block of details.own)for(const item of block.entries)rows.push({time:block.time||'',title:item.title||'Skoleaktivitet'});for(const a of details.attendance)rows.push({time:a.time||'',title:a.text||'Særskilt oppmøte'});}
 const events=activityOccurrences(state.activities,calendar.year,calendar.week).filter(x=>x.date===date&&(!x.child_id||x.child_id===child.id));
 for(const a of events)rows.push({time:activityTimeLabel(a),title:a.title});
 rows.sort((a,b)=>a.time.localeCompare(b.time));
 const preview=planDay===ctx.day?daily:summarize(planDay);
 const bag=preview?.packing,homework=daily?.homework;
 const homeworkComplete=Boolean(homework?.total&&homework.done===homework.total),bagComplete=Boolean(bag?.total&&bag.done===bag.total);
 const dayLabel=ctx.upcoming?'Mandag i neste skoleuke':ctx.tomorrow!==null?'I morgen · '+dayName:dayName+' i dag';
 const heading=ctx.upcoming?'Neste skoleuke':ctx.tomorrow!==null?'Dette skjer i morgen':'Dette skjer i dag';
 const weekendRows=ctx.upcoming?activityOccurrences(state.activities,ctx.actualCalendar.year,ctx.actualCalendar.week).filter(x=>x.date===ctx.date&&(!x.child_id||x.child_id===child.id)):[];
 const weekendMarkup=weekendRows.length?'<section class="child-panel child-home-schedule"><h2>Aktiviteter i dag</h2><ul>'+weekendRows.map(row=>'<li><time>'+esc(activityTimeLabel(row))+'</time><strong>'+esc(row.title)+'</strong></li>').join('')+'</ul></section>':'';
 const shortDate=new Intl.DateTimeFormat('nb-NO',{timeZone:'UTC',day:'numeric',month:'long',weekday:'long'}).format(new Date(ctx.schoolDate+'T12:00:00Z'));
 const card=(route,icon,title,sub,extra='',complete=false)=>'<button type="button" class="child-dashboard-card sk-action sk-action--card" data-child-route="'+route+'" '+(route==='buddy'?'aria-haspopup="dialog" aria-controls="companion-dialog" ':'')+extra+'><span class="child-dashboard-icon" aria-hidden="true">'+icon+'</span>'+(complete?'<span class="child-dashboard-complete" aria-label="Fullført">✓</span>':'')+'<span class="child-dashboard-copy"><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span><span aria-hidden="true" class="child-dashboard-arrow">›</span></button>';
 const completed=Boolean(daily?.total&&daily.done===daily.total);
 const progress=daily&&daily.done!==null&&daily.total?'<div class="child-home-progress"><div><strong>'+esc(ctx.upcoming?'Mandagens oppdrag':'Dagens oppdrag')+'</strong><span>'+daily.done+' av '+daily.total+' fullført</span></div><progress max="'+Math.max(1,daily.total)+'" value="'+daily.done+'" aria-label="Dagens oppdrag fullført"></progress></div>':daily&&daily.done!==null?'<p class="child-home-note">Ingen oppdrag registrert for denne dagen.</p>':'<p class="child-home-note">Fremdrift er ikke tilgjengelig akkurat nå.</p>';
 const homeworkSub=!homework?'Ukeplan ikke tilgjengelig':homework.done===null?'Se ukas lekser':homeworkComplete?(ctx.upcoming?'Mandagens lekser er ferdige!':'Dagens lekser er ferdige!'):homework.total?(homework.total-homework.done)+' av '+homework.total+' gjenstår '+(ctx.upcoming?'mandag':'i dag'):'Ingen lekser med frist '+(ctx.upcoming?'mandag':'i dag');
 const bagSub=!bag?'Ukeplan ikke tilgjengelig':closed?'Skolefri':bag.total?(bag.done===null?'Se pakkelisten':bagComplete?'Alt er pakket!':bag.done+' av '+bag.total+' pakket'):'Ingen ekstra utstyr registrert';
 const vocab=ok?vocabularyForProfile(plan?.vocabulary,child):[];
 $('child-home-date').textContent=shortDate+' · UKE '+calendar.week;
 $('child-home-heading').textContent=completed?(ctx.upcoming?'Mandagens oppdrag er ferdige!':'Alt er ferdig for i dag!'):ctx.title;
 $('child-home-encouragement').textContent=completed?'Flott jobbet!':chosen?'Vi tar ett oppdrag om gangen!':'Her finner du det du trenger til skoleuka.';
 $('child-home-progress-slot').innerHTML=progress;
 $('child-home-dashboard').innerHTML=weekendMarkup+'<h2 class="child-home-grid-title">Mine oppgaver</h2><div class="child-home-grid"><section class="child-panel child-home-schedule"><div class="child-home-section-heading"><h2>'+esc(heading)+'</h2><button type="button" class="child-link sk-action sk-action--utility" data-child-route="week" data-home-day="'+planDay+'">Se uka →</button></div><p class="child-home-note">'+esc(dayLabel)+'</p>'+(closed?'<p class="child-empty">Skolefri</p>':'')+(rows.length?'<ul>'+rows.slice(0,4).map(row=>'<li><time>'+esc(row.time||'')+'</time><strong>'+esc(row.title)+'</strong></li>').join('')+'</ul>':empty(ok?'Ingen hendelser registrert.':'Skolens ukeplan er ikke tilgjengelig.'))+(details.notes.length?'<p class="child-note">'+esc(details.notes[0].text)+'</p>':'')+'</section><section class="child-home-shortcuts" aria-label="Mine oppgaver"><div class="child-home-cards">'+card('learn','📚','Mine lekser',homeworkSub,'data-homework-entry',homeworkComplete)+card('week','🎒',ctx.tomorrow!==null?'Pakk til i morgen':'Pakk sekken',bagSub,'data-home-day="'+planDay+'" data-home-bag',bagComplete)+card('quiz','🎮','Øvestudio',vocab.length?'Øv på ukas ord':'Ingen øveord akkurat nå')+card('buddy','🗺️','Lekseeventyret','Se ukas oppdrag','data-buddy-section="map"')+'</div></section></div><div class="child-home-room">'+card('buddy','🏡','Mitt magiske hjem',chosen?'Besøk rommet ditt':'Velg en skolekompis','data-buddy-section="room"')+'</div>';
}
function render(){
 const {child,plan,calendar}=state;if(!child||!calendar)return;
 $('child-setup').hidden=true;$('child-ready').hidden=false;$('child-settings-button').hidden=false;
 schoolWeather.updateSchools([child.school]);
 $('child-grade').textContent=(siteConfig.schools[child.school]?.name||'Skolen')+
  ' · '+child.grade+'. trinn'+(child.group?' · '+child.group:' · Gruppe ikke valgt');
 $('child-greeting').textContent='Hei, '+child.name+'! 👋';
 $('child-week-info').textContent='Uke '+calendar.week+' · '+calendar.year+
  (calendar.upcoming?' · neste skoleuke':'');
 $('child-badge').textContent='Uke '+calendar.week;
 const availability=planAvailability({plan,error:state.planError});
 const ok=plan&&plan.year===calendar.year&&plan.week===calendar.week&&
  !['error','unpublished','unreadable','unavailable'].includes(plan.status)&&
  plan.aiStatus!=='processing';
 $('child-days').innerHTML=DAYS.map((day,i)=>
  '<button type="button" data-child-day="'+i+'" '+(i===state.day?'aria-current="date"':'')+
  ' class="'+(i===state.day?'selected':'')+' sk-action sk-action--choice"><strong>'+esc(day.slice(0,3))+
  '</strong><span>'+new Date(schoolDay(i)+'T12:00:00Z').getUTCDate()+'</span></button>').join('');
 const day=DAYS[state.day];
 const details=childSchoolDayDetails(ok?plan:null,child,day);
 $('child-events').innerHTML=ok?(details.own.length?timeline(details.own):
  empty('Ingen spesielle hendelser for din gruppe denne dagen.')):
  empty(availability.label+'. '+availability.detail);
 $('child-notes').innerHTML=details.notes.map(note=>
  '<p class="child-note content-kind-practical">'+
  '<span class="content-type-label content-kind-practical">'+contentCategoryLabel('practical')+'</span> '+
  (note.important?'⚠️ ':'')+
   groupBadge(note.group)+esc(note.text)+'</p>').join('');
 $('child-attendance').innerHTML=details.attendance.length?
  '<div class="child-attendance"><strong>⏰ Særskilt oppmøte</strong>'+
  details.attendance.map(item=>'<p>'+groupBadge(item.group)+'Kl. '+esc(item.time)+' · '+
   esc(item.text||'')+'</p>').join('')+'</div>':'';
 // Unrelated class-group events belong in the original school PDF, not
 // the child's default schedule. Shared events remain above.
 $('child-other-groups').hidden=true;
 $('child-other-events').replaceChildren();
 const official=state.municipal;
 const municipalRows=official?.schoolId===child.school&&official?.year===calendar.year&&
  official?.week===calendar.week&&['live','snapshot'].includes(official.sourceStatus)?
  (official.events||[]).filter(x=>x.date===schoolDay(state.day)&&
   (x.schoolFree===true||x.sfoClosed===true)):[];
 $('child-municipal-section').hidden=!municipalRows.length;
 $('child-municipal').innerHTML=municipalRows.map(x=>
  '<article class="child-municipal-row content-kind-municipal">'+
  '<span class="content-type-label content-kind-municipal">'+contentCategoryLabel('municipal')+'</span>'+
  '<strong>'+esc(x.label||'Endring i skoleruta')+'</strong>'+
  '<small>'+(x.schoolFree?'Skolefri ifølge kommunen. ':'')+
  (x.sfoClosed?'SFO er stengt.':'Sjekk SFO sine åpningstider hos skolen.')+'</small></article>'
 ).join('');
 const activityRows=activityOccurrences(state.activities,calendar.year,calendar.week)
  .filter(x=>x.date===schoolDay(state.day)&&(!x.child_id||x.child_id===child.id));
 $('child-activities').innerHTML=activityRows.length?activityRows.map(x=>
  '<article class="child-row content-kind-activity"><span class="child-row-time">'+esc(activityTimeLabel(x))+
  '</span><span><span class="content-type-label content-kind-activity">'+contentCategoryLabel('activity')+'</span><strong>'+esc(x.title)+'</strong>'+
  (x.location?'<small>'+esc(x.location)+'</small>':'')+
  (x.notes?'<small>'+esc(x.notes)+'</small>':'')+
  '</span></article>').join(''):empty('Ingen familieaktiviteter denne dagen.');
 state.bag=ok?scopedPackingItems(plan,child,day):[];
 const bagDone=checks(packStore());
 const bagIsDone=item=>state.packing instanceof Map?
  state.packing.get(packingFingerprint({school:child.school,grade:child.grade,
   year:calendar.year,week:calendar.week,day,item}))===true:bagDone[item.key]===true;
 const bagCount=state.bag.filter(bagIsDone).length;
 $('child-bag').innerHTML=state.bag.length?'<div class="child-check-list">'+
  state.bag.map(item=>'<label class="child-check-row content-kind-practical '+(bagIsDone(item)?'is-done':'')+'">'+
   '<input type="checkbox" data-child-bag="'+esc(item.key)+'" '+(bagIsDone(item)?'checked':'')+
   (state.packing instanceof Map&&!state.packingBusy?'':' disabled')+
   '><span class="child-check-content"><span class="content-type-label content-kind-practical">'+contentCategoryLabel('practical')+'</span>'+groupBadge(item.group)+
   '<strong>'+esc(item.label)+'</strong>'+(item.note?'<small>'+esc(item.note)+'</small>':'')+
   '</span></label>').join('')+'</div>':empty('Ingen ekstra utstyr denne dagen.');
 $('child-bag-progress').textContent=state.bag.length?bagCount+' av '+state.bag.length+' pakket':'';
 state.homework=ok?scopedHomeworkItems(plan,child):[];
 const oldChecks=checks(homeworkStore());
 const shared=state.progress instanceof Map;
 const isDone=task=>shared?state.progress.get(childTaskKey(child,calendar,task))===true:
  oldChecks[homeworkItemKey(task)]===true;
 const homeContext=dashboardContext(calendar);
 const planned=ok&&shared&&!demo&&state.homeworkSchedule?.year===calendar.year&&state.homeworkSchedule?.week===calendar.week?scheduledTasks({profile:child,tasks:state.homework,calendar,assignments:state.homeworkSchedule.assignments,progress:state.progress,day:state.day}):[];
 const homeworkDayPlan=ok&&shared&&!demo&&state.homeworkSchedule?.year===calendar.year&&state.homeworkSchedule?.week===calendar.week?scheduledTasks({profile:child,tasks:state.homework,calendar,assignments:state.homeworkSchedule.assignments,progress:state.progress,day:homeContext.day}):[];
 if($('child-planned-homework')){
  $('child-planned-homework').hidden=!homeworkDayPlan.length;
  $('child-planned-homework-caption').textContent=homeContext.dayName+' · '+homeworkDayPlan.filter(t=>t.done).length+' av '+homeworkDayPlan.length+' ferdig. Avtalt med foresatte – skolens frist gjelder fortsatt.';
  $('child-planned-homework-items').innerHTML=homeworkDayPlan.map(t=>'<button type="button" class="child-planned-task sk-action sk-action--card" data-child-plan-open="'+t.index+'"><span aria-hidden="true">'+(t.done?'✓':'📖')+'</span><span><strong>'+esc([t.subject,t.text].filter(Boolean).join(' – '))+'</strong><small>'+esc(t.deadline?'Skolens frist: '+t.deadline:'Ingen oppgitt skolefrist')+'</small></span><span aria-hidden="true">›</span></button>').join('');
 }
 const homePlanned=homeworkDayPlan;
 const todayHomework=homeworkForDay(state.homework,homeContext.dayName,homePlanned);
 const displayGroups=homeworkDisplayGroups(state.homework);
 const imports=importCandidates(state.homework,child,calendar,state.progress,oldChecks);
 $('child-import-homework').hidden=demo||!shared||!imports.length||state.progressBusy;
 $('child-import-homework').textContent='Overfør '+imports.length+
  ' tidligere '+(imports.length===1?'avkrysning':'avkrysninger')+' fra denne enheten';
 $('child-homework-sync').textContent=demo?'👁 Avkrysninger gjelder bare denne demoen.':state.progressBusy?'☁️ Lagrer lekseprogresjon …':
  state.progressError?'⚠️ '+state.progressError:
  shared?'☁️ Lekseprogresjon deles med foresatte og andre enheter.':
   '⚠️ Kun tidligere lokale avkrysninger vises. Felles lekseprogresjon kan ikke hentes akkurat nå.';

 const displayedTasks=state.homework;
 $('child-homework-progress').textContent=displayedTasks.length?'⭐ '+displayedTasks.filter(isDone).length+' av '+displayedTasks.length+' lekser fullført':'';
 $('child-homework').innerHTML=displayGroups.length?'<div class="child-check-list">'+
  displayGroups.map(group=>{
   const item=group.item;
   if(group.kind==='daily'){
    // Group indices are relative to the filtered array. Preserve each task's
    // original PDF index, fingerprint, weekday and individual XP write.
    const entries=group.entries.map(entry=>state.homework[entry.index]);
    const completed=entries.filter(isDone).length;
    const allDone=completed===entries.length;
    return '<article class="child-homework-item child-daily-homework content-kind-homework'+(allDone?' is-complete':'')+'"><div class="child-daily-heading"><span class="content-type-label content-kind-homework">'+contentCategoryLabel('homework')+'</span>'+groupBadge(item.group)+'<span class="child-daily-label">📖 Daglig oppgave</span><span class="child-daily-count">'+completed+' av '+entries.length+' dager</span></div>'+
     '<div class="child-daily-copy">'+(item.subject?'<small class="child-homework-subject">'+esc(item.subject)+'</small>':'')+(item.dueLabel?'<span class="child-homework-due">📅 '+esc(item.dueLabel)+'</span>':'')+'<strong>'+esc(item.text||'')+'</strong></div>'+
     '<div class="child-daily-days" role="group" aria-label="Daglige avkrysninger">'+entries.map(task=>{
      const done=isDone(task);
      return '<label class="child-daily-day'+(done?' is-done':'')+'"><span>'+esc(task.repeatDay.slice(0,3))+'</span><input type="checkbox" data-child-homework="'+task.index+'" aria-label="'+esc(task.repeatDay+': '+(task.text||''))+'" '+(done?'checked':'')+(shared&&!state.progressBusy?'':' disabled')+'></label>';
     }).join('')+'</div><progress class="child-daily-progress" max="'+entries.length+'" value="'+completed+'" aria-label="Fullførte dager"></progress>'+
     (allDone?'<p class="child-daily-complete">✓ Ferdig for hele uka!</p>':'')+
     (needsHomeworkHelp(item)?'<button class="child-outline child-help-button sk-action sk-action--modal" data-child-help-task="'+item.index+'" type="button" aria-haspopup="dialog" aria-controls="child-helper">✨ Få leksehjelp</button>':'')+'</article>';
   }
   const checked=isDone(item);
   const label=item.dueLabel||(item.repeatLabel?'':'Frist ikke oppgitt i ukeplanen');
   return '<article class="child-homework-item content-kind-homework"><label class="child-check-row '+(checked?'is-done':'')+'">'+
    '<input type="checkbox" data-child-homework="'+item.index+'" '+(checked?'checked':'')+
    (shared&&!state.progressBusy?'':' disabled')+'>'+
    '<span class="child-check-content"><span class="content-type-label content-kind-homework">'+contentCategoryLabel('homework')+'</span>'+groupBadge(item.group)+
    (label?'<span class="child-homework-due">📅 '+esc(label)+'</span>':'')+
    (item.repeatLabel?'<small>'+esc(item.repeatLabel)+'</small>':'')+
    (item.subject?'<small class="child-homework-subject">'+esc(item.subject)+'</small>':'')+
    '<strong>'+esc(item.text||'')+'</strong></span></label>'+
    (needsHomeworkHelp(item)?'<button class="child-outline child-help-button sk-action sk-action--modal" data-child-help-task="'+item.index+
     '" type="button" aria-haspopup="dialog" aria-controls="child-helper">✨ Få leksehjelp</button>':'')+'</article>';
  }).join('')+'</div>':empty('Ingen lekser registrert for denne uka.');
 adventure.render({child,calendar,plan:ok?plan:null,progress:state.progress,packing:state.packing,municipal:state.municipal,
  day:state.day,plannedHomework:planned,busy:state.progressBusy||state.packingBusy,missionError:state.progressError||state.packingError,companion:state.companion,
  companionBusy:state.companionBusy,companionError:state.companionError,bonus:state.bonus,demoBonusXP:state.demoBonusXP,room:state.room,roomBusy:state.roomBusy,roomError:state.roomError,
  vocabulary:ok?vocabularyForProfile(plan?.vocabulary,child):[]});
 paintHomeworkHelpEntries(adventure.helperCompanion());
 renderChildQuiz(ok?vocabularyForProfile(plan?.vocabulary,child):[],{child,school:child.school,grade:child.grade,
  year:calendar.year,week:calendar.week});
 $('child-quiz-no-words').hidden=!$('child-quiz-section').hidden;
 paintDashboard({ok,homeContext,todayHomework,isDone,homePlanned});
 if(lastRoutedChild!==child.id){lastRoutedChild=child.id;showRoute(activeRoute);}
 const link=safeURL(plan?.pdf)||safeURL(plan?.source);
 if(plan?.sourceType==='family-upload'){
  const host=$('child-source');host.textContent=plan.publicationMode==='automatic'?'Ukeplanen er lastet opp av en foresatt og tolket av AI.':'Ukeplanen er lastet opp og godkjent av en foresatt.';
  if(!demo)for(let i=0;i<Math.min(4,plan.scanFileCount||0);i++){
   const b=document.createElement('button');b.type='button';b.className='child-outline sk-action sk-action--utility';b.textContent='Åpne original '+(i+1);b.addEventListener('click',()=>void downloadScanOriginal(i));host.append(' ',b);
  }
 }else $('child-source').innerHTML=link?
  'Ukeplanen kommer fra skolen. <a href="'+esc(link)+
   '" target="_blank" rel="noopener noreferrer">Se originalen ↗</a>':
  'Ukeplanen er ikke tilgjengelig akkurat nå. Be en foresatt kontrollere skolens trinnside.';
 status(state.packingError?'⚠️ '+state.packingError:ok?
  (availability.kind==='partial'?availability.detail:''):
  availability.label+'. '+availability.detail);
}
async function downloadScanOriginal(index){
 const plan=state.plan,session=state.session;if(demo||plan?.sourceType!=='family-upload'||!session)return;
 try{const query=new URLSearchParams({action:'scan-original',scanId:plan.scanId,year:String(plan.year),week:String(plan.week),index:String(index)});
  const res=await fetch('/api/child-access?'+query,{headers:{Authorization:'Bearer '+session},cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('Originalen kunne ikke hentes.');
  const blob=await res.blob();if(state.plan!==plan||state.session!==session)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ukeplan-'+(index+1)+(blob.type==='application/pdf'?'.pdf':'.jpg');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(error){status(error.message);}
}
async function load(){
 if(demo){if(state.child)render();return;}
 if(state.progressBusy||state.packingBusy||state.companionBusy||state.roomBusy)return; // Keep in-flight writes from being overwritten by a refresh.
 companionGeneration++;
 state.session=getToken();
 state.homeworkSchedule=null;state.planError=null;state.progress=null;state.progressError='';state.packing=null;state.packingError='';state.municipal=null;
 if(!/^[a-f0-9]{64}$/u.test(state.session||'')&&isPresent()){
  // iPadOS isolates installed PWA localStorage from Safari. Only cookies are
  // copied at installation, so restore the server-verified session once.
  status('Kobler den installerte appen til ukeplanen …');
  try{
   const restored=await get('/api/child-access',{method:'POST',
    body:{action:'restore-install'}});
   if(/^[a-f0-9]{64}$/u.test(restored?.session||'')){
    setToken(restored.session);
    state.session=getToken();
   }
  }catch{/* No transfer cookie, offline or revoked; show safe setup guidance. */}
 }
 if(!/^[a-f0-9]{64}$/u.test(state.session||'')){
  setup(isPresent()?
   'Den installerte appen mangler tilgang fra nettleseren. Fjern det gamle appikonet, be en foresatt lage en ny QR-kode, åpne lenken i Safari på iPad og legg til på Hjem-skjerm på nytt.':
   undefined);
  return;
 }
 status('Henter ukeplanen din …');
 const cal=familyWeekCalendar(new Date(),'Europe/Oslo');
 state.calendar=cal;
 try{
  const childData=await get('/api/child-access?action=child&year='+cal.year+'&week='+cal.week+'&room=1&homeworkPlan=1',
   {token:state.session});
  const child=childData.child;
  if(!child?.id||!siteConfig.schools[child.school]||
    !/^[1-7](?:[A-F])?$/iu.test(child.grade))throw Error('Barnets profil kan ikke vises.');
  const prior=state.child?.id===child.id?state.companion:null;
  state.child=child;state.activities=childData.activities||[];
  state.homeworkSchedule=childData.homeworkSchedule?.year===cal.year&&childData.homeworkSchedule?.week===cal.week?childData.homeworkSchedule:null;
  const snapshot=companionSnapshot(childData.companion);
  const regression=prior?.exists&&(!snapshot?.exists||snapshot.xp<prior.xp);
  state.companion=regression?prior:snapshot||prior;state.bonus=childData.bonus??null;state.room=roomSnapshot(childData.room);state.roomError='';
  state.companionError=regression||(!snapshot&&prior)?'Skolekompisen kunne ikke oppdateres. Prøv igjen.':'';
  const url='/api/plan?school='+encodeURIComponent(child.school)+'&grade='+
   encodeURIComponent(child.grade)+(cal.upcoming?'&nextWeek=1':'');
  try{state.plan=childData.familyScan||await get(url);}catch(error){
   state.plan=null;state.planError=error?.message||'Skolens kilde kunne ikke hentes.';
  }
  try{
   const result=await get('/api/child-access?action=progress&year='+cal.year+'&week='+cal.week,
    {token:state.session});
   state.progress=checkedProgress(result.progress);
  }catch(error){
   if(error.status===401||error.status===403)throw error;
   state.progress=null;
   state.progressError='Synkronisering er utilgjengelig. Prøv «Oppdater ukeplan» igjen.';
  }
  try{
   const pack=await get('/api/child-access?action=packing&year='+cal.year+'&week='+cal.week,
    {token:state.session});
   state.packing=checkedProgress(pack.progress);
  }catch(error){
   if(error.status===401)throw error;
   state.packing=null;
   state.packingError='Pakkelisten kan ikke synkroniseres akkurat nå.';
  }
  state.day=cal.weekday;
  render();
  if(state.companion?.enabled||state.companion&&!state.companion.exists){
   let legacyEnabled=false;try{legacyEnabled=readAdventurePrefs(localStorage,child.id).enabled;}catch{}
   if(state.companion.enabled||legacyEnabled)void syncCompanion();
  }
  // Public read-only school calendar; never delay the child's interactive plan.
  const schoolId=child.school,year=cal.year,week=cal.week;
  void get('/api/school-calendar?school='+encodeURIComponent(schoolId)+
    '&year='+year+'&week='+week).then(municipal=>{
   if(state.child?.id===child.id&&state.calendar?.year===year&&
      state.calendar?.week===week&&municipal?.schoolId===schoolId){
    state.municipal=municipal;render();
   }
  }).catch(()=>{ /* Municipal source is optional; do not invent school closures. */ });
  showInstall();
  void reportInstalled();
 }catch(e){
  if(e.status===401||e.status===403){
   setToken(null);state.session=null;
  }
  setup(e.message||'Kan ikke hente ukeplanen akkurat nå.');
 }
}
async function activate(token){
 if(demo)return;
 // A fresh QR activation always starts at home and removes the entire invitation URL.
 activeRoute='home';
 history.replaceState(null,'','/barn/');
 if(!/^[a-f0-9]{64}$/u.test(token)){setup('QR-koden er ugyldig.');return;}
 status('Aktiverer din ukeplan …');
 try{
  const response=await get('/api/child-access',{method:'POST',body:{action:'redeem',token}});
  if(!/^[a-f0-9]{64}$/u.test(response.session))throw Error('Enheten ble ikke aktivert.');
  setToken(response.session);await load();
 }catch(e){setup(e.message||'Be en foresatt lage en ny QR-kode.');}
}
function showInstall(){
 if(demo){$('child-install-box').hidden=true;return;}
 const installed=isPresent(),box=$('child-install-box');
 box.hidden=installed||sessionStorage.getItem('child-install-dismissed')==='1';
 const ios=/iphone|ipad|ipod/iu.test(navigator.userAgent);
 $('child-install-help').textContent=ios?
  'Åpne ukeplanen i Safari. Trykk Del → «Legg til på Hjem-skjerm» (Åpne som webapp). Legg til mens ukeplanen vises, og åpne deretter appikonet.':
  'Trykk «Legg til på hjemskjermen», eller velg Installer i nettlesermenyen.';
 $('child-install-button').hidden=ios;
}
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();if(demo)return;state.installer=event;showInstall();
});
window.addEventListener('appinstalled',()=>{
 $('child-install-box').hidden=true;
 void reportInstalled(true);
});
$('child-install-button').addEventListener('click',async()=>{
 if(!state.installer){
  $('child-install-help').textContent='Åpne nettlesermenyen (⋮) og velg «Installer app» eller «Legg til på hjemskjermen».';
  return;
 }
 await state.installer.prompt();state.installer=null;
});
$('child-install-dismiss').addEventListener('click',()=>{
 if(demo)return;
 sessionStorage.setItem('child-install-dismissed','1');$('child-install-box').hidden=true;
});
$('child-bag').addEventListener('change',event=>{
 const el=event.target.closest('[data-child-bag]');if(!el)return;
 void setPackingItem(state.bag.find(x=>x.key===el.dataset.childBag),el.checked);
});
async function setPackingItem(item,completed,selectedDay=DAYS[state.day]){
 if(!state.child||!state.calendar||state.packingBusy)return;
 if(!item||!(state.packing instanceof Map)){render();return;}
 const {child,calendar,session}=state,day=selectedDay;
 const key=packingFingerprint({school:child.school,grade:child.grade,
  year:calendar.year,week:calendar.week,day,item});
 const previous=state.packing.get(key);
 state.packingError='';
 if(demo){state.packing.set(key,completed);if(completed&&previous!==true)adventure.celebrate('packing');render();return;}
 const generation=companionGeneration;
 let saved=false;
 state.packingBusy=true;state.packing.set(key,completed);render();
 try{
  await get('/api/child-access',{method:'POST',token:session,body:{action:'set-packing',
   year:calendar.year,week:calendar.week,taskKey:key,completed}});
  saved=true;
 }catch(error){
  if(error.status===401){setToken(null);setup('Enhetens tilgang er utløpt.');return;}
  if(previous===undefined)state.packing.delete(key);else state.packing.set(key,previous);
  state.packingError='Pakkestatus ble ikke delt med foreldrene. Prøv igjen.';
 }finally{state.packingBusy=false;if(state.child){render();if(saved&&completed&&previous!==true&&generation===companionGeneration&&state.child.id===child.id&&state.session===session)adventure.celebrate('packing');if(state.companion?.enabled)void syncCompanion();}}
}
$('child-planned-homework-items')?.addEventListener('click',event=>{
 const button=event.target.closest('[data-child-plan-open]');if(!button)return;
 const input=Array.from($('child-homework').querySelectorAll('[data-child-homework]')).find(x=>x.dataset.childHomework===button.dataset.childPlanOpen);
 if(input){input.closest('.child-homework-item')?.scrollIntoView({block:'center'});input.focus({preventScroll:true});}
});
$('child-homework').addEventListener('change',event=>{
 const el=event.target.closest('[data-child-homework]');if(!el)return;
 void setHomeworkItem(state.homework.find(x=>x.index===Number(el.dataset.childHomework)),el.checked);
});
async function setHomeworkItem(item,checked){
 if(!state.child||!state.calendar||state.progressBusy)return;
 if(!item||!(state.progress instanceof Map)){render();return;}
 const key=childTaskKey(state.child,state.calendar,item),previous=state.progress.get(key);
 const year=state.calendar.year,week=state.calendar.week,token=state.session;
 if(demo){state.progress.set(key,checked);if(checked&&previous!==true)adventure.celebrate('homework');render();return;}
 const generation=companionGeneration,id=state.child.id;
 let saved=false;
 state.progressBusy=true;state.progressError='';state.progress.set(key,checked);render();
 try{
  await get('/api/child-access',{method:'POST',token,
   body:{action:'set-progress',year,week,taskKey:key,completed:checked}});
  saved=true;
 }catch(error){
  // 403 means the key was rejected; a valid QR session must not be discarded.
  if(error.status===401){
   setToken(null);setup('Enhetens tilgang er avsluttet. Be en foresatt lage en ny QR-kode.');return;
  }
  if(previous===undefined)state.progress.delete(key);else state.progress.set(key,previous);
  state.progressError='Endringen ble ikke lagret i familiekontoen. Prøv igjen.';
 }finally{state.progressBusy=false;if(state.child){render();if(saved&&checked&&previous!==true&&generation===companionGeneration&&state.child.id===id&&state.session===token)adventure.celebrate('homework');if(state.companion?.enabled)void syncCompanion();}}
}
// The illustrated map delegates to exactly the same verified checklist writes.
function toggleAdventureMission(key,completed){
 if(!state.child||!state.calendar||state.progressBusy||state.packingBusy||typeof completed!=='boolean')return;
 if(key.startsWith('homework:')){
  const item=state.homework.find(x=>childTaskKey(state.child,state.calendar,x)===key.slice(9));
  if(item)void setHomeworkItem(item,completed);
 }else if(key.startsWith('packing:')){
  const {child,calendar,plan}=state;
  for(const day of DAYS){if(plan?.days?.[day]?.closed)continue;const item=scopedPackingItems(plan,child,day).find(x=>packingFingerprint({school:child.school,grade:child.grade,year:calendar.year,week:calendar.week,day,item:x})===key.slice(8));if(item){void setPackingItem(item,completed,day);break;}}
 }
}
$('child-import-homework').addEventListener('click',async()=>{
 if(demo)return;
 if(!(state.progress instanceof Map)||state.progressBusy||!state.child)return;
 const items=importCandidates(state.homework,state.child,state.calendar,
  state.progress,checks(homeworkStore()));
 if(!items.length)return;
 const year=state.calendar.year,week=state.calendar.week,token=state.session;
 state.progressBusy=true;state.progressError='';render();
 try{
  for(const item of items){
   const taskKey=childTaskKey(state.child,state.calendar,item);
   await get('/api/child-access',{method:'POST',token,
    body:{action:'set-progress',year,week,taskKey,completed:true}});
   state.progress.set(taskKey,true);
  }
 }catch(error){
  // 403 means the key was rejected; a valid QR session must not be discarded.
  if(error.status===401){
   setToken(null);setup('Enhetens tilgang er avsluttet. Be en foresatt lage en ny QR-kode.');return;
  }
  state.progressError='Noen eldre avkrysninger kunne ikke overføres. Prøv igjen.';
 }finally{state.progressBusy=false;if(state.child){render();if(state.companion?.enabled)void syncCompanion();}}
});
$('child-homework').addEventListener('click',event=>{
 const btn=event.target.closest('[data-child-help-task]');
 if(!btn||!state.child)return;
 const item=state.homework.find(x=>x.index===Number(btn.dataset.childHelpTask));
 if(item)openChildHelper(item,state.child.grade,adventure.helperCompanion());
});
initChildQuiz({storage:demo?demoStorage:undefined,demo,onComplete:claimBonus});
initChildHelper({demo});
$('child-days').addEventListener('click',e=>{
 const button=e.target.closest('[data-child-day]');if(!button)return;
 const value=Number(button.dataset.childDay);if(value<0||value>4)return;
 state.day=value;render();
});
$('child-refresh').addEventListener('click',()=>void load());
$('child-retry').addEventListener('click',()=>void load());
$('child-remove').addEventListener('click',async()=>{
 if(demo)return;
 if(!confirm('Fjerne denne enhetens tilgang? Du trenger en ny QR-kode for å bruke appen igjen.'))return;
 const token=getToken();
 $('child-remove').disabled=true;
 try{
  if(token)await get('/api/child-access',{method:'POST',
   body:{action:'self-revoke'},token});
 }catch{
  // The server may be offline or the session may already be invalid.
  // Keep the device offline/inactive locally; guardian can revoke it online.
 }finally{
  setToken(null);state.session=null;setup();
  $('child-remove').disabled=false;
 }
});
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&getToken())void load();
});
// Re-check guardian revocations while the app stays open.
setInterval(()=>{if(document.visibilityState==='visible'&&getToken())void load();},15*60_000);
async function demoSnapshot(data){
 const cal=familyWeekCalendar(new Date(),'Europe/Oslo'),child=data?.child;
 if(!child?.id||!siteConfig.schools[child.school]||!/^[1-7](?:[A-F])?$/iu.test(child.grade)||
    data.year!==cal.year||data.week!==cal.week)throw Error('Ugyldig eller utløpt demodata.');
 state.calendar=cal;state.child=child;state.homeworkSchedule=location.pathname.startsWith('/support-view/')&&data.homeworkSchedule?.year===cal.year&&data.homeworkSchedule?.week===cal.week?data.homeworkSchedule:null;state.activities=Array.isArray(data.activities)?data.activities:[];
 state.companion=companionSnapshot(data.companion);state.bonus=data.bonus??null;state.demoBonusXP=0;state.room=roomSnapshot(data.room);state.roomError='';
 state.day=cal.weekday;state.progress=checkedProgress(data.progress);state.packing=checkedProgress(data.packing);
 const url='/api/plan?school='+encodeURIComponent(child.school)+'&grade='+encodeURIComponent(child.grade)+(cal.upcoming?'&nextWeek=1':'');
 try{state.plan=data.familyScan||await get(url);}catch(error){state.plan=null;state.planError=error.message;}
 render();
 $('child-demo-complete').disabled=!adventureProgress(state);
 void get('/api/school-calendar?school='+encodeURIComponent(child.school)+'&year='+cal.year+'&week='+cal.week)
  .then(result=>{if(result?.schoolId===child.school){state.municipal=result;render();}}).catch(()=>{});
}
function initDemo(){
 $('child-demo-banner').hidden=false;$('child-install-box').hidden=true;
 $('child-remove').hidden=true;$('child-refresh').hidden=true;
 document.querySelector('.child-brand')?.removeAttribute('href');
 document.querySelector('link[rel="manifest"]')?.remove();
 for(const note of document.querySelectorAll('.child-local-note')){
  if(/Pakkestatus deles|Lekser og pakkeliste synkroniseres|Quizfremdrift lagres/.test(note.textContent))
   note.textContent='Endringer er midlertidige og forsvinner når demoen avsluttes.';
 }
 $('child-demo-complete').addEventListener('click',()=>{
  const model=adventureProgress(state);if(!model)return;
  for(const mission of [...model.days.flatMap(day=>day.missions),...model.undated]){
   const target=mission.kind==='homework'?state.progress:state.packing;
   target.set(mission.key.slice(mission.kind==='homework'?9:8),true);
  }
  render();
 });
 if(window.parent===window){status('Åpne demomodus fra Min familie.');return;}
 let received=false;
 window.addEventListener('message',event=>{
  if(received||event.source!==window.parent||event.origin!==location.origin||
     event.data?.type!=='skoleuka:guardian-demo-snapshot')return;
  received=true;
  void demoSnapshot(event.data.snapshot).catch(()=>{state.child=null;state.progress=null;state.packing=null;
   $('child-ready').hidden=true;status('Kunne ikke vise demodata. Avslutt demoen og prøv igjen.');});
 });
 status('Henter demodata …');
 window.parent.postMessage({type:'skoleuka:guardian-demo-ready'},location.origin);
}
if(demo)initDemo();
else{
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/barn/sw.js',{scope:'/barn/'}).catch(()=>{});
 const pair=new URL(location.href).searchParams.get('pair');
 if(pair)void activate(pair);
 else void load();
}
