/** Detailed date diagnostics. No new AI call or silent semantic repair. */
import {DAYS} from '../scripts/quality-v60-schema.mjs';
import {validDayDate,checkEvidence} from '../scripts/quality-v70-alpha3-evidence.mjs';
const validIso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function isoWeek(date){
 const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
 return {year:d.getUTCFullYear(),week:Math.ceil(((d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7)};
}
export function diagnoseDate(f,meta,cat){
 if(!f.date)return 'no_date';
 if(!validIso(f.date))return 'invalid_iso_date';
 const actual=DAYS[new Date(f.date+'T00:00:00Z').getUTCDay()-1];
 if(f.day&&f.day!==actual)return 'weekday_mismatch';
 const w=isoWeek(f.date),delta=w.year===meta.year?w.week-meta.week:w.year-meta.year;
 if(!delta)return ['future','past'].includes(f.scope)?'current_week_scope_conflict':'valid';
 if(!['events','notices','dayNotes'].includes(f.category))return 'outside_week_category';
 if(f.scope!==(delta>0?'future':'past'))return 'outside_week_scope_conflict';
 return validDayDate(f,meta.year,meta.week,cat)?'valid':'outside_week_date_not_explicit';
}
export function dateDiagnostics(candidate,meta,cat){
 const rows=(candidate?.quarantine||[]).filter(f=>f.reasons?.includes('date_scope')).map(f=>({
  category:f.category,code:diagnoseDate(f,meta,cat),page:f.evidence?.[0]?.page??null,
  // School document dates only; do not expose text, quotes, IDs or personal data.
  date:validIso(f.date)?f.date:null,day:DAYS.includes(f.day)?f.day:null,
  scope:['current','future','past','standing'].includes(f.scope)?f.scope:null,
  regionallyVerified:(f.evidence||[]).some(e=>checkEvidence(e,cat)==='regional_text')
 }));
 return {count:rows.length,byReason:rows.reduce((o,r)=>(o[r.code]=(o[r.code]||0)+1,o),{}),rows};
}
