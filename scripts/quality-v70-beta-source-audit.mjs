/** Source-only audit for the five frozen Alpha 3 documents. No AI credentials,
 * response calls, production endpoints, or user data. Redacted date tokens only. */
import {writeFile,mkdir} from 'node:fs/promises';
import {readSample} from './quality-v70-alpha3-sample.mjs';
import {fetchBetaPdf} from '../lib/ai-v7-beta-runtime.mjs';
import {betaPdfLayout} from '../lib/ai-v7-pdf-layout.mjs';
import {pdfPages} from '../netlify/functions/plan.mjs';
import {isoWeek} from '../lib/ai-v7-date-diagnostics.mjs';
const months=['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];
function dateTokens(text){
 const tokens=[];
 for(const m of text.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|\d{1,2}\.?\s+(?:januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)(?:\s+\d{4})?)\b/giu)){
  const token=m[0].toLowerCase();let iso=null;
  if(/^\d{4}-\d{2}-\d{2}$/.test(token))iso=token;
  const n=token.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  const w=token.match(/^(\d{1,2})\.?\s+([a-zæøå]+)\s+(\d{4})$/);
  if(n)iso=n[3]+'-'+n[2].padStart(2,'0')+'-'+n[1].padStart(2,'0');
  if(w&&months.includes(w[2]))iso=w[3]+'-'+String(months.indexOf(w[2])+1).padStart(2,'0')+'-'+w[1].padStart(2,'0');
  const valid=iso&&Number.isFinite(Date.parse(iso+'T00:00:00Z'))&&new Date(iso+'T00:00:00Z').toISOString().slice(0,10)===iso;
  tokens.push({token,explicitYear:!!iso,iso:valid?iso:null,isoWeek:valid?isoWeek(iso):null});
 }
 return [...new Map(tokens.map(t=>[t.token,t])).values()].slice(0,100);
}
const sample=await readSample();
const report={version:1,year:sample.year,week:sample.week,sourceOnly:true,modelCalls:0,productionWrites:0,referenceStatus:'not_human_adjudicated',historicalFactLevelComparisonAvailable:false,cases:[]};
for(const c of sample.cases){
 const row={school:c.school,grade:c.grade,sha256:c.sha256,status:'failed'};report.cases.push(row);
 try{
  const bytes=await fetchBetaPdf(c.pdf,c.sha256,{hosts:['www.minskole.no']});
  const [layout,legacy]=await Promise.all([betaPdfLayout(bytes),pdfPages(Uint8Array.from(bytes))]);
  if(layout.pages.length!==c.pages||legacy.length!==c.pages)throw Error('page_count_mismatch');
  row.pages=layout.pages.map((p,i)=>({page:p.page,state:p.state,betaRegions:p.lines.length,legacyItems:legacy[i].items.length,dates:dateTokens(legacy[i].items.map(x=>x.text).join(' '))}));
  row.status='source_verified';
 }catch(e){row.errorCode=/^[a-z0-9_:-]{1,100}$/i.test(e.message)?e.message:'source_audit_failed';}
 console.log('V7_SOURCE_AUDIT '+JSON.stringify(row));
}
await mkdir('quality-v7-beta-source-audit',{recursive:true});
await writeFile('quality-v7-beta-source-audit/report.json',JSON.stringify(report,null,2)+'\n');
console.log('V7_SOURCE_SUMMARY '+JSON.stringify({verified:report.cases.filter(c=>c.status==='source_verified').length,requested:5,modelCalls:0,productionWrites:0}));
if(report.cases.some(c=>c.status!=='source_verified'))process.exitCode=1;
