import { loadConfig } from './config.js';
import { createApp } from './app.js';

try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* no .env file: use the real environment */ }

const cfg = loadConfig();
const app = await createApp(cfg);
await app.listen({ port: cfg.port, host: cfg.host });
console.log(`${cfg.siteName} is running at ${cfg.publicUrl}`);
if (!cfg.smtpUrl) console.log('SMTP_URL is not set: emails are printed here instead of sent.');
if (cfg.backups > 0) app.ctx.backup().catch((e) => console.error('Backup failed', e));
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => app.close().then(() => process.exit(0)));
