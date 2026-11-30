// Only individually reviewed exact-stage artwork. Never substitute a future evolution.
export const FRAME_CLIPS=Object.freeze(['birk-01','birk-12','flamme-02','flamme-12','luna-07','luna-12','pixel-03','pixel-12']);
export function frameMotionPath(clip){return FRAME_CLIPS.includes(clip)?'/barn/avatar-motion/'+clip+'.webp':null;}
export function syncFrameMotion(root,active){
 if(!root)return;
 for(const svg of root.querySelectorAll('svg[data-frame-clip]')){
  const img=svg.querySelector('img.companion-frame-image'),url=frameMotionPath(svg.dataset.frameClip);
  if(!img||!url)continue;
  if(!active){
   img.onload=null;img.onerror=null;img.removeAttribute('src');delete svg.dataset.framePlaying;continue;
  }
  if(img.getAttribute('src')===url)continue;
  img.onload=()=>{if(img.getAttribute('src')===url)svg.dataset.framePlaying='true';};
  img.onerror=()=>{delete svg.dataset.framePlaying;};
  img.setAttribute('src',url);
 }
}
