/** CI source-availability policy. A retired document is not a passed PDF check.
 * Only explicit 404/410 for a past target qualifies as unavailable.
 * Network, permissions, changed bytes, parsing and assertions still fail.
 */
export function historicalSourceUnavailable(error,current,target,{strict=false}={}){
 const past=current.year>target.year||current.year===target.year&&current.week>target.week;
 return !strict&&past&&[404,410].includes(error?.status);
}
export function weekRelation(current,target){
 return current.year===target.year&&current.week===target.week?'current':current.year>target.year||current.year===target.year&&current.week>target.week?'past':'future';
}
export function sourceError(status){return Object.assign(new Error('HTTP '+status),{status});}
export function reportUnavailable(name,reason){
 console.log('::warning title=Historical source unavailable::'+name+' – '+reason+'. Original PDF check NOT performed.');
 console.log('SOURCE_CHECK '+JSON.stringify({name,state:'not_verified',reason}));
}
