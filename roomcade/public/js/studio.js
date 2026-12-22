import { act, api, ask, chips, dialog, field, get, go, h, num, onSubmit, S, share, state, title, toast } from './lib.js';
import { GameFrame } from './gameframe.js';
import { kit } from './kit.js';

const STATUS = { draft: 'Draft', pending: 'Being checked', live: 'Live', removed: 'Taken down' };
const send = (method, url, file) => { const f = new FormData(); f.append('file', file); return api(method, url, f); };
function dropzone(label, hint, onFile) {
  const input = h('input', { type: 'file', accept: '.html,.htm,.zip,text/html,application/zip', 'aria-label': label });
  const text = h('strong', { style: 'font-size:20px' }, label), box = h('div.drop', text, h('span.quiet', hint), input);
  for (const [e, on] of [['dragover', 1], ['dragleave', 0], ['drop', 0]]) box.addEventListener(e, () => box.classList.toggle('over', !!on));
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    text.textContent = 'Uploading…'; input.disabled = true;
    try { if (file.size > S.maxMb * 1048576) throw Object.assign(new Error(`That file is over ${S.maxMb} MB. Compress images and audio, then try again.`), { status: 413 }); await onFile(file); } catch (e) { toast(e.message, null, 9000); if (!e.status && !e.offline) console.error(e); } finally { text.textContent = label; input.disabled = false; input.value = ''; }
  });
  return box;
}

export async function studio() {
  title('Post a game');
  const box = h('div.wrap', h('h1', 'Post a game'), h('p', { style: 'margin:14px 0 26px;max-width:60ch;font-size:19px' }, 'Made something with Claude, ChatGPT, Gemini or any other AI? Drop the file here. You get a link anyone can play, on a phone or a computer.'));
  if (!state.me) { box.append(h('div.row', h('a.btn.go.big', { href: '/signup?next=/studio' }, 'Sign up to post'), h('a.btn.big', { href: '/login?next=/studio' }, 'Log in')), h('p', { style: 'margin-top:32px' }, 'Haven’t made one yet? ', h('a', { href: '/make' }, 'Make a game with AI'))); return box; }
  const { games } = await get('/studio');
  box.append(dropzone('Drop your game here, or choose a file', `One .html file, or a .zip with index.html inside. Up to ${S.maxMb} MB.`, async (file) => {
    const r = await send('POST', '/games', file);
    if (r.skipped.length) toast(`Left out ${r.skipped.length} file(s) games can’t use, like ${r.skipped[0]}.`, null, 8000);
    go(`/studio/${r.slug}`);
  }), h('p', { style: 'margin-top:14px' }, 'Haven’t made one yet? ', h('a', { href: '/make' }, 'Make a game with AI')));
  if (games.length) box.append(h('section.shelf', h('h2', 'Your games'), games.map((g) => h('article.mygame', h('img', { src: g.cover, alt: '' }), h('div', h('div.row', h('h3', g.title || 'Untitled'), h('span.tag', { class: g.status }, STATUS[g.status])), g.statusNote && h('p.small', g.statusNote),
    g.publishedAt ? [h('div.nums', { style: 'margin-top:6px' }, [['players in 30 days', g.players], ['plays', g.plays], ['minutes each', g.avgMinutes], ['likes', g.up], ['favorites', g.favorites], ['downloads', g.downloads]].map(([k, v]) => h('span', h('b', num(v)), ` ${k}`))),
      h('div.spark', { role: 'img', 'aria-label': `Players per day over the last 14 days: ${g.daily.join(', ')}` }, g.daily.map((n) => h('i', { style: `height:${Math.round((100 * n) / Math.max(1, ...g.daily))}%`, title: `${n}` })))] : h('p.quiet.small', 'Not published yet')),
  h('div.row', g.status !== 'removed' && h('a.btn', { href: `/studio/${g.slug}` }, 'Edit'), g.status === 'live' && h('button.btn', { onclick: () => share(`Play my game, ${g.title}`, `${S.url}/game/${g.slug}`) }, 'Share'), g.status === 'live' && h('button.btn', { onclick: () => badge(g) }, 'Badge'))))));
  return box;
}

function badge(g) {
  const code = `<a href="${S.url}/game/${g.slug}"><img src="${S.url}/badge.svg" alt="Play on ${S.name}" width="210" height="48"></a>`;
  dialog(h('h2', 'Put a play button on your own page'), h('img', { src: '/badge.svg', alt: '' }), h('p', 'Paste this into your website or GitHub readme.'), h('pre.kit', code), h('button.btn.go', { onclick: async () => { try { await navigator.clipboard.writeText(code); toast('Badge code copied.'); } catch { toast('Select the code and copy it.'); } } }, 'Copy code'));
}

export async function edit({ params }) {
  if (!state.me) return go(`/login?next=${encodeURIComponent(location.pathname)}`, true);
  const { slug } = params, g = (await get(`/games/${slug}`)).game;
  if (!g.mine) return go(`/game/${slug}`, true);
  title(`Edit ${g.title}`);
  const problems = h('div.problems', { hidden: true }, h('strong', 'Problems your game reported'), h('ul', { style: 'padding-left:20px' })), seen = new Set();
  const cover = h('img', { src: g.cover, alt: 'Cover', style: 'width:160px;aspect-ratio:16/10;object-fit:cover;border-radius:5px' }), stage = h('div.stage');
  let frame;
  const run = () => {
    frame?.destroy(); seen.clear(); problems.hidden = true; problems.lastChild.replaceChildren();
    frame = new GameFrame({ mount: stage, src: g.frame, title: g.title, preview: true, name: state.me.username,
      onProblem: (t) => { if (seen.has(t) || seen.size > 20) return; seen.add(t); problems.hidden = false; problems.lastChild.append(h('li', t)); },
      onShot: (img) => (img ? setCover(img) : toast('Could not take a picture of this game. Choose an image instead.')) });
  };
  const setCover = async (image) => { try { cover.src = (await api('PUT', `/games/${slug}/cover`, { image })).cover; toast('Cover saved.'); } catch (e) { toast(e.message); } };
  const pickCover = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      // Redrawing makes it the right shape and drops hidden details like where a photo was taken.
      const b = await createImageBitmap(f), c = h('canvas', { width: 960, height: 600 }), s = Math.max(960 / b.width, 600 / b.height), x = c.getContext('2d');
      x.fillStyle = '#1b1f5e'; x.fillRect(0, 0, 960, 600); x.drawImage(b, (960 - b.width * s) / 2, (600 - b.height * s) / 2, b.width * s, b.height * s);
      setCover(c.toDataURL('image/jpeg', 0.88));
    } catch { toast('That picture could not be read. Try a PNG or JPG.'); }
  } });
  const val = (fd) => ({ title: fd.get('title'), description: fd.get('description'), howToPlay: fd.get('howToPlay'), howMade: fd.get('howMade'), genre: fd.get('genre'), tags: String(fd.get('tags')).split(','), controls: fd.getAll('controls'), maxPlayers: Number(fd.get('maxPlayers')), aiTool: fd.get('aiTool') || undefined, rating: fd.get('rating'), allowDownload: fd.get('allowDownload') === 'on' });
  const select = (name, options, chosen, blank) => { const s = h('select', { name }, blank && h('option', { value: '' }, blank), options.map(([v, t]) => h('option', { value: v }, t))); s.value = chosen ?? ''; return s; };
  const isDraft = g.status === 'draft';
  const form = h('form.stack',
    field('Title', h('input', { name: 'title', value: g.title, required: true, maxlength: 60 })),
    field('Description', h('textarea', { name: 'description', maxlength: 2000, value: g.description }), 'What is it, and what makes it fun?'),
    field('How to play (optional)', h('textarea', { name: 'howToPlay', maxlength: 600, value: g.howToPlay, style: 'min-height:80px' })),
    field('Genre', select('genre', Object.entries(S.genres), g.genre)),
    field('Tags (optional)', h('input', { name: 'tags', value: g.tags.join(', ') }), 'Up to 6, with commas between. For example: space, co-op, pixel.'),
    field('Most players in one room', h('input', { name: 'maxPlayers', type: 'number', min: 1, max: 16, value: g.maxPlayers, required: true }), 'Leave at 1 unless your game uses Arcade to connect players.'),
    h('fieldset', h('legend', 'Works with'), chips('controls', { keyboard: 'Keyboard', mouse: 'Mouse', touch: 'Touch', gamepad: 'Gamepad' }, g.controls)),
    field('Which AI did you use?', select('aiTool', S.tools.map((t) => [t, t]), g.aiTool, 'Pick one')),
    field('How you made it (optional)', h('textarea', { name: 'howMade', maxlength: 4000, value: g.howMade }), 'Share your prompt or what you learned. Other creators love this.'),
    field('Who is it for?', select('rating', [['everyone', 'Everyone'], ['teen', 'Teens and up: cartoon fighting or scary parts']], g.rating)),
    h('label.check', h('input', { type: 'checkbox', name: 'allowDownload', checked: g.allowDownload }), h('span', 'Let people download it and play offline', !g.offline && h('small.quiet', { style: 'display:block' }, 'This game can’t be packed for offline play, so it will stay online only.'))),
    isDraft && h('label.check.f', h('input', { type: 'checkbox', name: 'rights' }), h('span', { style: 'font-weight:400;margin:0' }, 'I made this, I’m allowed to share everything in it, and it follows the ', h('a', { href: '/rules', target: '_blank' }, 'rules'), '.')),
    h('div.row', isDraft ? [h('button.btn.go.big', { name: 'do', value: 'publish' }, 'Publish'), h('button.btn.big', { type: 'button', onclick: act(async () => { await api('PATCH', `/games/${slug}`, val(new FormData(form))); toast('Draft saved.'); }) }, 'Save draft')] : h('button.btn.go.big', 'Save changes')));
  onSubmit(form, async (v, fd) => {
    await api('PATCH', `/games/${slug}`, val(fd));
    if (!isDraft) return toast('Changes saved.');
    const r = await api('POST', `/games/${slug}/publish`, { rights: v.rights === 'on' });
    go(`/game/${r.slug}`);
    toast(r.status === 'live' ? 'Published. Share your link!' : 'Published for checking. We’ll email you when it goes live.', null, 8000);
  });
  const root = h('div.wrap', h('div.row', { style: 'margin-bottom:24px' }, h('h1', g.title || 'Your game'), h('span.tag', { class: g.status }, STATUS[g.status])), g.statusNote && h('p', { style: 'margin-bottom:20px' }, g.statusNote),
    h('div.edit', form, h('div.preview', stage, h('div.row', { style: 'margin-top:12px' }, h('button.btn', { onclick: run }, 'Restart'), h('button.btn', { onclick: () => frame.shot() }, 'Use this moment as the cover'), h('button.btn', { onclick: () => pickCover.click() }, 'Choose a cover'), pickCover),
      h('div.row', { style: 'margin-top:14px;align-items:flex-start' }, cover, h('p.quiet.small', { style: 'flex:1;min-width:180px' }, 'This cover shows everywhere your game does. Play to a good moment, then take the picture.')), problems,
      h('div', { style: 'margin-top:24px' }, dropzone('Upload a new version', 'People see it right away. The address stays the same.', async (file) => { await send('POST', `/games/${slug}/version`, file); toast('New version uploaded.'); go(location.pathname, true); })),
      h('div.row', { style: 'margin-top:18px' }, ['live', 'pending'].includes(g.status) && h('button.btn', { onclick: act(async () => { if (await ask('Take this game offline?', 'It goes back to being a draft. You can publish it again.', 'Take offline')) { await api('POST', `/games/${slug}/unpublish`); go(location.pathname, true); } }) }, 'Take offline'),
        h('button.btn.bad', { onclick: act(async () => { if (await ask('Delete this game?', 'Its plays, scores and saves go with it. This can’t be undone.', 'Delete game')) { await api('DELETE', `/games/${slug}`); go('/studio'); toast('Game deleted.'); } }) }, 'Delete game')))));
  root.cleanup = () => frame?.destroy();
  run();
  return root;
}

export function make() {
  title('Make a game with AI');
  const out = h('pre.kit', { tabindex: 0 }), idea = h('textarea', { name: 'idea', maxlength: 1500, placeholder: 'A game where you deliver pizza by catapult' }), multi = h('input', { type: 'checkbox', name: 'multi' });
  const draw = () => { out.textContent = kit(idea.value.trim(), multi.checked); };
  idea.addEventListener('input', draw); multi.addEventListener('change', draw); draw();
  return h('div.wrap.read', h('h1', 'Make a game with AI'), h('p', { style: 'font-size:19px' }, 'You don’t need to know how to code. Describe your game, copy the instructions into an AI chat, and post what it gives you.'),
    h('h2', '1. Describe your game'), h('div.stack', { style: 'margin-top:12px' }, field('Your idea', idea), h('label.check', multi, h('span', 'Friends can play it together online'))),
    h('h2', '2. Copy this into your AI'), h('p', 'It works with Claude, ChatGPT, Gemini and others.'), h('div', { style: 'margin:12px 0' }, h('button.btn.go', { onclick: async () => { try { await navigator.clipboard.writeText(out.textContent); toast('Instructions copied.'); } catch { getSelection().selectAllChildren(out); toast('Press Ctrl+C or Cmd+C to copy.'); } } }, 'Copy instructions')), out,
    h('h2', '3. Save the game and post it'), h('p', 'Save the AI’s answer as a file named index.html. Post it, try it in the preview, and paste any problem you see back to the AI to fix.'), h('a.btn.go.big', { href: '/studio', style: 'margin-top:16px' }, 'Post your game'));
}
