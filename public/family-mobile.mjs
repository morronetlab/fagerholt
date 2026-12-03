/** Shared guardian dashboard navigation across phones and desktop. */
const KEY='skoleuka.family.mobile.v1';
const VIEWS=new Set(['overview','calendar','activities']);
const SHORT_DAYS=['Man','Tir','Ons','Tor','Fre','Lør','Søn'];
const root=()=>document.getElementById('family-view');
const nav=()=>document.getElementById('family-mobile-nav');
const dayNav=()=>document.getElementById('family-mobile-days');
const days=()=>[...document.querySelectorAll('#family-agenda-days > .family-agenda-day')];
const mobile=()=>window.matchMedia('(max-width:700px)').matches;
const stored=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||'null');}catch{return null;}};
export function initFamilyMobileUI(){
 const previous=stored();
 let view=VIEWS.has(previous?.view)?previous.view:'overview';
 let kind=['all','school','homework','family'].includes(previous?.kind)?previous.kind:'all';
 let day=previous?.day==='all'||previous?.day==='today'||/^[0-6]$/.test(String(previous?.day))?
  String(previous.day):'today';
 const save=()=>{try{sessionStorage.setItem(KEY,JSON.stringify({view,day,kind}));}catch{}};
 const options=document.getElementById('family-mobile-calendar-options');
 const dayStatus=document.getElementById('family-mobile-day-status');
 const kindNav=document.getElementById('family-mobile-kind-filter');
 const childDialog=document.getElementById('family-mobile-child-dialog');
 const childOpen=document.getElementById('family-mobile-child-open');
 const childSelect=document.getElementById('family-agenda-child');
 const childOptions=document.getElementById('family-mobile-child-options');
 const childEmpty=document.getElementById('family-mobile-filter-empty');
 function refreshChildSelector(){
  childOpen.firstChild.textContent=childSelect.selectedOptions[0]?.textContent||'Alle barn';
 }
 function renderChildOptions(){
  childOptions.replaceChildren();
  for(const option of childSelect.options){
   const button=document.createElement('button');
   button.type='button';button.className='family-mobile-child-option sk-action sk-action--choice';
   button.textContent=option.value?'👤 '+option.textContent:'👪 Alle barn';
   button.dataset.childId=option.value;
   button.setAttribute('aria-pressed',String(childSelect.value===option.value));
   childOptions.append(button);
  }
 }
 function paintTabs(){
  root().dataset.familyMobileView=view;
  for(const button of nav().querySelectorAll('[data-family-mobile-tab]'))
   button.setAttribute('aria-pressed',String(button.dataset.familyMobileTab===view));
  // "Aktiviteter" is the dedicated list, not another nested menu. Expand it
  // when entering the tab, but don't reopen over an active edit form.
  if(view==='activities'&&!document.getElementById('family-activity-dialog').open)
   document.getElementById('family-activity-manage').open=true;
 }
 function refreshDays(){
  refreshChildSelector();
  for(const button of kindNav.querySelectorAll('[data-family-kind]'))
   button.setAttribute('aria-pressed',String(button.dataset.familyKind===kind));
  const list=days();
  for(const item of document.querySelectorAll('#family-agenda-days .family-agenda-item')){
   const visible=kind==='all'||item.classList.contains('kind-'+kind)||kind==='school'&&item.classList.contains('kind-municipal');
   item.classList.toggle('family-mobile-kind-hidden',!visible);
  }
  const visibleCount=dayEl=>[...dayEl.querySelectorAll('.family-agenda-item')].filter(item=>
   kind==='all'||item.classList.contains('kind-'+kind)||kind==='school'&&item.classList.contains('kind-municipal')).reduce((n,item)=>n+(Number(item.dataset.calendarCount)||1),0);
  if(!list.length)return;
  const current=list.findIndex(el=>el.classList.contains('today'));
  const chosen=day==='all'?-1:day==='today'?
   (current>=0?current:0):Math.min(Number(day),Math.max(0,list.length-1));
  const select=day==='all'?'all':String(chosen);
  // Keep all visible days selectable, including weekends when expanded.
  dayNav().dataset.weekend=String(list.length>5);
  dayNav().innerHTML=list.map((el,index)=>{
   const heading=el.querySelector('h3')?.textContent||'';
   const date=el.dataset.date?.slice(-2).replace(/^0/,'')||heading.match(/\b(\d{1,2})\b/)?.[1]||'–';
   const count=visibleCount(el);
   return '<button type="button" class="family-mobile-day-tile sk-action sk-action--choice" data-family-mobile-day="'+index+
    '" aria-pressed="'+String(select===String(index))+
    '" aria-label="'+SHORT_DAYS[index]+' '+date+', '+count+' hendelser">'+
    '<span class="family-mobile-day-name">'+SHORT_DAYS[index]+'</span>'+
    '<strong class="family-mobile-day-date">'+date+'</strong>'+
    '<span class="family-mobile-day-indicator'+(count?' has-events':'')+
    '" aria-hidden="true"></span></button>';
  }).join('');
  list.forEach((el,index)=>el.classList.toggle('family-mobile-day-hidden',
   chosen!==-1&&index!==chosen));
  const full=select==='all';
  const count=full?list.reduce((total,el)=>total+visibleCount(el),0):
   list[chosen]?visibleCount(list[chosen]):0;
  const heading=full?'Hele uka':list[chosen]?.getAttribute('aria-label')||list[chosen]?.querySelector('h3')?.textContent||'Valgt dag';
  dayStatus.textContent=heading+' · '+count+' hendelse'+(count===1?'':'r');
  childEmpty.hidden=count!==0||kind==='all';
  const weekButton=options.querySelector('[data-family-mobile-range]');
  weekButton.textContent=full?'Vis én dag':'Vis hele uka';
  weekButton.setAttribute('aria-pressed',String(full));
  const weekendButton=options.querySelector('[data-family-mobile-weekend]');
  const original=document.getElementById('family-agenda-weekend-toggle');
  weekendButton.hidden=original.hidden;
  weekendButton.textContent=original.getAttribute('aria-expanded')==='true'?'Skjul helg':'Vis helg';
  if(!mobile())list.forEach(el=>el.classList.remove('family-mobile-day-hidden'));
 }
 function selectView(next,{scroll=false}={}){
  if(!VIEWS.has(next))return;
  view=next;save();paintTabs();
  if(scroll)root().scrollIntoView({block:'start',behavior:'auto'});
 }
 childOpen.addEventListener('click',()=>{renderChildOptions();childDialog.showModal();});
 document.getElementById('family-mobile-child-close').addEventListener('click',()=>childDialog.close());
 childOptions.addEventListener('click',event=>{
  const button=event.target.closest('[data-child-id]');
  if(!button)return;
  childSelect.value=button.dataset.childId;
  childDialog.close();
  childSelect.dispatchEvent(new Event('change',{bubbles:true}));
 });
 childDialog.addEventListener('close',()=>childOpen.focus({preventScroll:true}));
 kindNav.addEventListener('click',event=>{
  const button=event.target.closest('[data-family-kind]');
  if(!button)return;
  kind=button.dataset.familyKind;save();refreshDays();
 });
 nav().addEventListener('click',event=>{
  const button=event.target.closest('[data-family-mobile-tab]');
  if(button)selectView(button.dataset.familyMobileTab,{scroll:true});
 });
 dayNav().addEventListener('click',event=>{
  const button=event.target.closest('[data-family-mobile-day]');
  if(!button)return;
  day=button.dataset.familyMobileDay;save();refreshDays();
 });
 options.addEventListener('click',event=>{
  if(event.target.closest('[data-family-mobile-range]')){
   day=day==='all'?'today':'all';
   save();refreshDays();options.open=false;
  }else if(event.target.closest('[data-family-mobile-weekend]')){
   // Only the existing guarded family UI changes the weekend state.
   document.getElementById('family-agenda-weekend-toggle').click();
   day='all';save();refreshDays();options.open=false;
  }
 });
 paintTabs();
 return {refreshDays,view:()=>view,selectView,
  selectCalendarDate:date=>{
   const index=days().findIndex(el=>el.dataset.date===date);
   if(index<0)return false;
   day=String(index);save();refreshDays();return true;
  },
  showAllDays:()=>{day='all';save();refreshDays();}};
}
