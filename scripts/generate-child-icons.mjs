/** Rasterize the Skoleuka S-and-dot mark for both installable PWAs.
 * The geometry and palette mirror public/brand/skoleuka-icon.svg.
 * Generated PNGs are build artifacts (npm pretest / Netlify build), not committed.
 * Keep writing /barn/icon-*.png for older installed child clients. */
import {deflateSync} from 'node:zlib';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const publicRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../public');
const crcTable=Array.from({length:256},(_,i)=>{
 let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;
 return c>>>0;
});
const crc=bytes=>{
 let n=0xffffffff;for(const b of bytes)n=crcTable[(n^b)&255]^(n>>>8);
 return (n^0xffffffff)>>>0;
};
const chunk=(type,bytes)=>{
 const name=Buffer.from(type),len=Buffer.alloc(4),sum=Buffer.alloc(4);
 len.writeUInt32BE(bytes.length);sum.writeUInt32BE(crc(Buffer.concat([name,bytes])));
 return Buffer.concat([len,name,bytes,sum]);
};
// Sample the same cubic centreline as the canonical SVG, with rounded ends.
const curves=[[[298,166],[267,132],[177,129],[163,177]],[[163,177],[140,249],[313,219],[302,303]],[[302,303],[295,362],[188,378],[149,327]]];
const points=curves.flatMap(c=>Array.from({length:65},(_,i)=>{const t=i/64,u=1-t;return [0,1].map(k=>u*u*u*c[0][k]+3*u*u*t*c[1][k]+3*u*t*t*c[2][k]+t*t*t*c[3][k]);}));
function onS(x,y){if(x<110||x>340||y<105||y>390)return false;for(let i=1;i<points.length;i++){const [a,b]=points[i-1],[c,d]=points[i],dx=c-a,dy=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));if((x-a-t*dx)**2+(y-b-t*dy)**2<=31.5**2)return true;}return false;}
export function skoleukaIconPng(n){
 if(![192,512].includes(n))throw Error('Unsupported icon size');
 const scan=Buffer.alloc(n*(n*4+1)),ratio=512/n;
 const colorAt=(x,y)=>{
  // Sample at the pixel centre in the same 512×512 coordinate system as the SVG.
  x=(x+.5)*ratio;y=(y+.5)*ratio;
  // Opaque background for maskable app icons; glyph within the safe zone.
  if((x-357)**2+(y-344)**2<=32**2)return [227,101,72,255];
  if(onS(x,y))return [255,248,239,255];
  return [32,88,73,255];
 };
 for(let y=0;y<n;y++){
  let offset=y*(n*4+1);scan[offset++]=0;
  for(let x=0;x<n;x++){
   const rgba=colorAt(x,y);
   for(const channel of rgba)scan[offset++]=channel;
  }
 }
 const ihdr=Buffer.alloc(13);
 ihdr.writeUInt32BE(n,0);ihdr.writeUInt32BE(n,4);
 ihdr[8]=8;ihdr[9]=6; // PNG RGBA, 8-bit channels
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),
  chunk('IDAT',deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
// Preserve the existing public helper for tests and older installer paths.
export const childIconPng=skoleukaIconPng;
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const brandDir=resolve(publicRoot,'brand'),legacyDir=resolve(publicRoot,'barn');
 mkdirSync(brandDir,{recursive:true});mkdirSync(legacyDir,{recursive:true});
 for(const n of [192,512]){
  const bytes=skoleukaIconPng(n);
  writeFileSync(resolve(brandDir,'skoleuka-'+n+'.png'),bytes);
  writeFileSync(resolve(brandDir,'skoleuka-v5-'+n+'.png'),bytes);
  writeFileSync(resolve(legacyDir,'icon-'+n+'.png'),bytes);
 }
}
