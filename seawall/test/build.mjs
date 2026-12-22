// Builder pieces, share codes, race routes and the menu atlas.
import { buildMap, DISTRICTS } from '../src/districts.js';
import { ATLAS } from '../src/atlas.js';
import { atlas } from '../tools/atlas.mjs';
import { PIECES, buildPieces, toCode, fromCode } from '../src/build.js';
import { Collider, RailSet, Stack, newHit } from '../src/collide.js';
import { Skater, STEP, ASSIST } from '../src/skater.js';
import { raceBrain } from '../src/modes.js';
import * as THREE from 'three';
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`); }, V = (x, y, z) => new THREE.Vector3(x, y, z);
const world = (id, list = []) => { const B = buildMap(id), X = buildPieces(list), col = new Stack(); col.sea = !!B.sea; col.parts = [new Collider(B.V, B.N, B.S)]; if (X.S.length) col.parts.push(new Collider(X.V, X.N, X.S)); return { B, col, rails: new RailSet([...B.rails, ...X.rails]) }; };
const inp = () => ({ sx: 0, sy: 0, hold: false, hx: 0, hy: 0, manual: 0, events: [] });
let k = +(process.env.SEED || 7); const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
ok('atlas matches the districts', JSON.stringify(atlas()) === JSON.stringify(ATLAS));
const all = PIECES.map((p, i) => ({ k: p.id, x: (i % 6) * 15 - 37.5, y: 0, z: Math.floor(i / 6) * 16 - 38, r: (i * 45) % 360 }));
const code = toCode('lot', all), back = fromCode(code); ok('share code survives a round trip', back?.map === 'lot' && JSON.stringify(back.list) === JSON.stringify(all), `${code.length} chars`);
ok('bad codes are refused', ['', 'x', 'SW1.mars.0_0_0_0_0', 'SW1.lot.0_0_0', 'SW1.lot.zz_0_0_0_0', 'SW1.lot.0_zzzz_0_0_0', null].every((c) => fromCode(c) === null));
for (const p of PIECES) { // drive, jump and grind over each piece from every side
  const w = world('lot', [{ k: p.id, x: 0, y: 0, z: 0, r: rnd() * 24 | 0 }].map((o) => ({ ...o, r: o.r * 15 }))); let fell = 0, nan = 0, stuck = 0; const h = newHit();
  for (let n = 0; n < 14; n++) { const a = rnd() * 6.28, d = p.d / 2 + p.w / 2 + 5, s = new Skater(w.col, w.rails), i = inp(); s.assist = ASSIST.easy; const off = (rnd() - 0.5) * p.w; const x = Math.sin(a) * d, z = Math.cos(a) * d; s.reset(V(x + Math.cos(a) * off, 0, z - Math.sin(a) * off), a); s.V.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(4 + rnd() * 6); const j = 0.3 + rnd() * 1.2; let t = 0, popd = false;
    while (t < 5 && s.mode !== 'bail') { i.sx = t > 1.5 ? Math.sin(t * 2 + n) : 0; i.sy = 0.8; if (t > j && !popd && n % 2) { popd = true; i.events.push({ type: 'pop', power: 0.9 }, { type: 'trick', id: 'ollie' }); } s.step(i); s.ev.length = 0; t += STEP; if (!Number.isFinite(s.P.x + s.P.y + s.P.z + s.V.x)) { nan++; break; } if (s.P.y < -0.35) { fell++; if (process.env.V) console.log('  fell', p.id, n, s.P.toArray(), s.mode); break; } }
    void h; if (s.mode === 'ground' && s.P.y > 0.05 && s.speed < 0.02 && s.U.y < 0.8) stuck++; }
  if (fell || nan || stuck) ok(`${p.name} is solid`, false, `fell ${fell}, nan ${nan}, stuck ${stuck}`);
}
ok(`${PIECES.length} pieces ridden`, true); for (const p of PIECES) { const B = buildPieces([{ k: p.id, x: 0, y: 0, z: 0, r: 0 }]); if (!B.V.length) continue; let mx = 0, mz = 0; for (let i = 0; i < B.V.length; i += 3) { mx = Math.max(mx, Math.abs(B.V[i])); mz = Math.max(mz, Math.abs(B.V[i + 2])); } if (mx > p.w / 2 + 0.8 || mz > p.d / 2 + 1.2 || mx < p.w / 2 - 1 || mz < p.d / 2 - 1.2) ok(`${p.name} footprint`, false, `${(mx * 2).toFixed(1)} x ${(mz * 2).toFixed(1)} vs ${p.w} x ${p.d}`); }
for (const d of DISTRICTS) { const w = world(d.id); for (const r of w.B.races) { const L = []; for (const c of [6.6, 7.6, 9]) { const s = new Skater(w.col, w.rails); s.assist = ASSIST.easy; s.reset(r.p.clone(), r.yaw); const p = { s, inp: inp() }, b = raceBrain(r.gates, r.laps || 1, c); let t = 0, bails = 0; while (t < 150 && !p.done) { b(p, STEP, w.col); s.step(p.inp); t += STEP; if (s.mode === 'bail' || s.ev.some((e) => e.type === 'oob' || e.type === 'splash')) { bails++; t += 1.5; if (process.env.V) console.log('  bail', r.id, c, p.g, s.P.toArray().map((q) => +q.toFixed(1)), s.bailInfo?.why); s.reset(s.safe.p.clone(), s.safe.yaw); } s.ev.length = 0; } L.push([t, bails, p.done, p.g, s.P.toArray().map((q) => +q.toFixed(1))]); } ok(`${r.name}: rivals finish`, L.every((q) => q[2]), L.map((q) => `${q[0].toFixed(1)}s/${q[1]}${q[2] ? '' : ' gate ' + q[3] + ' ' + q[4]}`).join('  ') + `  par ${r.par}`); } }
{ const w = world('lot', [{ k: 'rail', x: 0, y: 0, z: 0, r: 0 }]), s = new Skater(w.col, w.rails), i = inp(); s.assist = ASSIST.easy; s.reset(V(-0.03, 0, 6.5), -0.012); s.V.set(0.06, 0, -5); i.sy = 1; let still = 0; for (let t = 0; t < 3; t += STEP) { const z = s.P.z; s.step(i); s.ev.length = 0; if (s.mode === 'ground' && s.speed > 1 && Math.abs(s.P.z - z) < 1e-4) still++; } ok('a shallow brush with a rail slides past', still < 3 && s.P.z < -4, `${still} frozen steps, z ${s.P.z.toFixed(1)}`); }
{ const { CHALLENGES } = await import('../src/game.js'), spots = new Set(), names = new Set(), gaps = new Set(); for (const d of DISTRICTS) { const B = buildMap(d.id); B.spots.forEach((q) => spots.add(q.id)); B.rails.forEach((q) => names.add(q.name)); B.gaps.forEach((q) => gaps.add(q.id)); } const miss = CHALLENGES.filter((c) => { const f = c.on.toString(), r = /rail\.name === '([^']+)'/.exec(f), g = /d\.id === '([^']+)'/.exec(f); return !spots.has(c.spot) || r && !names.has(r[1]) || g && !gaps.has(g[1]); }).map((c) => c.id); ok(`${CHALLENGES.length} challenges point at real spots, rails and gaps`, !miss.length && new Set(CHALLENGES.map((c) => c.id)).size === CHALLENGES.length, miss.join()); }
console.log(bad ? `${bad} FAILED` : 'build pass'); process.exit(bad ? 1 : 0);
