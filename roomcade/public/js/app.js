import { add, api, face, get, go, h, offline, S, setNavigate, state, toast } from './lib.js';
import * as P from './pages.js';
import { play } from './play.js';
import { edit, make, studio } from './studio.js';
import { admin } from './admin.js';
import { Room } from './room.js';

const ROUTES = [['/', P.home], ['/games', P.games], ['/game/:slug', P.game], ['/play/:slug', play], ['/library', P.library], ['/friends', P.friends], ['/u/:name', P.user], ['/studio', studio], ['/studio/:slug', edit], ['/make', make],
  ['/login', P.login], ['/signup', P.signup], ['/verify', P.verify], ['/forgot', P.forgot], ['/reset', P.reset], ['/settings', P.settings], ['/admin', admin], ['/report', P.report], ...Object.keys(S.legal).map((k) => [`/${k}`, P.legal])]
  .map(([p, view]) => ({ view, re: new RegExp(`^${p.replace(/:(\w+)/g, '(?<$1>[^/]+)')}/?$`) }));
const $ = (id) => document.getElementById(id), main = $('main');
let turn = 0, current = [];

async function show({ keepScroll } = {}) {
  const mine = ++turn, url = new URL(location.href);
  const hit = ROUTES.find((r) => r.re.test(url.pathname));
  let view;
  try {
    view = hit ? await hit.view({ path: url.pathname, params: { ...hit.re.exec(url.pathname).groups }, query: url.searchParams }) : missing();
  } catch (e) {
    if (e.code === 'login') return go(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, true);
    view = e.status === 404 ? missing(e.message) : e.offline ? h('div.wrap', h('h1', 'You are offline'), h('div.empty', h('p', 'Games you downloaded still work.'), h('a.btn.go', { href: '/library' }, 'Open Library'))) : broken(e);
  }
  if (mine !== turn) { [view].flat().forEach((v) => v?.cleanup?.()); return; }
  if (!view) return; // the page sent us somewhere else
  current.forEach((v) => v?.cleanup?.());
  current = [view].flat();
  document.body.classList.toggle('playing', current.some((v) => v?.classList?.contains('play')));
  main.replaceChildren(); add(main, current);
  current.forEach((v) => v?.begin?.());
  if (!keepScroll) scrollTo(0, 0);
  chrome();
}
const missing = (m) => h('div.wrap', h('h1', 'Nothing here'), h('div.empty', h('p', m || 'That page does not exist.'), h('a.btn.go', { href: '/' }, 'Find a game')));
const broken = (e) => { if (!e.status) console.error(e); return h('div.wrap', h('h1', 'That did not load'), h('div.empty', h('p', e.message), h('button.btn.go', { onclick: () => show() }, 'Try again'))); };

setNavigate((url, replace) => {
  const same = url === location.pathname + location.search;
  if (replace || same) history.replaceState(null, '', url); else history.pushState(null, '', url);
  show({ keepScroll: replace && same });
});
addEventListener('popstate', () => show());
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download') || 'native' in a.dataset) return;
  const u = new URL(a.href);
  if (u.origin !== location.origin || /^\/(api|offline)\//.test(u.pathname) || (u.hash && u.pathname === location.pathname)) return;
  e.preventDefault(); go(u.pathname + u.search);
});

// ---- header, tabs, footer ----
const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
function chrome() {
  const here = location.pathname, me = state.me, n = me?.requests || 0;
  const cur = (p) => (here === p || (p !== '/' && here.startsWith(p)) ? 'page' : null);
  const badge = n > 0 && h('span.badge', { 'aria-label': `${n} friend requests` }, String(n));
  const active = document.activeElement?.closest?.('.search'); // do not steal focus while someone types a search
  if (!active) $('top').replaceChildren(h('div.bar', h('a.logo', { href: '/', 'aria-label': `${S.name} home` }, h('img', { src: '/img/mark.svg', alt: '' }), h('span', S.name)),
    h('nav', { 'aria-label': 'Main' }, [['/games', 'Games'], ['/library', 'Library'], ['/friends', 'Friends'], ['/studio', 'Post a game']].map(([u, t]) => h('a', { href: u, 'aria-current': cur(u) }, t, u === '/friends' && badge))),
    h('form.search', { role: 'search', onsubmit: (e) => { e.preventDefault(); const q = e.target.q.value.trim(); document.activeElement.blur(); go(q ? `/games?q=${encodeURIComponent(q)}` : '/games'); } }, h('input', { name: 'q', type: 'search', placeholder: 'Search games', 'aria-label': 'Search games', value: here === '/games' ? new URLSearchParams(location.search).get('q') || '' : '' })),
    me ? [me.admin && h('a.btn.tiny.hide-s', { href: '/admin' }, 'Admin'), h('a', { href: `/u/${me.username}`, 'aria-label': 'Your profile', style: 'text-decoration:none' }, face(me.username, me.color))] : [h('a.btn', { href: '/login', class: 'hide-s' }, 'Log in'), h('a.btn.go', { href: '/signup' }, 'Sign up')]));
  $('tabs').replaceChildren(...[['/', 'Home', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'], ['/games', 'Games', 'M7 7h10a5 5 0 015 5v0a5 5 0 01-5 5c-2 0-2-2-5-2s-3 2-5 2a5 5 0 01-5-5v0a5 5 0 015-5zM8 10v4M6 12h4M16 12h.01'], ['/studio', 'Post', 'M12 5v14M5 12h14'], ['/library', 'Library', 'M12 4v11M7 11l5 5 5-5M5 20h14'], ['/friends', 'Friends', 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500']]
    .map(([u, t, d]) => h('a', { href: u, 'aria-current': u === '/' ? (here === '/' ? 'page' : null) : cur(u) }, icon(d), t, u === '/friends' && n > 0 && h('span.badge', String(n)))));
  const note = document.getElementById('confirm');
  if (me && !me.verified && !document.body.classList.contains('playing')) {
    if (!note) main.before(h('div.note', { id: 'confirm' }, `Confirm your email to post games and add friends. We sent a link to ${me.email}.`, h('button.link', { onclick: () => api('POST', '/verify/resend').then(() => toast('Sent. Check your spam folder too.'), (e) => toast(e.message)) }, 'Send it again')));
  } else note?.remove();
}
$('foot').append(h('span', S.name), h('a', { href: '/make' }, 'Make a game with AI'), ...Object.entries(S.legal).map(([k, t]) => h('a', { href: `/${k}` }, t)), h('a', { href: '/report' }, 'Report something'));

// ---- live connection ----
const room = (state.room = new Room(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
room.listen((m) => {
  if (m.t === 'presence') { if (location.pathname === '/friends' && !document.querySelector('dialog[open]') && document.activeElement?.tagName !== 'INPUT') show({ keepScroll: true }); return; }
  if (m.t !== 'notify') return;
  if (m.kind === 'invite') toast(`${m.from} wants you in ${m.title}`, { label: 'Join', run: () => go(`/play/${m.game}?room=${m.room}`) }, 15_000);
  else if (m.kind === 'request') { state.me.requests++; chrome(); toast(`${m.from} sent you a friend request`, { label: 'See', run: () => go('/friends') }, 8000); } else if (m.kind === 'accepted') toast(`${m.from} is now your friend`);
});
let who = null;
async function account() {
  // The connection is tied to who is logged in, so start a new one when that changes.
  const name = state.me?.username || null;
  if (name !== who) { who = name; room.close(); if (name) room.connect(); }
  chrome();
}
addEventListener('account', account);

(async () => {
  try { state.me = (await get('/me')).me; } catch { /* offline: carry on as a guest */ }
  await account();
  await show();
  if (offline.supported) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
// Refresh the friend request count when coming back to the tab.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !state.me) return;
  try { const { me } = await get('/me'); if (me) { state.me = me; chrome(); } } catch { /* offline */ }
});
