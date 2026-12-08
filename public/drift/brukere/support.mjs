/** Isolated in-memory admin authentication. No guardian session/storage reuse. */
import {validSupabaseConfig} from '../../shared/cloud-account.mjs';
import {siteConfig} from '../../site-config.mjs';
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
const btn=(text,fn)=>{const b=el('button',text,'secondary');b.type='button';b.addEventListener('click',fn);return b;};
const messages={support_disabled:'Reell supporttilgang er ikke aktivert. Bruk fiktiv familie i preview.',no_admin_role:'Kontoen har ikke en godkjent supportrolle.',fresh_mfa_required:'Tofaktorøkten har utløpt. Logg inn på nytt.',login_required:'Logg inn på nytt.',reason_required:'Velg formål.',invalid_filter:'Ugyldig filter.',filter_too_broad:'Velg et smalere filter.',support_unavailable:'Kunne ikke hente supportdata. Ingen endringer er gjort.',audit_unavailable:'Tilgangsloggen er utilgjengelig. Oppslag er blokkert.',admin_required:'Krever administratorrolle.'};
let liveEnabled=false,config=null,token='',email='',expires=0,role='',demo=false,generation=0,offset=0,hasMore=false,filters=null,timer=null,detail=null,view='guardian',childIndex=0,requestSeq=0;
const message=(s='',bad=false)=>{$('message').textContent=s;$('message').classList.toggle('error',bad);};
const fmt=x=>x?new Date(x).toLocaleString('nb-NO'):'Ikke registrert';
const schools=Object.entries(siteConfig.schools).sort((a,b)=>a[1].name.localeCompare(b[1].name,'nb-NO'));
for(const [id,s] of schools){const o=el('option',s.name);o.value=id;$('school').append(o);}
for(let i=1;i<=7;i++){const o=el('option',i+'. trinn');o.value=String(i);$('grade').append(o);}
function clearSecret(){token='';$('secret-value').textContent='';$('factor-secret').hidden=true;$('otp').value='';$('mfa-code').value='';$('factor').replaceChildren();}
function clearDetail(){requestSeq++;detail=null;$('snapshot').replaceChildren();$('snapshot').hidden=true;}
function lock(msg='Administrasjonen er låst.'){
 generation++;clearInterval(timer);timer=null;clearSecret();expires=0;role='';demo=false;email='';offset=0;hasMore=false;filters=null;clearDetail();$('families').replaceChildren();$('audit-rows').replaceChildren();$('dashboard').hidden=true;$('login').hidden=false;$('email-form').hidden=!liveEnabled;$('otp-form').hidden=true;$('mfa-form').hidden=true;$('reset-login').hidden=true;$('audit-panel').hidden=true;$('email').value='';$('reason').value='';$('name').value='';$('school').value='';$('grade').value='';$('list-status').textContent='';$('prev').disabled=true;$('next').disabled=true;message(msg);
}
async function publicConfig(){
 if(config)return config;
 const r=await fetch('/api/account-config',{cache:'no-store',credentials:'same-origin'}),d=await r.json();
 if(!r.ok||!d.enabled||!validSupabaseConfig(d))throw Error('Innlogging er ikke konfigurert.');
 return config=d;
}
async function auth(path,body,access=token){
 const c=await publicConfig(),headers={apikey:c.publishableKey,Accept:'application/json'};
 if(access)headers.Authorization='Bearer '+access;
 if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(c.url.replace(/\/$/,'')+'/auth/v1/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
 const d=await r.json().catch(()=>null);if(!r.ok)throw Error('Innloggingen kunne ikke bekreftes. Kontroller koden eller prøv på nytt.');return d;
}
async function api(input){
 const g=generation;
 const r=await fetch('/.netlify/functions/support-admin',{method:'POST',headers:{'Content-Type':'application/json','X-Skoleuka-Support-Session':token},body:JSON.stringify(input),cache:'no-store',credentials:'same-origin',referrerPolicy:'no-referrer',redirect:'error'});
 const data=await r.json().catch(()=>({}));if(g!==generation)throw Error('Økten er avsluttet.');
 if(!r.ok){const error=Error(messages[data.error]||'Administrasjonstjenesten er utilgjengelig.');if(input.action!=='status'&&[401,403].includes(r.status))lock(error.message);throw error;}return data;
}
function tick(){if(expires<=Date.now()){lock('Økten er utløpt. Logg inn på nytt.');return;}$('expiry').textContent='Økt utløper om '+Math.ceil((expires-Date.now())/60000)+' min';}
function openDashboard(isDemo,admin,until){
 demo=isDemo;role=admin;expires=until;$('login').hidden=true;$('dashboard').hidden=false;$('mode').textContent=demo?'DEMO · Fiktive data':'SUPPORTMODUS · Skrivebeskyttet';$('audit-panel').hidden=role!=='admin'||demo;$('reason').value=demo?'qa':'';
 clearInterval(timer);tick();timer=setInterval(tick,1000);message(demo?'Ingen reelle kontoer eller API-kall.':'Velg formål og søk etter familien.');
 if(demo)void search(true);
}
async function submit(form,fn){
 const g=generation,buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);message('');
 try{await fn(g);}catch(e){if(g===generation)message(e.message,true);}finally{buttons.forEach(b=>b.disabled=false);}
}
$('email-form').addEventListener('submit',e=>{e.preventDefault();if(!liveEnabled)return;void submit(e.currentTarget,async g=>{
 email=$('email').value.trim().toLowerCase();await auth('otp',{email,create_user:false},'');if(g!==generation)return;$('email-form').hidden=true;$('otp-form').hidden=false;$('reset-login').hidden=false;$('otp').focus();message('Sjekk e-posten din.');
});});
$('otp-form').addEventListener('submit',e=>{e.preventDefault();void submit(e.currentTarget,async g=>{
 const d=await auth('verify',{email,token:$('otp').value.trim(),type:'email'},'');if(g!==generation)return;if(!d?.access_token)throw Error('Mangler innloggingssesjon.');token=d.access_token;$('otp').value='';
 const status=await api({action:'status'});if(g!==generation)return;
 const user=await auth('user');if(g!==generation)return;
 $('factor').replaceChildren();for(const f of (user?.factors||[]).filter(f=>f.factor_type==='totp'&&f.status==='verified')){const o=el('option',f.friendly_name||'Autentiseringsapp');o.value=f.id;$('factor').append(o);}
 $('otp-form').hidden=true;$('mfa-form').hidden=false;$('enroll').hidden=$('factor').options.length>0;$('factor-help').textContent=$('factor').options.length?'Skriv kode fra autentiseringsappen.':'Ingen autentiseringsapp registrert. Sett opp tofaktor før du fortsetter.';
});});
$('enroll').addEventListener('click',async()=>{
 const g=generation;$('enroll').disabled=true;try{
  const d=await auth('factors',{factor_type:'totp',friendly_name:'Skoleuka support',issuer:'Skoleuka'});if(g!==generation)return;
  if(!d?.id||!d.totp?.secret)throw Error('Kunne ikke sette opp tofaktor.');
  const o=el('option','Ny autentiseringsapp');o.value=d.id;$('factor').replaceChildren(o);$('secret-value').textContent=d.totp.secret;$('factor-secret').hidden=false;$('enroll').hidden=true;
 }catch(e){if(g===generation)message(e.message,true);}finally{$('enroll').disabled=false;}
});
$('mfa-form').addEventListener('submit',e=>{e.preventDefault();void submit(e.currentTarget,async g=>{
 const id=$('factor').value;if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('Velg autentiseringsenhet.');
 const challenge=await auth('factors/'+id+'/challenge',{});if(g!==generation)return;
 const d=await auth('factors/'+id+'/verify',{challenge_id:challenge.id,code:$('mfa-code').value.trim()});if(g!==generation)return;
 if(!d?.access_token)throw Error('Mangler verifisert økt.');token=d.access_token;$('mfa-code').value='';$('secret-value').textContent='';$('factor-secret').hidden=true;
 const status=await api({action:'status'});if(g!==generation)return;if(status.mfaRequired||!status.expiresAt)throw Error('Tofaktor er ikke bekreftet av serveren.');openDashboard(false,status.role,status.expiresAt);
});});
$('reset-login').addEventListener('click',()=>lock());
$('logout').addEventListener('click',()=>lock());
window.addEventListener('pagehide',()=>lock());
const demoFamily={id:'demo-family',name:'Eksempelfamilien',createdAt:'2026-11-01T09:00:00Z',children:[{school:'fagerholt',grade:'3'},{school:'fagerholt',grade:'7'}]};
function demoSnapshot(){
 const make=(nickname,grade,figure,xp)=>({id:'demo-'+grade,nickname,school:'fagerholt',schoolName:'Fagerholt skole',grade,group:'Eksempelgruppe',companion:{enabled:true,figure,name:'',xp,level:xp>=50?2:1,remaining:xp>=50?130-xp:50-xp,value:xp>=50?xp-50:xp,max:xp>=50?80:50,updatedAt:'2026-12-08T09:00:00Z'},devices:[{active:true,lastSeenAt:'2026-12-08T09:00:00Z'}],rewardSummary:{events:3,weekXp:12},room:[{item:'demo-item',equipped:true}],planStatus:'cached',planCreatedAt:'2026-12-07T08:00:00Z',homework:[{text:'Les side 12–15',subject:'Norsk',due:'Torsdag',completed:true},{text:'Øv på ukas ord',subject:'Engelsk',due:'Fredag',completed:false}],days:['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'].map(day=>({day,packing:day==='Tirsdag'?[{label:'Gymtøy',completed:false}]:[],events:day==='Tirsdag'?[{time:'09:00',entries:[{title:'Kroppsøving'}]}]:[],notes:[],attendance:[]})),notices:['Husk lesebok denne uken.'],diagnostics:{storedHomework:1,storedPacking:0,unmatchedCompletedHomework:0,unmatchedCompletedPacking:0,quality:'partial'}});
 return {family:{...demoFamily,guardianCount:2,roles:['owner','guardian']},calendar:{year:2026,week:50,capturedAt:'2026-12-08T12:00:00Z'},children:[make('Eksempelbarn 1','3','pixel',22),make('Eksempelbarn 2','7','luna',70)],activities:[{date:'2026-12-08',title:'Eksempelaktivitet',start:'17:00',end:'18:00'}],readOnly:true,limitations:['Fiktiv demonstrasjon. Ingen reelle brukerdata.']};
}
$('demo').addEventListener('click',()=>{lock('');openDashboard(true,'support',Date.now()+15*60*1000);});
function renderFamilies(data){
 const container=$('families');container.replaceChildren();$('list-status').textContent=data.families.length?'Viser '+data.families.length+' familier fra treff '+(offset+1):'Ingen familier funnet.';
 for(const f of data.families){
  const card=el('article',undefined,'support-family'),left=el('div');left.append(el('h3',f.name||'Familie uten navn'),el('p',f.children.length+' barn · '+f.children.map(c=>(siteConfig.schools[c.school]?.name||c.school)+' '+c.grade+'. trinn').join(' / '),'hint'),el('p','Registrert: '+fmt(f.createdAt),'hint'));card.append(left,btn('Åpne supportvisning',()=>void openFamily(f.id)));container.append(card);
 }
 hasMore=data.hasMore;$('prev').disabled=offset===0;$('next').disabled=!hasMore;
}
async function search(reset=false){
 const g=generation,seq=++requestSeq;if(reset){offset=0;filters={name:$('name').value.trim(),school:$('school').value,grade:$('grade').value};}
 clearDetail();const activeSeq=requestSeq;$('families').replaceChildren();$('list-status').textContent='Henter …';$('prev').disabled=true;$('next').disabled=true;
 try{
  if(!$('reason').value)throw Error('Velg formål.');
  const data=demo?{families:(!filters.name||demoFamily.name.toLowerCase().includes(filters.name.toLowerCase()))&&demoFamily.children.some(c=>(!filters.school||c.school===filters.school)&&(!filters.grade||c.grade===filters.grade))?[demoFamily]:[],hasMore:false}:await api({action:'list',reason:$('reason').value,...filters,offset});
  if(g!==generation||activeSeq!==requestSeq)return;renderFamilies(data);
 }catch(e){if(g===generation&&activeSeq===requestSeq){$('list-status').textContent='';message(e.message,true);}}
}
$('search-form').addEventListener('submit',e=>{e.preventDefault();void search(true);});
$('prev').addEventListener('click',()=>{if(offset>=20){offset-=20;void search();}});$('next').addEventListener('click',()=>{if(hasMore){offset+=20;void search();}});
async function openFamily(id){
 const g=generation;clearDetail();const seq=requestSeq;
 $('snapshot').hidden=false;$('snapshot').textContent='Henter skrivebeskyttet visning …';
 try{const data=demo?demoSnapshot():await api({action:'snapshot',reason:$('reason').value,familyId:id});if(g!==generation||seq!==requestSeq)return;detail=data;view='guardian';childIndex=0;renderDetail();}
 catch(e){if(g===generation&&seq===requestSeq){clearDetail();message(e.message,true);}}
}
function section(title,rows){const d=el('details');d.append(el('summary',title));if(!rows.length)d.append(el('p','Ingen registrerte elementer.','hint'));else for(const x of rows)d.append(x);return d;}
function task(text,sub,done){const n=el('div',undefined,'support-task'+(done?' done':''));n.append(el('strong',(done?'✓ ':'○ ')+text));if(sub)n.append(el('small',sub));return n;}
function childCard(c,full=false){
 const card=el('article',undefined,'support-child'),head=el('div',undefined,'support-profile');head.append(el('div',c.nickname||'Barn'),el('span',c.grade+'. trinn · '+c.schoolName,'hint'));card.append(head,el('p','Gruppe: '+(c.group||'Ikke valgt'),'hint'));
 if(c.companion){const p=c.companion;card.append(el('h3',(p.name||p.figure||'Kompis')+' · nivå '+p.level),el('p',p.xp+' XP · '+p.remaining+' XP til neste nivå'));const progress=el('progress');progress.className='support-progress';progress.value=p.value;progress.max=Math.max(1,p.max);progress.setAttribute('aria-label','Kompisprogresjon');card.append(progress);}
 else card.append(el('p','Ingen lagret kompisprofil.','hint'));
 if(c.planStatus!=='cached')card.append(el('p','Ingen tilsvarende lagret AI-ukeplan. Ingen ny tolking startes.','support-warn'));
 else{
  card.append(el('p',c.homework.filter(x=>x.completed).length+' av '+c.homework.length+' lekser fullført · Lagret plan '+fmt(c.planCreatedAt),'hint'));
  card.append(section('Lekser',c.homework.map(x=>task(x.text,[x.subject,x.due].filter(Boolean).join(' · '),x.completed))));
  for(const d of c.days){if(d.closed){card.append(el('p',d.day+' · fri','hint'));continue;}const rows=[...d.packing.map(x=>task(x.label,x.note,x.completed)),...d.events.flatMap(x=>x.entries.map(y=>el('p',[x.time,y.title,y.endTime].filter(Boolean).join(' · ')))),...d.notes.map(x=>el('p',x.text)),...d.attendance.map(x=>el('p',[x.time,x.text].filter(Boolean).join(' · ')))];if(rows.length)card.append(section(d.day,rows));}
  card.append(section('Beskjeder',c.notices.map(x=>el('p',x))));
 }
 if(full){
  card.append(section('Synkronisering og diagnostikk',[el('p','Belønningshendelser denne uken: '+c.rewardSummary.events+' · '+c.rewardSummary.weekXp+' XP'),...c.devices.map(x=>el('p',(x.active?'Aktiv':'Inaktiv')+' enhet · Sist sett: '+fmt(x.lastSeenAt),'support-device')),...(c.diagnostics?[el('p','Lagrede lekseavkrysninger: '+c.diagnostics.storedHomework+' · Pakkeliste: '+c.diagnostics.storedPacking),el('p','Fullførte nøkler uten treff i lagret plan: '+c.diagnostics.unmatchedCompletedHomework+' lekser / '+c.diagnostics.unmatchedCompletedPacking+' pakkepunkter'),el('p','Planstatus: '+c.diagnostics.quality)]:[])]));
  card.append(section('Samleobjekter',c.room.map(x=>el('p',x.item+(x.equipped?' · i bruk':'')))));
 }
 return card;
}
function renderDetail(){
 const box=$('snapshot');box.replaceChildren();if(!detail)return;const d=detail;
 const bar=el('div',undefined,'support-bar');bar.append(el('strong',(demo?'DEMO':'SUPPORTMODUS')+' · '+d.family.name+' · Skrivebeskyttet'),btn('Avslutt familievisning',clearDetail));box.append(bar,el('h2',d.family.name),el('p',d.family.guardianCount+' foresatte · Uke '+d.calendar.week+'/'+d.calendar.year+' · Avlest '+fmt(d.calendar.capturedAt),'hint'));
 for(const x of d.limitations)box.append(el('p',x,'hint'));
 const tabs=el('div',undefined,'support-tabs');const guardian=btn('Foresattvisning',()=>{view='guardian';renderDetail();});guardian.setAttribute('aria-pressed',String(view==='guardian'));tabs.append(guardian);
 d.children.forEach((c,i)=>{const b=btn('Barnevisning · '+c.nickname,()=>{view='child';childIndex=i;renderDetail();});b.setAttribute('aria-pressed',String(view==='child'&&childIndex===i));tabs.append(b);});box.append(tabs);
 if(view==='guardian'){const grid=el('div',undefined,'support-grid');for(const c of d.children)grid.append(childCard(c));box.append(grid,section('Familiens aktiviteter',d.activities.map(x=>el('p',[x.date,x.start,x.end,x.title].filter(Boolean).join(' · ')))));}
 else if(d.children[childIndex]){const c=d.children[childIndex];box.append(childCard(c,true),section('Aktiviteter for barnet',d.activities.filter(x=>!x.childId||x.childId===c.id).map(x=>el('p',[x.date,x.start,x.end,x.title].filter(Boolean).join(' · ')))));}
}
$('audit').addEventListener('click',async()=>{const g=generation;try{const data=await api({action:'audit',reason:$('reason').value});if(g!==generation)return;const container=$('audit-rows');container.replaceChildren();const wrap=el('div',undefined,'support-log'),table=el('table'),header=el('tr');for(const h of ['Tid','Administrator-ID','Handling','Formål','Familie-ID'])header.append(el('th',h));table.append(header);for(const x of data.entries){const tr=el('tr');for(const value of [fmt(x.at),x.actor,x.action,x.reason,x.target||'–'])tr.append(el('td',value));table.append(tr);}wrap.append(table);container.append(wrap);}catch(e){if(g===generation)message(e.message,true);}});

// Do not send real login codes from a disabled or preview workspace.
$('email-form').hidden=true;
if(location.origin==='https://www.skoleuka.no')fetch('/.netlify/functions/support-admin',{cache:'no-store',credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(d=>{liveEnabled=d?.enabled===true;if(!demo&&!$('login').hidden)$('email-form').hidden=!liveEnabled;}).catch(()=>{});
