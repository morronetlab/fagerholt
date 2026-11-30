// One allowlisted, individually tuned idle loop per existing evolution illustration.
const clips=Object.freeze({
 "birk-01": {
  "seconds": 5.4,
  "particles": 0
 },
 "birk-02": {
  "seconds": 5.8,
  "particles": 0
 },
 "birk-03": {
  "seconds": 6.1,
  "particles": 1
 },
 "birk-04": {
  "seconds": 6.4,
  "particles": 1
 },
 "birk-05": {
  "seconds": 6.7,
  "particles": 1
 },
 "birk-06": {
  "seconds": 7,
  "particles": 1
 },
 "birk-07": {
  "seconds": 7.2,
  "particles": 2
 },
 "birk-08": {
  "seconds": 7.4,
  "particles": 2
 },
 "birk-09": {
  "seconds": 7.6,
  "particles": 2
 },
 "birk-10": {
  "seconds": 7.8,
  "particles": 2
 },
 "birk-11": {
  "seconds": 8,
  "particles": 3
 },
 "birk-12": {
  "seconds": 8.2,
  "particles": 3
 },
 "luna-01": {
  "seconds": 5.6,
  "particles": 0
 },
 "luna-02": {
  "seconds": 5.9,
  "particles": 0
 },
 "luna-03": {
  "seconds": 6.2,
  "particles": 1
 },
 "luna-04": {
  "seconds": 6.5,
  "particles": 1
 },
 "luna-05": {
  "seconds": 6.8,
  "particles": 1
 },
 "luna-06": {
  "seconds": 7.1,
  "particles": 1
 },
 "luna-07": {
  "seconds": 7.3,
  "particles": 2
 },
 "luna-08": {
  "seconds": 7.5,
  "particles": 2
 },
 "luna-09": {
  "seconds": 7.7,
  "particles": 2
 },
 "luna-10": {
  "seconds": 7.9,
  "particles": 2
 },
 "luna-11": {
  "seconds": 8.1,
  "particles": 3
 },
 "luna-12": {
  "seconds": 8.4,
  "particles": 3
 },
 "flamme-01": {
  "seconds": 5.2,
  "particles": 0
 },
 "flamme-02": {
  "seconds": 5.5,
  "particles": 0
 },
 "flamme-03": {
  "seconds": 5.8,
  "particles": 1
 },
 "flamme-04": {
  "seconds": 6.1,
  "particles": 1
 },
 "flamme-05": {
  "seconds": 6.4,
  "particles": 1
 },
 "flamme-06": {
  "seconds": 6.7,
  "particles": 1
 },
 "flamme-07": {
  "seconds": 7,
  "particles": 2
 },
 "flamme-08": {
  "seconds": 7.2,
  "particles": 2
 },
 "flamme-09": {
  "seconds": 7.4,
  "particles": 2
 },
 "flamme-10": {
  "seconds": 7.6,
  "particles": 2
 },
 "flamme-11": {
  "seconds": 7.8,
  "particles": 3
 },
 "flamme-12": {
  "seconds": 8,
  "particles": 3
 },
 "pixel-01": {
  "seconds": 5.3,
  "particles": 0
 },
 "pixel-02": {
  "seconds": 5.6,
  "particles": 0
 },
 "pixel-03": {
  "seconds": 5.9,
  "particles": 1
 },
 "pixel-04": {
  "seconds": 6.2,
  "particles": 1
 },
 "pixel-05": {
  "seconds": 6.5,
  "particles": 1
 },
 "pixel-06": {
  "seconds": 6.8,
  "particles": 1
 },
 "pixel-07": {
  "seconds": 7.1,
  "particles": 2
 },
 "pixel-08": {
  "seconds": 7.3,
  "particles": 2
 },
 "pixel-09": {
  "seconds": 7.5,
  "particles": 2
 },
 "pixel-10": {
  "seconds": 7.7,
  "particles": 2
 },
 "pixel-11": {
  "seconds": 7.9,
  "particles": 3
 },
 "pixel-12": {
  "seconds": 8.3,
  "particles": 3
 }
});
export const IDLE_CLIPS=Object.freeze(Object.keys(clips));
export function idleClip(figure,level){const id=figure+'-'+String(level).padStart(2,'0');return Object.hasOwn(clips,id)?id:null;}
const sparkle='<path d="M0 -5L1.5 -1.5L5 0L1.5 1.5L0 5L-1.5 1.5L-5 0L-1.5 -1.5Z" fill="#f6d67a" stroke="#a87932" stroke-width=".6"/>';
const leaf='<path d="M-4 3Q-6 -5 5 -5Q6 4 -4 3ZM-4 3L3 -3" fill="#9fca67" stroke="#4c8654" stroke-width=".8"/>';
const flame='<path d="M0 -6Q7 0 3 5Q-4 8 -5 2Q-6 -1 -2 -4Q-3 2 0 1Z" fill="#ffc563" stroke="#ca7340" stroke-width=".7"/>';
const energy='<path d="M0 -5L5 0L0 5L-5 0Z" fill="#a3f3ef" stroke="#278c98" stroke-width=".8"/>';
export function idleEffects(figure,level){
 const id=idleClip(figure,level);if(!id)return '';
 const count=clips[id].particles;if(!count)return '';
 const shape=figure==='birk'?leaf:figure==='flamme'?flame:figure==='pixel'?energy:sparkle;
 return '<g class="companion-idle-effects" aria-hidden="true" opacity="0">'+[[24,40],[156,53],[147,15]].slice(0,count).map(([x,y],i)=>'<g transform="translate('+x+' '+y+') scale('+(i===2?.72:1)+')">'+shape+'</g>').join('')+'</g>';
}
