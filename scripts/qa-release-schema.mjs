/** Fail closed before Netlify publishes main. No user data or secrets in output. */
import {pathToFileURL} from 'node:url';
import {scanDb} from '../lib/scan-plan-db.mjs';
export const EXPECTED_CHECKS=Object.freeze([
 ...['child_companion_profiles','child_reward_events','child_device_sessions','child_room_items','child_room_returns','child_room_layouts','family_scan_plans','family_homework_schedule','homework_progress','packing_progress'].map(x=>'table:'+x),
 'trigger:child_companion_profiles.guard_child_companion_progress',
 'trigger:homework_progress.award_verified_child_checklist','trigger:packing_progress.award_verified_child_checklist',
 'rpc:public.sync_child_companion(uuid,uuid,uuid,integer,integer,text[],text[],boolean,text,jsonb)',
 'rpc:public.save_child_room_layout(uuid,uuid,uuid,text,integer,jsonb)',
 'rpc:public.publish_family_scan(uuid,uuid,text,text,integer,integer,jsonb)',
 'rpc:public.claim_child_room_week(uuid,uuid,uuid,integer,integer,text[],text[],boolean)',
 'rpc:public.qa_release_schema_v1()','schedule:guardian_policies','storage:private_scan_bucket'
]);
export function validateSchemaReport(report){
 if(report?.version!==1||!report.checks||typeof report.checks!=='object'||Array.isArray(report.checks))
  throw Error('Invalid release schema contract');
 const failures=EXPECTED_CHECKS.filter(k=>report.checks[k]!==true);
 if(failures.length)throw Error('Production schema checks failed: '+failures.join(', '));
 return {checked:EXPECTED_CHECKS.length};
}
export async function verifyReleaseSchema(env=process.env,fetchImpl=fetch){
 if(env.CONTEXT!=='production')return {skipped:true};
 // Only the designated production database; never send credentials to a different host.
 if(env.SUPABASE_URL?.replace(/\/$/,'')!=='https://qxejliyfgfeigvxsqupg.supabase.co')throw Error('Unexpected production database configuration');
 let report;
 try{report=await scanDb(env,fetchImpl,'/rest/v1/rpc/qa_release_schema_v1',{method:'POST',body:{}});}
 catch{throw Error('Production schema verification unavailable; apply reviewed migrations and verify access before releasing');}
 const result=validateSchemaReport(report);
 if(env.SKOLEUKA_EXPEDITION_AI_ENABLED==='true'){
  let weekly;try{weekly=await scanDb(env,fetchImpl,'/rest/v1/rpc/qa_weekly_expedition_v3',{method:'POST',body:{}});}catch{throw Error('Weekly expedition migration verification unavailable');}
  if(weekly!==true)throw Error('Weekly expedition database contract failed');
  result.checked++;
 }
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const r=await verifyReleaseSchema();console.info(r.skipped?'Schema gate skipped outside production':'Production schema gate passed: '+r.checked+' checks');}
 catch(e){console.error(e.message);process.exitCode=1;}
}
