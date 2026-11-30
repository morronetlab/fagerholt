// This function is evaluated in the browser: no wall-clock sleeps or frame-rate assumptions.
// Compare the actual screen-space center, which is not inflated by rotation or scale.
export async function measureIdleLift(el){
 const anim=el.getAnimations().find(a=>a.animationName?.startsWith('companion-idle-'));
 if(!anim)throw Error('No active companion idle animation');
 anim.pause();await anim.ready;
 try{
  const duration=Number(anim.effect.getTiming().duration);
  if(!(duration>0&&duration<10000))throw Error('Invalid idle duration '+duration);
  const center=()=>{const b=el.getBoundingClientRect();return b.top+b.height/2;};
  anim.currentTime=0;const start=center();
  anim.currentTime=duration*.28;const peak=center();
  anim.currentTime=duration*.65;const rest=center();
  return {lift:start-peak,returnOffset:Math.abs(start-rest)};
 }finally{anim.play();}
}
