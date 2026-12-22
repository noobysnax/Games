// Fight HUD, drawn with DOM so text stays sharp at every resolution. Only touches the page when a value changes.
const $ = s => document.querySelector(s);
const S = [0, 1].map(i => { const e = $('#h' + i), q = s => e.querySelector(s); return { e, face: q('.face'), name: q('.nm b'), pips: q('.pips'), fill: q('.fill'), trail: q('.trail'), guard: q('.guard'), gi: q('.guard i'), meter: q('.meter'), mi: q('.meter i'), mt: q('.meter span'), call: q('.call'), combo: q('.combo'), cb: q('.combo b'), cd: q('.combo em'), v: {}, off: 0, q: [] }; });
const el = { hud: $('#hud'), clock: $('#clock'), cw: $('.clock'), sub: $('#clockSub'), big: $('#big b'), sup: $('#superName b'), nums: $('#nums'), coach: $('#coach'), data: $('#data') };
const pool = Array.from({ length: 12 }, () => { const s = document.createElement('span'); el.nums.append(s); return s; }); let pi = 0; let last = '';
const put = (o, k, v, f) => { if (o.v[k] !== v) { o.v[k] = v; f(v); } };
const replay = (n, c = 'go') => { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); };
export const hud = {
  numbers: true,
  show(v) { el.hud.classList.toggle('active', v); },
  setup(m, faces, names) {
    S.forEach((s, i) => { s.v = {}; s.name.textContent = names?.[i] || m.p[i].def.name; const c = s.face.getContext('2d'); c.clearRect(0, 0, 96, 96); if (faces[i]) { c.save(); if (i) { c.translate(96, 0); c.scale(-1, 1); } c.drawImage(faces[i], 0, 0, 96, 96); c.restore(); } s.combo.classList.remove('on'); s.call.classList.remove('go'); }); pool.forEach(n => { n.className = ''; }); el.big.className = ''; el.sup.className = ''; el.coach.textContent = ''; el.data.textContent = ''; el.sub.textContent = ''; last = '';
  },
  update(m) {
    m.p.forEach((f, i) => {
      const s = S[i]; put(s, 'hp', Math.max(0, f.hp / f.maxHp).toFixed(3), v => { s.fill.style.transform = `scaleX(${v})`; s.e.classList.toggle('low', v < 0.25); }); put(s, 'tr', Math.max(0, f.trailHp / f.maxHp).toFixed(3), v => { s.trail.style.transform = `scaleX(${v})`; });
      put(s, 'g', Math.round(f.guard), v => { s.gi.style.transform = `scaleX(${v / 100})`; s.guard.classList.toggle('crit', v < 35); }); put(s, 'm', Math.floor(f.meter), v => { s.mi.style.transform = `scaleX(${v / 100})`; s.meter.classList.toggle('ex', v >= 35 && v < 100); s.meter.classList.toggle('full', v >= 100); s.mt.textContent = v >= 100 ? 'SUPER' : v >= 35 ? 'EX' : ''; });
      put(s, 'w', m.wins[i] + '/' + m.roundsToWin, () => { s.pips.innerHTML = Array.from({ length: m.roundsToWin }, (_, k) => `<i class="${k < m.wins[i] ? 'w' : ''}"></i>`).join(''); });
      if (s.off && m.frame > s.off) { s.combo.classList.remove('on'); s.off = 0; }
    });
    const c = m.training ? '∞' : String(Math.max(0, Math.ceil(m.clock / 60))); if (c !== last) { last = c; el.clock.textContent = c; el.cw.classList.toggle('hurry', !m.training && m.clock < 600); }
  },
  sub(t) { if (el.sub.textContent !== t) el.sub.textContent = t; },
  call(i, t) { const s = S[i]; s.call.textContent = t; replay(s.call); },
  combo(i, n, dmg, m) { const s = S[i]; s.cb.textContent = n; s.cd.textContent = dmg ? dmg + ' damage' : ''; s.combo.classList.add('on'); replay(s.combo, 'pop'); s.off = m.frame + 75; },
  big(t, ko) { el.big.textContent = t; el.big.className = ko ? 'ko' : ''; replay(el.big); },
  superName(t, c) { el.sup.textContent = t; el.sup.style.color = c; replay(el.sup); },
  num(x, y, v, big) { if (!this.numbers) return; const n = pool[pi++ % pool.length]; n.textContent = v; n.className = big ? 'big' : ''; n.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; replay(n); },
  coach(html, done) { if (el.coach._h !== html) { el.coach._h = html; el.coach.innerHTML = html; } el.coach.classList.toggle('done', !!done); },
  data(t) { if (el.data.textContent !== t) el.data.textContent = t; },
};
