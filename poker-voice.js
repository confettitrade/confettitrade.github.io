(function () {
  'use strict';
  if (window.ConfettiPokerFramed) return;
  var K_MUTE = 'confetti.voice.mute', K_BLOCK = 'confetti.voice.block', K_SOUND = 'confetti.voice.sound', K_HINT = 'confetti.voice.hint';
  var TAP_MS = 450;
  var POLL_MS = 150;
  var GATHER_MS = 3000;
  var QUIET_MS = 600;
  var MAX_BITRATE = 32000;
  var PER_SEC = 5;
  var SPEAK = 0.012, HANG_MS = 450;
  var REASONS = [['abuse', 'Abuse or hate'], ['spam', 'Spam or noise'], ['cheating', 'Cheating talk'], ['other', 'Other']];
  var SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';
  var MIC = '<rect x="9" y="3.2" width="6" height="11" rx="3"/><path d="M5.8 11.4a6.2 6.2 0 0 0 12.4 0M12 17.6v3.2"/>';
  var DOTS = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>';
  var ICON = { mic: SVG + MIC + '</svg>', cut: SVG + MIC + '<path d="M4.4 4.4l15.2 15.2"/></svg>', pause: SVG + '<path d="M9.3 6.6v10.8M14.7 6.6v10.8" stroke-width="2.4"/></svg>' };
  var STATES = {
    off: ['Voice', 'Voice chat. Join to talk with the players at this table', 'mic'],
    joining: ['Joining', 'Joining voice', 'mic'],
    'in': ['Voice', 'Microphone, closed. Hold to talk, or tap to leave it on', 'mic'],
    talk: ['Talking', 'Microphone, open while you hold', 'mic'],
    on: ['On', 'Microphone, on. Tap to close it', 'mic'],
    paused: ['Paused', 'Microphone paused. Tap to resume', 'pause'],
    blocked: ['Listening', 'Your browser blocked the microphone. You can still listen', 'cut'],
    listen: ['Listening', 'This wallet listens only', 'cut'],
    wait: ['After hand', 'Your microphone opens again after this hand. Tap to keep it closed', 'mic'],
    shut: ['In hand', 'Microphone closed while you are in this hand. Tap to open it when the hand is over', 'mic'],
    hear: ['Tap to hear', 'Tap to hear the table', 'mic']
  };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  };
  function noop() {}
  function h(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function key(cls, text, fn) { var b = h('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function isAddr(a) { return typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a); }
  function low(a) { return String(a || '').toLowerCase(); }
  function listOf(k) { var v = store.get(k, []); return Array.isArray(v) ? v.filter(isAddr).map(low) : []; }
  function setIn(k, a, yes) { a = low(a); var l = listOf(k).filter(function (x) { return x !== a; }); if (yes) l.push(a); store.set(k, l.slice(-200)); }
  function tune(sdp) {
    var m = /a=rtpmap:(\d+) opus\/48000\/2/i.exec(sdp);
    if (!m) return sdp;
    var want = ['usedtx=1', 'stereo=0', 'sprop-stereo=0', 'maxaveragebitrate=' + MAX_BITRATE], re = new RegExp('a=fmtp:' + m[1] + ' ([^\\r\\n]*)');
    if (!re.test(sdp)) return sdp.replace(m[0], m[0] + '\r\na=fmtp:' + m[1] + ' ' + want.join(';'));
    return sdp.replace(re, function (all, prm) {
      var keep = prm.split(';').filter(function (x) { return x && !/^\s*(usedtx|stereo|sprop-stereo|maxaveragebitrate)=/.test(x); });
      return 'a=fmtp:' + m[1] + ' ' + keep.concat(want).join(';');
    });
  }
  function stateOf(pc) { var i = pc.iceConnectionState; return pc.connectionState || (i === 'completed' ? 'connected' : i === 'checking' ? 'connecting' : i); }

  function table(o) {
    var cur = { voice: false, seated: false, live: false, table: 0, me: '', dealt: false, inHand: true, plates: {} };
    var joined = false, joining = false, again = false, at = 0;
    var talk = true, inHand = true;
    var latched = false, held = false, press = null;
    var mic = { track: null, state: 'none', asking: null, wasOn: false, level: null, spoke: 0 };
    var peers = {};
    var ice = { servers: [], relayOnly: true, timer: 0, renewed: 0 };
    var epoch = 0;
    var sound = store.get(K_SOUND, true) !== false, needTap = false, wantHint = false, hintText = '', hintT = 0, staleT = 0, pollT = 0;
    var back = null;
    var view = { name: 'main' }, sh = null, say = '', sayBad = false, dots = {}, marked = [], painted = '', pool = [], box = null;

    var keyEl = h('button', 'pk-mic'), face = h('span', 'pk-mic-k'), word = h('span', 'pk-mic-w'), hint = h('p', 'pk-mic-hint');
    keyEl.type = 'button'; keyEl.id = 'pkMic'; keyEl.hidden = true; word.setAttribute('aria-hidden', 'true');
    hint.id = 'pkMicHint'; hint.hidden = true; hint.setAttribute('role', 'status');
    keyEl.appendChild(face); keyEl.appendChild(word); o.host.appendChild(keyEl); o.host.appendChild(hint);

    var queue = [], sentAt = [], queueT = 0, sentAll = 0, madeAll = 0;
    function send(m) { return new Promise(function (res, rej) { queue.push({ m: m, res: res, rej: rej, ep: epoch, tries: 0 }); pump(); }); }
    function pump() {
      if (queueT) return;
      var now = Date.now();
      while (sentAt.length && now - sentAt[0] >= 1100) sentAt.shift();
      while (queue.length && sentAt.length < PER_SEC) { sentAt.push(now); sentAll += 1; dispatch(queue.shift()); }
      if (queue.length) queueT = setTimeout(function () { queueT = 0; pump(); }, Math.max(30, 1100 - (now - sentAt[0])));
    }
    function dispatch(it) {
      var p;
      try { p = o.send(it.m); } catch (e) { it.rej(e); return; }
      Promise.resolve(p).then(it.res, function (e) {
        if (e && e.code === 'too_many' && it.tries < 1 && it.m.t === 'voice_signal') {
          it.tries += 1;
          setTimeout(function () { if (it.ep === epoch) { queue.push(it); pump(); } else it.rej(e); }, Math.min(10000, Number(e.retryMs) || 2000));
          return;
        }
        it.rej(e);
      });
    }

    function isMuted(a) { return listOf(K_MUTE).indexOf(low(a)) >= 0; }
    function isBlocked(a) { return listOf(K_BLOCK).indexOf(low(a)) >= 0; }
    function nameOf(a) { var n = ''; try { n = o.name ? o.name(a) : ''; } catch (e) { n = ''; } return String(n || (String(a).slice(0, 6) + '…' + String(a).slice(-2))); }
    function seatWords(p) { return p && p.seat >= 0 ? 'Seat ' + (Number(p.seat) + 1) : 'In voice'; }

    function micOpen() { return !!(mic.track && mic.track.enabled); }
    function handShut() { return cur.dealt && !inHand; }
    function applyMic() {
      var on = joined && talk && mic.state === 'ok' && !!mic.track && !handShut() && (held || latched);
      if (mic.track) mic.track.enabled = on;
      if (!on) { mic.level = null; mic.spoke = 0; }
      return on;
    }
    function dropMic() {
      var t = mic.track; mic.track = null; mic.level = null;
      if (t) { try { t.enabled = false; t.stop(); } catch (e) { } }
      each(function (p) { if (p.tr) { try { p.tr.sender.replaceTrack(null).catch(noop); } catch (e) { } } });
    }
    function pauseMic() {
      if (mic.state !== 'ok') return;
      mic.wasOn = latched; latched = false; held = false; mic.state = 'paused'; applyMic(); paint(); redraw();
    }
    function askMic(quiet) {
      var t = mic.track;
      if (t && t.readyState === 'live' && !t.muted) { mic.state = 'ok'; return Promise.resolve(true); }
      if (mic.asking) return mic.asking;
      dropMic();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { mic.state = 'refused'; paint(); redraw(); return Promise.resolve(false); }
      mic.state = 'asking'; paint();
      var ep = epoch;
      mic.asking = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }).then(function (s) {
        mic.asking = null;
        var nt = s.getAudioTracks()[0];
        if (!nt || ep !== epoch || !joined || !talk) { s.getTracks().forEach(function (x) { x.stop(); }); if (mic.state === 'asking') mic.state = 'none'; paint(); return false; }
        nt.enabled = false;
        mic.track = nt; mic.state = 'ok';
        nt.addEventListener('ended', function () { if (mic.track === nt) { mic.track = null; pauseMic(); } });
        nt.addEventListener('mute', function () { setTimeout(function () { if (mic.track === nt && nt.muted) pauseMic(); }, 1500); });
        nt.addEventListener('unmute', function () { if (mic.track === nt && mic.state === 'paused') { mic.state = 'ok'; if (mic.wasOn) latched = true; mic.wasOn = false; applyMic(); paint(); redraw(); } });
        each(function (p) { carry(p); });
        applyMic(); paint(); redraw();
        return true;
      }, function (e) {
        mic.asking = null;
        if (ep !== epoch) return false;
        var n = e && e.name;
        mic.state = quiet ? 'none' : n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError' ? 'nomic' : 'refused';
        latched = false; held = false; paint(); redraw();
        return false;
      });
      return mic.asking;
    }
    function resume() { askMic().then(function (ok) { if (ok && mic.wasOn) { latched = true; } mic.wasOn = false; applyMic(); paint(); redraw(); }); }

    function keyState() {
      if (!joined) return joining ? 'joining' : 'off';
      if (needTap) return 'hear';
      if (!talk) return 'listen';
      if (mic.state === 'refused' || mic.state === 'nomic') return 'blocked';
      if (mic.state === 'paused') return 'paused';
      if (handShut()) return 'wait';
      if (mic.state === 'ok' && latched) return 'on';
      if (mic.state === 'ok' && held) return 'talk';
      return 'in';
    }
    function paint() {
      var show = cur.voice && cur.seated, s = keyState(), st = STATES[s], words = s === 'paused' ? 'Paused, tap to resume' : hintText;
      if (s === 'wait' && !latched) st = STATES.shut;
      var sig = [show, s, st[0], words].join('|');
      if (sig === painted) return;
      painted = sig;
      keyEl.hidden = !show;
      keyEl.setAttribute('data-s', s); keyEl.setAttribute('aria-label', st[1]); keyEl.setAttribute('aria-pressed', s === 'on' || s === 'talk' ? 'true' : 'false');
      if (face._i !== st[2]) { face.innerHTML = ICON[st[2]]; face._i = st[2]; }
      word.textContent = st[0];
      hint.hidden = !show || !words; hint.textContent = '';
      if (words) {
        var cut = words.indexOf('. '), line = h('span');
        line.appendChild(h('b', null, cut > 0 ? words.slice(0, cut + 1) : words));
        if (cut > 0) line.appendChild(document.createTextNode(words.slice(cut + 1)));
        hint.appendChild(line);
      }
      keyEl.classList.toggle('has-hint', show && !!words);
    }
    var stage = null;
    function fitKey() {
      var size = 44, top = 3;
      if (window.innerWidth < 900 && cur.voice && cur.seated) {
        var hr = o.host.getBoundingClientRect(), list = o.host.querySelectorAll('.pk-seat, .pk-plus'), foot = null;
        for (var i = 0; i < list.length; i++) {
          var r = list[i].getBoundingClientRect();
          if (r.width && r.left + r.width / 2 < hr.left + hr.width / 2 - 24 && r.bottom < hr.top + hr.height / 2 && (foot === null || r.bottom < foot)) foot = r.bottom;
        }
        if (foot !== null) {
          stage = stage || o.host.querySelector('.pk-stage');
          var sc = parseFloat(stage && stage.style.getPropertyValue('--pk-s')) || 1;
          var room = foot - Math.max(44, 29 + 21 * sc) - hr.top;
          size = Math.max(28, Math.min(44, Math.floor(room - 5)));
          top = Math.max(0, Math.min(3, Math.floor(room - 5 - size)));
        }
      }
      var sig = size + '|' + top;
      if (keyEl._fit === sig) return;
      keyEl._fit = sig;
      o.host.style.setProperty('--mic', size + 'px'); o.host.style.setProperty('--mic-top', top + 'px');
    }
    function showHint(words, ms) { clearTimeout(hintT); hintText = words; paint(); hintT = setTimeout(function () { hintText = ''; paint(); }, ms); }
    function hideHint() { if (!hintText) return; clearTimeout(hintT); hintText = ''; paint(); }

    function tap() {
      var s = keyState();
      if (s === 'off' || s === 'joining' || s === 'listen' || s === 'blocked') { open(); return; }
      if (s === 'hear') { playAll(); return; }
      if (s === 'paused') { resume(); return; }
      if (mic.state !== 'ok') { askMic(); return; }
      if (s === 'wait') { latched = !latched; applyMic(); paint(); redraw(); if (latched) showHint('Your mic opens after this hand.', 3000); else hideHint(); return; }
      latched = !latched; applyMic(); paint(); redraw();
    }
    var tapT = 0, eat = false;
    function settle() { clearTimeout(tapT); tapT = 0; if (held) { held = false; applyMic(); paint(); redraw(); } }
    function release(cancelled, upAt) {
      var p = press; press = null;
      if (!p) return;
      if (cancelled) { settle(); return; }
      if ((upAt > 0 && p.t > 0 ? upAt - p.t : Date.now() - p.at) >= TAP_MS && (held || latched)) {
        latched = false; eat = true; held = false; applyMic(); paint(); redraw();
        return;
      }
      tapT = setTimeout(settle, 400);
    }
    keyEl.addEventListener('pointerdown', function (ev) {
      if (ev.button > 0 || press) return;
      press = { id: ev.pointerId, at: Date.now(), t: ev.timeStamp }; eat = false; clearTimeout(tapT); tapT = 0;
      try { keyEl.setPointerCapture(ev.pointerId); } catch (e) { }
      hideHint();
      if (needTap) playAll();
      if (keyState() === 'in' && mic.state === 'ok') { held = true; applyMic(); paint(); }
    });
    keyEl.addEventListener('pointerup', function (ev) { if (press && press.id === ev.pointerId) release(false, ev.timeStamp); });
    keyEl.addEventListener('pointercancel', function (ev) { if (press && press.id === ev.pointerId) release(true); });
    keyEl.addEventListener('lostpointercapture', function (ev) { if (press && press.id === ev.pointerId) release(true); });
    keyEl.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    keyEl.addEventListener('click', function () {
      if (press) return;
      if (eat) { eat = false; return; }
      clearTimeout(tapT); tapT = 0; held = false;
      hideHint(); tap();
    });
    window.addEventListener('blur', function () { if (press) release(true); });

    function unlock() {
      if (!box) { box = h('div', 'pk-voice-audio'); box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box); }
      while (pool.length < 5) {
        var el = document.createElement('audio');
        el.autoplay = true; el.setAttribute('playsinline', ''); el.playsInline = true;
        box.appendChild(el); pool.push({ el: el, peer: null });
      }
      pool.forEach(function (x) {
        if (x.peer) return;
        try { if (!x.el.srcObject) x.el.srcObject = new MediaStream(); var pl = x.el.play(); if (pl && pl.catch) pl.catch(noop); } catch (e) { }
      });
    }
    function playAll() {
      needTap = false;
      pool.forEach(function (x) { if (x.peer) { try { var pl = x.el.play(); if (pl && pl.catch) pl.catch(function () { needTap = true; paint(); }); } catch (e) { } } });
      paint();
    }
    function attach(p, track) {
      p.track = track; p.rc = null;
      var slot = pool.filter(function (x) { return x.peer === p; })[0] || pool.filter(function (x) { return !x.peer; })[0];
      if (!slot) { unlock(); slot = pool.filter(function (x) { return !x.peer; })[0]; }
      if (!slot) return;
      slot.peer = p; p.el = slot.el;
      try { p.el.srcObject = new MediaStream([track]); } catch (e) { return; }
      hear(p);
      try { var pl = p.el.play(); if (pl && pl.catch) pl.catch(function (e) { if (p.el === slot.el && e && e.name === 'NotAllowedError') { needTap = true; paint(); } }); } catch (e) { }
    }
    function quiet(p) { return !sound || !p.talk || isMuted(p.player); }
    function hear(p) {
      var off = quiet(p);
      if (p.el) p.el.muted = off;
      if (p.track) { try { p.track.enabled = !off; } catch (e) { } }
    }

    function each(fn) { Object.keys(peers).forEach(function (a) { fn(peers[a]); }); }
    function peer(a, seat, tk) {
      a = low(a);
      var p = peers[a];
      if (!p) p = peers[a] = { player: a, seat: -1, talk: true, pc: null, tr: null, track: null, rc: null, el: null, state: 'waiting', offerer: false, retried: false, timer: 0, raw: 0, level: 0, hist: [], spoke: 0, speaking: false };
      if (seat !== undefined && seat !== null && Number(seat) >= 0) p.seat = Number(seat);
      if (tk !== undefined) p.talk = tk !== false;
      return p;
    }
    function closePc(p) {
      clearTimeout(p.timer);
      var pc = p.pc; p.pc = null; p.tr = null; p.rc = null; p.track = null; p.raw = 0; p.level = 0; p.hist = []; p.speaking = false;
      pool.forEach(function (x) { if (x.peer === p) { x.peer = null; try { x.el.srcObject = null; } catch (e) { } } });
      p.el = null;
      if (pc) { pc.ontrack = pc.onconnectionstatechange = pc.oniceconnectionstatechange = null; try { pc.close(); } catch (e) { } }
    }
    function gone(a) { var p = peers[low(a)]; if (!p) return; closePc(p); delete peers[p.player]; changed(); }
    function closeAll() { each(closePc); peers = {}; }
    function changed() { paintPlates(); redraw(); }
    function carry(p) {
      if (!p.tr) return;
      try { p.tr.sender.replaceTrack(mic.state === 'ok' || mic.state === 'paused' ? mic.track : null).catch(noop); } catch (e) { }
      try {
        var prm = p.tr.sender.getParameters();
        if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
        prm.encodings[0].maxBitrate = MAX_BITRATE;
        p.tr.sender.setParameters(prm).catch(noop);
      } catch (e) { }
    }
    function gathered(pc) {
      return new Promise(function (res) {
        if (pc.iceGatheringState === 'complete') { res(); return; }
        var done = false, soon = 0, cap = setTimeout(fin, GATHER_MS);
        function fin() { if (done) return; done = true; clearTimeout(cap); clearTimeout(soon); res(); }
        pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') fin(); });
        pc.addEventListener('icecandidate', function (ev) {
          if (!ev.candidate) { fin(); return; }
          if (ice.relayOnly && !/ typ relay/.test(ev.candidate.candidate || '')) return;
          clearTimeout(soon); soon = setTimeout(fin, QUIET_MS);
        });
      });
    }
    function connect(p, offering) {
      closePc(p);
      p.offerer = !!offering; p.state = 'connecting'; madeAll += 1;
      var pc, ep = epoch;
      try { pc = new RTCPeerConnection({ iceServers: ice.servers, iceTransportPolicy: ice.relayOnly ? 'relay' : 'all', bundlePolicy: 'max-bundle' }); } catch (e) { p.state = 'failed'; return null; }
      p.pc = pc;
      pc.ontrack = function (ev) { if (p.pc === pc && ev.track && ev.track.kind === 'audio') attach(p, ev.track); };
      pc.onconnectionstatechange = pc.oniceconnectionstatechange = function () {
        if (p.pc !== pc) return;
        var s = stateOf(pc);
        if (s === 'connected') { if (p.state !== 'connected') { p.state = 'connected'; p.retried = false; clearTimeout(p.timer); carry(p); redraw(); } }
        else if (s === 'failed') failed(p);
        else if (s === 'disconnected' && p.state === 'connected') { p.state = 'connecting'; p.timer = setTimeout(function () { if (p.pc === pc && stateOf(pc) !== 'connected') failed(p); }, 8000); redraw(); }
      };
      p.timer = setTimeout(function () { if (p.pc === pc && stateOf(pc) !== 'connected') failed(p); }, 20000);
      if (offering) {
        try { p.tr = pc.addTransceiver('audio', { direction: 'sendrecv' }); } catch (e) { failed(p); return pc; }
        carry(p);
        pc.createOffer().then(function (d) { return pc.setLocalDescription({ type: 'offer', sdp: tune(d.sdp) }); }).then(function () { return gathered(pc); }).then(function () {
          if (p.pc === pc && ep === epoch) signal(p, pc, 'offer');
        }).catch(function () { if (p.pc === pc) failed(p); });
      }
      return pc;
    }
    function signal(p, pc, kind) {
      send({ t: 'voice_signal', table: at, to: p.player, kind: kind, sdp: pc.localDescription.sdp }).catch(function (e) {
        if (p.pc !== pc) return;
        var c = e && e.code;
        if (c === 'no_peer') gone(p.player);
        else if (c === 'not_in_voice') lost();
        else failed(p);
      });
    }
    function failed(p) {
      if (p.offerer && !p.retried && joined && cur.live) { p.retried = true; connect(p, true); }
      else { clearTimeout(p.timer); p.state = 'failed'; }
      redraw();
    }
    function onSignal(m) {
      var from = low(m.from);
      if (!joined || Number(m.table) !== at || !isAddr(from) || from === cur.me || isBlocked(from) || typeof m.sdp !== 'string') return;
      var p = peers[from];
      if (m.kind === 'offer') {
        p = peer(from);
        var pc = connect(p, false), ep = epoch;
        if (!pc) return;
        pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }).then(function () {
          var tr = pc.getTransceivers()[0];
          if (tr) { try { tr.direction = 'sendrecv'; } catch (e) { } p.tr = tr; carry(p); }
          return pc.createAnswer();
        }).then(function (d) { return pc.setLocalDescription({ type: 'answer', sdp: tune(d.sdp) }); }).then(function () { return gathered(pc); }).then(function () {
          if (p.pc === pc && ep === epoch) signal(p, pc, 'answer');
        }).catch(function () { if (p.pc === pc) failed(p); });
        changed();
      } else if (m.kind === 'answer' && p && p.pc && p.pc.signalingState === 'have-local-offer') {
        var pc2 = p.pc;
        pc2.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(function () { if (p.pc === pc2) failed(p); });
      }
    }
    function onPeer(m) {
      var a = low(m.player);
      if (!joined || Number(m.table) !== at || !isAddr(a)) return;
      if (a === cur.me) {
        if (m.on) { talk = m.talk !== false; if (!talk) { latched = false; held = false; dropMic(); mic.state = 'none'; } applyMic(); paint(); redraw(); }
        return;
      }
      if (!m.on) { gone(a); return; }
      if (isBlocked(a)) return;
      var p = peer(a, m.seat, m.talk);
      hear(p);
      if (m.offer === true) connect(p, true);
      changed();
    }

    function setIce(r) {
      ice.servers = Array.isArray(r.ice) ? r.ice : [];
      ice.relayOnly = r.relayOnly !== false;
      var ttl = Number(r.iceTtlS) > 0 ? Number(r.iceTtlS) : 600, ep = epoch;
      clearTimeout(ice.timer);
      ice.timer = setTimeout(function renew() {
        if (ep !== epoch || !joined) return;
        send({ t: 'voice_ice', table: at }).then(function (x) {
          if (ep !== epoch || !joined) return;
          ice.renewed += 1; setIce(x);
          each(function (p) { if (p.pc) { try { p.pc.setConfiguration({ iceServers: ice.servers, iceTransportPolicy: ice.relayOnly ? 'relay' : 'all', bundlePolicy: 'max-bundle' }); } catch (e) { } } });
        }, function () { if (ep === epoch && joined) ice.timer = setTimeout(renew, 20000); });
      }, (ttl >= 120 ? ttl - 60 : ttl / 2) * 1000);
    }

    function plain(e) {
      var c = e && e.code;
      return c === 'voice_off' ? 'Voice is off at this table right now.' : c === 'not_seated' ? 'Voice is for the players seated at this table.' : c === 'wrong_key' ? 'This seat is played from another browser.'
        : c === 'too_many' ? 'One moment, then try again.' : c === 'not_logged_in' || c === 'closed' ? 'Not connected to the table. Try again in a moment.' : 'Could not join voice. Try again.';
    }
    function join(byTap) {
      if (joining || !cur.voice || !cur.seated) return;
      if (byTap) unlock();
      if (!window.RTCPeerConnection) { say = 'This browser cannot do voice chat.'; sayBad = true; redraw(); return; }
      joining = true; say = ''; sayBad = false; closeAll(); clearTimeout(staleT);
      var ep = ++epoch, t = cur.table;
      paint(); redraw();
      send({ t: 'voice_join', table: t, blocks: listOf(K_BLOCK).filter(function (a) { return a !== cur.me; }) }).then(function (r) {
        if (ep !== epoch) return;
        joining = false; joined = true; again = false; at = t;
        talk = r.talk !== false; inHand = r.inHand !== false;
        setIce(r);
        (r.peers || []).forEach(function (x) { if (isAddr(x.player) && !isBlocked(x.player) && low(x.player) !== cur.me) connect(peer(x.player, x.seat, x.talk), true); });
        if (!pollT) pollT = setInterval(poll, POLL_MS);
        if (!talk) { dropMic(); mic.state = 'none'; }
        else if (byTap) { askMic(); if (!store.get(K_HINT, false)) wantHint = true; }
        else if (back && back.mic) { var want = back.on; askMic(true).then(function (ok) { if (ok && want && ep === epoch && joined) { latched = true; applyMic(); paint(); redraw(); } }); }
        back = null;
        applyMic(); paint(); changed();
      }, function (e) {
        if (ep !== epoch) return;
        joining = false;
        if (byTap) { say = plain(e); sayBad = true; paint(); redraw(); }
        else stop(false);
      });
    }
    function stop(tell) {
      var was = joined, t = at;
      epoch += 1; joined = false; joining = false; again = false; latched = false; held = false; needTap = false; wantHint = false;
      clearTimeout(ice.timer); clearTimeout(staleT); clearInterval(pollT); pollT = 0;
      queue.splice(0).forEach(function (it) { it.rej(Object.assign(new Error('left voice'), { code: 'left' })); });
      closeAll(); dropMic(); mic.state = 'none'; mic.wasOn = false;
      if (tell) back = null;
      if (was && tell) send({ t: 'voice_leave', table: t }).catch(noop);
      hideHint(); paint(); changed();
    }
    function lost() { if (joined && cur.live && cur.voice && cur.seated && !joining) { joined = false; join(false); } }

    function poll() {
      var now = Date.now(), ref = (window.performance && performance.timeOrigin ? performance.timeOrigin + performance.now() : now), turned = false;
      each(function (p) {
        var lv = 0;
        if (p.pc && p.track) {
          try {
            if (!p.rc) p.rc = p.pc.getReceivers().filter(function (r) { return r.track === p.track; })[0] || null;
            var src = p.rc && p.rc.getSynchronizationSources ? p.rc.getSynchronizationSources() : [];
            for (var i = 0; i < src.length; i++) { var age = ref - src[i].timestamp; if (!(age > 600 && age < 3600000) && src[i].audioLevel > lv) lv = src[i].audioLevel; }
          } catch (e) { lv = 0; }
        }
        p.raw = lv; p.level = quiet(p) ? 0 : lv;
        p.hist.push(p.level); if (p.hist.length > 8) p.hist.shift();
        if (p.level > SPEAK) p.spoke = now;
        var sp = now - p.spoke < HANG_MS;
        if (sp !== p.speaking) { p.speaking = sp; turned = true; }
      });
      var open = micOpen(), src = null;
      if (open) each(function (p) { if (!src && p.tr && p.state === 'connected') src = p.tr.sender; });
      if (open && src && src.getStats) {
        src.getStats().then(function (st) {
          var lv = null;
          st.forEach(function (r) { if (r.type === 'media-source' && typeof r.audioLevel === 'number') lv = r.audioLevel; });
          if (!micOpen()) return;
          mic.level = lv;
          if (lv !== null && lv > SPEAK) mic.spoke = Date.now();
          ring();
        }, noop);
      } else if (mic.level !== null) { mic.level = null; }
      ring();
      var mine = open && (mic.level === null || now - mic.spoke < HANG_MS);
      if (mine !== mic.shown) { mic.shown = mine; turned = true; }
      if (turned) { paintPlates(); paintDots(); }
      if (wantHint && joined && mic.state === 'ok' && !(sh && sh.isOpen)) { wantHint = false; store.set(K_HINT, true); showHint('Hold to talk. Tap to leave your mic on.', 4000); }
    }
    function ring() {
      var v = !micOpen() ? 0 : mic.level === null ? 0.4 : Math.min(1, Math.sqrt(Math.max(0, mic.level)) * 1.5);
      v = Math.round(v * 20) / 20;
      if (keyEl._lvl !== v) { keyEl._lvl = v; keyEl.style.setProperty('--lvl', String(v)); }
    }

    function paintPlates() {
      var seen = [];
      Object.keys(cur.plates).forEach(function (a) {
        var n = cur.plates[a], v = '', p = peers[a];
        if (!n || !n.setAttribute) return;
        if (joined && a === cur.me) v = mic.shown ? 'in talk' : 'in';
        else if (joined && p) v = isMuted(a) ? 'in muted' : p.speaking ? 'in talk' : 'in';
        if ((n.getAttribute('data-voice') || '') !== v) { if (v) n.setAttribute('data-voice', v); else n.removeAttribute('data-voice'); }
        if (v) seen.push(n);
      });
      marked.forEach(function (n) { if (seen.indexOf(n) < 0) n.removeAttribute('data-voice'); });
      marked = seen;
    }
    function paintDots() { Object.keys(dots).forEach(function (a) { var p = peers[a]; dots[a].classList.toggle('is-talk', !!(p && p.speaking)); }); }

    function mute(a, yes) { setIn(K_MUTE, a, yes); var p = peers[low(a)]; if (p) hear(p); changed(); }
    function setSound(yes) { sound = !!yes; store.set(K_SOUND, sound); each(hear); changed(); }
    function block(a, yes) {
      a = low(a); setIn(K_BLOCK, a, yes);
      if (yes) gone(a);
      if (joined) send({ t: 'voice_block', table: at, player: a, on: !!yes }).catch(noop);
      changed();
    }
    function report(a, reason) {
      a = low(a);
      return send({ t: 'voice_report', table: at, player: a, reason: reason }).then(function () {
        setIn(K_BLOCK, a, true); gone(a);
        say = 'Reported. You will not hear each other again.'; sayBad = false; view = { name: 'main' }; redraw();
      }, function (e) {
        var c = e && e.code;
        say = c === 'repeat' ? 'You already reported this player today.' : c === 'too_many' ? 'Too many reports for now. Try again later.' : c === 'no_peer' || c === 'not_in_voice' ? 'That player is no longer in voice here.' : 'The report was not sent. Try again.';
        sayBad = true; redraw();
      });
    }

    function open(v) { view = v || { name: 'main' }; if (!v) { say = ''; sayBad = false; } draw(); if (sh && !sh.isOpen) sh.open(); }
    function redraw() { if (sh && sh.isOpen) draw(); }
    function row(words, small, fn) { var b = key(null, null, fn); b.appendChild(document.createTextNode(words)); if (small) b.appendChild(h('i', null, small)); return b; }
    function sayNode() { var p = h('p', 'pk-sheet-say' + (sayBad ? ' is-bad' : ''), say); p.setAttribute('role', 'status'); return p; }
    function draw() {
      if (!o.sheet) return;
      var who = view.player ? nameOf(view.player) : '', p = view.player ? peers[view.player] : null;
      if ((view.name === 'player' || view.name === 'report') && !p) view = { name: 'main' };
      dots = {};
      if (view.name === 'player') {
        sh = o.sheet(who);
        sh.body.appendChild(h('p', 'pk-sub', seatWords(p) + ' · in voice at this table'));
        var m1 = h('nav', 'sm-menu');
        m1.appendChild(row('Block', 'you never hear each other again', function () { block(p.player, true); say = 'Blocked. You will not hear each other again, at any table.'; sayBad = false; view = { name: 'main' }; redraw(); }));
        m1.appendChild(row('Report', 'choose a reason', function () { say = ''; view = { name: 'report', player: p.player }; redraw(); }));
        sh.body.appendChild(m1);
        sh.foot.appendChild(key('sm-btn is-ghost', 'Back', function () { view = { name: 'main' }; redraw(); }));
        return;
      }
      if (view.name === 'report') {
        sh = o.sheet('Report ' + who);
        sh.body.appendChild(h('p', 'pk-sub', 'Why? The people who run this table read every report. Reporting also blocks this player for you.'));
        var m2 = h('nav', 'sm-menu');
        REASONS.forEach(function (r) { m2.appendChild(row(r[1], null, function () { if (m2._busy) return; m2._busy = true; report(p.player, r[0]); })); });
        sh.body.appendChild(m2);
        sh.foot.appendChild(sayNode());
        sh.foot.appendChild(key('sm-btn is-ghost', 'Back', function () { say = ''; view = { name: 'player', player: p.player }; redraw(); }));
        return;
      }
      if (view.name === 'blocked') {
        sh = o.sheet('Blocked players');
        var bl = listOf(K_BLOCK), ul0 = h('ul', 'pk-vlist');
        sh.body.appendChild(h('p', 'pk-sub', bl.length ? 'You and these players never hear each other, at any table.' : 'You have not blocked anyone.'));
        bl.forEach(function (a) {
          var li = h('li', 'pk-vrow'), w = h('span', 'pk-vwho');
          w.appendChild(h('b', null, nameOf(a)));
          li.appendChild(w); li.appendChild(key('pk-key pk-vmute', 'Unblock', function () { block(a, false); }));
          ul0.appendChild(li);
        });
        if (bl.length) sh.body.appendChild(ul0);
        sh.foot.appendChild(key('sm-btn is-ghost', 'Back', function () { view = { name: 'main' }; redraw(); }));
        return;
      }
      sh = o.sheet('Voice chat');
      sh.body.appendChild(h('p', 'pk-sub', joined ? 'You are in voice. Hold the mic key to talk, or tap it to leave your mic on.' : 'Talk with the players at this table.'));
      var nBlocked = listOf(K_BLOCK).length;
      if (!joined) {
        sh.body.appendChild(h('p', 'pk-vfine', 'Hold the mic key to talk, or tap it to leave your mic on. Seated players only. You can mute, block or report anyone.'));
        if (nBlocked) { var m0 = h('nav', 'sm-menu'); m0.appendChild(row('Blocked players', String(nBlocked), function () { view = { name: 'blocked' }; redraw(); })); sh.body.appendChild(m0); }
        sh.foot.appendChild(sayNode());
        var jk = key('sm-btn is-primary' + (joining ? ' is-busy' : ''), joining ? 'Joining…' : 'Join voice', function () { join(true); });
        jk.disabled = joining; jk.id = 'pkVoiceJoin';
        sh.foot.appendChild(jk);
        return;
      }
      var note = !talk ? 'This wallet listens only at this table.' : mic.state === 'refused' ? 'Your browser blocked the microphone. You can still listen.' : mic.state === 'nomic' ? 'No microphone was found. You can still listen.'
        : mic.state === 'paused' ? 'Your microphone is paused. Tap the mic key to resume.' : handShut() ? 'You are in this hand: your mic opens again when it is over.' : '';
      if (note) {
        var nb = h('div', 'pk-vnote'); nb.setAttribute('role', 'status'); nb.appendChild(h('p', null, note));
        if (talk && (mic.state === 'refused' || mic.state === 'nomic')) nb.appendChild(key('pk-key', 'Try again', function () { askMic(); }));
        sh.body.appendChild(nb);
      }
      if (say) sh.body.appendChild(sayNode());
      var list = Object.keys(peers).map(function (a) { return peers[a]; }).sort(function (x, y) { return x.seat - y.seat; });
      sh.body.appendChild(h('h3', 'pk-label', 'In voice'));
      if (!list.length) sh.body.appendChild(h('p', 'pk-empty', 'Nobody else is in voice yet. Players who join show here.'));
      else {
        var ul = h('ul', 'pk-vlist');
        list.forEach(function (x) {
          var li = h('li', 'pk-vrow'), dot = h('u', 'pk-vdot' + (x.speaking ? ' is-talk' : '')), w = h('span', 'pk-vwho'), nm = nameOf(x.player), muted = isMuted(x.player);
          w.appendChild(h('b', null, nm));
          w.appendChild(h('i', null, seatWords(x) + (!x.talk ? ' · listening only' : x.state === 'failed' ? ' · not connected' : x.state !== 'connected' ? ' · connecting' : '')));
          var mk = key('pk-key pk-vmute', muted ? 'Muted' : 'Mute', function () { mute(x.player, !isMuted(x.player)); });
          mk.setAttribute('aria-pressed', muted ? 'true' : 'false'); mk.setAttribute('aria-label', (muted ? 'Unmute ' : 'Mute ') + nm);
          var more = key('pk-key pk-vmore', null, function () { say = ''; view = { name: 'player', player: x.player }; redraw(); });
          more.innerHTML = DOTS;
          more.setAttribute('aria-label', 'Block or report ' + nm);
          li.appendChild(dot); li.appendChild(w); li.appendChild(mk); li.appendChild(more);
          ul.appendChild(li); dots[x.player] = dot;
        });
        sh.body.appendChild(ul);
      }
      var menu = h('nav', 'sm-menu');
      menu.appendChild(row('Table sound', sound ? 'on · turn off' : 'off · turn on', function () { setSound(!sound); }));
      if (nBlocked) menu.appendChild(row('Blocked players', String(nBlocked), function () { view = { name: 'blocked' }; redraw(); }));
      menu.appendChild(h('hr'));
      menu.appendChild(row('Leave voice', null, function () { stop(true); if (sh) sh.close(); }));
      sh.body.appendChild(menu);
    }

    function sync(st) {
      try {
        var was = cur;
        cur = { voice: !!st.voice, seated: !!st.seated, live: !!st.live, table: Number(st.table) || 0, me: low(st.me), dealt: !!st.dealt, inHand: st.inHand !== false, plates: st.plates || {} };
        var same = was.table === cur.table && was.me === cur.me;
        if (!joined && !joining) inHand = cur.inHand;
        if ((joined || joining || again) && (!same || !cur.voice || !cur.seated)) stop(same && cur.live);
        else if (again && cur.live) { again = false; join(false); }
        else if (joined && cur.live && !was.live) { clearTimeout(staleT); join(false); }
        else if (joined && !cur.live && was.live) {
          clearTimeout(staleT);
          staleT = setTimeout(function () { if (joined && !cur.live) { var was2 = { mic: mic.state === 'ok' || mic.state === 'paused', on: latched || mic.wasOn }; stop(false); again = true; back = was2; } }, 10000);
        }
        if (was.dealt !== cur.dealt) applyMic();
        paint(); fitKey(); paintPlates();
      } catch (e) { try { console.error('poker voice: ' + (e && e.stack || e)); } catch (e2) { } }
    }
    function receive(m) {
      try {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'voice_signal') onSignal(m);
        else if (m.t === 'voice_peer') onPeer(m);
        else if (m.t === 'voice_state' && !m.on && (joined || joining || again)) stop(false);
      } catch (e) { try { console.error('poker voice: ' + (e && e.stack || e)); } catch (e2) { } }
    }
    function stats() {
      return { shown: cur.voice && cur.seated, joined: joined, joining: joining, state: keyState(), mic: mic.state, open: micOpen(), latched: latched, held: held, talk: talk, inHand: inHand, sound: sound,
        relayOnly: ice.relayOnly, renewed: ice.renewed, sent: sentAll, made: madeAll, blocked: listOf(K_BLOCK),
        peers: Object.keys(peers).map(function (a) {
          var p = peers[a];
          return { player: a, seat: p.seat, talk: p.talk, state: p.state, offerer: p.offerer, raw: p.raw, level: p.level, peak: Math.max.apply(null, [0].concat(p.hist)), speaking: p.speaking, muted: isMuted(a), playing: !!(p.el && !p.el.paused), silent: p.el ? !!p.el.muted : null };
        }) };
    }
    function pairs() {
      return Promise.all(Object.keys(peers).map(function (a) {
        var p = peers[a];
        if (!p.pc) return { player: a, local: '', remote: '', localPort: 0, remotePort: 0 };
        return p.pc.getStats().then(function (st) {
          var out = { player: a, local: '', remote: '', localPort: 0, remotePort: 0 };
          st.forEach(function (r) {
            if (r.type !== 'transport' || !r.selectedCandidatePairId) return;
            var pr = st.get(r.selectedCandidatePairId), l = pr && st.get(pr.localCandidateId), q = pr && st.get(pr.remoteCandidateId);
            if (l && q) { out.local = l.candidateType; out.remote = q.candidateType; out.localPort = l.port; out.remotePort = q.port; }
          });
          return out;
        });
      }));
    }
    paint();
    return {
      sync: sync, receive: receive, open: function () { open(); }, stats: stats, pairs: pairs, leave: function () { stop(true); },
      label: function () { var n = Object.keys(peers).length; return joined ? 'on · ' + (n ? n + (n === 1 ? ' other player' : ' other players') : 'nobody else yet') : 'off · join'; },
      get shown() { return cur.voice && cur.seated; }, get joined() { return joined; }, node: keyEl
    };
  }

  var api = { table: function (o) { var v = table(o); api.now = v; return v; }, now: null, tune: tune };
  window.ConfettiVoice = api;
})();
