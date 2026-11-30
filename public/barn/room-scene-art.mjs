import {figureFor} from './companion-characters.mjs';
// Each scene has its own architecture, materials, lighting and six curated placement slots.
// Coordinates are in a shared 480x300 viewBox; decor remains separate from avatar art.
const slots=Object.freeze({
 "birk": {
  "light": [
   105,
   62
  ],
  "wall": [
   383,
   67
  ],
  "plant": [
   85,
   233
  ],
  "furniture": [
   389,
   240
  ],
  "treasure": [
   122,
   121
  ],
  "display": [
   383,
   141
  ]
 },
 "luna": {
  "light": [
   105,
   62
  ],
  "wall": [
   387,
   70
  ],
  "plant": [
   84,
   234
  ],
  "furniture": [
   390,
   239
  ],
  "treasure": [
   120,
   120
  ],
  "display": [
   384,
   142
  ]
 },
 "flamme": {
  "light": [
   91,
   60
  ],
  "wall": [
   383,
   71
  ],
  "plant": [
   89,
   234
  ],
  "furniture": [
   391,
   240
  ],
  "treasure": [
   116,
   127
  ],
  "display": [
   386,
   113
  ]
 },
 "pixel": {
  "light": [
   99,
   63
  ],
  "wall": [
   387,
   69
  ],
  "plant": [
   86,
   236
  ],
  "furniture": [
   388,
   240
  ],
  "treasure": [
   114,
   141
  ],
  "display": [
   384,
   141
  ]
 }
});
export const roomSlots=id=>Object.entries(slots[figureFor(id).id]).map(([slot,[x,y]])=>({slot,x,y}));
const path=(d,fill,stroke='none',w=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const rect=(x,y,w,h,r,fill,stroke='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const ell=(x,y,rx,ry,fill,stroke='none',w=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const star=(x,y,r,color)=>path('M'+x+' '+(y-r)+'l'+r*.24+' '+r*.76+' '+r*.76+' '+r*.24+' -'+r*.76+' '+r*.24+' -'+r*.24+' '+r*.76+' -'+r*.24+' -'+r*.76+' -'+r*.76+' -'+r*.24+' '+r*.76+' -'+r*.24+'Z',color);
const gradient=(id,colors,kind='linear')=>'<'+kind+'Gradient id="'+id+'" '+(kind==='linear'?'x1="0" y1="0" x2="0" y2="1"':'')+'>'+colors.map(([p,c])=>'<stop offset="'+p+'%" stop-color="'+c+'"/>').join('')+'</'+kind+'Gradient>';
const g=id=>'url(#'+id+')';
const scene=(id,defs,body)=>'<svg class="companion-room-art" data-room-theme="'+id+'" viewBox="0 0 480 300" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><defs>'+defs+'</defs>'+body+'</svg>';
function birk(){
 const defs=gradient('b-wall',[[0,'#63472f'],[48,'#a77a4d'],[100,'#d4ad73']])+gradient('b-window',[[0,'#91b5a1'],[100,'#d9ecc0']])+gradient('b-floor',[[0,'#866343'],[100,'#bc9262']]);
 let s=rect(0,0,480,300,0,g('b-wall'))+path('M0 0Q90 42 103 121L83 215L0 243Z','#765338')+path('M480 0Q386 45 378 119L396 220L480 242Z','#785334');
 s+=path('M0 38Q93 63 48 207M32 0Q120 85 77 173M480 36Q388 67 428 207M447 0Q358 86 403 179','none','#513b2d',5);
 s+=path('M108 206V85Q116 12 240 13Q365 13 372 85V206Z','#714d31','#563c2a',5)+path('M124 203V89Q130 29 240 28Q350 29 356 89V203Z','#b9925f','#e2bd88',3);
 s+=ell(240,98,71,65,'#705235')+ell(240,98,63,57,g('b-window'))+ell(264,67,13,13,'#fff1ac');
 for(const [x,y,h] of [[204,124,39],[221,137,54],[285,127,50],[270,146,37]])s+=path('M'+x+' '+(y-h)+'l-16 '+h+'h32Z','#709978');
 s+=path('M177 99H303M240 41V155','none','#d5b27b',5)+path('M160 163H319','none','#795538',8);
 s+=path('M0 209Q240 194 480 209V300H0Z',g('b-floor'));
 for(let i=0;i<5;i++)s+=path('M0 '+(218+i*20)+'H480','none','#9a704b',1.6);
 s+=ell(240,251,95,31,'#5c7545')+ell(240,247,85,25,'#9cbf69')+ell(240,246,70,17,'#bdd58a');
 s+=path('M22 166Q82 132 140 167L140 180Q80 167 22 183Z','#986640','#5e402a',3)+path('M340 165Q397 130 458 166L458 181Q396 167 340 182Z','#986640','#5e402a',3);
 s+=path('M5 18Q45 4 92 29M388 28Q441 4 479 18','none','#64874e',7);
 for(let i=0;i<7;i++){s+=ell(17+i*12,18+i%2*10,9,5,'#7ba35e');s+=ell(392+i*12,19+i%2*10,9,5,'#91b76c');}
 return scene('birk',defs,s);
}
function luna(){
 const defs=gradient('l-sky',[[0,'#34385c'],[62,'#747fae'],[100,'#c1b2d1']])+gradient('l-floor',[[0,'#8d7464'],[100,'#c7a88b']])+gradient('l-nest',[[0,'#ddba88'],[100,'#927052']]);
 let s=rect(0,0,480,300,0,g('l-sky'))+ell(282,48,35,35,'#f9edc5')+ell(298,37,34,34,'#42476f');
 for(const [x,y,r] of [[61,35,3],[123,52,4],[183,22,3],[231,79,2],[361,39,5],[410,74,3],[326,100,3],[96,101,3]])s+=star(x,y,r,'#fff0c6');
 s+=path('M0 149Q64 89 142 156T300 140T480 144V214H0Z','#858eb4')+path('M0 176Q79 121 163 184T320 171T480 161V223H0Z','#626d91');
 s+=path('M0 0Q35 15 50 81L42 199L0 241Z','#59483e')+path('M480 0Q446 15 429 81L438 199L480 241Z','#59483e');
 s+=path('M0 30Q100 46 134 12M480 30Q384 46 350 12','none','#7b6654',12);
 for(let i=0;i<6;i++){s+=ell(24+i*14,28+i%2*9,10,6,'#8c9e83');s+=ell(380+i*14,29+i%2*9,10,6,'#8c9e83');}
 s+=path('M0 211Q240 192 480 211V300H0Z',g('l-floor'))+path('M0 225Q240 211 480 225M0 249Q240 238 480 249M0 278Q240 266 480 278','none','#a28a78',2);
 s+=path('M26 158Q86 139 136 155L132 170H30Z','#806c5d','#4e4651',3)+path('M344 156Q399 139 454 158L449 173H349Z','#806c5d','#4e4651',3);
 s+=ell(240,245,112,39,'#644d45')+ell(240,238,112,35,g('l-nest'))+ell(240,228,88,24,'#e1cba9')+ell(240,228,76,17,'#bdb1dd');
 for(let i=0;i<15;i++){const x=133+i*15;s+=path('M'+x+' '+(238+i%3*3)+'Q240 '+(274-i%4*3)+' '+(347-i*13)+' '+(238+i%2*8),'none',i%2?'#a27b56':'#e2bb83',3);}
 s+=ell(240,224,67,15,'#d9ccec')+path('M15 205Q82 179 132 204M348 204Q398 178 465 205','none','#9b8162',7);
 return scene('luna',defs,s);
}
function flamme(){
 const defs=gradient('f-cave',[[0,'#514251'],[48,'#80605b'],[100,'#bd8862']])+gradient('f-floor',[[0,'#815c56'],[100,'#b5876a']])+gradient('f-glow',[[0,'#ffdc92'],[100,'#e17d4d']]);
 let s=rect(0,0,480,300,0,g('f-cave'))+path('M0 0H480V90L433 53L410 89L362 33L323 68L272 28L230 78L183 29L135 75L89 32L44 85L0 57Z','#483c4c');
 s+=path('M0 42L64 92L43 163L83 212L0 240Z','#644c51')+path('M480 42L416 92L437 163L397 212L480 240Z','#644c51');
 s+=path('M144 202V112Q157 56 240 51Q322 56 336 112V202Z','#4f3e46','#b38167',6)+path('M157 202V117Q175 74 240 70Q307 74 323 117V202Z',g('f-glow'));
 s+=path('M157 158L197 111L232 156L273 101L323 151V202H157Z','#d49a74')+path('M157 185L204 158L251 179L291 150L323 181V202H157Z','#ad725e');
 s+=path('M26 165L55 146L115 151L140 166L126 181H38Z','#aa7b68','#63484c',3)+path('M340 166L367 151L426 147L454 165L441 181H354Z','#aa7b68','#63484c',3);
 s+=path('M0 213L88 201L171 210L250 201L332 210L413 201L480 213V300H0Z',g('f-floor'));
 for(const [x,y] of [[25,250],[105,276],[380,265],[455,241]])s+=path('M'+x+' '+y+'l25 -8 24 11 -19 14 -27 -5Z','#c49b80','#99715f',1);
 s+=ell(240,249,91,29,'#644b50')+path('M154 242L170 219L219 212L275 214L312 229L329 246L301 265L179 265Z','#a68779','#735c5b',3)+ell(240,239,62,16,'#cbb2a1');
 s+=path('M13 208L26 180L40 205L52 188L67 218H9Z','#b98f81','#6e565a',2)+path('M416 217L435 189L446 208L458 177L471 216Z','#b98f81','#6e565a',2);
 return scene('flamme',defs,s);
}
function pixel(){
 const defs=gradient('p-wall',[[0,'#344d65'],[70,'#6c8ea3'],[100,'#9fbfc8']])+gradient('p-window',[[0,'#1c304f'],[100,'#42678a']])+gradient('p-floor',[[0,'#56758a'],[100,'#9bbac6']]);
 let s=rect(0,0,480,300,0,g('p-wall'))+path('M0 0H480L432 48H48Z','#29465c')+path('M0 0L48 48V205L0 242Z','#4c7085')+path('M480 0L432 48V205L480 242Z','#4c7085');
 s+=rect(127,39,226,142,20,'#213e55','#9dcbd3',5)+rect(137,49,206,122,13,g('p-window'));
 for(const [x,y,r] of [[151,64,2],[175,85,3],[205,61,2],[257,72,2],[312,59,4],[329,111,2],[180,148,2]])s+=star(x,y,r,'#d6f4f9');
 s+=ell(263,120,35,35,'#72bdc7')+path('M224 125Q263 102 302 118Q283 128 265 133Q244 132 224 125Z','#a0dce0')+ell(264,121,46,9,'none','#c3e7ed',2);
 s+=path('M146 100H334M240 50V170','none','#45657c',2)+rect(122,178,236,9,4,'#aacbd2');
 s+=rect(26,45,79,137,13,'#446c83','#a9c8d0',3)+rect(375,45,79,137,13,'#446c83','#a9c8d0',3);
 for(const x of [38,387]){s+=rect(x,59,55,43,7,'#2a4a61')+rect(x+5,64,45,5,2,'#74c9c9')+rect(x+5,75,32,4,2,'#8fbec7')+rect(x,135,55,12,4,'#26495e')+rect(x+4,139,47,4,2,'#97e1d6');}
 s+=path('M0 211L48 196H432L480 211V300H0Z',g('p-floor'));
 s+=path('M0 230H480M0 263H480M80 211L41 300M160 204L135 300M320 204L345 300M400 211L439 300','none','#68899a',2);
 s+=ell(240,249,93,31,'#355b70')+ell(240,245,82,23,'#c5dce0','#76d6cc',4)+ell(240,245,62,16,'#87bbc3')+path('M205 245H275M240 230V260','none','#d9fcf7',2);
 s+=rect(21,181,113,10,4,'#a3c7cf','#375e74',2)+rect(346,181,113,10,4,'#a3c7cf','#375e74',2);
 return scene('pixel',defs,s);
}

export function roomSeason(date=new Date()){
 const month=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',month:'numeric'}).format(date));
 return month===12||month<=2?'winter':month<=5?'spring':month<=8?'summer':'autumn';
}
export function roomAtmosphere(id,season){
 const colors={winter:'#e8f5ff',spring:'#d5f5aa',summer:'#ffe7a1',autumn:'#ffc28a'};
 const tint=colors[season]||colors.summer;
 const motifs={birk:[[42,52],[120,35],[204,75],[310,54],[438,100]],luna:[[68,40],[154,72],[280,28],[370,46],[427,105]],flamme:[[37,125],[104,87],[191,49],[316,82],[447,119]],pixel:[[150,65],[199,85],[272,63],[320,115],[406,66]]};
 const hues={birk:tint,luna:'#fff2d0',flamme:'#ffbb75',pixel:'#a9f6ff'};
 const points=motifs[id]||motifs.birk;
 return '<g class="room-atmosphere" data-room-season="'+season+'" pointer-events="none">'+
 '<ellipse class="room-ambient-light" cx="240" cy="115" rx="105" ry="83" fill="'+tint+'" opacity=".09"/>'+
 points.map(([x,y],i)=>'<g class="room-ambient-particle room-particle-'+i+'">'+(id==='luna'||id==='pixel'?star(x,y,2+i%3,hues[id]):ell(x,y,2+i%2,2+i%2,hues[id]||tint))+'</g>').join('')+
 (id==='birk'?path('M10 198Q50 185 85 201M398 199Q430 185 470 199','none',tint,3):id==='flamme'?path('M18 232L42 224L63 233M417 233L441 225L463 233','none','#ffbd83',3):id==='pixel'?rect(41,84,39,3,1,'#b6fff2')+rect(390,84,39,3,1,'#b6fff2'): '')+'</g>';
}
export function roomAssetPath(id,mobile=false){return '/barn/room-assets/room-'+figureFor(id).id+(mobile?'-mobile':'')+'.webp';}
export function magicalRoomArt(id,date=new Date()){
 const theme=figureFor(id).id;
 const fallback={birk,luna,flamme,pixel}[theme]();
 const picture='<picture class="room-background" aria-hidden="true"><source media="(max-width: 650px)" srcset="'+roomAssetPath(theme,true)+'"><img src="'+roomAssetPath(theme)+'" alt="" width="1536" height="960" decoding="async"></picture>';
 const atmosphere='<svg class="room-atmosphere-layer" viewBox="0 0 480 300" aria-hidden="true" focusable="false">'+roomAtmosphere(theme,roomSeason(date))+'</svg>';
 return fallback+picture+atmosphere;
}
