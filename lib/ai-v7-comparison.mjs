/** Read-only comparison of exact normalized output rows. No semantic equivalence,
 * manual approval, or progress migration is inferred. */
import {createHash} from 'node:crypto';
import {DAYS,CATEGORIES} from '../scripts/quality-v60-schema.mjs';
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/\s+/gu,' ').trim();
const clean=(s,n=1000)=>String(s??'').replace(/[\u0000-\u001f]/g,' ').replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi,'[e-post fjernet]').trim().slice(0,n);
const day=v=>DAYS.includes(v)?v:null;
const kinds={homework:'homework',packing:'packing',events:'event',attendance:'attendance',dayNotes:'day-note',notices:'notice',learningGoals:'learning-goal',subjects:'subject',weekTheme:'week-theme',optionalMission:'optional-mission',specialContent:'special-content',vocabulary:'vocabulary'};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,24);
const evidence=(page,quote,status)=>Number.isInteger(page)&&page>=1&&page<=16&&clean(quote,400)?{page,quote:clean(quote,400),status}:null;
function row(category,item,fields={}){
 const o=typeof item==='string'?{text:item}:item||{};
 const text=clean(fields.text??o.text??o.title??o.label);
 if(!text)return null;
 return {category,text,day:day(fields.day??o.dueDay??o.day),group:clean(o.group,100)||null,subject:clean(fields.subject??o.subject,100)||null,time:clean(o.time,40)||null,repeatDays:DAYS.filter(d=>o.repeatDays?.includes(d)),prepareBy:/^\d{4}-\d{2}-\d{2}$/.test(o.prepareBy||'')?o.prepareBy:null,scope:fields.scope||null,note:clean(o.note,500)||null};
}
function comparable(r){return [r.category,norm(r.text),r.day,norm(r.group),norm(r.subject),norm(r.time),r.repeatDays,r.prepareBy,r.scope,norm(r.note)];}
function sourceFor(r,plan,facts){
 const text=norm(r.text);
 // Explicitly distinguish exact fact association from possible provenance match.
 const direct=(facts||[]).filter(f=>f.category===r.category&&norm(f.text)===text&&norm(f.group)===norm(r.group)&&(f.submissionDay||f.day||null)===r.day);
 if(direct.length===1){const f=direct[0];return (f.evidence||[]).map((e,i)=>evidence(e.page,e.quote,f.sourceStatus?.[i]||'unverified')).filter(Boolean).slice(0,3);}
 // A provenance quote can contain multiple facts. Never assign it by category alone.
 if(text.length<7)return [];
 const matches=(plan.provenance||[]).filter(p=>p.kind===kinds[r.category]&&(p.day||null)===r.day&&norm(p.sourceQuote).includes(text));
 return matches.slice(0,3).map(p=>evidence(p.sourcePage,p.sourceQuote,'possible_provenance')).filter(Boolean);
}
export function comparisonRows(plan,facts=[]){
 const rows=[],add=(c,x,f)=>{const r=row(c,x,f);if(r){r.sources=sourceFor(r,plan,facts);rows.push(r);}};
 for(const h of plan.homework||[])add('homework',h);
 for(const d of DAYS){
  for(const x of plan.days?.[d]?.events||[])add('events',x,{day:d});
  for(const x of plan.days?.[d]?.bring||[])add('packing',x,{day:d});
  for(const x of plan.dayNotes?.[d]||[])add('dayNotes',x,{day:d});
 }
 for(const x of plan.everyday||[])add('packing',x,{scope:'everyday'});
 for(const c of ['attendance','notices','learningGoals','subjects','vocabulary'])for(const x of plan[c]||[])add(c,x,c==='vocabulary'?{subject:x.category}:{});
 for(const c of ['weekTheme','optionalMission'])if(plan[c])add(c,plan[c]);
 for(const x of plan.specialContent||[])add('specialContent',x,{text:[x.title,x.description].filter(Boolean).join(' · ')});
 if(rows.length>1500)throw Error('v7_comparison_row_limit');
 return rows;
}
export function buildComparison(legacy,candidate,result,{identity,sourceUrl=null,demo=false}={}){
 const a=comparisonRows(legacy),b=comparisonRows(candidate,result?.candidate?.facts);
 const buckets=new Map();
 for(const x of b){const k=JSON.stringify(comparable(x));if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(x);}
 const pairs=[];
 for(const x of a){const k=JSON.stringify(comparable(x)),y=buckets.get(k)?.shift()||null;pairs.push({category:x.category,status:y?'same':'legacy_only',legacy:x,candidate:y});}
 for(const xs of buckets.values())for(const y of xs)pairs.push({category:y.category,status:'candidate_only',legacy:null,candidate:y});
 const seen=new Map();
 for(const p of pairs){const k=digest([p.status,p.legacy&&comparable(p.legacy),p.candidate&&comparable(p.candidate)]),n=(seen.get(k)||0)+1;seen.set(k,n);p.id=k+'-'+n;}
 const issues=(result?.review?.issues||[]).slice(0,100).map(x=>({category:x.category,type:x.type,page:x.page,detail:clean(x.detail,600),sources:(x.evidence||[]).map(e=>evidence(e.page,e.quote,'review_claim')).filter(Boolean).slice(0,3)}));
 const quarantine=(result?.candidate?.quarantine||[]).slice(0,100).map(x=>({category:x.category,text:clean(x.text),day:day(x.day),date:clean(x.date,20)||null,group:clean(x.group,100)||null,reasons:x.reasons||[],sources:(x.evidence||[]).map((e,i)=>evidence(e.page,e.quote,x.sourceStatus?.[i]||'unverified')).filter(Boolean).slice(0,3)}));
 const id=digest([identity,pairs,issues,quarantine,demo]);
 return {version:1,id,identity,sourceUrl,demo,publicationAllowed:false,manualReference:false,rows:pairs,issues,quarantine,coverage:(result?.review?.checks||[]).map(c=>({page:c.page,category:c.category,state:c.state})),categories:CATEGORIES.map(category=>({category,legacy:a.filter(x=>x.category===category).length,candidate:b.filter(x=>x.category===category).length,same:pairs.filter(x=>x.category===category&&x.status==='same').length,legacyOnly:pairs.filter(x=>x.category===category&&x.status==='legacy_only').length,candidateOnly:pairs.filter(x=>x.category===category&&x.status==='candidate_only').length}))};
}
export function demoComparison(){
 const identity={school:'demo',grade:'3',year:2026,week:50,hash:null};
 const a={homework:[{text:'Les side 12–15',subject:'Norsk',dueDay:'Torsdag'},{text:'Øv på 5 ord',subject:'Engelsk',dueDay:'Fredag'}],days:{Mandag:{events:[{title:'Tur'}],bring:[{label:'Sitteunderlag'}]}},notices:['Ta med gymtøy på fredag.'],provenance:[{kind:'homework',day:'Torsdag',sourcePage:1,sourceQuote:'Les side 12–15'}]};
 const b={...a,homework:[{...a.homework[0]},{text:'Øv på 8 ord',subject:'Engelsk',dueDay:'Fredag'}],days:{...a.days,Fredag:{events:[],bring:[{label:'Gymtøy'}]}}};
 const result={candidate:{facts:[{category:'homework',text:'Øv på 8 ord',day:'Fredag',group:null,evidence:[{page:1,quote:'Øv på 8 ord'}],sourceStatus:['regional_text']}],quarantine:[{category:'events',text:'Juleavslutning',date:'2026-12-18',reasons:['date_scope'],evidence:[{page:1,quote:'Juleavslutning 18. desember'}],sourceStatus:['regional_text']}]},review:{issues:[{category:'homework',type:'incomplete',page:1,detail:'Demonstrasjon av kontrollfunn',evidence:[{page:1,quote:'Øv på 8 ord'}]}],checks:[{page:1,category:'homework',state:'incomplete'}]}};
 return buildComparison(a,b,result,{identity,demo:true});
}
