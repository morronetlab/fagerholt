import {figureFor} from './companion-characters.mjs';
/** Original, self-contained SVG art. Only fixed, allowlisted cosmetic layers.
 * No remote assets, fonts, scripts, user-provided SVG or tracking.
 */
export const wardrobe=[
 {id:'scarf',label:'Skjerf',description:'Et varmt og mykt eventyrskjerf',threshold:0},
 {id:'leaf',label:'Bladkrone',description:'En krone fra den magiske skogen',threshold:3},
 {id:'star',label:'Stjerne',description:'En liten stjerne til store eventyr',threshold:6}
];
const scarf='<path d="M52 104Q90 120 128 104L124 118Q90 134 56 118Z" fill="#e5a94d" stroke="#9f6b32" stroke-width="2"/><path d="M110 117L113 138L127 133L122 115" fill="#f3c36c" stroke="#9f6b32" stroke-width="2"/><path d="M115 132L125 128" stroke="#9f6b32" stroke-width="2"/>';
const leaf='<path d="M90 49C71 22 46 15 50 35Q59 52 90 49C110 13 138 20 131 36Q120 51 90 49Z" fill="#397b50" stroke="#225c3b" stroke-width="2"/><path d="M90 49L66 30M90 49L118 30" fill="none" stroke="#b6d8a4" stroke-width="2" stroke-linecap="round"/>';
const star='<path d="M90 9L97 24L114 26L102 38L105 55L90 47L75 55L78 38L66 26L83 24Z" fill="#ffd675" stroke="#a96c25" stroke-width="2.5" stroke-linejoin="round"/><path d="M90 17L86 31L76 30" fill="none" stroke="#fff4c8" stroke-width="3" stroke-linecap="round"/>';
const tree=(x,y,s)=>'<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M0 0V80" stroke="#78664b" stroke-width="8" stroke-linecap="round"/><path d="M0 -32L-33 20H-19L-40 52H40L19 20H33Z" fill="#739e70"/><path d="M0 -32V52H40L19 20H33Z" fill="#537e59"/></g>';
const sparkle=(x,y)=>'<path d="M'+x+' '+(y-7)+'l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#f1ca71"/>';
export function birkArt(accessory='scarf'){
 return '<svg class="adventure-mascot" viewBox="0 0 180 165" role="img" aria-label="Birk, en grønn skogskompis" data-birk-accessory="'+(wardrobe.some(x=>x.id===accessory)?accessory:'scarf')+'">'+
 '<ellipse cx="90" cy="151" rx="58" ry="9" fill="#4f7651" opacity=".17"/>'+
 '<g class="birk-character"><path d="M48 96Q22 83 28 111Q33 123 49 119M132 96Q158 83 152 111Q147 123 131 119" fill="#78ab75" stroke="#46764e" stroke-width="2.5"/>'+
 '<path d="M56 126Q40 141 48 148Q63 155 77 137M124 126Q140 141 132 148Q117 155 103 137" fill="#669b69" stroke="#46764e" stroke-width="2.5"/>'+
 '<path d="M50 65C22 47 14 12 38 20Q59 27 71 57M130 65C158 47 166 12 142 20Q121 27 109 57" fill="#79aa76" stroke="#46764e" stroke-width="2.5"/>'+
 '<path d="M46 48Q29 24 37 29Q48 33 57 53M134 48Q151 24 143 29Q132 33 123 53" fill="#e4c8aa"/>'+
 '<ellipse cx="90" cy="94" rx="52" ry="47" fill="#8fbe83" stroke="#46764e" stroke-width="2.5"/>'+
 '<ellipse cx="90" cy="111" rx="32" ry="25" fill="#c6dca7"/>'+
 '<path d="M45 79Q51 55 77 52" stroke="#c7e0af" stroke-width="4" fill="none" stroke-linecap="round"/>'+
 '<g class="birk-eyes" fill="#24483a"><ellipse cx="72" cy="85" rx="5.5" ry="8"/><ellipse cx="108" cy="85" rx="5.5" ry="8"/><circle cx="73.5" cy="82.5" r="2" fill="#fff"/><circle cx="109.5" cy="82.5" r="2" fill="#fff"/></g>'+
 '<ellipse cx="58" cy="99" rx="6" ry="4" fill="#e4a69b"/><ellipse cx="122" cy="99" rx="6" ry="4" fill="#e4a69b"/>'+
 '<path d="M83 100Q90 109 97 100" fill="none" stroke="#24483a" stroke-width="2.6" stroke-linecap="round"/>'+
 '<path d="M90 54Q74 30 67 40Q68 52 90 54Q100 30 112 40Q108 52 90 54" fill="#397b50"/>'+
 scarf+(accessory==='leaf'?leaf:accessory==='star'?star:'')+'</g></svg>';
}
export function forestArt(){
 return '<svg class="companion-forest-art" viewBox="0 0 320 220" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><rect width="320" height="220" fill="#dcecd3"/><circle cx="242" cy="43" r="29" fill="#f8e4a4"/><path d="M0 119Q66 52 142 115T320 100V220H0Z" fill="#b6d1a3"/><path d="M0 155Q85 102 166 151T320 132V220H0Z" fill="#a3c492"/>'+tree(29,110,.92)+tree(72,139,.67)+tree(292,112,1)+tree(261,149,.66)+'<path d="M0 191Q164 163 320 194V220H0Z" fill="#d3dfb5"/><path d="M105 220Q130 190 165 183Q199 179 223 220" fill="#ead7a8"/>'+sparkle(100,40)+sparkle(211,82)+'<g fill="#fff7db"><circle cx="49" cy="188" r="3"/><circle cx="267" cy="183" r="3"/><circle cx="282" cy="190" r="2"/></g></svg>';
}
export function roomArt(){
 return '<svg class="companion-room-art" viewBox="0 0 480 300" aria-hidden="true" preserveAspectRatio="xMidYMid meet">'+
 '<rect width="480" height="300" rx="18" fill="#dfeacb"/><path d="M0 0H480V211H0Z" fill="#e7eed7"/><path d="M0 211H480V300H0Z" fill="#d5b58a"/><path d="M0 229H480M0 252H480M0 277H480M90 211L58 300M240 211V300M390 211L422 300" stroke="#b9966a" stroke-width="1.4" opacity=".65"/>'+
 '<rect x="177" y="25" width="126" height="116" rx="58" fill="#9c7e57"/><rect x="183" y="31" width="114" height="104" rx="50" fill="#bedce2"/><circle cx="268" cy="55" r="17" fill="#ffdfa1"/><path d="M184 107L216 68L249 102L271 77L297 113V135H183Z" fill="#83b28a"/><path d="M240 31V135M183 85H297" stroke="#f9f0dc" stroke-width="6"/><rect x="170" y="135" width="140" height="9" rx="4" fill="#ad8b62"/>'+
 '<rect x="28" y="65" width="100" height="146" rx="8" fill="#ad8558"/><rect x="36" y="73" width="84" height="63" rx="3" fill="#f2e3c3"/><rect x="36" y="145" width="84" height="58" rx="3" fill="#f2e3c3"/><g stroke="#6b8067" stroke-width="1"><rect x="44" y="89" width="13" height="42" rx="2" fill="#739b80"/><rect x="60" y="82" width="14" height="49" rx="2" fill="#ce9d6b"/><rect x="78" y="95" width="12" height="36" rx="2" fill="#839fb5"/><rect x="92" y="87" width="16" height="44" rx="2" fill="#b7ba77"/></g><path d="M60 159H91V171Q91 183 75.5 183Q60 183 60 171ZM75 183V192M64 193H87M59 162H51Q49 174 61 175M92 162H100Q102 174 90 175" fill="#e7b651" stroke="#aa7d35" stroke-width="2.5" stroke-linecap="round"/>'+
 '<rect x="352" y="97" width="99" height="114" rx="8" fill="#a57d52"/><rect x="360" y="105" width="83" height="41" rx="4" fill="#e0c39c"/><rect x="360" y="151" width="83" height="52" rx="4" fill="#e0c39c"/><circle cx="402" cy="126" r="4" fill="#85623b"/><circle cx="402" cy="176" r="4" fill="#85623b"/><path d="M393 97V63M381 66L385 44H410L414 66Z" stroke="#92713d" stroke-width="3" fill="#f3ce78"/>'+
 '<ellipse cx="240" cy="258" rx="116" ry="32" fill="#9cb584"/><ellipse cx="240" cy="258" rx="100" ry="24" fill="#cfdfb3" stroke="#e9efd6" stroke-width="3" stroke-dasharray="5 6"/>'+
 '<path d="M145 213Q113 184 127 168Q143 169 145 213Q144 172 163 163Q181 179 145 213" fill="#6c9b66"/><path d="M131 208H159L154 237H136Z" fill="#c88d62" stroke="#a66b45" stroke-width="2"/>'+
 '<rect x="391" y="230" width="51" height="23" rx="6" fill="#b07b49"/><path d="M391 230Q391 215 406 215H428Q442 215 442 230Z" fill="#d5a758" stroke="#a7753c" stroke-width="2"/><rect x="412" y="229" width="10" height="10" rx="2" fill="#f8d77c"/>'+
 '</svg>';
}
export function accessoryArt(id){
 const art=id==='leaf'?leaf:id==='star'?star:scarf;
 return '<svg class="companion-item-art" aria-hidden="true" viewBox="'+(id==='scarf'?'42 97 96 46':'40 4 100 58')+'">'+art+'</svg>';
}

export function characterArt(id,accessory='scarf'){
 const c=figureFor(id);
 if(c.id==='birk')return birkArt(accessory);
 const safe=wardrobe.some(x=>x.id===accessory)?accessory:'scarf';
 const faces={
 luna:'<path d="M45 68L38 37L67 52M135 68L142 37L113 52" fill="#9b93ca" stroke="#55527e" stroke-width="3"/><ellipse cx="90" cy="99" rx="48" ry="47" fill="#a9a0d4" stroke="#55527e" stroke-width="3"/><path d="M45 92Q16 114 51 131M135 92Q164 114 129 131" fill="#8379b7" stroke="#55527e" stroke-width="3"/><ellipse cx="71" cy="86" rx="19" ry="22" fill="#f3eddc"/><ellipse cx="109" cy="86" rx="19" ry="22" fill="#f3eddc"/><circle cx="73" cy="86" r="7" fill="#38364f"/><circle cx="107" cy="86" r="7" fill="#38364f"/><path d="M84 98L96 98L90 108Z" fill="#d5a455"/><path d="M62 143L57 150M75 143L78 150M105 143L102 150M118 143L123 150" stroke="#98683d" stroke-width="5" stroke-linecap="round"/>',
 flamme:'<path d="M43 115Q8 112 23 87Q25 106 47 97" fill="#d47945" stroke="#a45334" stroke-width="3"/><path d="M47 80L19 59L27 104L50 110M133 80L161 59L153 104L130 110" fill="#e5a168" stroke="#a45334" stroke-width="3"/><path d="M51 67L43 29L73 54M129 67L137 29L107 54" fill="#f2ce88" stroke="#a45334" stroke-width="3"/><ellipse cx="90" cy="96" rx="49" ry="47" fill="#e8975e" stroke="#a45334" stroke-width="3"/><ellipse cx="90" cy="115" rx="30" ry="25" fill="#f6d49c"/><circle cx="71" cy="84" r="6" fill="#553f38"/><circle cx="109" cy="84" r="6" fill="#553f38"/><ellipse cx="90" cy="101" rx="23" ry="13" fill="#f4bf83"/><circle cx="81" cy="98" r="2" fill="#9a5738"/><circle cx="99" cy="98" r="2" fill="#9a5738"/><path d="M83 106Q90 112 97 106" fill="none" stroke="#553f38" stroke-width="2.5"/><path d="M57 135L51 149H73M123 135L129 149H107" fill="#d47945" stroke="#a45334" stroke-width="3" stroke-linejoin="round"/>',
 pixel:'<path d="M90 48V26" stroke="#39768b" stroke-width="5"/><circle cx="90" cy="20" r="9" fill="#f0c66b" stroke="#39768b" stroke-width="3"/><rect x="42" y="48" width="96" height="91" rx="23" fill="#82b8ce" stroke="#39768b" stroke-width="3"/><rect x="51" y="61" width="78" height="47" rx="13" fill="#e4f4f5" stroke="#39768b" stroke-width="2"/><rect x="63" y="75" width="14" height="15" rx="5" fill="#31596b"/><rect x="103" y="75" width="14" height="15" rx="5" fill="#31596b"/><path d="M83 96Q90 101 97 96" fill="none" stroke="#31596b" stroke-width="2.5"/><rect x="21" y="81" width="21" height="37" rx="9" fill="#b5dbe5" stroke="#39768b" stroke-width="3"/><rect x="138" y="81" width="21" height="37" rx="9" fill="#b5dbe5" stroke="#39768b" stroke-width="3"/><rect x="53" y="136" width="27" height="14" rx="6" fill="#39768b"/><rect x="100" y="136" width="27" height="14" rx="6" fill="#39768b"/>'
 };
 return '<svg class="adventure-mascot" viewBox="0 0 180 165" role="img" aria-label="'+c.name+'" data-companion-figure="'+c.id+'" data-birk-accessory="'+safe+'"><ellipse cx="90" cy="151" rx="58" ry="9" fill="#40546a" opacity=".17"/><g class="birk-character">'+faces[c.id]+scarf+(safe==='leaf'?leaf:safe==='star'?star:'')+'</g></svg>';
}
export function characterLandscape(id){
 const c=figureFor(id);if(c.id==='birk')return forestArt();
 const shapes=c.id==='luna'?'<circle cx="247" cy="44" r="27" fill="#fff2cc"/><circle cx="258" cy="36" r="24" fill="#c9c6ee"/><g fill="#fff7df"><circle cx="44" cy="34" r="3"/><circle cx="95" cy="58" r="4"/><circle cx="188" cy="22" r="3"/></g>':
 c.id==='flamme'?'<circle cx="242" cy="61" r="37" fill="#ffdf8e"/><path d="M0 127L70 50L135 130L197 76L320 146" fill="#b97863"/>':
 '<g fill="#def6fa" stroke="#6da7c0" stroke-width="2"><path d="M35 127L55 49L77 127Z"/><path d="M248 139L272 42L298 139Z"/><path d="M195 126L210 75L227 126Z"/></g>';
 return '<svg class="companion-forest-art" viewBox="0 0 320 220" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><rect width="320" height="220" fill="'+c.sky+'"/>'+shapes+'<path d="M0 141Q75 93 151 139T320 123V220H0Z" fill="'+c.hill+'"/><path d="M0 187Q140 157 320 187V220H0Z" fill="'+c.surface+'"/><path d="M106 220Q161 175 219 220" fill="#f3dec0"/></svg>';
}
export function characterRoom(id){
 const c=figureFor(id);if(c.id==='birk')return roomArt();
 const decor=c.id==='luna'?'<circle cx="268" cy="55" r="17" fill="#fff3c8"/><path d="M231 52l4 9 9 4-9 4-4 9-4-9-9-4 9-4Z" fill="#fff3c8"/>':c.id==='flamme'?'<circle cx="268" cy="55" r="19" fill="#ffe5a3"/>':'<path d="M241 43L254 65L241 87L228 65Z" fill="#f6fbfd" stroke="#5899b7" stroke-width="2"/>';
 return roomArt().replaceAll('#e7eed7',c.surface).replaceAll('#dfeacb',c.surface).replaceAll('#bedce2',c.sky).replaceAll('#83b28a',c.hill).replace('<circle cx="268" cy="55" r="17" fill="#ffdfa1"/>',()=>decor);
}
