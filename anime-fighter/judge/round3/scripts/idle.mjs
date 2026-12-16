import { createMatch, step, emptyInput } from '/home/user/Games/anime-fighter/src/sim.js';
import { createAI, aiInput } from '/home/user/Games/anime-fighter/src/ai.js';
const ids = ['kaito','sora','ryo','raiken','tobari','haru','shuzen','karasu'];
for (const lv of ['easy','normal','hard','boss']) { let w=0,fr=0; const moves={}; let jumps=0, timeouts=0;
 for (let k=0;k<12;k++){ let m; try { m=createMatch({p1:ids[k%8],p2:ids[(k+3)%8],seed:k*13+1}); } catch(e){console.log(e.message);break;}
  let ai; try{ai=createAI(lv);}catch(e){console.log(lv,'noai');break;} let f=0; let lastMove=null;
  while(m.phase!=='matchEnd'&&f<30000){step(m,{p1:emptyInput(),p2:aiInput(m,1,ai)});f++; const o=m.p[1]; if(o.state==='attack'&&o.move&&o.move!==lastMove){moves[o.move.id||o.move.name]=(moves[o.move.id||o.move.name]||0)+1;} lastMove=o.state==='attack'?o.move:null; if (m.timer!==undefined && m.timer<=0) timeouts++; }
  if(m.winner===0)w++; fr+=f; }
 console.log(lv,'idle wins',w,'/12 avg match s',(fr/12/60).toFixed(1), JSON.stringify(moves)); }
