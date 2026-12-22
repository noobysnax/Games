import { act, api, dialog, face, get, h, offline, plural, S, share, state, store, title, toast } from './lib.js';
import { GameFrame } from './gameframe.js';
import { reportDialog } from './pages.js';

export async function play({ params, query }) {
  const { slug } = params, d = await get(`/games/${slug}`), g = d.game, room = state.room;
  title(g.title);
  let frame = null, saves = {}, timers = [], off = null, gone = false, playId = null, active = Date.now(), side = null;
  const stage = h('div.stage'), bubbles = h('div.bubbles'), roomBtn = h('button.btn.live.tiny', { hidden: true, onclick: () => panel() });
  const saveKey = `save:${slug}`;
  const bar = h('div.playbar', h('a.btn.tiny', { href: `/game/${slug}`, 'aria-label': 'Leave game' }, 'Leave'), h('strong', g.title), roomBtn, h('button.btn.tiny', { class: 'full', onclick: full }, 'Full screen'));
  const root = h('div.play.dark', bar, stage);
  if (!document.fullscreenEnabled) bar.querySelector('.full').hidden = true;
  function full() {
    if (document.fullscreenElement) return document.exitFullscreen();
    root.requestFullscreen?.().then(() => frame?.el.focus(), () => toast('Full screen is not available here.'));
  }

  // ---- progress ----
  if (state.me) saves = (await get(`/games/${slug}/save`).catch(() => ({ data: null }))).data || store.get(saveKey, {});
  else saves = store.get(saveKey, {});
  const onSave = (data) => { store.set(saveKey, data); if (state.me) api('PUT', `/games/${slug}/save`, { data }).catch(() => {}); };
  let best = d.my?.score ?? -Infinity, scoreTimer = null;
  const onScore = (n) => {
    if (n <= best) return;
    best = n;
    if (!state.me?.verified) return;
    // Games may report on every frame, so send the best one at most every two seconds.
    scoreTimer ||= setTimeout(() => { scoreTimer = null; api('POST', `/games/${slug}/score`, { score: best }).catch(() => {}); }, 2000);
  };
  const beat = () => { if (playId && !document.hidden && Date.now() - active < 180_000) api('POST', `/play/${playId}/beat`).catch(() => {}); };

  // ---- starting ----
  function start(online) {
    if (gone) return;
    stage.querySelector('.lobby')?.remove();
    const box = h('div');
    stage.replaceChildren(box, bubbles);
    frame?.destroy();
    frame = new GameFrame({ mount: box, src: g.frame, title: g.title, name: state.me?.username, saves, room: online ? room : null, onSave: (x) => { saves = x; onSave(x); }, onScore, onActive: () => { active = Date.now(); } });
    if (!playId) api('POST', '/play', { game: slug }).then((r) => {
      playId = r.id;
      timers.push(setTimeout(beat, 12_000), setInterval(beat, 30_000));
    }).catch(() => {});
    if (online) { showRoom(); off?.(); off = room.listen(fromRoom); }
    if (window.innerWidth < 820 && g.controls.length && !g.controls.includes('touch')) toast('This game was made for a keyboard. It may not work well on a phone.');
  }
  const showRoom = () => { roomBtn.hidden = false; roomBtn.textContent = room.joined ? `${plural(room.players.length, 'player')}` : 'Room'; };
  function bubble(text) { const s = h('span', text); bubbles.append(s); setTimeout(() => s.remove(), 3500); while (bubbles.childElementCount > 5) bubbles.firstChild.remove(); }
  function fromRoom(m) {
    if (['join', 'leave', 'room', 'host'].includes(m.t)) { showRoom(); if (side) panel(true); }
    if (m.t === 'join') bubble(`${m.p.name} joined`);
    else if (m.t === 'leave' && m.p) bubble(`${m.p.name} left`);
    else if (m.t === 'emote') bubble(`${room.players.find((p) => p.id === m.f)?.name || 'Player'}  ${m.e}`);
    else if (m.t === 'reconnecting') roomBtn.textContent = 'Reconnecting…';
    else if (m.t === 'offline') { roomBtn.hidden = true; toast('This room has closed. You are playing on your own now.'); }
  }
  async function connect(o) {
    await room.join({ game: slug, ...o });
    if (gone) return room.leave();
    history.replaceState(history.state, '', `/play/${slug}?room=${room.joined.code}`);
    start(true);
    if (room.joined.private && room.players.length === 1) panel();
  }

  // ---- who is here ----
  function panel(refresh) {
    if (side) { side.remove(); side = null; if (!refresh) return frame?.el.focus(); }
    if (!room.joined) return;
    const link = `${S.url}/play/${slug}?room=${room.joined.code}`, me = room.joined.you;
    const inviteList = h('div');
    side = h('aside.side.stack', { 'aria-label': 'Room' },
      h('div.row.between', h('h2', 'Room'), h('button.btn.tiny', { style: 'background:#e4e3f8;color:#1b1f5e', onclick: () => panel() }, 'Close')),
      h('div', h('p.quiet.small', 'Room code'), h('p.code', room.joined.code)),
      h('button.btn.go', { style: 'width:100%', onclick: () => share(`Join me in ${g.title}`, link) }, 'Send invite link'), h('p.quiet.small', 'Friends can join from the link without an account.'),
      h('div.emotes', S.emotes.map((e) => h('button', { 'aria-label': `Send ${e}`, onclick: () => room.send({ t: 'emote', e }) }, e))),
      h('h3', `Players (${room.players.length} of ${room.joined.max})`),
      h('ul.people', room.players.map((p) => h('li', face(p.name, p.color, 's'), h('div.who', p.name, p.id === me && ' (you)'), p.user && p.id !== me && h('button.link.small', { onclick: () => about(p) }, 'Options')))),
      inviteList);
    stage.append(side);
    if (state.me) get('/friends').then(({ friends }) => {
      const here = new Set(room.players.map((p) => p.user)), can = friends.filter((f) => f.online && !here.has(f.username));
      if (can.length) inviteList.append(h('h3', 'Online friends'), h('ul.people', can.map((f) => h('li', face(f.username, f.color, 's'), h('div.who', f.username), h('button.btn.tiny.go', { onclick: (e) => { room.send({ t: 'invite', to: f.username }); e.target.textContent = 'Invited'; e.target.disabled = true; } }, 'Invite')))));
    }).catch(() => {});
  }
  function about(p) {
    const box = dialog(h('h2', p.name), state.me && h('button.btn.go', { onclick: act(async () => { const r = await api('POST', `/friends/${p.user}`); box.close(); toast(r.state === 'friends' ? 'You are now friends.' : 'Friend request sent.'); }) }, 'Add friend'),
      state.me && h('button.btn', { onclick: act(async () => { await api('POST', `/blocks/${p.user}`); box.close(); toast(`${p.name} is blocked. You won’t be matched again.`); }) }, 'Block'), h('button.btn', { onclick: () => { box.close(); reportDialog({ name: p.name, user: p.user }); } }, 'Report'));
  }

  // ---- lobby ----
  function lobby(problem) {
    const note = h('p.err', { role: 'alert', style: 'color:#ffb3cb' }, problem || '');
    const tryTo = (o) => act(async () => { note.textContent = ''; try { await connect(o); } catch (e) { note.textContent = e.message; } });
    const code = h('input', { 'aria-label': 'Room code', placeholder: 'Room code', maxlength: 5, autocapitalize: 'characters', autocomplete: 'off', style: 'color:var(--text);text-transform:uppercase' });
    stage.replaceChildren(h('div.lobby', h('div.stack', h('h1', g.title), h('button.btn.live.big', { onclick: tryTo({ mode: 'create' }) }, 'Play with friends'), h('button.btn.go.big', { onclick: tryTo({ mode: 'quick' }) }, 'Join other players'), h('button.btn.big', { onclick: () => start(false) }, 'Play on your own'),
      h('form.row', { style: 'flex-wrap:nowrap', onsubmit: async (e) => { e.preventDefault(); note.textContent = ''; try { await connect({ mode: 'code', room: code.value.trim() }); } catch (x) { note.textContent = x.message; } } }, code, h('button.btn', { style: 'width:auto' }, 'Join')), note)));
  }
  // Called once this page is on screen and the one before it has let go of the shared connection.
  root.begin = () => {
    if (g.maxPlayers < 2) start(false);
    else if (query.get('room')) connect({ mode: 'code', room: query.get('room') }).catch((e) => lobby(e.message));
    else if (query.get('mode') === 'create') connect({ mode: 'create' }).catch((e) => lobby(e.message));
    else lobby();
  };
  root.cleanup = () => {
    gone = true;
    if (document.fullscreenElement) document.exitFullscreen();
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
    off?.(); if (room.joined) room.leave();

    frame?.destroy();
    if (g.allowDownload && g.offline && playId && !store.get('tip-download') && offline.supported) { store.set('tip-download', 1); toast('Like a game? Download it and play with no connection.', null, 7000); }
  };
  return root;
}
