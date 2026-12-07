/** Shadow-only provenance. A reference is not a certification of meaning. */
import {createHash} from 'node:crypto';
import {buildSourceCatalogue} from './quality-source-engine-v40.mjs';
const norm=x=>String(x??'').normalize('NFKC').toLocaleLowerCase('nb-NO').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains=(a,b)=>norm(b).length>=6&&(' '+norm(a)+' ').includes(' '+norm(b)+' ');
const hash=x=>createHash('sha256').update(x).digest('hex');
export function buildInterpretationCatalogue(bytes,pages){
 const base=buildSourceCatalogue(bytes,pages),blocks=[],pageRefs=[];
 const add=(kind,record)=>({id:'s_'+hash(base.hash+'|'+kind+'|'+JSON.stringify(record)).slice(0,32),kind,...record});
 for(let page=1;page<=pages.length;page++){
  const rows=base.rows.filter(r=>r.page===page).sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0]);
  pageRefs.push(add('page',{page,visualOnly:rows.length===0}));
  // Each seed has a bounded same-column continuation; no inferred day or group.
  for(const seed of rows){
   const lines=[seed];let last=seed;
   for(const r of rows){
    if(r.box[1]<=last.box[1]+3||r.box[1]-last.box[1]>20||Math.abs(r.box[0]-seed.box[0])>12)continue;
    if(lines.length>=4||r.box[1]-seed.box[1]>65)break;
    if(rows.some(other=>other!==r&&Math.abs(other.box[1]-r.box[1])<3&&Math.abs(other.box[0]-seed.box[0])<12))break;
    lines.push(r);last=r;
   }
   if(lines.length>1)blocks.push(add('block',{page,rowIds:lines.map(r=>r.id),text:lines.map(r=>r.text).join(' ')}));
  }
 }
 const entries=[...base.rows,...blocks,...base.facts,...pageRefs];
 if(entries.length>11000)throw Error('source_catalogue_limit');
 return {...base,version:2,blocks,pageRefs,entries};
}
export function catalogueSchema(schema){
 if(!schema||typeof schema!=='object')return schema;
 if(schema.type==='array')return {...schema,items:catalogueSchema(schema.items)};
 if(!schema.properties)return schema;
 const properties=Object.fromEntries(Object.entries(schema.properties).map(([k,v])=>[k,catalogueSchema(v)]));
 if('sourcePage' in properties&&'sourceQuote' in properties)properties.sourceId={type:['string','null']};
 return {...schema,properties,required:Object.keys(properties)};
}
const collect=(raw)=>[...((raw.days||[]).flatMap(d=>d.events||[])),...['attendance','dayNotes','homework','packing','notices','vocabulary','learningGoals','subjects','specialContent'].flatMap(k=>Array.isArray(raw[k])?raw[k]:[]),...[raw.weekTheme,raw.optionalMission].filter(x=>x?.text)];
export function inspectInterpretationRefs(raw,catalogue){
 const lookup=new Map(catalogue.entries.map(x=>[x.id,x]));
 const counts={total:0,textAnchored:0,visualPending:0,unresolved:0};
 for(const item of collect(raw)){
  counts.total++;
  const e=lookup.get(item.sourceId);
  if(!e||item.sourcePage!==e.page){counts.unresolved++;continue;}
  if(e.kind==='page'){counts.visualPending++;continue;}
  if(contains(e.quote||e.text,item.sourceQuote)||contains(item.sourceQuote,e.quote||e.text))counts.textAnchored++;
  else counts.unresolved++;
 }
 return counts;
}
// Only source-backed evidence is passed to the existing normalizer. Its
// independent date, group, packing and homework guards remain authoritative.
export function prepareReferencedRaw(raw,catalogue){
 const lookup=new Map(catalogue.entries.map(x=>[x.id,x]));
 const copy=structuredClone(raw);
 for(const item of collect(copy)){
  const e=lookup.get(item.sourceId);
  if(e&&e.page===item.sourcePage&&e.kind!=='page'&&contains(e.quote||e.text,item.sourceQuote)){
   // Preserve original exact excerpt; never replace it by unrelated source text.
   item.sourceQuote=String(item.sourceQuote);
  }
  delete item.sourceId;
 }
 return copy;
}
