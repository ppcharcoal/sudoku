/* The 3D scene behind everything: the board on the menu, and the scenery around it on the menu and in a game.
   When a game starts the camera swings to top-down and lines up exactly with the real board.

   World units are CSS pixels of the real board, origin at its center, z up, ground at -SLAB.
   The projection is parallel, so every flat face is a plain 2D transform. */
(function (root) {
  'use strict';
  var YAW = -0.62, TILT = 0.92, TURN = Math.PI * 2;     // menu view, in radians
  var THICK = 5, SLAB = 16, DEPTH = 6;                  // tile, board and hole
  var BAND = 118;                                       // how far the scenery reaches out from the board
  var canvas, ctx, still, stillCtx, dpr = 1, W = 0, H = 0, fx = function () {}, newGrid = null, calm = false;
  var geo = { board: 0, cell: 0 }, col = {}, tiles = [], leaving = [], props = [], gone = [], theme = -1;
  /* n, s, e: size of the scenery above, below and beside the board, to fit the free strips in a game.
     ground: how visible the round base is. flip: the board's own rotation toward the viewer. */
  var cam = { x: 0, y: 0, k: 1, yaw: YAW, tilt: TILT, n: 1, s: 1, e: 1, ground: 1, flip: 0 }, move = null;
  var on = false, dirty = true, raf = 0, prev = 0, mode = 'menu', next = 0, demo = null, showBoard = true, ready = false;
  var speed = { yaw: 0, flip: 0 }, hand = null, onBoard = false;

  function now() { return performance.now(); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function wrap(a) { return a - Math.round(a / TURN) * TURN; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- projection ---------- */
  function lean() { return Math.max(0.5, Math.sin(cam.tilt)); }   // a little of the sides stays visible from above, like on the real board
  function flat(x, y, z) {                                        // direction in the world to direction on screen
    var s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), p = x * c - y * s, q = x * s + y * c;
    if (onBoard && cam.flip) { var fs = Math.sin(cam.flip), fc = Math.cos(cam.flip), q0 = q; q = q0 * fc + z * fs; z = z * fc - q0 * fs; }
    return [p * cam.k, (q * Math.cos(cam.tilt) - z * lean()) * cam.k];
  }
  function lift() { return onBoard ? Math.abs(Math.sin(cam.flip)) * geo.board * 0.45 * lean() * cam.k : 0; }
  function point(x, y, z) { var p = flat(x, y, z); return [p[0] + cam.x, p[1] + cam.y - lift()]; }
  function plane(g, x, y, z, u, v) {                              // draw on the plane through a point, spanned by u and v
    var a = u ? flat(u[0], u[1], u[2]) : flat(1, 0, 0), b = v ? flat(v[0], v[1], v[2]) : flat(0, 1, 0), p = point(x, y, z);
    g.setTransform(a[0] * dpr, a[1] * dpr, b[0] * dpr, b[1] * dpr, p[0] * dpr, p[1] * dpr);
  }
  function faceUp() { return Math.sin(cam.flip) * lean() + Math.cos(cam.flip) * Math.cos(cam.tilt) > 0; }
  function board(work) { onBoard = true; work(); onBoard = false; }

  function trace(g, x, y, w, r) {
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + w, r); g.arcTo(x + w, y + w, x, y + w, r);
    g.arcTo(x, y + w, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function box(g, x, y, w, r) { g.beginPath(); trace(g, x, y, w, r); }
  function holes(g, group) {
    var c = geo.cell;
    g.beginPath();
    for (var i = 0; i < 81; i++) if ((i / 9 | 0) % 2 * 2 + i % 9 % 2 === group) { var p = place(i); trace(g, p[0] - c / 2, p[1] - c / 2, c, 5); }
  }
  function place(i) {                                             // center of a square
    var f = function (n) { return 6 + n * geo.cell + (n - Math.floor(n / 3)) * 2 + Math.floor(n / 3) * 8 + geo.cell / 2 - geo.board / 2; };
    return [f(i % 9), f(Math.floor(i / 9))];
  }

  /* ---------- board and tiles ---------- */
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
  function font(g) { g.font = '700 ' + geo.cell * 0.64 + 'px "Overpass Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; }

  function drawBoard(g) {
    var b = geo.board, c = geo.cell, i, p, z, up = faceUp();
    font(g);
    g.fillStyle = col.slabSide;
    for (i = 0; i <= SLAB; i += 2) { z = up ? i - SLAB : -i; plane(g, 0, 0, z); box(g, -b / 2, -b / 2, b, 12); g.fill(); }
    if (!up) {                                                    // underside: plain, with the nine boxes marked
      plane(g, 0, 0, -SLAB); box(g, -b / 2, -b / 2, b, 12); g.fillStyle = col.slab; g.fill();
      for (i = 0; i < 9; i++) { p = place((i / 3 | 0) * 27 + (i % 3) * 3 + 10); box(g, p[0] - c, p[1] - c, c * 2, 10); g.fillStyle = i === 4 ? col.accent : col.slabSide; g.fill(); }
      return;
    }
    plane(g, 0, 0, 0); box(g, -b / 2, -b / 2, b, 12); g.fillStyle = col.slab; g.fill();
    g.fillStyle = col.slabSide;
    for (i = 0; i < 9; i++) { p = place((i / 3 | 0) * 27 + (i % 3) * 3); box(g, p[0] - c / 2 - 1, p[1] - c / 2 - 1, c * 3 + 6, 6); g.fill(); }
    // Holes in four groups, so no hole's floor can show through its neighbor. Far fewer steps than one by one.
    for (i = 0; i < 4; i++) {
      g.save(); plane(g, 0, 0, 0); holes(g, i); g.fillStyle = col.wall; g.fill(); g.clip();
      plane(g, 0, 0, -DEPTH); holes(g, i); g.fillStyle = col.hole; g.fill();
      g.restore();
    }
    tiles.map(function (t, i) { return t && !t.act ? i : -1; }).filter(function (i) { return i >= 0; })
      .sort(function (a, b) { var p = place(a), q = place(b); return flat(p[0], p[1], 0)[1] - flat(q[0], q[1], 0)[1]; })
      .forEach(function (i) { var p = place(i); drawTile(g, tiles[i], p[0], p[1], rest(tiles[i]), 0, 0, 0, 1, tiles[i].fixed); });
  }

  /* ---------- scenery ---------- */
  function paint(shade, f) {
    if (typeof shade === 'string') { var h = col.accent, g = f * (shade === 'a+' ? 1.15 : 1); return 'rgb(' + [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16); return Math.min(255, Math.max(col.dark ? 0 : 24, v) * g + (g > 1 ? 14 : 0)) | 0; }).join() + ')'; }
    var v = clamp((col.dark ? 0.1 + 0.4 * shade : 0.12 + 0.86 * shade) * f, 0, 1) * 255 | 0;
    return 'rgb(' + v + ',' + v + ',' + v + ')';
  }
  function bands(s) {                                             // window strips around a block, as thin outward faces
    var w = s.band[0], d = s.band[3] || w, z0 = s.band[1], z1 = s.band[2], a = w / 2 + 0.3, b = d / 2 + 0.3, m = 3.5;
    var v = [], f = [];
    [[-a + m, b, a - m, b], [a - m, -b, -a + m, -b], [a, b - m, a, -b + m], [-a, -b + m, -a, b - m]].forEach(function (e, i) {
      v.push([e[0], e[1], z0], [e[2], e[3], z0], [e[2], e[3], z1], [e[0], e[1], z1]); f.push([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3]);
    });
    return { v: v, f: f, s: s.s };
  }
  function spot(p) {                                              // where a prop stands, and its size
    var half = geo.board / 2, k = p.side === 'n' ? cam.n : p.side === 's' ? cam.s : cam.e;
    var a = p.side === 's' ? 12 + p.r + (p.flat ? 0 : p.h * 0.5) : 12 + p.r, b = p.side === 's' ? BAND - p.r : BAND - p.r - p.h * 0.5;
    var d = half + k * (a + p.off * Math.max(0, b - a)), l = p.along * half;
    return { x: p.side === 'e' ? d : p.side === 'w' ? -d : l, y: p.side === 'n' ? -d : p.side === 's' ? d : l, k: k };
  }
  function motion(p, time) {                                      // { k: size, up: lift, sq: height factor }, or null when gone
    if (!p.act) return { k: 1, up: 0, sq: 1 };
    var d = time - p.at, t;
    if (p.act === 'grow') {
      if (d < 0) return { k: 0, up: 0, sq: 1 };
      t = d / 460; if (t >= 1) { p.act = null; return { k: 1, up: 0, sq: 1 }; }
      return { k: 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2), up: 0, sq: 1 };
    }
    if (p.act === 'shrink') { t = Math.max(0, d / 240); return t >= 1 ? null : { k: 1 - t * t, up: 0, sq: 1 }; }
    t = d / 760; if (t >= 1) { p.act = null; return { k: 1, up: 0, sq: 1 }; }
    return { k: 1, up: t < 0.45 ? p.jump * Math.sin(t / 0.45 * Math.PI) : 0, sq: t < 0.45 ? 1 + 0.16 * Math.sin(t / 0.45 * Math.PI) : 1 - 0.3 * Math.sin((t - 0.45) / 0.55 * Math.PI * 3) * (1 - t) };
  }
  function drawProp(g, p, time) {
    var m = motion(p, time), at = spot(p), k = m ? at.k * m.k : 0;
    if (k <= 0.02) return;
    var ct = Math.cos(p.turn), st = Math.sin(p.turn), base = -SLAB + m.up * at.k, sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), S = lean(), C = Math.cos(cam.tilt);
    var wide = k * (2 - m.sq) * 0.5 + k * 0.5;                    // squashed means wider
    function at3(v) { return [at.x + wide * (v[0] * ct - v[1] * st), at.y + wide * (v[0] * st + v[1] * ct), base + k * m.sq * v[2]]; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    p.parts.forEach(function (s) {
      if (s.ball) {
        var o = at3(s.at), c = point(o[0], o[1], o[2]), r = s.ball * k * cam.k;
        g.beginPath(); g.arc(c[0], c[1], r, 0, TURN); g.fillStyle = paint(s.s, 0.82); g.fill();
        g.beginPath(); g.arc(c[0] - r * 0.14, c[1] - r * 0.16, r * 0.8, 0, TURN); g.fillStyle = paint(s.s, 1.04); g.fill();
        return;
      }
      var v = s.v.map(at3), mid = [0, 0, 0];
      v.forEach(function (q) { mid[0] += q[0] / v.length; mid[1] += q[1] / v.length; mid[2] += q[2] / v.length; });
      s.f.forEach(function (f) {
        var a = v[f[0]], b = v[f[1]], c = v[f[2]];
        var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
        var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
        if (nx * (a[0] - mid[0]) + ny * (a[1] - mid[1]) + nz * (a[2] - mid[2]) < 0) l = -l;
        nx /= l; ny /= l; nz /= l;
        var p1 = nx * cy - ny * sy, q1 = nx * sy + ny * cy;       // normal as the viewer sees it
        if (q1 * S + nz * C <= 0.001) return;
        g.beginPath();
        f.forEach(function (j, n) { var t = point(v[j][0], v[j][1], v[j][2]); if (n) g.lineTo(t[0], t[1]); else g.moveTo(t[0], t[1]); });
        g.closePath(); g.fillStyle = paint(s.s, 0.8 + nz * 0.22 - p1 * 0.16 - q1 * 0.06); g.fill();
      });
    });
  }
  function inFront(side) {                                        // is this side of the board nearer to the viewer?
    var s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    return (side === 'n' ? -c : side === 's' ? c : side === 'e' ? s : -s) > 0;
  }
  function radius() { return geo.board * 0.707 + 78; }
  function drawWorld(g, time) {
    var r = radius(), i, all = gone.concat(props);
    if (cam.ground > 0.01) {
      g.globalAlpha = cam.ground;
      for (i = 10; i >= 0; i -= 2) { plane(g, 0, 0, -SLAB - i); g.beginPath(); g.arc(0, 0, r, 0, TURN); g.fillStyle = i ? col.groundSide : col.ground; g.fill(); }
      g.globalAlpha = 1;
    }
    g.fillStyle = col.shade;
    all.forEach(function (p) {
      if (p.flat) return;
      var m = motion(p, time), at = spot(p), k = m ? at.k * m.k : 0; if (k <= 0.02) return;
      plane(g, at.x + k * (4 + p.h * 0.05 + m.up * 0.2), at.y + k * (5 + p.h * 0.05 + m.up * 0.3), -SLAB); g.beginPath(); g.arc(0, 0, p.r * k * 0.95, 0, TURN); g.fill();
    });
    if (showBoard) { var b = geo.board; plane(g, 12, 18, -SLAB); box(g, -b / 2, -b / 2, b, 12); g.fill(); }
    var s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    all.map(function (p) { var a = spot(p); return [a.x * s + a.y * c, p]; }).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (o, n, list) {
      if (!inFront(o[1].side)) drawProp(g, o[1], time);
      if (n === list.length - 1) {
        if (showBoard) board(function () { drawBoard(g); });
        list.forEach(function (q) { if (inFront(q[1].side)) drawProp(g, q[1], time); });
      }
    });
  }

  /* ---------- tiles in motion ---------- */
  function drop(i, v, fixed, wait) { tiles[i] = { v: v, fixed: fixed, act: 'fall', at: now() + wait, spin: (Math.random() - 0.5) * 2.4, lean: (Math.random() - 0.5) * 1.3 }; }
  function hop(i, high, wait) { var t = tiles[i]; if (t && !t.act) { t.act = 'hop'; t.at = now() + (wait || 0); t.high = high; } }
  function pose(t, time) {                                        // null when finished, false when not started
    var d = time - t.at, q;
    if (t.act === 'fall') {
      if (d < 0) return false;
      if (d < 560) { q = 1 - Math.pow(d / 560, 2); return { z: 460 * q, rx: t.lean * q, ry: -t.lean * q, rz: t.spin * q, a: Math.min(1, d / 120) }; }
      if (!t.hit) { t.hit = true; if (mode === 'game') fx('deal'); }
      if (d < 700) return { z: 7 * Math.sin((d - 560) / 140 * Math.PI), rx: 0, ry: 0, rz: 0 };
      return null;
    }
    if (t.act === 'hop') {
      var ms = 300 + t.high * 6;
      if (d < 0) return { z: 0, rx: 0, ry: 0, rz: 0 };
      if (d > ms) return null;
      q = d / ms;
      if (t.high < 50) return { z: t.high * 4 * q * (1 - q), rx: 0, ry: 0, rz: 0 };
      return { z: t.high * 4 * q * (1 - q), rx: 0.5 * Math.sin(q * TURN), ry: 0.4 * Math.sin(q * Math.PI), rz: TURN * ease(q) };
    }
    if (d < 0) return { z: 0, rx: 0, ry: 0, rz: 0 };              // off
    if (d > 460) return null;
    q = d / 460;
    return { z: 420 * q * q, rx: 0.5 * q, ry: 0.5 * q, rz: 0.8 * q, a: 1 - q * q };
  }
  function clear(step) {                                          // lift everything off, corner to corner
    var time = now();
    tiles.forEach(function (t, i) {
      if (!t) return;
      if (t.act !== 'fall' || t.at <= time) leaving.push({ i: i, t: { v: t.v, fixed: t.fixed, act: 'off', at: time + ((i / 9 | 0) + i % 9) * step * 1000 } });
      tiles[i] = null;
    });
    dirty = true;
  }

  /* ---------- the loop ---------- */
  function frame() {
    raf = 0;
    if (!on) return;
    var time = now(), dt = Math.min(40, time - prev) / 1000, list = [], done = null, i, t, p;
    prev = time;
    var moving = !!move || !!hand || physics(dt) || gone.length > 0 || props.some(function (p) { return p.act; });
    if (move) {
      var m = Math.min(1, (time - move.at) / move.ms), e = ease(m);
      Object.keys(move.to).forEach(function (k) { cam[k] = move.from[k] + (move.to[k] - move.from[k]) * e; });
      if (m === 1 && time >= move.until) { done = move.then; move = null; }
    }
    if (mode === 'menu' && !move) idle(time);
    for (i = 0; i < 81; i++) if ((t = tiles[i]) && t.act) {
      p = pose(t, time);
      if (p === null) { t.act = null; dirty = true; }
      else if (p) list.push([t, i, p, rest(t)]);
    }
    leaving = leaving.filter(function (l) { p = pose(l.t, time); if (p) list.push([l.t, l.i, p, rest(l.t)]); return p !== null; });
    if (dirty && !moving) { stillCtx.setTransform(1, 0, 0, 1, 0, 0); stillCtx.clearRect(0, 0, still.width, still.height); drawWorld(stillCtx, time); }
    if (dirty || moving || list.length || frame.busy) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (moving) drawWorld(ctx, time); else ctx.drawImage(still, 0, 0);
      if (list.length && showBoard) board(function () { drawLoose(list); });
    }
    gone = gone.filter(function (p) { return motion(p, time); });
    frame.busy = list.length > 0; dirty = moving;
    if (done) done();
    if (mode === 'menu' || dirty || frame.busy || move || done) wake();       // in a game nothing moves, so the loop stops
  }
  function drawLoose(list) {
    if (!faceUp()) return;
    font(ctx);
    ctx.save(); plane(ctx, 0, 0, 0); box(ctx, -geo.board / 2, -geo.board / 2, geo.board, 12); ctx.clip();   // shadows fall on the board only
    list.sort(function (a, b) { return a[2].z - b[2].z; });
    list.forEach(function (l) {
      if (l[2].z < 3) return;
      var q = place(l[1]), z = l[2].z, c = geo.cell * (1 + z / 900);
      ctx.globalAlpha = Math.max(0, 0.26 - z / 900);
      plane(ctx, q[0] + z * 0.16, q[1] + z * 0.22, 0); box(ctx, -c / 2, -c / 2, c, 6); ctx.fillStyle = '#000'; ctx.fill();
    });
    ctx.restore();
    list.forEach(function (l) { var q = place(l[1]), s = l[2]; drawTile(ctx, l[0], q[0], q[1], l[3] + s.z, s.rx, s.ry, s.rz, s.a); });
  }
  function wake() { if (on && ready && !raf && !document.hidden) raf = requestAnimationFrame(frame); }

  /* Spinning on after a flick, and the board turning itself face up again. */
  function physics(dt) {
    var busy = false;
    if (hand || move) return true;
    if (Math.abs(speed.yaw) > 0.02) { cam.yaw += speed.yaw * dt; speed.yaw *= Math.exp(-2.4 * dt); busy = true; } else speed.yaw = 0;
    if (cam.flip || speed.flip) {
      var goal = Math.round((cam.flip + speed.flip * 0.28) / TURN) * TURN;
      speed.flip += ((goal - cam.flip) * 60 - speed.flip * 9) * dt; cam.flip += speed.flip * dt; busy = true;
      var off = goal - cam.flip;
      if (Math.abs(off) < 0.09 && Math.abs(speed.flip) < 6) { cam.flip = 0; speed.flip = 0; slam(); }
    }
    return busy;
  }
  function slam() {                                               // the board lands: everything on and around it jumps
    fx('slam');
    tiles.forEach(function (t, i) { hop(i, 10 + Math.random() * 16, Math.random() * 50); });
    props.forEach(function (p) { bounce(p, 7 + Math.random() * 6, 30); });
  }
  function bounce(p, jump, wait) { if (p.act && p.act !== 'tap') return; p.act = 'tap'; p.at = now() + (wait || 0); p.jump = jump; }

  /* With nobody touching it, a made-up board fills with tiles, hops a few, empties and starts over.
     It never shows the paused puzzle, because the clock is not running here. */
  function idle(time) {
    if (time < next || cam.flip || hand) return;
    if (!demo) { if (calm && tiles.some(Boolean)) return; deal(false); return; }
    if (demo.order.length) { var k = demo.order.pop(); if (!tiles[k]) drop(k, demo.grid[k], demo.look[k], 0); next = time + 190; return; }
    if (calm) { next = time + 5000; return; }
    if (demo.hops-- > 0) { var full = []; tiles.forEach(function (t, i) { if (t) full.push(i); }); if (full.length) hop(full[Math.random() * full.length | 0], 100); next = time + 1300 + Math.random() * 900; return; }
    clear(0.05); demo = null; next = time + 1500;
  }
  function deal(fast) {
    var order = [], i, j, s, look = {}, grid = newGrid();
    for (i = 0; i < 81; i++) order.push(i);
    for (i = 80; i > 0; i--) { j = Math.random() * (i + 1) | 0; s = order[i]; order[i] = order[j]; order[j] = s; }
    order = order.slice(0, 34 + Math.random() * 14 | 0);
    order.forEach(function (k) { look[k] = Math.random() < 0.7; });
    demo = { grid: grid, order: order, look: look, hops: 7 };
    if (fast) {
      order.forEach(function (k) { if (calm) tiles[k] = { v: grid[k], fixed: look[k] }; else drop(k, grid[k], look[k], Math.random() * 1100); });
      demo.order = []; next = now() + 2600;
    }
  }

  /* ---------- touching the menu scene ---------- */
  function under(x, y) {                                          // what is at this point of the screen
    var hit = null, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    props.forEach(function (p) {
      var a = spot(p), o = point(a.x, a.y, -SLAB), k = cam.k * a.k, q = a.x * s + a.y * c;
      var r = Math.max(p.r * k, 16), top = o[1] - p.h * k * lean() - 6;
      if (Math.abs(x - o[0]) < r && y > top && y < o[1] + r * 0.7 && (!hit || q > hit.q)) hit = { prop: p, q: q };
    });
    if (cam.flip) return hit || { board: true };
    var u = flat(1, 0, 0), v = flat(0, 1, 0), dx = x - cam.x, dy = y - cam.y, det = u[0] * v[1] - u[1] * v[0];
    var wx = (dx * v[1] - dy * v[0]) / det, wy = (dy * u[0] - dx * u[1]) / det, half = geo.board / 2;
    if (Math.abs(wx) < half && Math.abs(wy) < half) {
      if (hit && inFront(hit.prop.side)) return hit;
      var at = 0, best = 1e9;
      for (var i = 0; i < 81; i++) { var p = place(i), d = Math.hypot(p[0] - wx, p[1] - wy); if (d < best) { best = d; at = i; } }
      return { board: true, cell: at };
    }
    return hit;
  }
  function tap(x, y) {
    var h = under(x, y);
    if (!h) return;
    if (h.prop) { bounce(h.prop, h.prop.flat ? 8 : 34); fx('boing', clamp(h.prop.h / 100, 0, 1)); }
    else if (h.cell != null && tiles[h.cell] && !tiles[h.cell].act) { hop(h.cell, 110); fx('pick', tiles[h.cell].v); setTimeout(function (v) { if (mode === 'menu' && on) fx('land', v); }, 960, tiles[h.cell].v); }
    else if (h.cell != null) {                                    // an empty hole sends a wave through the tiles
      tiles.forEach(function (t, i) { var d = Math.hypot((i / 9 | 0) - (h.cell / 9 | 0), i % 9 - h.cell % 9); hop(i, Math.max(6, 34 - d * 4), d * 55); });
      fx('wave');
    }
    wake();
  }
  function listen(node) {
    node.addEventListener('pointerdown', function (e) {
      if (hand || move || mode !== 'menu') return;
      var h = under(e.clientX, e.clientY);
      hand = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: now(), board: !!(h && h.board), way: '' };
      speed.yaw = 0;
      try { node.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      wake();
    });
    node.addEventListener('pointermove', function (e) {
      if (!hand || e.pointerId !== hand.id) return;
      var dx = e.clientX - hand.x, dy = e.clientY - hand.y, ax = Math.abs(e.clientX - hand.sx), ay = Math.abs(e.clientY - hand.sy), time = now(), dt = Math.max(8, time - hand.t) / 1000;
      if (!hand.way) { if (Math.max(ax, ay) < 9) return; hand.way = hand.board && ay > ax ? 'flip' : 'spin'; fx(hand.way === 'flip' ? 'flip' : 'open'); }
      if (hand.way === 'flip') { var f = dy * 0.0125; cam.flip += f; speed.flip = speed.flip * 0.5 + f / dt * 0.5; }
      else { var a = -dx / (radius() * cam.k); cam.yaw += a; speed.yaw = speed.yaw * 0.5 + a / dt * 0.5; cam.tilt = clamp(cam.tilt - dy * 0.004, 0.3, 1.22); }
      hand.x = e.clientX; hand.y = e.clientY; hand.t = time; wake();
    });
    var up = function (e) {
      if (!hand || e.pointerId !== hand.id) return;
      var h = hand; hand = null;
      if (now() - h.t > 90) speed.yaw = speed.flip = 0;           // held still before letting go: no flick
      speed.flip = clamp(speed.flip, -22, 22); speed.yaw = clamp(speed.yaw, -9, 9);
      if (!h.way && e.type === 'pointerup') tap(e.clientX, e.clientY);
      dirty = true; wake();
    };
    node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }

  /* ---------- camera ---------- */
  function menuView(r) {                                          // r: the free space on the menu
    var k = Math.min((r.width + 60) / (2 * radius()), r.height * 0.8 / (2 * radius() * Math.cos(TILT)));
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.53, k: k, yaw: YAW, tilt: TILT, n: 1, s: 1, e: 1, ground: 1, flip: 0 };
  }
  function topView(f) {                                           // f: board rectangle, and where the free strips above and below it end
    var r = f.board, fit = function (free) { var k = free / BAND; return k < 0.3 ? 0 : Math.min(1.1, k); };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: 1, yaw: 0, tilt: 0, n: fit(r.top - f.top), s: fit(f.bottom - r.bottom - 8), e: r.left < 70 ? 0 : 1, ground: 0, flip: 0 };
  }
  function set(v) { Object.keys(v).forEach(function (k) { cam[k] = v[k]; }); move = null; speed.yaw = speed.flip = 0; hand = null; dirty = true; }
  function swing(to, ms, wait, then) {
    cam.yaw = wrap(cam.yaw); cam.flip = wrap(cam.flip); speed.yaw = speed.flip = 0; hand = null;
    if (calm) { set(to); wake(); setTimeout(then || function () {}, 30); return; }
    var t = now(), from = {};
    Object.keys(to).forEach(function (k) { from[k] = cam[k]; });
    move = { from: from, to: to, at: t, ms: ms, until: t + wait, then: then };
    wake();
  }
  function load(puzzle, grid) { tiles = grid.map(function (v, i) { return v ? { v: v, fixed: !!puzzle[i] } : null; }); leaving = []; dirty = true; }

  root.Scene = {
    init: function (node, pad, makeGrid, quiet, sound) {
      canvas = node; ctx = node.getContext('2d'); still = document.createElement('canvas'); stillCtx = still.getContext('2d');
      newGrid = makeGrid; calm = quiet; fx = sound; tiles = new Array(81).fill(null);
      listen(pad);
      document.addEventListener('visibilitychange', wake);
      if (document.fonts) document.fonts.load('700 20px "Overpass Variable"').then(function () { dirty = true; wake(); });
    },
    size: function (b, cell) {
      geo.board = b; geo.cell = cell; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
      canvas.width = still.width = Math.round(W * dpr); canvas.height = still.height = Math.round(H * dpr);
      ready = true; dirty = true; wake();
    },
    colors: function (c) { col = c; dirty = true; wake(); },
    on: function (yes) { on = yes; canvas.hidden = !yes; if (yes) { dirty = true; prev = now(); wake(); } else hand = null; },
    /* Scenery for a difficulty. The old one shrinks away while the new one pops up. */
    theme: function (i, instant) {
      if (i === theme) return;
      theme = i;
      var time = now();
      gone = instant || calm ? [] : props; gone.forEach(function (p) { p.act = 'shrink'; p.at = time + Math.random() * 160; });
      props = root.Scenery.build(i);
      props.forEach(function (p) {
        p.parts = p.parts.map(function (s) { return s.band ? bands(s) : s; });
        if (!instant && !calm) { p.act = 'grow'; p.at = time + 260 + Math.random() * 520; }
      });
      dirty = true; wake();
    },
    /* Show the menu. from: the game view being left, with the board as it was. */
    menu: function (space, from, last) {
      var view = menuView(space); showBoard = true;
      if (mode === 'game' && from) {
        load(last.puzzle, last.grid); set(topView(from)); clear(0.008); demo = null; next = now() + 900;
        mode = 'menu'; swing(view, 760, 760); return;
      }
      var first = mode !== 'menu' || !demo; mode = 'menu';
      if (first) { set(view); tiles = new Array(81).fill(null); leaving = []; deal(true); }
      else { cam.x = view.x; cam.y = view.y; cam.k = view.k; cam.n = cam.s = cam.e = cam.ground = 1; dirty = true; }
      wake();
    },
    /* Swing down onto the real board, deal the puzzle, then call `then`. */
    play: function (view, game, then) {
      mode = 'game'; demo = null; showBoard = true;
      if (calm) load(game.puzzle, game.grid);
      else {
        clear(0.01);
        game.grid.forEach(function (v, i) { if (v) drop(i, v, !!game.puzzle[i], 230 + ((i / 9 | 0) + i % 9) * 24); });
      }
      swing(topView(view), 760, 1330, then);
    },
    /* The real board took over: keep only the scenery. */
    settle: function (view) { mode = 'game'; showBoard = false; tiles = new Array(81).fill(null); leaving = []; set(topView(view)); wake(); },
    look: function () { return { yaw: cam.yaw, flip: cam.flip, tilt: cam.tilt, busy: !!raf, tiles: tiles.map(function (t) { return t ? t.v : 0; }), at: props.map(function (p) { var a = spot(p); return point(a.x, a.y, -SLAB); }), act: props.map(function (p) { return p.act || ''; }) }; }
  };
})(this);
