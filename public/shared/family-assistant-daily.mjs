/** Pure scheduling and privacy-first daily briefings for the parent assistant.
 * No network, database writes, personal data persistence or actual sends. */
import {schoolCalendar} from './calendar.mjs';
import {nextIsoDate} from './tomorrow-briefing.mjs';

export const DEFAULT_DAILY_PREFERENCES=Object.freeze({
 morning:false,morningTime:'07:00',evening:false,eveningTime:'19:00',quietWhenEmpty:true
});
const validTime=(value,min,max)=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(value)&&value>=min&&value<=max;
export function normalizeDailyPreferences(input={}){
 return {
  morning:input.morning===true,
  morningTime:validTime(input.morningTime,'06:00','09:00')?input.morningTime:'07:00',
  evening:input.evening===true,
  eveningTime:validTime(input.eveningTime,'16:00','21:00')?input.eveningTime:'19:00',
  quietWhenEmpty:input.quietWhenEmpty!==false
 };
}
const localParts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const mins=value=>Number(value.slice(0,2))*60+Number(value.slice(3,5));
/** Match a 60-minute local delivery window to allow a few scheduler retries.
 * The dispatch claim must be recipient + kind + target date, NOT clock time.
 * Morning Mon-Fri, evening Sun-Thu; no automatic weekend messages. */
export function dailyDigestSlots(now,prefs={}){
 const p=normalizeDailyPreferences(prefs);
 const date=schoolCalendar(now).today;
 const parts=Object.fromEntries(localParts.formatToParts(now).map(x=>[x.type,x.value]));
 const minute=Number(parts.hour)*60+Number(parts.minute);
 const slots=[];
 const add=(kind,time,targetDate)=>{if(minute>=mins(time)&&minute<mins(time)+60)slots.push({kind,targetDate,localDate:date,slotKey:kind+'/'+targetDate});};
 if(p.morning&&['Mon','Tue','Wed','Thu','Fri'].includes(parts.weekday))add('morning',p.morningTime,date);
 if(p.evening&&['Sun','Mon','Tue','Wed','Thu'].includes(parts.weekday))add('evening',p.eveningTime,nextIsoDate(date));
 return slots;
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu;
export function dailyDeliveryKey(userId,slot){
 if(!uuid.test(userId||'')||!['morning','evening'].includes(slot?.kind)||!nextIsoDate(slot?.targetDate))throw Error('Invalid delivery identity');
 return 'daily-v1/'+slot.kind+'/'+slot.targetDate+'/'+userId;
}
const labels={school:'Viktige skolebeskjeder',homework:'Lekser med frist',packing:'Utstyr å huske',weather:'Værbaserte forslag',activity:'Familieaktiviteter',conflict:'Kalenderkonflikter'};
/** Only trusted, server-scoped assistant model is accepted by the future dispatcher.
 * Email body is intentionally generic: no names, titles, locations, sensitive
 * notices or source URLs leave the authenticated dashboard. */
export function buildDailyDigest({slot,model,prefs={}}={}){
 if(!['morning','evening'].includes(slot?.kind)||!nextIsoDate(slot?.targetDate))return {status:'invalid'};
 if(!model||model.targetDate!==slot.targetDate||!Array.isArray(model.insights))return {status:'deferred'};
 const p=normalizeDailyPreferences(prefs);
 if(!p[slot.kind])return {status:'disabled'};
 // Never call a partial/incomplete day quiet, and do not send misleading totals.
 if(model.missing)return {status:'deferred'};
 const items=model.insights.filter(x=>x.date===slot.targetDate&&Object.hasOwn(labels,x.type));
 const types=[...new Set(items.map(x=>x.type))];
 if(!types.length&&p.quietWhenEmpty)return {status:'quiet'};
 const morning=slot.kind==='morning';
 const day=new Intl.DateTimeFormat('nb-NO',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).format(new Date(slot.targetDate+'T12:00:00Z'));
 const subject=morning?'Skoleuka – dagens oversikt':'Skoleuka – forbered morgendagen';
 const text=[subject,day,'',...(types.length?['Dette bør dere se over:',...types.map(type=>'• '+labels[type])]:['Ingen særskilte punkter funnet i de tilgjengelige opplysningene.']),
  '', 'Se oppdaterte detaljer i familiens oversikt: https://www.skoleuka.no/',
  '', 'Du mottar denne e-posten fordi du har valgt automatiske familieoppsummeringer.',
  'Endre eller slå av varsler under Min konto i Skoleuka.'].join('\n');
 return {status:'ready',subject,text,types};
}
