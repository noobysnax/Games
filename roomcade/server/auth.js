import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { DAY, fail, now, sha, token } from './util.js';

const scrypt = promisify(crypto.scrypt);
const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_DAYS = 60;

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw.normalize('NFKC'), salt, 32, PARAMS);
  return `s1$${salt.toString('base64')}$${key.toString('base64')}`;
}

let dummy;
export async function checkPassword(pw, stored) {
  // Hash even when there is no such account, so timing does not reveal which emails exist.
  stored ||= (dummy ||= await hashPassword(token()));
  const [, salt, key] = stored.split('$');
  const got = await scrypt(String(pw).normalize('NFKC'), Buffer.from(salt, 'base64'), 32, PARAMS);
  return crypto.timingSafeEqual(got, Buffer.from(key, 'base64'));
}

const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwertyuiop', 'qwerty123', 'iloveyou', '11111111', 'minecraft', 'roblox123', 'letmein123']);
export function validatePassword(pw, username = '') {
  if (typeof pw !== 'string' || pw.length < 8) fail(400, 'Use a password with at least 8 characters.', { field: 'password' });
  if (pw.length > 200) fail(400, 'That password is too long.', { field: 'password' });
  if (COMMON.has(pw.toLowerCase()) || pw.toLowerCase() === username.toLowerCase()) {
    fail(400, 'That password is too easy to guess. Try a few unrelated words.', { field: 'password' });
  }
}

/** Age in whole years from a YYYY-MM-DD birthday, or null when it is not a real past date. */
export function ageFrom(birthday, at = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday || '');
  if (!m) return null;
  const [y, mo, d] = m.slice(1).map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d || date > at || y < 1900) return null;
  const had = at.getUTCMonth() + 1 > mo || (at.getUTCMonth() + 1 === mo && at.getUTCDate() >= d);
  return at.getUTCFullYear() - y - (had ? 0 : 1);
}

export function createAuth(db) {
  return {
    newSession(userId) {
      const t = token(32);
      db.run('INSERT INTO sessions VALUES (?,?,?)', sha(t), userId, now() + SESSION_DAYS * DAY);
      return t;
    },
    userFor(t) {
      if (!t) return null;
      const s = db.get('SELECT * FROM sessions WHERE hash=? AND expires_at>?', sha(t), now());
      if (!s) return null;
      const u = db.get('SELECT * FROM users WHERE id=?', s.user_id);
      return u && !u.banned ? u : null;
    },
    endSession: (t) => t && db.run('DELETE FROM sessions WHERE hash=?', sha(t)),
    endAll: (userId, exceptToken) => db.run('DELETE FROM sessions WHERE user_id=? AND hash<>?', userId, exceptToken ? sha(exceptToken) : ''),
    newToken(userId, kind, ms) {
      const t = token(24);
      db.run('DELETE FROM tokens WHERE user_id=? AND kind=?', userId, kind);
      db.run('INSERT INTO tokens VALUES (?,?,?,?)', sha(t), userId, kind, now() + ms);
      return t;
    },
    useToken(t, kind) {
      const row = db.get('DELETE FROM tokens WHERE hash=? AND kind=? RETURNING *', sha(String(t || '')), kind);
      return row && row.expires_at > now() ? row.user_id : null;
    },
    sweep() {
      db.run('DELETE FROM sessions WHERE expires_at<?', now());
      db.run('DELETE FROM tokens WHERE expires_at<?', now());
    },
  };
}
