/** Fail closed: a diagnostic AI judge is never a human-verified reference. */
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {CATEGORIES} from './quality-v60-schema.mjs';
import {checkManifest} from './quality-v606-aggregate.mjs';
const CASES=[2,4,12,19,27,28];
export function referenceStatus(ref,manifest){
 checkManifest(manifest);
 if(ref.version!==1||ref.dataset!=='random30'||ref.year!==manifest.year||ref.week!==manifest.week||ref.cases?.length!==CASES.length)throw Error('reference_identity');
 const pending=[];
 for(const index of CASES){
  const s=manifest.sources[index],c=ref.cases.find(x=>x.index===index);
  if(!c||c.sha256!==s.sha256||c.school!==s.school||c.grade!==s.grade||c.pdf!==s.pdf||c.pages!==s.pages)throw Error('reference_source_mismatch');
  const expected=new Set(Array.from({length:s.pages},(_,i)=>CATEGORIES.map(cat=>(i+1)+':'+cat)).flat());
  if(c.checks?.length!==expected.size||!Array.isArray(c.facts))throw Error('reference_checks');
  const states=new Map();
  for(const x of c.checks){const key=x.page+':'+x.category;if(!expected.delete(key)||!['pending','present','absent','uncertain'].includes(x.state))throw Error('reference_checks');states.set(key,x.state);}
  if(expected.size)throw Error('reference_checks');
  for(const f of c.facts){if(!states.has(f.page+':'+f.category)||states.get(f.page+':'+f.category)!=='present'||typeof f.text!=='string'||!f.text.trim()||typeof f.quote!=='string'||!f.quote.trim())throw Error('reference_fact_invalid');}
  const complete=!!c.reviewer?.trim()&&Number.isFinite(Date.parse(c.reviewedAt))&&c.checks.every(x=>['present','absent'].includes(x.state))&&c.checks.filter(x=>x.state==='present').every(x=>c.facts.some(f=>f.page===x.page&&f.category===x.category));
  if(!complete)pending.push(index);
 }
 return {ready:ref.status==='human_verified'&&!pending.length,pending,accuracyClaim:null};
}
async function main(){
 const manifest=JSON.parse(await readFile('tests/quality/v60-random30-sources.json','utf8'));
 const ref=JSON.parse(await readFile('tests/quality/v70-alpha2-reference.json','utf8'));
 const result=referenceStatus(ref,manifest);
 console.log('V702_REFERENCE '+JSON.stringify(result));
 if(process.argv.includes('--require-verified')&&!result.ready)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
