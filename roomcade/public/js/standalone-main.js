(() => {
  const $ = (id) => document.getElementById(id);
  const info = JSON.parse($('info').textContent), html = JSON.parse($('game').textContent);
  const key = `save:${info.slug}`, start = $('start');
  const read = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const write = (d) => { try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* private window */ } };
  let frame = null, room = null;
  const say = (t) => { $('note').textContent = t; };
  function run(r) {
    start.hidden = true;
    const box = document.createElement('div');
    box.className = 'frame';
    $('stage').append(box);
    frame = new GameFrame({ mount: box, html, title: info.title, saves: read(), room: r, onSave: write });
    frame.box = box;
    $('menu').hidden = info.max < 2;
    $('room').textContent = r ? `Room ${r.joined.code}` : '';
  }
  function menu() {
    frame?.destroy(); frame?.box.remove(); frame = null;
    room?.close(); room = null;
    $('room').textContent = ''; $('menu').hidden = true; start.hidden = false; say('');
  }
  async function online(mode, code) {
    say('Connecting…');
    const r = new Room(info.ws);
    try {
      await r.join({ game: info.slug, mode, room: code });
      room = r;
      r.listen((m) => {
        if (m.t === 'reconnecting') $('room').textContent = 'Reconnecting…';
        else if (m.t === 'room') $('room').textContent = `Room ${m.code}`;
        else if (m.t === 'offline') $('room').textContent = 'Room closed';
      });
      run(r);
    } catch (e) { r.close(); say(navigator.onLine === false ? 'You are offline. Connect to the internet to play with friends.' : e.message); }
  }
  $('solo').onclick = () => run(null);
  $('make').onclick = () => online('create');
  $('join').onsubmit = (e) => { e.preventDefault(); online('code', $('code').value.trim()); };
  $('menu').onclick = menu;
  if (info.max < 2) run(null); else start.hidden = false;
})();
