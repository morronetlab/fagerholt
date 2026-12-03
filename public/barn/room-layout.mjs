import {roomSlots} from './room-scene-art.mjs';
export const ROOM_THEMES=['birk','luna','flamme','pixel'];
export const MAX_ROOM_OBJECTS=20;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const round=v=>Math.round(v*10)/10;
export function normalizeRoomObject(o){
 if(!o||typeof o.id!=='string'||!['x','y','size','z'].every(k=>typeof o[k]==='number'&&Number.isFinite(o[k])))return null;
 const size=round(clamp(o.size,60,140));
 const padX=12*size/100,padY=19*size/100;
 return {id:o.id,x:round(clamp(o.x,padX,100-padX)),y:round(clamp(o.y,padY,100-padY)),size,z:Math.round(clamp(o.z,1,MAX_ROOM_OBJECTS))};
}
export function validateRoomLayout(value,owned){
 if(!Array.isArray(value)||value.length>MAX_ROOM_OBJECTS)return null;
 const ids=new Set(),allowed=new Set(owned.map(i=>i.item_id));
 const result=[];
 for(const o of value){
  const n=normalizeRoomObject(o);
  if(!n||!allowed.has(n.id)||ids.has(n.id))return null;
  if(['x','y','size','z'].some(k=>n[k]!==o[k]))return null;
  ids.add(n.id);result.push(n);
 }
 return result;
}
export function defaultRoomLayout(figure,items){
 const slots=roomSlots(figure);
 return items.filter(i=>i.equipped).map((i,index)=>{
  const p=slots.find(s=>s.slot===i.slot);
  return normalizeRoomObject({id:i.item_id,x:p?p.x/4.8:50,y:p?p.y/3:50,size:100,z:index+1});
 }).filter(Boolean);
}
export function roomLayoutFor(room,figure){
 const saved=room.layouts?.[figure];
 return saved?{revision:saved.revision,objects:saved.objects}:{
  revision:0,objects:defaultRoomLayout(figure,room.items)};
}
export function toggleRoomObject(objects,id,figure,slot){
 if(objects.some(o=>o.id===id))return objects.filter(o=>o.id!==id);
 if(objects.length>=MAX_ROOM_OBJECTS)return null;
 const p=roomSlots(figure).find(s=>s.slot===slot);
 const base=normalizeRoomObject({id,x:p?p.x/4.8:50,y:p?p.y/3:50,size:100,z:Math.min(MAX_ROOM_OBJECTS,Math.max(0,...objects.map(o=>o.z))+1)});
 const offsets=[[0,0],[12,0],[-12,0],[0,12],[0,-12],[12,12],[-12,-12],[24,0],[-24,0],[0,24],[0,-24]];
 const alternatives=offsets.map(([dx,dy])=>normalizeRoomObject({...base,x:base.x+dx,y:base.y+dy}));
 return [...objects,alternatives.find(o=>!objects.some(a=>Math.hypot(a.x-o.x,a.y-o.y)<10))||base];
}
export function changeRoomObject(objects,id,patch){
 return objects.map(o=>o.id===id?normalizeRoomObject({...o,...patch,id}):o);
}
