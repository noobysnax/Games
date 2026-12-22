// Progress: kept in this browser, and also in the viewer's private store when the page runs as a Claude artifact, so
// badges follow you between devices. The two copies are merged (best of each), never overwritten blindly.

const KEY = 'lanternvale-save-2';
const blank = () => ({ v: 2, maps: {}, board: 'ember', last: 'lanternvale', set: {} });
export const blankMap = () => ({ score: 0, time: 0, trick: 0, trickName: '', chain: 0, runs: 0, badges: {} });

export function mergeSaves(a, b) {
  const out = Object.assign(blank(), b, a, { maps: {} });
  for (const id of new Set([...Object.keys(a.maps || {}), ...Object.keys(b.maps || {})])) {
    const x = Object.assign(blankMap(), (a.maps || {})[id]), y = Object.assign(blankMap(), (b.maps || {})[id]);
    out.maps[id] = { score: Math.max(x.score, y.score), chain: Math.max(x.chain, y.chain), trick: Math.max(x.trick, y.trick), trickName: x.trick >= y.trick ? x.trickName : y.trickName,
      time: x.time && y.time ? Math.min(x.time, y.time) : x.time || y.time, runs: Math.max(x.runs, y.runs), badges: Object.assign({}, y.badges, x.badges) };
  }
  return out;
}

export function createSave(onChange) {
  let data = blank(), fresh = true, ref = null, busy = false, dirty = false;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 2) { data = mergeSaves(s, blank()); fresh = false; } } catch (_) { /* storage unavailable */ }
  const local = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) { /* fine */ } };
  async function push() {
    if (!ref) return; if (busy) { dirty = true; return; }
    busy = true; try { await ref.set(JSON.parse(JSON.stringify(data))); } catch (_) { /* keep the local copy */ }
    busy = false; if (dirty) { dirty = false; push(); }
  }
  // cloud copy: read first, merge, and only write after the player has done something
  (async () => {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      const doc = db.collection('data/users/' + id).doc('progress'), snap = await doc.get();
      if (snap.exists) { const c = snap.data(); if (c && c.v === 2) { const cloud = JSON.parse(JSON.stringify(c)); data = fresh ? mergeSaves(cloud, data) : mergeSaves(data, cloud); local(); onChange(fresh); } } else if (snap.metadata && snap.metadata.fromCache) return;
      ref = doc;
    } catch (_) { /* play on with the local copy */ }
  })();
  return {
    get data() { return data; }, map: (id) => data.maps[id] || blankMap(),
    commit() { fresh = false; local(); push(); },
    badgeCount: (id) => (id ? Object.keys((data.maps[id] || blankMap()).badges).length : Object.values(data.maps).reduce((n, m) => n + Object.keys(m.badges).length, 0)),
  };
}
