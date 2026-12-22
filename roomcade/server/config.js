import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export { ROOT };

const list = (v) => (v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export function loadConfig(env = process.env, overrides = {}) {
  const production = env.NODE_ENV === 'production';
  const port = Number(env.PORT || 3000);
  const publicUrl = (env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/+$/, '');
  const cfg = {
    root: ROOT,
    production,
    port,
    host: env.HOST || '0.0.0.0',
    publicUrl,
    dataDir: path.resolve(env.DATA_DIR || path.join(ROOT, 'data')),
    siteName: env.SITE_NAME || 'Roomcade',
    companyName: env.COMPANY_NAME || '',
    companyAddress: env.COMPANY_ADDRESS || '',
    contactEmail: env.CONTACT_EMAIL || '',
    governingLaw: env.GOVERNING_LAW || '',
    adminEmails: list(env.ADMIN_EMAILS),
    smtpUrl: env.SMTP_URL || '',
    mailFrom: env.MAIL_FROM || env.CONTACT_EMAIL || '',
    // all: every new game waits for approval. first: only a creator's first game does. none: nothing does.
    reviewMode: env.REVIEW_MODE || 'first',
    clientIpHeader: (env.CLIENT_IP_HEADER || '').toLowerCase(),
    trustProxy: Number(env.TRUST_PROXY || 0),
    // Under-18s get popular and new lists instead of personal picks unless this is 1. See LAUNCH.md.
    personalizeMinors: env.PERSONALIZE_MINORS === '1',
    blockCountries: list(env.BLOCK_COUNTRIES),
    countryHeader: (env.COUNTRY_HEADER || 'cf-ipcountry').toLowerCase(),
    minAge: Math.max(13, Number(env.MIN_AGE || 13)),
    maxUploadMb: Number(env.MAX_UPLOAD_MB || 40),
    maxGamesPerUser: Number(env.MAX_GAMES_PER_USER || 30),
    backups: Number(env.BACKUPS ?? 7),
    quiet: false,
    ...overrides,
  };
  if (!['all', 'first', 'none'].includes(cfg.reviewMode)) throw new Error('REVIEW_MODE must be all, first or none');
  if (production) {
    const missing = [];
    if (!env.PUBLIC_URL) missing.push('PUBLIC_URL');
    if (!cfg.adminEmails.length) missing.push('ADMIN_EMAILS');
    if (!cfg.contactEmail) missing.push('CONTACT_EMAIL');
    if (missing.length) throw new Error(`Set these before running in production: ${missing.join(', ')}`);
    if (!publicUrl.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(publicUrl)) {
      throw new Error('PUBLIC_URL must start with https:// in production');
    }
  }
  return cfg;
}
