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
export function expeditionScene(world,percent=0){
 const id=Object.hasOwn(palettes,world?.id)?world.id:'forest',p=palettes[id],n=Math.max(0,Math.min(100,Number(percent)||0));
 return '<svg class="expedition-scene" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect width="320" height="120" fill="'+p[0]+'"/><circle cx="222" cy="25" r="19" fill="'+p[4]+'" opacity=".75"/><path d="M0 78Q80 27 160 78T320 66V120H0Z" fill="'+p[1]+'"/><path d="M0 99Q90 69 180 99T320 93V120H0Z" fill="'+p[2]+'"/>'+motifs[id]+'<path d="M-8 113Q70 75 124 99T230 81T328 102" stroke="'+p[3]+'" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M-8 113Q70 75 124 99T230 81T328 102" pathLength="100" stroke="'+p[4]+'" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="'+n+' 100"/>'+(n>=100?'<g fill="#fff5bb"><path d="M158 20l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"/><circle cx="130" cy="41" r="3"/><circle cx="185" cy="24" r="3"/></g>':'')+'</svg>';
}
