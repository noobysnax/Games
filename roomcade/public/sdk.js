/* Arcade: the small script every game on the site gets automatically. Games talk to it through window.Arcade.
   It also supplies localStorage, which browsers switch off inside the sandbox games run in. */
(function () {
  'use strict';
  if (window.Arcade) return;
  var embedded = window.parent !== window, boot = {};
  try { boot = JSON.parse(window.name) || {}; } catch (e) { /* opened on its own */ }
  if (!boot.arcade) boot = {};
  window.name = '';
  var post = function (m) { if (embedded) { m.arcade = 1; window.parent.postMessage(m, '*'); } };

  // ---- storage ----
  var saveTimer = null;
  function store(initial, changed) {
    var data = Object.create(null);
    Object.keys(initial || {}).forEach(function (k) { data[k] = String(initial[k]); });
    var api = {
      getItem: function (k) { k = String(k); return k in data ? data[k] : null; },
      setItem: function (k, v) { data[String(k)] = String(v); changed(data); },
      removeItem: function (k) { delete data[String(k)]; changed(data); },
      clear: function () { data = Object.create(null); changed(data); },
      key: function (i) { var k = Object.keys(data)[i]; return k === undefined ? null : k; },
    };
    return new Proxy(api, {
      get: function (t, k) { return k === 'length' ? Object.keys(data).length : k in t ? t[k] : typeof k === 'string' && k in data ? data[k] : undefined; },
      set: function (t, k, v) { api.setItem(k, v); return true; },
      deleteProperty: function (t, k) { api.removeItem(k); return true; },
      has: function (t, k) { return k in t || k in data; },
      ownKeys: function () { return Object.keys(data); },
      getOwnPropertyDescriptor: function (t, k) { return k in data ? { value: data[k], enumerable: true, configurable: true, writable: true } : undefined; },
    });
  }
  var pending = null;
  function flush() { clearTimeout(saveTimer); saveTimer = null; if (pending) { post({ t: 'save', data: Object.assign({}, pending) }); pending = null; } }
  var usable = false;
  try { usable = !!window.localStorage && !embedded; } catch (e) { /* sandboxed */ }
  if (!usable) {
    var def = function (o, k, v) { try { Object.defineProperty(o, k, { value: v, configurable: true }); } catch (e) { /* leave it */ } };
    def(window, 'localStorage', store(boot.saves, function (d) { pending = d; if (!saveTimer) saveTimer = setTimeout(flush, 250); }));
    def(window, 'sessionStorage', store({}, function () {}));
    var jar = '';
    try { Object.defineProperty(document, 'cookie', { configurable: true, get: function () { return jar; }, set: function (v) { jar = String(v).split(';')[0]; } }); } catch (e) { /* leave it */ }
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  }
  // Direct connections between players would show them each other's IP address.
  ['RTCPeerConnection', 'webkitRTCPeerConnection'].forEach(function (k) { try { Object.defineProperty(window, k, { value: undefined, configurable: false }); } catch (e) { /* leave it */ } });

  // ---- files inside a downloaded copy ----
  function packedFile(u) {
    var files = window.__pcFiles;
    if (!files || u == null) return null;
    var s = String(u && u.url || u);
    if (/^(?:data|blob):/.test(s)) return null;
    s = s.split(/[?#]/)[0].replace(/^about:srcdoc\/?/, '').replace(/^file:\/\/.*?(?=[^/]*$)/, '');
    var parts = [];
    s.split('/').forEach(function (p) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p); });
    s = parts.join('/');
    try { s = decodeURIComponent(s); } catch (e) { /* use as is */ }
    return Object.prototype.hasOwnProperty.call(files, s) ? files[s] : null;
  }
  if (boot.packed) {
    var realFetch = window.fetch, open = XMLHttpRequest.prototype.open;
    window.fetch = function (u, o) { var f = packedFile(u); return realFetch.call(window, f || u, f ? undefined : o); };
    XMLHttpRequest.prototype.open = function (m, u) { var a = [].slice.call(arguments); a[1] = packedFile(u) || u; return open.apply(this, a); };
    [[HTMLImageElement, 'src'], [HTMLMediaElement, 'src'], [HTMLSourceElement, 'src']].forEach(function (x) {
      var d = Object.getOwnPropertyDescriptor(x[0].prototype, x[1]);
      Object.defineProperty(x[0].prototype, x[1], { configurable: true, enumerable: true, get: d.get, set: function (v) { d.set.call(this, packedFile(v) || v); } });
    });
    var RealAudio = window.Audio;
    window.Audio = function (u) { var a = new RealAudio(); if (u !== undefined) { a.preload = 'auto'; a.src = u; } return a; };
    window.Audio.prototype = RealAudio.prototype;
    var setAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (k, v) { return setAttr.call(this, k, String(k).toLowerCase() === 'src' ? packedFile(v) || v : v); };
  } else if (embedded) {
    // Pictures from the game's own folder count as "another site" in the sandbox. Asking for them this way
    // keeps canvas and WebGL able to use them.
    var img = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: true, get: img.get, set: function (v) { if (this.crossOrigin === null && !/^(?:data|blob):/.test(v)) this.crossOrigin = 'anonymous'; img.set.call(this, v); } });
  }

  // ---- Arcade ----
  var handlers = {}, resolveReady, isReady = false, queue = [];
  var A = {
    online: false, room: null, isHost: true, maxPlayers: 1, state: {},
    me: { id: 'me', name: 'You', color: 0 }, players: [],
    ready: new Promise(function (r) { resolveReady = r; }),
    on: function (name, fn) { (handlers[name] = handlers[name] || []).push(fn); return function () { handlers[name] = handlers[name].filter(function (f) { return f !== fn; }); }; },
    send: function (data, to) { if (A.online) post({ t: 'msg', d: data, to: to && to.id || to }); },
    setState: function (k, v) {
      if (v === undefined) v = null;
      if (A.online) post({ t: 'state', k: String(k), v: v });
      else { var copy = JSON.parse(JSON.stringify(v)); setTimeout(function () { change(String(k), copy, A.me); }, 0); }
    },
    getState: function (k) { return A.state[k]; },
    score: function (n) { n = Number(n); if (isFinite(n)) post({ t: 'score', n: n }); },
    player: function (id) { for (var i = 0; i < A.players.length; i++) if (A.players[i].id === id) return A.players[i]; return null; },
  };
  A.players = [A.me];
  function emit(name) {
    var args = [].slice.call(arguments, 1);
    (handlers[name] || []).slice().forEach(function (f) { try { f.apply(null, args); } catch (e) { setTimeout(function () { throw e; }, 0); } });
  }
  function change(k, v, from) { if (v === null) delete A.state[k]; else A.state[k] = v; emit('state', k, v, from); }
  function setRoom(m) {
    A.online = true; A.room = m.code; A.maxPlayers = m.max; A.players = m.players;
    A.me = A.player(m.you) || A.me; A.state = m.state || {};
    A.isHost = m.host === m.you;
  }
  function deliver(m) {
    if (m.t === 'join') { A.players = A.players.filter(function (p) { return p.id !== m.p.id; }).concat(m.p); emit('join', m.p); }
    else if (m.t === 'leave') { var gone = A.player(m.id); A.players = A.players.filter(function (p) { return p.id !== m.id; }); if (gone) emit('leave', gone); }
    else if (m.t === 'host') { A.isHost = m.id === A.me.id; emit('host', A.player(m.id), A.isHost); }
    else if (m.t === 'msg') emit('message', m.d, A.player(m.f) || { id: m.f, name: 'Player', color: 0 });
    else if (m.t === 'state') change(m.k, m.v, A.player(m.f));
    else if (m.t === 'room') { setRoom(m); emit('room', m.code); }
    else if (m.t === 'offline') { A.online = false; emit('offline'); }
  }
  function begin(m) {
    if (isReady) return;
    if (m && m.name) A.me.name = m.name;
    if (m && m.room) setRoom(m.room);
    isReady = true;
    resolveReady(A);
    // Give the game a turn to attach its handlers before anything arrives.
    setTimeout(function () { var q = queue; queue = null; q.forEach(deliver); }, 0);
  }
  addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || e.data.arcade !== 1) return;
    var m = e.data;
    if (m.t === 'init') begin(m);
    else if (m.t === 'shot') shot();
    else if (queue) queue.push(m);
    else deliver(m);
  });
  function shot() {
    var best = null;
    [].forEach.call(document.querySelectorAll('canvas'), function (c) { if (c.width * c.height > (best ? best.width * best.height : 1000)) best = c; });
    if (!best) return post({ t: 'shot', image: null });
    requestAnimationFrame(function () {
      try {
        var o = document.createElement('canvas'), w = 960, h = 600, s = Math.max(w / best.width, h / best.height);
        o.width = w; o.height = h;
        o.getContext('2d').drawImage(best, (w - best.width * s) / 2, (h - best.height * s) / 2, best.width * s, best.height * s);
        post({ t: 'shot', image: o.toDataURL('image/jpeg', 0.86) });
      } catch (e) { post({ t: 'shot', image: null }); }
    });
  }
  if (boot.preview) {
    var getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, o) { return getContext.call(this, type, /webgl/.test(type) ? Object.assign({}, o, { preserveDrawingBuffer: true }) : o); };
    addEventListener('error', function (e) { post({ t: 'problem', text: e.message ? e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '') : 'Could not load ' + ((e.target && (e.target.src || e.target.href)) || 'a file') }); }, true);
    addEventListener('unhandledrejection', function (e) { post({ t: 'problem', text: String(e.reason && e.reason.message || e.reason) }); });
    document.addEventListener('securitypolicyviolation', function (e) { post({ t: 'problem', text: 'Blocked: ' + (e.blockedURI || e.violatedDirective) + '. Games can only load files from their own upload or the common code libraries.' }); });
  }
  addEventListener('pointerdown', function () { post({ t: 'active' }); }, true);
  addEventListener('keydown', function () { post({ t: 'active' }); }, true);
  window.Arcade = A;
  if (embedded) post({ t: 'ready' }); else setTimeout(begin, 0);
})();
