import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const categories=['homework','events','packing','notices','dayNotes','attendance','vocabulary','learningGoals','subjects','weekTheme','optionalMission','specialContent'];
const days=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag','Lørdag','Søndag'];
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
export function checkGolden(manifest,golden){
 const errors=[],approvalErrors=[],add=(key,msg)=>errors.push(key+': '+msg),approval=(key,msg)=>approvalErrors.push(key+': '+msg);
 const expected=manifest.sources||[],cases=golden.cases||[];
 if(golden.version!==2||golden.year!==manifest.year||golden.week!==manifest.week||!['source_reviewed_pending_human','verified'].includes(golden.status))add('manifest','source review not completed');
 if(golden.status!=='verified')approval('manifest','independent human sign-off pending');
 if(expected.length!==7||cases.length!==expected.length)add('manifest','expected seven cases');
 for(const s of expected){
  const key=s.school+' '+s.grade,found=cases.filter(c=>c.school===s.school&&c.grade===s.grade),c=found[0];
  if(found.length!==1){add(key,'missing or duplicate case');continue;}
  if(c.sha256!==s.sha256||c.sourceUrl!==s.pdf)add(key,'source identity mismatch');
  if(!['source_reviewed','verified'].includes(c.status)||c.pdfHashVerified!==true||!nonempty(c.reviewedBy)||!nonempty(c.reviewedAt)||!Number.isFinite(Date.parse(c.reviewedAt)))add(key,'source hash, visual reviewer and date required');
  if(c.status!=='verified'||c.humanReview?.status!=='approved'||!nonempty(c.humanReview.reviewedBy)||!nonempty(c.humanReview.reviewedAt)||!Number.isFinite(Date.parse(c.humanReview.reviewedAt)))approval(key,'independent human sign-off pending');
  const pages=Array.isArray(c.pages)?c.pages:[];
  if(pages.length!==s.pages||Array.from({length:s.pages},(_,i)=>i+1).some(p=>pages.filter(x=>x.page===p&&x.status==='reviewed'&&Array.isArray(x.sections)&&x.sections.every(nonempty)&&(x.sections.length||x.blank===true&&nonempty(x.notes))).length!==1))add(key,'all original pages require reviewed sections or an explicit blank-page explanation');
  const facts=Array.isArray(c.facts)?c.facts:[];
  if(!facts.length)add(key,'empty reference facts');
  if(pages.some(p=>p.blank===true&&facts.some(f=>f.page===p.page)))add(key,'blank page contains facts');
  const ids=new Set();
  for(const f of facts){
   if(!nonempty(f.id)||ids.has(f.id))add(key,'invalid or duplicate fact id');
   ids.add(f.id);
   if(!categories.includes(f.category)||!nonempty(f.text)||!Number.isInteger(f.page)||f.page<1||f.page>s.pages||!nonempty(f.sourceQuote))add(key,'invalid fact evidence');
   if(!Object.hasOwn(f,'day')||!(f.day===null||days.includes(f.day))||!Object.hasOwn(f,'group')||!(f.group===null||nonempty(f.group)))add(key,'explicit day and group scope required');
   if(f.evidenceKind==='visual'&&(!Array.isArray(f.region)||f.region.length!==4||f.region.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<0||v>1)||f.region[2]<=0||f.region[3]<=0||f.region[0]+f.region[2]>1||f.region[1]+f.region[3]>1))add(key,'visual evidence requires bounded normalized page region');
   if(!['text','visual'].includes(f.evidenceKind))add(key,'evidence kind required');
   if(f.category==='homework'&&(!Array.isArray(f.repeatDays)||f.repeatDays.some(d=>!days.includes(d))))add(key,'homework repeat days required');
  }
  for(const cat of categories){
   const state=c.categoryCoverage?.[cat],has=facts.some(f=>f.category===cat);
   if(!(state==='present'&&has||state==='absent'&&!has))add(key,cat+' coverage unresolved or inconsistent');
  }
 }
 return {structureComplete:errors.length===0,ready:errors.length===0&&approvalErrors.length===0,errors,approvalErrors};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const load=name=>JSON.parse(readFileSync(new URL('../tests/quality/'+name,import.meta.url),'utf8'));
 const result=checkGolden(load('w50-incident-sources.json'),load('w50-golden-review.json'));
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--structure-only')?!result.structureComplete:!result.ready)process.exitCode=1;
}
