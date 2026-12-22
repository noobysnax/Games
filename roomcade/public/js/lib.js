// Small shared toolkit: DOM building, server calls, messages, and shared state.
export const S = JSON.parse(document.getElementById('settings').textContent);
export const state = { me: null, room: null };

/** h('a.btn', { href, onclick }, 'text', child) makes an element. Text is always text, never HTML. */
export function h(spec, props, ...kids) {
  if (props instanceof Node || typeof props !== 'object' || Array.isArray(props) || props === null) { kids.unshift(props); props = {}; }
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ` ${v}`;
    else if (['value', 'checked', 'disabled', 'htmlFor'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
export function add(el, kids) { for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false && k !== true) el.append(k); return el; }

export async function api(method, url, body) {
  let r;
  try {
    r = await fetch(`/api${url}`, { method, ...(body instanceof FormData ? { body } : body !== undefined && { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
  } catch { throw Object.assign(new Error('You seem to be offline. Check your connection and try again.'), { offline: true }); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: r.status, ...data });
  return data;
}
export const get = (u) => api('GET', u);

let navigate = () => {};
export const setNavigate = (f) => { navigate = f; };
export const go = (url, replace) => navigate(url, replace);

export function toast(text, action, ms = 5000) {
  const el = h('div.toast', h('span', text), action && h('button.btn.go.tiny', { type: 'button', onclick: () => { el.remove(); action.run(); } }, action.label));
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), ms);
}
/** Runs a click handler, turning the button off meanwhile and showing any error. */
export const act = (fn) => async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try { await fn(e); } catch (err) { explain(err); } finally { b.disabled = false; }
};
export function explain(err) {
  if (err.code === 'login') return go(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
  if (err.code === 'verify') return toast(err.message, { label: 'Send again', run: () => api('POST', '/verify/resend').then(() => toast(`Sent to ${state.me?.email}.`), explain) }, 9000);
  if (!err.status && !err.offline) console.error(err);
  toast(err.message);
}
export function dialog(...kids) {
  const d = h('dialog.stack', kids);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal();
  return d;
}
export function ask(title, text, yes, bad = true) {
  return new Promise((done) => {
    const d = dialog(h('h2', title), h('p', text), h('div.row', h('button.btn', { class: bad ? 'bad' : 'go', onclick: () => { done(true); d.close(); } }, yes), h('button.btn', { onclick: () => d.close() }, 'Cancel')));
    d.addEventListener('close', () => done(false));
  });
}
/** Wires a form: shows errors beside the right field. `run` gets the values. */
export function onSubmit(form, run) {
  const err = h('p.err', { role: 'alert', hidden: true });
  form.append(err);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = form.querySelector('button:not([type=button])');
    b.disabled = true; err.hidden = true;
    form.querySelectorAll('.bad-field').forEach((x) => x.classList.remove('bad-field'));
    try { await run(Object.fromEntries(new FormData(form)), new FormData(form)); } catch (x) {
      if (x.code) explain(x);
      const field = x.field && form.querySelector(`[name="${x.field}"]`);
      if (field) { field.closest('.f')?.classList.add('bad-field'); field.focus(); }
      err.textContent = x.message; err.hidden = false;
      if (!x.status && !x.offline) console.error(x);
    } finally { b.disabled = false; }
  });
  return form;
}
export const field = (label, input, hint) => h('label.f', h('span', label), input, hint && h('small', hint));
export const chips = (name, options, chosen, type = 'checkbox') => h('div.chips', Object.entries(options).map(([v, t]) => h('label.chip', h('input', { type, name, value: v, checked: chosen.includes(v) }), t)));

export const face = (name, color, size = '') => h(`span.face${size && `.${size}`}`, { class: `c${color % 8}`, 'aria-hidden': 'true' }, name[0]);
export const num = (n) => new Intl.NumberFormat('en', { notation: n >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n);
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const date = (t) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
export const title = (t) => { document.title = t ? `${t} | ${S.name}` : `${S.name}: instant games to play with friends`; };
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* storage is off */ } },
};
export async function share(text, url) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { dialog(h('h2', 'Copy this link'), h('input', { value: url, readonly: true, onfocus: (e) => e.target.select() })); }
}

/** Games kept on this device for playing with no connection. */
export const offline = {
  supported: 'serviceWorker' in navigator && 'caches' in window,
  list: () => store.get('kept', []),
  has: (slug) => offline.list().some((g) => g.slug === slug),
  async keep(g) {
    await navigator.serviceWorker.ready;
    const r = await fetch(`/offline/${g.slug}`);
    if (!r.ok) throw new Error('That game could not be downloaded. Try again.');
    await (await caches.open('games')).put(`/offline/${g.slug}`, r);
    navigator.storage?.persist?.();
    store.set('kept', [{ slug: g.slug, title: g.title, owner: g.owner, cover: g.cover, needsInternet: g.needsInternet }, ...offline.list().filter((x) => x.slug !== g.slug)]);
    fetch(g.cover).catch(() => {});
  },
  async drop(slug) { await (await caches.open('games')).delete(`/offline/${slug}`); store.set('kept', offline.list().filter((x) => x.slug !== slug)); },
};
