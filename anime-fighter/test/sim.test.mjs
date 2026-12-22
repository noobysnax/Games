import assert from 'node:assert/strict';
import { createMatch, step, emptyInput, STAGE_W } from '../src/sim.js';
import { createAI, aiInput } from '../src/ai.js';
import { ROSTER, normalsFor } from '../src/roster.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ', name); }
  catch (e) { console.log('FAIL', name); console.log(e); process.exitCode = 1; }
}
const I = o => ({ ...emptyInput(), ...o });
function toFight(m) { while (m.phase !== 'fight') step(m, {}); }
function run(m, n, p1 = {}, p2 = {}) { for (let i = 0; i < n; i++) step(m, { p1: I(p1), p2: I(p2) }); }
function close(m) { m.p[0].x = 760; m.p[1].x = 840; }

test('light attack at close range damages opponent and builds meter', () => {
  const m = createMatch({}); toFight(m); close(m);
  run(m, 1, { light: true }); run(m, 20);
  assert.ok(m.p[1].hp < m.p[1].maxHp, 'p2 took damage');
  assert.ok(m.p[0].meter > 0, 'p1 gained meter');
});

test('blocked hit only deals chip damage', () => {
  const a = createMatch({}); toFight(a); close(a);
  run(a, 1, { heavy: true }, { block: true }); run(a, 30, {}, { block: true });
  const chip = a.p[1].maxHp - a.p[1].hp;
  const b = createMatch({}); toFight(b); close(b);
  run(b, 1, { heavy: true }); run(b, 30);
  const full = b.p[1].maxHp - b.p[1].hp;
  assert.ok(chip > 0 && chip < full / 3, `chip ${chip} vs full ${full}`);
});

test('chain L,L,L builds a 3-hit combo with damage scaling', () => {
  const m = createMatch({}); toFight(m); close(m);
  let maxCombo = 0;
  for (let i = 0; i < 60; i++) {
    const press = i % 6 < 2;
    step(m, { p1: I({ light: press }), p2: I() });
    maxCombo = Math.max(maxCombo, m.p[1].combo);
  }
  assert.ok(maxCombo >= 3, `combo ${maxCombo}`);
});

test('input buffer: attack pressed during recovery comes out after', () => {
  const m = createMatch({}); toFight(m); m.p[0].x = 300; m.p[1].x = 1200; // whiff
  run(m, 1, { heavy: true }); run(m, 27);
  run(m, 1, { light: true }); // pressed during heavy recovery (33 frames total)
  run(m, 12);
  assert.equal(m.p[0].state, 'attack');
  assert.equal(m.p[0].move.id, 'L1');
});

test('throw beats a blocking opponent', () => {
  const m = createMatch({}); toFight(m); close(m);
  run(m, 1, { heavy: true, right: true }, { block: true });
  run(m, 60, {}, { block: true });
  assert.ok(m.p[1].maxHp - m.p[1].hp >= 80, `throw dmg ${m.p[1].maxHp - m.p[1].hp}`);
});

test('super requires full meter and spends it', () => {
  const m = createMatch({}); toFight(m); close(m);
  run(m, 1, { super: true }); run(m, 5);
  assert.notEqual(m.p[0].state, 'attack');
  m.p[0].meter = 100;
  run(m, 1, { super: true }); run(m, 2);
  assert.equal(m.p[0].meter, 0);
  assert.ok(m.events.some(e => e.type === 'super'));
});

test('every fighter: specials and super run without errors and can hit', () => {
  for (const a of ROSTER) {
    for (const id of ['S', 'S2', 'X']) {
      const m = createMatch({ p1: a.id, p2: 'juno' }); toFight(m); m.p[0].x = 700; m.p[1].x = a[id].kind === 'grab' ? 795 : 820; // a clamp only reaches 100
      m.p[0].meter = 100;
      const inp = id === 'S' ? { special: true } : id === 'S2' ? { special: true, down: true } : { super: true };
      run(m, 1, inp, {}); run(m, 200);
      if (id === 'S2' && a[id].kind === 'counter') continue;
      assert.ok(m.p[1].hp < m.p[1].maxHp, `${a.id} ${id} did no damage`);
    }
  }
});

test('counter stance absorbs a hit and retaliates', () => {
  const m = createMatch({ p1: 'orrel', p2: 'juno' }); toFight(m); close(m);
  run(m, 1, { special: true, down: true }); run(m, 3);
  run(m, 1, {}, { heavy: true }); run(m, 60);
  assert.equal(m.p[0].hp, m.p[0].maxHp);
  assert.ok(m.p[1].hp < m.p[1].maxHp);
});

test('KO ends the round and a full match produces a winner', () => {
  const m = createMatch({}); toFight(m);
  m.p[1].hp = 1; close(m);
  run(m, 1, { light: true }); run(m, 10);
  assert.equal(m.phase, 'roundEnd'); assert.equal(m.wins[0], 1);
  let guard = 0;
  while (m.phase !== 'matchEnd' && guard++ < 20000) {
    if (m.phase === 'fight') { m.p[1].hp = 0; }
    step(m, {});
  }
  assert.equal(m.phase, 'matchEnd'); assert.equal(m.winner, 0);
});

test('simultaneous KO is a draw and the match still ends', () => {
  const m = createMatch({}); toFight(m);
  let guard = 0;
  while (m.phase !== 'matchEnd' && guard++ < 50000) {
    if (m.phase === 'fight') { m.p[0].hp = 0; m.p[1].hp = 0; }
    step(m, {});
  }
  assert.equal(m.phase, 'matchEnd');
  assert.equal(m.winner, -1);
});

test('time over decides by remaining health', () => {
  const m = createMatch({}); toFight(m);
  m.p[0].hp = 500; m.clock = 2;
  run(m, 3);
  assert.equal(m.phase, 'roundEnd'); assert.equal(m.roundWinner, 1);
});

test('fighters stay inside the stage and on one screen', () => {
  const m = createMatch({}); toFight(m);
  run(m, 400, { left: true }, { right: true });
  for (const f of m.p) assert.ok(f.x >= 40 && f.x <= STAGE_W - 40);
  assert.ok(Math.abs(m.p[0].x - m.p[1].x) <= 901);
});

function aiMatch(l1, l2, seed, c1 = 'juno', c2 = 'orrel', bot1) {
  const m = createMatch({ p1: c1, p2: c2, seed });
  const a1 = createAI(l1), a2 = createAI(l2);
  let n = 0;
  while (m.phase !== 'matchEnd' && n++ < 60 * 400) {
    step(m, { p1: bot1 ? bot1(m, n) : aiInput(m, 0, a1), p2: aiInput(m, 1, a2) });
  }
  return { winner: m.winner, frames: n };
}

test('AI vs AI matches finish and hard beats easy most of the time', () => {
  let hardWins = 0;
  for (let s = 1; s <= 20; s++) {
    const c1 = ROSTER[s % 8].id, c2 = ROSTER[(s * 3 + 1) % 8].id;
    const r = s % 2 ? aiMatch('hard', 'easy', s, c1, c2) : aiMatch('easy', 'hard', s, c1, c2);
    assert.ok(r.frames < 60 * 400, 'match timed out');
    if ((s % 2 && r.winner === 0) || (!(s % 2) && r.winner === 1)) hardWins++;
  }
  console.log('     hard beat easy', hardWins, '/ 20');
  assert.ok(hardWins >= 14);
});

test('idle player loses to every difficulty; mash bot loses to hard', () => {
  for (const lvl of ['easy', 'normal', 'hard']) {
    const r = aiMatch(null, lvl, 7, 'juno', 'bram', () => I());
    assert.equal(r.winner, 1, `idle vs ${lvl}`);
  }
  let mashWins = 0;
  for (let s = 1; s <= 6; s++) {
    const r = aiMatch(null, 'hard', s, ROSTER[s].id, ROSTER[s + 1].id, (m, n) => I({ light: n % 4 < 2, right: m.p[0].x < m.p[1].x, left: m.p[0].x > m.p[1].x }));
    if (r.winner === 0) mashWins++;
  }
  console.log('     mash bot beat hard', mashWins, '/ 6');
  assert.ok(mashWins <= 1);
});

test('light chain continues on hit but stops on block (mashed strings are interruptible)', () => {
  const count = block => {
    const m = createMatch({}); toFight(m); close(m);
    let starts = 0, last = null;
    for (let i = 0; i < 40; i++) {
      step(m, { p1: I({ light: i % 4 < 2 }), p2: I({ block }) });
      const f = m.p[0];
      if (f.state === 'attack' && f.move !== last) { starts++; }
      last = f.state === 'attack' ? f.move : null;
    }
    return { starts, chain: m.p[0].stats.hits };
  };
  const onHit = count(false), onBlock = count(true);
  assert.ok(onHit.chain >= 3, `hit chain ${onHit.chain}`);
  assert.ok(onBlock.starts < onHit.starts, `block starts ${onBlock.starts} vs hit ${onHit.starts}`);
});

test('blocked heavy is punishable: defender recovers first', () => {
  const m = createMatch({}); toFight(m); close(m);
  run(m, 1, { heavy: true }, { block: true });
  let defFree = -1, atkFree = -1;
  let wasStun = false;
  for (let i = 0; i < 80; i++) {
    step(m, { p1: I(), p2: I({ block: true }) });
    if (m.p[1].state === 'blockstun') wasStun = true;
    if (defFree < 0 && wasStun && m.p[1].state !== 'blockstun') defFree = i;
    if (atkFree < 0 && m.p[0].state === 'idle' && i > 3) atkFree = i;
  }
  assert.ok(defFree >= 0 && atkFree - defFree >= 8, `defender free at ${defFree}, attacker at ${atkFree}`);
});

test('throw tech: pressing H right after being grabbed breaks the throw', () => {
  const m = createMatch({}); toFight(m); close(m);
  run(m, 1, { heavy: true, right: true }, { block: true });
  run(m, 6, {}, { block: true });
  assert.equal(m.p[1].state, 'thrown');
  run(m, 1, {}, { heavy: true });
  run(m, 40);
  assert.equal(m.p[1].hp, m.p[1].maxHp, 'teched throw deals no damage');
});

test('normals differ by archetype (at least 3 distinct profiles)', () => {
  const sig = new Set(ROSTER.map(d => { const n = normalsFor(d); return ['L1', 'H', 'LH'].map(k => `${n[k].startup}/${n[k].recovery}/${n[k].box.w}`).join('|'); }));
  assert.ok(sig.size >= 3, `profiles ${sig.size}`);
  const hp = ROSTER.map(d => d.stats.hp), sp = ROSTER.map(d => d.stats.speed);
  assert.ok(Math.max(...hp) - Math.min(...hp) >= 150 && Math.max(...sp) - Math.min(...sp) >= 0.25, 'stat spread');
});

test('mash bot loses to Normal AI and Normal blocks the jab pressure', () => {
  let mashWins = 0, blocks = 0;
  const mash = (m, n) => { const f = m.p[0], o = m.p[1]; const tw = o.x > f.x ? 'right' : 'left';
    return I({ [tw]: Math.abs(o.x - f.x) > 100, light: n % 4 < 2, heavy: n % 9 === 0 }); };
  for (let s = 1; s <= 16; s++) {
    const m = createMatch({ p1: ROSTER[s % 8].id, p2: ROSTER[(s * 3 + 1) % 8].id, seed: s * 7919 });
    const ai = createAI('normal'); let n = 0;
    while (m.phase !== 'matchEnd' && n++ < 60 * 400) step(m, { p1: mash(m, n), p2: aiInput(m, 1, ai) });
    if (m.winner === 0) mashWins++;
    blocks += m.p[1].stats.blocks;
  }
  console.log('     mash beat normal', mashWins, '/ 16, normal blocks/match', (blocks / 16).toFixed(1));
  assert.ok(mashWins <= 6, `mash won ${mashWins}/16`);
  assert.ok(blocks / 16 >= 4, 'normal blocks under pressure');
});

test('arcade boss variant has more health and damage', () => {
  const a = createMatch({ p1: 'juno', p2: 'ashgar' }), b = createMatch({ p1: 'juno', p2: 'ashgar', boss: true });
  assert.ok(b.p[1].maxHp > a.p[1].maxHp && b.p[1].moves.H.dmg > a.p[1].moves.H.dmg && b.p[1].boss);
});

test('KO to match end takes under 2.5 s of sim time on the deciding round', () => {
  const m = createMatch({ p1: 'juno', p2: 'bram' });
  m.phase = 'fight'; m.wins[0] = 1; m.p[1].hp = 1;
  m.p[0].x = 700; m.p[1].x = 790;
  let n = 0;
  while (m.p[1].hp > 0 && n++ < 120) step(m, { p1: I({ heavy: n < 3 }), p2: I() });
  assert.ok(m.p[1].hp <= 0, 'heavy should KO');
  let k = 0;
  while (m.phase !== 'matchEnd' && k++ < 600) step(m, { p1: I(), p2: I() });
  assert.equal(m.phase, 'matchEnd');
  assert.ok(k < 150, `outro took ${k} frames`);
});

// ---- guard gauge, perfect guard, EX, burst, air game, trials ----
const evs = (m, n, p1 = {}, p2 = {}) => { const out = []; for (let i = 0; i < n; i++) { m.events.length = 0; step(m, { p1: I(typeof p1 === 'function' ? p1(i) : p1), p2: I(typeof p2 === 'function' ? p2(i) : p2) }); out.push(...m.events); } m.events.length = 0; return out; };
const has = (l, t, side) => l.some(e => e.type === t && (side === undefined || e.side === side));
const ready = o => { const m = createMatch(o); toFight(m); close(m); return m; };

test('holding block against constant pressure breaks the guard, and the gauge refills when left alone', () => {
  const m = ready({ training: true }); let broke = false;
  for (let k = 0; k < 40 && !broke; k++) { close(m); broke = has(evs(m, 34, i => ({ heavy: i < 2 }), { block: true }), 'guardCrush'); }
  assert.ok(broke, 'guard crush happened'); run(m, 600); assert.ok(m.p[1].guard >= 99, `guard back to ${m.p[1].guard}`);
});
test('a block pressed just before contact is a perfect guard: no damage, attacker loses their turn', () => {
  let ok = false;
  for (let t = 0; t < 24 && !ok; t++) { const m = ready({}); const l = evs(m, 40, i => ({ heavy: i < 2 }), i => ({ block: i >= t && i < t + 4 })); if (has(l, 'perfect')) { ok = true; assert.equal(m.p[1].hp, m.p[1].maxHp); } }
  assert.ok(ok, 'some timing gives a perfect guard');
});
test('a one-frame tap of block counts for the whole perfect-guard window', () => {
  let n = 0; for (let t = 0; t < 24; t++) { const m = ready({}); if (has(evs(m, 40, i => ({ heavy: i < 2 }), i => ({ block: i === t })), 'perfect')) n++; } assert.ok(n >= 6 && n <= 8, `${n} frames of leeway`);
});
test('EX special spends a third of the meter and out-damages the normal special', () => {
  const dmg = ex => { const m = ready({}); m.p[0].meter = 60; const l = evs(m, 90, i => (ex ? { super: i < 2 } : { special: i < 2 })); return [m.p[1].maxHp - m.p[1].hp, m.p[0].meter, has(l, 'ex', 0)]; };
  const [a, , ea] = dmg(false), [b, mb, eb] = dmg(true); assert.ok(!ea && eb); assert.ok(b > a, `${b} vs ${a}`); assert.ok(mb < 60, `meter ${mb}`);
});
test('burst escapes hitstun once per round and costs half the meter', () => {
  const m = ready({}); m.p[1].meter = 90; const l = evs(m, 60, i => ({ light: i % 8 < 2 }), i => ({ super: i > 14 && i < 20 })); assert.ok(has(l, 'burst', 1)); assert.ok(m.p[1].burstUsed); assert.ok(m.p[1].meter < 60);
});
test('burst pressed during a heavy hit freeze still comes out', () => {
  for (let d = 0; d < 6; d++) { const m = ready({}); m.p[1].meter = 90; let hit = -1; const l = evs(m, 60, i => ({ heavy: i < 2 }), i => { if (hit < 0 && m.p[1].hp < m.p[1].maxHp) hit = i; return { super: hit >= 0 && i === hit + d }; }); assert.ok(has(l, 'burst', 1), `pressed ${d} frames after the hit`); }
});
test('no light-attack loop holds a cornered opponent for ever', () => {
  for (const d of ROSTER) for (const down of [false, true]) for (const gap of [9, 12, 15, 18, 21]) { const m = createMatch({ p1: d.id, p2: 'orrel' }); toFight(m); m.p[0].x = 1450; m.p[1].x = 1540; const l = evs(m, 1200, i => ({ right: !down, down, light: i % gap < 2 }), { block: true }); const top = Math.max(0, ...l.filter(e => e.type === 'hit' && e.side === 1).map(e => e.combo)); assert.ok(top <= 16, `${d.id} ${down} every ${gap}: ${top} hits`); }
});
test('EX command grab shares the recharge and keeps the meter when it is not ready', () => {
  const m = ready({ p1: 'gantry' }), f = m.p[0]; f.meter = 80; f.grabCd = 50; evs(m, 4, i => ({ super: i < 2 })); assert.ok(f.meter >= 80 && f.move?.id !== 'ES');
  f.grabCd = 0; evs(m, 30); evs(m, 4, i => ({ super: i < 2 })); assert.ok(f.meter < 60 && f.grabCd > 0);
});
test('an eased opponent plays full matches at every step', () => {
  for (const l of ['easy', 'normal', 'hard', 'boss']) for (const ease of [0.34, 0.68, 1]) { const m = createMatch({ p1: 'juno', p2: 'halla', seed: 4 }), a = createAI('normal'), b = createAI(l, { ease }); assert.ok(Number.isInteger(b.cfg.react)); let n = 0; while (m.phase !== 'matchEnd' && n++ < 24000) step(m, { p1: aiInput(m, 0, a), p2: aiInput(m, 1, b) }); assert.equal(m.phase, 'matchEnd'); }
});
// ---- feel: these protect the controls from later tuning ----
test('a follow-up tapped during the hit freeze still comes out', () => {
  const m = ready({ p1: 'halla' }), f = m.p[0]; m.p[1].x = f.x + 90; let n = 0, seen = false;
  for (let i = 0; i < 80; i++) { const press = i < 2 || (m.hitstop > 0 && f.moveHit && n++ < 1); step(m, { p1: { ...emptyInput(), light: press }, p2: emptyInput() }); seen ||= f.move?.id === 'L2'; }
  assert.ok(n > 0 && seen);
});
test('presses do not expire in a long freeze', () => {
  const m = ready({ p1: 'juno' }), f = m.p[0]; m.hitstop = 25; step(m, { p1: { ...emptyInput(), heavy: true }, p2: emptyInput() });
  for (let i = 0; i < 30; i++) step(m, { p1: emptyInput(), p2: emptyInput() }); assert.equal(f.move?.id, 'H');
});
test('a move keeps the direction held when it was pressed', () => {
  const m = ready({ p1: 'juno' }), f = m.p[0]; m.hitstop = 6; step(m, { p1: { ...emptyInput(), heavy: true, down: true }, p2: emptyInput() });
  for (let i = 0; i < 8; i++) step(m, { p1: emptyInput(), p2: emptyInput() }); assert.equal(f.move?.id, 'LH');
});
test('dash flows into a run, a jump or a guard', () => {
  const go = (then) => { const m = ready({ p1: 'juno' }), f = m.p[0]; f.x = 200; m.p[1].x = 1000; for (let i = 0; i < 20; i++) step(m, { p1: { ...emptyInput(), right: true, dash: i === 0 ? 1 : 0, ...(i > 6 ? then : {}) }, p2: emptyInput() }); return f; };
  const r = go({}); assert.ok(r.run && r.vx > 7); const j = go({ up: true }); assert.ok(j.y > 0 && j.vx > 7); assert.ok(go({ block: true }).blocking);
});
test('pressing a button gets up sooner', () => {
  const t = inp => { const m = ready({ p1: 'juno' }), f = m.p[0]; f.state = 'down'; f.timer = 34; let n = 0; while (f.state === 'down') { step(m, { p1: { ...emptyInput(), ...(n % 4 < 2 ? inp : {}) }, p2: emptyInput() }); n++; } return n; };
  assert.ok(t({ light: true }) <= t({}) - 12);
});
test('command grab misses a standing opponent beyond its reach', () => {
  const m = ready({ p1: 'gantry' }); m.p[0].x = 700; m.p[1].x = 860; evs(m, 60, i => ({ special: i < 2 })); assert.equal(m.p[1].hp, m.p[1].maxHp);
});
test('a counter stance never hits someone who is not attacking', () => {
  for (const id of ['orrel', 'lumen']) for (const ex of [false, true]) { const m = ready({ p1: id }); m.p[0].meter = 60; evs(m, 60, i => ({ down: i < 4, [ex ? 'super' : 'special']: i < 2 })); assert.equal(m.p[1].hp, m.p[1].maxHp, id); }
});
test('air dash moves a jumping fighter without landing', () => {
  const m = ready({}); m.p[0].x = 500; m.p[1].x = 1200; const l = evs(m, 40, i => ({ up: i < 3, dash: i === 14 ? 1 : 0 })); assert.ok(has(l, 'airdash', 0)); assert.ok(m.p[0].x > 600, `x ${m.p[0].x}`);
});
test('the same seed and inputs give the same match, frame for frame', () => {
  const go = () => { const m = createMatch({ seed: 77, p1: 'dune', p2: 'halla' }), a = createAI('hard'), b = createAI('hard'); for (let i = 0; i < 3000; i++) step(m, { p1: aiInput(m, 0, a), p2: aiInput(m, 1, b) }); return JSON.stringify(m.p.map(f => [f.x, f.y, f.hp, f.meter, f.guard, f.state])); }; assert.equal(go(), go());
});
test('carried health and meter are honoured (survival)', () => { const m = createMatch({ hp: [300, null], meter: [40, 0] }); assert.equal(m.p[0].hp, 300); assert.equal(m.p[0].meter, 40); assert.equal(m.p[1].hp, m.p[1].maxHp); });

console.log(`\n${passed} passed`);
