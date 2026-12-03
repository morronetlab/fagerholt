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
 const clip=(sticky||presentation==='demo-motion'||presentation==='room-motion')?idleClip(c.id,n):null;
 const frames=clip&&frameMotionPath(clip);
 const art='<image class="companion-static-image" href="'+avatarAssetPath(c.id,n)+'" x="15" y="1" width="150" height="150" preserveAspectRatio="xMidYMid meet"/>'+
 (frames?'<foreignObject class="companion-frame-layer" x="15" y="1" width="150" height="150" aria-hidden="true"><img class="companion-frame-image" alt="" draggable="false"/></foreignObject>':'')+badge;
 return '<svg class="adventure-mascot" viewBox="0 0 180 165" role="img" aria-label="'+c.name+', nivå '+n+'" data-companion-figure="'+c.id+'" data-companion-level="'+n+'" data-birk-accessory="'+safe+'"'+(clip?' data-idle-clip="'+clip+'"':'')+(frames?' data-frame-clip="'+clip+'"':'')+'">'+
 '<g class="birk-character"><g class="companion-art-body"'+(sticky?'':' transform="translate('+x+' '+offset+') scale('+size+')"')+'>'+(clip?'<g class="companion-idle-motion">'+art+'</g>':art)+'</g>'+(clip&&!frames?idleEffects(c.id,n):'')+'</g></svg>';
}
// Measured union of static illustration and every animated frame (384px source,
// alpha >=20/255). Include all poses, not just the first frame; add padding for antialiasing.
const inkBounds=Object.freeze({"birk-01":[44,16,339,368],"birk-02":[85,64,299,318],"birk-03":[90,42,291,340],"birk-04":[69,43,318,339],"birk-05":[85,42,300,340],"birk-06":[72,40,316,342],"birk-07":[69,37,314,345],"birk-08":[56,35,326,345],"birk-09":[39,35,338,353],"birk-10":[50,22,330,359],"birk-11":[13,21,366,359],"birk-12":[18,13,367,373],"flamme-01":[86,115,287,271],"flamme-02":[43,11,332,368],"flamme-03":[61,72,313,313],"flamme-04":[49,63,328,321],"flamme-05":[58,65,316,318],"flamme-06":[60,55,315,327],"flamme-07":[43,55,331,330],"flamme-08":[40,49,343,335],"flamme-09":[29,43,356,340],"flamme-10":[31,46,349,339],"flamme-11":[12,39,366,344],"flamme-12":[12,16,371,369],"luna-01":[87,85,296,297],"luna-02":[65,79,317,304],"luna-03":[47,56,336,327],"luna-04":[67,56,318,327],"luna-05":[42,54,339,327],"luna-06":[59,46,326,334],"luna-07":[46,16,337,368],"luna-08":[40,43,344,338],"luna-09":[21,42,361,339],"luna-10":[35,43,347,339],"luna-11":[19,36,364,345],"luna-12":[11,16,374,368],"pixel-01":[113,102,271,277],"pixel-02":[100,71,283,308],"pixel-03":[76,14,308,372],"pixel-04":[96,53,293,327],"pixel-05":[87,53,299,328],"pixel-06":[53,50,333,331],"pixel-07":[74,45,322,336],"pixel-08":[60,49,330,332],"pixel-09":[42,53,340,328],"pixel-10":[56,53,326,329],"pixel-11":[50,49,334,333],"pixel-12":[21,16,368,374]});
export function stickyInkBounds(id,level,accessory='scarf'){
 const b=inkBounds[id+'-'+String(level).padStart(2,'0')];
 if(!b)return [15,1,165,151];
 let [left,top,right,bottom]=[15+b[0]*150/384,1+b[1]*150/384,15+b[2]*150/384,1+b[3]*150/384];
 if(accessory==='leaf'||accessory==='star'){left=Math.min(left,125);top=Math.min(top,116);right=Math.max(right,157);bottom=Math.max(bottom,148);}
 return [left,top,right,bottom];
}
export function fitStickyCharacter(svg){
 if(!svg?.dataset.companionFigure)return;
 const b=stickyInkBounds(svg.dataset.companionFigure,Number(svg.dataset.companionLevel),svg.dataset.birkAccessory);
 const [left,top,right,bottom]=b,side=Math.max(right-left,bottom-top)+10;
 svg.setAttribute('viewBox',[(left+right-side)/2,(top+bottom-side)/2,side,side].join(' '));
}
