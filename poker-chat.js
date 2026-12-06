/* confetti_ — poker-chat.js
   THE CHAT PANEL: a table's chat and one room for everyone, on the poker game server's socket. Self-contained (no other
   script needed): a page gives it a key to open it, its rooms, and a way to send; or lets it open its own read-only
   socket (ConfettiChat.socket). Everything a message says is drawn as TEXT (textContent), never as markup: no link is
   made clickable, no picture is loaded.
   Global: ConfettiChat.
     var chat = ConfettiChat.panel({ key, rooms: [{ id: 'table:1', name: 'Table' }, { id: 'all', name: 'Everyone' }],
                                     short(address), me() -> address or '', canWrite(room) -> '' or a quiet note,
                                     send(room, text) -> Promise, onOff(isOff) });
     chat.receive(msg); chat.backlog({ room: [msg] }); chat.setServer(on); chat.refresh(); chat.open(); chat.close();
     ConfettiChat.socket(wsUrl, rooms, onMessage) -> { close() }  (read only: the lobby, or any other page later) */
(function () {
  'use strict';
  if (window.ConfettiPokerFramed) return;          /* (poker-guard.js: inside another site's frame nothing runs) */
  var NOTE = 'Nobody from confetti will ever ask for your keys or send you a link.';
  var MAX = 200;
  var K_MUTE = 'confetti.chat.mute', K_OFF = 'confetti.chat.off';
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: for this visit only */ } }
  };
  /* what may be shown of a line: no control or invisible characters, no direction overrides, one line, at most MAX */
  function clean(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f­؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁯ㅤ﻿￰-￸]/g, '')
      .replace(/\s+/g, ' ').trim().slice(0, MAX);
  }
  function h(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function isOff() { return !!store.get(K_OFF, false); }

  function panel(o) {
    var rooms = o.rooms, lines = {}, unread = {}, room = rooms[0].id, open = false, server = false, muted = store.get(K_MUTE, []) || [];
    rooms.forEach(function (r) { lines[r.id] = []; unread[r.id] = 0; });
    var key = o.key, dot = h('span', 'pk-chat-dot'); dot.hidden = true; key.appendChild(dot);
    var box = h('section', 'pk-chat'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Chat'); box.id = 'pkChatBox';
    var head = h('div', 'pk-chat-h'), tabs = h('div', 'pk-chat-tabs'); tabs.setAttribute('role', 'tablist');
    var tabKeys = rooms.map(function (r) {
      var b = h('button', 'pk-chat-tab'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.room = r.id;
      b.appendChild(h('span', null, r.name)); var d = h('i', 'pk-chat-tdot'); d.hidden = true; b.appendChild(d);
      b.addEventListener('click', function () { room = r.id; paint(); input.focus(); });
      tabs.appendChild(b); return b;
    });
    var offKey = h('button', 'pk-chat-off', 'Chat off'); offKey.type = 'button'; offKey.setAttribute('aria-label', 'Turn chat off on this device');
    offKey.addEventListener('click', function () { setOff(true); });
    var x = h('button', 'pk-chat-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close the chat');
    x.addEventListener('click', function () { close(); });
    head.appendChild(tabs); head.appendChild(offKey); head.appendChild(x);
    var note = h('p', 'pk-chat-note', NOTE);
    var list = h('ul', 'pk-chat-list'); list.setAttribute('aria-live', 'polite');
    var foot = h('form', 'pk-chat-f'), input = h('input'), sendKey = h('button', 'pk-chat-send', 'Send'), quiet = h('p', 'pk-chat-q');
    input.type = 'text'; input.maxLength = MAX; input.autocomplete = 'off'; input.setAttribute('aria-label', 'Your message'); input.placeholder = 'Say something';
    input.setAttribute('enterkeyhint', 'send'); sendKey.type = 'submit';
    foot.appendChild(input); foot.appendChild(sendKey);
    box.appendChild(head); box.appendChild(note); box.appendChild(list); box.appendChild(quiet); box.appendChild(foot);
    document.body.appendChild(box);
    var busy = false;
    foot.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = clean(input.value);
      if (!text || busy || o.canWrite(room)) return;
      busy = true; paint();
      o.send(room, text).then(function () { input.value = ''; busy = false; quiet.textContent = ''; paint(); }, function (e) {
        busy = false; quiet.textContent = e && e.plain ? e.plain : 'Not sent' + (e && e.message ? ': ' + clean(e.message).slice(0, 120) : '.'); paint();
      });
    });
    key.addEventListener('click', function () { if (open) close(); else openIt(); });
    box.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } });

    function openIt() { if (!server || isOff()) return; open = true; unread[room] = 0; paint(); setTimeout(function () { input.focus(); }, 0); }
    function close() { if (!open) return; open = false; paint(); try { key.focus(); } catch (e) { /* gone */ } }
    function setOff(off) { store.set(K_OFF, !!off); if (off) { open = false; } paint(); if (o.onOff) o.onOff(!!off); }
    function isMuted(a) { return muted.indexOf(String(a).toLowerCase()) >= 0; }
    function mute(a, yes) {
      a = String(a).toLowerCase(); muted = muted.filter(function (m) { return m !== a; }); if (yes) muted.push(a);
      store.set(K_MUTE, muted.slice(-200)); paint();
    }
    function lineNode(m) {
      var li = h('li', m.from === me() ? 'is-me' : null), who = h('button', 'pk-chat-who', o.short(m.from)); who.type = 'button';
      who.setAttribute('aria-label', 'Options for ' + o.short(m.from));
      who.addEventListener('click', function () { menu(li, m.from); });
      li.appendChild(who);
      if (m.seat !== null && m.seat !== undefined && room !== 'all') li.appendChild(h('span', 'pk-chat-seat', 'seated'));
      li.appendChild(h('span', 'pk-chat-t', clean(m.text)));
      return li;
    }
    /* a writer's small menu: mute him here (kept on this device), or not */
    function menu(li, from) {
      var old = list.querySelector('.pk-chat-menu'); if (old) old.remove();
      var m = h('div', 'pk-chat-menu'), b = h('button', null, (isMuted(from) ? 'Unmute ' : 'Mute ') + o.short(from)), c = h('button', null, 'Cancel');
      b.type = c.type = 'button';
      /* the address under a name (the chain knows addresses only): shown, and copied with a tap */
      var ad = h('button', 'pk-chat-addr', (o.addr ? o.addr(from) : from) + ' · copy'); ad.type = 'button';
      ad.addEventListener('click', function () { try { navigator.clipboard.writeText(from); ad.textContent = 'Copied'; } catch (e) { /* no clipboard */ } });
      m.appendChild(ad);
      b.addEventListener('click', function () { mute(from, !isMuted(from)); });
      c.addEventListener('click', function () { m.remove(); });
      if (from !== me()) m.appendChild(b);
      m.appendChild(c); li.appendChild(m); (from !== me() ? b : ad).focus();
    }
    function me() { return String(o.me() || '').toLowerCase(); }
    var shownRoom = null, shownCount = -1;
    function paint() {
      var off = isOff(), show = server && !off;
      key.hidden = !show;
      if (!show) open = false;
      box.hidden = !open;
      key.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) unread[room] = 0;
      var any = false;
      rooms.forEach(function (r, i) { var u = unread[r.id] > 0; any = any || u; tabKeys[i].lastChild.hidden = !u; tabKeys[i].setAttribute('aria-selected', r.id === room ? 'true' : 'false'); });
      dot.hidden = !any || !show;
      if (!open) return;
      var all = lines[room].filter(function (m) { return !isMuted(m.from); });
      if (shownRoom !== room || shownCount !== all.length) {
        list.textContent = '';
        if (!all.length) list.appendChild(h('li', 'pk-chat-empty', 'Nothing said yet.'));
        all.forEach(function (m) { list.appendChild(lineNode(m)); });
        list.scrollTop = list.scrollHeight; shownRoom = room; shownCount = all.length;
      }
      var why = o.canWrite(room);
      quiet.hidden = !why && !quiet.textContent;
      if (why) quiet.textContent = why;
      input.disabled = !!why && /wallet|sign in|Open a table/i.test(why);
      sendKey.disabled = !!why || busy;
      sendKey.textContent = busy ? 'Sending…' : 'Send';
    }
    function receive(m) {
      if (!m || !lines[m.room]) return;
      var l = lines[m.room]; if (m.id !== undefined && l.some(function (x) { return x.id === m.id; })) return;
      l.push({ id: m.id, room: m.room, from: String(m.from || '').toLowerCase(), seat: m.seat, text: clean(m.text), at: m.at });
      if (l.length > 100) l.shift();
      if ((!open || room !== m.room) && String(m.from).toLowerCase() !== me() && !isMuted(m.from)) unread[m.room] += 1;
      if (open && room === m.room) shownCount = -1;
      paint();
    }
    function backlog(b) {
      Object.keys(b || {}).forEach(function (r) { if (!lines[r]) return; lines[r] = []; (b[r] || []).forEach(function (m) { lines[r].push({ id: m.id, room: r, from: String(m.from || '').toLowerCase(), seat: m.seat, text: clean(m.text), at: m.at }); }); });
      shownCount = -1; paint();
    }
    paint();
    return {
      receive: receive, backlog: backlog, refresh: function () { paint(); }, redraw: function () { shownCount = -1; paint(); }, open: openIt, close: close, setOff: setOff, isOff: isOff,
      setServer: function (on) { server = !!on; paint(); }, get isOpen() { return open; }, node: box
    };
  }

  /* a read-only socket of its own (the lobby): the rooms' backlogs and new lines, again after a drop */
  function socket(url, rooms, onMessage) {
    var ws = null, closed = false, wait = 1000;
    function go() {
      if (closed) return;
      try { ws = new WebSocket(url); } catch (e) { return; }
      ws.onmessage = function (ev) {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'welcome') {
          var on = !!(m.config && m.config.chat === true);
          onMessage({ t: 'chat_state', on: on });
          if (on) { ws.send(JSON.stringify({ t: 'chat_join', id: 1, rooms: rooms })); wait = 1000; } else { wait = 60000; ws.close(); }
          return;
        }
        if (m.t === 'ok' && m.re === 'chat_join') { onMessage({ t: 'chat_backlog', backlog: m.backlog || {} }); return; }
        if (m.t === 'chat' || m.t === 'chat_state') onMessage(m);
      };
      ws.onclose = function () { if (!closed) { setTimeout(go, wait); wait = Math.min(30000, wait * 2); } };
    }
    go();
    return { close: function () { closed = true; try { ws.close(); } catch (e) { /* closed */ } } };
  }

  window.ConfettiChat = { panel: panel, socket: socket, clean: clean, NOTE: NOTE, isOff: isOff, setOff: function (v) { store.set(K_OFF, !!v); } };
})();
