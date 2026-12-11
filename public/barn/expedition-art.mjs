import {validateExpeditionVisual,neutralExpeditionVisual} from './expedition-content.mjs';
/** Locally drawn, static expedition scenes; no remote images or AI calls. */
const palettes={
 forest:['#dcebc9','#b7d3a2','#719d75','#8ecbd5','#f4e6b6'],
 stars:['#242c51','#555a89','#8b81bb','#5d72a2','#ffe0a3'],
 dragon:['#f0c7ac','#c68977','#845c72','#e6a065','#ffebbc'],
 ocean:['#c4edf0','#8ac8cc','#4a9da6','#6bbad5','#f9e4b9'],
 winter:['#e0f1f8','#bdd9e8','#779eb7','#9dc8da','#fff5d2'],
 sky:['#e6e3fa','#bac2e8','#828db6','#b0d5ed','#fff2bc'],
 robots:['#d8e8e8','#abc6cc','#638a9b','#82b8d1','#f5dca0'],
 desert:['#f6e5bb','#dfbb82','#b28965','#e8cf9e','#fff4d0']
};
const motifs={
 forest:'<g fill="#477a55"><path d="M35 28 18 63H28L14 83H56L42 63H52Z"/><path d="M293 35 279 65H286L273 87H313L300 65H307Z"/></g><path d="M35 81v17m258-12v13" stroke="#98754b" stroke-width="4"/>',
 stars:'<g fill="#fff0b7"><circle cx="37" cy="26" r="3"/><circle cx="148" cy="16" r="2"/><circle cx="292" cy="31" r="3"/><path d="M75 20l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/></g><ellipse cx="250" cy="49" rx="35" ry="9" fill="none" stroke="#e9b7e1" stroke-width="5" transform="rotate(-19 250 49)"/><circle cx="250" cy="49" r="20" fill="#be9dcc"/>',
 dragon:'<g fill="#925a68"><path d="M7 96 62 20 104 96Z"/><path d="M245 96 280 27 320 96Z"/></g><path d="m62 20 12 20-15-5-11 5z" fill="#f6cfac"/><path d="M220 27q18-15 37 0l-10 1 5 9-15-6-11 6z" fill="#784d65"/>',
 ocean:'<g stroke="#f5e3b5" stroke-width="2" fill="none"><circle cx="29" cy="30" r="5"/><circle cx="43" cy="17" r="3"/><circle cx="275" cy="31" r="6"/></g><g fill="#e4a0a0"><path d="M25 103V79L12 65 27 75 37 58 33 81 49 68 32 90V103Z"/><path d="M287 103V80L273 70 287 76 296 57 293 83 306 72 294 91V103Z"/></g><path d="M155 27q15-12 30 0-15 12-30 0l-10 8V19Z" fill="#ffe0a2"/>',
 winter:'<g fill="#f7fdff"><path d="M8 99 52 22 96 99Z"/><path d="M245 99 280 37 320 99Z"/></g><g stroke="#fff" stroke-width="2"><path d="M110 15v18m-9-9h18m-15-6 12 12m0-12-12 12"/><path d="M216 20v14m-7-7h14"/></g>',
 sky:'<g fill="#fff" opacity=".8"><ellipse cx="43" cy="33" rx="30" ry="10"/><ellipse cx="32" cy="26" rx="13" ry="12"/><ellipse cx="265" cy="35" rx="39" ry="12"/><ellipse cx="258" cy="25" rx="17" ry="14"/></g><path d="M8 80H80L43 106Z M250 69H317L281 98Z" fill="#a29bbd"/><path d="M8 80Q44 57 80 80Z M250 69Q282 47 317 69Z" fill="#a9cf9a"/>',
 robots:'<g fill="#6f91a1" stroke="#456878" stroke-width="2"><rect x="18" y="44" width="39" height="53" rx="6"/><rect x="268" y="34" width="34" height="63" rx="5"/></g><g fill="#ffe3a0"><rect x="26" y="53" width="8" height="8" rx="2"/><rect x="41" y="53" width="8" height="8" rx="2"/><rect x="278" y="45" width="14" height="9" rx="2"/></g>',
 desert:'<path d="M7 95 51 37 95 95Z" fill="#c59a65"/><path d="M51 37 51 95H95Z" fill="#ab8055"/><path d="M278 100V65" stroke="#8c684b" stroke-width="5"/><path d="M278 65q-22-26-33-6 20-5 33 6 14-24 32-12-20 2-32 12 20-7 30 8-19-8-30-8" fill="#73935e"/>'
};
// Each world reveals its own visual objects. These are cosmetic, not collectibles.
const discoveries={
 forest:['<g fill="#edb8c8"><circle cx="95" cy="91" r="5"/><circle cx="108" cy="88" r="4"/></g>','<path d="M183 80l8-25 11 24-11 9z" fill="#a1e5ef" stroke="#638da6" stroke-width="2"/>','<g fill="#ffe8a3"><circle cx="123" cy="35" r="3"/><circle cx="194" cy="46" r="3"/><circle cx="268" cy="19" r="3"/></g>'],
 stars:['<circle cx="95" cy="68" r="13" fill="#f3c8a0"/><path d="M79 69h32" stroke="#fff1c0" stroke-width="3"/>','<path d="M180 75l11-30 10 30-10-5z" fill="#d4ebf7" stroke="#7787bd" stroke-width="2"/>','<g fill="#ffedaa"><path d="M120 33l4 8 8 4-8 4-4 8-4-8-8-4 8-4z"/><circle cx="276" cy="20" r="4"/></g>'],
 dragon:['<ellipse cx="95" cy="89" rx="10" ry="13" fill="#f2d5a0" stroke="#ab7760" stroke-width="2"/>','<path d="M185 83l9-30 12 30z" fill="#fbd18c" stroke="#bd805e" stroke-width="2"/>','<path d="M122 32q20-15 40 0l-11-2-9 11-7-12z" fill="#8b5263"/>'],
 ocean:['<path d="M80 72q13-10 26 0-13 10-26 0l-8 6V66z" fill="#f7c99e"/>','<path d="M183 85q-16-22 0-23 16 1 0 23" fill="#f7b4c5"/><circle cx="183" cy="70" r="5" fill="#fff7e7"/>','<g fill="#fff6c5"><circle cx="113" cy="27" r="4"/><circle cx="197" cy="21" r="3"/><circle cx="234" cy="43" r="4"/></g>'],
 winter:['<circle cx="96" cy="75" r="10" fill="#fff"/><circle cx="96" cy="61" r="7" fill="#fff"/><path d="M100 61l8 2-8 2" fill="#e3a56f"/>','<path d="M185 86l9-31 12 31z" fill="#c4f0fa" stroke="#7fa8ca" stroke-width="2"/>','<g stroke="#fff" stroke-width="2"><path d="M132 26v16m-8-8h16"/><path d="M246 50v14m-7-7h14"/></g>'],
 sky:['<path d="M85 57q-9-23 7-23t7 23l-7 7z" fill="#f2b4c6"/><path d="M92 64v12" stroke="#9a91b4" stroke-width="2"/>','<path d="M177 61h37l-18 17z" fill="#9a94bd"/><path d="M177 61q19-19 37 0" fill="#b7d7a2"/>','<g fill="#fff3bf"><path d="M130 24l4 9 9 4-9 4-4 9-4-9-9-4 9-4z"/><circle cx="244" cy="21" r="4"/></g>'],
 robots:['<rect x="83" y="60" width="26" height="25" rx="5" fill="#a7cbd6" stroke="#557c91" stroke-width="2"/><circle cx="91" cy="69" r="2" fill="#fff1b6"/><circle cx="101" cy="69" r="2" fill="#fff1b6"/>','<path d="M180 79h23l-3-25h-17z" fill="#b6e8de" stroke="#5d93a1" stroke-width="2"/><path d="M192 57l-5 10h6l-5 9" stroke="#f8d779" stroke-width="3" fill="none"/>','<g fill="#ffe3a0"><circle cx="126" cy="38" r="4"/><circle cx="243" cy="29" r="4"/></g>'],
 desert:['<path d="M95 86V62" stroke="#9a7150" stroke-width="3"/><path d="M95 62q-13-13-20-5 11-1 20 5 12-13 20-4-12 0-20 4" fill="#86a66a"/>','<path d="M180 80h30v-16l-15-12-15 12z" fill="#edcc8d" stroke="#b58b58" stroke-width="2"/>','<g fill="#fff2bb"><path d="M129 30l4 9 9 4-9 4-4 9-4-9-9-4 9-4z"/><circle cx="241" cy="20" r="4"/></g>']
};
export function expeditionDiscoveries(id,percent){
 return (discoveries[id]||discoveries.forest).map((art,i)=>percent>=[25,50,75][i]?'<g class="expedition-discovery" data-discovery="'+(i+1)+'">'+art+'</g>':'').join('');
}
const seasonArt={julelys:'<g fill="#fff3cc"><circle cx="42" cy="18" r="2"/><circle cx="60" cy="31" r="3"/><circle cx="273" cy="20" r="2"/><circle cx="292" cy="39" r="3"/></g>',vinter:'<g fill="#fff" opacity=".8"><circle cx="37" cy="21" r="2"/><circle cx="103" cy="28" r="2"/><circle cx="277" cy="15" r="2"/></g>',vår:'<g fill="#ffb9c9"><circle cx="66" cy="92" r="3"/><circle cx="243" cy="96" r="4"/></g>',sommer:'<g fill="#fff6b3"><circle cx="64" cy="87" r="3"/><circle cx="281" cy="94" r="3"/></g>',høst:'<g fill="#efb976"><path d="M71 34q10 0 3 9zM264 48q10 0 3 9z"/></g>',høstlys:'<g fill="#ffcf83"><circle cx="66" cy="87" r="5"/><circle cx="252" cy="89" r="5"/></g>'};
export function expeditionScene(world,percent=0,season=''){
 const id=Object.hasOwn(palettes,world?.id)?world.id:'forest',p=palettes[id],n=Math.max(0,Math.min(100,Number(percent)||0));
 return '<svg class="expedition-scene" data-scene-progress="'+n+'" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><g class="expedition-base"><rect width="320" height="120" fill="'+p[0]+'"/><circle cx="222" cy="25" r="19" fill="'+p[4]+'" opacity=".75"/><path d="M0 78Q80 27 160 78T320 66V120H0Z" fill="'+p[1]+'"/><path d="M0 99Q90 69 180 99T320 93V120H0Z" fill="'+p[2]+'"/>'+motifs[id]+(seasonArt[season]||'')+'</g><path d="M-8 113Q70 75 124 99T230 81T328 102" stroke="'+p[3]+'" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M-8 113Q70 75 124 99T230 81T328 102" pathLength="100" stroke="'+p[4]+'" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="'+n+' 100"/>' +expeditionDiscoveries(id,n)+(n>=100?'<g fill="#fff5bb"><path d="M158 20l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"/><circle cx="130" cy="41" r="3"/><circle cx="185" cy="24" r="3"/></g>':'')+'</svg>';
}


// 5.3: scenario-specific, bounded decorative layers.
const fallbackEffects=Object.freeze({forest:'fireflies',stars:'starlight',dragon:'embers',ocean:'bubbles',winter:'snow',sky:'clouds',robots:'sparks',desert:'dust'});
export function expeditionAtmosphere(world,season,percent=0,pack=null){
 const fallback=Object.hasOwn(fallbackEffects,world?.id)?fallbackEffects[world.id]:'fireflies';
 const configured=validateExpeditionVisual(pack?.visual);
 const visual=configured||(pack?.source==='ai'?neutralExpeditionVisual():{...neutralExpeditionVisual(),effects:[fallback]});
 const progress=Math.round(Math.max(0,Math.min(100,Number.isFinite(percent)?percent:0)));
 return {type:visual.effects[0],visual,mode:configured?'configured':pack?.source==='ai'?'legacy':'local',seasonal:pack?.source!=='ai'&&(season==='julelys'||season==='vinter'),progress,stage:Math.floor(progress/25)};
}
export function expeditionAtmosphereMarkup(world,season,percent,pack){
 const {type,visual,mode,seasonal,progress,stage}=expeditionAtmosphere(world,season,percent,pack);
 const particles=Array.from({length:10},(_,i)=>'<i data-effect="'+visual.effects[i%visual.effects.length]+'" style="--x:'+((i*37+11)%96+2)+'%;--y:'+((i*23+7)%78+4)+'%;--size:'+(3+i%4*2)+'px;--delay:'+(-i*.71).toFixed(2)+'s;--drift:'+(i%2?12:-12)+'px"></i>').join('');
 const colors=mode==='local'?'':' style="--particle:'+visual.particleColor+';--ambient:'+visual.lightColor+'"';
 return '<div class="expedition-atmosphere" data-atmosphere="'+type+'" data-visual-mode="'+mode+'" data-mood="'+visual.mood+'" data-seasonal="'+seasonal+'" data-journey-stage="'+stage+'"'+colors+' aria-hidden="true"><div class="expedition-depth"></div><div class="expedition-particles">'+particles+'</div><div class="expedition-horizon"></div></div><div class="expedition-journey-hud" aria-hidden="true"><div class="expedition-journey-track"><span style="--journey-fill:'+progress+'%"></span></div><span>'+progress+' %</span></div>';
}
