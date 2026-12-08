import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {CATEGORIES} from './quality-v60-schema.mjs';
import {readSample} from './quality-v70-alpha3-sample.mjs';
export function referenceStatus(ref,sample){
 if(ref.version!==1||ref.year!==sample.year||ref.week!==sample.week||ref.cases?.length!==5)throw Error('reference_identity');
 const pending=[];
 for(const s of sample.cases){
  const c=ref.cases.find(x=>x.index===s.index);
  if(!c||['sha256','school','grade','pdf','pages'].some(k=>c[k]!==s[k]))throw Error('reference_source_mismatch');
  const expected=new Set(Array.from({length:s.pages},(_,i)=>CATEGORIES.map(cat=>(i+1)+':'+cat)).flat()),states=new Map();
  if(c.checks?.length!==expected.size||!Array.isArray(c.facts))throw Error('reference_checks');
  for(const x of c.checks){const k=x.page+':'+x.category;if(!expected.delete(k)||!['pending','present','absent','uncertain'].includes(x.state))throw Error('reference_checks');states.set(k,x.state);}
  if(expected.size)throw Error('reference_checks');
  for(const f of c.facts)if(states.get(f.page+':'+f.category)!=='present'||typeof f.text!=='string'||!f.text.trim()||typeof f.quote!=='string'||!f.quote.trim())throw Error('reference_fact_invalid');
  if(!(typeof c.reviewer==='string'&&c.reviewer.trim()&&Number.isFinite(Date.parse(c.reviewedAt))&&c.checks.every(x=>['present','absent'].includes(x.state))&&c.checks.filter(x=>x.state==='present').every(x=>c.facts.some(f=>f.page===x.page&&f.category===x.category))))pending.push(c.index);
 }
 return {ready:ref.status==='human_verified'&&!pending.length,pending,accuracyClaim:null};
}
async function main(){
 const sample=await readSample(),ref=JSON.parse(await readFile('tests/quality/v70-alpha3-reference.json','utf8')),status=referenceStatus(ref,sample);
 console.log('V703_REFERENCE '+JSON.stringify(status));
 if(process.argv.includes('--require-verified')&&!status.ready)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
