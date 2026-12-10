import {calendarColor,calendarDayLanes,calendarShortTitle} from './family-calendar-v3.mjs';
import {contentCategory,contentCategoryLabel} from './content-categories.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeLink=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}};
const dateLabel=date=>date?new Intl.DateTimeFormat('nb-NO',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')):'Uten bestemt dag';
const kindLabel=item=>contentCategoryLabel(item.kind);
export function calendarV3Markup(model,{today='',profiles=[],selectedChildId='',showHomework=true}={}){
 const entries=new Map();let id=0;
 const colors=new Map(profiles.map(p=>p.id).sort().map((id,i)=>[id,1+i%8]));
 const colorOf=id=>colors.get(id)??calendarColor(id);
 function card(item){
  const key=String(++id);entries.set(key,item);
  const color=colorOf(item.childId);
  const kind=item.kind;
  return '<article class="family-agenda-item calendar-v3-card kind-'+esc(kind)+' content-kind-'+contentCategory(kind)+' cal-color-'+color+'">'+
   '<button type="button" class="calendar-v3-open sk-action sk-action--card" data-calendar-entry="'+key+'" aria-haspopup="dialog" aria-controls="family-calendar-detail" aria-label="'+esc(item.title+' · '+(item.scope||kindLabel(item)))+'">'+
   (item.timeLabel||item.time?'<span class="calendar-v3-time">'+esc(item.timeLabel||item.time)+'</span>':'')+
   '<strong>'+esc(calendarShortTitle(item))+'</strong>'+
   '<span class="calendar-v3-person"><span class="calendar-v3-dot" aria-hidden="true"></span>'+esc(item.scope||kindLabel(item))+'</span>'+
   '</button></article>';
 }
 function completed(items,date,total){
  if(!items.length)return '';
  const key=String(++id);entries.set(key,{kind:'homework-group',date,title:'Fullførte lekser',items});
  return '<article class="family-agenda-item kind-homework content-kind-homework calendar-v3-completed" data-calendar-count="'+items.length+'">'+
   '<button type="button" class="calendar-v3-open sk-action sk-action--card" data-calendar-entry="'+key+'" aria-haspopup="dialog" aria-controls="family-calendar-detail">'+
   '<strong>✓ '+(items.length===total?'Alle ferdig':items.length+' av '+total+' ferdig')+'</strong></button></article>';
 }
 const days=model.days.map(d=>{
  const date=d.date.slice(-2).replace(/^0/,'');
  return '<section class="family-agenda-day calendar-v3-day'+(today===d.date?' today':'')+'" data-date="'+esc(d.date)+'" aria-label="'+esc(d.title)+'">'+
   '<h3><span>'+esc(d.weekday)+'</span><strong>'+esc(date)+'</strong>'+(today===d.date?'<small>I dag</small>':'')+'</h3>'+
   calendarDayLanes(d).filter(l=>showHomework||l.id!=='homework').map(l=>'<section class="calendar-v3-lane" data-calendar-lane="'+l.id+'"><h4>'+l.label+'</h4><div class="calendar-v3-lane-items">'+
    l.entries.map(card).join('')+(l.completed?completed(l.completed,d.date,l.total):'')+
    (!l.entries.length&&!l.completed?.length?'<span class="calendar-v3-empty" aria-hidden="true">–</span>':'')+
    '</div></section>').join('')+'</section>';
 }).join('');
 const undated=model.undated.map(card).join('');
 const upcoming=(model.upcoming||[]).map(item=>'<div class="calendar-v3-upcoming-item"><small>'+esc(dateLabel(item.date))+'</small>'+card(item)+'</div>').join('');
 const legend=profiles.filter(p=>!selectedChildId||p.id===selectedChildId).map(p=>'<span class="calendar-v3-person cal-color-'+colorOf(p.id)+'"><span class="calendar-v3-dot" aria-hidden="true"></span>'+esc(p.name)+'</span>').join('');
 return {days,undated,upcoming,legend,entries};
}
function itemDetail(item){
 const source=safeLink(item.source?.url);
 return '<div class="calendar-v3-detail-entry"><p class="calendar-v3-detail-type">'+esc(kindLabel(item))+'</p>'+
  '<h3>'+esc(item.title)+'</h3>'+
  '<p class="calendar-v3-detail-meta">'+esc([item.scope,item.timeLabel||item.time,item.checked?'✓ Fullført':null].filter(Boolean).join(' · '))+'</p>'+
  (item.details?'<p>'+esc(item.details)+'</p>':'')+
  (source?'<a class="sk-action sk-action--link" href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">Kilde: '+esc(item.source.name||'Skolens PDF')+' ↗</a>':'')+
  (item.kind==='family'&&item.activityId?'<button type="button" class="sk-action sk-action--modal" data-family-agenda-edit="'+esc(item.activityId)+'">Endre aktivitet</button>':'')+
  (item.kind==='homework'&&item.childId&&!item.preview?'<button type="button" class="sk-action sk-action--navigate" data-calendar-child="'+esc(item.childId)+'">Åpne barnets ukeplan</button>':'')+
  '</div>';
}
export function calendarDetailMarkup(item){
 return '<p class="calendar-v3-detail-date">'+esc(dateLabel(item.date))+'</p>'+
  (item.kind==='homework-group'?item.items.map(itemDetail).join(''):itemDetail(item));
}
