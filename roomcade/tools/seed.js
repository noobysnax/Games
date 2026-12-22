// Posts the starter games. Usage: node tools/seed.js <username>
// The account must already exist, so the games belong to someone real. With --demo a local test account is made.
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';

try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* use the real environment */ }

export const GAMES = [
  { file: 'comet-catchers.html', slug: 'comet-catchers', title: 'Comet Catchers', genre: 'party', maxPlayers: 8, tags: ['space', 'arena', 'friends'], controls: ['keyboard', 'touch'], description: 'A 90 second scramble for falling comets. Gold ones are worth five, and a good dash knocks points right out of your friends. Alone? Three bots will take you on.', how: 'Move with WASD, arrow keys or by dragging. Dash with Space or the Dash button. Dash into other players to make them drop comets.' },
  { file: 'four-lanterns.html', slug: 'four-lanterns', title: 'Four Lanterns', genre: 'strategy', maxPlayers: 2, tags: ['board', 'two players', 'quick'], controls: ['mouse', 'touch', 'keyboard'], description: 'Drop lanterns into the frame and be first to line up four, across, up or diagonally. Play a friend online or take on the bot.', how: 'Pick a column to drop your lantern. Block your opponent while you build your own line.' },
  { file: 'lanternvale-slopes.html', slug: 'lanternvale-slopes', title: 'Lanternvale Slopes', genre: 'racing', maxPlayers: 1, tags: ['snowboard', '3d', 'voxel', 'tricks'], controls: ['keyboard', 'touch', 'gamepad'], description: 'Carve down a voxel mountain at golden hour. Hit the rollers, slide the rails, and land the big kicker before the lodge.', how: 'A and D carve, W tucks, S brakes. Hold Space to crouch and let go to jump. Use the arrow keys for grabs in the air. On a phone, use the left stick and buttons.' },
  { file: 'tower-tap.html', slug: 'tower-tap', title: 'Tower Tap', genre: 'arcade', maxPlayers: 1, tags: ['one button', 'high score', 'relaxing'], controls: ['touch', 'mouse', 'keyboard'], description: 'One button, one tower. Drop each sliding block on the last. Miss a little and it gets smaller. Hit it perfectly five times and it grows back.', how: 'Tap, click or press Space to drop the block.' },
  { file: 'ink-tide.html', slug: 'ink-tide', title: 'Ink Tide', genre: 'puzzle', maxPlayers: 1, tags: ['colors', 'levels', 'thinking'], controls: ['touch', 'mouse', 'keyboard'], description: 'Spread your ink from the corner until the whole board is one color, before you run out of moves. Levels keep growing, and everyone gets the same ones.', how: 'Pick a color, or tap a square of that color. Your ink takes over every matching square it touches. Keys 1 to 6 work too.' },
];

export async function seed(app, owner) {
  const { db, cfg, storeVersion } = app.ctx, added = [];
  for (const [i, g] of GAMES.entries()) {
    if (db.get('SELECT 1 x FROM games WHERE slug=?', g.slug)) continue;
    const t = Date.now() - i * 60_000;
    const { id } = db.get(`INSERT INTO games (slug,owner_id,title,description,genre,tags,controls,how_to_play,max_players,ai_tool,status,created_at,published_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,'Claude','live',?,?,?) RETURNING id`, g.slug, owner.id, g.title, g.description, g.genre, JSON.stringify(g.tags), JSON.stringify(g.controls), g.how, g.maxPlayers, t, t, t);
    await storeVersion(id, g.file, fs.readFileSync(path.join(cfg.root, 'seed-games', g.file)));
    const cover = path.join(cfg.root, 'seed-games', g.file.replace('.html', '.jpg'));
    if (fs.existsSync(cover)) { fs.copyFileSync(cover, path.join(cfg.dataDir, 'covers', `${id}.jpg`)); db.run('UPDATE games SET cover=? WHERE id=?', 'seed.jpg', id); }
    added.push(g.title);
  }
  app.ctx.catalog.refreshStats();
  return added;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1])) && process.argv[1].includes('tools')) {
  const app = await createApp(loadConfig());
  const { db, cfg } = app.ctx, demo = process.argv.includes('--demo'), name = demo ? 'demo_player' : process.argv[2];
  if (demo && cfg.production) { console.error('--demo is only for your own computer.'); process.exit(1); }
  if (demo && !db.get('SELECT 1 x FROM users WHERE username=?', name)) {
    db.run('INSERT INTO users (username,email,pass_hash,birth_year,verified,trusted,created_at) VALUES (?,?,?,1990,1,1,?)', name, 'demo@example.com', await hashPassword('try-the-demo'), Date.now());
    console.log('Made a test account. Username: demo_player  Password: try-the-demo');
  }
  const owner = name && db.get('SELECT * FROM users WHERE username=?', name);
  if (!owner) { console.error(name ? `No account named ${name}. Sign up on the site first.` : 'Usage: npm run seed -- <username>   (or --demo on your own computer)'); process.exit(1); }
  const added = await seed(app, owner);
  console.log(added.length ? `Posted: ${added.join(', ')}` : 'The starter games are already there.');
  await app.close();
}
