/** Fixed local illustrations. No external requests or user-derived SVG markup. */
export const destinations=Object.freeze([
 {name:'Skogshytta',short:'Skogshytta',story:'Et trygt sted å starte. Vi finner fram det vi trenger.',color:'#dce9c5'},
 {name:'Den magiske broen',short:'Magisk bro',story:'Ett steg om gangen tar oss over elven.',color:'#cde8de'},
 {name:'Krystallgrotten',short:'Krystallgrotten',story:'Her kan vi oppdage noe nytt.',color:'#e3def0'},
 {name:'Fossen',short:'Fossen',story:'Vi tar en liten pause og fortsetter sammen.',color:'#d3eaf0'},
 {name:'Skattkisten',short:'Skattkisten',story:'Se hva du har fått til denne uka!',color:'#f4e6bb'}
].map(Object.freeze));
const tree=(x,y,s=1)=>'<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M0 0V26" stroke="#91744c" stroke-width="4" stroke-linecap="round"/><path d="M0 -25L-15 -1H-9L-19 15H19L9 -1H15Z" fill="#66945e"/><path d="M0 -25V15H19L9 -1H15Z" fill="#477a55"/></g>';
const flowers=(x,y)=>'<g transform="translate('+x+' '+y+')"><path d="M0 8V0M10 9V3" stroke="#729362" stroke-width="1.5"/><circle cy="0" r="3" fill="#e8bd66"/><circle cx="10" cy="3" r="2.5" fill="#f5e5a8"/></g>';
const icons=[
 '<path d="M17 31L48 9L79 31V66H17Z" fill="#c69763" stroke="#795c3a" stroke-width="3"/><path d="M10 34L48 6L86 34" fill="none" stroke="#805b3b" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><rect x="40" y="44" width="18" height="22" rx="2" fill="#795c3a"/><rect x="22" y="37" width="12" height="13" rx="2" fill="#f7dc8c"/><rect x="63" y="37" width="12" height="13" rx="2" fill="#f7dc8c"/>',
 '<path d="M5 58Q48 39 91 58V73H5Z" fill="#9acbd5"/><path d="M8 54Q48 8 88 54L88 63Q48 22 8 63Z" fill="#a77846" stroke="#795b3c" stroke-width="2.5"/><path d="M13 49V31M28 35V18M48 29V11M68 35V18M83 49V31M13 31Q48 -4 83 31" stroke="#795b3c" stroke-width="3" fill="none" stroke-linecap="round"/>',
 '<path d="M8 66L12 37L31 11L62 8L86 37L91 66Z" fill="#706d98"/><path d="M25 66L27 42L48 24L70 42L72 66Z" fill="#393958"/><g stroke="#6fa9c1" stroke-width="1.5"><path d="M35 65L30 43L42 30L51 45L49 65Z" fill="#a0dce8"/><path d="M48 65L48 32L60 15L72 33L70 65Z" fill="#7fc9d8"/><path d="M60 15V65L70 65L72 33Z" fill="#4ba2ba"/></g>',
 '<path d="M5 65L13 25L37 17L48 28L78 14L91 65Z" fill="#7e9b8a"/><path d="M38 19H65L60 49Q58 59 80 65H16Q40 56 39 42Z" fill="#75bfd5"/><path d="M46 21L47 46Q47 56 35 60M56 24L53 47" stroke="#d9f2f0" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="48" cy="66" rx="39" ry="7" fill="#9ed9e0"/>',
 '<path d="M16 36V24Q16 10 31 10H65Q80 10 80 24V36Z" fill="#dbaf61" stroke="#93662f" stroke-width="3"/><rect x="16" y="36" width="64" height="32" rx="5" fill="#af7b40" stroke="#93662f" stroke-width="3"/><path d="M29 12V68M67 12V68" stroke="#f0cb73" stroke-width="7"/><rect x="12" y="32" width="72" height="10" rx="3" fill="#e4ba68"/><rect x="42" y="33" width="13" height="17" rx="3" fill="#f8da89" stroke="#93662f" stroke-width="2"/><path d="M48 37V42" stroke="#93662f" stroke-width="2" stroke-linecap="round"/>'
];
export function destinationIcon(index){
 const i=Number.isInteger(index)&&index>=0&&index<5?index:0;
 return '<svg class="adventure-destination-icon" viewBox="0 0 96 80" aria-hidden="true" focusable="false"><ellipse cx="48" cy="70" rx="39" ry="6" fill="#50694b" opacity=".15"/>'+icons[i]+'</svg>';
}
export function adventureLandscape(){
 return '<svg class="adventure-landscape" viewBox="0 0 320 460" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect width="320" height="460" fill="#dcebc9"/><path d="M0 0H320V67Q236 96 140 48T0 70Z" fill="#bfdbaf"/><path d="M0 353Q95 313 160 357T320 352V460H0Z" fill="#c6dfb2"/><path d="M-20 165Q75 113 150 162T340 146" stroke="#86c7d2" stroke-width="42" fill="none"/><path d="M-20 165Q75 113 150 162T340 146" stroke="#c8e9e8" stroke-width="2.5" fill="none"/><path d="M-15 352Q78 302 151 357T340 343" stroke="#90cbd3" stroke-width="30" fill="none" opacity=".8"/><path d="M-15 352Q78 302 151 357T340 343" stroke="#c8e9e8" stroke-width="2" fill="none"/>'+
 '<path d="M82 46C82 88 240 80 240 138S82 174 82 230S240 266 240 322S82 358 82 414" fill="none" stroke="#b79a65" stroke-width="25" stroke-linecap="round"/><path d="M82 46C82 88 240 80 240 138S82 174 82 230S240 266 240 322S82 358 82 414" fill="none" stroke="#f8e7b9" stroke-width="19" stroke-linecap="round"/><path d="M82 46C82 88 240 80 240 138S82 174 82 230S240 266 240 322S82 358 82 414" fill="none" stroke="#c5ac79" stroke-width="2" stroke-dasharray="4 8"/>'+
 [[20,25,.8],[292,23,.75],[264,48,.8],[22,104,.8],[50,111,.55],[301,104,.6],[21,210,.7],[287,212,.85],[259,238,.6],[19,290,.8],[48,313,.55],[296,279,.8],[296,398,.8],[269,425,.75],[24,433,.7]].map(a=>tree(...a)).join('')+
 [[148,32],[179,99],[36,189],[166,259],[139,307],[175,414]].map(a=>flowers(...a)).join('')+'</svg>';
}
export function destinationScene(index){
 const i=Number.isInteger(index)&&index>=0&&index<5?index:0;
 return '<svg class="adventure-destination-scene" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect width="320" height="120" fill="'+destinations[i].color+'"/><circle cx="246" cy="28" r="20" fill="#fff2c9" opacity=".75"/><path d="M0 77Q80 28 160 74T320 67V120H0Z" fill="#a6c3a1" opacity=".65"/><path d="M0 101Q160 74 320 101V120H0Z" fill="#b6cea2"/>'+tree(27,81,1.2)+tree(294,83,1.15)+'<g transform="translate(108 19) scale(1.08)"><ellipse cx="48" cy="70" rx="39" ry="6" fill="#50694b" opacity=".15"/>'+icons[i]+'</g>'+flowers(75,101)+flowers(233,101)+'</svg>';
}
