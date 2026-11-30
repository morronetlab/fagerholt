import {figureFor} from './companion-characters.mjs';
import {idleClip,idleEffects} from './companion-idle-motion.mjs';
import {frameMotionPath} from './companion-frame-motion.mjs';
export function avatarAssetPath(id,level=1){
 const c=figureFor(id),n=Number.isInteger(level)?Math.min(12,Math.max(1,level)):1;
 return '/barn/avatar-assets/'+c.id+'-'+String(n).padStart(2,'0')+'.webp';
}
// Every evolution has its own transparent, locally hosted illustration.
// The SVG wrapper preserves existing sizing, feedback animations and accessibility.
// The outfits are baked into the illustration; earned wardrobe choices appear as a small accessory emblem.
export function evolvedCharacterArt(id,accessory='scarf',requestedLevel=1,presentation='scene'){
 const c=figureFor(id),n=Number.isInteger(requestedLevel)?Math.min(12,Math.max(1,requestedLevel)):1;
 const safe=['scarf','leaf','star'].includes(accessory)?accessory:'scarf',sticky=presentation==='sticky';
 const size=.64+(n-1)*.032,offset=151*(1-size),x=90*(1-size);
 const emblem=safe==='scarf'?'':safe==='leaf'?'<path d="M130 137Q127 121 149 120Q151 141 130 137Z" fill="#76b95c" stroke="#245d3c" stroke-width="1.8"/><path d="M130 137L143 126" stroke="#eaf6c8" stroke-width="1.5"/>':'<path d="M141 119L145 127L154 128L147 134L149 143L141 139L133 143L135 134L128 128L137 127Z" fill="#ffd76b" stroke="#9a681c" stroke-width="1.8"/>';
 const badge=emblem?'<g aria-hidden="true"><circle cx="141" cy="132" r="15" fill="#fffdf4" stroke="#a6ad91" stroke-width="1.4"/>'+emblem+'</g>':'';
 const clip=(sticky||presentation==='demo-motion')?idleClip(c.id,n):null;
 const frames=clip&&frameMotionPath(clip);
 const art='<image class="companion-static-image" href="'+avatarAssetPath(c.id,n)+'" x="15" y="1" width="150" height="150" preserveAspectRatio="xMidYMid meet"/>'+
 (frames?'<foreignObject class="companion-frame-layer" x="15" y="1" width="150" height="150" aria-hidden="true"><img class="companion-frame-image" alt="" draggable="false"/></foreignObject>':'')+badge;
 return '<svg class="adventure-mascot" viewBox="0 0 180 165" role="img" aria-label="'+c.name+', nivå '+n+'" data-companion-figure="'+c.id+'" data-companion-level="'+n+'" data-birk-accessory="'+safe+'"'+(clip?' data-idle-clip="'+clip+'"':'')+(frames?' data-frame-clip="'+clip+'"':'')+'">'+
 '<g class="birk-character"><g class="companion-art-body"'+(sticky?'':' transform="translate('+x+' '+offset+') scale('+size+')"')+'>'+(clip?'<g class="companion-idle-motion">'+art+'</g>':art)+'</g>'+(clip&&!frames?idleEffects(c.id,n):'')+'</g></svg>';
}
export function fitStickyCharacter(svg){
 const body=svg?.querySelector('.companion-art-body');if(!body)return;
 try{const b=body.getBBox();if(!(b.width>0&&b.height>0))return;
 const pad=2,side=Math.max(b.width,b.height)+2*pad;
 svg.setAttribute('viewBox',[(b.x+b.width/2-side/2),(b.y+b.height/2-side/2),side,side].join(' '));}catch{}
}
