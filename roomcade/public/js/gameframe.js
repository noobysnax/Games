// Runs one game in a locked iframe and passes messages between it and a room.
// Also copied into downloaded games, so this file must not import anything.
export class GameFrame {
  /**
   * @param {object} o
   * @param {HTMLElement} o.mount
   * @param {string} [o.src] address of the game, or
   * @param {string} [o.html] the packed game itself
   * @param {object} [o.saves] earlier saved data
   * @param {Room|null} [o.room] a joined room, for online play
   */
  constructor({ mount, src, html, title, name, saves = {}, room = null, preview = false, onSave, onScore, onProblem, onShot, onActive, onReady }) {
    Object.assign(this, { room, name, onSave, onScore, onProblem, onShot, onActive, onReady });
    const f = (this.el = document.createElement('iframe'));
    f.title = title || 'Game';
    f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock allow-forms');
    f.setAttribute('allow', 'autoplay; fullscreen; gamepad; accelerometer; gyroscope');
    f.name = JSON.stringify({ arcade: 1, saves, preview, packed: !!html });
    this.listener = (e) => { if (e.source === f.contentWindow && e.data && e.data.arcade === 1) this.receive(e.data); };
    addEventListener('message', this.listener);
    if (html) f.srcdoc = html; else f.src = src;
    if (room) this.off = room.listen((m) => this.fromRoom(m));
    mount.replaceChildren(f);
    f.addEventListener('load', () => f.focus());
  }
  post(m) { this.el.contentWindow?.postMessage({ ...m, arcade: 1 }, '*'); }
  receive(m) {
    const r = this.room;
    switch (m.t) {
      case 'ready': this.started = true; this.post({ t: 'init', name: this.name, room: r?.joined ? r.snapshot() : null }); this.onReady?.(); break;
      case 'msg': r?.send({ t: 'msg', d: m.d, to: m.to }); break;
      case 'state': r?.send({ t: 'state', k: m.k, v: m.v }); break;
      case 'save': if (m.data && typeof m.data === 'object') this.onSave?.(m.data); break;
      case 'score': if (Number.isFinite(m.n)) this.onScore?.(m.n); break;
      case 'problem': this.onProblem?.(String(m.text).slice(0, 400)); break;
      case 'shot': this.onShot?.(typeof m.image === 'string' ? m.image : null); break;
      case 'active': this.onActive?.(); break;
    }
  }
  fromRoom(m) { if (this.started && ['join', 'leave', 'host', 'msg', 'state', 'room', 'offline'].includes(m.t)) this.post(m); }
  shot() { this.post({ t: 'shot' }); }
  destroy() { removeEventListener('message', this.listener); this.off?.(); this.el.remove(); }
}
