import { createMatch, step, emptyInput } from '/home/user/Games/anime-fighter/src/sim.js';
import { createAI, aiInput } from '/home/user/Games/anime-fighter/src/ai.js';
const ids = ['kaito','sora','ryo','raiken','tobari','haru','shuzen','karasu'];
function idle() { return () => emptyInput(); }
function mash() { let t=0; return (m) => { t++; const f=m.p[0], o=m.p[1]; const i=emptyInput(); const tw=o.x>f.x?'right':'left'; if (Math.abs(o.x-f.x)>100) i[tw]=true; i.light = t%4<2; if (t%9===0) i.heavy=true; return i; }; }
// mash with specials too (button mashing all buttons)
function mashAll() { let t=0; return (m) => { t++; const f=m.p[0], o=m.p[1]; const i=emptyInput(); const tw=o.x>f.x?'right':'left'; if (Math.abs(o.x-f.x)>100) i[tw]=true; const k=['light','heavy','special','super'][Math.floor(t/2)%4]; if (t%2===0) i[k]=true; return i; }; }
function structured() {
  let t=0, plan=[];
  return (m) => {
    t++; const f=m.p[0], o=m.p[1]; const i=emptyInput();
    const tw=o.x>f.x?'right':'left', aw=tw==='right'?'left':'right';
    const d=Math.abs(o.x-f.x);
    if (plan.length) { const s=plan[0]; s.n--; if (s.n<=0) plan.shift(); return {...i, ...s.inp}; }
    const oAtk = o.state==='attack' && o.move && o.mf < o.move.startup+o.move.active;
    const oRec = o.state==='attack' && o.move && o.mf >= o.move.startup+o.move.active;
    const proj = m.projectiles.some(p=>p.owner===1 && !p.dead && Math.abs(p.x-f.x)<400);
    if (f.state==='blockstun' || ((oAtk || proj) && (d < 260 || proj))) { i.block=true; i[aw]=true; return i; }
    if (f.meter>=100 && d<300 && o.state!=='down') { plan.push({inp:{super:true},n:2},{inp:{},n:6}); return i; }
    if ((oRec || o.state==='blockstun' && false) && d<170) { for (const b of ['light','light','light']) plan.push({inp:{[b]:true},n:2},{inp:{},n:4}); plan.push({inp:{special:true},n:2},{inp:{},n:14}); return i; }
    if (d<110 && o.state==='blockstun') { plan.push({inp:{[tw]:true, heavy:true},n:2},{inp:{},n:20}); return i;}
    if (d<110) { if (t%3===0) { plan.push({inp:{[tw]:true,heavy:true},n:2},{inp:{},n:18}); } else { for (let k=0;k<3;k++) plan.push({inp:{light:true},n:2},{inp:{},n:4}); plan.push({inp:{special:true},n:2},{inp:{},n:16}); } return i; }
    if (d<200) { // wait / poke
      if (t%40<20) { i.block=true; i[aw]=true; return i; }
      i[tw]=true; return i;
    }
    i[tw]=true; return i;
  };
}
function run(botF, level, n, seed0=1) {
  let wins=0, frames=0, roundsDur=[];
  for (let k=0;k<n;k++) {
    const p1=ids[k%8], p2=ids[(k*3+1)%8===k%8?(k+2)%8:(k*3+1)%8];
    const m=createMatch({p1,p2,seed:seed0+k*7919});
    const ai=createAI(level); const bot=botF();
    let f=0, lastRoundStart=0, curRound=1;
    while (m.phase!=='matchEnd' && f<60*60*8) { step(m,{p1:bot(m),p2:aiInput(m,1,ai)}); f++; if (m.round!==curRound){roundsDur.push((f-lastRoundStart)/60); lastRoundStart=f; curRound=m.round;} }
    if (m.winner===0) wins++; frames+=f;
  }
  return { wins, n, avgMatchS: (frames/n/60).toFixed(1) };
}
const N=+process.argv[2]||12;
for (const [name,b] of [['mash',mash],['mashAll',mashAll],['structured',structured]]) {
  const row=[];
  for (const lv of ['easy','normal','hard']) { const r=run(b,lv,N,+process.argv[3]||1); row.push(`${lv}: ${r.wins}/${r.n} (${r.avgMatchS}s)`); }
  console.log(name.padEnd(11), row.join('  |  '));
}
// AI vs AI
for (const [a,b] of [['hard','easy'],['normal','easy'],['hard','normal']]) {
  let w=0; for (let k=0;k<N;k++){const m=createMatch({p1:ids[k%8],p2:ids[(k+3)%8],seed:k*31+5}); const A=createAI(a),B=createAI(b); let f=0; while(m.phase!=='matchEnd'&&f<60*60*8){step(m,{p1:aiInput(m,0,A),p2:aiInput(m,1,B)});f++;} if(m.winner===0)w++;}
  console.log(`AI ${a} vs ${b}: ${w}/${N}`);
}
