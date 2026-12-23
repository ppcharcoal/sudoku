(function () {
  'use strict';
  var E = window.Engine, A = window.Art, Scene = window.Scene, Scenery = window.Scenery, Sound = window.Sound, native = window.Android || null;
  var $ = function (id) { return document.getElementById(id); };
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function art(cls, svg) { var n = el('span', cls); n.style.display = 'block'; n.innerHTML = svg; return n; }   // svg only ever comes from art.js
  function icon(id, cls) { var n = el('span'); n.innerHTML = '<svg class="' + (cls || '') + '"><use href="#' + id + '"/></svg>'; return n.firstChild; }

  /* ---------- saved data ---------- */
  function load(key) {
    try { return native ? native.load(key) : localStorage.getItem(key); } catch (e) { return null; }
  }
  function store(key, value) {
    try { if (native) native.save(key, value); else localStorage.setItem(key, value); } catch (e) { /* nowhere to save */ }
  }

  var S = {
    name: 'Player', avatar: 0, theme: null, accent: 'mono', frame: 'none', sound: true, motion: true, pick: 0, places: [0, 0, 0, 0, 0], made: [], place: 'random', channel: 'release', last: 0,
    xp: 0, beaten: [0, 0, 0, 0, 0], flawless: null, best: 0, got: [], fresh: 0, played: 0, history: [], game: null
  };
  var photo = load('photo') || '';
  try { Object.assign(S, JSON.parse(load('state') || '{}')); } catch (e) { /* unreadable save: start fresh */ }
  if (S.game && !(S.game.grid && S.game.grid.length === 81 && S.game.solution && S.game.solution.length === 81)) S.game = null;
  function save() { store('state', JSON.stringify(S)); }

  /* ---------- things to wear and the shop ---------- */
  var KINDS = { accent: E.ACCENTS, frame: E.FRAMES, avatar: E.AVATARS, place: E.PLACE_ITEMS };
  function item(kind, id) { return KINDS[kind].filter(function (x) { return x.id === id; })[0]; }
  function prize(kind, id) { return E.ACHS.filter(function (a) { return a[kind] === id; })[0]; }
  /* May this be used? Free things, achievements earned, and things bought. */
  var tester = false;                                                       // testing builds: everything for a while, never saved
  function owns(kind, id) {
    if (tester && id !== 'random') return true;
    if (kind === 'place') { var d = +String(id)[0]; return id === 'random' || (d < 5 ? S.beaten[d] > 0 : S.owned.indexOf(id) >= 0); }
    if (kind === 'avatar' && (typeof id === 'number' || id === 'photo')) return true;
    var x = item(kind, id); if (!x) return false;
    if (x.price) return S.owned.indexOf(id) >= 0;
    var a = prize(kind, id); return !a || S.got.indexOf(a.id) >= 0;
  }
  function tagOf(x) { return x.anim ? 'Animated' : x.fx ? 'Textured' : ''; }

  /* Adds any newly earned achievements and returns them. */
  function award() {
    S.best = Math.max(S.best, E.rankOf(E.elo(S.history)));
    var fresh = E.earned(S).filter(function (a) { return S.got.indexOf(a.id) < 0; });
    fresh.forEach(function (a) { S.got.push(a.id); });
    S.fresh += fresh.length;
    return fresh;
  }
  if (!S.flawless) {            // save from version 1: credit what its history still shows
    S.flawless = [0, 0, 0, 0, 0];
    S.history.forEach(function (h) { if (!h.m) S.flawless[h.d]++; });
    award(); save();
  }
  if (S.coins == null) {        // save from before the shop: pay for past wins, and work out what the history shows
    S.coins = S.earned = S.beaten.reduce(function (t, n, i) { return t + n * E.COINS[i]; }, 0);
    S.owned = []; S.notes = 0; S.fastest = [0, 0, 0, 0, 0]; S.streak = S.bestStreak = 0;
    S.history.forEach(function (h) {
      if (!S.fastest[h.d] || h.t < S.fastest[h.d]) S.fastest[h.d] = h.t;
      S.streak = h.m ? 0 : S.streak + 1; S.bestStreak = Math.max(S.bestStreak, S.streak);
    });
    var moved = { yellow: 'gold', pink: 'silver', red: 'ember' };   // these were prizes before and are now in the shop
    if (moved[S.accent]) S.accent = moved[S.accent];
    award(); save();
  }
  ['accent', 'frame', 'avatar'].forEach(function (k) { if (!owns(k, S[k])) { S[k] = k === 'accent' ? 'mono' : k === 'frame' ? 'none' : 0; save(); } });   // also puts back what tester mode lent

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
  var sfx = Sound.play;
  function haptic(kind) { if (native) try { native.haptic(kind); } catch (e) { /* not supported */ } }
  function find(list, id) { return list.filter(function (x) { return x.id === id; })[0] || list[0]; }

  /* ---------- theme and accent ---------- */
  function isDark() {
    if (S.theme) return S.theme === 'dark';
    return native ? native.systemDark() : matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function hexOf(a) { return isDark() ? a.dark : a.light; }
  function accentHex() { return hexOf(find(E.ACCENTS, S.accent)); }
  function sideOf(hex) { return hex === '#1d1d1d' ? '#000000' : A.shade(hex, -0.42); }
  function mix(a, b, t) { return '#' + [1, 3, 5].map(function (i) { var x = parseInt(a.substr(i, 2), 16), y = parseInt(b.substr(i, 2), 16); return ('0' + Math.round(x + (y - x) * t).toString(16)).slice(-2); }).join(''); }
  function applyTheme() {
    var d = isDark(), st = document.documentElement.style, hex = accentHex();
    var rgb = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }).join(',');
    document.documentElement.classList.toggle('dark', d);
    st.setProperty('--accent', hex);
    st.setProperty('--accent-side', sideOf(hex));
    var a = find(E.ACCENTS, S.accent), cl = document.documentElement.classList;
    st.setProperty('--on-accent', d ? '#141414' : a.on || '#ffffff');
    Array.prototype.slice.call(cl).forEach(function (c) { if (/^fx/.test(c)) cl.remove(c); });
    if (a.fx) { cl.add('fx'); cl.add('fx-' + a.fx); if (a.anim) cl.add('fx-anim'); }
    st.setProperty('--tint', 'rgba(' + rgb + ',' + (d ? 0.2 : S.accent === 'mono' ? 0.13 : 0.2) + ')');
    var tints = d ? { slab: ['#3a3a3a', 0.1], 'slab-side': ['#232323', 0.12], hole: ['#171717', 0.07], 'tile-side': ['#161616', 0.08], track: ['#3a3a3a', 0.12] }
      : { slab: ['#e2e2e2', 0.07], 'slab-side': ['#adadad', 0.22], hole: ['#c9c9c9', 0.1], 'tile-side': ['#b8b8b8', 0.18], edge: ['#c4c4c4', 0.16], track: ['#d2d2d2', 0.12] };
    ['slab', 'slab-side', 'hole', 'tile-side', 'edge', 'track'].forEach(function (k) {      // the board and the sides of things take a hint of the color, so they belong to the scene
      if (S.accent === 'mono' || !tints[k]) st.removeProperty('--' + k); else st.setProperty('--' + k, mix(tints[k][0], hex, tints[k][1]));
    });
    var css = getComputedStyle(document.documentElement), v = function (n) { return css.getPropertyValue('--' + n).trim(); };
    Scene.colors({ ink: v('ink'), accent: hex, slab: v('slab'), slabSide: v('slab-side'), hole: v('hole'), wall: d ? '#060606' : S.accent === 'mono' ? '#8f8f8f' : mix('#959595', hex, 0.22),
      fixed: v('fixed'), tile: v('tile'), side: v('tile-side'), shade: v('shade'), dark: d, });
    if (native) native.bars(d);
  }

  /* ---------- profile picture ---------- */
  function paintPic(node, which, frame) {
    node.innerHTML = A.framed(frame, accentHex());
    var i = node.appendChild(el('i'));
    if (which === 'photo' && photo) i.style.backgroundImage = 'url("' + photo + '")';
    else if (which >= 1 && which <= 5) i.innerHTML = A.shape(which - 1);
    else if (typeof which === 'string' && which !== 'photo') { i.className = 'av-host'; i.innerHTML = A.avatar(which); }
    else i.appendChild(el('span', '', (Array.from(S.name.trim())[0] || 'P').toUpperCase())).style.paddingTop = '.14em';
  }

  /* ---------- backgrounds ---------- */
  function hasPlaces(d) { return S.beaten[d] > 0; }                       // beating a difficulty opens its three places
  function placeOpen(id) { return owns('place', id); }
  /* Where a game of this difficulty is played: the chosen place, or one of its own. */
  function placeOf(diff, own) {
    var p = /^([0-5])\/([0-4])$/.exec(S.place);
    return p && placeOpen(S.place) ? [+p[1], +p[2]] : [diff, own == null ? S.places[diff] : own];
  }
  function setPlace(diff, instant) { var p = placeOf(diff); Scene.theme(p[0], p[1], instant); }
  var drawnFor = '';
  function renderPlaces() {
    var box = $('placesList'), look = S.accent + isDark(), again = drawnFor === look && box.childElementCount;
    if (!again) {
      drawnFor = look; box.textContent = '';
      var any = el('button', 'place wide'), words = el('span', '', 'Random');
      words.appendChild(el('small', '', 'A different place for every new game')); any.appendChild(el('span', 'dice1', '?')); any.appendChild(words);
      any.dataset.place = 'random'; box.appendChild(any);
      E.DIFFS.forEach(function (d, i) {
        box.appendChild(el('h3', '', d.name));
        var row = box.appendChild(el('div', 'places'));
        for (var n = 0; n < Scenery.count; n++) {
          var b = el('button', 'place'), c = b.appendChild(el('canvas'));
          b.appendChild(el('span', '', Scenery.info(i, n).name)); b.dataset.place = i + '/' + n; row.appendChild(b);
          paintLater(c, i, n, look);
        }
      });
      box.appendChild(el('h3', '', 'From the shop'));
      var shopRow = box.appendChild(el('div', 'places'));
      E.PLACE_ITEMS.forEach(function (x) {
        var b = el('button', 'place'), c = b.appendChild(el('canvas'));
        b.appendChild(el('span', '', x.name)); b.dataset.place = x.id; shopRow.appendChild(b);
        paintLater(c, 5, +x.id[2], look);
      });
    }
    Array.prototype.forEach.call(box.querySelectorAll('.place'), function (b) {
      var id = b.dataset.place, d = +id[0], open = placeOpen(id), lock = b.querySelector('.lock');
      b.classList.toggle('locked', !open);
      if (!open && !lock) b.appendChild(icon('i-lock', 'lock')); else if (open && lock) lock.remove();
      b.setAttribute('aria-pressed', id === (placeOpen(S.place) ? S.place : 'random'));
      b.onclick = function () {
        if (!open && d === 5) { openItem('place', id); return; }
        if (!open) { sfx('locked'); toast('Beat ' + E.DIFFS[d].name + ' to unlock its backgrounds.'); return; }
        S.place = id; save(); haptic('tick'); sfx('unlock'); renderPlaces();
      };
    });
  }
  var paintQueue = [];
  function paintLater(node, d, n, look) {                                 // one picture per frame, so the page stays smooth
    paintQueue.push(function () { if (look === drawnFor) Scene.preview(node, d, n); });
    if (paintQueue.length === 1) setTimeout(function next() { var job = paintQueue.shift(); if (job) job(); if (paintQueue.length) requestAnimationFrame(next); }, 380);
  }

  /* ---------- play tab ---------- */
  var themed = false;
  function renderPlay() {
    $('miniLevel').textContent = 'Level ' + E.levelOf(S.xp).level;
    $('miniCoins').textContent = S.coins;
    paintPic($('miniPic'), S.avatar, S.frame);
    $('resume').hidden = !S.game;
    $('newGame').classList.toggle('primary', !S.game);
    if (S.game) $('resumeInfo').textContent = E.DIFFS[S.game.diff].name + ', ' + clock(S.game.ms);
    var from = leftBoard; leftBoard = null;
    if (from) replay($('play'), 'entering', 800);
    if (!from && S.game) S.pick = S.game.diff;
    setPlace(S.pick, !themed); themed = true;
    Scene.menu($('stage').getBoundingClientRect(), from, G);
  }
  function openNew() {
    sfx('open');
    var list = $('levels'); list.textContent = '';
    $('replaceNote').textContent = S.game ? 'This gives up your paused ' + E.DIFFS[S.game.diff].name + ' game.' : '';
    E.DIFFS.forEach(function (d, i) {
      var open = E.unlocked(S.beaten, i), b = el('button', 'level' + (open ? '' : ' locked')), g = el('span', 'grow'), n = S.beaten[i];
      g.appendChild(el('b', '', d.name));
      g.appendChild(el('small', '', !open ? 'Beat ' + E.DIFFS[i - 1].name + ' to unlock' : n ? 'Beaten ' + n + (n === 1 ? ' time' : ' times') : 'Not beaten yet'));
      b.appendChild(art('art-box', A.shape(i))); b.appendChild(g);
      if (open) { var end = b.appendChild(el('span', 'end')); end.appendChild(el('span', '', d.xp + ' EXP')); end.appendChild(el('span', 'coins', E.COINS[i])); }
      else b.appendChild(icon('i-lock'));
      b.setAttribute('aria-disabled', !open);
      b.onclick = function () { if (open) start(i, true); else { sfx('locked'); replay(b, 'shake', 400); } };
      list.appendChild(b);
    });
    open('new');
  }

  /* ---------- achievements tab ---------- */
  function achArt(a) {
    var k = a.art[0], v = a.art[1];
    if (k === 'count') { var b = el('span', 'art-box'); b.appendChild(el('span', 'num', v)); return b; }
    return art('art-box', k === 'badge' ? A.badge(v) : k === 'clean' ? A.clean(v) : A.shape(v));
  }
  function disc(accent) {
    var d = el('span', 'disc' + (accent.fx ? ' fx fx-' + accent.fx + (accent.anim ? ' fx-anim' : '') : '')), hex = hexOf(accent);
    d.style.setProperty('--c', hex); d.style.setProperty('--cs', sideOf(hex)); d.style.setProperty('--on', isDark() ? '#141414' : accent.on || '#ffffff');
    d.appendChild(el('i', '', String(1 + E.ACCENTS.indexOf(accent) % 9)));
    return d;
  }
  function rewardName(a) { return a.accent ? find(E.ACCENTS, a.accent).name + ' color' : a.avatar ? find(E.AVATARS, a.avatar).name + ' picture' : find(E.FRAMES, a.frame).name + ' frame'; }
  function rewardArt(a) {
    var r = el('span', 'reward');
    if (a.accent) r.appendChild(disc(find(E.ACCENTS, a.accent)));
    else if (a.avatar) { var pp = el('span', 'pic'); pp.style.cssText = 'width:52px;height:52px'; paintPic(pp, a.avatar, 'none'); r.appendChild(pp); }
    else { r.innerHTML = A.framed(a.frame, accentHex()); r.appendChild(el('i')); }
    r.setAttribute('role', 'img'); r.setAttribute('aria-label', rewardName(a));
    return r;
  }
  function has(a) { return S.got.indexOf(a.id) >= 0; }
  function renderAwards() {
    var list = $('awardList'), group = '', box;
    list.textContent = '';
    $('awardCount').textContent = S.got.length + ' of ' + E.ACHS.length;
    $('awardBar').style.width = 100 * S.got.length / E.ACHS.length + '%';
    E.ACHS.forEach(function (a) {
      if (a.group !== group) { group = a.group; list.appendChild(el('h2', '', group)); box = list.appendChild(el('div', 'awards')); }
      var row = el('div', 'award' + (has(a) ? ' got' : '')), g = el('span', 'grow'), r = rewardArt(a);
      g.appendChild(el('b', '', a.name));
      g.appendChild(el('small', '', has(a) ? rewardName(a) + ' unlocked' : a.how));
      if (!has(a) && a.goal > 1) {
        var at = Math.min(a.now(S), a.goal), bar = el('span', 'goal'), rail = bar.appendChild(el('span', 'rail'));
        rail.appendChild(el('i')).style.width = 100 * at / a.goal + '%'; bar.appendChild(el('small', '', at + ' of ' + a.goal)); g.appendChild(bar);
      }
      if (!has(a)) r.classList.add('locked');
      row.appendChild(achArt(a)); row.appendChild(g); row.appendChild(r);
      box.appendChild(row);
    });
  }

  /* ---------- profile tab ---------- */
  function renderProfile() {
    var lv = E.levelOf(S.xp), elo = E.elo(S.history), r = E.rankOf(elo), next = E.RANKS[r + 1];
    paintPic($('pic'), S.avatar, S.frame);
    if (document.activeElement !== $('name')) $('name').value = S.name;
    $('lvA').textContent = lv.level; $('lvB').textContent = lv.level + 1;
    $('lvBar').style.width = 100 * lv.into / lv.need + '%';
    $('xpText').textContent = 'Level ' + lv.level + ', ' + lv.into + ' of ' + lv.need + ' EXP';
    $('rankBadge').innerHTML = A.badge(r);
    $('rankName').textContent = E.RANKS[r].name;
    $('rankNext').textContent = next ? (next.min - elo) + ' Elo to ' + next.name : 'Highest rank reached';
    $('sBeaten').textContent = E.total(S);
    $('sTime').textContent = duration(S.played);
    $('sElo').textContent = elo;

    options($('accents'), E.ACCENTS, 'accent', function (a) { return disc(a); });
    options($('frames'), E.FRAMES, 'frame', function (f) { var p = el('span', 'pic'); paintPic(p, S.avatar, f.id); return p; });

    var kinds = $('wearKinds'); kinds.textContent = '';
    Object.keys(NAMES).forEach(function (k) {
      var b = el('button', '', NAMES[k]); b.setAttribute('aria-pressed', wearKind === k);
      b.onclick = function () { wearKind = k; renderProfile(); }; kinds.appendChild(b); $('wear-' + k).hidden = wearKind !== k;
    });
    if (wearKind === 'place') renderPlaces();
    var box = $('pictures'); box.textContent = '';
    (photo ? ['photo'] : []).concat([0, 1, 2, 3, 4, 5], E.AVATARS.map(function (a) { return a.id; })).forEach(function (o) {
      var open = owns('avatar', o), x = item('avatar', o), b = el('button', 'pick' + (open ? '' : ' locked')), p = el('span', 'pic');
      paintPic(p, o, 'none'); b.appendChild(p);
      if (!open) b.appendChild(icon('i-lock', 'lock'));
      b.setAttribute('aria-label', o === 'photo' ? 'Your photo' : x ? x.name + (open ? '' : ', locked') : o ? 'Station picture ' + o : 'Your initial');
      b.setAttribute('aria-pressed', o === (S.avatar === 'photo' && !photo ? 0 : S.avatar));
      b.onclick = function () {
        if (!open && x.price) { openItem('avatar', o); return; }
        if (!open) { sfx('locked'); toast(prize('avatar', o).how + ' to unlock this picture.'); return; }
        S.avatar = o; save(); haptic('tick'); renderProfile();
      };
      box.appendChild(b);
    });
  }
  function renderSettings() {
    var box; renderUpdates();
    box = $('sounds'); box.textContent = '';
    [[true, 'On'], [false, 'Off']].forEach(function (t) {
      var b = el('button', '', t[1]);
      b.setAttribute('aria-pressed', S.sound === t[0]);
      b.onclick = function () { S.sound = t[0]; save(); Sound.enable(S.sound); sfx('land', 3); renderSettings(); };
      box.appendChild(b);
    });
    box = $('motions'); box.textContent = '';
    [[true, 'Moving'], [false, 'Still']].forEach(function (t) {
      var b = el('button', '', t[1]);
      b.setAttribute('aria-pressed', S.motion === t[0]);
      b.onclick = function () { S.motion = t[0]; save(); Scene.animate(S.motion); renderSettings(); };
      box.appendChild(b);
    });
    box = $('themes'); box.textContent = '';
    [[null, 'Auto'], ['light', 'Light'], ['dark', 'Dark']].forEach(function (t) {
      var b = el('button', '', t[1]);
      b.setAttribute('aria-pressed', S.theme === t[0]);
      b.onclick = function () { S.theme = t[0]; save(); applyTheme(); renderSettings(); };
      box.appendChild(b);
    });
  }
  function options(box, list, key, draw) {
    box.textContent = '';
    list.forEach(function (o, i) {
      var open = owns(key, o.id), need = prize(key, o.id);
      var b = el('button', 'pick' + (open ? '' : ' locked'));
      b.appendChild(draw(o));
      if (!open) b.appendChild(icon('i-lock', 'lock'));
      b.setAttribute('aria-label', o.name + (open ? '' : ', locked'));
      b.setAttribute('aria-pressed', S[key] === o.id);
      b.onclick = function () {
        if (!open && o.price) { openItem(key, o.id); return; }
        if (!open) { sfx('locked'); toast(need.how + ' to unlock this ' + (key === 'accent' ? 'color' : 'frame') + '.'); return; }
        wear(key, o.id); renderProfile();
      };
      box.appendChild(b);
    });
  }
  function wear(key, id) { S[key] = id; save(); applyTheme(); haptic('tick'); sfx('unlock'); }
  $('name').oninput = function () { S.name = this.value.trim() || 'Player'; save(); if (!S.avatar) paintPic($('pic'), S.avatar, S.frame); };
  $('name').onblur = renderProfile;
  $('name').onkeydown = function (e) { if (e.key === 'Enter') this.blur(); };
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
      store('photo', photo); S.avatar = 'photo'; save(); renderProfile();
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('That file could not be opened. Choose a JPG or PNG photo.'); };
    img.src = url;
  };

  /* ---------- updates ----------
     The app fetches the description of the newest version in the chosen channel. The game itself is one
     signed file: the app checks it, stores it and opens it. Saves are kept apart, so nothing is lost. */
  var V = window.VERSION, canUpdate = !!(native && native.checkUpdate), found = null, updBusy = '', updSay = '';
  function renderUpdates() {
    $('updNow').textContent = 'You have version ' + V.name + '.';
    $('updCheck').textContent = updBusy || 'Check for updates';
    $('updCheck').disabled = !!updBusy;
    $('updText').textContent = canUpdate ? updSay : 'Updates work in the Android app.';
    var box = $('channels'); box.textContent = '';
    [['release', 'Release'], ['testing', 'Testing']].forEach(function (t) {
      var b = el('button', '', t[1]);
      b.setAttribute('aria-pressed', S.channel === t[0]);
      b.onclick = function () { S.channel = t[0]; updSay = ''; save(); renderUpdates(); };
      box.appendChild(b);
    });
    $('updWhich').textContent = S.channel === 'testing' ? 'Testing versions arrive first and may have bugs.' : 'Release versions are finished and approved.';
    var tb = $('testerBox'); tb.hidden = S.channel !== 'testing'; tb.textContent = '';
    if (S.channel === 'testing') {
      tb.appendChild(el('h2', '', 'Tester mode'));
      var seg = el('div', 'segment pair');
      [[false, 'Off'], [true, 'On']].forEach(function (t) {
        var b = el('button', '', t[1]); b.setAttribute('aria-pressed', tester === t[0]);
        b.onclick = function () { if (tester !== t[0]) testMode(t[0]); };
        seg.appendChild(b);
      });
      tb.appendChild(seg);
      tb.appendChild(el('p', 'note', tester ? 'Every color, picture, frame and place is yours to try. They go away when you turn this off or restart the game.' : 'Lends you every item to try. Nothing is bought or kept: it all goes away when you restart the game.'));
    }
  }
  /* Tester mode lends every item. Turning it off, or restarting, puts back what was really yours. */
  function testMode(on) {
    tester = on;
    if (!on) {
      ['accent', 'frame', 'avatar'].forEach(function (k) { if (!owns(k, S[k])) S[k] = k === 'accent' ? 'mono' : k === 'frame' ? 'none' : 0; });
      if (S.place !== 'random' && !owns('place', S.place)) S.place = 'random';
      save();
    }
    sfx(on ? 'unlock' : 'close'); haptic('tick');
    applyTheme(); renderSettings();
  }
  function updState(busy, say) { updBusy = busy; updSay = say; renderUpdates(); }
  $('updCheck').onclick = function () {
    if (!canUpdate) { renderUpdates(); return; }
    updState('Checking', ''); native.checkUpdate(S.channel);
  };
  window.onUpdate = function (step, text) {
    text = decodeURIComponent(escape(atob(text)));
    if (step === 'found') {
      try { found = JSON.parse(text); } catch (e) { found = null; }
      if (!found || !(found.code > 0)) updState('', 'No update information was found. Try again later.');
      else if (found.code <= V.code) updState('', found.code === V.code ? 'This is the newest ' + S.channel + ' version.' : 'You are ahead: the newest ' + S.channel + ' version is ' + found.version + '.');
      else { updState('', 'Version ' + found.version + ' is available.'); offer(); }
    } else if (step === 'ready') {
      updState('', ''); S.last = V.code; save(); busy('Updating to ' + found.version);
      setTimeout(function () { native.restart(); }, 700);
    } else if (step === 'refused') {
      close(); updState('', 'The update did not pass its safety check, so nothing was changed. Try again later.');
    } else updState('', /status/.test(text) ? 'The update files could not be found. Try again later.' : 'Could not reach GitHub. Check your internet connection.');
  };
  function offer() {
    var big = found.shell > native.shell();      // needs something only a new app file can bring
    $('updTitle').textContent = 'Version ' + found.version;
    var list = $('updNotes'); list.textContent = '';
    (big ? ['This one needs a new app file. Your progress stays when you install it over this version.'] : found.notes || []).forEach(function (n) { list.appendChild(el('li', '', String(n))); });
    list.hidden = !list.childElementCount;
    $('updGo').textContent = big ? 'Open download page' : 'Update now, ' + Math.max(1, Math.round(found.size / 1024)) + ' KB';
    $('updGo').disabled = false;
    $('updGo').onclick = function () {
      if (big) { native.openDownload(); close(); return; }
      $('updGo').disabled = true; $('updGo').textContent = 'Downloading';
      native.installUpdate(found.code, found.shell, found.sha256, found.signature);
    };
    sfx('open'); open('update');
  }
  $('updLater').onclick = close;

  /* ---------- shop ---------- */
  var shopKind = 'accent', wearKind = 'accent', NAMES = { accent: 'Colors', avatar: 'Pictures', frame: 'Frames', place: 'Places' };
  function preview(kind, id, size) {           // a picture of something to buy
    var box = el('span', 'show');
    if (kind === 'accent') box.appendChild(disc(item('accent', id)));
    else if (kind === 'place') { var c = box.appendChild(el('canvas')); if (size) Scene.preview(c, 5, +id[2]); else paintLater(c, 5, +id[2], drawnFor); }
    else { var p = box.appendChild(el('span', 'pic')); paintPic(p, kind === 'avatar' ? id : S.avatar, kind === 'frame' ? id : 'none'); }
    return box;
  }
  function renderShop() {
    $('shopCoins').textContent = S.coins;
    var kinds = $('shopKinds'); kinds.textContent = '';
    Object.keys(NAMES).forEach(function (k) {
      var b = el('button', '', NAMES[k]); b.setAttribute('aria-pressed', shopKind === k);
      b.onclick = function () { shopKind = k; renderShop(); }; kinds.appendChild(b);
    });
    var grid = $('shopGrid'); grid.textContent = '';
    drawnFor = S.accent + isDark(); paintQueue.length = 0;
    KINDS[shopKind].filter(function (x) { return x.price; }).forEach(function (x) {
      var mine = owns(shopKind, x.id), b = el('button', 'item' + (shopKind === 'place' ? ' wide' : '') + (!mine && S.coins < x.price ? ' short' : ''));
      b.appendChild(preview(shopKind, x.id)); var words = b.appendChild(el('span', 'words')); words.appendChild(el('b', '', x.name)); if (tagOf(x)) words.appendChild(el('small', '', tagOf(x)));
      words.appendChild(el('span', 'price coins' + (mine ? ' owned' : ''), mine ? (worn(shopKind, x.id) ? 'In use' : 'Owned') : x.price));
      b.setAttribute('aria-label', x.name + (mine ? ', owned' : ', ' + x.price + ' coins'));
      b.onclick = function () { openItem(shopKind, x.id); };
      grid.appendChild(b);
    });
  }
  function worn(kind, id) { return kind === 'place' ? S.place === id : S[kind] === id; }
  function openItem(kind, id) {
    var x = item(kind, id), show = $('itemShow');
    show.textContent = ''; show.appendChild(preview(kind, id, true));
    $('itemName').textContent = x.name;
    function update() {
      var mine = owns(kind, id), go = $('itemGo');
      $('itemNote').textContent = [tagOf(x), mine ? 'You own this.' : 'Costs ' + x.price + ' coins. You have ' + S.coins + '.'].filter(Boolean).join('. ');
      go.disabled = false; go.className = 'btn primary';
      if (mine) { go.textContent = worn(kind, id) ? 'In use' : 'Use it'; go.disabled = worn(kind, id); }
      else if (S.coins >= x.price) go.textContent = 'Buy for ' + x.price + ' coins';
      else { go.textContent = 'You need ' + (x.price - S.coins) + ' more coins'; go.disabled = true; }
      go.onclick = function () {
        if (!owns(kind, id)) {
          if (S.coins < x.price) return;
          S.coins -= x.price; S.owned.push(id);
          var fresh = award(); save(); sfx('unlock'); haptic('win');
          if (fresh.length) toast('Award: ' + fresh.map(function (a) { return a.name; }).join(', '));
        } else {
          if (kind === 'place') { S.place = id; save(); sfx('unlock'); } else if (kind === 'avatar') { S.avatar = id; save(); sfx('unlock'); } else wear(kind, id);
          if (screen === 'play') renderPlay();
        }
        update(); if (screen === 'shop') renderShop(); else if (screen === 'profile') renderProfile();
      };
    }
    update(); sfx('open'); open('item');
  }
  $('itemClose').onclick = function () { sfx('close'); close(); };

  /* ---------- ranks ---------- */
  function table(box, rows, head) {
    box.textContent = '';
    rows.forEach(function (r, n) {
      r.forEach(function (t, i) { box.appendChild(el('span', (i ? '' : 'first') + (head && !n ? ' th' : ''), t)); });
    });
  }
  function renderRanks() {
    var elo = E.elo(S.history), r = E.rankOf(elo), line = $('rankLine');
    line.textContent = '';
    E.RANKS.forEach(function (k, i) {
      var row = el('div', i > r ? 'off' : i < r ? 'past' : ''), g = el('span', 'grow');
      row.appendChild(art('art-box', A.badge(i)));
      g.appendChild(el('b', '', k.name)); g.appendChild(el('small', '', i ? k.min + ' Elo' : 'Starting rank'));
      row.appendChild(g);
      if (i === r) row.appendChild(el('em', '', elo + ' Elo'));
      line.appendChild(row);
    });
    $('worth').classList.add('three');
    table($('worth'), [['Difficulty', 'Points', 'Normal time']].concat(E.DIFFS.map(function (d) { return [d.name, d.base, d.par / 60 + ' min']; })), true);
    table($('recent'), S.history.slice().reverse().map(function (h) {
      return [E.DIFFS[h.d].name, clock(h.t * 1000), h.m + (h.m === 1 ? ' mistake' : ' mistakes'), '+' + h.p];
    }));
    if (!S.history.length) $('recent').appendChild(el('p', '', 'Beat a puzzle and it will show up here.'));
  }

  /* ---------- navigation ---------- */
  var SCREENS = { play: renderPlay, awards: renderAwards, shop: renderShop, profile: renderProfile, ranks: renderRanks, settings: renderSettings, game: function () { layout(); renderGame(); } };
  var screen = '', sheet = null;
  var ORDER = { play: 0, awards: 1, shop: 2, profile: 3, ranks: 4, settings: 4 }, settle = null;
  function moveEnd(node, cls, ms, then) {       // play a one-off animation class, then tidy up
    node.classList.add(cls);
    var t = setTimeout(end, ms);
    function end() { clearTimeout(t); node.classList.remove(cls); if (then) then(); }
    return end;
  }
  function show(name) {
    if (settle) { settle(); settle = null; }    // a switch still under way ends at once
    if (name === 'awards') { S.fresh = 0; save(); }
    var from = screen, slide = !calm && from !== name && from in ORDER && name in ORDER;
    screen = name;
    Object.keys(SCREENS).forEach(function (k) { $(k).hidden = k !== name && !(slide && k === from); });
    var bar = name === 'game' || ORDER[name] === 4;
    if (!slide) $('tabs').hidden = bar; else $('tabs').hidden = false;
    $('tabs').classList.toggle('down', bar);
    if (name in ORDER) $('tabs').style.setProperty('--tab', Math.min(3, ORDER[name]));
    Array.prototype.forEach.call($('tabs').querySelectorAll('button'), function (b) {
      if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      b.classList.toggle('dot', b.dataset.tab === 'awards' && S.fresh > 0);
    });
    if (name !== 'profile') $(name).scrollTop = 0;
    Scene.on(name === 'play' || name === 'game' || (slide && from === 'play'));
    SCREENS[name]();
    if (slide) {                                // both screens move the same way, the scene with the play tab
      var right = ORDER[name] > ORDER[from], a = right ? 'out-left' : 'out-right', b = right ? 'in-right' : 'in-left', ends = [];
      ends.push(moveEnd($(from), a, 350, function () { if (screen !== from) $(from).hidden = true; if (ORDER[screen] === 4) $('tabs').hidden = true; }));
      ends.push(moveEnd($(name), b, 350));
      if (from === 'play') ends.push(moveEnd($('scene'), a, 350, function () { if (screen !== 'play' && screen !== 'game') Scene.on(false); }));
      if (name === 'play') ends.push(moveEnd($('scene'), b, 350));
      settle = function () { ends.forEach(function (f) { f(); }); };
    }
    last = performance.now();
  }
  var sinking = null;
  function open(name) {
    if (sinking) sinking();
    if (sheet) $('sheet-' + sheet).hidden = true;
    sheet = name;
    $('backdrop').hidden = false;
    $('sheet-' + name).hidden = false;
    $('sheet-' + name).scrollTop = 0;
  }
  function close() {
    if (!sheet) return;
    var node = $('sheet-' + sheet), back = $('backdrop');
    sheet = null;
    back.classList.add('fading');
    var end = moveEnd(node, 'sink', calm ? 0 : 200, function () { node.hidden = true; back.hidden = true; back.classList.remove('fading'); sinking = null; });
    sinking = end;
  }
  var toastTimer = 0;
  function toast(text) {
    $('toast').textContent = text; $('toast').classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { $('toast').classList.remove('on'); }, 2600);
  }
  var entering = false, leftBoard = null;         // leftBoard: where the board was when a game was left
  function toMenu() {
    cancelDrag(); clearTimeout(resultTimer); close(); save();
    if (screen === 'game') sfx('swing');
    if (screen === 'game' && G && !entering) leftBoard = view();
    entering = false; $('game').classList.remove('entering');
    show('play');
  }
  function view() {                              // the real board, and where the free space above and below it ends
    return { board: $('board').getBoundingClientRect(), top: document.querySelector('.info').getBoundingClientRect().bottom + 6, bottom: $('tray').getBoundingClientRect().top - 6 };
  }
  /* Opens the game. From the menu, the camera swings down onto the board first. */
  function enter() {
    S.pick = G.diff; sfx('swing');
    entering = true; $('game').classList.add('entering');
    show('game');
    var run = G, v = settled();
    setPlace(G.diff);
    Scene.play(v, G, function () {
      if (!entering || run !== G) return;
      entering = false; $('game').classList.remove('entering'); last = performance.now();
      requestAnimationFrame(function () { if (screen === 'game' && run === G) Scene.settle(v); });
    });
  }
  function settled() {                           // the same, measured without the controls' entrance animation
    $('game').classList.add('still'); var v = view(); $('game').classList.remove('still'); return v;
  }

  // Android back button. Returns true when handled here.
  window.onBack = function () {
    if (sheet === 'result' || (screen === 'game' && !sheet)) { toMenu(); return true; }
    if (sheet) { sfx('close'); close(); return true; }
    if (ORDER[screen] === 4) { show('profile'); return true; }
    if (screen !== 'play') { show('play'); return true; }
    return false;
  };

  /* ---------- game ---------- */
  var G = null, cells = [], slots = [], flying = [], ghost, sel = 0, selCell = -1, noting = false, resultTimer = 0;

  function start(diff, fromMenu) {
    if (!E.unlocked(S.beaten, diff) || loading) return;
    var place = (S.places[diff] + 1 + Math.floor(Math.random() * 2)) % Scenery.count, known = S.made[diff];
    // Making a puzzle is usually instant. Where it is not, or not known yet for a hard one, say what is happening.
    if (known > 160 || (known == null && diff > 1)) {
      var where = placeOf(diff, place); busy(Scenery.info(where[0], where[1]).name);
      setTimeout(function () { make(diff, place, fromMenu); setTimeout(ready, 420); }, 80);
    } else make(diff, place, fromMenu);
  }
  var loading = true;                            // the page starts with the loading screen up
  function busy(text) { loading = true; $('loadText').textContent = text; $('loading').classList.remove('gone'); }
  function ready() { loading = false; $('loading').classList.add('gone'); }
  function make(diff, place, fromMenu) {
    var t0 = performance.now(), p = E.generate(diff);
    S.made[diff] = Math.round(performance.now() - t0); S.places[diff] = place;
    G = S.game = {
      diff: diff, puzzle: p.puzzle, solution: p.solution, grid: p.puzzle.slice(),
      notes: new Array(81).fill(0), ms: 0, mistakes: 0
    };
    sel = 0; selCell = -1; noting = false;
    save(); close();
    if (fromMenu) { enter(); return; }
    S.pick = diff; show('game'); setPlace(diff); Scene.settle(view()); sfx('swing');
    cells.forEach(function (c, i) { if (G.grid[i]) { var w = (E.ROW[i] + E.COL[i]) * 0.032; wave(c, 'deal', w, 900); setTimeout(sfx, w * 1000 + 340, 'deal'); } });
  }
  function resume() { G = S.game; sel = 0; selCell = -1; enter(); }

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
      sfx('select', G.grid[i]); renderGame();
    });
    for (i = 1; i <= 9; i++) (function (d) {
      var t = slots[d] = el('div', 'slot'), stack = t.appendChild(el('div', 'stack')), top = stack.appendChild(el('div', 'top'));
      t.dataset.d = d; flying[d] = 0;
      top.appendChild(el('span', '', d)); top.appendChild(el('small'));
      t.addEventListener('pointerdown', function (e) { pickUp(e, d); });
      $('tray').appendChild(t);
    })(i);
    var n = el('button', 'slot toggle'); n.id = 'notes';
    var k = n.appendChild(el('span', 'knob')); k.appendChild(icon('i-pencil')); k.appendChild(el('span', '', 'Notes'));
    n.onclick = function () { noting = !noting; haptic('pick'); sfx(noting ? 'notesOn' : 'notesOff'); renderGame(); };
    $('tray').appendChild(n);
  }

  function layout() {
    var w = Math.min(innerWidth, 520), h = innerHeight, st = document.documentElement.style;
    var tile = Math.floor(Math.min(66, (w - 24 - 36) / 5, h * 0.1));
    var board = Math.min(w - 16, h - 54 - 32 - (2 * (tile + 15) + 8) - 14 - 30);
    var cell = Math.floor((board - 40) / 9);           // 12 rim + 16 between boxes + 12 between squares
    st.setProperty('--tile-size', tile + 'px');
    st.setProperty('--cell', cell + 'px');
    st.setProperty('--board', cell * 9 + 40 + 'px');
    Scene.size(cell * 9 + 40, cell);
  }

  function left(d) { var n = 9; for (var i = 0; i < 81; i++) if (G.grid[i] === d) n--; return n; }

  function renderGame() {
    if (!G) return;
    var focus = drag ? drag.target : selCell;
    if ($('gDiff').textContent !== E.DIFFS[G.diff].name) {
      $('gDiff').textContent = E.DIFFS[G.diff].name; $('gShape').innerHTML = A.shape(G.diff);
    }
    $('gTime').textContent = clock(G.ms);
    $('gMistakes').textContent = G.mistakes;
    for (var i = 0; i < 81; i++) {
      var c = cells[i], v = G.grid[i];
      c.classList.toggle('same', !!sel && v === sel);
      c.classList.toggle('peer', focus >= 0 && (focus === i || E.PEERS[focus].indexOf(i) >= 0));
      var key = v ? (G.puzzle[i] ? 'f' : 'm') + v : 'n' + G.notes[i] + '/' + (G.notes[i] ? sel : '');
      if (c.dataset.key === key) continue;
      c.dataset.key = key; c.textContent = '';
      if (v) c.appendChild(el('span', 'face ' + (G.puzzle[i] ? 'fixed' : 'mine'), v));
      else if (G.notes[i]) {
        var n = el('div', 'notes');
        for (var d = 1; d <= 9; d++) n.appendChild(el('i', d === sel ? 'on' : '', G.notes[i] & (1 << d) ? d : ''));
        c.appendChild(n);
      }
    }
    for (var t = 1; t <= 9; t++) renderSlot(t);
    $('notes').setAttribute('aria-pressed', noting);
    $('game').classList.toggle('noting', noting);
    $('notes').firstChild.lastChild.textContent = noting ? 'Tiles' : 'Notes';
    $('notes').querySelector('use').setAttribute('href', noting ? '#i-tile' : '#i-pencil');
    $('notes').setAttribute('aria-label', noting ? 'Notes mode is on. Switch back to tiles' : 'Switch to notes mode');
  }
  function renderSlot(d) {
    var n = left(d) - flying[d];
    slots[d].classList.toggle('empty', n <= 0);
    slots[d].classList.toggle('sel', sel === d && !drag);
    slots[d].style.setProperty('--h', 1.6 * Math.max(0, n) + 'px');
    slots[d].querySelector('small').textContent = n;
  }

  function replay(node, cls, ms) {
    node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
    setTimeout(function () { node.classList.remove(cls); }, ms);
  }
  function wave(node, cls, delay, ms) { node.style.setProperty('--d', delay + 's'); replay(node, cls, delay * 1000 + ms); }
  function ripple(list, from, cls, ms) {
    list.forEach(function (c) {
      wave(cells[c], cls, 0.08 + Math.max(Math.abs(E.ROW[c] - E.ROW[from]), Math.abs(E.COL[c] - E.COL[from])) * 0.05, ms);
    });
  }

  function tween(ms, step, then) {
    var t0 = performance.now();
    requestAnimationFrame(function go(now) {
      var t = Math.max(0, Math.min(1, (now - t0) / ms));
      step(t);
      if (t < 1) requestAnimationFrame(go); else if (then) then();
    });
  }

  /* ---------- the tile in the hand ----------
     h.x, h.y: where it is. h.z: height above the table, 0 to 1. h.rx, h.ry: tilt in degrees.
     Height moves the shadow away, tilt shows more of one side of the tile. */
  var drag = null;
  function draw(h) {
    var lift = h.z * 12;
    h.node.style.transform = 'translate(' + h.x + 'px,' + (h.y - lift) + 'px) translate(-50%,-50%)';
    var face = h.node.lastChild, sh = h.node.firstChild, side = h.side;
    face.style.transform = 'perspective(420px) rotateX(' + h.rx + 'deg) rotateY(' + h.ry + 'deg) scale(' + h.s * (1 + h.z * 0.08) + ')';
    var dx = -h.ry * 0.2, dy = 6 + h.rx * 0.12, bx = '';
    for (var i = 1; i <= 3; i++) bx += (i > 1 ? ',' : '') + dx * i / 3 + 'px ' + dy * i / 3 + 'px 0 ' + side;
    face.style.boxShadow = bx;
    sh.style.transform = 'translate(' + (3 + h.z * 12) + 'px,' + (8 + h.z * 24) + 'px) scale(' + h.s * (1 + h.z * 0.04) + ')';
    sh.style.opacity = 0.42 - h.z * 0.16;
  }

  function pickUp(e, d) {
    if (drag || !G || G.done || entering || sheet || (e.button && e.button > 0)) return;
    if (left(d) - flying[d] <= 0) { if (!left(d)) { sel = sel === d ? 0 : d; selCell = -1; sfx('select', d); renderGame(); } return; }
    e.preventDefault();
    var r = slots[d].querySelector('.top').getBoundingClientRect(), node = el('div', 'held' + (noting ? ' note' : ''));
    node.appendChild(el('i')); node.appendChild(el('div', '', d));
    document.body.appendChild(node);
    drag = {
      d: d, id: e.pointerId, node: node, note: noting, target: -1, wasSel: sel === d && selCell < 0,
      side: getComputedStyle(document.documentElement).getPropertyValue('--accent-side'),
      hx: r.left + r.width / 2, hy: r.top + r.height / 2,                       // home
      x: r.left + r.width / 2, y: r.top + r.height / 2, z: 0, s: 1, rx: 0, ry: 0,
      px: r.left + r.width / 2, py: r.top + r.height / 2, above: 0,             // smoothed aim point
      fx: e.clientX, fy: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, // finger
      lift: e.pointerType === 'mouse' ? 0 : r.height * 0.8,                     // aim point stays clear of the thumb
      board: $('board').getBoundingClientRect(), rects: cells.map(function (c) { return c.getBoundingClientRect(); }), t: performance.now()
    };
    flying[d]++;
    draw(drag);
    sel = d; selCell = -1;
    renderGame(); haptic('pick'); sfx('pick', d);
    drag.raf = requestAnimationFrame(frame);
  }

  function aim() { return { x: drag.fx, y: drag.fy - drag.lift }; }

  function frame(now) {
    if (!drag) return;
    var h = drag, dt = Math.min(50, Math.max(0, now - h.t)), k = 1 - Math.pow(0.0000001, dt / 400), a = aim(), vx = a.x - h.px, vy = a.y - h.py;
    h.t = now;
    // Over the board the tile shrinks and hovers just above the outlined square, so both stay visible.
    var b = h.board, cell = h.rects[0].width;
    var over = h.moved && a.x > b.left && a.x < b.right && a.y > b.top - cell / 2 && a.y < b.bottom + cell / 2;
    var ease = Math.min(1, dt / 60), lean = function (v) { return calm ? 0 : Math.max(-34, Math.min(34, v)); };
    h.s += ((over ? cell * 1.02 / h.node.offsetWidth : 1) - h.s) * ease;
    h.above += ((over ? cell * 0.98 : 0) - h.above) * ease;
    h.z += (1 - h.z) * ease;
    h.px += vx * k; h.py += vy * k;
    h.ry += (lean(vx * 1.1) - h.ry) * Math.min(1, dt / 70);
    h.rx += (lean(-vy * 1.1) + (calm ? 0 : Math.sin(now / 330) * 5) - h.rx) * Math.min(1, dt / 70);
    h.x = h.px; h.y = h.py - h.above + (calm ? 0 : Math.sin(now / 260) * 2);
    draw(h);
    h.raf = requestAnimationFrame(frame);
  }

  function findTarget() {
    var a = aim(), R = drag.rects, s = R[0].width, cur = drag.target;
    // Stay on the current square until clearly past its edge, so it does not flicker on a border.
    if (cur >= 0 && Math.abs(a.x - R[cur].left - s / 2) < s * 0.64 && Math.abs(a.y - R[cur].top - s / 2) < s * 0.64) return cur;
    for (var i = 0; i < 81; i++)
      if (a.x >= R[i].left - 3 && a.x <= R[i].right + 3 && a.y >= R[i].top - 3 && a.y <= R[i].bottom + 3) return G.grid[i] ? -1 : i;
    return -1;
  }

  function updateTarget() {
    var t = findTarget();
    if (t === drag.target) return;
    drag.target = t;
    if (t >= 0) {
      var r = drag.rects[t], wasOn = ghost.classList.contains('on');
      if (!wasOn) ghost.style.transition = 'opacity .12s';
      ghost.style.transform = 'translate(' + (r.left - drag.board.left) + 'px,' + (r.top - drag.board.top) + 'px)';
      if (!wasOn) { void ghost.offsetWidth; ghost.style.transition = ''; }
      ghost.firstChild.textContent = drag.d;
      ghost.classList.toggle('note', drag.note);
      ghost.style.setProperty('--col', (drag.d - 1) % 3); ghost.style.setProperty('--row', Math.floor((drag.d - 1) / 3));
      haptic('tick'); sfx('hover');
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

  /* Moves a released tile from where it is to the given state. `arc` adds a hop on the way. */
  function fly(h, to, ms, curve, arc, then) {
    var from = { x: h.x, y: h.y, z: h.z, s: h.s, rx: h.rx, ry: h.ry };
    tween(ms, function (t) {
      var k = curve(t);
      Object.keys(from).forEach(function (p) { h[p] = from[p] + ((p in to ? to[p] : from[p]) - from[p]) * k; });
      h.z += Math.sin(t * Math.PI) * arc;
      draw(h);
    }, then);
  }
  var glideCurve = function (t) { return 1 - Math.pow(1 - t, 3); }, fallCurve = function (t) { return t * t; };

  function release() {
    var h = drag; drag = null;
    cancelAnimationFrame(h.raf);
    ghost.classList.remove('on');
    return h;
  }
  function landed(h) { h.node.remove(); flying[h.d]--; if (G) renderSlot(h.d); }
  function goHome(h) {
    fly(h, { x: h.hx, y: h.hy, z: 0, s: 1, rx: 0, ry: 0 }, 260, glideCurve, h.moved ? 0.5 : 0, function () { landed(h); if (h.moved) sfx('home'); });
  }
  function cancelDrag() { if (drag) { goHome(release()); renderGame(); } }

  function thud(i) {
    replay($('board'), 'thud', 230);
    var r = cells[i], n = el('span', 'ripple'), b = $('board').getBoundingClientRect(), c = r.getBoundingClientRect(), s = c.width;
    var x = c.left - b.left, y = c.top - b.top, w = b.width, hh = b.height;
    n.style.inset = y + 'px ' + (w - x - s) + 'px ' + (hh - y - s) + 'px ' + x + 'px';
    n.style.setProperty('--out', [y, w - x - s, hh - y - s, x].map(function (v) { return v - s * 0.55 + 'px'; }).join(' '));
    $('board').appendChild(n); setTimeout(function () { n.remove(); }, 430);
  }

  function drop() {
    var h = release(), i = h.target;
    if (i < 0) {                                  // a tap highlights the number; a miss just returns the tile
      if (!h.moved && h.wasSel) sel = 0;
      goHome(h); renderGame(); return;
    }
    var r = h.rects[i], cx = r.left + r.width / 2, cy = r.top + r.height / 2, fit = r.width / h.node.offsetWidth, game = G;
    // First line up over the hole, then fall into it.
    function fall(scale, ms, hit) {
      fly(h, { x: cx, y: cy - 4, z: 0.9, s: scale * 1.12, rx: 0, ry: 0 }, 110, glideCurve, 0, function () {
        fly(h, { x: cx, y: cy, z: 0, s: scale }, ms, fallCurve, 0, hit);
      });
    }
    if (h.note) {
      G.notes[i] ^= 1 << h.d;
      var wrote = G.notes[i] & (1 << h.d);
      if (wrote) S.notes = (S.notes || 0) + 1;
      fall(fit * 0.35, 90, function () { landed(h); sfx(wrote ? 'write' : 'erase'); });
      haptic('drop'); renderGame(); save(); return;
    }
    if (G.solution[i] !== h.d) {                  // does not fit: rattles on the hole, then hops back
      G.mistakes++; save();
      fall(fit * 1.04, 120, function () {
        h.node.classList.add('wrong'); h.side = '#7d0f18';
        haptic('wrong'); sfx('wrong'); if (game === G) { $('gMistakes').textContent = G.mistakes; replay($('gMistakesWrap'), 'bump', 500); }
        tween(430, function (t) {
          var w = Math.sin(t * Math.PI * 6) * (1 - t);
          h.x = cx + w * 7; h.ry = w * 26; h.z = 0.12 + Math.abs(w) * 0.2; draw(h);
        }, function () { h.node.classList.remove('wrong'); goHome(h); });
      });
      renderGame(); return;
    }
    G.grid[i] = h.d; G.notes[i] = 0; flying[h.d]--;                // now counted on the board instead
    E.PEERS[i].forEach(function (p) { G.notes[p] &= ~(1 << h.d); });
    var won = G.grid.every(function (v, k) { return v === G.solution[k]; });
    cells[i].classList.add('arriving');
    fall(fit, 120, function () {
      h.node.remove(); cells[i].classList.remove('arriving');
      haptic('drop'); sfx('land', h.d);
      if (game !== G || screen !== 'game') return;
      replay(cells[i], 'land', 320); thud(i);
      if (won) { sfx('win'); ripple(cells.map(function (_, n) { return n; }), i, 'leap', 780); return; }
      E.UNITS.forEach(function (u) {
        if (u.indexOf(i) >= 0 && u.every(function (c) { return G.grid[c]; })) sfx('unit'), ripple(u.filter(function (c) { return c !== i; }), i, 'hop', 430);
      });
    });
    if (won) finish(); else save();
    renderGame();
  }

  function finish() {
    var d = E.DIFFS[G.diff], sec = Math.floor(G.ms / 1000), s = E.score(G.diff, sec, G.mistakes);
    var r0 = E.rankOf(E.elo(S.history)), lv0 = E.levelOf(S.xp), next = E.DIFFS[G.diff + 1];
    var opens = next && !E.unlocked(S.beaten, next.id) ? next : null;
    G.done = true;
    S.history = S.history.concat({ p: s.points, d: G.diff, t: sec, m: G.mistakes }).slice(-E.WINDOW);
    var firstWin = !S.beaten[G.diff];
    S.xp += d.xp; S.beaten[G.diff]++; if (!G.mistakes) S.flawless[G.diff]++;
    var coins = E.coinsFor(G.diff, G.mistakes);
    S.coins += coins; S.earned += coins;
    if (!S.fastest[G.diff] || sec < S.fastest[G.diff]) S.fastest[G.diff] = sec;
    S.streak = G.mistakes ? 0 : S.streak + 1; S.bestStreak = Math.max(S.bestStreak, S.streak);
    S.game = null;
    var fresh = award();
    save();                                       // result and cleared game are written together
    sel = 0; selCell = -1;

    var lv = E.levelOf(S.xp), r1 = E.rankOf(E.elo(S.history)), up = lv.level > lv0.level;
    $('rBadge').innerHTML = r1 > r0 ? A.badge(r1) : '';
    $('rTitle').textContent = r1 > r0 ? 'You reached ' + E.RANKS[r1].name : d.name + ' puzzle beaten';
    $('rTime').textContent = clock(G.ms);
    $('rMistakes').textContent = G.mistakes;
    $('rPoints').textContent = '+' + s.points;
    $('rA').textContent = lv.level; $('rB').textContent = lv.level + 1;
    $('rXp').textContent = (up ? 'Level up! ' : '') + '+' + d.xp + ' EXP and +' + coins + ' coins' + (G.mistakes ? '' : '\nHalf as many coins again for no mistakes');
    $('rBar').style.width = (up ? 0 : 100 * lv0.into / lv0.need) + '%';
    $('again').textContent = 'Play another ' + d.name;
    renderUnlocks(fresh, opens, firstWin ? G.diff : null);
    resultTimer = setTimeout(function () {
      haptic('win'); open('result'); sfx(r1 > r0 ? 'rankup' : fresh.length || opens || firstWin ? 'unlock' : 'open');
      setTimeout(function () { $('rBar').style.width = 100 * lv.into / lv.need + '%'; }, 300);
    }, 1750);
  }
  function renderUnlocks(list, opens, scenes) {
    var box = $('rUnlocks'); box.textContent = '';
    box.className = list.length || opens || scenes != null ? 'awards' : '';
    if (opens) {
      var o = el('div', 'award'), t = el('span', 'grow'), go = el('button', 'btn', 'Play');
      t.appendChild(el('b', '', opens.name)); t.appendChild(el('small', '', 'Difficulty unlocked'));
      go.setAttribute('aria-label', 'Play ' + opens.name); go.onclick = function () { start(opens.id); };
      var pic = art('reward', A.shape(opens.id)); o.appendChild(pic); o.appendChild(t); o.appendChild(go); box.appendChild(o);
    }
    if (scenes != null) {
      var w = el('div', 'award'), v = el('span', 'grow'), pickIt = el('button', 'btn', 'Choose'), img = el('span', 'reward'), names = [0, 1, 2].map(function (n) { return Scenery.info(scenes, n).name; });
      img.appendChild(el('canvas')).style.cssText = 'width:52px;height:42px;border-radius:7px'; Scene.preview(img.firstChild, scenes, 0);
      v.appendChild(el('b', '', '3 backgrounds')); v.appendChild(el('small', '', names.join(', ')));
      pickIt.setAttribute('aria-label', 'Choose a background');
      pickIt.onclick = function () { wearKind = 'place'; toMenu(); show('profile'); setTimeout(function () { $('profile').scrollTo({ top: $('placesTitle').offsetTop - 12, behavior: calm ? 'auto' : 'smooth' }); }, 380); };
      w.appendChild(img); w.appendChild(v); w.appendChild(pickIt); box.appendChild(w);
    }
    list.forEach(function (a) {
      var key = a.accent ? 'accent' : a.avatar ? 'avatar' : 'frame', row = el('div', 'award got'), g = el('span', 'grow');
      var b = el('button', 'btn', S[key] === a[key] ? 'In use' : 'Use');
      g.appendChild(el('b', '', a.name)); g.appendChild(el('small', '', rewardName(a) + ' unlocked'));
      b.setAttribute('aria-label', 'Use ' + rewardName(a));
      b.onclick = function () { wear(key, a[key]); renderUnlocks(list, opens, scenes); };
      row.appendChild(rewardArt(a)); row.appendChild(g); row.appendChild(b);
      box.appendChild(row);
    });
  }

  /* ---------- clock: runs only while the board is on screen ---------- */
  var last = performance.now(), asleep = false, unsaved = 0;
  setInterval(function () {
    var now = performance.now(), dt = Math.min(1000, now - last);   // a frozen app never adds a jump
    last = now;
    if (screen !== 'game' || !G || G.done || entering || asleep || document.hidden) return;
    G.ms += dt; S.played += dt; unsaved += dt;
    $('gTime').textContent = clock(G.ms);
    if (unsaved > 3000) { unsaved = 0; save(); }
  }, 250);
  window.onSleep = function () { asleep = true; Sound.sleep(); cancelDrag(); save(); };
  window.onWake = function () { asleep = false; last = performance.now(); if (!S.theme) applyTheme(); };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { Sound.sleep(); cancelDrag(); save(); } else last = performance.now();
  });

  /* ---------- wiring ---------- */
  Sound.enable(S.sound);
  Scene.animate(S.motion);
  Scene.init($('scene'), $('stage'), function () { return E.generate(0).solution; }, calm, sfx);
  buildGame(); layout(); applyTheme();
  show('play');
  addEventListener('resize', function () { cancelDrag(); layout(); if (screen === 'play') renderPlay(); else if (screen === 'game') Scene.settle(view()); });
  Array.prototype.forEach.call($('tabs').querySelectorAll('button'), function (b) { b.onclick = function () { if (screen !== b.dataset.tab) show(b.dataset.tab); }; });
  $('toProfile').onclick = function () { show('profile'); };
  $('toRanks').onclick = function () { show('ranks'); };
  $('ranksBack').onclick = $('settingsBack').onclick = function () { show('profile'); };
  $('toSettings').onclick = function () { show('settings'); };
  $('back').onclick = toMenu;
  $('resume').onclick = resume;
  $('newGame').onclick = openNew;
  $('again').onclick = function () { start(G.diff); };
  $('toMenu').onclick = toMenu;
  $('backdrop').onclick = function () { if (sheet !== 'result') { sfx('close'); close(); } };
  // Every button without a sound of its own clicks.
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b && !b.closest('#tray, #accents, #frames, #sounds, #stage, #placesList, #pictures, #shopGrid, #shopKinds, #wearKinds') && b.id !== 'newGame' && b.getAttribute('aria-disabled') !== 'true') { sfx('tap'); if (b.closest('#tabs, #toRanks, #ranksBack, #toProfile')) sfx('slide'); }
  }, true);
  if (native && native.started) native.started();   // everything above ran, so this version works
  requestAnimationFrame(function () { requestAnimationFrame(function () {  // the first picture is on screen
    ready();
    if (S.last && S.last < V.code) toast('Updated to version ' + V.name + '.');
    if (S.last) { S.last = 0; save(); }
  }); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();
