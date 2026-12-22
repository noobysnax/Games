// Game listings, popularity numbers and the glue between the database and the recommender.
import { DAY, now, wilson } from './util.js';
import { buildSimilarity, interactionWeight, recommend } from './recommend.js';

export function createCatalog({ db, cfg, live }) {
  let similarity = new Map();

  const SELECT = `SELECT g.*, u.username owner, u.color owner_color, u.banned owner_banned, v.offline, v.needs_internet, v.entry, v.size,
    COALESCE(s.players_30,0) players_30, COALESCE(s.players_7,0) players_7, COALESCE(s.plays,0) plays, COALESCE(s.avg_minutes,0) avg_minutes,
    COALESCE(s.up,0) up, COALESCE(s.down,0) down, COALESCE(s.popular,0) popular, COALESCE(s.trending,0) trending, COALESCE(s.quality,0) quality
    FROM games g JOIN users u ON u.id=g.owner_id LEFT JOIN versions v ON v.id=g.version_id LEFT JOIN stats s ON s.game_id=g.id`;
  const LIVE = `g.status='live' AND u.banned=0`;

  const card = (g) => ({
    slug: g.slug, title: g.title, genre: g.genre, tags: JSON.parse(g.tags), cover: coverUrl(g), owner: g.owner,
    maxPlayers: g.max_players, controls: JSON.parse(g.controls), rating: g.rating, players: g.players_30,
    playing: live.playing(g.id), liked: g.up + g.down >= 5 ? Math.round((100 * g.up) / (g.up + g.down)) : null,
    isNew: g.published_at > now() - 7 * DAY, publishedAt: g.published_at,
  });
  const coverUrl = (g) => `/covers/${g.id}?v=${g.cover || 'auto'}`;

  const ORDER = {
    popular: 's.popular DESC, g.published_at DESC', trending: 's.trending DESC, g.published_at DESC',
    top: 's.quality DESC, s.popular DESC, g.published_at DESC', new: 'g.published_at DESC',
  };
  function list({ sort = 'popular', genre, q, multiplayer, touch, owner, page = 1, size = 24 }) {
    const where = [LIVE], args = [];
    if (genre) { where.push('g.genre=?'); args.push(genre); }
    if (multiplayer) where.push('g.max_players>1');
    if (touch) where.push(`g.controls LIKE '%"touch"%'`);
    if (owner) { where.push('g.owner_id=?'); args.push(owner); }
    for (const word of String(q || '').trim().split(/\s+/).filter(Boolean).slice(0, 6)) {
      const like = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
      where.push(`(g.title LIKE ? ESCAPE '\\' OR g.tags LIKE ? ESCAPE '\\' OR g.description LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\')`);
      args.push(like, like, like, like);
    }
    const rows = db.all(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY ${ORDER[sort] || ORDER.popular}, g.id LIMIT ? OFFSET ?`, ...args, size + 1, (page - 1) * size);
    return { games: rows.slice(0, size).map(card), more: rows.length > size };
  }
  const bySlug = (slug) => db.get(`${SELECT} WHERE g.slug=?`, slug);
  const byId = (id) => db.get(`${SELECT} WHERE g.id=?`, id);

  function refreshStats(t = now()) {
    const agg = new Map();
    const row = (id) => { if (!agg.has(id)) agg.set(id, { plays: 0, p30: 0, p7: 0, sec: 0, n: 0, up: 0, down: 0, heat: 0 }); return agg.get(id); };
    for (const g of db.all('SELECT id FROM games')) row(g.id);
    // A creator playing their own game does not count, and one person counts once a day.
    const days = db.all(`SELECT p.game_id, CAST((? - p.started_at)/${DAY} AS INTEGER) age, COUNT(DISTINCT p.viewer) n, SUM(p.seconds) sec, COUNT(*) c
      FROM plays p JOIN games g ON g.id=p.game_id WHERE p.seconds>=10 AND p.started_at>? AND (p.user_id IS NULL OR p.user_id<>g.owner_id) GROUP BY 1,2`, t, t - 30 * DAY);
    for (const d of days) {
      const a = row(d.game_id);
      a.p30 += d.n; if (d.age < 7) a.p7 += d.n;
      a.sec += Math.min(d.sec, d.n * 3600); a.n += d.n;
      a.heat += d.n * 0.5 ** (d.age / 1.5);
    }
    for (const p of db.all('SELECT game_id, COUNT(*) c FROM plays WHERE seconds>=10 GROUP BY 1')) row(p.game_id).plays = p.c;
    for (const v of db.all('SELECT game_id, SUM(v>0) up, SUM(v<0) down FROM votes GROUP BY 1')) Object.assign(row(v.game_id), { up: v.up, down: v.down });
    db.tx(() => {
      for (const [id, a] of agg) {
        const avg = a.n ? a.sec / a.n / 60 : 0;
        const liking = (a.up + 3) / (a.up + a.down + 5); // starts near 60% and moves as votes arrive
        const boost = (0.5 + liking) * (0.6 + Math.min(avg, 10) * 0.08);
        db.run(`INSERT INTO stats VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(game_id) DO UPDATE SET plays=excluded.plays, players_30=excluded.players_30, players_7=excluded.players_7,
          avg_minutes=excluded.avg_minutes, up=excluded.up, down=excluded.down, quality=excluded.quality, popular=excluded.popular, trending=excluded.trending`,
        id, a.plays, a.p30, a.p7, avg, a.up, a.down, wilson(a.up, a.down), a.p30 * boost, (a.heat * boost) / Math.sqrt(a.p30 + 5));
      }
    });
  }

  const HISTORY = `SELECT user_id, game_id, SUM(minutes) minutes, SUM(vote) vote, SUM(fav) favorite, SUM(dl) download FROM (
      SELECT user_id, game_id, seconds/60.0 minutes, 0 vote, 0 fav, 0 dl FROM plays WHERE user_id IS NOT NULL AND seconds>=10 AND last_at>$since
      UNION ALL SELECT user_id, game_id, 0, v, 0, 0 FROM votes UNION ALL SELECT user_id, game_id, 0, 0, 1, 0 FROM favorites UNION ALL SELECT user_id, game_id, 0, 0, 0, 1 FROM downloads)`;
  function refreshSimilarity() {
    const byPerson = new Map();
    for (const r of db.all(`${HISTORY} GROUP BY 1,2`, { since: now() - 120 * DAY })) {
      if (!byPerson.has(r.user_id)) byPerson.set(r.user_id, new Map());
      byPerson.get(r.user_id).set(r.game_id, interactionWeight(r));
    }
    similarity = buildSimilarity(byPerson);
  }

  const canPersonalize = (user) => !!user && (cfg.personalizeMinors || new Date().getUTCFullYear() - user.birth_year > 18);

  function picksFor(user, limit = 12) {
    if (!canPersonalize(user)) return [];
    const rows = db.all(`${HISTORY} WHERE user_id=$me GROUP BY 2`, { since: now() - 365 * DAY, me: user.id });
    const history = new Map(rows.map((r) => [r.game_id, interactionWeight(r)]));
    const games = db.all(`${SELECT} WHERE ${LIVE}`);
    const full = new Map(games.map((g) => [g.id, g]));
    const picks = recommend({
      games: games.map((g) => ({ id: g.id, genre: g.genre, tags: JSON.parse(g.tags), maxPlayers: g.max_players, ownerId: g.owner_id, title: g.title, popular: g.popular, players30: g.players_30, publishedAt: g.published_at })),
      similarity, history, interests: JSON.parse(user.interests), userId: user.id,
      exclude: new Set(rows.filter((r) => r.minutes >= 1).map((r) => r.game_id)), limit,
    });
    return picks.map((p) => ({ ...card(full.get(p.id)), reason: p.reason }));
  }

  /** Games close to this one. Based on the game, not on who is looking, so everyone gets it. */
  function similarTo(game, limit = 6) {
    const rows = db.all(`${SELECT} WHERE ${LIVE} AND g.id<>?`, game.id);
    const cf = new Map(similarity.get(game.id) || []);
    const tags = new Set(JSON.parse(game.tags).map((t) => t.toLowerCase()));
    return rows.map((g) => ({ g, s: 2 * (cf.get(g.id) || 0) + (g.genre === game.genre ? 1 : 0) + JSON.parse(g.tags).filter((t) => tags.has(t.toLowerCase())).length * 0.5 + ((g.max_players > 1) === (game.max_players > 1) ? 0.4 : 0) + Math.log1p(g.popular) * 0.05 }))
      .sort((a, b) => b.s - a.s).slice(0, limit).map(({ g }) => card(g));
  }

  function recent(userId, limit = 12) {
    return db.all(`${SELECT} JOIN (SELECT game_id, MAX(last_at) t FROM plays WHERE user_id=? AND seconds>=10 GROUP BY 1) r ON r.game_id=g.id WHERE ${LIVE} ORDER BY r.t DESC LIMIT ?`, userId, limit).map(card);
  }
  const saved = (userId, table) => db.all(`${SELECT} JOIN ${table === 'downloads' ? 'downloads' : 'favorites'} f ON f.game_id=g.id AND f.user_id=? WHERE ${LIVE} ORDER BY f.at DESC LIMIT 200`, userId).map(card);

  return { list, bySlug, byId, card, coverUrl, refreshStats, refreshSimilarity, picksFor, canPersonalize, similarTo, recent, saved };
}
