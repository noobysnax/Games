import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS = [`
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  birth_year INTEGER NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  trusted INTEGER NOT NULL DEFAULT 0,
  banned INTEGER NOT NULL DEFAULT 0,
  interests TEXT NOT NULL DEFAULT '[]',
  color INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE tokens (
  hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT 'other',
  tags TEXT NOT NULL DEFAULT '[]',
  controls TEXT NOT NULL DEFAULT '["keyboard","touch"]',
  how_to_play TEXT NOT NULL DEFAULT '',
  max_players INTEGER NOT NULL DEFAULT 1,
  ai_tool TEXT NOT NULL DEFAULT '',
  how_made TEXT NOT NULL DEFAULT '',
  allow_download INTEGER NOT NULL DEFAULT 1,
  rating TEXT NOT NULL DEFAULT 'everyone',
  status TEXT NOT NULL DEFAULT 'draft',
  status_note TEXT NOT NULL DEFAULT '',
  needs_check INTEGER NOT NULL DEFAULT 0,
  version_id TEXT,
  cover TEXT,
  anon_downloads INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  published_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX games_status ON games(status, published_at);
CREATE INDEX games_owner ON games(owner_id);
CREATE TABLE versions (
  id TEXT PRIMARY KEY, game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  entry TEXT NOT NULL, size INTEGER NOT NULL, offline INTEGER NOT NULL, needs_internet INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX versions_game ON versions(game_id);
CREATE TABLE votes (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  v INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id)
) WITHOUT ROWID;
CREATE INDEX votes_game ON votes(game_id, v);
CREATE TABLE favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id)
) WITHOUT ROWID;
CREATE TABLE downloads (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id)
) WITHOUT ROWID;
CREATE INDEX downloads_game ON downloads(game_id);
CREATE TABLE plays (
  id TEXT PRIMARY KEY,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  viewer TEXT NOT NULL,
  started_at INTEGER NOT NULL, last_at INTEGER NOT NULL, seconds INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX plays_game ON plays(game_id, started_at);
CREATE INDEX plays_user ON plays(user_id, last_at);
CREATE INDEX plays_last ON plays(last_at);
-- One row per online room that ever had two different people in it.
CREATE TABLE together (game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE, at INTEGER NOT NULL);
CREATE INDEX together_at ON together(at);
CREATE TABLE saves (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  data TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id)
) WITHOUT ROWID;
CREATE TABLE scores (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game_id, user_id)
) WITHOUT ROWID;
CREATE INDEX scores_rank ON scores(game_id, score DESC);
CREATE TABLE friends (
  a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accepted INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (a, b)
) WITHOUT ROWID;
CREATE INDEX friends_b ON friends(b);
CREATE TABLE blocks (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, target_id)
) WITHOUT ROWID;
CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '',
  open INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL
);
CREATE INDEX reports_open ON reports(open, at);
CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id INTEGER, action TEXT NOT NULL, target TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE TABLE stats (
  game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  plays INTEGER NOT NULL DEFAULT 0, players_30 INTEGER NOT NULL DEFAULT 0, players_7 INTEGER NOT NULL DEFAULT 0,
  avg_minutes REAL NOT NULL DEFAULT 0, up INTEGER NOT NULL DEFAULT 0, down INTEGER NOT NULL DEFAULT 0,
  quality REAL NOT NULL DEFAULT 0, popular REAL NOT NULL DEFAULT 0, trending REAL NOT NULL DEFAULT 0
);
`];

export function openDb(dataDir) {
  fs.mkdirSync(path.join(dataDir, 'games'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'covers'), { recursive: true });
  const raw = new Database(path.join(dataDir, 'site.db'));
  raw.pragma('journal_mode = WAL');
  raw.pragma('synchronous = NORMAL');
  raw.pragma('foreign_keys = ON');
  raw.pragma('busy_timeout = 5000');
  for (let v = raw.pragma('user_version', { simple: true }); v < MIGRATIONS.length; v++) {
    raw.transaction(() => { raw.exec(MIGRATIONS[v]); raw.pragma(`user_version = ${v + 1}`); })();
  }
  const cache = new Map();
  const st = (sql) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = raw.prepare(sql)));
    return s;
  };
  return {
    raw,
    get: (sql, ...a) => st(sql).get(...a),
    all: (sql, ...a) => st(sql).all(...a),
    run: (sql, ...a) => st(sql).run(...a),
    tx: (fn) => raw.transaction(fn)(),
    close: () => raw.close(),
  };
}
