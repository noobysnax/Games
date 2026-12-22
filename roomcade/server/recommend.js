// Recommendations: "people who played this also played" plus "similar to what you like", with room for new games.
// Pure functions, so they can be tested without a server.

export const interactionWeight = ({ minutes = 0, vote = 0, favorite = 0, download = 0 }) =>
  Math.min(3, Math.log2(1 + minutes)) + (vote > 0 ? 2 : vote < 0 ? -3 : 0) + (favorite ? 2 : 0) + (download ? 1 : 0);

/**
 * Item-to-item cosine similarity from positive interactions.
 * @param {Map<any, Map<number, number>>} byPerson person -> game -> weight
 * @returns {Map<number, [number, number][]>} game -> closest games, best first
 */
export function buildSimilarity(byPerson, { perPerson = 80, keep = 40, shrink = 3 } = {}) {
  const dot = new Map(), norm = new Map();
  for (const games of byPerson.values()) {
    const liked = [...games].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, perPerson);
    // Someone who plays everything says less about any one pair.
    const damp = 1 / Math.sqrt(liked.length || 1);
    for (let i = 0; i < liked.length; i++) {
      const [gi, wi] = liked[i];
      norm.set(gi, (norm.get(gi) || 0) + wi * wi * damp * damp);
      for (let j = i + 1; j < liked.length; j++) {
        const [gj, wj] = liked[j];
        const a = Math.min(gi, gj), b = Math.max(gi, gj);
        let row = dot.get(a);
        if (!row) dot.set(a, (row = new Map()));
        const cell = row.get(b) || [0, 0];
        cell[0] += wi * wj * damp * damp; cell[1]++;
        row.set(b, cell);
      }
    }
  }
  const out = new Map();
  const push = (g, other, s) => { if (!out.has(g)) out.set(g, []); out.get(g).push([other, s]); };
  for (const [a, row] of dot) for (const [b, [d, n]] of row) {
    // Pull scores backed by only a few people toward zero.
    const s = (d / Math.sqrt(norm.get(a) * norm.get(b))) * (n / (n + shrink));
    push(a, b, s); push(b, a, s);
  }
  for (const [g, l] of out) out.set(g, l.sort((x, y) => y[1] - x[1]).slice(0, keep));
  return out;
}

const features = (g) => {
  const f = new Map([[`g:${g.genre}`, 1.6]]);
  for (const t of g.tags) f.set(`t:${t.toLowerCase()}`, 1);
  f.set(g.maxPlayers > 1 ? 'm:multi' : 'm:solo', 0.6);
  return f;
};
const cosine = (a, b) => {
  let d = 0, na = 0, nb = 0;
  for (const [k, v] of a) { na += v * v; if (b.has(k)) d += v * b.get(k); }
  for (const v of b.values()) nb += v * v;
  return na && nb ? d / Math.sqrt(na * nb) : 0;
};

/**
 * @param {object} o
 * @param {{id:number,genre:string,tags:string[],maxPlayers:number,ownerId:number,title:string,popular:number,players30:number,publishedAt:number}[]} o.games live games
 * @param {Map<number, number>} o.history game id -> interaction weight for this person
 * @param {string[]} [o.interests] genres picked at sign-up
 * @returns {{id:number, score:number, reason:{kind:string, title?:string, genre?:string}}[]}
 */
export function recommend({ games, similarity, history, interests = [], userId = null, exclude = new Set(), limit = 12, now = Date.now(), random = Math.random }) {
  const byId = new Map(games.map((g) => [g.id, g]));
  const seeds = [...history].filter(([id, w]) => w > 0 && byId.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 25);
  const disliked = new Set([...history].filter(([, w]) => w < 0).map(([id]) => id));

  const cf = new Map(), because = new Map();
  for (const [seed, w] of seeds) for (const [other, s] of similarity.get(seed) || []) {
    const v = w * s;
    cf.set(other, (cf.get(other) || 0) + v);
    if (!because.has(other) || because.get(other)[1] < v) because.set(other, [seed, v]);
  }
  const cfMax = Math.max(1e-9, ...cf.values());

  const taste = new Map();
  for (const [id, w] of seeds) for (const [k, v] of features(byId.get(id))) taste.set(k, (taste.get(k) || 0) + v * w);
  const heft = seeds.reduce((n, [, w]) => n + w, 0) || 1;
  // Sign-up choices matter most before there is any history, then fade.
  const pull = Math.max(0.3, 4 - seeds.length) * (heft / Math.max(1, seeds.length));
  for (const g of interests) taste.set(`g:${g}`, (taste.get(`g:${g}`) || 0) + 1.6 * pull);

  const popMax = Math.max(1e-9, ...games.map((g) => Math.log1p(g.popular)));
  const known = seeds.length > 0, cfTrust = known ? Math.min(1, cf.size / 5) : 0;
  const scored = games
    .filter((g) => !exclude.has(g.id) && !disliked.has(g.id) && g.ownerId !== userId)
    .map((g) => {
      const c = (cf.get(g.id) || 0) / cfMax, t = taste.size ? cosine(taste, features(g)) : 0, p = Math.log1p(g.popular) / popMax;
      const fresh = Math.exp(-(now - g.publishedAt) / (14 * 86400_000));
      const wc = 0.5 * cfTrust, wt = taste.size ? 0.3 + 0.2 * (1 - cfTrust) : 0;
      const seedFor = because.get(g.id);
      let reason = { kind: 'popular' };
      if (seedFor && c > 0.3) reason = { kind: 'because', title: byId.get(seedFor[0])?.title };
      else if (t > 0.45) reason = { kind: 'genre', genre: g.genre };
      else if (fresh > 0.6 && g.players30 < 20) reason = { kind: 'new' };
      return { g, score: wc * c + wt * t + (1 - wc - wt) * 0.8 * p + 0.06 * fresh, reason };
    });

  // Every fifth place goes to a new game few people have tried, so newcomers can find an audience.
  const newcomers = scored.filter((s) => s.g.players30 < 20 && now - s.g.publishedAt < 45 * 86400_000)
    .map((s) => ({ ...s, reason: { kind: 'new' }, roll: s.score + random() * 0.5 })).sort((a, b) => b.roll - a.roll);
  const out = [], used = new Set(), genres = new Map(), owners = new Map();
  const take = (s) => {
    out.push({ id: s.g.id, score: s.score, reason: s.reason }); used.add(s.g.id);
    genres.set(s.g.genre, (genres.get(s.g.genre) || 0) + 1); owners.set(s.g.ownerId, (owners.get(s.g.ownerId) || 0) + 1);
  };
  while (out.length < limit) {
    if (out.length % 5 === 4) {
      const n = newcomers.find((s) => !used.has(s.g.id));
      if (n) { take(n); continue; }
    }
    let best = null, bestV = -Infinity;
    for (const s of scored) {
      if (used.has(s.g.id)) continue;
      const v = s.score * 0.9 ** (genres.get(s.g.genre) || 0) * 0.8 ** (owners.get(s.g.ownerId) || 0);
      if (v > bestV) { best = s; bestV = v; }
    }
    if (!best) break;
    take(best);
  }
  return out;
}
