import {figureFor} from './companion-characters.mjs';
// Each object has a curated motif and material. Four home palettes and themed details.
// No remote images or input-derived SVG. Graphics are transparent vector layers.
const specs=Object.freeze({
 "2026-w49-a": [
  "lantern",
  "amber"
 ],
 "2026-w49-b": [
  "crystal",
  "aqua"
 ],
 "2026-w50-a": [
  "pillow",
  "ice"
 ],
 "2026-w50-b": [
  "globe",
  "ice"
 ],
 "2026-w51-a": [
  "wreath",
  "pine"
 ],
 "2026-w51-b": [
  "tree",
  "pine"
 ],
 "2026-w52-a": [
  "gift",
  "berry"
 ],
 "2026-w52-b": [
  "star",
  "amber"
 ],
 "2026-w53-a": [
  "lantern",
  "violet"
 ],
 "2026-w53-b": [
  "firework",
  "berry"
 ],
 "2027-w01-a": [
  "blanket",
  "ice"
 ],
 "2027-w01-b": [
  "crystal",
  "ice"
 ],
 "2027-w02-a": [
  "shelf",
  "wood"
 ],
 "2027-w02-b": [
  "book",
  "violet"
 ],
 "2027-w03-a": [
  "teddy",
  "wood"
 ],
 "2027-w03-b": [
  "toy",
  "berry"
 ],
 "2027-w04-a": [
  "plant",
  "ice"
 ],
 "2027-w04-b": [
  "tree",
  "ice"
 ],
 "2027-w05-a": [
  "lamp",
  "amber"
 ],
 "2027-w05-b": [
  "lamp",
  "aqua"
 ],
 "2027-w06-a": [
  "pillow",
  "berry"
 ],
 "2027-w06-b": [
  "heart",
  "berry"
 ],
 "2027-w07-a": [
  "snow",
  "ice"
 ],
 "2027-w07-b": [
  "snow",
  "violet"
 ],
 "2027-w08-a": [
  "chest",
  "wood"
 ],
 "2027-w08-b": [
  "gem",
  "amber"
 ],
 "2027-w09-a": [
  "seed",
  "pine"
 ],
 "2027-w09-b": [
  "flower",
  "berry"
 ],
 "2027-w10-a": [
  "plant",
  "wood"
 ],
 "2027-w10-b": [
  "tree",
  "pine"
 ],
 "2027-w11-a": [
  "bird",
  "amber"
 ],
 "2027-w11-b": [
  "music",
  "violet"
 ],
 "2027-w12-a": [
  "bunting",
  "berry"
 ],
 "2027-w12-b": [
  "crystal",
  "rainbow"
 ],
 "2027-w13-a": [
  "egg",
  "amber"
 ],
 "2027-w13-b": [
  "egg",
  "violet"
 ],
 "2027-w14-a": [
  "butterfly",
  "berry"
 ],
 "2027-w14-b": [
  "butterfly",
  "rainbow"
 ],
 "2027-w15-a": [
  "aquarium",
  "aqua"
 ],
 "2027-w15-b": [
  "aquarium",
  "violet"
 ],
 "2027-w16-a": [
  "lantern",
  "pine"
 ],
 "2027-w16-b": [
  "orb",
  "amber"
 ],
 "2027-w17-a": [
  "table",
  "wood"
 ],
 "2027-w17-b": [
  "table",
  "violet"
 ],
 "2027-w18-a": [
  "flag",
  "berry"
 ],
 "2027-w18-b": [
  "garland",
  "amber"
 ],
 "2027-w19-a": [
  "wreath",
  "berry"
 ],
 "2027-w19-b": [
  "portal",
  "pine"
 ],
 "2027-w20-a": [
  "bunting",
  "amber"
 ],
 "2027-w20-b": [
  "firework",
  "rainbow"
 ],
 "2027-w21-a": [
  "fountain",
  "aqua"
 ],
 "2027-w21-b": [
  "fountain",
  "violet"
 ],
 "2027-w22-a": [
  "pillow",
  "amber"
 ],
 "2027-w22-b": [
  "swing",
  "pine"
 ],
 "2027-w23-a": [
  "shell",
  "ice"
 ],
 "2027-w23-b": [
  "gem",
  "aqua"
 ],
 "2027-w24-a": [
  "sun",
  "amber"
 ],
 "2027-w24-b": [
  "crystal",
  "amber"
 ],
 "2027-w25-a": [
  "lantern",
  "berry"
 ],
 "2027-w25-b": [
  "chest",
  "aqua"
 ],
 "2027-w26-a": [
  "shell",
  "wood"
 ],
 "2027-w26-b": [
  "plant",
  "pine"
 ],
 "2027-w27-a": [
  "bag",
  "wood"
 ],
 "2027-w27-b": [
  "map",
  "violet"
 ],
 "2027-w28-a": [
  "butterfly",
  "amber"
 ],
 "2027-w28-b": [
  "flower",
  "pine"
 ],
 "2027-w29-a": [
  "boat",
  "wood"
 ],
 "2027-w29-b": [
  "bottle",
  "aqua"
 ],
 "2027-w30-a": [
  "gem",
  "wood"
 ],
 "2027-w30-b": [
  "fountain",
  "rainbow"
 ],
 "2027-w31-a": [
  "map",
  "ice"
 ],
 "2027-w31-b": [
  "planet",
  "violet"
 ],
 "2027-w32-a": [
  "frame",
  "wood"
 ],
 "2027-w32-b": [
  "book",
  "ice"
 ],
 "2027-w33-a": [
  "sign",
  "pine"
 ],
 "2027-w33-b": [
  "chest",
  "amber"
 ],
 "2027-w34-a": [
  "pencils",
  "berry"
 ],
 "2027-w34-b": [
  "desk",
  "wood"
 ],
 "2027-w35-a": [
  "book",
  "wood"
 ],
 "2027-w35-b": [
  "shelf",
  "violet"
 ],
 "2027-w36-a": [
  "world",
  "aqua"
 ],
 "2027-w36-b": [
  "world",
  "ice"
 ],
 "2027-w37-a": [
  "leaf",
  "wood"
 ],
 "2027-w37-b": [
  "tree",
  "wood"
 ],
 "2027-w38-a": [
  "mushroom",
  "berry"
 ],
 "2027-w38-b": [
  "mushroom",
  "violet"
 ],
 "2027-w39-a": [
  "acorn",
  "wood"
 ],
 "2027-w39-b": [
  "crystal",
  "pine"
 ],
 "2027-w40-a": [
  "pillow",
  "wood"
 ],
 "2027-w40-b": [
  "hearth",
  "amber"
 ],
 "2027-w41-a": [
  "lantern",
  "wood"
 ],
 "2027-w41-b": [
  "portal",
  "violet"
 ],
 "2027-w42-a": [
  "pumpkin",
  "amber"
 ],
 "2027-w42-b": [
  "pumpkin",
  "violet"
 ],
 "2027-w43-a": [
  "chest",
  "violet"
 ],
 "2027-w43-b": [
  "ghost",
  "ice"
 ],
 "2027-w44-a": [
  "star",
  "ice"
 ],
 "2027-w44-b": [
  "moon",
  "violet"
 ],
 "2027-w45-a": [
  "trophy",
  "wood"
 ],
 "2027-w45-b": [
  "trophy",
  "amber"
 ],
 "2027-w46-a": [
  "bunting",
  "amber"
 ],
 "2027-w46-b": [
  "crystal",
  "rainbow"
 ],
 "2027-w47-a": [
  "frame",
  "amber"
 ],
 "2027-w47-b": [
  "crown",
  "amber"
 ],
 "legacy-scarf": [
  "bunting",
  "pine"
 ],
 "legacy-leaf": [
  "leaf",
  "pine"
 ],
 "legacy-star": [
  "star",
  "amber"
 ]
});
const colors={
 amber:['#e9aa48','#ffe8a5','#96612e'],aqua:['#67b8bd','#d3f4e8','#3e7c83'],ice:['#a4c9e5','#eef8ff','#6a8ea9'],berry:['#d88386','#ffe0d5','#995d68'],pine:['#78a170','#dce8a9','#496e53'],wood:['#c49664','#f2d5a2','#815b43'],violet:['#a59ad2','#eee1fa','#6b5d9b'],rainbow:['#a5b4de','#ffdfa7','#776e9e']
};
const themes={birk:['#799b67','#d1b47c','#4b674b'],luna:['#a49ad1','#f4deb0','#615982'],flamme:['#d48a55','#ffd48a','#874c45'],pixel:['#72b9c7','#c5f4f1','#3e748e']};
const path=(d,f,s='none',w=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const rect=(x,y,w,h,r,f,s='none',sw=2)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const ell=(x,y,rx,ry,f,s='none',w=2)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'"/>';
const circle=(x,y,r,f,s='none',w=2)=>ell(x,y,r,r,f,s,w);
const star=(x,y,r,f,s='none')=>path('M'+x+' '+(y-r)+'l'+r*.26+' '+r*.72+' '+r*.74+' '+r*.28+' -'+r*.74+' '+r*.28+' -'+r*.26+' '+r*.72+' -'+r*.26+' -'+r*.72+' -'+r*.74+' -'+r*.28+' '+r*.74+' -'+r*.28+'Z',f,s,1.6);
const leaf=(x,y,f,s)=>path('M'+x+' '+y+'q-19 -20 12 -25q8 19 -12 25l8 -16',f,s,1.8);
const heart=(x,y,f,s)=>path('M'+x+' '+y+'c-40 -23 -16 -44 0 -27c16 -17 40 4 0 27Z',f,s,2);
function motif(k,c,h,d,t,shine){
 let s='';
 switch(k){
 case 'lantern':return path('M35 23V17Q48 4 61 17V23','none',d,4)+path('M27 29L37 20H59L69 29L64 77H32Z',t,d,3)+rect(37,33,22,36,6,h,d)+path('M48 36Q36 49 48 61Q60 49 48 36Z',c)+rect(28,75,40,7,3,d);
 case 'lamp':return ell(48,81,27,6,d)+path('M48 76V44','none',d,6)+path('M28 16H68L79 48H17Z',c,d,2.5)+path('M27 42H69','none',h,3)+ell(48,49,26,4,shine);
 case 'crystal':return path('M48 7L75 34L61 79L35 79L21 34Z',c,d,2.6)+path('M48 7L48 62L21 34ZM48 7L75 34L48 62Z',h,d,1.2)+path('M48 62L35 79L61 79Z',t)+ell(48,83,27,4,d)+star(77,18,7,shine);
 case 'gem':return path('M25 25L71 25L84 43L48 81L12 43Z',c,d,2.5)+path('M25 25L37 43H59L71 25M12 43H84M37 43L48 81L59 43','none',h,2.6)+star(68,18,6,shine);
 case 'pillow':return path('M18 27Q48 15 78 27L83 65Q48 81 13 65Z',c,d,2.6)+path('M24 32Q48 23 72 32M23 61Q48 70 73 61','none',h,2)+star(48,47,11,t);
 case 'blanket':return rect(17,22,62,51,7,c,d)+path('M20 36H76M20 47H76M20 58H76','none',h,3)+path('M25 73V82M35 73V82M45 73V82M55 73V82M65 73V82M75 73V82','none',d,2);
 case 'globe':return circle(48,41,30,h,d,2.5)+path('M20 54Q48 42 76 54L70 64L25 65Z',c)+path('M36 54L49 32L62 54Z',t,d,1.6)+star(35,26,3,shine)+star(61,36,4,shine)+rect(21,69,54,13,5,d)+rect(26,70,44,4,2,c);
 case 'wreath':{let o=ell(48,47,29,30,'none',d,8);for(let i=0;i<12;i++){const a=i*Math.PI/6;o+=ell(48+28*Math.cos(a),47+28*Math.sin(a),8,6,i%2?c:t,d,1);}return o+path('M48 68L27 61L28 79L48 72L68 79L69 61Z',h,d,2)+circle(48,70,5,shine,d);}
 case 'tree':return rect(43,65,10,16,2,d)+path('M48 10L25 39H36L18 61H78L60 39H71Z',c,d,2.5)+path('M48 22L35 35H60M34 52H62','none',h,2)+star(48,10,7,shine)+circle(35,51,4,t)+circle(60,43,4,t)+circle(53,57,4,shine);
 case 'gift':return rect(20,35,56,44,5,c,d)+rect(16,28,64,13,3,h,d)+rect(43,28,10,51,1,t)+path('M48 28Q15 14 28 10Q44 8 48 28Q81 14 68 10Q52 8 48 28Z',t,d,2);
 case 'star':return path('M48 8L59 34L87 37L65 55L72 83L48 67L24 83L31 55L9 37L37 34Z',c,d,2.5)+path('M48 8V48L9 37M48 48L72 83M48 48L87 37','none',h,2)+circle(48,48,7,t);
 case 'firework':return path('M48 73L48 42M48 42L25 21M48 42L68 14M48 42L83 44M48 42L15 45M48 42L65 67','none',d,2)+[ [25,21],[68,14],[83,44],[15,45],[65,67] ].map(([x,y],i)=>star(x,y,7,i%2?c:h)).join('')+circle(48,42,9,shine,d);
 case 'shelf':return rect(17,13,62,70,6,d)+rect(23,19,50,27,3,h)+rect(23,52,50,25,3,h)+[0,1,2,3].map(i=>rect(26+i*11,25-i%2*4,8,20+i%2*4,2,i%2?t:c,d,1)).join('')+rect(29,58,15,16,3,c)+rect(51,56,17,18,3,t);
 case 'book':return path('M14 22Q31 14 48 26Q65 14 82 22V70Q65 63 48 76Q31 63 14 70Z',h,d,3)+path('M48 27V75M22 32Q33 28 41 35M22 43Q33 39 41 46M55 35Q64 28 74 32M55 46Q64 39 74 43','none',t,2.5)+star(48,17,8,c,d);
 case 'teddy':return circle(29,26,11,c,d)+circle(67,26,11,c,d)+ell(48,63,22,24,c,d)+ell(48,38,26,24,c,d)+ell(48,49,14,10,h)+circle(38,35,3,d)+circle(58,35,3,d)+ell(48,44,4,3,d)+ell(27,77,12,8,t,d)+ell(69,77,12,8,t,d);
 case 'toy':return rect(27,37,42,36,12,c,d)+circle(48,29,20,h,d)+circle(41,27,4,d)+circle(55,27,4,d)+path('M41 35Q48 40 55 35','none',d,2)+rect(19,44,9,24,3,t,d)+rect(68,44,9,24,3,t,d)+rect(32,72,12,10,2,d)+rect(52,72,12,10,2,d);
 case 'plant':case 'flower':case 'seed':{let o=path('M31 56H65L59 81H37Z',c,d,2.5)+rect(28,52,40,8,3,h,d)+path('M48 52V22','none',d,3)+leaf(47,43,t,d)+path('M48 39Q19 40 22 23Q41 19 48 39Z',t,d,2);if(k==='flower')for(let i=0;i<6;i++){const a=i*Math.PI/3;o+=circle(48+10*Math.cos(a),19+10*Math.sin(a),7,c,d,1);}return o+circle(48,19,k==='seed'?7:5,shine,d,1);}
 case 'heart':return heart(48,78,c,d)+path('M30 39Q33 28 42 32','none',h,4)+star(54,48,11,h,d);
 case 'snow':{let o='';for(let i=0;i<6;i++)o+='<g transform="rotate('+i*60+' 48 47)">'+path('M48 47V10M39 18L48 28L57 18','none',c,6)+path('M48 47V10','none',h,2)+'</g>';return o+circle(48,47,9,t,d);}
 case 'chest':return rect(15,42,66,38,6,c,d,3)+path('M15 42Q15 17 38 17H58Q81 17 81 42Z',h,d,3)+rect(25,20,7,60,2,t)+rect(64,20,7,60,2,t)+rect(41,40,14,19,3,shine,d)+circle(48,48,3,d);
 case 'bird':return ell(48,60,27,22,c,d)+circle(58,35,20,h,d)+path('M74 36L86 42L74 47Z',t,d)+circle(64,31,3,d)+path('M23 55L9 40L15 68Z',t,d)+ell(41,58,13,10,t,d)+path('M40 79V85M55 79V85','none',d,3);
 case 'music':return rect(17,25,62,55,8,c,d,2.5)+rect(24,31,48,12,4,h,d)+ell(48,60,18,15,t,d)+circle(48,60,5,h)+path('M55 25V11L70 7V22M55 11L70 8','none',d,3);
 case 'bunting':case 'flag':case 'garland':return path('M10 24Q48 55 86 24','none',d,3)+[0,1,2,3,4].map(i=>k==='garland'?circle(15+i*16,31+Math.round(Math.sin(i*Math.PI/4)*13),7,i%2?c:h,d,1.5):path('M'+(12+i*15)+' '+(29+i%3*4)+'l14 4 -9 19Z',i%2?c:t,d,1.5)).join('')+star(48,74,10,h,d);
 case 'egg':return path('M48 9C32 9 17 38 17 58Q17 84 48 84Q79 84 79 58C79 38 64 9 48 9Z',c,d,2.5)+path('M19 50L29 42L40 50L50 42L61 50L76 42','none',h,5)+star(48,65,10,t,d);
 case 'butterfly':return path('M48 48Q9 2 9 30Q8 54 37 57Q12 78 35 80Q44 73 48 55Q52 73 61 80Q84 78 59 57Q88 54 87 30Q87 2 48 48Z',c,d,2.5)+ell(26,37,9,12,h)+ell(70,37,9,12,h)+ell(48,51,5,22,t,d)+path('M47 30Q34 14 30 20M49 30Q62 14 66 20','none',d,2);
 case 'aquarium':return rect(11,20,74,61,11,h,d,3)+path('M14 40Q35 34 48 40T82 40V78H14Z',c)+path('M31 58Q46 40 61 56L72 47V67L61 60Q46 73 31 58Z',t,d,1.8)+circle(40,55,2,d)+path('M20 78Q17 58 24 54M75 78Q77 60 70 54','none',d,3)+circle(60,33,4,'none',h);
 case 'orb':case 'moon':return ell(48,82,25,6,d)+path('M36 77L42 67H54L60 77Z',t,d)+circle(48,41,30,h,d,2.5)+(k==='moon'?path('M58 16A24 24 0 1 0 67 56A20 20 0 0 1 58 16Z',c):star(48,41,20,c))+star(67,25,6,shine);
 case 'table':case 'desk':return rect(12,33,72,12,5,c,d,2.5)+rect(21,44,9,36,2,d)+rect(66,44,9,36,2,d)+(k==='desk'?rect(35,45,26,22,4,t,d)+path('M40 55H55','none',h,2):path('M29 56H67','none',h,3))+ell(48,31,19,5,h,d);
 case 'portal':return ell(48,80,34,7,d)+path('M16 76V42Q16 8 48 8Q80 8 80 42V76H68V42Q68 20 48 20Q28 20 28 42V76Z',t,d,2.5)+path('M34 71V43Q34 27 48 27Q62 27 62 43V71Z',c)+path('M42 34Q65 51 42 67Q30 56 52 48','none',h,3)+star(48,14,6,shine);
 case 'fountain':return ell(48,77,37,10,d)+ell(48,72,35,12,c,d)+ell(48,69,28,7,h)+path('M48 65V35M30 42Q48 48 66 42M30 42Q30 27 48 18Q66 27 66 42','none',t,5)+path('M48 25Q21 25 17 55M48 25Q75 25 79 55','none',c,3)+circle(48,17,5,shine,d);
 case 'swing':return path('M18 82L30 17H66L78 82M30 17H66','none',d,5)+path('M37 20V63M59 20V63','none',t,3)+rect(31,61,34,9,4,c,d)+leaf(23,33,h,d);
 case 'shell':return path('M48 79Q12 63 11 43Q8 22 26 25Q30 8 48 20Q66 8 70 25Q88 22 85 43Q84 63 48 79Z',c,d,2.5)+[20,32,48,64,76].map(x=>path('M48 76Q'+x+' 52 '+x+' 29','none',h,2.8)).join('')+circle(48,67,9,shine,d);
 case 'sun':{let o=circle(48,48,24,c,d,2.5);for(let i=0;i<10;i++)o+='<g transform="rotate('+i*36+' 48 48)">'+path('M48 17L43 5H53Z',h,d,1.5)+'</g>';return o+circle(42,44,3,d)+circle(54,44,3,d)+path('M40 53Q48 62 56 53','none',d,2);}
 case 'bag':return rect(20,32,56,48,9,c,d,2.5)+path('M34 32V22Q48 9 62 22V32','none',d,5)+path('M20 46H76','none',h,4)+rect(42,42,12,14,3,t,d)+path('M29 57H67','none',h,3);
 case 'map':return path('M12 24L35 16L61 24L84 16V75L61 83L35 75L12 83Z',h,d,2.5)+path('M35 16V75M61 24V83','none',c,2)+path('M23 58Q33 30 50 50T74 38','none',t,3)+path('M64 42L74 32M64 32L74 42','none',d,3);
 case 'boat':return path('M11 62H85L72 79H24Z',c,d,2.5)+path('M48 13V62','none',d,4)+path('M45 16L20 55H45Z',h,d)+path('M51 23L77 55H51Z',t,d)+path('M10 86Q25 80 40 86T70 86T86 86','none',h,3);
 case 'bottle':return path('M38 11H58V29Q75 37 75 49V78Q75 84 68 84H28Q21 84 21 78V49Q21 37 38 29Z',h,d,2.5)+rect(34,8,28,12,3,t,d)+path('M25 65Q48 57 71 65V79H25Z',c)+path('M33 63H62L56 71H40Z',t,d)+path('M48 37V63M48 40L34 60H48M51 43L62 60H51','none',d,2);
 case 'planet':case 'world':return ell(48,83,22,5,d)+path('M48 80V69','none',d,3)+circle(48,42,29,c,d,2.5)+path('M28 23Q48 11 64 28L60 40L40 45L38 57L23 50Z',h)+path('M49 56L67 48L75 58L63 69Z',t)+(k==='planet'?ell(48,42,43,9,'none',h,3):path('M19 42H77M48 13Q27 42 48 71Q69 42 48 13','none',d,1.5));
 case 'frame':case 'sign':return rect(15,17,66,60,6,c,d,3)+rect(23,25,50,44,3,h,d,1.5)+(k==='frame'?path('M25 65L40 43L51 57L64 35L73 65Z',t,d,1.4):path('M32 39H64M32 48H64M37 57H59','none',d,3))+star(67,33,5,shine);
 case 'pencils':return path('M28 44H68L63 81H33Z',c,d,2.5)+[0,1,2].map(i=>'<g transform="rotate('+(-12+i*12)+' 48 58)">'+rect(32+i*12,19+i*3,8,33,2,i%2?t:h,d,1.5)+path('M'+(32+i*12)+' '+(19+i*3)+'l4 -10 4 10Z',shine,d,1.3)+'</g>').join('')+rect(26,42,44,8,3,t,d);
 case 'leaf':return leaf(47,76,c,d)+path('M47 76Q76 21 84 46Q80 70 47 76Z',t,d,2.5)+path('M47 76L31 29M47 76L75 51','none',h,3);
 case 'mushroom':return rect(39,43,18,39,7,h,d)+path('M12 48Q15 13 48 13Q81 13 84 48Q48 61 12 48Z',c,d,2.5)+circle(34,33,8,h)+circle(59,27,6,h)+circle(66,43,5,h)+ell(48,84,29,4,t);
 case 'acorn':return path('M26 35H70V49Q68 72 48 83Q28 72 26 49Z',c,d,2.5)+path('M20 38Q20 14 48 14Q76 14 76 38Z',t,d,2.5)+path('M48 14Q45 5 58 8M27 27L35 33M43 22L50 30M60 25L67 32','none',h,3);
 case 'hearth':return path('M15 79V45Q15 15 48 15Q81 15 81 45V79Z',t,d,3)+path('M28 73V45Q28 29 48 29Q68 29 68 45V73Z',d)+path('M48 37Q68 54 52 70Q30 77 34 55Q42 61 48 37Z',c,h,2)+rect(11,78,74,8,3,c,d);
 case 'pumpkin':return ell(48,57,35,27,c,d,2.5)+ell(48,57,21,27,c,d,2)+path('M48 30Q45 17 57 17','none',t,6)+path('M28 53L38 42L43 53Z M54 53L60 42L69 53Z M32 63Q48 75 64 63Z',h,d,1.5);
 case 'ghost':return path('M20 78V40Q20 12 48 12Q76 12 76 40V78L62 69L48 78L34 69Z',h,d,2.5)+ell(38,42,4,6,d)+ell(58,42,4,6,d)+ell(48,55,6,4,t)+star(79,22,8,c);
 case 'trophy':return rect(30,76,36,9,3,d)+path('M48 63V76M33 76H63','none',d,4)+path('M28 21H68V45Q68 64 48 64Q28 64 28 45Z',c,d,2.5)+path('M28 27H13Q13 49 29 49M68 27H83Q83 49 67 49','none',d,5)+star(48,42,12,h,t);
 case 'crown':return path('M13 30L32 45L48 14L64 45L83 30L74 72H22Z',c,d,2.5)+rect(22,67,52,10,3,h,d)+circle(48,42,8,t,d)+circle(31,57,5,shine,d)+circle(65,57,5,shine,d)+star(48,10,6,h);
 default:return circle(48,48,28,c,d);
 }
}
function signature(figure,t,h,d){
 if(figure==='birk')return leaf(78,78,t,d);
 if(figure==='luna')return path('M81 64A9 9 0 1 0 87 81A8 8 0 0 1 81 64Z',h,d,1.4);
 if(figure==='flamme')return path('M79 61Q94 76 81 84Q69 85 72 73Q76 77 79 61Z',h,d,1.4);
 return path('M80 65L89 75L80 85L71 75Z',t,d,1.5)+path('M80 70V80M75 75H85','none',h,1.5);
}
export function treasureArt(id,figure='birk'){
 const spec=specs[id];if(!spec)return '';
 const [k,palette]=spec,[c,h,d]=colors[palette],theme=figureFor(figure).id,[t,shine,edge]=themes[theme];
 const hash=[...id].reduce((v,x)=>((v*31+x.charCodeAt(0))>>>0),0);
 const magical=id.endsWith('-b')||id==='legacy-star';
 // Subtle edition-specific accents; the main silhouette identifies the actual object.
 const details=star(13+(hash%7),15+(hash%9),magical?5:3,shine)+
 (magical?star(76+hash%8,10+hash%10,5,h):'')+
 ell(48,89,30,4,'#283a3420')+signature(theme,t,shine,edge);
 return '<svg class="room-treasure-art" data-treasure-art="'+id+'" data-treasure-theme="'+theme+'" viewBox="0 0 96 96" aria-hidden="true" focusable="false"><g class="room-treasure-object">'+motif(k,c,h,d,t,shine)+'</g>'+details+'</svg>';
}
export const treasureArtIds=Object.freeze(Object.keys(specs));
