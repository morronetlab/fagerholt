/**
 * Source-authoritative deadlines in PDF homework matrices.
 * A due day belongs to a COLUMN, not to a sentence or a page.
 * Never collapse physical columns solely because they have the same weekday.
 */
const DAYS=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'];
const tidy=s=>String(s??'').normalize('NFKC').replace(/\s+/g,' ').trim();
// Bare weekday headings are valid only beside an explicit homework title.
// A school timetable's weekdays must never become homework deadlines.
const day=s=>{const match=tidy(s).match(/^(?:(?:lekser?|hjemmearbeid)\s+)?(?:til\s+)?(mandag|tirsdag|onsdag|torsdag|fredag)\s*:?$/i);
 return match?DAYS.find(d=>d.toLocaleLowerCase('nb-NO')===match[1].toLocaleLowerCase('nb-NO')):null;};
const explicitDue=s=>/^(?:(?:lekser?|hjemmearbeid)\s+)?til\s+/i.test(tidy(s));
const weekEnd=/^(?:ukelekse(?:r)?|ukens? lekse|beskjeder(?: og informasjon)?|informasjon|læringsmål|kontakt(?:informasjon|lærere?)?|trinntelefon|hilsen)\b/i;
const gridTitle=/^(?:lekser?(?:\s+(?:uke\s*\d+|og oppgaver|til\s+\w+))?|lekseplan|hjemmearbeid|ukas utfordringer|ukens utfordringer)\b/i;
const subject=/^(norsk|engelsk|matematikk|matte|naturfag|krle|samfunnsfag|lesing|musikk|sosialt|ukelekse(?:r)?)\s*:?\s*(.*)$/i;
const textKey=s=>tidy(s).toLocaleLowerCase('nb-NO').replace(/[^a-zæøå0-9]+/g,' ').trim();
const stop=new Set('jeg du vi dere de det denne dette som skal kan har den hun han til fra over med under les skriv på og eller en et i av er å om for så den der slik sine din boka bok oppgave oppgavene'.split(' '));
const useful=s=>[...new Set(textKey(s).split(' ').filter(w=>w.length>=3&&!stop.has(w)))];

function joinedLines(tokens){
 const rows=[];
 for(const t of [...tokens].sort((a,b)=>a.y-b.y||a.x-b.x)){
  const last=rows.at(-1);
  if(last&&Math.abs(last.y-t.y)<3){
   const gap=t.x-last.endX;
   // PDF.js can split a word: "M"+"atte" or "S"+"kriv".
   // A true word space has a measurable horizontal advance.
   const joinWord=Number.isFinite(gap)&&gap<=1.5&&gap>=-3;
   last.text+=(joinWord?'':' ')+tidy(t.text);
   last.endX=Math.max(last.endX,t.x+(Number(t.width)||0));
  }else rows.push({y:t.y,text:tidy(t.text),endX:t.x+(Number(t.width)||0)});
 }
 return rows.map(x=>x.text).filter(Boolean);
}
function headerTokens(tokens){
 const headers=[];
 for(const t of tokens){
  if(day(t.text)){
   // PDF.js may split "Til" and "torsdag" into two tokens. The weekday
   // token belongs to the preceding "Til", not a new adjacent column.
   const precededByTil=!explicitDue(t.text)&&tokens.some(other=>other!==t&&
    /^til\s*:?$/i.test(tidy(other.text))&&Math.abs(other.y-t.y)<5&&
    other.x<=t.x&&t.x-other.x<70);
   if(!precededByTil)headers.push({x:t.x,y:t.y,width:Number(t.width)||0,dueDay:day(t.text),explicit:explicitDue(t.text),
     centered:/^(?:lekser?|hjemmearbeid)\s+til\s+/iu.test(tidy(t.text))});
   continue;
  }
  if(!/^til\s*:?$/i.test(tidy(t.text)))continue;
  const next=tokens.filter(n=>n!==t&&Math.abs(n.y-t.y)<5&&n.x>=t.x&&n.x-t.x<70&&
     /^(?:mandag|tirsdag|onsdag|torsdag|fredag)\s*:?$/i.test(tidy(n.text)))
    .sort((a,b)=>a.x-b.x)[0];
  if(next)headers.push({x:t.x,y:t.y,width:next.x+(Number(next.width)||0)-t.x,dueDay:day('Til '+next.text),explicit:true,centered:false});
 }
 // Some exported PDFs split a weekday inside the word, e.g. "Lekser til torsd" + "ag".
 for(const t of tokens){
  if(day(t.text)||!/^(?:lekser?|hjemmearbeid)\s+til\s+\p{L}{2,8}$/iu.test(tidy(t.text)))continue;
  const end=t.x+(Number(t.width)||0);
  const tail=tokens.filter(n=>n!==t&&Math.abs(n.y-t.y)<3&&n.x>=end-3&&n.x<=end+5&&/^\p{L}{1,5}:?$/u.test(tidy(n.text))).sort((a,b)=>a.x-b.x)[0];
  if(!tail)continue;
  const label=tidy(t.text)+tidy(tail.text),d=day(label);
  if(d&&!headers.some(x=>Math.abs(x.x-t.x)<5&&Math.abs(x.y-t.y)<3))
   headers.push({x:t.x,y:t.y,width:tail.x+(Number(tail.width)||0)-t.x,dueDay:d,explicit:true,centered:true});
 }
 return headers.sort((a,b)=>a.y-b.y||a.x-b.x);
}
function tasksFromCell(lines,header){
 if(!lines.length||/^(?:leksefri|ingen lekse|fri fra lekser)\b/i.test(lines.join(' ')))return [];
 const tasks=[];let current=null;
 const flush=()=>{if(current?.parts.length){
   const text=tidy(current.parts.join(' '));
   if(text.length>6){
    const weekly=/^ukelekser?$/iu.test(String(current.subject||''))||
      /\b(?:velg dag selv|velg selv hvilken dag|\d+ dager i løpet av uka)\b/iu.test(text);
    tasks.push({dueDay:weekly?null:header.dueDay,
      subject:current.subject,text,sourcePage:header.sourcePage,cell:header.cell});
   }
  }};
 for(const line of lines){
  // An administrative message printed below the exercise is not another task.
  if(/^(?:elevene får utdelt|(?:og\s+)?vi samler den inn|kontaktlærere?|kontaktinformasjon|trinntelefon)\b/iu.test(tidy(line))){
   flush();current=null;continue;
  }
  const m=tidy(line).match(subject);
  if(m){
   flush();current={subject:m[1],parts:m[2]?[m[2]]:[]};
  }else if(current)current.parts.push(line);
  else current={subject:null,parts:[line]};
 }
 flush();
 return tasks.filter(t=>!/^(?:leksefri|ingen lekse)\b/i.test(t.text));
}
/** Return only tasks whose source page has a multi-column homework table. */
export function extractHomeworkDeadlineCells(pages){
 const output=[];
 for(let pi=0;pi<(pages||[]).length;pi++){
  const page=pages[pi];
  const tokens=(page?.items||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&tidy(t.text));
  if(!tokens.length||!(page.width>0&&page.height>0))continue;
  const headers=headerTokens(tokens);
  const rows=[];
  for(const h of headers){
   let cluster=rows.find(r=>Math.abs(r.y-h.y)<10);
   if(!cluster)rows.push(cluster={y:h.y,headers:[]});
   if(!cluster.headers.some(x=>Math.abs(x.x-h.x)<6))cluster.headers.push(h);
  }
  for(const row of rows){
   const columns=row.headers.sort((a,b)=>a.x-b.x);
   if(columns.length<2||columns.some((h,i)=>i>0&&h.x-columns[i-1].x<page.width*.08))continue;
   const titles=tokens.filter(t=>gridTitle.test(tidy(t.text))&&t.y<=row.y&&row.y-t.y<170);
   const title=titles.length>0;
   const containsBareWeekday=columns.some(h=>!h.explicit);
   // A plain "Mandag | Tirsdag" table is usually the timetable, NOT homework.
   // Require a homework title on the same visual block and substantive
   // assignment wording. Never derive homework from weekday proximity alone.
   if(containsBareWeekday&&!title)continue;
   if(!title&&columns.length<3)continue;
   const start=Math.max(...columns.map(x=>x.y))+6;
   const boundaries=tokens.filter(t=>t.y>start+18&&weekEnd.test(tidy(t.text))&&
    // A centred multi-column 'Lekser til' table may include a weekly
    // assignment inside its first cell. Other table formats end at Ukelekse.
    !(columns.every(h=>h.centered)&&!/^ukelekse(?:r)?\s*:?$/iu.test(tidy(t.text))&&/^ukelekse(?:r)?\b/iu.test(tidy(t.text)))&&
    t.x<columns[0].x+page.width*.12);
   const laterHead=tokens.filter(t=>t.y>start+18&&gridTitle.test(tidy(t.text))&&t.x<columns[0].x+page.width*.12);
   const end=Math.min(page.height-2,...[...boundaries,...laterHead].map(t=>t.y-3));
   if(end<start+16)continue;
   // Some homework tables centre short "Til fredag" labels, while the
   // subject label and wrapped lines begin at the left edge of each cell.
   // Confirm this layout using aligned subject anchors in EVERY column,
   // not merely the header text or a school-specific offset.
   const centers=columns.map(h=>h.x+h.width/2);
   const gaps=centers.slice(1).map((x,i)=>x-centers[i]);
   const stride=gaps.length?gaps.reduce((a,b)=>a+b,0)/gaps.length:0;
   const subjectAnchors=tokens.filter(t=>t.y>start&&t.y<end&&
    /^(?:norsk|engelsk|matte|matematikk|lesing|naturfag|krle|samfunnsfag|musikk)\s*:/iu.test(tidy(t.text)));
   const centeredFull=columns.length>=3&&columns.every(h=>h.centered&&h.width>0)&&stride>0&&gaps.every(g=>Math.abs(g-stride)<stride*.15)&&columns.every((h,i)=>i===0||DAYS.indexOf(h.dueDay)===DAYS.indexOf(columns[i-1].dueDay)+1);
   const centeredShort=columns.length>=3&&columns.every(h=>h.explicit&&!h.centered&&h.width>0)&&
    stride>0&&gaps.every(g=>Math.abs(g-stride)<stride*.12)&&
    subjectAnchors.some(anchor=>columns.every((h,i)=>subjectAnchors.some(t=>
      Math.abs(t.y-anchor.y)<6&&t.x>=centers[i]-stride*.51&&t.x<h.x-7)));
   // Labels are *not* de-duplicated by day; physical x-coordinate is identity.
   for(let ci=0;ci<columns.length;ci++){
    const h=columns[ci],next=columns[ci+1];
    // Full "Lekser til tirsdag" headings are visually centred above their
    // columns. Using heading.x as the left edge steals the next day's text.
    const offset=column=>column.centered?Math.max(68,page.width*.08):9;
    const left=(centeredShort||centeredFull)?(ci?(centers[ci-1]+centers[ci])/2:Math.max(0,centers[ci]-stride/2)):h.x-offset(h),
     right=(centeredShort||centeredFull)?(next?(centers[ci]+centers[ci+1])/2:Math.min(page.width,centers[ci]+stride/2)):next?next.x-offset(next)-2:page.width-2;
    const lines=joinedLines(tokens.filter(t=>t.x>=left&&t.x<right&&t.y>start&&t.y<end));
    if(containsBareWeekday){
     // Do not treat "Gym", "Matte" in a school timetable as homework.
     // Require a task verb or an explicit "Norsk: Les..." instruction.
     const evidence=/\b(?:les|lese|skriv|skrive|gjør|gjøre|regn|regne|øv|øve|oppgav[ea]|arbeidsbok|lekse|hjemme)\b/i;
     if(!lines.some(line=>evidence.test(line)))continue;
    }
    output.push(...tasksFromCell(lines,{...h,sourcePage:pi+1,cell:ci}));
   }
   // The next table on this page, if present, must be discovered separately.
  }
 }
 return output;
}
/**
 * Match a specific task to its own documented source cell, not merely to a
 * weekday string somewhere on the page. Returns null when it is ambiguous.
 */
export function dueDayFromHomeworkCells(task,cells){
 if(!task||!cells?.length)return null;
 const matchingPage=Number.isInteger(task.sourcePage)
   ?cells.filter(c=>c.sourcePage===task.sourcePage):cells;
 if(!matchingPage.length)return null;
 const subj=textKey(task.subject||'').replace(/^til (?:mandag|tirsdag|onsdag|torsdag|fredag)/,'').trim();
 const taskWords=useful(task.text);
 if(taskWords.length<2)return null;
 const scored=matchingPage.map(c=>{
  const cellWords=new Set(useful(c.text));
  const shared=taskWords.filter(w=>cellWords.has(w));
  const fraction=shared.length/taskWords.length;
  const exactSubject=subj&&textKey(c.subject||'')===subj;
  const mismatch=subj&&c.subject&&textKey(c.subject)!==subj&&
    /^(norsk|engelsk|matte|matematikk|naturfag|krle|samfunnsfag)$/.test(subj);
  return {cell:c,score:fraction+(exactSubject?.2:0)-(mismatch?.5:0),
    count:shared.length,fraction};
 }).filter(x=>x.count>=2&&x.fraction>=.54&&x.score>=.58)
  .sort((a,b)=>b.score-a.score);
 if(!scored.length)return null;
 const best=scored[0];
 // Different days with nearly equal evidence -> no defensible due date.
 if(scored.some(x=>x.cell.dueDay!==best.cell.dueDay&&x.score>best.score-.18))return null;
 return best.cell.dueDay;
}
export function cellMatchesHomework(task,cell){
 // A null due date means no column deadline; null===null is NOT a match.
 return Boolean(cell?.dueDay)&&dueDayFromHomeworkCells(task,[cell])===cell.dueDay;
}

/** Source-backed, undated weekly tasks below a deadline matrix. */
export function extractUndatedWeeklyHomework(pages){
 const result=[];
 for(let i=0;i<(pages||[]).length;i++){
  const p=pages[i],tokens=(p?.items||[]).filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&tidy(t.text));
  for(const heading of tokens.filter(t=>/^ukelekse(?:r)?\s*:?$/i.test(tidy(t.text)))){
   const next=tokens.filter(t=>t.y>heading.y+8&&(weekEnd.test(tidy(t.text))||gridTitle.test(tidy(t.text))))
      .sort((a,b)=>a.y-b.y)[0];
   const bottom=Math.min(heading.y+140,next?.y??Infinity,p.height||Infinity);
   const lines=joinedLines(tokens.filter(t=>t.y>heading.y+7&&t.y<bottom&&t.x>=heading.x-12));
   result.push(...tasksFromCell(lines,{dueDay:null,sourcePage:i+1,cell:'weekly'}));
  }
 }
 return result;
}
