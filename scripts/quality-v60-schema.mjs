/** Experimental schema and strict local validation. Not a production plan. */
export const DAYS=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag'];
export const PARTS={
 homework:['homework'],
 activities:['events','attendance','dayNotes'],
 practical:['packing','notices'],
 other:['vocabulary','learningGoals','subjects','weekTheme','specialContent','optionalMission']
};
export const CATEGORIES=Object.values(PARTS).flat();
const str={type:'string'},num={type:'number'},integer={type:'integer'},nullable={type:['string','null']},ni={type:['integer','null']};
const en=values=>({type:'string',enum:values}),nen=values=>({type:['string','null'],enum:[...values,null]});
const arr=items=>({type:'array',items});
const obj=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
const rect=obj({x:num,y:num,width:num,height:num});
export const evidenceSchema=obj({page:integer,sourceIds:arr(str),quote:str,visualBox:rect});
const state=en(['present','absent','uncertain']);
export const sectionSchema=obj({page:integer,category:nen(CATEGORIES),heading:str,box:rect,sourceIds:arr(str),day:nen(DAYS),group:nullable,notes:str});
export const structureSchema=obj({pages:arr(obj({page:integer,state:en(['content','blank','uncertain']),sections:arr(sectionSchema),unclassifiedRegions:arr(rect),notes:str}))});
export const factSchema=obj({
 category:en(CATEGORIES),text:str,day:nen(DAYS),group:nullable,subject:nullable,
 kind:nullable,date:nullable,time:nullable,repeatDays:arr(en(DAYS)),
 requirement:nen(['required','optional','recommended','requested']),
 condition:nullable,audience:nen(['pupils','parents']),scope:nen(['current','future','past','standing']),
 selection:nen(['self_selected_days']),occurrences:ni,timesPerOccurrence:ni,submissionDay:nen(DAYS),
 durationMin:ni,durationMax:ni,order:ni,words:arr(str),listCategory:nullable,
 alternative:{type:['boolean','null']},evidence:arr(evidenceSchema)
});
export const extractionSchema=categories=>obj({
 facts:arr({...factSchema,properties:{...factSchema.properties,category:en(categories)}}),
 coverage:arr(obj({page:integer,category:en(categories),state,reason:str}))
});
export const REVIEW_TYPES=['missing','unsupported','wrong_day','wrong_group','wrong_time','wrong_requirement','wrong_category','duplicate','incomplete','uncertain'];
export const reviewSchema=obj({verdict:en(['pass','changes_needed','uncertain']),checks:arr(obj({page:integer,category:en(CATEGORIES),state:en(['complete','absent','incomplete','uncertain'])})),issues:arr(obj({category:en(CATEGORIES),type:en(REVIEW_TYPES),page:integer,factIds:arr(str),evidence:arr(evidenceSchema),detail:str}))});
/** Validate actual returned JSON; strict API schema alone is not the trust boundary. */
export function validate(value,schema,path='$'){
 const types=Array.isArray(schema.type)?schema.type:[schema.type];
 const ok=types.some(t=>t==='null'?value===null:t==='object'?value!==null&&typeof value==='object'&&!Array.isArray(value):t==='array'?Array.isArray(value):t==='integer'?Number.isInteger(value):t==='number'?typeof value==='number'&&Number.isFinite(value):typeof value===t);
 if(!ok||schema.enum&&!schema.enum.includes(value))throw Error('schema_invalid:'+path);
 if(value===null)return;
 if(Array.isArray(value)){if(value.length>1800)throw Error('schema_array_limit');value.forEach((v,i)=>validate(v,schema.items,path+'.'+i));}
 else if(typeof value==='object'){
  for(const k of schema.required||[])if(!Object.hasOwn(value,k))throw Error('schema_missing:'+path+'.'+k);
  for(const [k,v] of Object.entries(value)){if(!Object.hasOwn(schema.properties,k))throw Error('schema_extra:'+path+'.'+k);validate(v,schema.properties[k],path+'.'+k);}
 }else if(typeof value==='string'&&value.length>16000)throw Error('schema_string_limit');
}
