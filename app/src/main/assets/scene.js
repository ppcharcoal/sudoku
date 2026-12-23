/* The 3D scene behind everything: the board on the menu, and the scenery around it on the menu and in a game.
   When a game starts the camera swings to top-down and lines up exactly with the real board.

   World units are CSS pixels of the real board, origin at its center, z up, ground at -SLAB.
   The projection is parallel, so every flat face is a plain 2D transform. */
(function (root) {
  'use strict';
  var YAW = -0.62, TILT = 0.92, TURN = Math.PI * 2;     // menu view, in radians
  var THICK = 5, SLAB = 16, DEPTH = 6;                  // tile, board and hole
  var LX = 0.42, LY = 0.34;                             // sunlight: how far a shadow reaches per unit of height, always from the same side of the world
  var BAND = 118;                                       // how far the scenery reaches out from the board
  var canvas, ctx, still, stillCtx, dpr = 1, W = 0, H = 0, fx = function () {}, newGrid = null, calm = false;
  var geo = { board: 0, cell: 0 }, col = {}, tiles = [], leaving = [], props = [], gone = [], theme = '', here = null, alive = true, boardOld = true, drawn = 0, timer = 0, waves = [];
  /* n, s, e: size of the scenery above, below and beside the board, to fit the free strips in a game.
     ground: 1 shows a round base, 0 lets the ground fill the screen. */
  var cam = { x: 0, y: 0, k: 1, yaw: YAW, tilt: TILT, n: 1, s: 1, e: 1, ground: 1 }, move = null;
  var on = false, dirty = true, raf = 0, prev = 0, mode = 'menu', next = 0, demo = null, showBoard = true, ready = false;
  var speed = 0, hand = null, bits = [], rings = [];

  function now() { return performance.now(); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function wrap(a) { return a - Math.round(a / TURN) * TURN; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- projection ---------- */
  function lean() { return Math.max(0.5, Math.sin(cam.tilt)); }   // a little of the sides stays visible from above, like on the real board
  function flat(x, y, z) {                                        // direction in the world to direction on screen
    var s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), p = x * c - y * s, q = x * s + y * c;
    return [p * cam.k, (q * Math.cos(cam.tilt) - z * lean()) * cam.k];
  }
  function point(x, y, z) { var p = flat(x, y, z); return [p[0] + cam.x, p[1] + cam.y]; }
  function plane(g, x, y, z, u, v) {                              // draw on the plane through a point, spanned by u and v
    var a = u ? flat(u[0], u[1], u[2]) : flat(1, 0, 0), b = v ? flat(v[0], v[1], v[2]) : flat(0, 1, 0), p = point(x, y, z);
    g.setTransform(a[0] * dpr, a[1] * dpr, b[0] * dpr, b[1] * dpr, p[0] * dpr, p[1] * dpr);
  }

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
    digit(g, t.v, t.fixed ? col.ink : col.accent, c);
    g.globalAlpha = 1;
  }
  /* Each number is drawn once into a small picture and reused, so it looks exactly the same whether the board is
     still, moving or bouncing. Text drawn straight onto a tilted canvas comes out a little different each way. */
  var digits = {};
  function digit(g, v, color, c) {
    var px = c * 0.64, k = Math.max(1, Math.ceil(cam.k * dpr * 2)), key = v + color + px.toFixed(1) + '/' + k, d = digits[key];
    if (!d) {
      if (Object.keys(digits).length > 400) digits = {};
      d = document.createElement('canvas'); d.width = Math.ceil(px * k); d.height = Math.ceil(px * 1.2 * k);
      var q = d.getContext('2d'); q.scale(k, k); q.font = '700 ' + px + 'px "Overpass Variable", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'alphabetic';
      q.fillStyle = color; q.fillText(v, px / 2, px * 0.6 + px * 0.35);
      digits[key] = d;
    }
    g.drawImage(d, -px / 2, -px * 0.6, px, px * 1.2);
  }
  function rest(t) { return t.fixed ? -THICK : -THICK + 3; }
  function font(g) { g.font = '700 ' + geo.cell * 0.64 + 'px "Overpass Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; }

  function drawBoard(g) {
    var b = geo.board, c = geo.cell, i, p;
    font(g);
    g.fillStyle = col.slabSide;
    for (i = 0; i <= SLAB; i += 2) { plane(g, 0, 0, i - SLAB); box(g, -b / 2, -b / 2, b, 12); g.fill(); }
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

  /* ---------- colors: everything takes a tint of the accent ---------- */
  function learn(hex) {
    var c = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16) / 255; }), a = Math.max.apply(0, c), b = Math.min.apply(0, c), d = a - b, h = 0;
    if (d > 0.02) h = a === c[0] ? (c[1] - c[2]) / d % 6 : a === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    col.rgb = c; col.hue = Math.round((h * 60 + 360) % 360); col.sat = d > 0.02 ? 1 : 0;
  }
  function paint(shade, f, unlit) {
    if (shade === 'lit') { if (unlit) shade = 0.22; else if (col.sat || col.dark) { shade = 'a+'; f = 1.12; } else { shade = 1; f = 1.05; } }
    if (typeof shade === 'string') {
      var g = f * (shade === 'a+' ? 1.02 : 1), w = shade === 'a+' ? 0.34 : 0.04;
      return 'rgb(' + col.rgb.map(function (c) { return Math.min(255, (c + (1 - c) * w) * g * 255) | 0; }).join() + ')';
    }
    var v = clamp((col.dark ? 0.09 + 0.4 * shade : 0.12 + 0.86 * shade) * f, 0.02, 1);
    return 'hsl(' + col.hue + ',' + (col.sat ? (col.dark ? 30 : v > 0.9 ? 55 : 34) : 0) + '%,' + (v * 100).toFixed(1) + '%)';
  }
  function groundColor(f) { return col.dark ? 'hsl(' + col.hue + ',' + (col.sat ? 26 : 0) + '%,' + (6 + 10 * here.base) * (f || 1) + '%)' : paint(here.base, f || 1); }

  /* ---------- scenery ---------- */
  function roadWay(side) { return geo.board / 2 + (side === 'n' ? 23 * cam.n : side === 's' ? 23 * cam.s : 23 * cam.e + 60 * (1 - cam.e)); }
  /* A loop round the board: a square with round corners, D from the middle. u: 0 to 1 round it. Gives x, y and heading. */
  function loopAt(z, off, u) {
    var x1 = z.x + off, n = z.n + off, b = z.s + off, r = Math.max(1, z.rc + off), arc = Math.PI / 2 * r;
    var L = [2 * (x1 - r), n + b - 2 * r, 2 * (x1 - r), n + b - 2 * r], s = (((u % 1) + 1) % 1) * (2 * (L[0] + L[1]) + 4 * arc), i = 0;
    while (i < 3 && s >= L[i] + arc) { s -= L[i] + arc; i++; }
    var cx = i === 0 || i === 1 ? x1 - r : r - x1, cy = i === 0 || i === 3 ? r - n : b - r, a = i * Math.PI / 2, c = Math.cos(a), d = Math.sin(a);
    var t = Math.max(0, s - L[i]) / r, back = Math.min(0, s - L[i]), px = back + r * Math.sin(t), py = -r * Math.cos(t);   // round the corner this side ends in
    return [cx + px * c - py * d, cy + px * d + py * c, a + t];
  }
  /* In a game the space above and below the board is narrow, so a lane moves in as far as the houses do and never
     through them. Down the sides it runs just out of view. Flying things keep an even distance all round. */
  function loopSize(d, rc, air) {
    var k = clamp(Math.min(cam.n, cam.s, cam.e), 0.35, 1), h = geo.board / 2;
    if (air) return { x: h + d * k, n: h + d * k, s: h + d * k, rc: Math.max(1, rc * k), kn: k, ks: k };
    return { x: h + d * cam.e + 60 * (1 - cam.e), n: h + d * cam.n, s: h + d * cam.s, rc: Math.max(1, rc * Math.min(cam.n, cam.s, 1)), kn: cam.n, ks: cam.s };
  }
  function spotLoop(p, time) {
    var o = p.loop, z = loopSize(o.d, o.rc, o.air), t = alive ? (time || 0) / 1000 : 0, P = 4 * z.x + 2 * (z.n + z.s) - 8 * z.rc + TURN * z.rc;
    var size = function (y) { return z.kn + (z.ks - z.kn) * clamp((y + z.n) / (z.n + z.s), 0, 1); };
    var u = o.at + t * o.v / P, q = loopAt(z, 0, u);
    if (o.gap) q = loopAt(z, 0, u - o.gap * size(q[1]) * (o.v < 0 ? -1 : 1) / P);   // the ones behind keep close, however small they are drawn
    var k = size(q[1]);
    p.turn = q[2] + (o.v < 0 ? Math.PI : 0);
    p.side = Math.abs(q[1]) >= Math.abs(q[0]) ? (q[1] < 0 ? 'n' : 's') : (q[0] > 0 ? 'e' : 'w');
    var up = o.up ? o.up + 3 * Math.sin(t * 1.1 + p.phase) : 0;
    if (p.trot && alive) up += p.trot * Math.abs(Math.sin(t * 9 + p.phase));
    if (p.float && alive) up += 1.5 * p.float * Math.sin(t * 1.5 + p.phase);
    return { x: q[0], y: q[1], k: k * (o.up ? 1.25 : 1.45), up: up };
  }
  function spot(p, time) {                                        // where a thing stands, its size, and how high it floats
    if (p.loop) return spotLoop(p, time);
    var half = geo.board / 2, k = p.side === 'n' ? cam.n : p.side === 's' ? cam.s : cam.e, road = p.place.kind === 'road', t = (time || 0) / 1000;
    var near = 12 + p.r + (road && !p.drive ? 24 : 0), tall = (p.h + (p.hover || 0)) * 0.5;
    var a = p.side === 's' ? Math.max(near, 12 + p.r * 0.6 + (p.flat ? 0 : tall)) : near, b = p.side === 's' ? BAND - p.r : BAND - p.r - tall;
    var along = p.along, size = 1, up = 0;
    if (alive && time) {
      if (p.drive && road) { along = (p.along + 1.2 + t * p.drive / 200) % 2.4 - 1.2; size = clamp((1.2 - Math.abs(along)) * 7, 0, 1); }
      else if (p.drive || p.drift) along += 0.07 * Math.sin(t * 0.45 + p.phase);
      if (p.hover) up = 5 * Math.sin(t * 0.9 + p.phase);
      if (p.float) up = 1.5 * p.float * Math.sin(t * 1.5 + p.phase);
      if (p.hops && (t + p.phase * 3) % 6 < 1.1) up = 5 * Math.abs(Math.sin((t + p.phase * 3) % 6 / 1.1 * Math.PI * 2));
    }
    var d = half + k * (p.drive && road ? 23 : a + p.off * Math.max(0, b - a)), l = along * half;
    return { x: p.side === 'e' ? d : p.side === 'w' ? -d : l, y: p.side === 'n' ? -d : p.side === 's' ? d : l, k: k * size, up: up + (p.hover || 0) };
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
  /* Works out where every corner of a thing is right now, for both its picture and its shadow. */
  function solve(p, time) {
    var m = motion(p, time), at = spot(p, time), k = m ? at.k * m.k : 0;
    p.now = null;
    if (p.far || (p.loop && p.loop.near)) k *= clamp(cam.ground * 1.6 - 0.3, 0, 1);
    if (k <= 0.02) return;
    var seen = point(at.x, at.y, -SLAB);
    if (seen[0] < -110 || seen[0] > W + 110 || seen[1] < -150 || seen[1] > H + 110) return;
    var r = p.react, hit = since(p, time, 6), shake = r.gust && hit >= 0 ? 1 + 6 * Math.exp(-1.6 * hit) : 1, burn = r.flare && hit >= 0 ? 1 + 1.3 * Math.exp(-1.3 * hit) : 1, bright = r.lights && hit >= 0 && hit < 2.6, turns = r.rush ? wound(p, time) : 0;
    if (r.rise && hit >= 0 && hit < 2.6) at.up += r.rise * Math.sin(hit / 2.6 * Math.PI);
    if (r.launch && hit >= 0 && hit < 4.6) at.up += hit < 0.6 ? Math.sin(hit * 70) : hit < 2.4 ? 260 * Math.pow(hit - 0.6, 2) : 846 * Math.pow((4.6 - hit) / 2.2, 2);
    var t = time / 1000 + p.phase, ct = Math.cos(p.turn), st = Math.sin(p.turn), wide = k * (3 - m.sq) / 2, base = -SLAB + (m.up + at.up) * at.k;
    function world(v) { return [at.x + wide * (v[0] * ct - v[1] * st), at.y + wide * (v[0] * st + v[1] * ct), base + k * m.sq * v[2]]; }
    function live(s) {                                            // this part's own movement
      if (!alive && hit < 0) return null;
      if (s.sway) { var w = Math.min(0.32, s.sway * 0.045 * shake) * (shake > 1.2 ? Math.sin(t * 13) : Math.sin(t * 1.5) + 0.5 * Math.sin(t * 2.7 + 1)); return function (v) { return [v[0] + w * v[2], v[1] + w * 0.4 * v[2], v[2]]; }; }
      if (s.spin || s.swing) { var a = s.spin ? t * s.spin + turns : Math.sin(t * 0.35 + turns) * 1.1 * s.swing * 2, c = Math.cos(a), n = Math.sin(a); return function (v) { return [v[0] * c - v[1] * n, v[0] * n + v[1] * c, v[2]]; }; }
      if (s.wheel) { var b = t * s.wheel + turns, wc = Math.cos(b), ws = Math.sin(b), o = s.c; return function (v) { var x = v[0] - o[0], z = v[2] - o[2]; return [o[0] + x * wc - z * ws, v[1], o[2] + x * ws + z * wc]; }; }
      if (s.flick) { var f = burn * (1 + 0.2 * Math.sin(t * 11 * s.flick) + 0.12 * Math.sin(t * 17.3)), x = 0.05 * Math.sin(t * 7 * s.flick); return function (v) { var z = v[2] - s.c[2]; return [v[0] + x * z, v[1], s.c[2] + z * f]; }; }
      if (s.breathe) { var g = 1 + s.breathe * Math.sin(t * 1.8); return function (v) { return [v[0] * g, v[1] * g, v[2] * g]; }; }
      if (s.nod) { var h = 0.9 * Math.sin(t * 0.8) * s.nod; return function (v) { return [v[0] + h, v[1], v[2] + 0.4 * Math.sin(t * 1.6)]; }; }
      if (s.wag) { var q = Math.sin(t * 2.1) * 9 * s.wag * s.wag; return function (v) { return [v[0] + q, v[1], v[2]]; }; }
      if (s.run) { var lg = Math.sin(t * 9 + s.ph) * 1.6; return function (v) { return [v[0] + lg * (1 - v[2] / s.run), v[1], v[2]]; }; }
      if (s.flap) { var fl = Math.sin(t * 11 * s.flap); return function (v) { return [v[0], v[1], v[2] + Math.abs(v[1]) * 0.75 * fl]; }; }
      if (s.waddle) { var y = Math.sin(t * 4.5) * 0.07; return function (v) { return [v[0] + y * v[2], v[1], v[2]]; }; }
      return null;
    }
    var view = [lean() * Math.sin(cam.yaw), lean() * Math.cos(cam.yaw), Math.cos(cam.tilt)], list = [];
    p.parts.forEach(function (s, n) {
      var move = live(s), o;
      if (s.puff) {                                               // three puffs of smoke on their way up
        if (!alive) return;
        for (var i = 0; i < 3; i++) { var u = (t * 0.28 + i / 3) % 1, q = s.puff; o = world([q[0] + u * 14, q[1], q[2] + u * q[4]]); list.push({ ball: q[3] * (0.6 + u) * k * burn, at: o, s: s.s, a: 0.75 * (1 - u), d: o[0] * view[0] + o[1] * view[1] + o[2] * view[2] }); }
        return;
      }
      if (s.face) {                                               // a detail on a surface: drawn only where that surface faces the viewer
        if (s.on) { var c0 = world(s.on), c1 = world(s.at || s.v[0]), dx = c1[0] - c0[0], dy = c1[1] - c0[1], dz = c1[2] - c0[2], dl = Math.hypot(dx, dy, dz) || 1; if ((dx * view[0] + dy * view[1] + dz * view[2]) / dl <= 0.42) return; }
        else if (-st * view[0] + ct * view[1] <= 0.3) return;
      }
      var off = s.blink && alive && !bright && (t * 1.0 + n) % s.blink / s.blink > (s.blink > 4 ? 0.8 : 0.5);
      if (s.ball) { o = world(move ? move(s.at) : s.at); list.push({ ball: s.ball * k, at: o, s: s.s, off: off, quiet: s.face, d: o[0] * view[0] + o[1] * view[1] + o[2] * view[2] + (s.face ? 9 * k : 0) }); return; }
      if (s.win) {
        o = world(s.at);
        s.win.forEach(function (w, j) {
          var nx = w.n[0] * ct - w.n[1] * st, ny = w.n[0] * st + w.n[1] * ct;
          if (nx * view[0] + ny * view[1] <= 0.02) return;
          list.push({ win: w.cells.map(function (c) { return c.map(world); }), seed: j * 31 + p.phase * 7, t: t, bright: bright, d: o[0] * view[0] + o[1] * view[1] + o[2] * view[2] + 4 * k });
        });
        return;
      }
      var v = s.v.map(function (c) { return world(move ? move(c) : c); }), mid = [0, 0, 0];
      v.forEach(function (q) { mid[0] += q[0] / v.length; mid[1] += q[1] / v.length; mid[2] += q[2] / v.length; });
      list.push({ v: v, f: s.f, s: s.s, mid: mid, both: s.both, off: off, quiet: s.s === 'lit' || s.face, d: mid[0] * view[0] + mid[1] * view[1] + mid[2] * view[2] + (s.face ? 9 * k : 0) });
    });
    p.now = list.sort(function (a, b) { return a.d - b.d; });
    p.view = view; p.deep = at.x * Math.sin(cam.yaw) + at.y * Math.cos(cam.yaw);
  }
  function drawProp(g, p) {
    if (!p.now) return;
    var view = p.view;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    function path(q) { for (var i = 0; i < q.length; i++) { var t = point(q[i][0], q[i][1], q[i][2]); if (i) g.lineTo(t[0], t[1]); else g.moveTo(t[0], t[1]); } g.closePath(); }
    p.now.forEach(function (s) {
      if (s.ball) {
        var c = point(s.at[0], s.at[1], s.at[2]), r = s.ball * cam.k;
        if (s.a != null) g.globalAlpha = s.a;
        g.beginPath(); g.arc(c[0], c[1], r, 0, TURN); g.fillStyle = paint(s.s, 0.8, s.off); g.fill();
        if (r > 2) { var lx = flat(-LX, -LY, 0.6), l = Math.hypot(lx[0], lx[1]) || 1; g.beginPath(); g.arc(c[0] + lx[0] / l * r * 0.2, c[1] + lx[1] / l * r * 0.2, r * 0.79, 0, TURN); g.fillStyle = paint(s.s, 1.04, s.off); g.fill(); }
        g.globalAlpha = 1;
        return;
      }
      if (s.win) {
        [0, 1].forEach(function (lit) {
          g.beginPath();
          s.win.forEach(function (c, i) { var x = Math.sin((s.seed + i * 12.9 + Math.floor(s.t / 5 + (i * 0.37 + s.seed) % 1) * 78.2)) * 43758.5; if ((s.bright || x - Math.floor(x) < 0.42) === !!lit) path(c); });
          g.fillStyle = paint('lit', 1, !lit); g.fill();
        });
        return;
      }
      s.f.forEach(function (f) {
        var a = s.v[f[0]], b = s.v[f[1]], c = s.v[f[2]];
        var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
        var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1, see;
        if (s.both) { if (nx * view[0] + ny * view[1] + nz * view[2] < 0) l = -l; }
        else if (nx * (a[0] - s.mid[0]) + ny * (a[1] - s.mid[1]) + nz * (a[2] - s.mid[2]) < 0) l = -l;
        nx /= l; ny /= l; nz /= l;
        see = nx * view[0] + ny * view[1] + nz * view[2];
        if (see <= 0.001) return;
        g.beginPath(); path(f.map(function (j) { return s.v[j]; }));
        g.fillStyle = paint(s.s, 0.82 + nz * 0.2 - nx * 0.15 - ny * 0.1, s.off); g.fill();
      });
    });
  }

  /* ---------- shadows: the real outline of each solid, thrown along the light onto a flat surface ---------- */
  function hull(q) {
    q.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function half(list) { var o = []; list.forEach(function (p) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(p); }); o.pop(); return o; }
    return half(q).concat(half(q.slice().reverse()));
  }
  function cast(g, pts, z) {                                      // add one outline to the current path, on the surface at height z
    var h = hull(pts.map(function (v) { var up = v[2] - z; return [v[0] + LX * up, v[1] + LY * up]; }));
    h.forEach(function (q, i) { var t = point(q[0], q[1], z); if (i) g.lineTo(t[0], t[1]); else g.moveTo(t[0], t[1]); });
    g.closePath();
  }
  function castProp(g, p, z) {
    if (p.now && !p.flat) p.now.forEach(function (s) {
      if (s.win || s.quiet || s.a != null) return;
      if (s.ball) {
        var q = [], l = Math.hypot(LX, LY), far = Math.sqrt(1 + l * l), up = s.at[2] - z;
        for (var i = 0; i < 14; i++) { var a = i / 14 * TURN, x = Math.cos(a) * s.ball * far, y = Math.sin(a) * s.ball; q.push([s.at[0] + LX * up + (x * LX - y * LY) / l, s.at[1] + LY * up + (x * LY + y * LX) / l, z]); }
        cast(g, q, z);
      } else cast(g, s.v, z);
    });
  }
  function boardCorners() {
    var b = geo.board / 2, o = [];
    [[-b, -b + 8], [-b + 8, -b], [b - 8, -b], [b, -b + 8], [b, b - 8], [b - 8, b], [-b + 8, b], [-b, b - 8]].forEach(function (e) { o.push([e[0], e[1], 0], [e[0], e[1], -SLAB]); });
    return o;
  }

  function inFront(side) {                                        // is this side of the board nearer to the viewer?
    var s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    return (side === 'n' ? -c : side === 's' ? c : side === 'e' ? s : -s) > 0;
  }
  function radius() { return geo.board * 0.707 + 78; }
  function sea() {                                                // where the waves are: always the same spots, never under the board
    var seed = 7, far = geo.board / 2 + BAND, list = [];
    function roll() { seed = seed * 16807 % 2147483647; return seed / 2147483647 * 2 - 1; }
    while (list.length < 64) { var x = roll() * far, y = roll() * far; if (Math.abs(x) > geo.board / 2 + 12 || Math.abs(y) > geo.board / 2 + 12) list.push([x, y]); }
    return list;
  }
  /* ---------- the ground: a texture that fills the view and turns with the camera ---------- */
  var textures = {};
  function shadeOf(delta, f) {                                    // the place's own ground shade, moved by delta
    var b = clamp(here.base + delta * (col.dark ? 2.6 : 1), 0, 1);
    if (col.dark) return 'hsl(' + col.hue + ',' + (col.sat ? 24 : 0) + '%,' + clamp((6 + 11 * b) * (f || 1), 1, 40).toFixed(1) + '%)';
    return paint(b, f || 1);
  }
  var TEX = {                                                     // each draws one 192 px tile, which covers 96 units of ground
    grass: function (g, R, mark) { fill(g, shadeOf(0)); for (var i = 0; i < 70; i++) mark(R() * 192, R() * 192, function (x, y) { g.strokeStyle = shadeOf(R() < 0.6 ? -0.055 : 0.05); g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 2.5, y - 4.5); g.lineTo(x, y); g.lineTo(x + 2.5, y - 4.5); g.stroke(); }); dots(g, R, mark, 4, 2.2, shadeOf(0.12), 1); },
    meadow: function (g, R, mark) { fill(g, shadeOf(-0.08)); for (var i = 0; i < 110; i++) mark(R() * 192, R() * 192, function (x, y) { g.strokeStyle = shadeOf(R() < 0.6 ? -0.16 : -0.02); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 * (R() - 0.5), y - 5); g.stroke(); }); dots(g, R, mark, 8, 1.8, shadeOf(-0.14), 1); },
    field: function (g, R, mark) { fill(g, shadeOf(-0.03)); for (var y = 0; y < 192; y += 24) { g.fillStyle = shadeOf(-0.12); g.fillRect(0, y, 192, 10); for (var x = 4; x < 192; x += 8) { g.fillStyle = shadeOf(0.06); g.beginPath(); g.arc(x + (y / 24 % 2) * 4, y + 5, 2.4, 0, TURN); g.fill(); } } },
    path: function (g, R, mark) { fill(g, shadeOf(0.07)); dots(g, R, mark, 26, 3, shadeOf(0.03), 1); dots(g, R, mark, 18, 2.4, shadeOf(0.12), 1); },
    cobble: function (g, R) { fill(g, shadeOf(-0.09)); for (var y = 0; y < 192; y += 24) for (var x = 0; x < 216; x += 24) { var o = (y / 24 % 2) * 12; g.fillStyle = shadeOf(-0.03 + R() * 0.045); box(g, x - o + 1.5, y + 1.5, 21, 4); g.fill(); } },
    plank: function (g, R) { fill(g, shadeOf(-0.2)); for (var y = 0; y < 192; y += 16) { var cut = R() * 192; [cut - 192, cut].forEach(function (x0) { g.fillStyle = shadeOf(-0.05 + R() * 0.07); g.fillRect(x0 + 1, y + 1, 190, 14); }); g.fillStyle = shadeOf(-0.22); g.fillRect(cut, y, 2, 16); g.fillStyle = shadeOf(0.04); g.fillRect(0, y + 1, 192, 1.5); } },
    water: function (g, R, mark) { fill(g, shadeOf(-0.06)); for (var i = 0; i < 70; i++) mark(R() * 192, R() * 192, function (x, y) { g.strokeStyle = i % 3 ? shadeOf(0.1) : shadeOf(-0.14); g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 7, y); g.quadraticCurveTo(x - 3.5, y - 3, x, y); g.quadraticCurveTo(x + 3.5, y + 3, x + 7, y); g.stroke(); }); },
    steel: function (g, R) { fill(g, shadeOf(-0.12)); g.strokeStyle = shadeOf(-0.24); g.lineWidth = 2; for (var i = 0; i <= 192; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 192); g.stroke(); } g.strokeStyle = shadeOf(-0.02); g.lineWidth = 1; for (i = 0; i <= 192; i += 48) { g.beginPath(); g.moveTo(0, i); g.lineTo(192, i); g.stroke(); } },
    asphalt: function (g, R, mark) { fill(g, shadeOf(-0.26)); dots(g, R, mark, 40, 1.6, shadeOf(-0.3), 1); cracks(g, R, shadeOf(-0.32), 2); },
    rock: function (g, R, mark) { fill(g, shadeOf(-0.04)); dots(g, R, mark, 70, 3.5, shadeOf(-0.12), 1); dots(g, R, mark, 70, 2.6, shadeOf(0.06), 1); cracks(g, R, shadeOf(-0.18), 9); },
    sand: function (g, R, mark) { fill(g, shadeOf(0.02)); g.strokeStyle = shadeOf(-0.06); g.lineWidth = 1.6; for (var y = 6; y < 192; y += 16) { g.beginPath(); for (var x = 0; x <= 192; x += 8) g.lineTo(x, y + Math.sin(x / 192 * TURN * 3 + y) * 3); g.stroke(); } dots(g, R, mark, 24, 1.5, shadeOf(-0.07), 1); },
    snow: function (g, R, mark) { fill(g, shadeOf(0.05)); for (var i = 0; i < 14; i++) mark(R() * 192, R() * 192, function (x, y) { g.fillStyle = shadeOf(-0.04); g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x, y, 22, 7, 0, 0, TURN); g.fill(); g.globalAlpha = 1; }); dots(g, R, mark, 60, 1.2, '#ffffff', 0.9); },
    moon: function (g, R, mark) { fill(g, shadeOf(0)); for (var i = 0; i < 20; i++) { var r = 3 + R() * 11; mark(R() * 192, R() * 192, function (x, y) { g.fillStyle = shadeOf(-0.09); g.beginPath(); g.arc(x, y, r, 0, TURN); g.fill(); g.strokeStyle = shadeOf(0.07); g.lineWidth = 1.6; g.beginPath(); g.arc(x + 0.8, y + 0.8, r, 0.2, 2.9); g.stroke(); }); } dots(g, R, mark, 24, 1.5, shadeOf(-0.1), 1); },
    cloud: function (g, R, mark) { fill(g, shadeOf(-0.07)); for (var i = 0; i < 16; i++) mark(R() * 192, R() * 192, function (x, y) { g.fillStyle = shadeOf(0.1); g.globalAlpha = 0.85; [[0, 0, 12], [11, 3, 9], [-10, 3, 8], [4, -6, 8]].forEach(function (b) { g.beginPath(); g.arc(x + b[0], y + b[1], b[2], 0, TURN); g.fill(); }); g.globalAlpha = 1; }); },
    lava: function (g, R, mark) {                                // molten rock: hot swirls under the moving crust
      fill(g, '#ff8c1e');
      for (var i = 0; i < 26; i++) mark(R() * 192, R() * 192, function (x, y) {
        var r = 8 + R() * 18, s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, i % 3 ? 'rgba(255,236,120,.85)' : 'rgba(220,60,10,.7)'); s.addColorStop(1, 'rgba(255,170,40,0)');
        g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, TURN); g.fill();
      });
    },
    crust: function (g, R, mark) {                               // dark cooled plates with glowing seams, on a clear tile
      for (var i = 0; i < 15; i++) {
        var cx = R() * 192, cy = R() * 192, n = 7 + (R() * 3 | 0), r = 7 + R() * R() * 26, pts = [];
        for (var k = 0; k < n; k++) { var a = k / n * TURN + R() * 0.5, q = r * (0.7 + R() * 0.45); pts.push([Math.cos(a) * q, Math.sin(a) * q]); }
        mark(cx, cy, function (x, y) {
          g.beginPath(); pts.forEach(function (p, k) { if (k) g.lineTo(x + p[0], y + p[1]); else g.moveTo(x + p[0], y + p[1]); }); g.closePath();
          g.fillStyle = col.dark ? '#1c0d08' : '#3a1a10'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,140,40,.55)'; g.stroke();
          g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.3, 0, TURN); g.fillStyle = col.dark ? 'rgba(80,40,30,.5)' : 'rgba(110,55,35,.55)'; g.fill();
        });
      }
    },
    zen: function (g, R) { fill(g, shadeOf(0.04)); g.strokeStyle = shadeOf(-0.07); g.lineWidth = 1.5; for (var y = 3; y < 192; y += 8) { g.beginPath(); for (var x = 0; x <= 192; x += 6) g.lineTo(x, y + Math.sin(x / 192 * TURN * 2) * 2); g.stroke(); } },
    checker: function (g) { for (var y = 0; y < 192; y += 24) for (var x = 0; x < 192; x += 24) { g.fillStyle = (x + y) / 24 % 2 ? shadeOf(0.06) : paint('a', col.dark ? 0.7 : 1.05); g.fillRect(x, y, 24, 24); } }
  };
  function fill(g, c) { g.fillStyle = c; g.fillRect(0, 0, 192, 192); }
  function dots(g, R, mark, n, r, c, a) { g.fillStyle = c; g.globalAlpha = a; for (var i = 0; i < n; i++) { var s = r * (0.6 + R() * 0.8); mark(R() * 192, R() * 192, function (x, y) { g.beginPath(); g.arc(x, y, s, 0, TURN); g.fill(); }); } g.globalAlpha = 1; }
  function cracks(g, R, c, n) { g.strokeStyle = c; g.lineWidth = 2; g.lineJoin = 'round'; for (var i = 0; i < n; i++) { var x = R() * 192, y = R() * 192, a = R() * TURN; g.beginPath(); g.moveTo(x, y); for (var k = 0; k < 6; k++) { a += (R() - 0.5) * 1.4; x = clamp(x + Math.cos(a) * 12, 2, 190); y = clamp(y + Math.sin(a) * 12, 2, 190); g.lineTo(x, y); } g.stroke(); } }
  function texture(kind) {
    var key = kind + here.base + col.hue + col.dark + col.sat + col.accent;
    if (textures[key]) return textures[key];
    var c = document.createElement('canvas'), g = c.getContext('2d'), seed = kind.length * 977 + 13;
    c.width = c.height = 192;
    var R = function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
    var mark = function (x, y, draw) {                            // draws near the edges twice, so the tiles join without a seam
      for (var dx = -192; dx <= 192; dx += 192) for (var dy = -192; dy <= 192; dy += 192) if (x + dx > -30 && x + dx < 222 && y + dy > -30 && y + dy < 222) draw(x + dx, y + dy);
    };
    (TEX[kind] || TEX.grass)(g, R, mark);
    return (textures[key] = c);
  }
  var SCALE = { crust: 1.15, lavaHot: 0.8, cloud: 0.9, snow: 0.8, moon: 0.75, water: 0.7 }, TURNED = { grass: 0.4, meadow: 0.4, snow: 0.35, moon: 0.5, rock: 0.45, path: 0.3 };   // so their repeats never line up with the board
  function lay(g, kind, t, dx, dy) {                              // the current path, filled with a texture that lies on the ground
    if (kind === 'lava') { lay(g, 'lavaHot', t, -t * 3, t * 1.5); lay(g, 'crust', t, t * 5, t * 2.5); return; }   // lava flows: two layers drifting apart
    var p = g.createPattern(texture(kind === 'lavaHot' ? 'lava' : kind), 'repeat');
    if (p.setTransform && window.DOMMatrix) {
      var z = SCALE[kind] || 0.5, a = TURNED[kind] || 0, c = Math.cos(a) * z, d = Math.sin(a) * z;
      p.setTransform(new DOMMatrix([c, d, -d, c, (dx || 0) % (192 * z), (dy || 0) % (192 * z)]));
    }
    g.fillStyle = p; g.fill('evenodd');
  }
  function bandPath(g, from, to) {
    var h = geo.board / 2, k = cam.ground > 0.5 ? 1 : clamp(Math.max(cam.n, cam.s), 0.35, 1), a = h + from * k, b = h + to * k;
    g.beginPath(); trace(g, -b, -b, b * 2, 12 + to * k * 0.5);
    if (from > 0) trace(g, -a, -a, a * 2, 12 + from * k * 0.5);
  }
  /* Broad, soft-cornered fields of a lighter and a darker shade, like land on a map. They give the ground shape without noise. */
  function patches(g, faint) {
    var seed = 7 + theme.length + here.name.length * 131, R = function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; }, h = geo.board / 2;
    for (var i = 0; i < 26; i++) {
      var a = i * 2.4 + R(), d = h * (1.1 + 0.2 * i * (0.7 + 0.5 * R())), x = Math.cos(a) * d, y = Math.sin(a) * d, r = 50 + R() * 90, n = 7, pt = [];
      for (var k = 0; k < n; k++) { var b = k / n * TURN, q = r * (0.7 + R() * 0.6); pt.push([x + Math.cos(b) * q * 1.3, y + Math.sin(b) * q]); }
      g.beginPath();
      for (k = 0; k < n; k++) { var p = pt[k], w = pt[(k + 1) % n], mx = (p[0] + w[0]) / 2, my = (p[1] + w[1]) / 2; if (k) g.quadraticCurveTo(p[0], p[1], mx, my); else { var l = pt[n - 1]; g.moveTo((l[0] + p[0]) / 2, (l[1] + p[1]) / 2); g.quadraticCurveTo(p[0], p[1], mx, my); } }
      g.closePath(); g.fillStyle = col.dark ? (i % 2 ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.16)') : i % 2 ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.028)'; g.fill();
    }
    g.globalAlpha = faint;
  }
  function drawGround(g, time) {
    var t = alive ? time / 1000 : 0, faint = 1 - (1 - cam.ground) * 0.55;  // in a game the texture is calmer, so the controls stay easy to read
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = here.ground === 'lava' ? (col.dark ? '#2b130b' : '#ffdcae') : shadeOf(here.ground === 'water' ? -0.06 : 0); g.fillRect(0, 0, W, H);
    if (here.kind === 'sky') {                                    // the board floats: open sky, with clouds drifting far below
      var sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, shadeOf(0.1)); sky.addColorStop(1, shadeOf(-0.12));
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      [[-SLAB - 420, 0.22, 2], [-SLAB - 240, 0.34, 4]].forEach(function (c) {
        plane(g, 0, 0, c[0]); g.globalAlpha = c[1] * faint; g.beginPath(); g.rect(-4000, -4000, 8000, 8000); lay(g, 'cloud', t, t * c[2], t * c[2] * 0.4);
      });
      g.globalAlpha = 1;
      return;
    }
    plane(g, 0, 0, -SLAB); g.globalAlpha = faint; g.beginPath(); g.rect(-4000, -4000, 8000, 8000); lay(g, here.ground, t);
    if (!/lava|water|steel|checker|zen/.test(here.ground)) patches(g, faint);
    here.zones.forEach(function (z) {
      plane(g, 0, 0, -SLAB); bandPath(g, z[0], z[1]); lay(g, z[2], t);
      g.lineWidth = 2; g.strokeStyle = shadeOf(-0.2); g.stroke();
    });
    g.globalAlpha = 1;
    (here.tracks || []).forEach(function (tr) {                   // rails or a dirt way for the things that go round
      var z = loopSize(tr.d, tr.rc), lk = Math.min(z.kn, z.ks);
      if (lk < 0.05) return;
      function ring(off) { g.beginPath(); for (var i = 0; i <= 160; i++) { var q = loopAt(z, off, i / 160); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); } g.closePath(); }
      plane(g, 0, 0, -SLAB); g.lineJoin = 'round';
      if (tr.rail) {
        ring(0); g.lineWidth = 15 * lk; g.strokeStyle = shadeOf(-0.1); g.stroke();
        g.setLineDash([2.6 * lk, 3.8 * lk]); g.lineWidth = 12 * lk; g.strokeStyle = col.dark ? shadeOf(0.12) : shadeOf(-0.32); g.stroke(); g.setLineDash([]);
        [-3.6, 3.6].forEach(function (o) { ring(o * lk); g.lineWidth = 1.5; g.strokeStyle = paint(col.dark ? 0.75 : 0.25, 1); g.stroke(); });
      } else {
        ring(0); g.lineWidth = 17 * lk; g.strokeStyle = shadeOf(-0.14); g.stroke(); g.lineWidth = 13 * lk; g.strokeStyle = shadeOf(0.08); g.stroke();
        g.setLineDash([1.4, 5]); g.lineWidth = 7 * lk; g.strokeStyle = shadeOf(-0.04); g.stroke(); g.setLineDash([]);
      }
    });
    if (here.kind === 'road') {
      var e = roadWay('e'), n = roadWay('n'), s = roadWay('s');
      plane(g, 0, 0, -SLAB); g.lineJoin = 'round';
      g.beginPath(); g.rect(-e, -n, e * 2, n + s); g.lineWidth = 22 * Math.max(0.4, Math.min(cam.n, cam.s, 1)); g.strokeStyle = shadeOf(-0.3); g.stroke();
      g.setLineDash([9, 8]); g.lineWidth = 1.6; g.strokeStyle = paint(col.dark ? 0.8 : 1, 1); g.stroke(); g.setLineDash([]);
    }
  }
  /* The ground only changes when the camera moves, so while it is still it is drawn once and reused. */
  var groundCanvas = null, groundKey = '', groundReady = false, shadeNode = null, shadeKey = '';
  function flows() { return alive && here && (here.ground === 'lava' || here.kind === 'sky' || here.zones.some(function (z) { return z[2] === 'lava'; })); }
  function groundLayer(g, time) {
    if (g !== ctx) { drawGround(g, time); return; }               // small previews draw it directly
    var key = [cam.x, cam.y, cam.k, cam.yaw, cam.tilt, cam.n, cam.s, cam.e, cam.ground, W, H, dpr, theme, col.accent, col.dark, flows() ? Math.floor(time / 110) : 0].join();
    if (key !== groundKey) { groundKey = key; groundReady = false; drawGround(g, time); return; }
    if (!groundReady) {
      groundCanvas = groundCanvas || document.createElement('canvas');
      groundCanvas.width = canvas.width; groundCanvas.height = canvas.height;
      drawGround(groundCanvas.getContext('2d'), time); groundReady = true;
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(groundCanvas, 0, 0);
  }
  function vignette() {                                           // the edges of the view fall into soft shade, so the eye rests on the board. A CSS layer: free to draw.
    if (!shadeNode) return;
    var key = Math.round(cam.x) + ',' + Math.round(cam.y) + ',' + cam.ground.toFixed(2);
    if (key === shadeKey) return;
    shadeKey = key; shadeNode.style.setProperty('--vx', Math.round(cam.x) + 'px'); shadeNode.style.setProperty('--vy', Math.round(cam.y) + 'px'); shadeNode.style.opacity = cam.ground.toFixed(2);
  }
  /* Keeps the ways clear: anything standing on a track or in an animal's lane is left out, things that stand on
     each other are thinned out, and flying things go higher than whatever they pass over. Worked out once per place. */
  function tidy() {
    if (props.tidy || !geo.board) return;
    props.tidy = true;
    var keep = { n: cam.n, s: cam.s, e: cam.e }, half = geo.board / 2, lanes = [];
    cam.n = cam.s = cam.e = 1;
    props.forEach(function (p) {
      if (!p.loop || p.loop.air) return;
      var o = p.loop, w = Math.max(o.wide, o.rail ? 8 : o.dirt ? 9 : 0) + 7;
      if (!lanes.some(function (l) { return l.d === o.d && (l.w = Math.max(l.w, w)); })) lanes.push({ d: o.d, rc: o.rc, w: w });
    });
    function gap(x, y, l) {                                       // how far a point is from the middle of a lane
      var D = half + l.d, r = Math.min(l.rc, D - 1), qx = Math.abs(x) - (D - r), qy = Math.abs(y) - (D - r);
      return Math.abs(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r);
    }
    var still = props.filter(function (p) { return !p.loop; }), placed = [];
    still.forEach(function (p) { var a = spot(p, 0); p.spotAt = [a.x, a.y]; });
    still.sort(function (a, b) { return (a.far ? 1 : 0) - (b.far ? 1 : 0); });   // what stands near the board is kept first
    var out = still.filter(function (p) {
      var r = p.r * (p.thin ? 0.6 : 1);
      if (!p.hover && lanes.some(function (l) { return gap(p.spotAt[0], p.spotAt[1], l) < l.w + r; })) return false;
      if (p.far && placed.some(function (q) { return Math.hypot(q.spotAt[0] - p.spotAt[0], q.spotAt[1] - p.spotAt[1]) < r + q.r * 0.85; })) return false;
      placed.push(p); return true;
    });
    props.forEach(function (p) {
      if (!p.loop || !p.loop.air) return;
      var top = 0; out.forEach(function (q) { if (gap(q.spotAt[0], q.spotAt[1], { d: p.loop.d, rc: p.loop.rc }) < q.r + 30) top = Math.max(top, q.h + (q.hover || 0)); });
      p.loop.up = Math.max(p.loop.up, top + 14 + (p.h || 0) * 0.3);
    });
    props = out.concat(props.filter(function (p) { return p.loop; })); props.tidy = true;
    cam.n = keep.n; cam.s = keep.s; cam.e = keep.e;
  }
  /* Under a board in the sky: a floating island of earth and rock, narrowing to a point. */
  var ISLAND = [[1.03, 0, 'a'], [1.0, -12, 0.42], [0.8, -48, 0.36], [0.46, -92, 0.3], [0.12, -130, 0.26]];
  function drawIsland(g) {
    var h = geo.board / 2, n = 12, rings = ISLAND.map(function (l, i) {
      var q = []; for (var k = 0; k < n; k++) { var a = k / n * TURN + Math.PI / 4, wob = i ? 1 + 0.09 * Math.sin(k * 2.7 + i * 1.3) : 1, r = h * Math.SQRT2 * l[0] * wob, sq = Math.pow(1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) / Math.SQRT2, i ? 0.6 : 1);   // square at the top, rounder further down
        q.push([Math.cos(a) * r * sq, Math.sin(a) * r * sq, -SLAB + l[1]]); }
      return q;
    });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (var i = 0; i < rings.length - 1; i++) for (var k = 0; k < n; k++) {
      var a = rings[i][k], b = rings[i][(k + 1) % n], c = rings[i + 1][(k + 1) % n], d = rings[i + 1][k], s = [a, b, c, d].map(function (v) { return point(v[0], v[1], v[2]); });
      if ((s[1][0] - s[0][0]) * (s[3][1] - s[0][1]) - (s[1][1] - s[0][1]) * (s[3][0] - s[0][0]) < 0) continue;   // faces away
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, l = Math.hypot(mx, my) || 1;
      g.beginPath(); s.forEach(function (p, j) { if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
      g.fillStyle = paint(ISLAND[i][2], 0.86 - (mx / l) * 0.12 - (my / l) * 0.08); g.fill();
    }
  }
  function drawWorld(g, time, moving) {
    if (!here) return;
    tidy();
    var all = gone.concat(props);
    all.forEach(function (p) { solve(p, time); });
    groundLayer(g, time);
    drawRings(g, time);
    all.forEach(function (p) { if (p.flat) drawProp(g, p); });
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = col.dark ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.2)';
    if (here.kind === 'sky') { if (showBoard) drawIsland(g); }
    else { g.beginPath(); all.forEach(function (p) { castProp(g, p, -SLAB); }); if (showBoard) cast(g, boardCorners(), -SLAB); g.fill(); }   // one shape, so overlaps do not get darker
    all = all.filter(function (p) { return p.now && !p.flat; }).sort(function (a, b) { return a.deep - b.deep; });
    all.forEach(function (p) { if (!inFront(p.side)) drawProp(g, p); });
    if (showBoard) {
      if (moving) drawBoard(g);
      else {
        if (boardOld) { stillCtx.setTransform(1, 0, 0, 1, 0, 0); stillCtx.clearRect(0, 0, still.width, still.height); drawBoard(stillCtx); }
        g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(still, 0, 0);
      }
      boardOld = moving;
      {                                                           // tall things also throw shade onto the board
        var b = geo.board;
        g.save(); plane(g, 0, 0, 0); box(g, -b / 2, -b / 2, b, 12); g.clip();
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath();
        all.forEach(function (p) { if (p.side === 'n' || p.side === 'w') castProp(g, p, 0); }); g.fill(); g.restore();
      }
    }
    all.forEach(function (p) { if (inFront(p.side)) drawProp(g, p); });
    drawBits(g, time);
    if (g === ctx) vignette();
  }

  /* ---------- tiles in motion ---------- */
  function drop(i, v, fixed, wait) { tiles[i] = { v: v, fixed: fixed, act: 'fall', at: now() + wait, spin: (Math.random() - 0.5) * 2.4, lean: (Math.random() - 0.5) * 1.3 }; }
  function hop(i, high, wait) { var t = tiles[i]; if (t && !t.act) { t.act = 'hop'; t.at = now() + (wait || 0); t.high = high; } }
  function pose(t, time) {                                        // null when finished, false when not started
    var d = time - t.at, q;
    if (t.act === 'fall') {
      if (d < 0) return false;
      if (d < 560) { q = 1 - Math.pow(d / 560, 2); return { z: 460 * q, rx: t.lean * q, ry: -t.lean * q, rz: t.spin * q, a: Math.min(1, d / 120) }; }
      if (!t.hit) { t.hit = true; if (t.mine) fx('land', t.v); else if (mode === 'game') fx('deal'); }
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
    var steer = !!move || !!hand || physics(dt), moving = steer || gone.length > 0 || bits.length > 0 || rings.length > 0 || props.some(function (p) { return p.act || since(p, time, 4.7) >= 0; });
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
    if (dirty) boardOld = true;
    var due = alive && time - drawn > 38;                         // when only the scenery moves, 24 pictures a second are plenty
    if (dirty || moving || list.length || frame.busy || due) {
      drawn = time;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawWorld(ctx, time, steer || list.length > 0);   // the stored board picture only pays off while the board is at rest
      if (list.length && showBoard) drawLoose(list);
    }
    gone = gone.filter(function (p) { return motion(p, time); });
    frame.busy = list.length > 0; dirty = steer;
    if (done) done();
    if (dirty || moving || frame.busy || move || done) wake();
    else if (alive || mode === 'menu') { clearTimeout(timer); timer = setTimeout(wake, 36); }
  }
  function drawLoose(list) {
    font(ctx);
    ctx.save(); plane(ctx, 0, 0, 0); box(ctx, -geo.board / 2, -geo.board / 2, geo.board, 12); ctx.clip();   // shadows fall on the board only
    list.sort(function (a, b) { return a[2].z - b[2].z; });
    list.forEach(function (l) {
      if (l[2].z < 3) return;
      var q = place(l[1]), z = l[2].z, c = geo.cell;
      ctx.globalAlpha = Math.max(0, 0.24 - z / 1400);
      plane(ctx, q[0] + z * LX, q[1] + z * LY, 0); box(ctx, -c / 2, -c / 2, c, 6); ctx.fillStyle = '#000'; ctx.fill();
    });
    ctx.restore();
    list.forEach(function (l) { var q = place(l[1]), s = l[2]; drawTile(ctx, l[0], q[0], q[1], l[3] + s.z, s.rx, s.ry, s.rz, s.a); });
  }
  function wake() { if (on && ready && !raf && !document.hidden) raf = requestAnimationFrame(frame); }

  /* Spinning on after a flick. */
  function physics(dt) {
    if (hand || move) return true;
    if (Math.abs(speed) > 0.02) { cam.yaw += speed * dt; speed *= Math.exp(-2.4 * dt); return true; }
    speed = 0;
    return false;
  }

  /* ---------- playing with the scenery ---------- */
  function since(p, time, secs) { var d = p.hit ? (time - p.hit) / 1000 : 99; return d < secs ? d : -1; }
  function poke(p) {
    var r = p.react, time = now(), a = spot(p, time);
    if (r.launch && since(p, time, 4.6) >= 0) return;             // still in the air
    if (r.rush) p.wound = wound(p, time);
    p.hit = time;
    if (r.jump) bounce(p, r.jump);
    if (r.bits) scatter(r.bits, a.x, a.y, -SLAB + a.up * a.k, a.k);
    fx(r.fx, clamp(p.h / 100, 0, 1));
  }
  function wound(p, time) { var d = p.hit ? (time - p.hit) / 1000 : 0; return (p.wound || 0) + (p.hit && p.react.rush ? p.react.rush * (1 - Math.exp(-1.1 * d)) : 0); }   // extra turns from being tapped
  function scatter(b, x, y, z, k) {
    for (var i = 0; i < b.n && bits.length < 140; i++) {
      var a = Math.random() * TURN, v = b.spread * (0.4 + Math.random() * 0.8) * k, o = Math.random() * 10;
      bits.push({ x: x + Math.cos(a) * o * k, y: y + Math.sin(a) * o * k, z: z + b.z * k * (0.8 + Math.random() * 0.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: b.up * (0.5 + Math.random()) * k, g: b.fall * k, r: b.r * k * (0.7 + Math.random() * 0.6), s: b.s, at: now() + Math.random() * 90, flat: b.fall > 0 && b.fall < 60 });
    }
  }
  function drawBits(g, time) {
    bits = bits.filter(function (b) {
      var t = (time - b.at) / 1000; if (t < 0) return true;
      var z = b.z + b.vz * t - b.g * t * t / 2, x = b.x + b.vx * t + (b.flat ? 5 * Math.sin(t * 6 + b.x) : 0), y = b.y + b.vy * t, fade = clamp(1.5 - t, 0, 1);
      if (fade <= 0) return false;
      if (z < -SLAB + b.r) z = -SLAB + b.r;                       // it stays where it lands until it fades
      if (b.g > 0 && z === -SLAB + b.r) { b.x = x; b.y = y; b.vx = b.vy = b.vz = b.g = 0; b.z = z; b.flat = false; }
      var p = point(x, y, z);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = fade; g.fillStyle = paint(b.s, 1); g.beginPath(); g.arc(p[0], p[1], b.r * cam.k, 0, TURN); g.fill(); g.globalAlpha = 1;
      return true;
    });
  }
  function drawRings(g, time) {                                   // ripples on the ground where it was tapped
    rings = rings.filter(function (r) {
      var t = (time - r.at) / 900; if (t >= 1) return false;
      plane(g, r.x, r.y, -SLAB); g.lineWidth = 3 * (1 - t) + 0.5; g.strokeStyle = paint('a', 1); g.globalAlpha = 0.7 * (1 - t);
      [0, 0.28].forEach(function (lag) { var s = t - lag; if (s > 0) { g.beginPath(); g.arc(0, 0, 6 + 110 * (1 - Math.pow(1 - s, 2)), 0, TURN); g.stroke(); } });
      g.globalAlpha = 1;
      return true;
    });
  }
  function bounce(p, jump, wait) { if (p.act && p.act !== 'tap') return; p.act = 'tap'; p.at = now() + (wait || 0); p.jump = jump; }

  /* With nobody touching it, a made-up board fills with tiles, hops a few, empties and starts over.
     It never shows the paused puzzle, because the clock is not running here. */
  function idle(time) {
    if (time < next || hand) return;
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
      var a = spot(p, now()), o = point(a.x, a.y, -SLAB + a.up * a.k), k = cam.k * a.k, q = a.x * s + a.y * c;
      var r = Math.max(p.r * k, 16), top = o[1] - p.h * k * lean() - 6;
      if (Math.abs(x - o[0]) < r && y > top && y < o[1] + r * 0.7 && (!hit || q > hit.q)) hit = { prop: p, q: q };
    });
    var u = flat(1, 0, 0), v = flat(0, 1, 0), dx = x - cam.x, dy = y - cam.y, det = u[0] * v[1] - u[1] * v[0];
    var wx = (dx * v[1] - dy * v[0]) / det, wy = (dy * u[0] - dx * u[1]) / det, half = geo.board / 2;
    if (Math.abs(wx) < half && Math.abs(wy) < half) {
      if (hit && inFront(hit.prop.side)) return hit;
      var at = 0, best = 1e9;
      for (var i = 0; i < 81; i++) { var p = place(i), d = Math.hypot(p[0] - wx, p[1] - wy); if (d < best) { best = d; at = i; } }
      return { cell: at };
    }
    return hit || (Math.hypot(wx, wy) < radius() ? { ground: [wx, wy] } : null);
  }
  function playTile(i) {                                          // a tile jumps and sounds its note
    var t = tiles[i];
    if (!t || t.act) return;
    hop(i, 46); fx('note', t.v); next = now() + 4000;
  }
  function tap(x, y) {
    var h = under(x, y), time = now();
    if (!h) return;
    next = Math.max(next, time + 4000);                           // leave the board alone while somebody plays
    if (h.prop) poke(h.prop);
    else if (h.cell != null && tiles[h.cell]) { if (!tiles[h.cell].act) { hop(h.cell, 110); fx('pick', tiles[h.cell].v); } }
    else if (h.cell != null) {                                    // an empty hole gets a tile
      drop(h.cell, demo ? demo.grid[h.cell] : 1 + Math.random() * 9 | 0, false, 0); tiles[h.cell].mine = true; fx('hover');
    } else {                                                      // the ground ripples, and everything near it feels that
      var g = h.ground, sea = here.ground === 'water';
      rings.push({ x: g[0], y: g[1], at: time }); fx(sea ? 'splash' : 'thump');
      if (sea) scatter({ n: 7, z: 2, spread: 26, up: 70, fall: 170, r: 1.8, s: 1 }, g[0], g[1], -SLAB, 1);
      props.forEach(function (p) { var a = spot(p, time), d = Math.hypot(a.x - g[0], a.y - g[1]); if (d < 130 && !p.hover) bounce(p, 12 - d * 0.07, d * 3.5); });
    }
    wake();
  }
  function listen(node) {
    node.addEventListener('pointerdown', function (e) {
      if (hand || move || mode !== 'menu') return;
      var h = under(e.clientX, e.clientY);
      hand = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: now(), tiles: !!(h && h.cell != null), way: '', cell: h && h.cell };
      speed = 0;
      try { node.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      wake();
    });
    node.addEventListener('pointermove', function (e) {
      if (!hand || e.pointerId !== hand.id) return;
      var dx = e.clientX - hand.x, dy = e.clientY - hand.y, ax = Math.abs(e.clientX - hand.sx), ay = Math.abs(e.clientY - hand.sy), time = now(), dt = Math.max(8, time - hand.t) / 1000;
      if (!hand.way) {
        if (Math.max(ax, ay) < 9) return;
        hand.way = hand.tiles ? 'tiles' : 'spin';
        if (hand.way === 'spin') { fx('grab'); hand.turned = 0; } else playTile(hand.cell);
      }
      if (hand.way === 'tiles') {                                 // sliding over the board plays its tiles like a xylophone
        for (var i = 1, n = Math.ceil(Math.hypot(dx, dy) / 8); i <= n; i++) { var c = under(hand.x + dx * i / n, hand.y + dy * i / n); if (c && c.cell != null && c.cell !== hand.cell) { hand.cell = c.cell; playTile(c.cell); } }
      } else { var a = -dx / (radius() * cam.k); cam.yaw += a; hand.turned += a; if (Math.abs(hand.turned) > 0.3) { hand.turned = 0; fx('tick'); } speed = speed * 0.5 + a / dt * 0.5; cam.tilt = clamp(cam.tilt - dy * 0.004, 0.3, 1.22); }
      hand.x = e.clientX; hand.y = e.clientY; hand.t = time; wake();
    });
    var up = function (e) {
      if (!hand || e.pointerId !== hand.id) return;
      var h = hand; hand = null;
      if (now() - h.t > 90) speed = 0;                            // held still before letting go: no flick
      speed = clamp(speed, -4, 4);
      if (!h.way && e.type === 'pointerup') tap(e.clientX, e.clientY);
      dirty = true; wake();
    };
    node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }

  /* ---------- camera ---------- */
  function menuView(r) {                                          // r: the free space on the menu
    var k = Math.min((r.width + 60) / (2 * radius()), r.height * 0.8 / (2 * radius() * Math.cos(TILT)));
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.53, k: k, yaw: YAW, tilt: TILT, n: 1, s: 1, e: 1, ground: 1 };
  }
  function topView(f) {                                           // f: board rectangle, and where the free strips above and below it end
    var r = f.board, reach = props.reduce(function (m, p) { return p.loop && !p.loop.air && !p.loop.near ? Math.max(m, p.loop.d + 18) : m; }, BAND), fit = function (free) { var k = free / reach; return k < 0.3 ? 0 : Math.min(1.1, k); };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: 1, yaw: 0, tilt: 0, n: fit(r.top - f.top), s: fit(f.bottom - r.bottom - 8), e: r.left < 70 ? 0 : 1, ground: 0 };
  }
  function set(v) { Object.keys(v).forEach(function (k) { cam[k] = v[k]; }); move = null; speed = 0; hand = null; dirty = true; }
  function swing(to, ms, wait, then) {
    cam.yaw = wrap(cam.yaw); speed = 0; hand = null;
    if (calm) { set(to); wake(); setTimeout(then || function () {}, 30); return; }
    var t = now(), from = {};
    Object.keys(to).forEach(function (k) { from[k] = cam[k]; });
    move = { from: from, to: to, at: t, ms: ms, until: t + wait, then: then };
    wake();
  }
  function load(puzzle, grid) { tiles = grid.map(function (v, i) { return v ? { v: v, fixed: !!puzzle[i] } : null; }); leaving = []; dirty = true; }

  root.Scene = {
    init: function (node, pad, makeGrid, quiet, sound) {
      canvas = node; ctx = node.getContext('2d'); shadeNode = document.getElementById('vignette'); still = document.createElement('canvas'); stillCtx = still.getContext('2d');
      newGrid = makeGrid; calm = quiet; fx = sound; tiles = new Array(81).fill(null);
      listen(pad);
      document.addEventListener('visibilitychange', wake);
      if (document.fonts) document.fonts.load('700 20px "Overpass Variable"').then(function () { digits = {}; boardOld = true; dirty = true; wake(); });
    },
    size: function (b, cell) {
      geo.board = b; geo.cell = cell; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
      canvas.width = still.width = Math.round(W * dpr); canvas.height = still.height = Math.round(H * dpr);
      ready = true; dirty = true; wake();
    },
    /* Draws a small picture of a place on another canvas, then puts everything back. */
    preview: function (node, d, n) {
      var keep = { cam: cam, here: here, props: props, gone: gone, bits: bits, rings: rings, tiles: tiles, dpr: dpr, W: W, H: H, alive: alive, showBoard: showBoard, waves: waves, old: boardOld };
      var w = 150, h = 120, g = node.getContext('2d'), r = geo.board * 0.707 + 78;
      node.width = w * 2; node.height = h * 2; dpr = 2; W = w; H = h;
      here = root.Scenery.info(d, n); props = root.Scenery.build(d, n); props.forEach(function (p) { p.place = here; });
      cam = { x: w / 2, y: h * 0.56, k: w * 1.02 / (2 * r), yaw: YAW, tilt: TILT, n: 1, s: 1, e: 1, ground: 1 };
      gone = []; bits = []; rings = []; alive = false; showBoard = true; waves = sea();
      tiles = new Array(81).fill(null); for (var i = 2; i < 81; i += 5) tiles[i] = { v: 1 + i * 7 % 9, fixed: i % 3 > 0 };
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, node.width, node.height); drawWorld(g, 1000, true);
      cam = keep.cam; here = keep.here; props = keep.props; gone = keep.gone; bits = keep.bits; rings = keep.rings; tiles = keep.tiles; dpr = keep.dpr; W = keep.W; H = keep.H; alive = keep.alive; showBoard = keep.showBoard; waves = keep.waves; boardOld = keep.old;
    },
    /* Still scenery saves battery. */
    animate: function (yes) { alive = yes && !calm; dirty = true; wake(); },
    colors: function (c) { col = c; learn(c.accent); dirty = true; wake(); },
    on: function (yes) { on = yes; canvas.hidden = !yes; if (shadeNode) shadeNode.hidden = !yes; if (yes) { dirty = true; prev = now(); wake(); } else { hand = null; clearTimeout(timer); } },
    /* Scenery for a difficulty. The old one shrinks away while the new one pops up. */
    theme: function (d, n, instant) {
      if (theme === d + '/' + n) return;
      bits = []; rings = [];
      theme = d + '/' + n; here = root.Scenery.info(d, n);
      var time = now();
      gone = instant || calm ? [] : props; gone.forEach(function (p) { p.act = 'shrink'; p.at = time + Math.random() * 160; });
      props = root.Scenery.build(d, n);
      waves = sea();
      props.forEach(function (p) {
        p.place = here;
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
    lanes: function () {                                          // for tests: how much room is left between each lane and what stands nearest to it
      var out = [];
      props.forEach(function (m) {
        if (!m.loop || m.loop.air || (m.loop.near && cam.ground < 0.5)) return;
        var z = loopSize(m.loop.d, m.loop.rc), room = 1e9, who = '';
        props.forEach(function (p) {
          if (p.loop || p.hover || (p.far && cam.ground < 0.5)) return;
          var a = spot(p, 0); if (a.k < 0.02) return;
          for (var i = 0; i < 400; i++) {
            var q = loopAt(z, 0, i / 400), k = z.kn + (z.ks - z.kn) * clamp((q[1] + z.n) / (z.n + z.s), 0, 1), left = Math.hypot(q[0] - a.x, q[1] - a.y) - m.loop.wide * k - p.r * a.k * (p.thin ? 0.6 : 0.9);
            if (left < room) { room = left; who = p.kind; }
          }
        });
        out.push({ lane: m.kind, room: Math.round(room * 10) / 10, by: who });
      });
      return out;
    },
    look: function () { return { place: here && here.name, yaw: cam.yaw, tilt: cam.tilt, bits: bits.length, rings: rings.length, hit: props.map(function (p) { return !!p.hit; }), kinds: props.map(function (p) { return p.kind; }), acts: tiles.map(function (t) { return t && t.act || ''; }), cell: function (i) { var p = place(i); return point(p[0], p[1], 0); }, tiles: tiles.map(function (t) { return t ? t.v : 0; }), at: props.map(function (p) { var a = spot(p); return point(a.x, a.y, -SLAB); }), act: props.map(function (p) { return p.act || ''; }) }; }
  };
})(this);
