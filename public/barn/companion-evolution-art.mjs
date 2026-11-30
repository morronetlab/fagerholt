import {figureFor} from './companion-characters.mjs';
// Original vector adaptations. No concept sheets or future-level previews in the UI.
const palettes={birk:['#9c653a','#eec392','#286c4a','#164634','#b6dc65'],luna:['#a398ce','#fff0d7','#62518d','#493968','#f5da91'],flamme:['#e87943','#ffd29a','#a73945','#8e4032','#ffcc62'],pixel:['#b4dae2','#eef8fa','#198b91','#2c5d72','#70e9e1']};
const path=(d,fill,stroke='none',w=2)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>';
const ellipse=(x,y,rx,ry,fill,stroke='none',w=2)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const circle=(x,y,r,fill,stroke='none',w=2)=>ellipse(x,y,r,r,fill,stroke,w);
const rect=(x,y,w,h,rx,fill,stroke='none',sw=2)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const sparkle=(x,y,r,fill)=>path('M'+x+' '+(y-r)+'L'+(x+r*.28)+' '+(y-r*.28)+'L'+(x+r)+' '+y+'L'+(x+r*.28)+' '+(y+r*.28)+'L'+x+' '+(y+r)+'L'+(x-r*.28)+' '+(y+r*.28)+'L'+(x-r)+' '+y+'L'+(x-r*.28)+' '+(y-r*.28)+'Z',fill);
const eye=(x,y,r)=>circle(x,y,r,'#30293a')+circle(x-r*.28,y-r*.32,r*.32,'#fff')+circle(x+r*.35,y+r*.37,r*.13,'#fff');
const emblem=(id,x,y,size,color)=>'<g transform="translate('+x+' '+y+') scale('+size/20+')">'+(id==='birk'?path('M-9 7Q-15 -11 10 -10Q11 6 -9 7M-8 7L5 -5',color,'#f7e8ac',1.3):id==='luna'?path('M6 -10A12 12 0 1 0 9 8A10 10 0 0 1 6 -10Z',color):id==='flamme'?path('M0 -12Q12 -4 8 3Q15 -1 10 9Q0 18 -8 8Q-13 0 -5 -7Q-6 2 0 1Z',color):path('M0 -12L10 -2L0 12L-10 -2Z',color,'#ecffff',1.2))+'</g>';
export function evolvedCharacterArt(id,accessory='scarf',requestedLevel=1,presentation='scene'){
 const c=figureFor(id),n=Number.isInteger(requestedLevel)?Math.min(12,Math.max(1,requestedLevel)):1,[body,cream,accent,stroke,magic]=palettes[c.id];
 const safe=['scarf','leaf','star'].includes(accessory)?accessory:'scarf',sticky=presentation==='sticky';
 const size=.64+(n-1)*.032,offset=151*(1-size),x=90*(1-size),cy=81-n*1.7,rx=41-n*.45,ry=35-n*.37,e=8-n*.22,h=25+n*2.4,y=139-h;
 let art='';
 if(n>=11)art+=path('M16 119Q-3 142 25 157Q91 184 166 145Q192 125 162 108','none',magic,3);
 if(n===12)art+=ellipse(90,67,68,57,'none',magic,3)+sparkle(16,48,7,magic)+sparkle(164,45,9,magic)+sparkle(23,95,5,magic)+sparkle(157,99,5,magic);
 if(n>=9)art+=path('M70 90Q29 113 13 153Q53 175 93 151Q132 177 168 151Q144 112 110 90Z',accent,stroke,3)+path('M18 151Q52 164 91 144Q127 165 162 151','none','#f7d580',n>=11?4:2);
 if(n>=3)art+=rect(39,100,29,46,10,'#986341',stroke)+rect(43,106,18,21,5,'#d1a16c');
 if(n>=5)art+=rect(41,88,31,14,6,'#e0b978',stroke)+circle(44,95,6,'#f1d39b',stroke);
 if(c.id==='luna'||c.id==='flamme'){
  const w=18+n*1.9,top=94-n*3;
  if(c.id==='luna'||n>=2)art+=path('M54 92Q'+(54-w)+' '+top+' '+(54-w-9)+' '+(top+5)+'Q'+(50-w)+' 123 57 135Z M126 92Q'+(126+w)+' '+top+' '+(126+w+9)+' '+(top+5)+'Q'+(130+w)+' 123 123 135Z',c.id==='luna'?body:'#f4b05e',stroke);
  if(n>=4)art+=path('M52 108L'+(57-w)+' '+(top+14)+'M128 108L'+(123+w)+' '+(top+14),'none',accent,3);
  if(n>=8)art+=path('M46 119L'+(50-w)+' '+(top+26)+'M134 119L'+(130+w)+' '+(top+26),'none',magic,3);
 }
 if(c.id==='pixel'&&n>=8)art+=path('M48 100L18 58L12 103L35 140Z M132 100L162 58L168 103L145 140Z',magic,stroke)+path('M18 58L35 140M162 58L145 140','none','#e6ffff',2);
 if(c.id==='birk'&&n>=10)art+=path('M48 99Q11 72 7 113Q28 138 52 121M132 99Q169 72 173 113Q152 138 128 121',magic,stroke);
 if(c.id==='pixel'){
  if(n===1)art+=ellipse(90,120,41,29,cream,stroke,3)+circle(62,143,8,stroke)+circle(118,143,8,stroke);
  else art+=rect(61,y,58,h,12,cream,stroke,3)+rect(72,y+8,36,24,6,accent,stroke)+emblem(c.id,90,y+20,10,magic)+rect(39,y+8,20,Math.max(19,h-10),9,body,stroke)+rect(121,y+8,20,Math.max(19,h-10),9,body,stroke)+rect(61,132,23,18,6,stroke)+rect(96,132,23,18,6,stroke);
  if(n>=7)art+=path('M60 133L81 130L78 145H58Z M99 130L120 133L122 145H102Z',magic,stroke);
  const hy=cy-31;
  art+=path('M90 '+hy+'V'+(hy-15),'none',stroke,4)+circle(90,hy-15,7,magic,stroke)+rect(44,hy,92,63,23,cream,stroke,3)+rect(54,hy+8,72,42,13,'#193b50',stroke)+circle(44,cy,10,accent,stroke)+circle(136,cy,10,accent,stroke)+circle(44,cy,5,magic)+circle(136,cy,5,magic)+ellipse(74,cy-3,6,9,magic)+ellipse(106,cy-3,6,9,magic)+path('M83 '+(cy+12)+'Q90 '+(cy+19)+' 97 '+(cy+12),'none','#fff',2.5);
  if(n>=4)art+=ellipse(76,hy+4,12,7,accent,stroke)+ellipse(104,hy+4,12,7,accent,stroke)+path('M68 '+(hy+2)+'L80 '+hy+'M96 '+(hy+2)+'L108 '+hy,'none',magic,2);
  if(n>=11)art+=path('M57 '+(hy+48)+'H123','none',magic,3);
 }else{
  if(c.id==='flamme')art+=path('M58 126Q19 148 13 112Q20 126 34 117L65 109Z',body,stroke);
  art+=ellipse(90,y+h/2,34+(n>8?5:0),h/2,body,stroke,3);
  if(c.id==='birk')art+=path('M57 '+y+'Q90 '+(y-9)+' 123 '+y+'L124 135Q90 145 56 135Z',accent,stroke)+path('M90 '+y+'V132','none','#a6d69b',2);
  else art+=ellipse(90,y+h*.6,22,h*.34,cream);
  art+=ellipse(69,143,13,7,body,stroke)+ellipse(111,143,13,7,body,stroke);
  if(c.id!=='luna')art+=ellipse(53,y+14,9,18,body,stroke)+ellipse(127,y+14,9,18,body,stroke);
  if(n>=6)art+=emblem(c.id,90,118,10,magic);
  if(n>=8)art+=path('M59 132Q90 139 121 132','none',stroke,6)+rect(84,131,12,8,2,magic,stroke);
  if(c.id==='birk')art+=circle(55,cy-20,13,body,stroke)+circle(125,cy-20,13,body,stroke)+circle(55,cy-20,7,cream)+circle(125,cy-20,7,cream);
  else art+=path('M54 '+(cy-10)+'L46 '+(cy-39)+'L72 '+(cy-29)+'M126 '+(cy-10)+'L134 '+(cy-39)+'L108 '+(cy-29),c.id==='luna'?body:magic,stroke,3);
  art+=ellipse(90,cy,rx,ry,body,stroke,3);
  if(c.id==='luna')art+=ellipse(73,cy+1,19,23,cream)+ellipse(107,cy+1,19,23,cream);
  else art+=ellipse(90,cy+13,29,18,cream);
  art+=eye(73,cy-2,e)+eye(107,cy-2,e);
  if(c.id==='luna')art+=path('M84 '+(cy+9)+'H96L90 '+(cy+19)+'Z','#d4a04c',stroke,1);
  else art+=ellipse(90,cy+8,7,4,stroke)+path('M82 '+(cy+15)+'Q90 '+(cy+23)+' 98 '+(cy+15),'none',stroke,2.5)+ellipse(64,cy+11,6,3,'#e7a493')+ellipse(116,cy+11,6,3,'#e7a493');
  if(c.id==='birk'&&n>=2)art+=path('M50 '+(cy-22)+'Q53 '+(cy-48)+' 90 '+(cy-47)+'Q129 '+(cy-45)+' 135 '+(cy-19)+'Q91 '+(cy-28)+' 50 '+(cy-22)+'Z',accent,stroke,3)+emblem(c.id,90,cy-35,9,magic);
  if(c.id==='luna'&&n>=7)art+=path('M45 '+(cy-23)+'Q70 '+(cy-30)+' 84 '+(cy-55)+'Q96 '+(cy-33)+' 131 '+(cy-24)+'Q145 '+(cy-15)+' 120 '+(cy-17)+'H54Q35 '+(cy-16)+' 45 '+(cy-23),accent,stroke,2)+emblem(c.id,86,cy-34,9,magic);
  if(c.id==='flamme'&&n>=4)art+=path('M74 '+(cy-30)+'L82 '+(cy-44)+'L91 '+(cy-32)+'L103 '+(cy-43)+'L110 '+(cy-29),accent,stroke);
  if(c.id==='flamme'&&n>=7)art+=ellipse(73,cy-27,11,7,'#624957',magic,2)+ellipse(107,cy-27,11,7,'#624957',magic,2);
 }
 if(c.id==='luna'&&n===1)art+=path('M49 116L60 107L73 119L89 108L103 120L117 108L131 116Q130 151 90 152Q50 152 49 116Z','#fff1d9',stroke)+circle(68,135,5,body)+circle(111,139,5,body);
 if(n===4)art+=sparkle(148,52,6,magic);
 if(n===7)art+=rect(128,112,31,23,4,'#f2deaa',stroke)+path('M133 127L142 117L154 128','none',accent,2);
 if(n===8)art+=emblem(c.id,151,89,12,magic);
 if(n===10)art+=rect(126,107,28,34,4,accent,stroke)+emblem(c.id,140,123,8,magic);
 if(n>=11)art+=sparkle(151,70,8,magic)+sparkle(30,71,6,magic);
 if(n===12)art+=emblem(c.id,90,Math.max(8,cy-49),11,magic);
 if(safe==='scarf')art+=path('M61 101Q90 109 119 101L116 112Q90 120 64 112Z','#e6ad55','#aa7636')+path('M109 112L118 129L128 124L117 110Z','#f4c778','#aa7636');
 if(safe==='leaf')art+=path('M86 101Q68 86 69 99Q74 109 86 101Q105 85 108 98Q103 108 86 101','#6da456','#326446');
 if(safe==='star')art+=sparkle(90,106,10,'#f9d778');
 return '<svg class="adventure-mascot" viewBox="0 0 180 165" role="img" aria-label="'+c.name+', nivå '+n+'" data-companion-figure="'+c.id+'" data-companion-level="'+n+'" data-birk-accessory="'+safe+'">'+(sticky?'':ellipse(90,152,36+2*n,7,'#40546a').replace('/>',' opacity=".14"/>'))+'<g class="birk-character"><g class="companion-art-body"'+(sticky?'':' transform="translate('+x+' '+offset+') scale('+size+')"')+'>'+art+'</g></g></svg>';
}

/** Fit the actual unanimated character silhouette, not the scene's growth canvas.
 * The extra padding accommodates outlines and leaves a small margin.
 */
export function fitStickyCharacter(svg){
 const body=svg?.querySelector('.companion-art-body');
 if(!body)return;
 try{
  const b=body.getBBox();if(!(b.width>0&&b.height>0))return;
  const pad=5,side=Math.max(b.width,b.height)+2*pad;
  svg.setAttribute('viewBox',[(b.x+b.width/2-side/2),(b.y+b.height/2-side/2),side,side].join(' '));
 }catch{/* SVG stays on its unscaled fallback canvas. */}
}
