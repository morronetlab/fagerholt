/** Experimental bridge to the existing plan API contract. Never public. */
import {normalizeAIPlan} from './ai-plan.mjs';
import {refreshCachedEvidence} from './plan-cache-evidence.mjs';
import {DAYS} from '../scripts/quality-v60-schema.mjs';
const clean=s=>String(s??'').trim();
const group=f=>f.group||null;
const scope=f=>!['future','past'].includes(f.scope);
const inc=(o,k)=>o[k]=(o[k]||0)+1;
const distinct=xs=>[...new Set(xs)];
export function projectV7Raw(result){
 const facts=result?.candidate?.facts;if(!Array.isArray(facts))throw Error('v7_missing_candidate');
 const raw={days:DAYS.map(day=>({day,events:[]})),attendance:[],dayNotes:[],homework:[],packing:[],notices:[],vocabulary:[],contacts:[],learningGoals:[],subjects:[],weekTheme:{text:null,sourcePage:null,sourceQuote:''},optionalMission:{text:null,sourcePage:null,sourceQuote:''},specialContent:[],coverage:{state:'partial',reason:'Experimental shadow candidate only'}};
 const omitted={},routed={},limitations={};
 for(const f of facts){
  const evidence=f.evidence?.find((e,i)=>f.sourceStatus?.[i]==='regional_text');
  if(!evidence||!clean(f.text)){inc(omitted,'unverified_source');continue;}
  // Never put out-of-week details on the current week's checklist or calendar.
  const src={sourcePage:evidence.page,sourceQuote:evidence.quote};
  const base={...src,group:group(f)};
  if(!scope(f)){
   if(['events','notices','dayNotes'].includes(f.category)){
    raw.notices.push({...base,day:null,text:[f.date,clean(f.text)].filter(Boolean).join(' · ')});inc(routed,'outside_week_notice');
   }else inc(omitted,'outside_week_unsupported');
   continue;
  }
  const day=DAYS.includes(f.day)?f.day:null;
  switch(f.category){
   case 'events':
    if(day)raw.days.find(x=>x.day===day).events.push({...base,title:f.text,time:f.time||null});
    else{raw.notices.push({...base,day:null,text:f.text});inc(routed,'undated_event_notice');}break;
   case 'attendance':
    if(day&&f.time&&f.group)raw.attendance.push({...base,day,time:f.time,text:f.text});
    else if(day&&f.time){raw.dayNotes.push({...base,day,text:f.text});inc(routed,'common_attendance_note');}
    else inc(omitted,'attendance_unsupported');break;
   case 'dayNotes':
    if(day)raw.dayNotes.push({...base,day,text:f.text});
    else raw.notices.push({...base,day:null,text:f.text});break;
   case 'homework':
    if(f.audience==='parents'||f.selection||f.occurrences||f.timesPerOccurrence||f.condition||f.requirement==='optional'||f.requirement==='recommended'||f.alternative){
     // No conversion of flexible/optional missions into reward-bearing required homework.
     inc(omitted,'homework_semantics_unsupported');raw.notices.push({...base,day:null,text:f.text});break;
    }
    raw.homework.push({...base,dueDay:f.submissionDay||day,repeatDays:f.repeatDays||[],subject:f.subject||null,text:f.text});break;
   case 'packing':
    if(f.audience==='parents'||!f.requirement||f.condition||f.alternative||f.requirement!=='required'){
     inc(omitted,'packing_semantics_unsupported');raw.notices.push({...base,day:null,text:f.text});break;
    }
    raw.packing.push({...base,day,label:f.text,note:null,evidence:'explicit'});break;
   case 'notices':raw.notices.push({...base,day,text:f.text});break;
   case 'vocabulary':
    if(f.words?.length&&f.listCategory)raw.vocabulary.push({...base,category:f.listCategory,text:distinct(f.words).join('\n')});
    else inc(omitted,'vocabulary_unsupported');break;
   case 'learningGoals':raw.learningGoals.push({...base,text:f.text});break;
   case 'subjects':
    if(f.group)inc(limitations,'subject_group_not_representable');
    raw.subjects.push({...src,text:f.text});break;
   case 'weekTheme':case 'optionalMission':
    if(raw[f.category].text){inc(omitted,'multiple_'+f.category);raw.notices.push({...base,day:null,text:f.text});}
    else raw[f.category]={...src,text:f.text};break;
   case 'specialContent':
    // Alpha 3 does not establish image extent; no invented crops.
    raw.specialContent.push({...base,title:f.subject||f.text.slice(0,100),description:f.text,kind:'feature',hasVisual:false,visualRegion:null});inc(limitations,'visual_content_not_mapped');break;
   default:inc(omitted,'unknown_category');
  }
 }
 return {raw,omitted,routed,limitations};
}
export function adaptV7Plan(result,{schoolId,schoolName,grade,year,week,pdf,source,pageLayouts}){
 if(!Array.isArray(pageLayouts)||!pageLayouts.length)throw Error('v7_adapter_layout_required');
 const {raw,omitted,routed,limitations}=projectV7Raw(result);
 const pageTexts=pageLayouts.map(p=>p.items?.map(i=>i.text).join(' ')||'');
 const plan=normalizeAIPlan(raw,{grade,week,year,source,pdf,pageCount:pageLayouts.length,pageTexts,pageLayouts});
 const normalized=refreshCachedEvidence({...plan,schoolId,schoolName},pageLayouts).plan;
 return {plan:{...normalized,status:'partial',parser:'ai',warning:'Isolert AI 7.0-testkandidat – ikke publisert',aiEngine:'v7-beta',publicationAllowed:false},
  projection:{omitted,routed,limitations,contacts:'not_mapped',adapterVersion:1},
  publicationAllowed:false};
}
