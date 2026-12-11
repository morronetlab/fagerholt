import test from 'node:test';
import assert from 'node:assert/strict';
import {EXPECTED_CHECKS,validateSchemaReport,verifyReleaseSchema} from '../scripts/qa-release-schema.mjs';
const good=()=>({version:1,checks:Object.fromEntries(EXPECTED_CHECKS.map(k=>[k,true]))});
const env={CONTEXT:'production',SUPABASE_URL:'https://qxejliyfgfeigvxsqupg.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+ 'x'.repeat(40)};
test('release contract fails closed for each missing or failed check',()=>{
 assert.equal(validateSchemaReport(good()).checked,20);
 for(const k of EXPECTED_CHECKS){const r=good();delete r.checks[k];assert.throws(()=>validateSchemaReport(r),/checks failed/);r.checks[k]=false;assert.throws(()=>validateSchemaReport(r),/checks failed/);}
 assert.throws(()=>validateSchemaReport({version:2,checks:good().checks}),/Invalid/);
});
test('production gate requests only the read-only RPC, never runs in previews',async()=>{
 let count=0;
 const fetchImpl=async(url,opts)=>{count++;assert.equal(new URL(url).pathname,'/rest/v1/rpc/qa_release_schema_v1');assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');return new Response(JSON.stringify(good()));};
 assert.deepEqual(await verifyReleaseSchema({...env,CONTEXT:'deploy-preview'},fetchImpl),{skipped:true});
 assert.equal(count,0);assert.equal((await verifyReleaseSchema(env,fetchImpl)).checked,20);assert.equal(count,1);
 await assert.rejects(verifyReleaseSchema({...env,SUPABASE_URL:'https://other.supabase.co'},fetchImpl),/Unexpected/);
 await assert.rejects(verifyReleaseSchema(env,async()=>new Response('',{status:404})),/unavailable/);
});

test('expedition-enabled production requires the v3 schema',async()=>{
 const active={...env,SKOLEUKA_EXPEDITION_AI_ENABLED:'true'};
 const calls=[];const fetchImpl=async(url)=>{const path=new URL(url).pathname;calls.push(path);return Response.json(path.endsWith('qa_release_schema_v1')?good():true);};
 assert.equal((await verifyReleaseSchema(active,fetchImpl)).checked,21);
 assert.equal(calls[1],'/rest/v1/rpc/qa_weekly_expedition_v3');
 await assert.rejects(verifyReleaseSchema(active,async(url)=>Response.json(new URL(url).pathname.endsWith('qa_release_schema_v1')?good():false)),/Weekly expedition database contract failed/);
});
