// The live connection to the server: one socket for rooms, invites and who is online.
// Also copied into downloaded games, so this file must not import anything.
export class Room {
  constructor(url) { this.url = url; this.handlers = new Set(); this.joined = null; this.state = {}; this.players = []; this.outbox = []; this.tries = 0; }
  listen(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  emit(m) { for (const h of [...this.handlers]) h(m); }
  get open() { return this.ws?.readyState === 1; }

  connect() {
    if (this.ws && this.ws.readyState <= 1) return;
    this.closed = false;
    clearTimeout(this.timer);
    const ws = (this.ws = new WebSocket(this.url));
    ws.onopen = () => {
      this.tries = 0;
      // Dropped mid-game: go back to the same room as the same player.
      if (this.joined) this.raw({ t: 'join', game: this.joined.game, room: this.joined.code, mode: 'code', resume: this.joined.resume });
      for (const m of this.outbox.splice(0)) this.raw(m);
    };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.receive(m); };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      if (this.pending) { this.pending.no(new Error('Could not connect. Check your internet and try again.')); this.pending = null; }
      if (this.closed) return;
      if (this.joined) this.emit({ t: 'reconnecting' });
      this.timer = setTimeout(() => this.connect(), Math.min(15_000, 500 * 2 ** this.tries++) + Math.random() * 300);
    };
  }
  close() { this.closed = true; clearTimeout(this.timer); this.joined = null; this.ws?.close(); }
  raw(m) { if (this.open) this.ws.send(JSON.stringify(m)); }
  send(m) { if (this.joined) this.raw(m); }

  /** @param {{game:string, mode:'quick'|'create'|'code', room?:string}} o */
  join(o) {
    this.pending?.no(new Error('Stopped.'));
    this.joined = null;
    return new Promise((yes, no) => {
      const done = (f) => (v) => { clearTimeout(t); this.pending = null; f(v); };
      const t = setTimeout(done(no), 12_000, new Error('The server took too long to answer. Try again.'));
      this.pending = { yes: done(yes), no: done(no) };
      if (this.open) this.raw({ t: 'join', ...o }); else { this.outbox = [{ t: 'join', ...o }]; this.connect(); }
    });
  }
  leave() { this.raw({ t: 'leave' }); this.joined = null; this.players = []; this.state = {}; }
  snapshot() { return { ...this.joined, players: this.players, state: this.state, host: this.host }; }

  receive(m) {
    switch (m.t) {
      case 'room': this.joined = m; this.players = m.players; this.state = m.state; this.host = m.host; if (this.pending) this.pending.yes(m); break;
      case 'join': this.players = this.players.filter((p) => p.id !== m.p.id).concat(m.p); break;
      case 'leave': m.p = this.players.find((p) => p.id === m.id); this.players = this.players.filter((p) => p.id !== m.id); break;
      case 'host': this.host = m.id; break;
      case 'state': if (m.v === null) delete this.state[m.k]; else this.state[m.k] = m.v; break;
      case 'error':
        if (this.pending && m.join) { this.pending.no(Object.assign(new Error(m.message), { code: m.code })); return; }
        if (m.join || m.code === 'closed') { this.joined = null; this.emit({ t: 'offline' }); }
        break;
    }
    this.emit(m);
  }
}
