/* The board behind the main menu: drawn on a canvas in 3D, seen at an angle, with tiles dropping in.
   When a game starts the camera swings to top-down and lines up exactly with the real board.

   World units are CSS pixels of the real board, origin at its center, z up. The projection is
   parallel, so every flat face is a plain 2D transform. */
(function (root) {
  'use strict';
  var YAW = -0.62, TILT = 0.92;                  // menu view, in radians
  var THICK = 5, SLAB = 16, DEPTH = 6;           // tile, board and hole
  var canvas, ctx, still, stillCtx, dpr = 1, W = 0, H = 0;
  var geo = { board: 0, cell: 0 }, col = {}, calm = false;
  var tiles = [], leaving = [], cam = { x: 0, y: 0, k: 1, yaw: YAW, tilt: TILT }, move = null;
  var on = false, dirty = true, raf = 0, mode = 'demo', next = 0, demo = null, newGrid = null;

  function now() { return performance.now(); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  /* ---------- projection ---------- */
  function flat(x, y, z) {                       // direction in the world to direction on screen
    var s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    // A little of the sides stays visible from above, like on the real board.
    return [(x * c - y * s) * cam.k, ((x * s + y * c) * Math.cos(cam.tilt) - z * Math.max(0.5, Math.sin(cam.tilt))) * cam.k];
  }
  function plane(g, x, y, z, u, v) {             // draw on the plane through a point, spanned by u and v
    var a = u ? flat(u[0], u[1], u[2]) : flat(1, 0, 0), b = v ? flat(v[0], v[1], v[2]) : flat(0, 1, 0), p = flat(x, y, z);
    g.setTransform(a[0] * dpr, a[1] * dpr, b[0] * dpr, b[1] * dpr, (p[0] + cam.x) * dpr, (p[1] + cam.y) * dpr);
  }
  function box(g, x, y, w, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + w, r); g.arcTo(x + w, y + w, x, y + w, r);
    g.arcTo(x, y + w, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function holes(g, group) {
    var c = geo.cell, r = 5;
    for (var i = 0; i < 81; i++) {
      if ((i / 9 | 0) % 2 * 2 + i % 9 % 2 !== group) continue;
      var p = place(i), x = p[0] - c / 2, y = p[1] - c / 2;
      g.moveTo(x + r, y); g.arcTo(x + c, y, x + c, y + c, r); g.arcTo(x + c, y + c, x, y + c, r); g.arcTo(x, y + c, x, y, r); g.arcTo(x, y, x + c, y, r); g.closePath();
    }
  }
  function place(i) {                            // center of a square
    var f = function (n) { return 6 + n * geo.cell + (n - Math.floor(n / 3)) * 2 + Math.floor(n / 3) * 8 + geo.cell / 2 - geo.board / 2; };
    return [f(i % 9), f(Math.floor(i / 9))];
  }

  /* ---------- drawing ---------- */
  function drawTile(g, t, x, y, z, rx, ry, rz, alpha, sunk) {
    var c = geo.cell, cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    var u = [cz * cy, sz * cy, -sy], v = [cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx], n = [cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx];
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.fillStyle = col.side;
    for (var h = sunk ? THICK : 0; h < THICK; h += 1.25) { plane(g, x + n[0] * h, y + n[1] * h, z + n[2] * h, u, v); box(g, -c / 2, -c / 2, c, 5); g.fill(); }
    plane(g, x + n[0] * THICK, y + n[1] * THICK, z + n[2] * THICK, u, v);
    box(g, -c / 2, -c / 2, c, 5); g.fillStyle = t.fixed ? col.fixed : col.tile; g.fill();
    g.fillStyle = t.fixed ? col.ink : col.accent;
    g.fillText(t.v, 0, c * 0.64 * 0.35);
    g.globalAlpha = 1;
  }
  function rest(t) { return t.fixed ? -THICK : -THICK + 3; }

  function drawBoard(g) {
    var b = geo.board, c = geo.cell, i, p, z;
    g.font = '700 ' + c * 0.64 + 'px "Overpass Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    plane(g, 12, 18, -SLAB); box(g, -b / 2, -b / 2, b, 12); g.fillStyle = col.shade; g.fill();
    g.fillStyle = col.slabSide;
    for (z = -SLAB; z < 0; z += 2) { plane(g, 0, 0, z); box(g, -b / 2, -b / 2, b, 12); g.fill(); }
    plane(g, 0, 0, 0); box(g, -b / 2, -b / 2, b, 12); g.fillStyle = col.slab; g.fill();
    g.fillStyle = col.slabSide;
    for (i = 0; i < 9; i++) { p = place((i / 3 | 0) * 27 + (i % 3) * 3); box(g, p[0] - c / 2 - 1, p[1] - c / 2 - 1, c * 3 + 6, 6); g.fill(); }
    // Holes in four groups, so no hole's floor can show through its neighbor. Far fewer steps than one by one.
    for (i = 0; i < 4; i++) {
      g.save(); plane(g, 0, 0, 0); g.beginPath(); holes(g, i); g.fillStyle = col.wall; g.fill(); g.clip();
      plane(g, 0, 0, -DEPTH); g.beginPath(); holes(g, i); g.fillStyle = col.hole; g.fill();
      g.restore();
    }
    tiles.map(function (t, i) { return t && !t.act ? i : -1; }).filter(function (i) { return i >= 0; })
      .sort(function (a, b) { var p = place(a), q = place(b); return flat(p[0], p[1], 0)[1] - flat(q[0], q[1], 0)[1]; })
      .forEach(function (i) { var p = place(i); drawTile(g, tiles[i], p[0], p[1], rest(tiles[i]), 0, 0, 0, 1, tiles[i].fixed); });
  }

  /* ---------- tiles in motion ---------- */
  function drop(i, v, fixed, wait) { tiles[i] = { v: v, fixed: fixed, act: 'fall', at: now() + wait, spin: (Math.random() - 0.5) * 2.4, lean: (Math.random() - 0.5) * 1.3 }; }
  function pose(t, time) {                       // null when finished, false when not started
    var d = time - t.at, q;
    if (t.act === 'fall') {
      if (d < 0) return false;
      if (d < 560) { q = 1 - Math.pow(d / 560, 2); return { z: 460 * q, rx: t.lean * q, ry: -t.lean * q, rz: t.spin * q, a: Math.min(1, d / 120) }; }
      if (d < 700) return { z: 7 * Math.sin((d - 560) / 140 * Math.PI), rx: 0, ry: 0, rz: 0 };
      return null;
    }
    if (t.act === 'hop') {
      if (d < 0) return { z: 0, rx: 0, ry: 0, rz: 0 };
      if (d > 950) return null;
      q = d / 950;
      return { z: 110 * 4 * q * (1 - q), rx: 0.5 * Math.sin(q * Math.PI * 2), ry: 0.4 * Math.sin(q * Math.PI), rz: Math.PI * 2 * ease(q) };
    }
    if (d < 0) return { z: 0, rx: 0, ry: 0, rz: 0 };       // off
    if (d > 460) return null;
    q = d / 460;
    return { z: 420 * q * q, rx: 0.5 * q, ry: 0.5 * q, rz: 0.8 * q, a: 1 - q * q };
  }

  function frame() {
    raf = 0;
    if (!on) return;
    var time = now(), list = [], done = null, i, t, p;
    if (move) {
      var m = Math.min(1, (time - move.at) / move.ms), e = ease(m);
      Object.keys(move.to).forEach(function (k) { cam[k] = move.from[k] + (move.to[k] - move.from[k]) * e; });
      dirty = true;
      if (m === 1 && time >= move.until) { done = move.then; move = null; }
    }
    if (mode !== 'game' && !move) idle(time);
    for (i = 0; i < 81; i++) if ((t = tiles[i]) && t.act) {
      p = pose(t, time);
      if (p === null) { t.act = null; dirty = true; }
      else if (p) list.push([t, i, p, rest(t)]);
    }
    leaving = leaving.filter(function (l) { p = pose(l.t, time); if (p) list.push([l.t, l.i, p, rest(l.t)]); return p !== null; });
    var moving = !!move;                         // the view changes every frame: skip the stored picture
    if (dirty && !moving) {
      stillCtx.setTransform(1, 0, 0, 1, 0, 0); stillCtx.clearRect(0, 0, still.width, still.height);
      drawBoard(stillCtx);
    }
    if (dirty || list.length || frame.busy) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (moving) drawBoard(ctx); else ctx.drawImage(still, 0, 0);
      ctx.font = '700 ' + geo.cell * 0.64 + 'px "Overpass Variable", sans-serif'; ctx.textAlign = 'center';
      list.sort(function (a, b) { return a[2].z - b[2].z; });
      ctx.save(); plane(ctx, 0, 0, 0); box(ctx, -geo.board / 2, -geo.board / 2, geo.board, 12); ctx.clip();   // shadows fall on the board only
      list.forEach(function (l) {
        if (l[2].z < 3) return;
        var q = place(l[1]), z = l[2].z, c = geo.cell * (1 + z / 900);
        ctx.globalAlpha = Math.max(0, 0.26 - z / 900);
        plane(ctx, q[0] + z * 0.16, q[1] + z * 0.22, 0); box(ctx, -c / 2, -c / 2, c, 6); ctx.fillStyle = '#000'; ctx.fill();
      });
      ctx.restore();
      list.forEach(function (l) { var q = place(l[1]), s = l[2]; drawTile(ctx, l[0], q[0], q[1], l[3] + s.z, s.rx, s.ry, s.rz, s.a); });
    }
    frame.busy = list.length > 0; dirty = moving;
    if (done) done();
    wake();
  }
  function wake() { if (on && !raf && !document.hidden) raf = requestAnimationFrame(frame); }

  /* What the menu does on its own: a saved game hops a tile now and then; with no game to
     continue, a random board fills up tile by tile, empties and starts over. */
  function idle(time) {
    if (calm || time < next) return;
    var full = [];
    tiles.forEach(function (t, i) { if (t && !t.act) full.push(i); });
    if (mode === 'save') {
      if (full.length) { var i = full[Math.random() * full.length | 0]; tiles[i].act = 'hop'; tiles[i].at = time; dirty = true; }
      next = time + 1300 + Math.random() * 900;
      return;
    }
    if (!demo) demo = fresh();
    if (demo.order.length) {
      var k = demo.order.pop(); drop(k, demo.grid[k], demo.look[k], 0);
      next = time + 170;
    } else if (full.length === 81) {
      if (!demo.full) { demo.full = true; next = time + 1600; return; }
      clear(0.05); demo = null; next = time + 1500;
    } else next = time + 200;
  }
  function fresh() {
    var order = [], i, j, s;
    for (i = 0; i < 81; i++) order.push(i);
    for (i = 80; i > 0; i--) { j = Math.random() * (i + 1) | 0; s = order[i]; order[i] = order[j]; order[j] = s; }
    order = order.filter(function (k) { return !tiles[k]; });
    return { grid: newGrid(), order: order, look: order.reduce(function (o, k) { o[k] = Math.random() < 0.6; return o; }, {}) };
  }
  function clear(step) {                         // lift everything off, corner to corner
    var time = now();
    tiles.forEach(function (t, i) {
      if (!t) return;
      if (t.act !== 'fall' || t.at <= time) leaving.push({ i: i, t: { v: t.v, fixed: t.fixed, act: 'off', at: time + ((i / 9 | 0) + i % 9) * step * 1000 } });
      tiles[i] = null;
    });
    dirty = true;
  }

  /* ---------- camera ---------- */
  function menuView(r) {                         // r: the free space on the menu
    var span = Math.abs(Math.sin(YAW)) + Math.cos(YAW), high = span * Math.cos(TILT) * geo.board + SLAB;
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.54, k: Math.min((r.width + 24) / (span * geo.board), r.height * 0.86 / high), yaw: YAW, tilt: TILT };
  }
  function topView(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: 1, yaw: 0, tilt: 0 }; }
  function set(v) { Object.keys(v).forEach(function (k) { cam[k] = v[k]; }); move = null; dirty = true; }
  function swing(to, ms, wait, then) {
    if (calm) { set(to); dirty = true; wake(); setTimeout(then || function () {}, 30); return; }
    var t = now();
    move = { from: { x: cam.x, y: cam.y, k: cam.k, yaw: cam.yaw, tilt: cam.tilt }, to: to, at: t, ms: ms, until: t + wait, then: then };
    wake();
  }
  function load(puzzle, grid) { tiles = grid.map(function (v, i) { return v ? { v: v, fixed: !!puzzle[i] } : null; }); leaving = []; dirty = true; }

  root.Scene = {
    init: function (node, makeGrid, quiet) {
      canvas = node; ctx = node.getContext('2d'); still = document.createElement('canvas'); stillCtx = still.getContext('2d');
      newGrid = makeGrid; calm = quiet; tiles = new Array(81).fill(null);
      document.addEventListener('visibilitychange', wake);
      if (document.fonts) document.fonts.load('700 20px "Overpass Variable"').then(function () { dirty = true; wake(); });
    },
    size: function (board, cell) {
      geo.board = board; geo.cell = cell; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
      canvas.width = still.width = Math.round(W * dpr); canvas.height = still.height = Math.round(H * dpr);
      dirty = true; wake();
    },
    colors: function (c) { col = c; dirty = true; wake(); },
    on: function (yes) { on = yes; canvas.hidden = !yes; if (yes) { dirty = true; wake(); } },
    /* Show the menu. game: the saved game or null. from: where the real board was, when leaving a game. last: the board just played. */
    menu: function (space, game, from, last) {
      var was = mode; mode = game ? 'save' : 'demo';
      var view = menuView(space);
      if (from) {
        load((game || last).puzzle, (game || last).grid); demo = null; next = now() + 1300;
        set(topView(from)); swing(view, 700, 700);
        if (!game) demo = { order: [], full: true };                // the finished board lifts off, then a new one builds up
        return;
      }
      set(view);
      if (game && was !== 'save') {                                 // app just opened: deal the saved board
        tiles = new Array(81).fill(null); leaving = [];
        game.grid.forEach(function (v, i) { if (v) { if (calm) tiles[i] = { v: v, fixed: !!game.puzzle[i] }; else drop(i, v, !!game.puzzle[i], Math.random() * 1100); } });
        next = now() + 2600;
      } else if (!game && calm && !tiles.some(Boolean)) { var g = newGrid(); load(g, g.map(function (v) { return Math.random() < 0.6 ? v : 0; })); }
      wake();
    },
    /* Swing down onto the real board at `to`, then call `then`. */
    play: function (to, game, isNew, then) {
      mode = 'game'; demo = null;
      if (!isNew || calm) load(game.puzzle, game.grid);
      else {
        clear(0.012);
        game.grid.forEach(function (v, i) { if (v) drop(i, v, true, 260 + ((i / 9 | 0) + i % 9) * 26); });
      }
      swing(topView(to), 720, isNew ? 1400 : 720, then);
    }
  };
})(this);
