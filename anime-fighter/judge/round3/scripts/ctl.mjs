import { chromium } from './lib.mjs';
const b = await chromium.launch();
for (let k=0;k<3;k++){
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const p = await ctx.newPage(); await p.setContent('<canvas width=2532 height=1170 style="width:844px;height:390px"></canvas>');
const r = await p.evaluate(async()=>{ const c=document.querySelector('canvas').getContext('2d'); const d=[]; let last=performance.now(); const t0=last; await new Promise(res=>{ const f=t=>{d.push(t-last); last=t; c.fillStyle='hsl('+(t%360)+',50%,50%)'; c.fillRect(0,0,2532,1170); if(t-t0<10000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); return d.slice(5).filter(x=>x>25).length+'/'+d.length; });
console.log('control long frames', r); await ctx.close(); }
await b.close();
