(function () {
  'use strict';
  var E = window.Engine, native = window.Android || null;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- saved data ---------- */
  function load(key) {
    try { return native ? native.load(key) : localStorage.getItem(key); } catch (e) { return null; }
  }
  function store(key, value) {
    try { if (native) native.save(key, value); else localStorage.setItem(key, value); } catch (e) { /* nowhere to save */ }
  }

  var S = { name: 'Player', avatar: 0, theme: null, xp: 0, beaten: [0, 0, 0, 0, 0], played: 0, history: [], game: null };
  var photo = load('photo') || '';
  try { Object.assign(S, JSON.parse(load('state') || '{}')); } catch (e) { /* unreadable save: start fresh */ }
  if (S.game && !(S.game.grid && S.game.grid.length === 81 && S.game.solution && S.game.solution.length === 81)) S.game = null;
  function save() { store('state', JSON.stringify(S)); }

  /* ---------- formatting ---------- */
  function clock(ms) {
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return h ? h + ':' + p(m) + ':' + p(s % 60) : m + ':' + p(s % 60);
  }
  function duration(ms) {
    var m = Math.floor(ms / 60000), h = Math.floor(m / 60);
    return h ? h + 'h ' + (m % 60) + 'm' : m + 'm';
  }
  function haptic(kind) { if (native) try { native.haptic(kind); } catch (e) { /* not supported */ } }

  /* ---------- theme ---------- */
  function isDark() {
    if (S.theme) return S.theme === 'dark';
    return native ? native.systemDark() : matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function applyTheme() {
    var d = isDark();
    document.documentElement.classList.toggle('dark', d);
    $('theme').querySelector('use').setAttribute('href', d ? '#i-sun' : '#i-moon');
    if (native) native.bars(d);
  }

  /* ---------- menu ---------- */
  var COLORS = ['#1b6b51', '#b4472f', '#3d5a98', '#7a4a8c', '#8a6100', '#15302a'];
  function paintAvatar(node, which, name) {
    var isPhoto = which === 'photo' && photo;
    node.style.backgroundImage = isPhoto ? 'url("' + photo + '")' : '';
    node.style.backgroundColor = COLORS[isPhoto ? 0 : (which | 0)];
    node.textContent = isPhoto ? '' : (Array.from(name.trim())[0] || 'P').toUpperCase();
  }
  function step(i, rank) { return el('span', 'step ' + (i < rank ? 'past' : i === rank ? 'now' : ''), i + 1); }

  function renderMenu() {
    var lv = E.levelOf(S.xp), elo = E.elo(S.history), r = E.rankOf(elo), next = E.RANKS[r + 1];
    paintAvatar($('avatar'), S.avatar, S.name);
    $('name').textContent = S.name;
    $('level').textContent = 'Level ' + lv.level;
    $('xpText').textContent = lv.into + ' / ' + lv.need + ' EXP';
    $('xpBar').style.width = 100 * lv.into / lv.need + '%';
    $('ladder').textContent = '';
    E.RANKS.forEach(function (_, i) {
      var s = step(i, r); s.style.setProperty('--n', i); $('ladder').appendChild(s);
    });
    $('rankName').textContent = E.RANKS[r].name;
    $('rankNext').textContent = next ? (next.min - elo) + ' Elo to ' + next.name : 'Highest rank reached';
    $('sBeaten').textContent = S.beaten.reduce(function (a, b) { return a + b; }, 0);
    $('sTime').textContent = duration(S.played);
    $('sElo').textContent = elo;
    $('resume').hidden = !S.game;
    $('newGame').classList.toggle('primary', !S.game);
    if (S.game) $('resumeInfo').textContent = E.DIFFS[S.game.diff].name + ', ' + clock(S.game.ms);
  }

  /* ---------- screens and sheets ---------- */
  var screen = 'menu', sheet = null;
  function show(name) {
    screen = name;
    $('menu').hidden = name !== 'menu';
    $('game').hidden = name !== 'game';
    if (name === 'menu') renderMenu(); else { layout(); renderGame(); }
    last = performance.now();
  }
  function open(name) {
    if (sheet) $('sheet-' + sheet).hidden = true;
    sheet = name;
    $('backdrop').hidden = false;
    $('sheet-' + name).hidden = false;
    $('sheet-' + name).scrollTop = 0;
  }
  function close() {
    if (!sheet) return;
    $('sheet-' + sheet).hidden = true;
    $('backdrop').hidden = true;
    sheet = null;
  }
  function toMenu() { cancelDrag(); clearTimeout(resultTimer); close(); save(); show('menu'); }

  // Android back button. Returns true when handled here.
  window.onBack = function () {
    if (sheet === 'result') { toMenu(); return true; }
    if (sheet) { close(); return true; }
    if (screen === 'game') { toMenu(); return true; }
    return false;
  };

  function openNew() {
    $('replaceNote').textContent = S.game
      ? 'This replaces your paused ' + E.DIFFS[S.game.diff].name + ' game.' : '';
    var list = $('diffList'); list.textContent = '';
    E.DIFFS.forEach(function (d) {
      var b = el('button', 'row'), pips = el('span', 'pips'), g = el('span', 'grow');
      for (var i = 0; i < 9; i++) pips.appendChild(el('i', i < [1, 3, 5, 7, 9][d.id] ? 'on' : ''));
      g.appendChild(el('b', '', d.name));
      g.appendChild(el('small', '', S.beaten[d.id] ? 'Beaten ' + S.beaten[d.id] + (S.beaten[d.id] === 1 ? ' time' : ' times') : 'Not beaten yet'));
      b.appendChild(pips); b.appendChild(g);
      b.appendChild(el('span', 'end', '+' + d.xp + ' EXP'));
      b.onclick = function () { start(d.id); };
      list.appendChild(b);
    });
    open('new');
  }

  function openRanks() {
    var r = E.rankOf(E.elo(S.history)), list = $('rankList'), rec = $('recent');
    list.textContent = ''; rec.textContent = '';
    E.RANKS.forEach(function (k, i) {
      var row = el('div', 'row'), g = el('span', 'grow');
      row.appendChild(step(i, r)); g.appendChild(el('b', '', k.name)); row.appendChild(g);
      row.appendChild(el('span', 'end', k.min + ' Elo'));
      list.appendChild(row);
    });
    if (!S.history.length) rec.appendChild(el('p', '', 'Beat a puzzle and it will show up here.'));
    S.history.slice().reverse().forEach(function (h) {
      [E.DIFFS[h.d].name, clock(h.t * 1000), h.m + (h.m === 1 ? ' mistake' : ' mistakes'), '+' + h.p]
        .forEach(function (t) { rec.appendChild(el('span', '', t)); });
    });
    open('rank');
  }

  /* ---------- profile ---------- */
  var pick = 0;
  function renderAvatars() {
    var box = $('avatars'), options = COLORS.map(function (_, i) { return i; });
    if (photo) options.unshift('photo');
    box.textContent = '';
    options.forEach(function (o) {
      var b = el('button', 'avatar');
      paintAvatar(b, o, $('nameInput').value);
      b.setAttribute('aria-label', o === 'photo' ? 'Your photo' : 'Color ' + (o + 1));
      b.setAttribute('aria-pressed', o === pick);
      b.onclick = function () { pick = o; renderAvatars(); };
      box.appendChild(b);
    });
  }
  function openProfile() { $('nameInput').value = S.name; pick = S.avatar; renderAvatars(); open('profile'); }
  $('nameInput').oninput = renderAvatars;
  $('photoBtn').onclick = function () { $('photoInput').click(); };
  $('photoInput').onchange = function () {
    var f = this.files[0]; this.value = '';
    if (!f) return;
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas'), s = Math.min(img.naturalWidth, img.naturalHeight);
      c.width = c.height = 256;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
      photo = c.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(url);
      store('photo', photo); pick = 'photo'; renderAvatars();
    };
    img.onerror = function () { URL.revokeObjectURL(url); };
    img.src = url;
  };
  $('saveProfile').onclick = function () {
    S.name = $('nameInput').value.trim() || 'Player';
    S.avatar = pick; save(); $('nameInput').blur(); close(); renderMenu();
  };

  /* ---------- game ---------- */
  var G = null, cells = [], tiles = [], ghost, sel = 0, selCell = -1, noting = false, resultTimer = 0;

  function start(diff) {
    var p = E.generate(diff);
    G = S.game = {
      diff: diff, puzzle: p.puzzle, solution: p.solution, grid: p.puzzle.slice(),
      notes: new Array(81).fill(0), ms: 0, mistakes: 0
    };
    sel = 0; selCell = -1; noting = false;
    save(); close(); show('game');
  }
  function resume() { G = S.game; sel = 0; selCell = -1; show('game'); }

  function buildGame() {
    var board = $('board'), b, i;
    for (b = 0; b < 9; b++) {
      var box = el('div', 'box');
      for (i = 0; i < 9; i++) {
        var at = (Math.floor(b / 3) * 3 + Math.floor(i / 3)) * 9 + (b % 3) * 3 + i % 3;
        cells[at] = box.appendChild(el('div', 'cell'));
        cells[at].dataset.i = at;
      }
      board.appendChild(box);
    }
    ghost = board.appendChild(el('div')); ghost.id = 'ghost'; ghost.appendChild(el('span'));
    board.addEventListener('click', function (e) {
      var c = e.target.closest('.cell'); if (!c || !G || G.done) return;
      var i = +c.dataset.i;
      if (selCell === i) { selCell = -1; sel = 0; } else { selCell = i; sel = G.grid[i]; }
      renderGame();
    });
    for (i = 1; i <= 9; i++) (function (d) {
      var t = tiles[d] = el('div', 'tile');
      t.appendChild(el('span', '', d)); t.appendChild(el('small'));
      t.addEventListener('pointerdown', function (e) { pickUp(e, d); });
      $('tray').appendChild(t);
    })(i);
    var n = el('button', 'tile toggle'); n.id = 'notes';
    n.innerHTML = '<svg><use href="#i-pencil"/></svg>Notes';
    n.onclick = function () { noting = !noting; renderGame(); };
    $('tray').appendChild(n);
  }

  function layout() {
    var w = Math.min(innerWidth, 520), h = innerHeight, st = document.documentElement.style;
    var tile = Math.floor(Math.min(66, (w - 24 - 40) / 5, h * 0.105));
    var board = Math.min(w - 20, h - 54 - 30 - 20 - (2 * tile + 10) - 28);
    var cell = Math.floor((board - 14) / 9);           // 4 border + 4 box gaps + 6 hairlines
    st.setProperty('--tile-size', tile + 'px');
    st.setProperty('--cell', cell + 'px');
    st.setProperty('--board', cell * 9 + 14 + 'px');
  }

  function left(d) { var n = 9; for (var i = 0; i < 81; i++) if (G.grid[i] === d) n--; return n; }

  function renderGame() {
    if (!G) return;
    var focus = drag ? drag.target : selCell;
    $('gDiff').textContent = E.DIFFS[G.diff].name;
    $('gTime').textContent = clock(G.ms);
    $('gMistakes').textContent = G.mistakes;
    for (var i = 0; i < 81; i++) {
      var c = cells[i], v = G.grid[i];
      c.classList.toggle('given', !!G.puzzle[i]);
      c.classList.toggle('mine', !!v && !G.puzzle[i]);
      c.classList.toggle('same', !!sel && v === sel);
      c.classList.toggle('peer', focus >= 0 && (focus === i || E.PEERS[focus].indexOf(i) >= 0));
      var key = v ? 'v' + v : 'n' + G.notes[i] + '/' + sel;
      if (c.dataset.key === key) continue;
      c.dataset.key = key; c.textContent = '';
      if (v) c.appendChild(el('span', '', v));
      else if (G.notes[i]) {
        var n = el('div', 'notes');
        for (var d = 1; d <= 9; d++)
          n.appendChild(el('i', d === sel ? 'on' : '', G.notes[i] & (1 << d) ? d : '')).style.fontStyle = 'normal';
        c.appendChild(n);
      }
    }
    for (var t = 1; t <= 9; t++) {
      var l = left(t);
      tiles[t].classList.toggle('done', !l);
      tiles[t].classList.toggle('sel', sel === t && !drag);
      tiles[t].lastChild.textContent = l || '';
    }
    $('notes').setAttribute('aria-pressed', noting);
    $('tray').classList.toggle('noting', noting);
  }

  function replay(node, cls, ms) {
    node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
    setTimeout(function () { node.classList.remove(cls); }, ms);
  }

  /* ---------- drag and drop ---------- */
  var drag = null;
  function place(node, x, y, scale, rot) {
    node.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) rotate(' + (rot || 0) + 'deg) scale(' + scale + ')';
  }

  function pickUp(e, d) {
    if (drag || !G || G.done || sheet || (e.button && e.button > 0)) return;
    if (!left(d)) { sel = sel === d ? 0 : d; selCell = -1; renderGame(); return; }
    e.preventDefault();
    var t = tiles[d], r = t.getBoundingClientRect(), b = $('board').getBoundingClientRect();
    var node = el('div', 'held' + (noting ? ' note' : ''));
    node.appendChild(el('div', '', d));
    document.body.appendChild(node);
    drag = {
      d: d, id: e.pointerId, node: node, tile: t, note: noting, target: -1, wasSel: sel === d && selCell < 0,
      hx: r.left + r.width / 2, hy: r.top + r.height / 2, scale: 1, above: 0,   // home
      x: r.left + r.width / 2, y: r.top + r.height / 2, rot: 0,                 // drawn position
      fx: e.clientX, fy: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, // finger
      lift: e.pointerType === 'mouse' ? 0 : r.height * 0.8,                     // aim point stays clear of the thumb
      board: b, rects: cells.map(function (c) { return c.getBoundingClientRect(); }), t: performance.now()
    };
    place(node, drag.x, drag.y, 1, 0);
    t.classList.add('away');
    sel = d; selCell = -1;
    renderGame(); haptic('pick');
    drag.raf = requestAnimationFrame(frame);
  }

  function aim() { return { x: drag.fx, y: drag.fy - drag.lift }; }

  function frame(now) {
    if (!drag) return;
    var dt = Math.min(50, now - drag.t), k = 1 - Math.pow(0.0000001, dt / 400), a = aim(), vx = a.x - drag.x;
    drag.t = now;
    // Over the board the tile shrinks and hovers just above the outlined square, so both stay visible.
    var b = drag.board, cell = drag.rects[0].width;
    var over = drag.moved && a.x > b.left && a.x < b.right && a.y > b.top - cell / 2 && a.y < b.bottom + cell / 2;
    var ease = Math.min(1, dt / 60);
    drag.scale += ((over ? cell * 1.12 / drag.node.offsetWidth : 1.08) - drag.scale) * ease;
    drag.above += ((over ? cell * 1.12 : 0) - drag.above) * ease;
    drag.x += vx * k; drag.y += (a.y - drag.y) * k;
    drag.rot += (Math.max(-16, Math.min(16, vx * 0.5)) - drag.rot) * Math.min(1, dt / 70);  // leans into the movement
    place(drag.node, drag.x, drag.y - drag.above, drag.scale, drag.rot);
    drag.raf = requestAnimationFrame(frame);
  }

  function findTarget() {
    var a = aim(), R = drag.rects, s = R[0].width, cur = drag.target;
    // Stay on the current square until clearly past its edge, so it does not flicker on a border.
    if (cur >= 0 && Math.abs(a.x - R[cur].left - s / 2) < s * 0.62 && Math.abs(a.y - R[cur].top - s / 2) < s * 0.62) return cur;
    for (var i = 0; i < 81; i++)
      if (a.x >= R[i].left - 1 && a.x <= R[i].right + 1 && a.y >= R[i].top - 1 && a.y <= R[i].bottom + 1) return G.grid[i] ? -1 : i;
    return -1;
  }

  function updateTarget() {
    var t = findTarget();
    if (t === drag.target) return;
    drag.target = t;
    if (t >= 0) {
      var r = drag.rects[t], wasOn = ghost.classList.contains('on');
      if (!wasOn) ghost.style.transition = 'opacity .12s';
      ghost.style.transform = 'translate(' + (r.left - drag.board.left - 2) + 'px,' + (r.top - drag.board.top - 2) + 'px)';
      if (!wasOn) { void ghost.offsetWidth; ghost.style.transition = ''; }
      ghost.firstChild.textContent = drag.d;
      ghost.classList.toggle('note', drag.note);
      haptic('tick');
    }
    ghost.classList.toggle('on', t >= 0);
    renderGame();
  }

  addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.fx = e.clientX; drag.fy = e.clientY;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
    if (drag.moved) updateTarget();
  });
  addEventListener('pointerup', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.fx = e.clientX; drag.fy = e.clientY;
    if (drag.moved) updateTarget();
    drop();
  });
  addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.id) cancelDrag(); });

  function glide(h, x, y, scale, ms, then) {
    h.node.classList.add('landing');
    h.node.style.transition = 'transform ' + ms + 'ms cubic-bezier(.2,.9,.3,1)';
    void h.node.offsetWidth;
    place(h.node, x, y, scale, 0);
    setTimeout(then, ms);
  }
  function release() {
    var h = drag; drag = null;
    cancelAnimationFrame(h.raf);
    ghost.classList.remove('on');
    return h;
  }
  function goHome(h) {
    glide(h, h.hx, h.hy, 1, 220, function () { h.node.remove(); h.tile.classList.remove('away'); });
  }
  function cancelDrag() { if (drag) { goHome(release()); renderGame(); } }

  function drop() {
    var h = release(), i = h.target;
    if (i < 0) {                                  // a tap highlights the number; a miss just returns the tile
      if (!h.moved && h.wasSel) sel = 0;
      goHome(h); renderGame(); return;
    }
    var r = h.rects[i], cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var fit = r.width / h.node.offsetWidth;
    if (h.note) {
      G.notes[i] ^= 1 << h.d;
      glide(h, cx, cy, fit * 0.4, 120, function () { h.node.remove(); h.tile.classList.remove('away'); });
      renderGame(); save(); return;
    }
    if (G.solution[i] !== h.d) {
      G.mistakes++;
      glide(h, cx, cy, fit, 90, function () {
        h.node.classList.remove('landing'); h.node.classList.add('wrong');
        haptic('wrong'); replay($('gMistakesWrap'), 'bump', 500);
        setTimeout(function () { h.node.classList.remove('wrong'); goHome(h); }, 430);
      });
      renderGame(); save(); return;
    }
    G.grid[i] = h.d; G.notes[i] = 0;
    E.PEERS[i].forEach(function (p) { G.notes[p] &= ~(1 << h.d); });
    var won = G.grid.every(function (v, k) { return v === G.solution[k]; });
    cells[i].classList.add('arriving');
    glide(h, cx, cy, fit, 110, function () {
      h.node.remove(); h.tile.classList.remove('away');
      cells[i].classList.remove('arriving'); replay(cells[i], 'pop', 350);
    });
    haptic('drop');
    if (won) finish(i);
    else {
      E.UNITS.forEach(function (u) {
        if (u.indexOf(i) >= 0 && u.every(function (c) { return G.grid[c]; })) ripple(u, i, 'flash');
      });
      save();
    }
    renderGame();
  }

  function ripple(list, from, cls) {
    list.forEach(function (c) {
      var d = Math.max(Math.abs(E.ROW[c] - E.ROW[from]), Math.abs(E.COL[c] - E.COL[from]));
      cells[c].style.setProperty('--d', 0.1 + d * 0.05 + 's');
      replay(cells[c], cls, 1200);
    });
  }

  function finish(at) {
    var d = E.DIFFS[G.diff], sec = Math.floor(G.ms / 1000), s = E.score(G.diff, sec, G.mistakes);
    var before = { elo: E.elo(S.history), lv: E.levelOf(S.xp) }, full = S.history.length >= E.WINDOW;
    G.done = true;
    S.history = S.history.concat({ p: s.points, d: G.diff, t: sec, m: G.mistakes }).slice(-E.WINDOW);
    S.xp += d.xp; S.beaten[G.diff]++; S.game = null;
    save();                                       // result and cleared game are written together
    sel = 0; selCell = -1; haptic('win');
    ripple(cells.map(function (_, i) { return i; }), at, 'wave');

    var elo = E.elo(S.history), lv = E.levelOf(S.xp), r0 = E.rankOf(before.elo), r1 = E.rankOf(elo), news = [];
    if (r1 > r0) news.push('You reached ' + E.RANKS[r1].name);
    if (lv.level > before.lv.level) news.push('Level ' + lv.level + ' unlocked');
    $('rTitle').textContent = d.name + ' puzzle beaten';
    $('rNews').textContent = news.join('. ');
    $('rTime').textContent = clock(G.ms);
    $('rMistakes').textContent = G.mistakes;
    $('rPoints').textContent = '+' + s.points;
    $('rWhy').textContent = d.name + ' is worth ' + s.base + '. Your time multiplied it by ' + s.time.toFixed(2) +
      ' and mistakes by ' + s.mistakes.toFixed(2) + '. Your Elo is now ' + elo + '.' +
      (full ? ' Your oldest game no longer counts.' : '');
    $('rLevel').textContent = 'Level ' + lv.level;
    $('rXp').textContent = '+' + d.xp + ' EXP';
    $('again').textContent = 'Play another ' + d.name;
    $('rBar').style.width = (lv.level > before.lv.level ? 0 : 100 * before.lv.into / before.lv.need) + '%';
    resultTimer = setTimeout(function () {
      open('result');
      setTimeout(function () { $('rBar').style.width = 100 * lv.into / lv.need + '%'; }, 300);
    }, 1200);
  }

  /* ---------- clock: runs only while the board is on screen ---------- */
  var last = performance.now(), asleep = false, unsaved = 0;
  setInterval(function () {
    var now = performance.now(), dt = Math.min(1000, now - last);   // a frozen app never adds a jump
    last = now;
    if (screen !== 'game' || !G || G.done || asleep || document.hidden) return;
    G.ms += dt; S.played += dt; unsaved += dt;
    $('gTime').textContent = clock(G.ms);
    if (unsaved > 3000) { unsaved = 0; save(); }
  }, 250);
  window.onSleep = function () { asleep = true; cancelDrag(); save(); };
  window.onWake = function () { asleep = false; last = performance.now(); if (!S.theme) applyTheme(); };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { cancelDrag(); save(); } else last = performance.now();
  });

  /* ---------- wiring ---------- */
  buildGame(); layout(); applyTheme(); renderMenu();
  addEventListener('resize', function () { cancelDrag(); layout(); });
  $('back').onclick = toMenu;
  $('resume').onclick = resume;
  $('newGame').onclick = openNew;
  $('editProfile').onclick = openProfile;
  $('rankBtn').onclick = openRanks;
  $('theme').onclick = function () { S.theme = isDark() ? 'light' : 'dark'; save(); applyTheme(); };
  $('again').onclick = function () { start(G.diff); };
  $('toMenu').onclick = toMenu;
  $('backdrop').onclick = function () { if (sheet !== 'result') close(); };
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();
