import { act, add, api, ask, chips, date, dialog, face, field, get, go, h, num, offline, onSubmit, plural, S, share, state, title, toast } from './lib.js';

// ---- pieces ----
const why = (r) => r && { because: `Because you played ${r.title}`, genre: `You like ${S.genres[r.genre]?.toLowerCase()} games`, new: 'New, be one of the first', popular: 'Popular with everyone' }[r.kind];
const players = (g) => (g.maxPlayers > 2 ? `Up to ${g.maxPlayers} players` : g.maxPlayers === 2 ? 'Two players' : 'One player');
export const tile = (g) => h('div.tile', h('a.t', { href: `/game/${g.slug}` },
  h('div.pic', h('img', { src: g.cover, alt: '', loading: 'lazy' }), g.playing > 0 && h('span.now', `${num(g.playing)} playing`)),
  h('h3', g.title), g.reason ? h('p.why', why(g.reason)) : h('p', g.liked !== null ? `${g.liked}% like it` : g.isNew ? 'New' : S.genres[g.genre]), h('p', players(g))));
const shelf = (name, games, more, scroll = true) => games.length > 0 && h('section.shelf', h('div.row.between', h('h2', name), more && h('a', { href: more }, 'See all')), h(`div.grid${scroll ? '.side-scroll' : ''}`, games.map(tile)));
const chart = (games) => h('ol.chart', { style: `--rows:${Math.ceil(games.length / 2)}` }, games.map((g, i) => h('li', h('a', { href: `/game/${g.slug}` }, h('b', String(i + 1)), h('img', { src: g.cover, alt: '', loading: 'lazy' }),
  h('div', { style: 'min-width:0' }, h('h3', g.title), h('p', `${S.genres[g.genre]}, by ${g.owner}`)), h('span.count', g.players ? plural(g.players, 'player') : 'New')))));
const empty = (text, label, href) => h('div.empty', h('p', text), label && h('a.btn.go', { href }, label));

export function reportDialog(target) {
  const f = h('form.stack', h('h2', `Report ${target.name}`), h('label.f', h('span', 'What is wrong?'), h('select', { name: 'reason', required: true }, h('option', { value: '' }, 'Pick one'), Object.entries(S.reasons).map(([k, v]) => h('option', { value: k }, v)))),
    field('Anything that helps us check (optional)', h('textarea', { name: 'detail', maxlength: 4000 })), !state.me && field('Your email (optional)', h('input', { name: 'contact', type: 'email' })),
    h('div.row', h('button.btn.go', 'Send report'), h('button.btn', { type: 'button', onclick: () => d.close() }, 'Cancel')));
  const d = dialog(f);
  onSubmit(f, async (v) => { await api('POST', '/report', { ...v, game: target.game, user: target.user }); d.close(); toast('Report sent. Thank you, we will look at it.'); });
}

// ---- home and browsing ----
export async function home() {
  const d = await get('/home');
  title('');
  const star = d.trending[0] || d.popular[0] || d.fresh[0], out = [];
  if (!state.me) {
    out.push(h('section.hero', h('div.wrap', h('div.pitch', h('h1', 'Jump into a game with your friends'), h('p', 'Free, right in your browser. Every game here was made by someone using AI, and you can post yours too.'), h('div.row', h('a.btn.go.big', { href: star ? `/play/${star.slug}` : '/games' }, 'Play now'), h('a.btn.big', { href: '/studio' }, 'Post a game'))),
      star && h('a.feature', { href: `/game/${star.slug}` }, h('img', { src: star.cover, alt: '' }), h('div.cap', h('div', h('strong', star.title), h('small', `Trending now, by ${star.owner}`)), h('span.btn.live', 'See game'))))));
  }
  const body = h('div.wrap');
  add(body, [
    shelf('Jump back in', d.recent), shelf('Picked for you', d.picks, null, false),
    d.popular.length > 0 && h('section.shelf', h('div.row.between', h('h2', 'Most popular'), h('a', { href: '/games?sort=popular' }, 'See all')), chart(d.popular)),
    shelf('Play with friends', d.multiplayer, '/games?multiplayer=1'), shelf('Climbing fast', d.trending, '/games?sort=trending'), shelf('Just posted', d.fresh, '/games?sort=new'),
    !d.popular.length && empty('No games yet. Post the first one.', 'Post a game', '/studio'),
  ]);
  if (state.me && !state.me.personalized && d.recent.length === 0 && d.popular.length) body.prepend(h('h1', `Hi, ${state.me.username}`));
  out.push(body);
  return out;
}

export async function games({ query }) {
  const sort = query.get('sort') || 'popular', q = query.get('q') || '';
  title(q ? `Search: ${q}` : 'All games');
  const link = (ch) => { const p = new URLSearchParams(query); p.delete('page'); for (const [k, v] of Object.entries(ch)) if (v) p.set(k, v); else p.delete(k); return `/games${p.size ? `?${p}` : ''}`; };
  const chip = (label, on, ch) => h('a.chip', { href: link(ch), 'aria-current': on ? 'true' : null }, label);
  const list = h('div.grid'), more = h('button.btn', { hidden: true }, 'Show more');
  let page = 0;
  const load = async () => {
    const p = new URLSearchParams(query); p.set('page', ++page);
    const d = await get(`/games?${p}`);
    list.append(...d.games.map(tile)); more.hidden = !d.more;
    return d.games.length;
  };
  more.addEventListener('click', act(load));
  const n = await load();
  const genre = query.get('genre') || '';
  return h('div.wrap.stack', h('h1', q ? `Games matching “${q}”` : 'All games'),
    h('div.chips', chip('Popular', sort === 'popular', { sort: '' }), chip('Trending', sort === 'trending', { sort: 'trending' }), chip('Top rated', sort === 'top', { sort: 'top' }), chip('New', sort === 'new', { sort: 'new' })),
    h('div.row', h('select', { 'aria-label': 'Genre', style: 'width:auto', onchange: (e) => go(link({ genre: e.target.value })) }, h('option', { value: '' }, 'Every genre'), Object.entries(S.genres).map(([k, v]) => { const o = h('option', { value: k }, v); o.selected = k === genre; return o; })),
      chip('Multiplayer', query.get('multiplayer'), { multiplayer: query.get('multiplayer') ? '' : '1' }), chip('Works on phones', query.get('touch'), { touch: query.get('touch') ? '' : '1' })),
    n ? list : empty(q ? 'Nothing matches that. Try fewer words, or browse everything.' : 'No games here yet.', 'Show all games', '/games'), more);
}

export async function game({ params }) {
  const slug = params.slug, d = await get(`/games/${slug}`), g = d.game;
  title(g.title);
  const my = d.my || { vote: 0 };
  const voteBtn = (v, label) => h('button.btn', { class: my.vote === v ? 'on' : '', 'aria-pressed': String(my.vote === v), onclick: act(async () => {
    const r = await api('POST', `/games/${slug}/vote`, { v: my.vote === v ? 0 : v });
    my.vote = r.vote; Object.assign(g, { up: r.up, down: r.down }); votes.replaceChildren(voteBtn(1, 'Like'), voteBtn(-1, 'Dislike'));
  }) }, label, h('span', num(v > 0 ? g.up : g.down)));
  const votes = h('div.row', voteBtn(1, 'Like'), voteBtn(-1, 'Dislike'));
  const fav = h('button.btn', { class: my.favorite ? 'on' : '', 'aria-pressed': String(!!my.favorite), onclick: act(async () => {
    my.favorite = (await api('POST', `/games/${slug}/favorite`, { on: !my.favorite })).favorite;
    fav.classList.toggle('on', my.favorite); fav.setAttribute('aria-pressed', my.favorite); fav.textContent = my.favorite ? 'Favorited' : 'Favorite';
  }) }, my.favorite ? 'Favorited' : 'Favorite');
  const live = g.status === undefined || g.status === 'live';
  const words = { keyboard: 'keyboard', mouse: 'mouse', touch: 'touch', gamepad: 'gamepad' };
  return [
    g.status && !live && h('div.note', g.status === 'pending' ? 'Only you can see this. It goes live after a quick check.' : 'This is a draft. Only you can see it.', g.mine && h('a.btn.tiny', { href: `/studio/${slug}` }, 'Edit')),
    h('section.gamehead', h('div.wrap', h('img.cover', { src: g.cover, alt: '' }), h('div.panel.dark',
      h('div', h('h1', g.title), h('p.quiet', { style: 'margin-top:8px' }, 'by ', h('a', { href: `/u/${g.owner}` }, g.owner))),
      h('p.quiet', [g.playing > 0 && `${num(g.playing)} playing now. `, `${plural(g.plays, 'play')}.`, g.liked !== null && ` ${g.liked}% like it.`]),
      h('div.playbtns', h('a.btn.go.big', { href: `/play/${slug}` }, 'Play'), g.maxPlayers > 1 && h('a.btn.live.big', { href: `/play/${slug}?mode=create` }, 'Play with friends')),
      votes, h('div.row', fav, h('button.btn', { onclick: () => share(`Play ${g.title} with me`, `${S.url}/game/${slug}`) }, 'Share'), g.allowDownload && g.offline && h('button.btn', { onclick: () => download(g) }, 'Download'))))),
    h('div.wrap', h('div.cols',
      h('div.stack', h('h2', 'About'), h('p.pre', g.description || 'No description yet.'), g.howToPlay && [h('h2', { style: 'margin-top:28px' }, 'How to play'), h('p.pre', g.howToPlay)], g.howMade && [h('h2', { style: 'margin-top:28px' }, 'How it was made'), h('p.pre', g.howMade)],
        g.tags.length > 0 && h('div.chips', { style: 'margin-top:24px' }, g.tags.map((t) => h('a.chip', { href: `/games?q=${encodeURIComponent(t)}` }, t)))),
      h('div.stack', h('dl.facts', [['Genre', S.genres[g.genre]], ['Players', g.maxPlayers > 1 ? `1 to ${g.maxPlayers}` : '1'], ['Controls', g.controls.map((c) => words[c]).join(', ')], ['Made with', g.aiTool || 'AI'], ['For', g.rating === 'teen' ? 'Teens and up' : 'Everyone'], ['Updated', date(g.updatedAt)]].map(([k, v]) => [h('dt', k), h('dd', v)])),
        d.scores.length > 0 && [h('h2', { style: 'margin-top:32px' }, 'High scores'), h('ol.scores', d.scores.map((s, i) => h('li', h('span', `${i + 1}. `, h('a', { href: `/u/${s.username}` }, s.username)), h('b', num(s.score)))))],
        h('p', { style: 'margin-top:28px' }, h('button.link', { onclick: () => reportDialog({ name: g.title, game: slug }) }, 'Report this game')))),
    shelf('More like this', d.similar)),
  ];
}

export function download(g) {
  const kept = offline.has(g.slug);
  const d = dialog(h('h2', `Download ${g.title}`),
    offline.supported && [h('p', 'Keep it on this phone or computer and play from your Library, even with no connection.'), h('button.btn.go', { onclick: act(async () => { await offline.keep(g); d.close(); toast(`${g.title} is in your Library.`, { label: 'Open Library', run: () => go('/library') }); }) }, kept ? 'Download again' : 'Save to this device')],
    h('p', 'Or get it as one file for a computer. Double-click it to play.'), h('a.btn', { href: `/api/games/${g.slug}/download`, download: `${g.slug}.html`, onclick: () => setTimeout(() => d.close(), 300) }, 'Get the file'),
    g.maxPlayers > 1 && h('p.quiet.small', 'Both kinds can still join friends online with a room code.'), g.needsInternet && h('p.quiet.small', 'This game loads a code library from the internet, so it may not start with no connection.'));
}

// ---- library, friends, people ----
export async function library() {
  title('Library');
  const kept = offline.list();
  let d = null;
  if (state.me) try { d = await get('/library'); } catch (e) { if (!e.offline) throw e; }
  const box = h('div.wrap', h('h1', 'Library'));
  add(box, [
    h('section.shelf', { style: 'margin-top:28px' }, h('h2', { style: 'margin-bottom:16px' }, 'On this device'), kept.length ? h('div.grid', kept.map((g) => h('div.tile', h('a.t', { href: `/offline/${g.slug}`, 'data-native': '' }, h('div.pic', h('img', { src: g.cover, alt: '' })), h('h3', g.title), h('p', g.needsInternet ? 'May need a connection' : 'Plays offline')),
      h('button.link.small', { onclick: act(async () => { await offline.drop(g.slug); go('/library', true); }) }, 'Remove from device')))) : h('p.quiet', 'Nothing downloaded here yet. Open a game and choose Download.')),
    d && shelf('Favorites', d.favorites, null, false), d && shelf('Played recently', d.recent, null, false), d && shelf('Everything you downloaded', d.downloads, null, false),
    !state.me && navigator.onLine && empty('Log in to keep favorites and progress on every device.', 'Log in', '/login?next=/library'),
  ]);
  return box;
}

const person = (p, sub, ...buttons) => h('li', face(p.username, p.color), h('div.who', h('a', { href: `/u/${p.username}` }, p.username), sub && h('p.quiet.small', sub)), h('div.row', buttons));
export async function friends() {
  title('Friends');
  if (!state.me) return h('div.wrap', h('h1', 'Friends'), empty('Log in to add friends, see when they are playing, and jump into their games.', 'Log in', '/login?next=/friends'));
  const d = await get('/friends');
  const redo = () => go('/friends', true);
  const btn = (label, method, url, cls = '') => h('button.btn.tiny', { class: cls, onclick: act(async () => { await api(method, url); redo(); }) }, label);
  const form = onSubmit(h('form.stack', field('Add a friend by username', h('input', { name: 'name', required: true, autocomplete: 'off', autocapitalize: 'none', maxlength: 20 })), h('button.btn.go', 'Send request')), async (v) => { const r = await api('POST', `/friends/${encodeURIComponent(v.name.trim())}`); toast(r.state === 'friends' ? 'You are now friends.' : 'Request sent.'); redo(); });
  d.friends.sort((a, b) => !!b.game - !!a.game || b.online - a.online);
  const box = h('div.wrap', h('h1', 'Friends'));
  return add(box, [h('div.cols', { style: 'margin-top:24px' }, h('div',
    d.incoming.length > 0 && h('section', { style: 'margin-bottom:32px' }, h('h2', 'Friend requests'), h('ul.people', d.incoming.map((p) => person(p, null, btn('Accept', 'POST', `/friends/${p.username}`, 'go'), btn('Decline', 'DELETE', `/friends/${p.username}`))))),
    d.friends.length ? h('ul.people', d.friends.map((p) => person(p, p.game ? h('span.on-dot', `Playing ${p.title}`) : p.online ? h('span.on-dot', 'Online') : 'Offline', p.room && h('a.btn.live.tiny', { href: `/play/${p.game}?room=${p.room}` }, 'Join')))) : h('p.quiet', 'No friends here yet. Add someone by username, or start a room in any multiplayer game and send them the link. They don’t need an account to join.')),
  h('div.stack', form, d.outgoing.length > 0 && [h('h3', { style: 'margin-top:32px' }, 'Waiting for an answer'), h('ul.people', d.outgoing.map((p) => person(p, null, btn('Cancel', 'DELETE', `/friends/${p.username}`))))],
    d.blocked.length > 0 && [h('h3', { style: 'margin-top:32px' }, 'Blocked'), h('ul.people', d.blocked.map((p) => person(p, null, btn('Unblock', 'DELETE', `/blocks/${p.username}`))))]))]);
}

export async function user({ params }) {
  const p = await get(`/users/${encodeURIComponent(params.name)}`);
  title(p.username);
  const redo = () => go(location.pathname, true), url = `/friends/${p.username}`;
  const b = (label, cls, method, to) => h(`button.btn${cls}`, { onclick: act(async () => { await api(method, to); redo(); }) }, label);
  const rel = { none: () => b('Add friend', '.go', 'POST', url), sent: () => b('Cancel request', '', 'DELETE', url), incoming: () => b('Accept friend request', '.go', 'POST', url), friends: () => h('button.btn', { onclick: act(async () => { if (await ask('Remove friend?', `${p.username} will no longer see when you are online.`, 'Remove')) { await api('DELETE', url); redo(); } }) }, 'Remove friend'), blocked: () => b('Unblock', '', 'DELETE', `/blocks/${p.username}`), me: () => h('a.btn', { href: '/settings' }, 'Settings') }[p.relation];
  return h('div.wrap', h('div.row', { style: 'gap:18px' }, face(p.username, p.color, 'l'), h('div', h('h1', p.username), h('p.quiet', `Joined ${date(p.joined)}`))), h('div.row', { style: 'margin:22px 0 40px' }, rel(),
    !['me', 'blocked'].includes(p.relation) && state.me && h('button.btn', { onclick: act(async () => { if (await ask(`Block ${p.username}?`, 'You won’t be put in the same rooms, and they can’t add or invite you.', 'Block')) { await api('POST', `/blocks/${p.username}`); redo(); } }) }, 'Block'),
    p.relation !== 'me' && h('button.link', { onclick: () => reportDialog({ name: p.username, user: p.username }) }, 'Report')),
  p.games.length ? shelf('Games', p.games, null, false) : h('p.quiet', p.relation === 'me' ? 'You have not posted a game yet.' : 'No games posted yet.'));
}

// ---- accounts ----
const nextUrl = (q) => { const n = q.get('next') || '/'; return /^\/(?![/\\])/.test(n) ? n : '/'; };
const signedIn = (me, to) => { state.me = me; dispatchEvent(new Event('account')); go(to, true); };
const password = (name, auto) => h('input', { name, type: 'password', required: true, autocomplete: auto, minlength: auto === 'new-password' ? 8 : null });

export function login({ query }) {
  title('Log in');
  const f = onSubmit(h('form.stack', field('Username or email', h('input', { name: 'login', required: true, autocomplete: 'username', autocapitalize: 'none' })), field('Password', password('password', 'current-password')), h('button.btn.go.big', 'Log in')), async (v) => signedIn((await api('POST', '/login', v)).me, nextUrl(query)));
  return h('div.wrap.narrow.stack', h('h1', 'Log in'), f, h('p', h('a', { href: '/forgot' }, 'Forgot your password?')), h('p', 'New here? ', h('a', { href: `/signup?next=${encodeURIComponent(nextUrl(query))}` }, 'Sign up')));
}
export function signup({ query }) {
  title('Sign up');
  const f = onSubmit(h('form.stack', field('Username', h('input', { name: 'username', required: true, autocomplete: 'username', autocapitalize: 'none', maxlength: 20 }), 'Everyone can see this. Don’t use your real name.'), field('Email', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })), field('Password', password('password', 'new-password'), 'At least 8 characters.'),
    field('Birthday', h('input', { name: 'birthday', type: 'date', required: true, autocomplete: 'bday', max: new Date().toISOString().slice(0, 10), min: '1900-01-01' })),
    h('fieldset', h('legend', 'What do you like to play? (optional)'), chips('interests', S.genres, [])),
    h('label.check.f', h('input', { type: 'checkbox', name: 'agree', required: true }), h('span', { style: 'font-weight:400;margin:0' }, 'I agree to the ', h('a', { href: '/terms', target: '_blank' }, 'terms'), ' and ', h('a', { href: '/privacy', target: '_blank' }, 'privacy policy'), '.')),
    h('button.btn.go.big', 'Sign up')), async (v, fd) => { const r = await api('POST', '/signup', { ...v, interests: fd.getAll('interests'), agree: v.agree === 'on' }); toast(`Welcome. We sent a link to ${r.me.email} to confirm your email.`, null, 8000); signedIn(r.me, nextUrl(query)); });
  return h('div.wrap.narrow.stack', h('h1', 'Sign up'), f, h('p', 'Have an account? ', h('a', { href: `/login?next=${encodeURIComponent(nextUrl(query))}` }, 'Log in')));
}
export async function verify({ query }) {
  title('Confirm your email');
  // A button, not automatic: mail scanners open links and would use it up.
  const box = h('div.wrap.narrow.stack', h('h1', 'Confirm your email'));
  return add(box, [h('button.btn.go.big', { onclick: act(async () => {
    await api('POST', '/verify', { token: query.get('token') });
    state.me = (await get('/me')).me; dispatchEvent(new Event('account'));
    box.replaceChildren(h('h1', 'Email confirmed'), h('p', 'You can post games, add friends and get on the high score lists.'), h('a.btn.go', { href: '/' }, 'Find a game'));
  }) }, 'Confirm')]);
}
export function forgot() {
  title('Reset your password');
  const box = h('div.wrap.narrow.stack', h('h1', 'Reset your password'));
  return add(box, [onSubmit(h('form.stack', field('Email', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })), h('button.btn.go', 'Send reset link')), async (v) => { await api('POST', '/forgot', v); box.replaceChildren(h('h1', 'Check your email'), h('p', `If ${v.email} has an account, a reset link is on its way. It works for 1 hour.`)); })]);
}
export function reset({ query }) {
  title('Choose a new password');
  return h('div.wrap.narrow.stack', h('h1', 'Choose a new password'), onSubmit(h('form.stack', field('New password', password('password', 'new-password'), 'At least 8 characters.'), h('button.btn.go', 'Save password')), async (v) => { const r = await api('POST', '/reset', { ...v, token: query.get('token') }); toast('Password saved.'); signedIn(r.me, '/'); }));
}
export function settings() {
  title('Settings');
  if (!state.me) return go('/login?next=/settings', true);
  const me = state.me;
  const saved = (r) => { state.me = r.me; dispatchEvent(new Event('account')); };
  return h('div.wrap.read', h('h1', 'Settings'), h('p.quiet', { style: 'margin-top:8px' }, `${me.username}, ${me.email}`),
    !me.verified && h('p', 'Your email is not confirmed yet. ', h('button.link', { onclick: act(async () => { await api('POST', '/verify/resend'); toast(`Sent to ${me.email}.`); }) }, 'Send the link again')),
    h('h2', 'Your color'), h('div.chips', { style: 'margin-top:12px' }, Array.from({ length: 8 }, (_, i) => h('button.btn', { style: 'padding:4px;min-height:48px', class: i === me.color ? 'on' : '', 'aria-label': `Color ${i + 1}`, 'aria-pressed': String(i === me.color), onclick: act(async () => { saved(await api('PATCH', '/me', { color: i })); go('/settings', true); }) }, face(me.username, i)))),
    h('h2', 'Games you like'), h('p.quiet', me.personalized ? 'We use these to pick games for your home page.' : 'Used for picks on your home page once you are over 18.'), onSubmit(h('form.stack', { style: 'margin-top:12px' }, chips('interests', S.genres, me.interests), h('button.btn', 'Save')), async (v, fd) => { saved(await api('PATCH', '/me', { interests: fd.getAll('interests') })); toast('Saved.'); }),
    h('h2', 'Change password'), onSubmit(h('form.stack', { style: 'margin-top:12px' }, field('Current password', password('password', 'current-password')), field('New password', password('newPassword', 'new-password')), h('button.btn', 'Change password')), async (v) => { await api('PATCH', '/me', v); toast('Password changed. Other devices were logged out.'); }),
    h('h2', 'Your data'), h('div.row', { style: 'margin-top:12px' }, h('a.btn', { href: '/api/me/export', download: '' }, 'Download my data'), h('button.btn', { onclick: act(async () => { await api('POST', '/logout'); signedIn(null, '/'); }) }, 'Log out')),
    h('h2', 'Delete account'), h('p', 'This removes your profile, games, saves and friends for good.'), h('button.btn.bad', { style: 'margin-top:12px', onclick: () => {
      const f = h('form.stack', h('h2', 'Delete your account?'), h('p', 'Your games will disappear for everyone. This can’t be undone.'), field('Password', password('password', 'current-password')), h('div.row', h('button.btn.bad', 'Delete account'), h('button.btn', { type: 'button', onclick: () => d.close() }, 'Cancel')));
      const d = dialog(f);
      onSubmit(f, async (v) => { await api('DELETE', '/me', v); d.close(); toast('Account deleted.'); signedIn(null, '/'); });
    } }, 'Delete account'));
}

// ---- information ----
export async function legal({ path }) {
  const p = await get(`/legal${path}`);
  title(p.title);
  const body = h('div');
  body.innerHTML = p.html; // written by us on the server, never by users
  return h('div.wrap.read', h('h1', p.title), body);
}
export function report({ query }) {
  title('Report something');
  const reason = query.get('reason'), box = h('div.wrap.read');
  const sel = h('select', { name: 'reason', required: true }, h('option', { value: '' }, 'Pick one'), Object.entries(S.reasons).map(([k, v]) => h('option', { value: k }, v)));
  if (S.reasons[reason]) sel.value = reason;
  const extra = h('p.quiet'), tell = () => { extra.textContent = { nonconsensual: 'We remove these within 48 hours. Include the link, how you know the person did not agree (one sentence is enough), and type your full name as a signature.', copyright: 'Include your name and address, what was copied, the link, and the two statements listed on our Copyright page.' }[sel.value] || ''; };
  sel.addEventListener('change', tell); tell();
  return add(box, [h('h1', 'Report something'), h('p', 'You don’t need an account. If someone is in danger, call your local emergency number first.'), onSubmit(h('form.stack', { style: 'margin-top:24px' }, h('label.f', h('span', 'What is wrong?'), sel), extra, field('What should we look at?', h('textarea', { name: 'detail', required: true, maxlength: 4000 }), 'Paste the link to the game or profile.'), field('Your email', h('input', { name: 'contact', type: 'email', value: state.me?.email || '', required: true }), 'So we can tell you what we did.'), h('button.btn.go', 'Send report')), async (v) => {
    const m = /\/(?:game|play)\/([a-z0-9-]+)/.exec(v.detail), u = /\/u\/([A-Za-z0-9_]+)/.exec(v.detail);
    const { ref } = await api('POST', '/report', { ...v, game: m?.[1], user: u?.[1] });
    box.replaceChildren(h('h1', 'Report sent'), h('p', `Your report number is ${ref}. Keep it in case you need to ask about it.`), h('p', `Thank you. We will write to ${v.contact} if we need more.`));
  })]);
}
