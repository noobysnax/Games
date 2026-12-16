// Guards C9 (original roster): no franchise technique, character or place names anywhere in the shipped game,
// README or tests, and no one-to-one likeness markers on the fighters. The banned list is stored ROT13-encoded so this
// file itself never contains the terms (the acceptance grep in plans/fix-round-2.md also scans test/).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROSTER } from '../src/roster.js';
import { STAGES } from '../src/stages.js';

const rot13 = s => s.replace(/[a-z]/g, c => String.fromCharCode(97 + ((c.charCodeAt(0) - 97 + 13) % 26)));
const PHRASES = [
  'terng sveronyy', 'sveronyy whgfh', 'pebj pybar', 'fcveny fcurer', 'guhaqre puvec', 'synfu fgrc', 'puvqbev',
  'enfratna', 'envxvev', 'yvtugavat oynqr', 'xngba', 'nzngrenfh', 'gfhxhlbzv', 'funevatna', 'evaartna',
  'olnxhtna', 'fhfnabb', 'xveva', 'xnzhv', 'vmnantv', 'vmnanzv', 'funqbj pybar', 'xntr ohafuva',
  'gubhfnaq pybar', 'enfrafuhevxra', 'whgfh', 'punxen', 'ubxntr', 'nxngfhxv', 'hpuvun', 'hmhznxv', 'xbabun',
  'uvqqra yrns', 'yrns ivyyntr', 'avar gnvyf', 'avargnvyf', 'avar-gnvyf', 'xhenzn', 'fntr zbqr', 'olnxhtbh',
  'uhaqerq frny', 'pureel hccre', 'qbznva rkcnafvba', 'phefrq grpuavdhr', 'phefrq raretl', 'phefrq fuevar',
  'phefrq oenjyre', 'gra funqbjf', 'qvivar qbt', 'znubentn', 'qviretrag', 'oynpx synfu', 'ubyybj checyr',
  'ubyybj: checyr', 'hayvzvgrq ibvq', 'yvzvgyrff', 'fvk rlrf', 'znyribyrag', 'qvfznagyr', 'pyrnir',
  'xvat bs phefrf', 'fhxhan', 'tbwb', 'vgnqbev', 'zrthzv', 'whwhgfh', 'fuhacb', 'onaxnv', 'mnacnxhgb',
  'trgfhtn', 'xnzrunzrun', 'fcvevg obzo', 'fnvlna', 'zbba ernqre', 'vasvavgl', 'fuvohln', 'fpneyrg qernz',
  'fgbez qentba', 'pevzfba fcnex', 'pevzfba nygne', 'ibvq ynapr', 'ahyy irvy', 'juvfxre', 'anehgb', 'fnfhxr',
  'vgnpuv', 'xnxnfuv', 'fnxhen', 'gfhanqr', 'obehgb',
].map(rot13);
// whole words only: these also occur inside ordinary words
const WORDS = ['yncfr', 'ahr', 'zrth'].map(rot13);
const bannedIn = text => {
  const t = text.toLowerCase();
  return [...PHRASES.filter(p => t.includes(p)), ...WORDS.filter(w => new RegExp(`\\b${w}\\b`).test(t))];
};

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok  ', name); }
  catch (e) { console.log('FAIL', name); console.log(e.message); process.exitCode = 1; }
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function files(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'shots') out.push(...files(p)); }
    else if (['.js', '.mjs', '.html', '.md'].includes(extname(n))) out.push(p);
  }
  return out;
}

test('roster text (names, titles, blurbs, endings, move names, fx ids) has no franchise terms', () => {
  for (const d of ROSTER) {
    const text = [d.name, d.title, d.blurb, d.style, d.ending, d.S.name, d.S2.name, d.X.name, d.S.fx, d.S2.fx, d.X.fx].join(' | ');
    assert.deepEqual(bannedIn(text), [], `${d.id}: ${text}`);
  }
});

test('stage names have no franchise terms', () => {
  for (const s of STAGES) assert.deepEqual(bannedIn(`${s.id} ${s.name} ${s.time}`), [], s.name);
});

test('source, index.html, README and tests contain no franchise terms', () => {
  const list = [...files(join(root, 'src')), ...files(join(root, 'test')), join(root, 'index.html'), join(root, 'README.md')];
  const hits = [];
  for (const f of list) {
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      const b = bannedIn(l);
      if (b.length) hits.push(`${f.slice(root.length + 1)}:${i + 1} ${b.join(',')}`);
    });
  }
  assert.deepEqual(hits, []);
});

test('no one-to-one likeness markers on the roster', () => {
  const isRed = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return r > 150 && g < 90 && b < 90; };
  for (const d of ROSTER) {
    assert.notEqual(d.look.marks, rot13('juvfxref'), `${d.id}: drawn cheek marks`);
    assert.notEqual(d.look.accessory, 'blindfold', `${d.id}: plain cloth blindfold`);
    assert.notEqual(d.look.accessory, 'headband', `${d.id}: plated forehead protector`);
    assert.notEqual(d.look.accessory, 'markings', `${d.id}: second pair of eyes / face markings`);
  }
  const crow = ROSTER.find(d => d.id === 'karasu');
  assert.notEqual(crow.look.hairStyle, 'long', 'crow illusionist: no long black ponytail');
  assert.ok(!isRed(crow.look.eye), 'crow illusionist: eyes are not red');
  assert.ok(!isRed(crow.look.top2) && !isRed(crow.look.accent), 'crow illusionist: no red cloak motif');
});

console.log(`\n${passed} passed`);
