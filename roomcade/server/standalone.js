// Builds the single page someone gets when they download a game. It holds the game, runs it in the same
// sandbox as the site, and can still join online rooms.
import fs from 'node:fs';
import path from 'node:path';
import { injectHead } from './bundle.js';
import { escapeHtml } from './util.js';

const src = (root, f) => fs.readFileSync(path.join(root, 'public', f), 'utf8');
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function standalonePage(cfg, g, packed, { site }) {
  const strip = (s) => s.replace(/^export /gm, '');
  const html = injectHead(packed, `<script>${src(cfg.root, 'sdk.js')}</script>`);
  const info = { slug: g.slug, title: g.title, max: g.maxPlayers, ws: `${cfg.publicUrl.replace(/^http/, 'ws')}/ws`, page: `${cfg.publicUrl}/game/${g.slug}`, play: `${cfg.publicUrl}/play/${g.slug}`, site };
  const back = site ? `<a href="/library">Library</a>` : `<a href="${escapeHtml(info.page)}" target="_blank" rel="noopener">${escapeHtml(cfg.siteName)}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(g.title)}</title>
<style>${src(cfg.root, 'css/standalone.css')}</style>
</head>
<body>
<header><strong>${escapeHtml(g.title)}</strong><span>by ${escapeHtml(g.owner)}</span><span id="room"></span><button id="menu" type="button" hidden>Change mode</button>${back}</header>
<main id="stage">
<div id="start" hidden>
<h1>${escapeHtml(g.title)}</h1>
<button id="solo" type="button">Play on your own</button>
<fieldset id="net"><legend>Play online with friends</legend>
<button id="make" type="button">Start a room</button>
<form id="join"><label for="code">Or enter a friend’s room code</label><div><input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" required><button>Join</button></div></form>
</fieldset>
<p id="note" role="status"></p>
</div>
</main>
<script type="application/json" id="info">${json(info)}</script>
<script type="application/json" id="game">${json(html)}</script>
<script>
${strip(src(cfg.root, 'js/room.js'))}
${strip(src(cfg.root, 'js/gameframe.js'))}
${src(cfg.root, 'js/standalone-main.js')}
</script>
</body>
</html>
`;
}
