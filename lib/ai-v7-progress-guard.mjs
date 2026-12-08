/** Exact compatibility audit using current guardian/child fingerprint functions.
 * No aliases, migrations, progress imports, reward writes or user data. */
import {taskFingerprint} from '../public/shared/task-fingerprint.mjs';
import {packingFingerprint} from '../public/shared/packing-fingerprint.mjs';
import {expandHomework} from '../public/shared/homework-view.mjs';
import {DAYS} from '../public/shared/calendar.mjs';
import {packingText} from '../public/shared/plan-display.mjs';
const unique=a=>[...new Set(a)];
function inventory(plan,identity){
 const homework=expandHomework(plan.homework).map(task=>taskFingerprint({...identity,task}));
 // The child renderer deduplicates same label/group per day. Preserve scope
 // and the prepareBy fingerprint; ignore duplicate everyday + day entries.
 const packing=[];
 for(const day of DAYS){
  const byLabel=new Map();
  for(const item of [...(plan.everyday||[]),...(plan.days?.[day]?.bring||[])]){
   const label=String(item?.label||item?.text||item||'').trim();if(!label)continue;
   const k=label.normalize('NFC').toLocaleLowerCase('nb-NO').replace(/\s+/g,' ')+'|'+String(item?.group||'').normalize('NFC').toLocaleLowerCase('nb-NO').replace(/\s+/g,' ').trim();
   if(!byLabel.has(k))byLabel.set(k,{label:packingText(label),group:item?.group||null,prepareBy:item?.prepareBy});
  }
  for(const item of byLabel.values())packing.push(packingFingerprint({...identity,day,item}));
 }
 return {homework,packing};
}
function compare(a,b){
 const old=new Set(a),next=new Set(b);
 return {legacy:old.size,candidate:next.size,shared:[...old].filter(k=>next.has(k)).length,removed:[...old].filter(k=>!next.has(k)).length,added:[...next].filter(k=>!old.has(k)).length,legacyDuplicates:a.length-old.size,candidateDuplicates:b.length-next.size};
}
export function compareProgressKeys(legacy,candidate,identity){
 if(!legacy||!candidate||!identity?.school||!identity.grade||!Number.isInteger(identity.year)||!Number.isInteger(identity.week))throw Error('v7_progress_identity');
 for(const p of [legacy,candidate])if(String(p.grade)!==String(identity.grade)||p.schoolId!==identity.school||p.year!==identity.year||p.week!==identity.week||!Array.isArray(p.homework)||!p.days)throw Error('v7_progress_plan_mismatch');
 if(!legacy.pdf||legacy.pdf!==candidate.pdf)throw Error('v7_progress_pdf_mismatch');
 const a=inventory(legacy,identity),b=inventory(candidate,identity),homework=compare(a.homework,b.homework),packing=compare(a.packing,b.packing);
 const exact=[homework,packing].every(x=>!x.removed&&!x.added&&!x.candidateDuplicates);
 return {exact,homework,packing,requiresMigrationReview:!exact,progressWrites:0,rewardWrites:0};
}
