// Each exact evolution has an individual transparent animated WebP. Never substitute another stage.
export const FRAME_CLIPS=Object.freeze(['birk','luna','flamme','pixel'].flatMap(figure=>Array.from({length:12},(_,i)=>figure+'-'+String(i+1).padStart(2,'0'))));
// Move existing clients away from the former 24-hour cache URL. Future updates revalidate via Netlify and the service worker.
export function frameMotionPath(clip){return FRAME_CLIPS.includes(clip)?'/barn/avatar-motion/'+clip+'.webp?v=20261202':null;}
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
