/** Transient feedback only: no storage, network requests, or XP calculation. */
const messages=Object.freeze({
 homework:{text:'Lekse gjort!',symbol:'✦'},
 packing:{text:'Pakket og klart!',symbol:'✓'},
 level:{text:'Nytt nivå!',symbol:'★'},
 reward:{text:'Nytt tilbehør!',symbol:'✧'},
 quiz:{text:'Quizbelønning hentet!',symbol:'★'},
 finale:{text:'Ukefinale fullført!',symbol:'★'},
 both:{text:'Nytt nivå og tilbehør!',symbol:'★'}
});
export function createCompanionFeedback({launcher,live,dialogStatus,onChange=()=>{}}={}){
 let timer=null,badge=null;
 function clear(){
  clearTimeout(timer);timer=null;
  badge?.remove();badge=null;
  if(launcher)delete launcher.dataset.feedback;
  if(live)live.textContent='';
  if(dialogStatus){dialogStatus.textContent='';dialogStatus.hidden=true;}
  onChange();
 }
 function show(kind){
  if(!launcher||launcher.hidden||!launcher.dataset.figure||!Object.hasOwn(messages,kind))return;
  const m=messages[kind];clear();
  // Restart a finite CSS animation even when two adjacent events share a kind.
  void launcher.offsetWidth;
  launcher.dataset.feedback=kind;
  onChange();
  badge=launcher.ownerDocument.createElement('span');
  badge.className='companion-launcher-feedback';
  badge.setAttribute('aria-hidden','true');
  badge.textContent=m.symbol+' '+m.text;
  launcher.append(badge);
  if(live)live.textContent=m.text;
  if(dialogStatus){dialogStatus.textContent=m.symbol+' '+m.text;dialogStatus.hidden=false;}
  timer=setTimeout(clear,1800);
 }
 return {show,clear};
}
