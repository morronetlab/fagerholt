/** Fixed cosmetic catalogue. Theme follows figure; no reward or access differences. */
export const characters=Object.freeze([
 {id:'birk',name:'Birk',theme:'Den grønne skogen',home:'Skogshytta',description:'En nysgjerrig skogskompis',accent:'#286b53',surface:'#e7eed7',sky:'#bedce2',hill:'#83b28a'},
 {id:'luna',name:'Luna',theme:'Måneskogen',home:'Månehytta',description:'En rolig måneugle',accent:'#53528a',surface:'#e9e5f6',sky:'#c9c6ee',hill:'#a7a0d1'},
 {id:'flamme',name:'Flamme',theme:'Solnedgangsdalen',home:'Dragehytta',description:'En modig liten drage',accent:'#9a472c',surface:'#fae9d7',sky:'#f5cfa5',hill:'#d9a17d'},
 {id:'pixel',name:'Pixel',theme:'Krystallbyen',home:'Robotverkstedet',description:'En oppfinnsom robot',accent:'#276b83',surface:'#e0f0f4',sky:'#bce3ef',hill:'#8dbfd0'}
].map(Object.freeze));
export const validFigure=id=>characters.some(c=>c.id===id);
export const figureFor=id=>characters.find(c=>c.id===id)||characters[0];
