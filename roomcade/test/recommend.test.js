import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSimilarity, interactionWeight, recommend } from '../server/recommend.js';
import { boot, Person } from './helpers.js';

const OLD = Date.now() - 200 * 86400_000;
const game = (id, genre, over = {}) => ({ id, genre, tags: [], maxPlayers: 1, ownerId: id, title: `G${id}`, popular: 10, players30: 100, publishedAt: OLD, ...over });

test('people who like the same games teach it what goes together', () => {
  const people = new Map();
  for (let i = 0; i < 10; i++) people.set(`a${i}`, new Map([[1, 4], [2, 4]]));
  for (let i = 0; i < 10; i++) people.set(`b${i}`, new Map([[3, 4], [4, 4]]));
  people.set('x', new Map([[1, 1], [4, 1]]));
  const sim = buildSimilarity(people);
  assert.equal(sim.get(1)[0][0], 2); assert.equal(sim.get(3)[0][0], 4);
  // All the same genre and popularity, so only what others played can tell them apart.
  const r = recommend({ games: [1, 2, 3, 4].map((i) => game(i, 'arcade')), similarity: sim, history: new Map([[1, 4]]), exclude: new Set([1]), limit: 3 });
  assert.equal(r[0].id, 2);
  assert.deepEqual(r[0].reason, { kind: 'because', title: 'G1' });
});
test('sign-up interests lead when there is no history yet', () => {
  const r = recommend({ games: [game(1, 'action', { popular: 500 }), game(2, 'puzzle', { popular: 5 }), game(3, 'racing', { popular: 50 })], similarity: new Map(), history: new Map(), interests: ['puzzle'], limit: 3 });
  assert.equal(r[0].id, 2); assert.equal(r[0].reason.kind, 'genre');
});
test('disliked games, your own games and played games stay out', () => {
  const r = recommend({ games: [game(1, 'action'), game(2, 'action', { ownerId: 77 }), game(3, 'action'), game(4, 'action')], similarity: new Map(), history: new Map([[1, -3], [3, 5]]), userId: 77, exclude: new Set([3]), limit: 10 });
  assert.deepEqual(r.map((x) => x.id), [4]);
});
test('new games get a regular place and one genre does not fill the list', () => {
  const games = Array.from({ length: 30 }, (_, i) => game(i + 1, i < 20 ? 'action' : 'puzzle', { popular: 1000 - i }));
  games.push(game(99, 'horror', { popular: 0, players30: 0, publishedAt: Date.now() }));
  const r = recommend({ games, similarity: new Map(), history: new Map([[1, 5]]), exclude: new Set([1]), limit: 10 });
  assert.equal(r[4].id, 99); assert.equal(r[4].reason.kind, 'new');
  assert.ok(r.some((x) => x.id > 20 && x.id < 31));
  assert.equal(new Set(r.map((x) => x.id)).size, 10);
});
test('interaction weights', () => {
  assert.equal(interactionWeight({}), 0);
  assert.ok(interactionWeight({ minutes: 5, vote: -1 }) < 0);
  assert.ok(interactionWeight({ minutes: 500 }) <= 3);
});
test('adults get picks; people under 18 and guests do not', async () => {
  const site = await boot({ reviewMode: 'none' });
  const maker = await new Person(site).member('maker'), adult = await new Person(site).member('adult'), y = new Date().getUTCFullYear();
  const teen = await new Person(site).member('teen', { birthday: `${y - 15}-01-01` });
  for (const t of ['One Game', 'Two Game']) await maker.publish(t);
  assert.equal((await adult.get('/api/home')).data.picks.length, 2);
  assert.equal((await teen.get('/api/home')).data.picks.length, 0);
  assert.equal((await teen.get('/api/home')).data.fresh.length, 2);
  assert.equal((await new Person(site).get('/api/home')).data.picks.length, 0);
  await site.stop();
});
