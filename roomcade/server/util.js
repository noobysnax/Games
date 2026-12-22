import crypto from 'node:crypto';

export const DAY = 86400_000;
export const now = () => Date.now();
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const token = (n = 24) => crypto.randomBytes(n).toString('base64url');

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.statusCode = status; this.extra = extra; }
}
export const fail = (status, message, extra) => { throw new HttpError(status, message, extra); };

export const GENRES = {
  action: 'Action', adventure: 'Adventure', puzzle: 'Puzzle', racing: 'Racing & sports', strategy: 'Strategy',
  party: 'Party', arcade: 'Arcade', simulation: 'Simulation', horror: 'Spooky', other: 'Something else',
};
export const AI_TOOLS = ['Claude', 'ChatGPT', 'Gemini', 'Cursor', 'GitHub Copilot', 'Rosebud', 'Replit', 'v0', 'Several', 'Other'];
export const REPORT_REASONS = {
  sexual: 'Sexual content', minor_safety: 'Endangers a child', nonconsensual: 'Intimate image shared without consent',
  hate: 'Hate or harassment', violence: 'Extreme violence', scam: 'Scam, malware or asks for personal info',
  copyright: 'Copyright or trademark', broken: 'Broken or not a game', other: 'Something else',
};

/** Sliding-window limiter held in memory. Good for one server process, which is what this app is. */
export function createLimiter() {
  const hits = new Map();
  const timer = setInterval(() => {
    const t = now();
    for (const [k, v] of hits) if (v.until < t) hits.delete(k);
  }, 60_000);
  timer.unref();
  return {
    take(key, max, windowMs) {
      const t = now();
      let h = hits.get(key);
      if (!h || h.until < t) hits.set(key, (h = { n: 0, until: t + windowMs }));
      return ++h.n <= max;
    },
    clear: (key) => hits.delete(key),
    stop: () => clearInterval(timer),
  };
}

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
// Matched anywhere, after undoing number swaps and separators.
const ANYWHERE = ['nigger', 'nigga', 'faggot', 'fuck', 'kike', 'whore', 'porn', 'hitler', 'pedophile', 'childlover'];
// Matched only as whole words, because they sit inside ordinary ones.
const WHOLE = ['cunt', 'chink', 'shit', 'bitch', 'dick', 'cock', 'pussy', 'rape', 'rapist', 'nazi', 'slut', 'fag', 'spic', 'tits', 'anal', 'cum', 'penis', 'vagina', 'sex', 'xxx', 'retard', 'pedo'];
export function isRude(text) {
  const swapped = String(text).toLowerCase().normalize('NFKD').replace(/[013457@$!]/g, (c) => LEET[c]);
  const chunks = swapped.split(/\s+/).map((c) => c.replace(/[^a-z]/g, ''));
  if (ANYWHERE.some((w) => chunks.some((c) => c.includes(w)))) return true;
  const words = new Set(swapped.split(/[^a-z]+/));
  return WHOLE.some((w) => words.has(w) || words.has(`${w}s`));
}

export const cleanText = (v, max) => String(v ?? '')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
  .trim().slice(0, max);

export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function wilson(up, down) {
  const n = up + down;
  if (!n) return 0;
  const z = 1.96, p = up / n;
  return (p + z * z / (2 * n) - z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)) / (1 + z * z / n);
}
