import {DAYS} from '../public/shared/calendar.mjs';
import {getSchool,validGradeCode} from './schools.mjs';
export const SCAN_BUCKET='family-week-scans';
export const SCAN_MAX_BYTES=3*1024*1024;
export const SCAN_MAX_FILES=4;
export const SCAN_MAX_VERSIONS=4;
export const SCAN_SCHEMA_VERSION=1;
export const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function scanEnabled(env=process.env){return env.SKOLEUKA_SCAN_ENABLED==='true';}
const clean=(v,n=500)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').trim().slice(0,n):'';
const list=(v,n=100)=>Array.isArray(v)?v.slice(0,n):[];
const day=v=>DAYS.includes(v)?v:null;
const group=v=>clean(v,35)||null;
const unique=(rows,key)=>[...new Map(rows.map(x=>[key(x),x])).values()];
const scopeKey=(p,y,w)=>uuid(p?.family_id)&&getSchool(p.school_id)&&validGradeCode(String(p.grade))&&Number.isInteger(y)&&y>=2020&&y<=2100&&Number.isInteger(w)&&w>=1&&w<=53;
export function scanScope(p,y,w){
 if(!scopeKey(p,y,w))throw Error('Ugyldig skoleuke.');
 return {family_id:p.family_id,school_id:p.school_id,grade:String(p.grade),school_year:y,school_week:w};
}
export function scanFilters(scope){
 return new URLSearchParams(Object.fromEntries(Object.entries(scope).map(([k,v])=>[k,'eq.'+v]))).toString();
}
export function scanFileType(bytes){
 if(bytes?.length>=20&&Buffer.from(bytes.subarray(0,5)).toString('ascii')==='%PDF-')return 'application/pdf';
 if(bytes?.length>=20&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217)return 'image/jpeg';
 return null;
}
/** Reject malformed JPEG headers and strip metadata segments (EXIF/GPS/XMP).
 * Canvas also strips metadata on ordinary browser uploads. */
export function stripJpegMetadata(bytes){
 if(scanFileType(bytes)!=='image/jpeg')throw Error('Ugyldig JPEG.');
 const parts=[Buffer.from(bytes.slice(0,2))];let offset=2,frame=false;
 while(offset<bytes.length){
  if(bytes[offset++]!==255)throw Error('Ugyldig JPEG.');
  while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];
  if(marker===0xda){if(!frame)throw Error('Ugyldig JPEG.');parts.push(Buffer.from([255,marker]),Buffer.from(bytes.slice(offset)));return new Uint8Array(Buffer.concat(parts));}
  if(marker===0xd9||marker===0x00||offset+2>bytes.length)throw Error('Ugyldig JPEG.');
  const length=bytes[offset]*256+bytes[offset+1];if(length<2||offset+length>bytes.length)throw Error('Ugyldig JPEG.');
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(length<8)throw Error('Ugyldig JPEG.');
   const h=bytes[offset+3]*256+bytes[offset+4],w=bytes[offset+5]*256+bytes[offset+6];
   if(!h||!w||h*w>12000000)throw Error('Bildet er for stort.');
   frame=true;
  }
  if(!(marker>=0xe0&&marker<=0xef)&&marker!==0xfe)parts.push(Buffer.from([255,marker]),Buffer.from(bytes.slice(offset,offset+length)));
  offset+=length;
 }
 throw Error('Ugyldig JPEG.');
}
export function validateScanFiles(files){
 if(!Array.isArray(files)||files.length<1||files.length>SCAN_MAX_FILES)throw Error('Velg 1–4 bilder eller én PDF.');
 let size=0;
 for(const f of files){size+=f.bytes.length;const mime=scanFileType(f.bytes);if(!mime||mime!==f.mime)throw Error('Ugyldig bilde eller PDF.');}
 if(size>SCAN_MAX_BYTES)throw Error('Dokumentene kan være maks 3 MB til sammen.');
 if(files.some(f=>f.mime==='application/pdf')&&files.length!==1)throw Error('Velg én PDF eller opptil fire bilder.');
 return files;
}
export function scanPath(family,id,index,mime){
 if(!uuid(family)||!uuid(id)||!Number.isInteger(index)||index<0||index>=SCAN_MAX_FILES||!['image/jpeg','application/pdf'].includes(mime))throw Error('Invalid scan object');
 return family+'/'+id+'/'+index+(mime==='application/pdf'?'.pdf':'.jpg');
}
/** Only approved, bounded plain-text fields enter the standard rendering shape.
 * No URLs, arbitrary HTML, model metadata, original bytes or credentials. */
export function approvedScanPlan(raw,scope,id,{draft=false,automatic=false}={}){
 if(!raw||typeof raw!=='object'||!uuid(id))throw Error('Ugyldig ukeplan.');
 const note=v=>({text:clean(typeof v==='string'?v:v?.text,1000),...(group(v?.group)?{group:group(v.group)}:{})});
 const gear=v=>({label:clean(v?.label,120),...(clean(v?.note,200)?{note:clean(v.note,200)}:{}),...(group(v?.group)?{group:group(v.group)}:{})});
 const event=v=>({title:clean(v?.title,500),time:clean(v?.time,40)||null,...(group(v?.group)?{group:group(v.group)}:{})});
 const days=Object.fromEntries(DAYS.map(d=>[d,{events:unique(list(raw.days?.[d]?.events,40).map(event).filter(x=>x.title),x=>JSON.stringify(x)),bring:unique(list(raw.days?.[d]?.bring,30).map(gear).filter(x=>x.label),x=>JSON.stringify(x)),...(raw.days?.[d]?.closed===true?{closed:true}:{})}]));
 const homework=unique(list(raw.homework).map(t=>({text:clean(t?.text,1200),subject:clean(t?.subject,80)||null,dueDay:day(t?.dueDay),repeatDays:[...new Set(list(t?.repeatDays,5).filter(x=>DAYS.includes(x)))],...(group(t?.group)?{group:group(t.group)}:{})})).filter(x=>x.text),x=>JSON.stringify(x));
 const dayNotes=Object.fromEntries(DAYS.map(d=>[d,list(raw.dayNotes?.[d],40).map(note).filter(x=>x.text)]));
 const notices=list(raw.notices).map(note).filter(x=>x.text);
 const learningGoals=list(raw.learningGoals).map(note).filter(x=>x.text);
 const vocabulary=list(raw.vocabulary,100).map(v=>({category:clean(v?.category,80),text:clean(v?.text,1000),...(group(v?.group)?{group:group(v.group)}:{})})).filter(x=>x.category&&x.text);
 const attendance=list(raw.attendance,40).map(v=>({day:day(v?.day),group:group(v?.group),time:clean(v?.time,40),text:clean(v?.text,500)})).filter(x=>x.day&&x.group&&x.text);
 const everyday=list(raw.everyday,40).map(gear).filter(x=>x.label);
 const subjects=list(raw.subjects,30).map(x=>clean(x,100)).filter(Boolean);
 const specialContent=list(raw.specialContent,8).map(x=>({title:clean(x?.title,120),description:clean(x?.description,600),kind:['illustration','knowledge','feature'].includes(x?.kind)?x.kind:'feature',hasVisual:false,visualRegion:null,...(group(x?.group)?{group:group(x.group)}:{})})).filter(x=>x.title&&x.description);
 const weekTheme=clean(raw.weekTheme,500)||null,optionalMission=clean(raw.optionalMission,500)||null;
 if(!homework.length&&!notices.length&&!learningGoals.length&&!vocabulary.length&&!attendance.length&&!everyday.length&&!subjects.length&&!weekTheme&&!optionalMission&&!specialContent.length&&!DAYS.some(d=>days[d].events.length||days[d].bring.length||days[d].closed||dayNotes[d].length))throw Error('Ukeplanen er tom.');
 // An uploaded document is not a publicly verified school PDF. Existing
 // task validators use parsedFromPdf only as a compatibility guard, so the
 // flag means document-derived (PDF or photo), never official provenance.
 return {schoolId:scope.school_id,schoolName:getSchool(scope.school_id)?.name,grade:scope.grade,year:scope.school_year,week:scope.school_week,
  days,homework,dayNotes,notices,learningGoals,vocabulary,attendance,everyday,subjects,specialContent,weekTheme,optionalMission,contacts:[],
  source:null,pdf:null,parsedFromPdf:true,parser:'family-scan',sourceType:'family-upload',scanId:id,scanSchemaVersion:SCAN_SCHEMA_VERSION,
  status:'ok',aiStatus:'ready',guardianApproved:!draft,publicationMode:draft?null:automatic?'automatic':'manual',warning:draft?'Kontroller alle opplysninger mot originalen før godkjenning.':automatic?'Ukeplan lastet opp av foresatt og automatisk tolket av AI.':'Ukeplan lastet opp og godkjent av foresatt.'};
}
