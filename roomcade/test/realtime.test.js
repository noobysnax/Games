import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { boot, Person, sleep } from './helpers.js';

let site, a, b, solo;
before(async () => {
  site = await boot({ reviewMode: 'none' });
  a = await new Person(site).member('alice'); b = await new Person(site).member('bob');
  await a.publish('Duel', { maxPlayers: 2 }); await a.publish('Crowd', { maxPlayers: 8 }); solo = (await a.publish('Solo')).slug;
});
after(() => site.stop());
const open = async (p, o) => { const s = p.socket(o); await s.open; await s.next('hello'); return s; };

test('friends meet by code, talk, share state, and late joiners catch up', async () => {
  const s1 = await open(a), s2 = await open(b), guest = await open(new Person(site));
  s1.send({ t: 'join', game: 'crowd', mode: 'create' });
  const r1 = await s1.next('room');
  assert.match(r1.code, /^[A-Z2-9]{5}$/); assert.equal(r1.host, r1.you); assert.equal(r1.players[0].name, 'alice');
  s2.send({ t: 'join', game: 'crowd', mode: 'code', room: r1.code.toLowerCase() });
  const r2 = await s2.next('room'); assert.equal((await s1.next('join')).p.user, 'bob');
  s1.send({ t: 'msg', d: { x: 1 } }); assert.deepEqual(await s2.next('msg'), { t: 'msg', f: r1.you, d: { x: 1 } });
  s2.send({ t: 'state', k: 'turn', v: 3 });
  assert.equal((await s1.next('state')).v, 3); assert.equal((await s2.next('state')).v, 3);
  guest.send({ t: 'join', game: 'crowd', mode: 'code', room: r1.code });
  const r3 = await guest.next('room'); assert.deepEqual(r3.state, { turn: 3 }); assert.match(r3.players[2].name, /^Guest \d{4}$/); assert.equal(r3.players[2].user, undefined);
  s1.send({ t: 'msg', d: 'only bob', to: r2.you }); assert.equal((await s2.next('msg')).d, 'only bob');
  s1.close(); assert.equal((await s2.next('host')).id, r2.you);
  await sleep(50); assert.ok(!guest.log.some((m) => m.t === 'msg'));
  s2.close(); guest.close();
});
test('full rooms, wrong codes and one-player games explain themselves', async () => {
  const s = await Promise.all([open(a), open(b), open(new Person(site))]);
  s[0].send({ t: 'join', game: 'duel', mode: 'create' }); const { code } = await s[0].next('room');
  s[1].send({ t: 'join', game: 'duel', mode: 'code', room: code }); await s[1].next('room');
  for (const [m, want] of [[{ game: 'duel', mode: 'code', room: code }, 'full'], [{ game: 'crowd', mode: 'code', room: code }, 'other_game'], [{ game: 'duel', mode: 'code', room: 'ZZZZZ' }, 'no_room'], [{ game: solo, mode: 'create' }, 'solo'], [{ game: 'nope', mode: 'quick' }, 'no_game']]) {
    s[2].send({ t: 'join', ...m }); assert.equal((await s[2].next('error')).code, want);
  }
  s.forEach((x) => x.close());
});
test('quick match fills public rooms, never private ones, and keeps blocked people apart', async () => {
  const [s1, s2, s3] = await Promise.all([open(a), open(b), open(new Person(site))]);
  s1.send({ t: 'join', game: 'crowd', mode: 'create' }); const priv = await s1.next('room');
  s3.send({ t: 'join', game: 'crowd', mode: 'quick' }); const pub = await s3.next('room'); assert.notEqual(pub.code, priv.code);
  s1.send({ t: 'join', game: 'crowd', mode: 'quick' }); assert.equal((await s1.next('room')).code, pub.code);
  await b.post('/api/blocks/alice');
  s2.send({ t: 'join', game: 'crowd', mode: 'quick' }); assert.notEqual((await s2.next('room')).code, pub.code);
  s2.send({ t: 'join', game: 'crowd', mode: 'code', room: pub.code }); assert.equal((await s2.next('error')).code, 'no_room');
  await b.req('DELETE', '/api/blocks/alice');
  [s1, s2, s3].forEach((x) => x.close());
});
test('a room counts as played together once, and only with two different people', async () => {
  const count = () => site.db.get('SELECT COUNT(*) n FROM together').n, before = count();
  const [s1, tab2] = [await open(a), await open(a)];
  s1.send({ t: 'join', game: 'crowd', mode: 'create' }); const { code } = await s1.next('room');
  tab2.send({ t: 'join', game: 'crowd', mode: 'code', room: code }); await tab2.next('room');
  assert.equal(count(), before);
  for (const who of [b, new Person(site)]) { const s = await open(who); s.send({ t: 'join', game: 'crowd', mode: 'code', room: code }); await s.next('room'); s.close(); }
  assert.equal(count(), before + 1);
  s1.close(); tab2.close();
});
test('a dropped player comes back as the same player with the room intact', async () => {
  const s1 = await open(a);
  s1.send({ t: 'join', game: 'crowd', mode: 'create' }); const r = await s1.next('room');
  s1.send({ t: 'state', k: 'score', v: 9 }); await s1.next('state');
  s1.close(); await sleep(50);
  const again = await open(a);
  again.send({ t: 'join', game: 'crowd', mode: 'code', room: r.code, resume: r.resume });
  const r2 = await again.next('room'); assert.equal(r2.you, r.you); assert.deepEqual(r2.state, { score: 9 });
  again.close();
});
test('a connection from another site never gets your account', async () => {
  const s = a.socket({ origin: 'https://evil.example' }); await s.open;
  assert.match((await s.next('hello')).name, /^Guest/);
  s.close();
});
test('friends: request, accept, see each other online, invite', async () => {
  const s1 = await open(a), s2 = await open(b);
  assert.equal((await a.post('/api/friends/bob')).data.state, 'sent'); assert.equal((await s2.next('notify')).kind, 'request');
  s1.send({ t: 'join', game: 'duel', mode: 'create' }); const r = await s1.next('room');
  s1.send({ t: 'invite', to: 'bob' }); await sleep(60); assert.ok(!s2.log.some((m) => m.kind === 'invite')); // not friends yet
  assert.equal((await b.post('/api/friends/alice')).data.state, 'friends');
  const list = (await b.get('/api/friends')).data.friends; assert.equal(list[0].room, r.code); assert.equal(list[0].title, 'Duel');
  s1.send({ t: 'invite', to: 'bob' }); assert.equal((await s2.next('notify', (m) => m.kind === 'invite')).room, r.code);
  s1.close(); await s2.next('presence', (m) => m.user === 'alice' && !m.online); s2.close();
});
test('blocking is silent to the person who was blocked', async () => {
  await b.post('/api/blocks/alice');
  assert.equal((await a.post('/api/friends/bob')).data.state, 'sent');
  assert.equal((await b.get('/api/friends')).data.incoming.length, 0);
  await b.req('DELETE', '/api/blocks/alice');
});
test('floods and oversized state are cut off', async () => {
  const s1 = await open(a), s2 = await open(b);
  s1.send({ t: 'join', game: 'crowd', mode: 'create' }); const r = await s1.next('room');
  s2.send({ t: 'join', game: 'crowd', mode: 'code', room: r.code }); await s2.next('room');
  for (let i = 0; i < 500; i++) s1.send({ t: 'msg', d: i });
  await sleep(200); assert.ok(s2.log.filter((m) => m.t === 'msg').length < 200);
  for (let i = 0; i < 12; i++) s2.send({ t: 'state', k: `k${i}`, v: 'x'.repeat(7000) });
  assert.equal((await s2.next('error')).code, 'state_full');
  s1.close(); s2.close();
});
test('taking a game down closes its rooms', async () => {
  const s = await open(b); s.send({ t: 'join', game: 'duel', mode: 'create' }); await s.next('room');
  await a.post('/api/games/duel/unpublish'); assert.equal((await s.next('error')).code, 'closed'); s.close();
});
