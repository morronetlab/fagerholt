import {readFile} from 'node:fs/promises';
import {checkManifest} from './quality-v606-aggregate.mjs';
// Random without replacement from frozen library, excluding prior Alpha cases.
// Seed derived from Alpha 2 head before looking at results.
export const SAMPLE_SEED=0xa36c87df;
export const EXCLUDED=[2,4,12,19,27,28];
export function sampleIndices(){
 const a=Array.from({length:30},(_,i)=>i).filter(i=>!EXCLUDED.includes(i));
 let x=SAMPLE_SEED;
 for(let i=a.length-1;i>0;i--){x^=x<<13;x^=x>>>17;x^=x<<5;const j=(x>>>0)%(i+1);[a[i],a[j]]=[a[j],a[i]];}
 return a.slice(0,5);
}
export function validateSample(sample,manifest){
 checkManifest(manifest);
 if(sample.version!==1||sample.seed!==SAMPLE_SEED||sample.year!==manifest.year||sample.week!==manifest.week||sample.cases?.length!==5||sample.cases.map(c=>c.index).join(',')!==sampleIndices().join(','))throw Error('v703_sample_mismatch');
 for(const c of sample.cases){const s=manifest.sources[c.index];for(const k of ['school','grade','pdf','sha256','pages'])if(c[k]!==s[k])throw Error('v703_sample_source_mismatch');}
 return sample;
}
export async function readSample(){
 const manifest=JSON.parse(await readFile('tests/quality/v60-random30-sources.json','utf8'));
 const sample=JSON.parse(await readFile('tests/quality/v70-alpha3-sample.json','utf8'));
 return validateSample(sample,manifest);
}
