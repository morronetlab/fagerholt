/** Convert PDF.js text geometry into Alpha 3's layout contract. This is a
 * deliberately conservative preview adapter, not a PyMuPDF-equivalence claim.
 * No synthetic tables, groups or weekday bands. */
import {createHash} from 'node:crypto';
export async function betaPdfLayout(bytes,{getDocument}={}){
 if(!getDocument)({getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs'));
 const digest=createHash('sha256').update(bytes).digest('hex');
 const job=getDocument({data:Uint8Array.from(bytes),useSystemFonts:true,disableFontFace:true,isEvalSupported:false});
 const doc=await job.promise;
 try{
  if(doc.numPages<1||doc.numPages>16)throw Error('v7_layout_page_limit');
  const pages=[];
  for(let n=1;n<=doc.numPages;n++){
   const page=await doc.getPage(n);
   try{
    const viewport=page.getViewport({scale:1}),{width,height}=viewport;
    const clamp=(v,max)=>Math.max(0,Math.min(v,max));
    const lines=[];
    for(const item of (await page.getTextContent()).items||[]){
     if(typeof item.str!=='string'||!item.str.trim()||!Array.isArray(item.transform))continue;
     const [a,b,c,d,x,y]=item.transform;
     if(![a,b,c,d,x,y,item.width,item.height].every(Number.isFinite))continue;
     const base=viewport.convertToViewportPoint(x,y),next=viewport.convertToViewportPoint(x+item.width*Math.sign(a||1),y+item.width*Math.sign(b)*Number(Math.abs(b)>Math.abs(a)));
     // Avoid claiming precise regional evidence for rotated/non-horizontal text.
     if(Math.abs(b)>0.01||Math.abs(c)>0.01||page.rotate%360!==0)continue;
     const x0=clamp(Math.min(base[0],next[0]),width),x1=clamp(Math.max(base[0],next[0]),width);
     const y0=clamp(base[1]-Math.abs(item.height),height),y1=clamp(base[1]+Math.abs(item.height)*0.2,height);
     if(x1<=x0||y1<=y0)continue;
     lines.push({id:'p'+n+'-t'+(lines.length+1),text:item.str.trim(),box:[x0,y0,x1,y1]});
    }
    pages.push({page:n,width,height,rotation:page.rotate||0,state:lines.length?'content':'uncertain',lines,blocks:[],tables:[],headings:[],weekdayBands:[],scopeCandidates:[]});
   }finally{page.cleanup();}
  }
  return {sha256:digest,pages,layoutEngine:'pdfjs-beta-text-v1',limitations:['no_table_geometry','no_rotated_text_regions','no_visual_blank_detection']};
 }finally{await job.destroy();}
}
