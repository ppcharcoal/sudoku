/* Puzzle generation, grading, scoring and ranks. No DOM access, so it can be tested in Node. */
(function (root) {
  'use strict';

  // par: seconds that count as a "normal" time. base: Elo for a clean game at par.
  var DIFFS = [
    { id: 0, name: 'Easy',   clues: 42, level: 1, par: 300,  base: 40,  xp: 50 },
    { id: 1, name: 'Medium', clues: 35, level: 1, par: 540,  base: 70,  xp: 100 },
    { id: 2, name: 'Hard',   clues: 30, level: 2, par: 840,  base: 110, xp: 180 },
    { id: 3, name: 'Expert', clues: 27, level: 2, par: 1200, base: 160, xp: 300 },
    { id: 4, name: 'Master', clues: 25, level: 3, par: 1800, base: 220, xp: 500 }
  ];

  /* Thresholds are for the sum of the last 25 games. 25 clean games at par give:
     Easy 1000, Medium 1750, Hard 2750, Expert 4000, Master 5500. */
  var RANKS = [
    { name: 'Bronze',   min: 0 },
    { name: 'Silver',   min: 700 },
    { name: 'Gold',     min: 1500 },
    { name: 'Platinum', min: 2600 },
    { name: 'Diamond',  min: 4000 }
  ];
  var WINDOW = 25;

  var ROW = [], COL = [], BOX = [], UNITS = [], PEERS = [], BITS = [];
  (function () {
    var i, j, u;
    for (i = 0; i < 81; i++) {
      ROW[i] = Math.floor(i / 9); COL[i] = i % 9;
      BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3);
    }
    for (u = 0; u < 27; u++) UNITS[u] = [];
    for (i = 0; i < 81; i++) {
      UNITS[ROW[i]].push(i); UNITS[9 + COL[i]].push(i); UNITS[18 + BOX[i]].push(i);
    }
    for (i = 0; i < 81; i++) {
      PEERS[i] = [];
      for (j = 0; j < 81; j++)
        if (i !== j && (ROW[i] === ROW[j] || COL[i] === COL[j] || BOX[i] === BOX[j])) PEERS[i].push(j);
    }
    for (i = 0; i < 512; i++) { var n = 0, x = i; while (x) { n += x & 1; x >>= 1; } BITS[i] = n; }
  })();

  function digitOf(bit) { return 32 - Math.clz32(bit); }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Backtracking search. Stops at `limit` solutions. With `random`, fills in random order
     and leaves the solution in `grid`. */
  function search(grid, limit, random) {
    var r = new Array(9).fill(0), c = new Array(9).fill(0), b = new Array(9).fill(0), i;
    for (i = 0; i < 81; i++) if (grid[i]) {
      var m = 1 << (grid[i] - 1);
      if ((r[ROW[i]] | c[COL[i]] | b[BOX[i]]) & m) return 0;
      r[ROW[i]] |= m; c[COL[i]] |= m; b[BOX[i]] |= m;
    }
    var count = 0;
    function go() {
      var best = -1, bestN = 10, bestM = 0;
      for (var i = 0; i < 81; i++) if (!grid[i]) {
        var m = 511 & ~(r[ROW[i]] | c[COL[i]] | b[BOX[i]]), n = BITS[m];
        if (n < bestN) { best = i; bestN = n; bestM = m; if (n < 2) break; }
      }
      if (best < 0) { count++; return count >= limit; }
      if (!bestN) return false;
      var ds = [];
      while (bestM) { var bit = bestM & -bestM; bestM ^= bit; ds.push(bit); }
      if (random) shuffle(ds);
      for (var k = 0; k < ds.length; k++) {
        var d = ds[k];
        grid[best] = digitOf(d);
        r[ROW[best]] |= d; c[COL[best]] |= d; b[BOX[best]] |= d;
        if (go()) return true;
        r[ROW[best]] ^= d; c[COL[best]] ^= d; b[BOX[best]] ^= d;
        grid[best] = 0;
      }
      return false;
    }
    go();
    return count;
  }

  function countSolutions(puzzle, limit) { return search(puzzle.slice(), limit || 2, false); }

  function solved() { var g = new Array(81).fill(0); search(g, 1, true); return g; }

  /* Which techniques a person needs: 1 = singles only, 2 = locked candidates and pairs,
     3 = something harder. */
  function grade(puzzle) {
    var g = puzzle.slice(), cand = [], level = 1, left = 0, i;
    for (i = 0; i < 81; i++) { cand[i] = g[i] ? 0 : 511; if (!g[i]) left++; }
    function clear(cell) {
      var m = ~(1 << (g[cell] - 1));
      PEERS[cell].forEach(function (p) { cand[p] &= m; });
    }
    for (i = 0; i < 81; i++) if (g[i]) clear(i);
    function put(cell, bit) { g[cell] = digitOf(bit); cand[cell] = 0; left--; clear(cell); }

    function singles() {
      var hit = false, i, u, d;
      for (i = 0; i < 81; i++) if (cand[i] && BITS[cand[i]] === 1) { put(i, cand[i]); hit = true; }
      for (u = 0; u < 27; u++) for (d = 1; d < 512; d <<= 1) {
        var at = -1, n = 0;
        for (i = 0; i < 9; i++) if (cand[UNITS[u][i]] & d) { at = UNITS[u][i]; n++; }
        if (n === 1) { put(at, d); hit = true; }
      }
      return hit;
    }
    function strip(cells, keep, mask) {
      var hit = false;
      cells.forEach(function (c) {
        if (keep.indexOf(c) < 0 && cand[c] & mask) { cand[c] &= ~mask; hit = true; }
      });
      return hit;
    }
    function pairs() {
      var hit = false, u, d, e, a, b;
      for (u = 0; u < 27; u++) {
        var cells = UNITS[u], where = {};
        for (d = 1; d < 512; d <<= 1) {
          var w = where[d] = cells.filter(function (c) { return cand[c] & d; });
          if (w.length < 2 || w.length > 3) continue;
          [ROW, COL, BOX].forEach(function (map, k) {           // locked candidates
            if (w.every(function (c) { return map[c] === map[w[0]]; }))
              hit = strip(UNITS[k * 9 + map[w[0]]], w, d) || hit;
          });
        }
        for (a = 0; a < 9; a++) for (b = a + 1; b < 9; b++) {   // naked pairs
          var m = cand[cells[a]];
          if (BITS[m] === 2 && m === cand[cells[b]]) hit = strip(cells, [cells[a], cells[b]], m) || hit;
        }
        for (d = 1; d < 512; d <<= 1) for (e = d << 1; e < 512; e <<= 1) {  // hidden pairs
          var p = where[d], q = where[e];
          if (p.length === 2 && q.length === 2 && p[0] === q[0] && p[1] === q[1])
            hit = strip(p, [], 511 & ~(d | e)) || hit;
        }
      }
      return hit;
    }
    while (left > 0) {
      if (singles()) continue;
      if (!pairs()) return 3;
      level = 2;
    }
    return level;
  }

  function dig(solution, target) {
    var p = solution.slice(), order = shuffle(Array.from({ length: 81 }, function (_, i) { return i; })), n = 81;
    for (var k = 0; k < 81 && n > target; k++) {
      var keep = p[order[k]];
      p[order[k]] = 0;
      if (countSolutions(p, 2) === 1) n--; else p[order[k]] = keep;
    }
    return { puzzle: p, clues: n };
  }

  /* Every puzzle returned has exactly one solution. Retries until the techniques needed match
     the difficulty; when time runs out, returns the closest match found. */
  function generate(diffId, budgetMs) {
    var d = DIFFS[diffId], end = Date.now() + (budgetMs || 900), best = null;
    do {
      var sol = solved(), r = dig(sol, d.clues), lv = grade(r.puzzle);
      var miss = Math.abs(lv - d.level) * 10 + (r.clues - d.clues);
      if (!best || miss < best.miss) best = { puzzle: r.puzzle, solution: sol, clues: r.clues, level: lv, miss: miss };
    } while (best.miss > 0 && Date.now() < end);
    return best;
  }

  /* Elo for one win = base x time factor x mistake factor.
     Time: 1.3 at half of par or faster, 1.0 at par, down to 0.5 at 2.5x par or slower.
     Mistakes: -8% each, never below 0.3. */
  function score(diffId, seconds, mistakes) {
    var d = DIFFS[diffId], t = seconds / d.par;
    var tf = t <= 1 ? Math.min(1.3, 1 + (1 - t) * 0.6) : Math.max(0.5, 1 - (t - 1) / 3);
    var mf = Math.max(0.3, 1 - 0.08 * mistakes);
    return { points: Math.round(d.base * tf * mf), time: tf, mistakes: mf, base: d.base };
  }

  function elo(history) {
    return history.slice(-WINDOW).reduce(function (s, g) { return s + g.p; }, 0);
  }
  function rankOf(points) {
    var i = RANKS.length - 1;
    while (i > 0 && points < RANKS[i].min) i--;
    return i;
  }
  function need(level) { return 100 + 50 * (level - 1); }       // EXP from this level to the next
  function levelOf(xp) {
    var l = 1;
    while (xp >= need(l)) { xp -= need(l); l++; }
    return { level: l, into: xp, need: need(l) };
  }

  /* ---------- things to wear ----------
     Each one is free, unlocked by an achievement, or bought in the shop (it has a price).
     fx: a texture or moving sheen instead of a flat color. anim: it moves. */
  var ACCENTS = [
    { id: 'mono',   name: 'Mono',   light: '#1d1d1d', dark: '#f4f4f4' },
    { id: 'green',  name: 'Green',  light: '#1b8547', dark: '#5fd48c' },
    { id: 'blue',   name: 'Blue',   light: '#1f62cc', dark: '#78acff' },
    { id: 'orange', name: 'Orange', light: '#c84e08', dark: '#ff9d55' },
    { id: 'purple', name: 'Purple', light: '#7840c2', dark: '#be96ff' },
    { id: 'ember',  name: 'Ember',  light: '#c2380c', dark: '#ff8a4c', fx: 'ember', anim: true },
    { id: 'teal',   name: 'Teal',   light: '#0b7c84', dark: '#52d3d8' },
    { id: 'silver', name: 'Silver', light: '#5d6670', dark: '#c9d1db', fx: 'silver', anim: true, on: '#16181c' },
    { id: 'gold',   name: 'Gold',   light: '#8f6300', dark: '#f2c14e', fx: 'gold', anim: true, on: '#2b1d00' },
    { id: 'aurora', name: 'Aurora', light: '#0f7f66', dark: '#5fe0b5', fx: 'aurora', anim: true },
    { id: 'prism',  name: 'Prism',  light: '#7a3fc4', dark: '#c49bff', fx: 'prism', anim: true, on: '#141414' },
    { id: 'red',    name: 'Red',    light: '#cf2832', dark: '#ff7474', price: 120 },
    { id: 'pink',   name: 'Pink',   light: '#c72c78', dark: '#ff8ac2', price: 120 },
    { id: 'yellow', name: 'Yellow', light: '#8f6600', dark: '#f7ca45', price: 140 },
    { id: 'sky',    name: 'Sky',    light: '#0a6aa1', dark: '#6cc6ff', price: 140 },
    { id: 'olive',  name: 'Olive',  light: '#5a7311', dark: '#b9d65a', price: 160 },
    { id: 'coral',  name: 'Coral',  light: '#bf3b2b', dark: '#ff9583', price: 160 },
    { id: 'sunset', name: 'Sunset', light: '#c2410c', dark: '#ff9466', fx: 'sunset', price: 350 },
    { id: 'marble', name: 'Marble', light: '#55555e', dark: '#d8d8e0', fx: 'marble', on: '#16181c', price: 400 },
    { id: 'ocean',  name: 'Ocean',  light: '#0b6a99', dark: '#5cc3f0', fx: 'ocean', anim: true, price: 450 },
    { id: 'neon',   name: 'Neon',   light: '#b5179e', dark: '#ff5ce1', fx: 'neon', anim: true, price: 500 }
  ];
  var FRAMES = [{ id: 'none', name: 'No frame' }];
  ['Circle', 'Triangle', 'Square', 'Pentagon', 'Star'].forEach(function (n, i) { FRAMES.push({ id: 'line' + i, name: n, anim: i > 2 }); });
  RANKS.forEach(function (r, i) { FRAMES.push({ id: 'rank' + i, name: i === 4 ? 'Diamond gem' : r.name, anim: i > 2 }); });
  FRAMES.push({ id: 'laurel', name: 'Laurel', anim: true }, { id: 'halo', name: 'Halo', anim: true },
    { id: 'dots', name: 'Pearls', anim: true, price: 250 }, { id: 'stripes', name: 'Candy', anim: true, price: 280 }, { id: 'petals', name: 'Bloom', anim: true, price: 320 },
    { id: 'hex', name: 'Hive', anim: true, price: 380 }, { id: 'bolt', name: 'Crystal', anim: true, price: 420 }, { id: 'waves', name: 'Waves', anim: true, price: 450 },
    { id: 'orbit', name: 'Orbit', anim: true, price: 500 }, { id: 'neon', name: 'Neon ring', anim: true, price: 550 },
    { id: 'flames', name: 'Flames', anim: true, price: 650 }, { id: 'comet', name: 'Comet', anim: true, price: 700 });
  var AVATARS = [
    { id: 'stopwatch', name: 'Stopwatch' }, { id: 'rocket', name: 'Rocket' }, { id: 'cat', name: 'Cat' },
    { id: 'hourglass', name: 'Hourglass' }, { id: 'coin', name: 'Coin' }, { id: 'pencil', name: 'Pencil' },
    { id: 'fox', name: 'Fox', price: 200 }, { id: 'owl', name: 'Owl', price: 220 }, { id: 'penguin', name: 'Penguin', price: 240 },
    { id: 'ghost', name: 'Ghost', price: 260 }, { id: 'frog', name: 'Frog', price: 280 }, { id: 'bunny', name: 'Bunny', price: 300 },
    { id: 'robot', name: 'Robot', price: 340 }, { id: 'alien', name: 'Alien', price: 360 }, { id: 'sun', name: 'Sun', price: 380 },
    { id: 'planet', name: 'Planet', price: 450 }
  ];
  AVATARS.forEach(function (a) { a.anim = true; });
  var PLACE_ITEMS = [
    { id: '5/0', name: 'Beach', price: 800 }, { id: '5/1', name: 'Volcano', price: 1000 }, { id: '5/2', name: 'Winter town', price: 900 },
    { id: '5/3', name: 'Zen garden', price: 1100 }, { id: '5/4', name: 'Carnival', price: 1400 }
  ];
  /* Coins for a win: more for harder puzzles, half again with no mistakes. */
  var COINS = [10, 20, 35, 60, 100];
  function coinsFor(d, mistakes) { return Math.round(COINS[d] * (mistakes ? 1 : 1.5)); }

  /* ---------- achievements ----------
     stats: the saved game state: beaten, flawless, best rank, xp, played, fastest, bestStreak, notes, earned, owned. */
  var ACHS = [];
  function total(s) { return s.beaten.reduce(function (a, b) { return a + b; }, 0); }
  DIFFS.forEach(function (d, i) {
    ACHS.push({ id: 'beat' + i, group: 'Difficulties', name: d.name + ' beaten', how: 'Beat ' + (i === 0 || i === 3 ? 'an ' : 'a ') + d.name + ' puzzle',
      accent: ACCENTS[i + 1].id, art: ['shape', i], now: function (s) { return s.beaten[i]; }, goal: 1 });
  });
  DIFFS.forEach(function (d, i) {
    ACHS.push({ id: 'clean' + i, group: 'No mistakes', name: 'Flawless ' + d.name, how: 'Beat ' + d.name + ' with no mistakes',
      frame: 'line' + i, art: ['clean', i], now: function (s) { return s.flawless[i]; }, goal: 1 });
  });
  [[10, 'teal'], [50, 'silver'], [100, 'gold'], [250, 'prism']].forEach(function (t) {
    ACHS.push({ id: 'total' + t[0], group: 'Puzzles beaten', name: t[0] + ' puzzles', how: 'Beat ' + t[0] + ' puzzles',
      accent: t[1], art: ['count', t[0]], now: total, goal: t[0] });
  });
  RANKS.forEach(function (r, i) {
    ACHS.push({ id: 'rank' + i, group: 'Ranks', name: r.name, how: i ? 'Reach ' + r.name : 'Beat your first puzzle',
      frame: 'rank' + i, art: ['badge', i], now: function (s) { return total(s) && s.best >= i ? 1 : 0; }, goal: 1 });
  });
  function fast(d, secs) { return function (s) { var t = (s.fastest || [])[d]; return t && t < secs ? 1 : 0; }; }
  function level(s) { return levelOf(s.xp || 0).level; }
  ACHS.push(
    { id: 'fastHard', group: 'Skill', name: 'Quick Hard', how: 'Beat Hard in under 8 minutes', avatar: 'stopwatch', art: ['count', '8m'], now: fast(2, 480), goal: 1 },
    { id: 'fastMaster', group: 'Skill', name: 'Quick Master', how: 'Beat Master in under 20 minutes', avatar: 'rocket', art: ['count', '20m'], now: fast(4, 1200), goal: 1 },
    { id: 'streak5', group: 'Skill', name: 'Clean streak', how: 'Win 5 games in a row without mistakes', accent: 'aurora', art: ['count', '5×'], now: function (s) { return s.bestStreak || 0; }, goal: 5 },
    { id: 'level10', group: 'Milestones', name: 'Level 10', how: 'Reach level 10', avatar: 'cat', art: ['count', 'L10'], now: level, goal: 10 },
    { id: 'level25', group: 'Milestones', name: 'Level 25', how: 'Reach level 25', frame: 'laurel', art: ['count', 'L25'], now: level, goal: 25 },
    { id: 'hours10', group: 'Milestones', name: '10 hours', how: 'Play for 10 hours', avatar: 'hourglass', art: ['count', '10h'], now: function (s) { return Math.floor((s.played || 0) / 3.6e6); }, goal: 10 },
    { id: 'notes300', group: 'Milestones', name: 'Note keeper', how: 'Write 300 notes', avatar: 'pencil', art: ['count', '300'], now: function (s) { return s.notes || 0; }, goal: 300 },
    { id: 'coins1000', group: 'Milestones', name: 'Saver', how: 'Earn 1,000 coins', avatar: 'coin', art: ['count', '1k'], now: function (s) { return s.earned || 0; }, goal: 1000 },
    { id: 'collector', group: 'Milestones', name: 'Collector', how: 'Buy 10 things in the shop', frame: 'halo', art: ['count', '10'], now: function (s) { return (s.owned || []).length; }, goal: 10 }
  );
  /* A difficulty opens once the one before it has been beaten. Beating a harder one keeps the easier ones open. */
  function unlocked(beaten, i) { return i === 0 || beaten.slice(i - 1).some(function (n) { return n > 0; }); }
  function earned(s) { return ACHS.filter(function (a) { return a.now(s) >= a.goal; }); }

  var api = {
    ACCENTS: ACCENTS, FRAMES: FRAMES, AVATARS: AVATARS, PLACE_ITEMS: PLACE_ITEMS, COINS: COINS, coinsFor: coinsFor, ACHS: ACHS, earned: earned, total: total, unlocked: unlocked,
    DIFFS: DIFFS, RANKS: RANKS, WINDOW: WINDOW, ROW: ROW, COL: COL, BOX: BOX, PEERS: PEERS, UNITS: UNITS,
    generate: generate, countSolutions: countSolutions, grade: grade,
    score: score, elo: elo, rankOf: rankOf, levelOf: levelOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(this);
