import { createMatch, step, emptyInput } from '/home/user/Games/anime-fighter/src/sim.js';
import { createAI, aiInput } from '/home/user/Games/anime-fighter/src/ai.js';
const ids = ['kaito','sora','ryo','raiken','tobari','haru','shuzen','karasu'];
function mash() { let t=0; return (m) => { t++; const f=m.p[0], o=m.p[1]; const i=emptyInput(); const tw=o.x>f.x?'right':'left'; if (Math.abs(o.x-f.x)>100) i[tw]=true; i.light = t%4<2; if (t%9===0) i.heavy=true; return i; }; }
for (const lv of ['easy','normal']) { const st={}; let blocks=0,hitsTaken=0;
 for (let k=0;k<80;k++){ const p1=ids[k%8], p2=ids[(k*5+3)%8]; const m=createMatch({p1,p2,seed:k*104729+3}); const ai=createAI(lv), b=mash(); let f=0;
  while(m.phase!=='matchEnd'&&f<30000){step(m,{p1:b(m),p2:aiInput(m,1,ai)});f++;}
  st[p2]=st[p2]||[0,0]; st[p2][1]++; if(m.winner===0) st[p2][0]++; blocks+=m.p[1].stats.blocks; hitsTaken+=m.p[0].stats.hits; }
 console.log(lv, JSON.stringify(st), 'AI blocks/match', (blocks/80).toFixed(1), 'mash hits/match', (hitsTaken/80).toFixed(1)); }
