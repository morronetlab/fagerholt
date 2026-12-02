/** Pure HTML renderer for the optional, session-only homework planner. */
import {DAYS} from './calendar.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=date=>new Intl.DateTimeFormat('nb-NO',{timeZone:'UTC',weekday:'long',day:'numeric',month:'numeric'}).format(new Date(date+'T12:00:00Z'));
export function homeworkPlannerMarkup(model,{actualToday,childId=''}={}){
 const entries=model.entries.filter(x=>!childId||x.childId===childId);
 const visible=new Set(entries.map(x=>x.key));
 const row=item=>{
  const deadline=item.deadline?label(item.deadline):'Ikke oppgitt';
  const name=[item.subject,item.text].filter(Boolean).join(' – ');
  const dateOptions=item.allowed.map(date=>'<option value="'+esc(date)+'"'+(date===item.date?' selected':'')+'>'+esc(label(date))+'</option>').join('');
  const move=item.date&&!item.fixed&&item.allowed.length>1?
   '<label class="homework-planner-move"><span>Flytt til</span><select data-planner-task="'+esc(item.key)+'" aria-label="'+esc('Flytt '+item.childName+' – '+name)+'">'+dateOptions+'</select></label>':'';
  const note=item.done?'Fullført':model.approved?'Planlagt dag – skolens frist gjelder fortsatt.':item.reason==='overdue'?'Fristen har passert – avklar med skolen.':!item.date?'Ingen tilgjengelig dag denne uka.':item.fixed?'Daglig oppgave – fast dag.':item.date===item.deadline?'Samme dag som skolefristen – sjekk når leksen skal leveres.':'';
  return '<article class="homework-planner-task'+(item.done?' is-done':'')+'"><div class="homework-planner-task-copy"><strong>'+esc(item.childName)+' · '+esc(name)+'</strong><small>Skolens frist: '+esc(deadline)+' · ca. '+item.minutes+' min</small>'+
   (item.manual?'<small>Manuelt valgt</small>':'')+(item.activityCount?'<small>Aktivitet registrert denne dagen.</small>':'')+
   (note?'<small class="homework-planner-warning">'+esc(note)+'</small>':'')+'</div>'+move+'</article>';
 };
 const days=model.days.filter(day=>!day.past).map(day=>{
  const items=day.items.filter(item=>visible.has(item.key));
  const minutes=items.reduce((n,x)=>n+x.minutes,0);
  return '<section class="homework-planner-day"><h4>'+esc(day.label)+(day.date===actualToday?' · I dag':'')+'<small>'+(minutes?'ca. '+minutes+' min':'')+'</small></h4>'+
   (items.length?items.map(row).join(''):'<p>Ingen planlagte lekser.</p>')+'</section>';
 }).join('');
 const unscheduled=model.unscheduled.filter(x=>visible.has(x.key));
 const total=entries.filter(x=>x.date).reduce((n,x)=>n+x.minutes,0);
 return (model.missing?'<p class="homework-planner-warning" role="status">Forslaget kan være ufullstendig. Ukeplaner, aktiviteter eller progresjon mangler eller synkroniseres.</p>':'')+
  '<p class="homework-planner-totals">'+entries.filter(x=>x.date).length+' planlagte lekser · ca. '+total+' min totalt</p>'+
  (entries.length?days+(unscheduled.length?'<section class="homework-planner-day"><h4>Må avklares</h4>'+unscheduled.map(row).join('')+'</section>':''):
   '<p>'+(model.missing?'Venter på opplysninger.':'Ingen gjenstående lekser i denne visningen.')+'</p>');
}
