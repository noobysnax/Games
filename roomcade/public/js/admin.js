import { act, api, dialog, field, get, go, h, num, onSubmit, state, title, toast } from './lib.js';

export async function admin() {
  title('Admin');
  if (!state.me) return go('/login?next=/admin', true);
  const d = await get('/admin'), redo = () => go('/admin', true);
  const doGame = (slug, action, note) => api('POST', `/admin/games/${slug}`, { action, note }).then(() => { toast('Done.'); redo(); });
  const withNote = (label, hint, run) => () => {
    const f = h('form.stack', h('h2', label), field('What should they be told?', h('textarea', { name: 'note', maxlength: 500 }), hint), h('div.row', h('button.btn.go', label), h('button.btn', { type: 'button', onclick: () => dl.close() }, 'Cancel')));
    const dl = dialog(f);
    onSubmit(f, async (v) => { await run(v.note); dl.close(); });
  };
  const game = (g, ...buttons) => h('article.mygame', h('img', { src: g.cover, alt: '' }), h('div', h('h3', h('a', { href: `/play/${g.slug}`, target: '_blank' }, g.title)), h('p.small', 'by ', h('a', { href: `/u/${g.owner}`, target: '_blank' }, g.owner), `, made with ${g.aiTool}`), g.statusNote && h('p.small.err', g.statusNote), h('p.small.pre', g.description.slice(0, 400))), h('div.row', buttons));
  const removeBtn = (slug) => h('button.btn.bad', { onclick: withNote('Take down', 'Say which rule it broke.', (n) => doGame(slug, 'remove', n)) }, 'Take down');
  const s = d.stats, r = s.returned;
  return h('div.wrap', h('h1', 'Admin'),
    h('div.nums', { style: 'font-size:17px;margin-top:14px' }, [['accounts', s.users], ['new today', s.usersDay], ['live games', s.games], ['players today', s.playersDay], ['logged-in players this week', s.playersWeek], ['came back the next day', r.made ? `${Math.round((100 * r.back) / r.made)}%` : 'no data'], ['rooms with 2+ people this week', s.togetherWeek], ['connected now', s.sockets], ['open rooms', s.rooms]].map(([k, v]) => h('span', h('b', typeof v === 'number' ? num(v) : v), ` ${k}`))),
    h('section.shelf', h('h2', `Reports (${d.reports.length})`), d.reports.length ? h('ul.people', d.reports.map((x) => h('li', { style: 'align-items:flex-start' }, h('div.who', x.urgent && h('span.tag.removed', `Deal with by ${new Date(x.dueBy).toLocaleString()}`), h('p', h('strong', `R${x.id} ${x.reason}`), x.game && [': ', h('a', { href: `/play/${x.game.slug}`, target: '_blank' }, x.game.title), ` (${x.game.status})`], x.user && [': ', h('a', { href: `/u/${x.user}`, target: '_blank' }, x.user)]), x.detail && h('p.pre.small', x.detail), h('p.quiet.small', `${new Date(x.at).toLocaleString()} ${x.reporter ? `from ${x.reporter}` : 'no account'} ${x.contact}`)),
      h('div.row', x.game && x.game.status !== 'removed' && removeBtn(x.game.slug), x.game?.status === 'pending' && h('button.btn', { onclick: act(() => doGame(x.game.slug, 'restore')) }, 'Put back'), x.user && h('button.btn.bad', { onclick: act(async () => { await api('POST', `/admin/users/${x.user}`, { action: 'ban' }); redo(); }) }, 'Suspend user'), h('button.btn', { onclick: act(async () => { await api('POST', `/admin/reports/${x.id}/close`); redo(); }) }, 'Close report'))))) : h('p.quiet', 'Nothing to deal with.')),
    h('section.shelf', h('h2', `Waiting to go live (${d.pending.length})`), d.pending.length ? d.pending.map((g) => game(g, h('button.btn.go', { onclick: act(() => doGame(g.slug, 'approve')) }, 'Approve'), h('button.btn', { onclick: withNote('Send back', 'Say what to change.', (n) => doGame(g.slug, 'reject', n)) }, 'Send back'), removeBtn(g.slug))) : h('p.quiet', 'No games waiting.')),
    h('section.shelf', h('h2', `New and changed, already live (${d.changed.length})`), d.changed.length ? d.changed.map((g) => game(g, h('button.btn.go', { onclick: act(() => doGame(g.slug, 'checked')) }, 'Looks fine'), removeBtn(g.slug))) : h('p.quiet', 'All checked.')),
    h('section.shelf', h('h2', 'Look up'), onSubmit(h('form.row', { style: 'margin-top:12px;align-items:flex-end' }, field('Username or game address', h('input', { name: 'q', required: true })), h('select', { name: 'action', style: 'width:auto', 'aria-label': 'Action' }, [['ban', 'Suspend user'], ['unban', 'Bring user back'], ['remove', 'Take down game'], ['restore', 'Put game back']].map(([v, t]) => h('option', { value: v }, t))), h('button.btn', 'Do it')), async (v) => {
      const q = v.q.trim().split('/').pop();
      await api('POST', /ban/.test(v.action) ? `/admin/users/${q}` : `/admin/games/${q}`, { action: v.action }); toast('Done.'); redo();
    })),
    h('section.shelf', h('h2', 'Recent actions'), h('ul.people', d.log.map((l) => h('li.small', `${new Date(l.at).toLocaleString()}: ${l.admin || 'deleted user'}, ${l.action} ${l.target} ${l.note}`)))));
}
