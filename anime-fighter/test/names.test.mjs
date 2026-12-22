// Guards C9 (original roster): no franchise technique, character or place names anywhere in the shipped game,
// README or tests, and no one-to-one likeness markers on the fighters. The banned list is stored ROT13-encoded so this
// file itself never contains the terms (the acceptance grep in plans/fix-round-2.md also scans test/).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROSTER } from '../src/roster.js';
import { PALETTES } from '../src/gfx/model.js';
import { STAGES } from '../src/gfx/stages.js';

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
    const text = [d.name, d.title, d.blurb, d.style, d.ending, ...d.before, ...d.win, d.S.name, d.S2.name, d.S3.name, d.JS.name, d.X.name, d.S.fx, d.S2.fx, d.X.fx].join(' | ');
    assert.deepEqual(bannedIn(text), [], `${d.id}: ${text}`);
  }
});

test('stage names have no franchise terms', () => {
  for (const s of STAGES) assert.deepEqual(bannedIn(`${s.id} ${s.name}`), [], s.name);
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

test('every fighter is a distinct character: unique names, titles, moves, lines and four colour sets', () => {
  const uniq = (what, f, per = 1) => { const all = ROSTER.flatMap(f); assert.equal(all.length, ROSTER.length * per, what); assert.equal(new Set(all.map(x => String(x).toLowerCase())).size, all.length, `${what} repeat`); };
  uniq('name', d => [d.name]); uniq('title', d => [d.title]); uniq('blurb', d => [d.blurb]); uniq('ending', d => [d.ending]);
  uniq('move names', d => [d.S.name, d.S2.name, d.S3.name, d.JS.name, d.X.name], 5); uniq('lines', d => [...d.before, ...d.win], 5);
  for (const d of ROSTER) assert.equal(PALETTES[d.id].length, 4, d.id);
});

console.log(`\n${passed} passed`);
