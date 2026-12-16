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
      const m = createMatch({ p1: a.id, p2: 'kaito' }); toFight(m); m.p[0].x = 700; m.p[1].x = 820;
      m.p[0].meter = 100;
      const inp = id === 'S' ? { special: true } : id === 'S2' ? { special: true, down: true } : { super: true };
      run(m, 1, inp, {}); run(m, 200);
      if (id === 'S2' && a[id].kind === 'counter') continue;
      assert.ok(m.p[1].hp < m.p[1].maxHp, `${a.id} ${id} did no damage`);
    }
  }
});

test('counter stance absorbs a hit and retaliates', () => {
  const m = createMatch({ p1: 'sora', p2: 'kaito' }); toFight(m); close(m);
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

function aiMatch(l1, l2, seed, c1 = 'kaito', c2 = 'sora', bot1) {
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
    const r = aiMatch(null, lvl, 7, 'kaito', 'ryo', () => I());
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
  const a = createMatch({ p1: 'kaito', p2: 'shuzen' }), b = createMatch({ p1: 'kaito', p2: 'shuzen', boss: true });
  assert.ok(b.p[1].maxHp > a.p[1].maxHp && b.p[1].moves.H.dmg > a.p[1].moves.H.dmg && b.p[1].boss);
});

test('KO to match end takes under 2.5 s of sim time on the deciding round', () => {
  const m = createMatch({ p1: 'kaito', p2: 'ryo' });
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

console.log(`\n${passed} passed`);
