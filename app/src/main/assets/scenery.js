/* Fifteen places to play in, three per difficulty. Each thing is a list of simple solids.
   x, y: on the ground, z: up, in the board's own units. Shade: 0 dark to 1 light, tinted with the accent color.
   Special shades: 'a' the accent itself, 'a+' a lighter accent, 'lit' a lamp.

   A solid may move:  sway: bends in the wind, more the higher it is    spin: turns around an upright axis
                      wheel: turns like a windmill                      bob: floats up and down
                      blink: a lamp going on and off                    puff: rising smoke
                      flick: a flame                                    breathe: swells slowly */
(function (root) {
  'use strict';
  function ring(n, r, turn, squash) {
    var p = [];
    for (var i = 0; i < n; i++) { var a = (turn || 0) + Math.PI * 2 * i / n; p.push([Math.cos(a) * r, Math.sin(a) * r * (squash || 1)]); }
    return p;
  }
  /* A solid with the same outline at the bottom and top, the top scaled by `taper`. */
  function prism(base, z0, z1, taper, shade, x, y) {
    var n = base.length, v = [], f = [], i;
    x = x || 0; y = y || 0;
    base.forEach(function (p) { v.push([x + p[0], y + p[1], z0]); });
    base.forEach(function (p) { v.push([x + p[0] * taper, y + p[1] * taper, z1]); });
    for (i = 0; i < n; i++) f.push([i, (i + 1) % n, n + (i + 1) % n, n + i]);
    if (taper > 0.02) f.push(ring(n, 1).map(function (_, k) { return n + k; }));
    return { v: v, f: f, s: shade };
  }
  function block(w, d, z0, z1, shade, x, y, taper) { return prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], z0, z1, taper || 1, shade, x, y); }
  function gable(w, d, z0, z1, shade, x, y) {
    var a = w / 2, b = d / 2; x = x || 0; y = y || 0;
    return { v: [[-a, -b, z0], [a, -b, z0], [a, b, z0], [-a, b, z0], [-a, 0, z1], [a, 0, z1]].map(function (p) { return [p[0] + x, p[1] + y, p[2]]; }), f: [[0, 1, 5, 4], [3, 2, 5, 4], [0, 3, 4], [1, 2, 5]], s: shade };
  }
  function ball(r, z, shade, x, y) { return { ball: r, at: [x || 0, y || 0, z], s: shade }; }
  function disc(r, shade, squash, z) { return prism(ring(20, r, 0, squash), z || 0, (z || 0) + 1.2, 1, shade); }
  function beam(a, b, w, shade) {                                  // a bar between two points
    var v = []; [a, b].forEach(function (p) { [[-w, -w], [w, -w], [w, w], [-w, w]].forEach(function (o) { v.push([p[0] + o[0], p[1] + o[1], p[2]]); }); });
    return { v: v, f: [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]], s: shade };
  }
  /* Windows on the four sides of a block. Each one goes on and off by itself. */
  function windows(w, d, z0, z1, cols, rows, x, y, slit) {          // slit: narrow castle windows
    var a = w / 2 + 0.2, b = d / 2 + 0.2, sides = [];
    x = x || 0; y = y || 0;
    [[-a, b, a, b, 0, 1], [a, -b, -a, -b, 0, -1], [a, b, a, -b, 1, 0], [-a, -b, -a, b, -1, 0]].forEach(function (e) {
      var cells = [], c, r, h = (z1 - z0) / rows;
      for (c = 0; c < cols; c++) for (r = 0; r < rows; r++) {
        var t0 = (c + (slit ? 0.43 : 0.24)) / cols, t1 = (c + (slit ? 0.57 : 0.76)) / cols, l = z0 + h * (r + (slit ? 0.1 : 0.22)), u = z0 + h * (r + (slit ? 0.9 : 0.78));
        var p0 = [x + e[0] + (e[2] - e[0]) * t0, y + e[1] + (e[3] - e[1]) * t0], p1 = [x + e[0] + (e[2] - e[0]) * t1, y + e[1] + (e[3] - e[1]) * t1];
        cells.push([[p0[0], p0[1], l], [p1[0], p1[1], l], [p1[0], p1[1], u], [p0[0], p0[1], u]]);
      }
      sides.push({ n: [e[4], e[5]], cells: cells });
    });
    return { win: sides, at: [x, y, (z0 + z1) / 2] };
  }
  function mv(part, m) { for (var k in m) part[k] = m[k]; return part; }
  function all(parts, m) { return parts.map(function (p) { return mv(p, m); }); }
  function lattice(w, z0, z1, top, shade) {                        // four legs leaning together, with rungs
    var a = w / 2, b = a * top, p = [], i, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    c.forEach(function (q) { p.push(beam([q[0] * a, q[1] * a, z0], [q[0] * b, q[1] * b, z1], 0.9, shade)); });
    for (i = 1; i < 4; i++) { var t = i / 4, r = a + (b - a) * t, z = z0 + (z1 - z0) * t; p.push(block(r * 2 + 1.5, r * 2 + 1.5, z, z + 1.4, shade)); }
    return p;
  }

  var MAKE = {
    /* plants and stones */
    tree: function (a) { return { r: 16, h: 54, parts: [prism(ring(6, 3.2), 0, 20, 0.8, 0.36), mv(ball(16, 30, a ? 'a' : 0.56), { sway: 1 }), mv(ball(11, 43, a ? 'a+' : 0.68), { sway: 1.2 })] }; },
    bush: function () { return { r: 13, h: 16, parts: [mv(ball(9, 7, 0.54, -4, 0), { sway: 1 }), mv(ball(7, 6, 0.66, 7, 2), { sway: 1 })] }; },
    flowers: function () { var p = []; [[-9, -3], [-3, 4], [4, -4], [9, 3], [0, -8]].forEach(function (q, i) { p.push(prism(ring(4, 0.7), 0, 8, 1, 0.45, q[0], q[1]), mv(ball(3, 9, i % 2 ? 'a+' : 'a', q[0], q[1]), { sway: 2 })); }); return { r: 12, h: 12, parts: p }; },
    stones: function () { return { r: 14, h: 11, parts: [prism(ring(6, 9, 0.3), 0, 10, 0.6, 0.72, -5, 0), prism(ring(5, 6, 1), 0, 6, 0.6, 0.6, 9, 4)] }; },
    rock: function (a, n) { return { r: 15, h: 18, parts: [prism(ring(6, 13, n), 0, 16, 0.5, 0.66), prism(ring(5, 6, n + 1), 0, 8, 0.5, 0.54, 12, 6)] }; },
    pine: function () { return { r: 13, h: 46, parts: [prism(ring(5, 3), 0, 9, 1, 0.34), mv(prism(ring(7, 13), 8, 26, 0.25, 0.46), { sway: 0.5 }), mv(prism(ring(7, 10), 19, 35, 0.2, 0.55), { sway: 0.8 }), mv(prism(ring(7, 7), 29, 46, 0.02, 0.66), { sway: 1 })] }; },
    pond: function () { return { r: 28, h: 2, flat: true, parts: [disc(28, 0.92, 0.6), mv(disc(23, 0.66, 0.58, 0.6), { breathe: 0.03 })] }; },
    bench: function () { return { r: 13, h: 12, parts: [block(24, 7, 5, 7, 0.5), block(24, 2, 7, 13, 0.6, 0, -3), block(2, 6, 0, 5, 0.3, -9, 0), block(2, 6, 0, 5, 0.3, 9, 0)] }; },
    lamp: function () { return { r: 6, h: 34, parts: [prism(ring(6, 4), 0, 3, 0.8, 0.3), prism(ring(5, 1.3), 3, 28, 1, 0.3), mv(ball(4.5, 31, 'lit'), { blink: 7 })] }; },
    cactus: function () { return { r: 10, h: 34, parts: [prism(ring(8, 5), 0, 32, 0.8, 0.5), beam([-5, 0, 13], [-11, 0, 14], 2.2, 0.5), prism(ring(6, 3), 13, 24, 0.8, 0.56, -11, 0), beam([5, 0, 18], [10, 0, 19], 2.2, 0.5), prism(ring(6, 2.6), 18, 28, 0.8, 0.56, 10, 0)] }; },
    palm: function () {
      var p = [beam([0, 0, 0], [5, 0, 36], 2, 0.4)];
      for (var i = 0; i < 6; i++) { var t = i * 1.047; p.push(mv({ v: [[5, 0, 38], [5 + Math.cos(t - 0.35) * 11, Math.sin(t - 0.35) * 11, 37], [5 + Math.cos(t) * 20, Math.sin(t) * 20, 27], [5 + Math.cos(t + 0.35) * 11, Math.sin(t + 0.35) * 11, 37]], f: [[0, 1, 2, 3]], s: i % 2 ? 0.5 : 0.62, both: true }, { sway: 1.4 })); }
      return { r: 18, h: 40, parts: p };
    },
    /* cats */
    cat: function (a) {
      var c = a ? 'a' : 0.3, l = a ? 'a+' : 0.42, p = [ball(12, 11, c, 0, -4), ball(9.5, 18, c, 0, 1), mv(ball(10, 31, l, 0, 4), { nod: 1 })];
      [-1, 1].forEach(function (x) {
        p.push(mv(prism(ring(4, 5, 0.785), 37, 47, 0.04, c, x * 6.5, 3), { nod: 1 }), mv(ball(2.3, 32, 1, x * 4, 13), { nod: 1, face: 1, on: [0, 4, 31] }), mv(ball(1.1, 32, 0, x * 4, 14.6), { nod: 1, face: 1, on: [0, 4, 31] }));
        p.push(prism(ring(8, 3), 0, 14, 0.9, l, x * 4.5, 8), ball(3.4, 2.5, l, x * 4.5, 10));
      });
      p.push(mv(ball(1.5, 28, 'a', 0, 14), { nod: 1, face: 1, on: [0, 4, 31] }));
      for (var i = 0; i < 9; i++) p.push(mv(ball(2.9, 3 + i * 2.7, c, 11 + Math.sin(i * 0.5) * 5, -9), { wag: i / 11 }));
      return { r: 16, h: 47, cat: true, parts: p };
    },
    nap: function (a) {
      var c = a ? 'a' : 0.62, l = a ? 'a+' : 0.74, p = [mv(ball(11, 8, c, -8, -1), { breathe: 0.03 }), mv(ball(12, 9, c, 1, -2), { breathe: 0.03 }), ball(9, 9, l, 12, 5)];
      p.push(prism(ring(4, 4, 0.785), 15, 23, 0.04, c, 7.5, 4), prism(ring(4, 4, 0.785), 15, 23, 0.04, c, 16, 4), mv(block(3.6, 0.6, 9, 9.9, 0.1, 9, 13.6), { face: 1, on: [12, 5, 9] }), mv(block(3.6, 0.6, 9, 9.9, 0.1, 15, 13.6), { face: 1, on: [12, 5, 9] }));
      for (var i = 0; i < 6; i++) p.push(mv(ball(2.5, 2.5, c, -13 + i * 4, 10 + Math.sin(i * 0.6) * 2), { wag: i / 12 }));
      return { r: 19, h: 18, cat: true, parts: p };
    },
    yarn: function () { return { r: 9, h: 16, parts: [ball(8, 8, 'a'), mv(ball(2, 13, 'a+', 3, 4), { face: 1, on: [0, 0, 8] }), beam([6, 6, 0], [17, 10, 0], 0.8, 'a')] }; },
    cathouse: function () { return { r: 20, h: 40, parts: [block(30, 26, 0, 22, 0.86), block(10, 0.8, 0, 14, 0.2, 0, 13.4), gable(36, 31, 21, 34, 'a'), prism(ring(3, 5, 1.57), 29, 41, 0.05, 'a', -11, 0), prism(ring(3, 5, 1.57), 29, 41, 0.05, 'a', 11, 0)] }; },
    post: function () { return { r: 14, h: 48, parts: [prism(ring(12, 13), 0, 3, 1, 0.5), prism(ring(8, 4), 3, 26, 1, 0.76), prism(ring(12, 12), 26, 29, 1, 0.5), prism(ring(8, 3.4), 29, 42, 1, 0.76), prism(ring(12, 9), 42, 45, 1, 'a'), beam([8, 0, 26], [8, 0, 17], 0.4, 0.3), mv(ball(3, 15, 'a+', 8, 0), { sway: 4 })] }; },
    bowl: function () { return { r: 8, h: 5, parts: [prism(ring(12, 6), 0, 5, 1.25, 'a'), prism(ring(12, 6), 5, 5.5, 1, 0.5)] }; },
    /* farm and village */
    house: function (a) { return { r: 22, h: 38, parts: [block(32, 25, 0, 20, 0.92), windows(32, 25, 6, 17, 3, 1), block(6, 0.8, 0, 11, 0.3, 0, 12.9), block(5, 5, 20, 37, 0.5, 9, -5), gable(38, 31, 19, 37, a ? 'a' : 0.42), mv({ puff: [9, -5, 38, 3.5, 26], s: 0.9 }, {})] }; },
    barn: function () { return { r: 25, h: 34, parts: [block(40, 24, 0, 17, 'a'), gable(45, 29, 16, 32, 0.88), block(13, 0.8, 0, 13, 0.95, 0, 12.4)] }; },
    silo: function () { return { r: 11, h: 48, parts: [prism(ring(14, 10), 0, 36, 1, 0.82), prism(ring(14, 10.3), 14, 16, 1, 0.5), prism(ring(14, 10.5), 36, 47, 0.1, 'a')] }; },
    mill: function () {
      var p = [prism(ring(8, 11), 0, 38, 0.62, 0.86), prism(ring(8, 8.4), 38, 48, 0.1, 0.4), block(6, 0.8, 0, 10, 0.3, 0, 10.2)];
      for (var i = 0; i < 4; i++) { var t = i * 1.571, c = Math.cos(t), s = Math.sin(t); p.push({ v: [[0, 11, 38], [c * 4 - s * 3.5, 11, 38 + s * 4 + c * 3.5], [c * 27 - s * 3.5, 11, 38 + s * 27 + c * 3.5], [c * 27, 11, 38 + s * 27]], f: [[0, 1, 2, 3]], s: i % 2 ? 'a' : 'a+', both: true, wheel: 0.9, c: [0, 11, 38] }); }
      return { r: 14, h: 64, parts: p };
    },
    sheep: function () { return { r: 10, h: 18, hops: 1, parts: [block(2, 2, 0, 6, 0.2, -5, -2), block(2, 2, 0, 6, 0.2, -5, 3), block(2, 2, 0, 6, 0.2, 4, -2), block(2, 2, 0, 6, 0.2, 4, 3), ball(7, 11, 0.96, -3, 0), ball(6.5, 11.5, 1, 3, 0), ball(4, 13, 0.2, 10, 1)] }; },
    hay: function () { return { r: 11, h: 14, parts: [prism(ring(12, 9), 0, 12, 1, 0.8), prism(ring(12, 6), 12, 12.4, 1, 0.66)] }; },
    fence: function () { var p = []; [-16, -5, 6, 17].forEach(function (x) { p.push(block(2.4, 2.4, 0, 12, 0.9, x, 0)); }); p.push(block(38, 1.2, 4, 6, 0.8), block(38, 1.2, 8.500, 10.500, 0.8)); return { r: 19, h: 12, thin: true, parts: p }; },
    well: function () { return { r: 11, h: 28, parts: [prism(ring(10, 9), 0, 8, 1, 0.66), prism(ring(10, 6.5), 8, 8.4, 1, 0.2), block(2, 2, 8, 20, 0.34, -8, 0), block(2, 2, 8, 20, 0.34, 8, 0), gable(22, 14, 19, 28, 'a')] }; },
    church: function () { return { r: 25, h: 70, parts: [block(40, 24, 0, 22, 0.94, 4, 0), windows(40, 24, 7, 18, 4, 1, 4, 0), gable(44, 28, 21, 38, 0.42, 4, 0), block(16, 16, 0, 46, 0.9, -16, 0), prism(ring(4, 13, 0.785), 46, 70, 0.02, 'a', -16, 0)] }; },
    /* water */
    lighthouse: function () { return { r: 19, h: 78, parts: [prism(ring(9, 18, 0.2), 0, 7, 0.8, 0.5), prism(ring(12, 10), 7, 26, 0.88, 0.97), prism(ring(12, 8.8), 26, 42, 0.86, 'a'), prism(ring(12, 7.6), 42, 58, 0.86, 0.97), prism(ring(12, 9), 58, 60, 1, 0.3), mv(prism(ring(10, 5), 60, 68, 1, 'lit'), { blink: 3 }), prism(ring(12, 8), 68, 77, 0.05, 'a')] }; },
    boat: function (a) { return { r: 20, h: 46, float: 1, parts: [{ v: [[-16, -6, 5], [10, -6, 5], [20, 0, 6], [10, 6, 5], [-16, 6, 5], [-12, -4, 0], [8, -4, 0], [13, 0, 0], [8, 4, 0], [-12, 4, 0]], f: [[0, 1, 2, 3, 4], [0, 1, 6, 5], [1, 2, 7, 6], [2, 3, 8, 7], [3, 4, 9, 8], [4, 0, 5, 9]], s: 0.4 }, beam([0, 0, 5], [0, 0, 45], 0.9, 0.3), { v: [[1.5, 0, 9], [1.5, 0, 43], [17, 0, 11]], f: [[0, 1, 2]], s: a ? 'a' : 1, both: true }, { v: [[-1.5, 0, 9], [-1.5, 0, 36], [-13, 0, 11]], f: [[0, 1, 2]], s: 'a+', both: true }] }; },
    ship: function () { return { r: 28, h: 30, float: 1, parts: [{ v: [[-26, -9, 9], [16, -9, 9], [29, 0, 10], [16, 9, 9], [-26, 9, 9], [-23, -7, 0], [14, -7, 0], [21, 0, 0], [14, 7, 0], [-23, 7, 0]], f: [[0, 1, 2, 3, 4], [0, 1, 6, 5], [1, 2, 7, 6], [2, 3, 8, 7], [3, 4, 9, 8], [4, 0, 5, 9]], s: 'a' }, block(12, 13, 9, 23, 0.95, -18, 0), windows(12, 13, 14, 21, 3, 1, -18, 0), block(11, 12, 9, 17, 0.6, -2, 0), block(9, 12, 9, 15, 0.75, 9, 0), prism(ring(8, 2.5), 23, 30, 1, 0.35, -18, 0)] }; },
    buoy: function () { return { r: 8, h: 24, float: 1.6, parts: [prism(ring(10, 7), 0, 5, 1, 'a'), prism(ring(4, 4.5), 5, 18, 0.3, 0.5), mv(ball(2.4, 20, 'lit'), { blink: 2 })] }; },
    pier: function () { var p = [block(52, 13, 6, 8, 0.62)]; [-22, -7, 8, 23].forEach(function (x) { p.push(block(3, 3, 0, 11, 0.36, x, -6.5), block(3, 3, 0, 11, 0.36, x, 6.5)); }); p.push(block(8, 8, 8, 16, 0.8, 12, 0), block(6, 6, 8, 13, 'a', 4, 1)); return { r: 27, h: 16, parts: p }; },
    iceberg: function (a, n) { return { r: 24, h: 34, float: 0.6, parts: [prism(ring(7, 23, n), 0, 12, 0.78, 0.9), prism(ring(5, 14, n), 12, 34, 0.2, 1, -3, 0)] }; },
    /* oil rig */
    derrick: function () { var p = deckOn(46, 22); return { r: 33, h: 104, parts: p.concat(lattice(22, 22, 92, 0.22, 0.34), [block(9, 9, 92, 95, 'a'), block(16, 13, 22, 33, 0.9, 12, 13), windows(16, 13, 25, 31, 3, 1, 12, 13), mv(ball(2.4, 98, 'lit'), { blink: 1.6 })]) }; },
    flare: function () { return { r: 19, h: 84, parts: deckOn(26, 18).concat([beam([0, 0, 18], [0, 0, 70], 1.8, 0.4), beam([-9, -9, 18], [0, 0, 48], 0.8, 0.4), beam([9, 9, 18], [0, 0, 48], 0.8, 0.4), mv(prism(ring(7, 5), 70, 86, 0.05, 'a'), { flick: 1, c: [0, 0, 70] }), mv(prism(ring(6, 2.6), 70, 79, 0.05, 'lit'), { flick: 1.4, c: [0, 0, 70] })]) }; },
    helipad: function () { var p = deckOn(40, 24); return { r: 29, h: 46, parts: p.concat([prism(ring(16, 19), 24, 26, 1, 0.75), prism(ring(16, 15), 26, 26.4, 1, 0.95), block(3, 15, 26.4, 26.8, 'a', -5, 0), block(3, 15, 26.4, 26.8, 'a', 5, 0), block(8, 3, 26.4, 26.8, 'a')]) }; },
    chopper: function () { return { r: 20, h: 60, hover: 34, parts: [ball(7, 12, 'a'), beam([-5, 0, 13], [-21, 0, 15], 1.4, 'a'), block(1, 6, 13, 21, 0.4, -21, 0), block(14, 1, 2, 3, 0.3, 0, -5), block(14, 1, 2, 3, 0.3, 0, 5), beam([0, 0, 18], [0, 0, 22], 0.8, 0.3), mv(block(40, 2.2, 22, 22.6, 0.3), { spin: 14 })] }; },
    crane: function () { var p = deckOn(30, 18); return { r: 24, h: 74, parts: p.concat([block(7, 7, 18, 54, 0.6)], all([block(13, 11, 52, 61, 'a'), beam([4, 0, 60], [40, 0, 72], 1.4, 'a'), beam([-5, 0, 58], [-15, 0, 60], 3, 0.36), beam([39, 0, 71], [39, 0, 40], 0.5, 0.2), block(5, 5, 35, 40, 0.5, 39, 0)], { swing: 0.5 })) }; },
    tanks: function () { return { r: 27, h: 40, parts: deckOn(38, 16).concat([prism(ring(14, 9), 16, 36, 1, 0.92, -8, -7), prism(ring(14, 9), 36, 40, 0.5, 'a', -8, -7), prism(ring(14, 7), 16, 30, 1, 0.8, 11, 7), prism(ring(14, 7), 30, 33, 0.5, 'a', 11, 7)]) }; },
    /* camp */
    tent: function (a) { return { r: 21, h: 24, parts: [gable(32, 30, 0, 24, a ? 'a' : 0.74), { v: [[16.3, -7, 0], [16.3, 7, 0], [16.3, 0, 17]], f: [[0, 1, 2]], s: 0.16 }] }; },
    fire: function () { var p = []; for (var i = 0; i < 7; i++) p.push(prism(ring(5, 3, i), 0, 4, 0.7, 0.55, Math.cos(i * 0.9) * 11, Math.sin(i * 0.9) * 11)); return { r: 14, h: 22, parts: p.concat([beam([-7, -3, 1], [7, 3, 5], 1.5, 0.3), beam([-5, 5, 1], [5, -5, 5], 1.5, 0.3), mv(prism(ring(6, 6), 3, 21, 0.05, 'a'), { flick: 1, c: [0, 0, 3] }), mv(prism(ring(5, 3.4), 3, 13, 0.05, 'lit'), { flick: 1.4, c: [0, 0, 3] }), { puff: [0, 0, 20, 3, 34], s: 0.85 }]) }; },
    logs: function () { return { r: 14, h: 12, parts: [beam([-12, -4, 4], [12, -4, 4.1], 4, 0.4), beam([-12, 5, 4], [12, 5, 4.1], 4, 0.46), beam([-11, 0, 10], [11, 0, 10.1], 3.6, 0.52)] }; },
    /* city */
    tower: function (a, n) {
      var h = [88, 64, 104, 52][n % 4], w = [26, 30, 23, 34][n % 4];
      return { r: w * 0.72, h: h + 8, parts: [block(w, w, 0, h, n % 2 ? 0.74 : 0.86), windows(w, w, 7, h - 5, 3, Math.round(h / 13)), block(w * 0.5, w * 0.5, h, h + 6, a ? 'a' : 0.52)].concat(a ? [prism(ring(5, 1.4), h + 6, h + 22, 0.4, 0.3), mv(ball(2.2, h + 23, 'lit'), { blink: 2 })] : []) };
    },
    shop: function () { return { r: 24, h: 26, parts: [block(42, 26, 0, 22, 0.88), windows(42, 26, 4, 15, 5, 1), block(44, 7, 16, 18, 'a', 0, 16.6), block(12, 8, 22, 27, 0.6, 8, -3)] }; },
    sign: function () { return { r: 18, h: 50, parts: [block(2.4, 2.4, 0, 24, 0.3, -11, 0), block(2.4, 2.4, 0, 24, 0.3, 11, 0), block(38, 3, 22, 46, 0.3)].concat([0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return mv(block(8, 0.6, 24.2 + (i / 3 | 0) * 7.2, 30 + (i / 3 | 0) * 7.2, i % 2 ? 0.9 : 'a', -10 + i % 3 * 10, 1.9), {}); })) }; },
    car: function (a) { return { r: 11, h: 11, drive: 26, parts: [block(20, 10, 2, 7, a ? 'a' : 0.3), block(11, 9, 7, 11, 0.9, -1, 0), block(0.6, 2.4, 4, 6, 'lit', 10.2, -3), block(0.6, 2.4, 4, 6, 'lit', 10.2, 3)] }; },
    /* factory */
    hall: function () { var p = [block(54, 28, 0, 20, 0.8), windows(54, 28, 5, 16, 6, 1)]; [-18, 0, 18].forEach(function (x) { p.push({ v: [[x - 9, -14, 20], [x + 9, -14, 20], [x + 9, 14, 20], [x - 9, 14, 20], [x - 9, -14, 31], [x - 9, 14, 31]], f: [[4, 1, 2, 5], [0, 3, 5, 4], [0, 1, 4], [3, 2, 5]], s: 'a' }); }); return { r: 30, h: 31, parts: p }; },
    stack: function (a, n) { var h = 70 + n % 3 * 9; return { r: 13, h: h + 10, parts: [block(22, 22, 0, 10, 0.6), prism(ring(12, 7.5), 10, h, 0.7, 0.9), prism(ring(12, 6.2), h - 16, h - 9, 0.94, 'a'), { puff: [0, 0, h + 3, 6, 44], s: 0.86 }] }; },
    gear: function () { var b = []; for (var i = 0; i < 16; i++) { var r = i % 4 < 2 ? 15 : 11.5, t = i * Math.PI / 8; b.push([Math.cos(t) * r, Math.sin(t) * r]); } return { r: 16, h: 12, parts: [prism(ring(12, 8), 0, 4, 1, 0.4), mv(prism(b, 4, 10, 1, 'a'), { spin: 0.8 }), prism(ring(10, 4), 10, 13, 1, 0.9)] }; },
    crates: function () { return { r: 14, h: 22, parts: [block(13, 13, 0, 12, 0.72, -6, 0), block(12, 12, 0, 11, 0.6, 8, 3), block(10, 10, 12, 21, 'a', -5, 0)] }; },
    truck: function () { return { r: 17, h: 18, drive: 20, parts: [block(22, 12, 4, 18, 'a', -5, 0), block(9, 11, 3, 13, 0.9, 11, 0), block(33, 10, 2, 4, 0.2)] }; },
    /* heights */
    peak: function (a, n) {
      var r = [32, 26, 37][n % 3], h = [84, 62, 100][n % 3], o = ring(6, r, 0.25 + n), p = [prism(o, 0, h * 0.58, 0.42, 0.56), prism(o.map(function (q) { return [q[0] * 0.42, q[1] * 0.42]; }), h * 0.58, h, 0.01, 1)];
      if (a) p.push(beam([0, 0, h - 5], [0, 0, h + 20], 0.8, 0.2), mv({ v: [[0.8, 0, h + 19], [0.8, 0, h + 10], [15, 0, h + 14.5]], f: [[0, 1, 2]], s: 'a', both: true }, { sway: 3 }));
      return { r: r, h: h + (a ? 20 : 0), parts: p };
    },
    pyramid: function (a, n) { var w = [66, 48][n % 2], h = w * 0.72; return { r: w * 0.62, h: h, parts: [block(w, w, 0, h * 0.76, 0.84, 0, 0, 0.24), block(w * 0.24, w * 0.24, h * 0.76, h, 'a', 0, 0, 0.02)] }; },
    obelisk: function () { return { r: 9, h: 56, parts: [block(16, 16, 0, 5, 0.6), block(9, 9, 5, 48, 0.84, 0, 0, 0.7), block(6.3, 6.3, 48, 56, 'a', 0, 0, 0.02)] }; },
    igloo: function () { return { r: 24, h: 21, parts: [prism(ring(16, 21), 0, 9, 0.92, 0.95), prism(ring(16, 19.3), 9, 16, 0.74, 0.98), prism(ring(16, 14.2), 16, 21, 0.4, 1), block(14, 12, 0, 11, 0.9, 0, 21), block(8, 0.8, 0, 8, 0.15, 0, 27.4)] }; },
    penguin: function () { return { r: 7, h: 20, hops: 1, parts: [mv(prism(ring(9, 6), 0, 13, 0.75, 0.14), { waddle: 1 }), mv(ball(4.6, 16, 0.14), { waddle: 1 }), mv(ball(4.4, 7, 1, 0, 3.4), { waddle: 1, face: 1, on: [0, 0, 7] }), mv(prism(ring(4, 1.6), 14.6, 16.4, 0.4, 'a', 0, 5), { waddle: 1, face: 1, on: [0, 0, 16] })] }; },
    snowman: function () { return { r: 10, h: 38, parts: [ball(9, 8, 0.97), ball(6.6, 20, 1), ball(4.8, 29.500, 1), mv(prism(ring(8, 6), 18, 21, 0.9, 'a', 0, 0), {}), prism(ring(10, 5), 33, 34, 1, 0.15), prism(ring(10, 3.4), 34, 40, 1, 0.15), mv(prism(ring(5, 1.2), 28.5, 30.5, 0.4, 'a', 0, 5), { face: 1, on: [0, 0, 29.5] })] }; },
    /* moon */
    rocket: function () {
      var fin = [0, 1, 2].map(function (i) { var t = i * 2.094 + 0.5; return prism(ring(4, 5, t), 0, 22, 0.3, 0.36, Math.cos(t) * 13, Math.sin(t) * 13); });
      return { r: 19, h: 92, parts: fin.concat([prism(ring(12, 12), 8, 62, 1, 0.96), prism(ring(12, 12.3), 44, 50, 1, 'a'), mv(ball(3.6, 33, 'lit', 0, 12), { face: 1, on: [0, 0, 33], blink: 5 }), prism(ring(12, 12), 62, 92, 0.02, 'a')]) };
    },
    dome: function () { return { r: 26, h: 27, parts: [prism(ring(16, 26), 0, 5, 1, 0.5), prism(ring(16, 23), 5, 16, 0.82, 'a+'), prism(ring(16, 18.8), 16, 23, 0.68, 'a+'), prism(ring(16, 12.8), 23, 27, 0.35, 'a+'), block(9, 6, 0, 10, 0.9, 0, 25), mv(block(5, 0.6, 2, 8, 'lit', 0, 28.2), { blink: 6 })] }; },
    crater: function (a, n) { var r = [24, 16, 28][n % 3]; return { r: r, h: 4, flat: true, parts: [prism(ring(18, r), 0, 4, 0.86, 0.72), prism(ring(18, r * 0.78), 4, 4.5, 1, 0.42)] }; },
    dish: function () { return { r: 14, h: 36, parts: [prism(ring(5, 8), 0, 16, 0.3, 0.46)].concat(all([beam([0, 0, 15], [3, 0, 21], 1.4, 0.4), { v: ring(12, 13).map(function (p) { return [4 + p[0] * 0.5, p[1], 24 + p[0] * 0.8]; }).concat([[1, 0, 19]]), f: [ring(12, 1).map(function (_, i) { return i; })].concat(ring(12, 1).map(function (_, i) { return [i, (i + 1) % 12, 12]; })), s: 0.92 }, beam([4, 0, 23], [-5, 0, 32], 0.6, 'a')], { spin: 0.35 })) }; },
    rover: function () { return { r: 13, h: 18, drive: 9, parts: [-8, 0, 8].map(function (x) { return block(5, 15, 0, 5, 0.2, x, 0); }).concat([block(23, 10, 5, 9, 0.92), block(8, 12, 10, 11, 'a', -6, 0), beam([8, 0, 9], [8, 0, 17], 0.7, 0.4), ball(2, 18, 'lit', 8, 0)]) }; },
    /* castle */
    keep: function (a, n) { var h = [56, 42, 68][n % 3]; return { r: 17, h: h + 40, parts: [prism(ring(14, 14, Math.PI / 14), 0, h, 0.96, 0.78), windows(26.6, 26.6, h * 0.3, h * 0.8, 1, 2, 0, 0, 1), prism(ring(14, 16), h, h + 6, 1, 0.62), prism(ring(14, 15.5), h + 6, h + 30, 0.02, 'a'), beam([0, 0, h + 28], [0, 0, h + 42], 0.6, 0.2), mv({ v: [[0.6, 0, h + 41], [0.6, 0, h + 34], [12, 0, h + 37.5]], f: [[0, 1, 2]], s: 'a+', both: true }, { sway: 3 })] }; },
    wall: function () { var p = [block(50, 9, 0, 24, 0.72)]; [-21, -10.5, 0, 10.5, 21].forEach(function (x) { p.push(block(6, 9, 24, 30, 0.8, x, 0)); }); return { r: 25, h: 30, thin: true, parts: p }; },
    gate: function () { return { r: 25, h: 46, parts: [block(15, 17, 0, 40, 0.8, -16, 0), block(15, 17, 0, 40, 0.8, 16, 0), block(18, 11, 0, 31, 0.68), block(13, 0.8, 0, 20, 0.14, 0, 5.8), prism(ring(4, 11, 0.785), 40, 52, 0.02, 'a', -16, 0), prism(ring(4, 11, 0.785), 40, 52, 0.02, 'a', 16, 0)] }; },
    torch: function () { return { r: 6, h: 30, parts: [prism(ring(5, 1.6), 0, 20, 1.2, 0.3), mv(prism(ring(6, 3.6), 20, 32, 0.05, 'a'), { flick: 1, c: [0, 0, 20] }), mv(prism(ring(5, 2), 20, 27, 0.05, 'lit'), { flick: 1.5, c: [0, 0, 20] })] }; },
    /* sky */
    balloon: function (a, n) { return { r: 17, h: 66, hover: 18 + n % 3 * 12, parts: [block(8, 8, 0, 7, 0.4), beam([-3, 0, 7], [-7, 0, 18], 0.4, 0.2), beam([3, 0, 7], [7, 0, 18], 0.4, 0.2), prism(ring(14, 7), 16, 26, 2, 'a+'), prism(ring(14, 14), 26, 33, 1.2, a ? 'a' : 0.94), prism(ring(14, 16.8), 33, 41, 1, 'a'), prism(ring(14, 16.8), 41, 49, 0.82, a ? 'a' : 0.94), prism(ring(14, 13.8), 49, 55, 0.35, 'a+')] }; },
    cloud: function (a, n) { return { r: 26, h: 22, hover: 4 + n % 2 * 8, drift: 1, parts: [ball(11, 10, 0.94, -12, 0), ball(14, 13, 1, 2, 0), ball(9, 9, 0.96, 15, 2), ball(8, 8, 0.98, -2, 8)] }; },
    blimp: function () { return { r: 25, h: 60, hover: 30, drive: 15, parts: [ball(10, 16, 'a', -13, 0), ball(12, 16, 'a', -5, 0), ball(12.5, 16, 'a', 3, 0), ball(10, 16, 'a+', 12, 0), block(12, 5, 0, 5, 0.9, 0, 0), block(9, 1, 14, 27, 0.5, -23, 0)] }; },
    island: function () { return { r: 25, h: 40, hover: 6, parts: [prism(ring(8, 9), -14, 2, 2.5, 0.5), prism(ring(8, 23), 2, 7, 1, 'a'), prism(ring(5, 2.4), 7, 18, 0.8, 0.34, -7, 0), mv(ball(9, 24, 0.6, -7, 0), { sway: 1 }), block(12, 10, 7, 15, 0.94, 8, 3), gable(15, 13, 14, 22, 0.36, 8, 3)] }; }
  };
  function fan(n, r, z0, z1, shades) {          // a cone made of colored slices, like an umbrella or a tent
    var p = [];
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; p.push({ v: [[0, 0, z1], [Math.cos(a) * r, Math.sin(a) * r, z0], [Math.cos(b) * r, Math.sin(b) * r, z0]], f: [[0, 1, 2]], s: shades[i % shades.length], both: true }); }
    return p;
  }
  var MORE = {
    umbrella: function (a) { return { r: 18, h: 34, parts: [beam([0, 0, 0], [0, 0, 31], 0.8, 0.3)].concat(all(fan(8, 18, 25, 33, [a ? 'a' : 'a+', 1]), { sway: 0.3 })) }; },
    towel: function (a) { return { r: 13, h: 1, flat: true, parts: [block(24, 13, 0, 0.6, a ? 'a' : 'a+'), block(24, 3, 0, 0.8, 1), block(24, 1.4, 0, 0.8, 1, 0, -4)] }; },
    sandcastle: function () { var p = [block(22, 22, 0, 9, 0.88)]; [[-10, -10], [10, -10], [10, 10], [-10, 10]].forEach(function (q) { p.push(prism(ring(8, 4), 0, 17, 1, 0.9, q[0], q[1]), prism(ring(8, 4.6), 17, 19, 1, 0.82, q[0], q[1])); }); p.push(block(8, 8, 9, 22, 0.92), beam([0, 0, 22], [0, 0, 32], 0.4, 0.3), mv({ v: [[0.4, 0, 31], [0.4, 0, 26], [8, 0, 28.5]], f: [[0, 1, 2]], s: 'a', both: true }, { sway: 3 })); return { r: 16, h: 32, parts: p }; },
    crab: function () { return { r: 9, h: 8, hops: 1, drift: 1, parts: [prism(ring(10, 6, 0, 0.7), 1, 5, 0.75, 'a'), mv(ball(2.6, 4, 'a+', -8, 3), { wag: 0.4 }), mv(ball(2.6, 4, 'a+', 8, 3), { wag: 0.4 }), mv(ball(1.2, 7, 0, -2, 3.6), { face: 1, on: [0, 0, 3] }), mv(ball(1.2, 7, 0, 2, 3.6), { face: 1, on: [0, 0, 3] })] }; },
    beachball: function () { return { r: 7, h: 12, hops: 1, parts: [ball(6, 6, 'a'), mv(ball(2.6, 9, 1, -1.5, -1.5), {})] }; },
    surfboard: function () { return { r: 14, h: 1, flat: true, parts: [prism(ring(14, 14, 0, 0.3), 0, 1.2, 1, 'a'), block(20, 1, 0, 1.4, 1)] }; },
    volcano: function () { return { r: 40, h: 54, parts: [prism(ring(10, 40, 0.2), 0, 30, 0.42, 0.42), prism(ring(10, 16.8, 0.2), 30, 42, 0.72, 0.36), mv(prism(ring(10, 11, 0.2), 41, 42, 1, 'lit'), { breathe: 0.06 }), beam([4, 10, 42], [12, 30, 8], 1.6, 'lit'), { puff: [0, 0, 46, 8, 56], s: 0.55 }] }; },
    lavapool: function () { return { r: 15, h: 1, flat: true, parts: [disc(15, 0.25, 0.8), mv(disc(11, 'lit', 0.78, 0.6), { breathe: 0.06 })] }; },
    deadtree: function () { return { r: 10, h: 36, parts: [beam([0, 0, 0], [1, 0, 26], 1.8, 0.3), beam([1, 0, 18], [10, 2, 30], 0.9, 0.3), beam([1, 0, 22], [-8, -3, 34], 0.9, 0.3), beam([1, 0, 26], [3, 6, 36], 0.7, 0.3)] }; },
    vent: function () { return { r: 8, h: 30, parts: [prism(ring(7, 8), 0, 5, 0.45, 0.36), mv(disc(3, 'lit', 1, 5), {}), { puff: [0, 0, 6, 4, 30], s: 0.8 }] }; },
    chalet: function (a) { return { r: 22, h: 38, parts: [block(30, 24, 0, 18, a ? 'a' : 0.66), windows(30, 24, 5, 15, 3, 1), block(6, 0.8, 0, 11, 0.25, 0, 12.4), block(5, 5, 18, 36, 0.5, -8, -5), gable(37, 31, 17, 34, 1), { puff: [-8, -5, 37, 3.5, 26], s: 0.9 }] }; },
    xmastree: function () {
      var p = [prism(ring(5, 3), 0, 8, 1, 0.34), mv(prism(ring(8, 14), 7, 24, 0.3, 0.42), { sway: 0.4 }), mv(prism(ring(8, 11), 18, 35, 0.25, 0.48), { sway: 0.6 }), mv(prism(ring(8, 7), 29, 48, 0.02, 0.54), { sway: 0.8 }), mv(prism(ring(5, 3, 0, 1), 47, 52, 0.02, 'lit'), { sway: 0.8 })];
      [[9, 0, 12], [-6, 7, 14], [-4, -9, 20], [7, 4, 25], [-6, 2, 31], [3, -5, 36]].forEach(function (q, i) { p.push(mv(ball(1.6, q[2], 'lit', q[0], q[1]), { blink: 1.5 + i % 3 })); });
      return { r: 14, h: 52, parts: p };
    },
    sled: function () { return { r: 11, h: 7, parts: [beam([-10, -4, 0.6], [10, -4, 0.6], 0.6, 0.3), beam([-10, 4, 0.6], [10, 4, 0.6], 0.6, 0.3), beam([10, -4, 0.6], [12, -4, 3], 0.6, 0.3), beam([10, 4, 0.6], [12, 4, 3], 0.6, 0.3), block(18, 10, 2.5, 4.5, 'a')] }; },
    bonsai: function () { return { r: 14, h: 30, parts: [block(15, 11, 0, 6, 'a'), block(16, 12, 6, 7, 0.4), beam([0, 0, 7], [4, 0, 16], 1.6, 0.34), beam([4, 0, 16], [-2, 0, 22], 1.3, 0.34), mv(prism(ring(10, 11, 0, 0.7), 19, 24, 0.75, 0.56, 3, 0), { sway: 0.5 }), mv(prism(ring(10, 8, 0, 0.7), 25, 29, 0.7, 0.64, -3, 0), { sway: 0.7 })] }; },
    lantern: function () { return { r: 8, h: 26, parts: [prism(ring(6, 7), 0, 3, 0.9, 0.62), block(4, 4, 3, 12, 0.62), block(10, 10, 12, 13, 0.58), block(8, 8, 13, 19, 0.66), mv(block(8.4, 4, 14.5, 17.5, 'lit'), { blink: 9 }), block(4, 8.4, 14.5, 17.5, 'lit'), prism(ring(4, 9, 0.785), 19, 24, 0.12, 0.5), prism(ring(6, 1.6), 24, 26.5, 0.4, 0.5)] }; },
    torii: function () { return { r: 20, h: 36, thin: true, parts: [block(3.4, 3.4, 0, 31, 'a', -13, 0), block(3.4, 3.4, 0, 31, 'a', 13, 0), block(34, 3.4, 24, 26.6, 'a'), block(40, 5, 30, 33, 'a'), block(42, 6, 33, 35.5, 0.2), block(3, 2, 26.6, 30, 'a')] }; },
    pagoda: function () { var p = [], w = 24, z = 0; for (var t = 0; t < 3; t++) { p.push(block(w, w, z, z + 10, 0.92), windows(w, w, z + 3, z + 8, 2, 1), prism(ring(4, w * 0.92, 0.785), z + 10, z + 14, 0.62, 'a')); z += 14; w *= 0.76; } p.push(beam([0, 0, z], [0, 0, z + 12], 0.6, 0.3)); return { r: 18, h: z + 12, parts: p }; },
    ferris: function () {
      var c = [0, 0, 46], p = [beam([-12, -5, 0], [0, -3, 46], 1.2, 0.36), beam([12, -5, 0], [0, -3, 46], 1.2, 0.36), beam([-12, 5, 0], [0, 3, 46], 1.2, 0.36), beam([12, 5, 0], [0, 3, 46], 1.2, 0.36)], rim = [];
      for (var i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2; rim.push([Math.cos(a) * 30, 0, 46 + Math.sin(a) * 30]); }
      rim.forEach(function (q, i) { var n = rim[(i + 1) % 8]; p.push(mv(beam(c, q, 0.5, 0.3), { wheel: 0.35, c: c }), mv(beam(q, n, 0.8, 'a'), { wheel: 0.35, c: c }), mv(block(6, 5, q[2] - 6, q[2], i % 2 ? 'a+' : 1, q[0], 0), { wheel: 0.35, c: c })); });
      return { r: 32, h: 78, parts: p };
    },
    carousel: function () { var p = [prism(ring(12, 21), 0, 3, 1, 0.86)], up = []; for (var i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2, x = Math.cos(a) * 15, y = Math.sin(a) * 15; up.push(beam([x, y, 3], [x, y, 21], 0.5, 0.6), block(6, 3, 8, 12, i % 2 ? 'a' : 1, x, y)); } up = up.concat(fan(12, 23, 20, 31, ['a', 1]), [beam([0, 0, 3], [0, 0, 34], 1.2, 0.8)]); return { r: 23, h: 34, parts: p.concat(all(up, { spin: 0.6 })) }; },
    stripetent: function (a) { return { r: 19, h: 38, parts: [prism(ring(12, 18), 0, 14, 1, 0.92)].concat(fan(12, 19, 14, 32, [a ? 'a' : 'a+', 1]), [beam([0, 0, 32], [0, 0, 38], 0.4, 0.3), mv({ v: [[0.4, 0, 38], [0.4, 0, 34], [7, 0, 36]], f: [[0, 1, 2]], s: 'a', both: true }, { sway: 3 }), block(8, 0.8, 0, 10, 0.2, 0, 18.4)]) }; },
    cart: function () { return { r: 12, h: 22, parts: [block(18, 10, 3, 12, 0.9), windows(18, 10, 5, 10, 2, 1), ball(2.6, 2.6, 0.2, -6, 5.5), ball(2.6, 2.6, 0.2, 6, 5.5), beam([-8, 0, 12], [-8, 0, 18], 0.4, 0.3), beam([8, 0, 12], [8, 0, 18], 0.4, 0.3), gable(22, 14, 17, 22, 'a')] }; },
    flag: function () { return { r: 6, h: 34, parts: [beam([0, 0, 0], [0, 0, 32], 0.5, 0.3), mv({ v: [[0.5, 0, 32], [0.5, 0, 24], [13, 0, 28]], f: [[0, 1, 2]], s: 'a', both: true }, { sway: 3 })] }; }
  };
  function deckOn(w, z) {                                          // a platform on four legs in the water
    var a = w / 2 - 4, p = [[-a, -a], [a, -a], [a, a], [-a, a]].map(function (q) { return prism(ring(8, 3), 0, z - 3, 1, 0.5, q[0], q[1]); });
    p.push(beam([-a, a, 4], [a, a, z - 5], 0.8, 0.5), beam([a, -a, 4], [a, a, z - 5], 0.8, 0.5), block(w, w, z - 3, z, 0.66));
    return p;
  }

  /* What a thing does when tapped on the menu. jump: how high it hops. fx: its sound. bits: what flies off.
     gust: shakes in the wind. rush: spins up. flare: burns or smokes harder. lights: all windows on. rise: floats up. launch: takes off and comes back. */
  var leaves = { n: 9, z: 34, spread: 26, up: 10, fall: 45, r: 2.2, s: 'a+' }, snow = { n: 12, z: 24, spread: 34, up: 50, fall: 110, r: 2.2, s: 1 };
  var sparks = { n: 10, z: 18, spread: 26, up: 85, fall: 90, r: 1.6, s: 'lit' }, spray = { n: 10, z: 2, spread: 34, up: 75, fall: 170, r: 1.9, s: 1 };
  var pop = { n: 12, z: 26, spread: 44, up: 80, fall: 130, r: 2.1, s: 'a' }, smoke = { n: 8, z: 2, spread: 40, up: 12, fall: -6, r: 5, s: 0.9 };
  var REACT2 = {
    umbrella: { gust: 1, jump: 6, fx: 'rustle' }, towel: { fx: 'rustle' }, sandcastle: { jump: 5, fx: 'thump', bits: { n: 12, z: 10, spread: 30, up: 50, fall: 120, r: 2, s: 0.9 } }, crab: { jump: 14, fx: 'boing' }, beachball: { jump: 36, fx: 'boing' }, surfboard: { fx: 'splash', bits: { n: 10, z: 2, spread: 34, up: 75, fall: 170, r: 1.9, s: 1 } },
    volcano: { flare: 1, jump: 3, fx: 'launch', bits: { n: 16, z: 44, spread: 40, up: 120, fall: 120, r: 2.4, s: 'lit' } }, lavapool: { fx: 'fire', bits: { n: 10, z: 2, spread: 22, up: 60, fall: 110, r: 1.8, s: 'lit' } }, deadtree: { gust: 1, jump: 4, fx: 'rustle' }, vent: { flare: 1, fx: 'whirr' },
    chalet: { lights: 1, flare: 1, fx: 'bell' }, xmastree: { lights: 1, gust: 1, fx: 'sparkle', bits: { n: 12, z: 26, spread: 30, up: 50, fall: 110, r: 2.2, s: 1 } }, sled: { jump: 10, fx: 'boing' },
    bonsai: { gust: 1, fx: 'rustle' }, lantern: { lights: 1, fx: 'ding' }, torii: { jump: 3, fx: 'bell' }, pagoda: { lights: 1, jump: 3, fx: 'bell' },
    ferris: { rush: 6, fx: 'whirr', bits: { n: 12, z: 60, spread: 40, up: 50, fall: 90, r: 2, s: 'a' } }, carousel: { rush: 8, fx: 'sparkle' }, stripetent: { jump: 6, fx: 'boing' }, cart: { lights: 1, jump: 6, fx: 'honk' }, flag: { gust: 1, fx: 'rustle' }
  };
  var REACT = {
    tree: { gust: 1, fx: 'rustle', bits: leaves }, bush: { gust: 1, fx: 'rustle', bits: leaves }, flowers: { gust: 1, fx: 'rustle', bits: leaves }, palm: { gust: 1, fx: 'rustle', bits: leaves }, pine: { gust: 1, fx: 'rustle', bits: leaves },
    pond: { fx: 'splash', bits: spray }, lamp: { fx: 'ding', lights: 1 }, cactus: { jump: 10, fx: 'boing' },
    cat: { jump: 22, fx: 'meow' }, nap: { jump: 7, fx: 'meow' }, yarn: { jump: 30, fx: 'boing' }, post: { gust: 1, jump: 4, fx: 'rustle' }, cathouse: { jump: 8, fx: 'meow' }, bowl: { jump: 12, fx: 'ding' },
    house: { lights: 1, flare: 1, fx: 'ding' }, church: { lights: 1, jump: 3, fx: 'bell' }, barn: { jump: 8, fx: 'baa' }, sheep: { jump: 20, fx: 'baa' }, mill: { rush: 16, fx: 'whirr' }, well: { fx: 'splash', bits: { n: 8, z: 10, spread: 18, up: 80, fall: 170, r: 1.8, s: 1 } },
    lighthouse: { lights: 1, fx: 'horn' }, boat: { jump: 6, fx: 'splash', bits: spray }, ship: { jump: 4, fx: 'horn', bits: spray }, buoy: { jump: 10, fx: 'ding', bits: spray }, pier: { fx: 'splash', bits: spray }, iceberg: { jump: 5, fx: 'splash', bits: spray },
    derrick: { lights: 1, fx: 'whirr', bits: sparks }, flare: { flare: 1, fx: 'fire', bits: { n: 10, z: 74, spread: 26, up: 60, fall: 60, r: 1.8, s: 'lit' } }, chopper: { rise: 46, rush: 20, fx: 'whirr' }, crane: { rush: 1.4, fx: 'whirr' }, tanks: { jump: 4, fx: 'ding' }, helipad: { jump: 3, fx: 'ding' },
    tent: { gust: 1, jump: 8, fx: 'rustle' }, fire: { flare: 1, fx: 'fire', bits: sparks },
    tower: { lights: 1, jump: 3, fx: 'ding' }, shop: { lights: 1, jump: 5, fx: 'ding' }, sign: { jump: 6, fx: 'ding' }, car: { jump: 9, fx: 'honk' }, truck: { jump: 7, fx: 'honk' }, rover: { jump: 16, fx: 'honk' },
    hall: { lights: 1, fx: 'whirr' }, stack: { flare: 1, fx: 'horn' }, gear: { rush: 12, fx: 'whirr' },
    peak: { jump: 3, fx: 'rustle', bits: { n: 14, z: 60, spread: 40, up: 20, fall: 90, r: 2.4, s: 1 } }, igloo: { jump: 5, fx: 'rustle', bits: snow }, snowman: { jump: 14, fx: 'boing', bits: snow }, penguin: { jump: 24, fx: 'boing' },
    pyramid: { jump: 3, fx: 'sparkle', bits: { n: 12, z: 40, spread: 36, up: 60, fall: 100, r: 1.8, s: 'a+' } }, obelisk: { jump: 5, fx: 'sparkle' },
    rocket: { launch: 1, fx: 'launch', bits: smoke }, dome: { lights: 1, jump: 5, fx: 'ding' }, crater: { fx: 'boing', bits: { n: 9, z: 4, spread: 26, up: 70, fall: 60, r: 2.2, s: 0.5 } }, dish: { rush: 10, fx: 'sparkle' },
    keep: { lights: 1, gust: 1, jump: 4, fx: 'bell' }, gate: { jump: 4, fx: 'bell' }, torch: { flare: 1, fx: 'fire', bits: sparks },
    balloon: { rise: 60, fx: 'fire' }, cloud: { fx: 'splash', rise: 8, bits: { n: 14, z: 4, spread: 24, up: 0, fall: 150, r: 1.5, s: 'a' } }, blimp: { rise: 40, fx: 'whirr' }, island: { rise: 26, gust: 1, fx: 'sparkle', bits: leaves }
  };

  /* ground: texture under everything. zones: bands around the board, [from, to, texture], distances from its edge.
     far: what stands further out, all the way to the edge of the view. */
  var LOOK = {
    'Park': ['grass', [[10, 26, 'path']], 'tree tree bush pine tree stones bush tree'],
    'Cat garden': ['grass', [[8, 24, 'plank']], 'tree bush flowers tree bush stones'],
    'Farm': ['field', [[8, 22, 'path']], 'tree hay tree sheep tree fence'],
    'Village': ['grass', [[8, 26, 'cobble']], 'tree house tree bush tree well'],
    'Harbor': ['water', [[0, 22, 'plank']], 'buoy boat buoy ship'],
    'Camp': ['meadow', [[10, 24, 'path']], 'pine pine pine rock pine logs'],
    'City': ['cobble', [], 'tower tower shop tower sign'],
    'Oil rig': ['water', [[0, 12, 'steel']], 'buoy buoy ship'],
    'Factory': ['asphalt', [], 'stack crates hall stack'],
    'Mountains': ['rock', [[6, 26, 'meadow']], 'peak pine peak pine rock'],
    'Desert': ['sand', [[6, 18, 'path']], 'cactus rock palm pyramid cactus'],
    'Arctic': ['water', [[0, 40, 'snow']], 'iceberg iceberg buoy'],
    'Moon': ['moon', [], 'crater rock crater dish'],
    'Castle': ['grass', [[4, 16, 'cobble']], 'tree keep tree wall tree'],
    'Sky': ['cloud', [], 'cloud balloon cloud cloud'],
    'Beach': ['water', [[0, 66, 'sand']], 'boat buoy buoy boat'],
    'Volcano': ['lava', [[6, 24, 'rock']], 'rock deadtree vent rock'],
    'Winter town': ['snow', [[8, 26, 'cobble']], 'pine xmastree pine chalet'],
    'Zen garden': ['zen', [[6, 20, 'path']], 'bonsai stones pine lantern'],
    'Carnival': ['grass', [[8, 30, 'checker']], 'tree lamp tree flag']
  };

  /* base: shade of the ground. kind: how the ground looks.
     Sides list things evenly from one corner to the other; * marks the one in the accent color. */
  var PLACES = [
    [{ name: 'Park', base: 0.86, n: 'tree bush tree* flowers tree lamp tree', s: 'bush tree pond bench flowers tree', e: 'tree flowers tree stones tree', w: 'bush tree pond tree' },
     { name: 'Cat garden', base: 0.88, n: 'cathouse cat yarn post nap* bush', s: 'nap bowl cat* yarn nap flowers', e: 'cat* bush post cat', w: 'yarn cathouse cat nap' },
     { name: 'Farm', base: 0.85, n: 'tree barn silo sheep mill hay', s: 'sheep fence hay sheep fence tree', e: 'mill sheep hay tree', w: 'barn fence sheep silo' }],
    [{ name: 'Village', base: 0.86, n: 'house tree house* bush church tree', s: 'house well bush house* lamp tree', e: 'house tree house* lamp', w: 'tree house* well house' },
     { name: 'Harbor', base: 0.74, kind: 'sea', n: 'lighthouse buoy boat* ship buoy boat', s: 'boat buoy pier boat* buoy', e: 'ship buoy boat', w: 'boat* pier buoy boat' },
     { name: 'Camp', base: 0.84, n: 'pine tent* pine fire pine tent pine', s: 'logs pine tent* nap fire pine', e: 'pine tent pine logs', w: 'tent* pine fire pine' }],
    [{ name: 'City', base: 0.8, kind: 'road', n: 'tower tower car* sign tower* shop tower', s: 'shop car sign shop car* tower', e: 'tower car tower* shop', w: 'tower shop car* tower' },
     { name: 'Oil rig', base: 0.7, kind: 'sea', n: 'derrick buoy crane flare chopper', s: 'ship buoy tanks helipad', e: 'flare tanks buoy', w: 'crane ship buoy' },
     { name: 'Factory', base: 0.82, kind: 'road', n: 'stack hall truck stack gear stack', s: 'crates truck hall gear crates', e: 'stack gear hall', w: 'hall crates stack' }],
    [{ name: 'Mountains', base: 0.86, n: 'peak pine peak* pine pine peak', s: 'pine rock pine peak pine rock', e: 'peak pine rock peak', w: 'pine peak* pine peak' },
     { name: 'Desert', base: 0.9, n: 'pyramid palm cactus obelisk pyramid', s: 'cactus rock palm cactus obelisk', e: 'palm pyramid cactus', w: 'obelisk cactus palm rock' },
     { name: 'Arctic', base: 0.8, kind: 'sea', n: 'iceberg penguin igloo iceberg snowman penguin', s: 'penguin snowman penguin iceberg penguin', e: 'igloo penguin iceberg', w: 'iceberg snowman penguin iceberg' }],
    [{ name: 'Moon', base: 0.8, kind: 'stars', n: 'crater dish rocket rover dome', s: 'dome rover rock crater dish', e: 'crater rock dome crater', w: 'dome crater rocket rock' },
     { name: 'Castle', base: 0.8, n: 'keep wall keep gate keep wall', s: 'torch tree gate torch wall', e: 'wall keep torch tree', w: 'keep torch wall keep' },
     { name: 'Sky', base: 0.9, kind: 'sky', n: 'cloud balloon* island cloud balloon', s: 'cloud balloon cloud island', e: 'balloon* cloud blimp', w: 'island cloud balloon*' }],
    [{ name: 'Beach', base: 0.86, kind: 'sea', n: 'palm umbrella* towel sandcastle umbrella palm', s: 'beachball crab towel* umbrella surfboard crab', e: 'umbrella palm crab', w: 'sandcastle umbrella* palm' },
     { name: 'Volcano', base: 0.58, n: 'volcano deadtree vent lavapool', s: 'rock lavapool deadtree vent rock', e: 'vent rock deadtree', w: 'lavapool volcano' },
     { name: 'Winter town', base: 0.95, n: 'chalet xmastree* chalet lamp chalet', s: 'snowman sled xmastree chalet* lamp', e: 'chalet snowman xmastree', w: 'xmastree chalet sled' },
     { name: 'Zen garden', base: 0.9, n: 'pagoda bonsai lantern torii* bonsai', s: 'stones lantern pond bonsai lantern', e: 'torii bonsai stones', w: 'lantern pagoda stones' },
     { name: 'Carnival', base: 0.84, n: 'ferris stripetent* flag cart balloon', s: 'carousel cart stripetent lamp', e: 'stripetent* flag cart', w: 'cart carousel' }]
  ];

  /* ---------- life: things that travel round the board on a loop ----------
     Each faces +x and is turned along its way. loop: { d: distance from the board's edge, v: speed,
     at: where it starts (0 to 1 round the loop), gap: how far behind the one in front, up: flying height }. */
  function legs(xs, ys, h, sh) { var p = []; xs.forEach(function (x) { ys.forEach(function (y) { p.push(mv(block(1.6, 1.6, 0, h, sh, x, y), { run: h, ph: x > 0 === y > 0 ? 0 : Math.PI })); }); }); return p; }
  function wheel(r, w, x, y, zc, sh) {                             // a disc standing up, its axle across the way
    var n = 10, v = [], f = [], i;
    for (i = 0; i < n; i++) { var a = Math.PI * 2 * i / n; v.push([x + Math.cos(a) * r, y - w / 2, zc + Math.sin(a) * r]); }
    for (i = 0; i < n; i++) { var b = Math.PI * 2 * i / n; v.push([x + Math.cos(b) * r, y + w / 2, zc + Math.sin(b) * r]); }
    for (i = 0; i < n; i++) f.push([i, (i + 1) % n, n + (i + 1) % n, n + i]);
    f.push(ring(n, 1).map(function (_, k) { return k; }), ring(n, 1).map(function (_, k) { return n + k; }));
    return { v: v, f: f, s: sh };
  }
  function wheels(xs, w) { var p = []; xs.forEach(function (x) { [-1, 1].forEach(function (sd) { p.push(wheel(1.8, 1.2, x, sd * (w / 2 - 0.4), 2, 0.15)); }); }); return p; }
  var BODY = {
    engine: function () { return { r: 12, h: 20, parts: wheels([-7, 0, 7], 10).concat([block(15, 10, 3, 10, 'a', 4.5, 0), block(9, 11, 3, 17, 0.3, -7.5, 0), block(11, 13, 17, 18.5, 0.2, -7.5, 0), prism(ring(10, 4.6), 10, 11, 1, 0.25, 3, 0), prism(ring(8, 2.2), 11, 17, 1.2, 0.2, 8.5, 0), block(0.6, 3, 5, 7, 'lit', 12.3, 0), mv({ puff: [8, 0, 18, 3, 24], s: 0.95 }, {})]) }; },
    wagon: function (a, n) { return { r: 12, h: 14, parts: wheels([-6, 6], 10).concat([block(20, 10, 3, 9, n % 2 ? 0.86 : 'a+'), block(18, 8, 9, 13, n % 2 ? 'a' : 0.95)]) }; },
    coach: function (a, n) { return { r: 12, h: 15, parts: wheels([-7, 7], 10).concat([block(22, 10, 3, 13, n % 2 ? 0.92 : 'a+'), windows(22, 10, 6, 11, 4, 1), block(23, 11, 13, 14.5, 0.3)]) }; },
    cart: function (a, n) { return { r: 9, h: 12, parts: wheels([-4, 4], 8).concat([block(14, 9, 3, 7, n % 2 ? 'a' : 'a+'), block(2, 9, 7, 12, 0.9, -6, 0)]) }; },
    mine: function (a, n) { return { r: 8, h: 11, parts: wheels([-3.5, 3.5], 7).concat([prism([[-7, -4.5], [7, -4.5], [7, 4.5], [-7, 4.5]], 3, 9, 1.15, 0.35), mv(ball(3, 9.5, 'lit', -1.5, 0), {}), ball(2.4, 10, 0.5, 2.5, 1)]) }; },
    tram: function () { return { r: 15, h: 18, parts: wheels([-9, 9], 10).concat([block(30, 10, 3, 15, 'a'), windows(30, 10, 8, 13, 6, 1), block(30, 11, 15, 16.5, 0.92), beam([0, 0, 16.5], [-6, 0, 24], 0.4, 0.2), block(0.6, 3, 5, 7, 'lit', 15.3, 0)]) }; },
    tractor: function () { return { r: 10, h: 15, trot: 0.4, parts: [wheel(5, 2.6, -5, -5.4, 5, 0.15), wheel(5, 2.6, -5, 5.4, 5, 0.15), wheel(2.8, 1.8, 6, -4.9, 2.8, 0.15), wheel(2.8, 1.8, 6, 4.9, 2.8, 0.15), block(18, 8, 3, 8, 'a'), block(7, 8, 8, 15, 0.9, -5, 0), block(8, 9, 15, 16, 'a', -5, 0), prism(ring(6, 1.2), 8, 14, 1, 0.2, 5, 0), mv({ puff: [5, 0, 15, 2.2, 16], s: 0.9 }, {})] }; },
    dog: function () { return { r: 8, h: 14, trot: 1.6, parts: legs([-4, 4], [-1.8, 1.8], 5, 0.35).concat([block(12, 5, 5, 10, 0.62), ball(3.4, 12.5, 0.66, 8.6, 0), ball(1.6, 11.6, 0.3, 11.8, 0), mv(ball(1.4, 15.4, 0.35, 7.6, -2.2), { face: 1, on: [8.6, 0, 12.5] }), mv(ball(1.4, 15.4, 0.35, 7.6, 2.2), { face: 1, on: [8.6, 0, 12.5] }), mv(beam([-6, 0, 9], [-10, 0, 14], 0.8, 0.62), { sway: 4 })]) }; },
    runcat: function () { return { r: 7, h: 13, trot: 1.4, parts: legs([-3.5, 3.5], [-1.5, 1.5], 4, 'a').concat([block(10, 4.4, 4, 8.4, 'a'), ball(3.2, 10.6, 'a', 7.4, 0), prism(ring(3, 1.3, 1.57), 13, 15.6, 0.05, 'a', 7.2, -1.7), prism(ring(3, 1.3, 1.57), 13, 15.6, 0.05, 'a', 7.2, 1.7), mv(beam([-5, 0, 8], [-8, 0, 15], 0.7, 'a+'), { sway: 3 })]) }; },
    mouse: function () { return { r: 4, h: 5, trot: 0.8, parts: [ball(2.6, 2.6, 0.7), ball(1.6, 3.2, 0.72, 2.8, 0), ball(1, 5, 0.85, 2.2, -1.3), ball(1, 5, 0.85, 2.2, 1.3), beam([-2.4, 0, 1.6], [-7, 0, 1], 0.3, 0.6)] }; },
    hen: function (a, n) { return { r: 5, h: 10, trot: 0.9, parts: [block(1, 1, 0, 3, 0.6, -0.5, -1), block(1, 1, 0, 3, 0.6, -0.5, 1), ball(3.6, 5.5, n % 2 ? 0.98 : 0.6), ball(2.2, 8.5, n % 2 ? 0.98 : 0.6, 2.4, 0), ball(1, 10.4, 'a', 2.4, 0), prism(ring(3, 0.8), 8, 8.6, 0.2, 'a+', 4.6, 0)] }; },
    deer: function () { return { r: 10, h: 22, trot: 2.4, parts: legs([-5, 5], [-2, 2], 9, 0.5).concat([block(14, 6, 9, 15, 0.62), beam([6, 0, 14], [8, 0, 19], 1.6, 0.62), ball(2.8, 20, 0.66, 9.5, 0), beam([8, -1, 22], [7, -4, 27], 0.4, 0.4), beam([8, 1, 22], [7, 4, 27], 0.4, 0.4), ball(1.6, 15, 1, -7.5, 0)]) }; },
    goat: function () { return { r: 8, h: 16, trot: 2, parts: legs([-4, 4], [-1.8, 1.8], 6, 0.4).concat([block(11, 5.4, 6, 11, 0.96), ball(3, 13, 0.92, 6.5, 0), beam([6, -1, 15], [3, -2, 18], 0.5, 0.3), beam([6, 1, 15], [3, 2, 18], 0.5, 0.3)]) }; },
    camel: function () { return { r: 12, h: 26, trot: 0.9, parts: legs([-5, 5], [-2, 2], 11, 0.6).concat([block(15, 6, 11, 17, 0.72), ball(4.6, 19, 0.74, -2, 0), beam([7, 0, 15], [10, 0, 23], 1.6, 0.72), block(6, 3.4, 22, 25, 0.74, 11, 0)]) }; },
    bear: function () { return { r: 11, h: 15, trot: 0.6, parts: legs([-5, 5], [-2.6, 2.6], 5, 0.98).concat([ball(7, 9, 1, -2, 0), ball(6, 9.5, 1, 4, 0), ball(4, 11, 1, 9, 0), ball(1.4, 14, 1, 7.6, -2.6), ball(1.4, 14, 1, 7.6, 2.6), ball(1, 11, 0.1, 12.8, 0)]) }; },
    horse: function () { return { r: 12, h: 30, trot: 2.2, parts: legs([-5, 5], [-2, 2], 9, 0.4).concat([block(15, 6, 9, 15, 0.46), beam([6, 0, 14], [9, 0, 21], 2, 0.46), block(7, 3.4, 19, 22.5, 0.46, 11, 0), mv(beam([-7, 0, 14], [-10, 0, 8], 0.9, 0.2), { sway: 2 }), block(5, 5, 15, 23, 'a', -1, 0), ball(2.6, 26, 0.86, -1, 0), beam([0, 3, 21], [14, 3, 26], 0.4, 0.6), block(0.4, 4, 24, 27, 'a+', 13, 4.6)]) }; },
    boat2: function () { return { r: 14, h: 9, float: 1, parts: [prism([[-12, -5], [6, -5], [13, 0], [6, 5], [-12, 5]], 0, 5, 1.12, 0.95), block(12, 8, 5, 6, 'a', -3, 0), block(6, 6, 6, 11, 0.9, -5, 0), block(7, 7, 11, 12, 'a', -5, 0)] }; },
    sail: function () { return { r: 12, h: 30, float: 1, parts: [prism([[-10, -4], [5, -4], [11, 0], [5, 4], [-10, 4]], 0, 5, 1.1, 'a'), prism(ring(5, 0.6), 5, 30, 1, 0.3), { v: [[0.5, 0, 7], [0.5, 0, 29], [-9, 0, 8]], f: [[0, 1, 2]], s: 1, both: 1 }, { v: [[2, 0, 7], [2, 0, 25], [9, 0, 8]], f: [[0, 1, 2]], s: 0.92, both: 1 }] }; },
    seal: function () { return { r: 6, h: 7, float: 2, parts: [ball(4, 1.5, 0.3), ball(3, 4.5, 0.32, 3, 0), ball(0.9, 5.6, 0.1, 5.6, 0)] }; },
    bird: function (a, n) { return { r: 6, h: 6, parts: [ball(2.2, 0, n % 3 ? 0.95 : 'a', 0, 0), ball(1.4, 1, n % 3 ? 0.95 : 'a', 2.6, 0), prism(ring(3, 0.6), 0.6, 1.2, 0.2, 'a+', 4.2, 0), mv({ v: [[-1.5, 0, 0.5], [1.5, 0, 0.5], [-0.5, -8, 0.5]], f: [[0, 1, 2]], s: 0.88, both: 1 }, { flap: 1 }), mv({ v: [[-1.5, 0, 0.5], [1.5, 0, 0.5], [-0.5, 8, 0.5]], f: [[0, 1, 2]], s: 0.88, both: 1 }, { flap: 1 })] }; },
    bat: function () { return { r: 6, h: 6, parts: [ball(2, 0, 0.12), ball(0.6, 1.4, 'lit', 1.6, -0.8), ball(0.6, 1.4, 'lit', 1.6, 0.8), mv({ v: [[-1.5, 0, 0.5], [1.5, 0, 0.5], [0, -7, 1.5], [-2, -5, 0]], f: [[0, 1, 2, 3]], s: 0.18, both: 1 }, { flap: 1.7 }), mv({ v: [[-1.5, 0, 0.5], [1.5, 0, 0.5], [0, 7, 1.5], [-2, 5, 0]], f: [[0, 1, 2, 3]], s: 0.18, both: 1 }, { flap: 1.7 })] }; },
    plane: function () { return { r: 16, h: 10, parts: [block(22, 4.5, 0, 4.5, 0.96, 0, 0, 0.9), prism(ring(8, 2.2), 0, 4.2, 1, 0.96, 12.6, 0), block(7, 11.8, 1.5, 2.5, 'a', 1, -8.1), block(7, 11.8, 1.5, 2.5, 'a', 1, 8.1), block(4, 3.3, 2.5, 3.2, 'a', -9, -3.9), block(4, 3.3, 2.5, 3.2, 'a', -9, 3.9), block(4, 0.8, 4.1, 10, 'a', -9.5, 0), mv(ball(0.9, 2, 'lit', 1, -14), { blink: 1.2 }), mv(ball(0.9, 2, 'lit', 1, 14), { blink: 1.2 })] }; },
    ufo: function () { return { r: 13, h: 12, parts: [prism(ring(16, 12), 0, 2.4, 0.5, 0.75), prism(ring(16, 12), -1.2, 0, 1.25, 0.6), ball(5, 3.5, 'a+')].concat(ring(6, 10).map(function (q, i) { return mv(ball(1.2, -0.4, 'lit', q[0] * 1.27, q[1] * 1.27), { blink: 0.9 + i * 0.13 }); })) }; },
    sled: function () { return { r: 12, h: 12, trot: 1.6, parts: legs([-4, 4], [-1.8, 1.8], 5, 0.4).concat([block(11, 5, 5, 10, 0.4), ball(3.2, 12.4, 0.96, 7.6, 0), beam([-5.5, 0, 7], [-13, 0, 4], 0.3, 0.3), block(12, 6, 1.2, 5.6, 'a', -20, 0), block(14, 1, 0, 1.2, 0.3, -20, -2.6), block(14, 1, 0, 1.2, 0.3, -20, 2.6)]) }; },
    copter: function () { return { r: 16, h: 14, parts: [ball(6, 4, 'a'), beam([-4, 0, 5], [-17, 0, 7], 1.2, 'a'), block(1, 5, 5, 12, 0.4, -17, 0), block(12, 1, -3, -2, 0.3, 0, -4), block(12, 1, -3, -2, 0.3, 0, 4), beam([0, 0, 9], [0, 0, 12], 0.7, 0.3), mv(block(34, 1.8, 12, 12.5, 0.3), { spin: 16 })] }; }
  };
  /* Who lives where: [body, how many, loop]. A loop on rails or a dirt way also draws its track. */
  var LIFE = {
    'Park': [['dog', 1, { d: 128, v: 22, at: 0.5 }], ['dog', 1, { d: 7, v: 30 }], ['bird', 3, { d: 150, v: 34, up: 90 }]],
    'Cat garden': [['mouse', 1, { d: 7, v: 34, at: 0.06 }], ['runcat', 2, { d: 7, v: 34, gap: 26 }], ['bird', 2, { d: 140, v: 30, up: 80 }]],
    'Farm': [['tractor', 1, { d: 128, v: 12, dirt: 1 }], ['hen', 4, { d: 7, v: 9, gap: 13, dir: -1 }], ['bird', 2, { d: 160, v: 30, up: 95 }]],
    'Village': [['engine,wagon,wagon,coach', 1, { d: 128, v: 38, rail: 1 }], ['dog', 1, { d: 7, v: 26, dir: -1 }], ['bird', 3, { d: 150, v: 30, up: 90 }]],
    'Harbor': [['boat2', 1, { d: 128, v: 14, water: 1 }], ['sail', 1, { d: 152, v: 10, at: 0.5, water: 1, dir: -1 }], ['bird', 3, { d: 140, v: 32, up: 80 }]],
    'Camp': [['deer', 2, { d: 130, v: 20, gap: 30 }], ['bird', 2, { d: 150, v: 28, up: 95 }]],
    'City': [['plane', 1, { d: 170, v: 60, up: 150 }]],
    'Oil rig': [['copter', 1, { d: 160, v: 46, up: 110 }], ['boat2', 1, { d: 132, v: 16, water: 1, dir: -1 }], ['bird', 3, { d: 145, v: 32, up: 75 }]],
    'Factory': [['engine,wagon,wagon,wagon,wagon', 1, { d: 128, v: 32, rail: 1 }], ['plane', 1, { d: 180, v: 56, up: 150, dir: -1 }]],
    'Mountains': [['engine,coach,coach', 1, { d: 128, v: 34, rail: 1 }], ['goat', 2, { d: 7, v: 12, gap: 18 }], ['bird', 1, { d: 170, v: 26, up: 130 }]],
    'Desert': [['camel', 3, { d: 130, v: 9, gap: 30 }], ['bird', 1, { d: 160, v: 22, up: 120 }]],
    'Arctic': [['penguin', 3, { d: 7, v: 8, gap: 16 }], ['seal', 2, { d: 134, v: 12, water: 1, gap: 40 }], ['bird', 2, { d: 145, v: 28, up: 80 }]],
    'Moon': [['rover', 1, { d: 128, v: 10 }], ['ufo', 1, { d: 160, v: 40, up: 120 }]],
    'Castle': [['horse', 2, { d: 128, v: 22, gap: 36, dirt: 1 }], ['bird', 3, { d: 150, v: 30, up: 110 }]],
    'Sky': [['plane', 1, { d: 150, v: 56, up: 130 }], ['bird', 4, { d: 120, v: 30, up: 70, dir: -1 }]],
    'Beach': [['sail', 1, { d: 150, v: 10, water: 1 }], ['boat2', 1, { d: 128, v: 16, at: 0.5, water: 1, dir: -1 }], ['bird', 3, { d: 130, v: 30, up: 80 }]],
    'Volcano': [['bat', 4, { d: 140, v: 36, up: 90, gap: 14 }]],
    'Winter town': [['engine,coach,coach,coach', 1, { d: 128, v: 34, rail: 1 }], ['sled', 1, { d: 7, v: 24, dir: -1 }], ['bird', 2, { d: 150, v: 28, up: 95 }]],
    'Zen garden': [['bird', 2, { d: 150, v: 18, up: 100, gap: 20 }], ['runcat', 1, { d: 7, v: 14 }]],
    'Carnival': [['engine,cart,cart,cart,cart', 1, { d: 128, v: 30, rail: 1 }], ['balloon', 2, { d: 165, v: 8, up: 30, gap: 300 }]]
  };
  function life(name) {
    var out = [], n = 0;
    (LIFE[name] || []).forEach(function (row) {
      var kinds = row[0].split(','), many = row[1], o = row[2], count = kinds.length > 1 ? kinds.length : many;
      for (var i = 0; i < count; i++) {
        var w = kinds.length > 1 ? kinds[i] : kinds[0], m = BODY[w] ? BODY[w](false, i) : MAKE[w](false, i);
        m.kind = w; m.react = REACT[w] || { jump: w === 'bird' || w === 'bat' || w === 'plane' || w === 'ufo' || w === 'copter' ? 0 : 10, fx: 'boing' };
        delete m.drive; delete m.drift; delete m.hops; if (o.up) { delete m.hover; m.react = { rise: 20, fx: 'whirr' }; }
        var wide = 0; m.parts.forEach(function (q) { (q.v || []).forEach(function (c) { wide = Math.max(wide, Math.abs(c[1])); }); if (q.ball) wide = Math.max(wide, Math.abs(q.at[1]) + q.ball); });
        m.loop = { wide: wide * (o.up ? 1.25 : 1.45), d: o.d, v: o.v * (o.dir || 1), at: (o.at || 0) + n * 0.137, gap: i * (o.gap || (kinds.length > 1 ? 25 : 22)) * (o.up ? 1.25 : 1.45), up: o.up ? o.up + (i % 3) * 7 : 0, near: o.d < 40, rc: o.d < 40 ? o.d : 60, air: !!o.up, rail: o.rail, dirt: o.dirt };
        m.side = 'n'; m.along = 0; m.off = 0; m.turn = 0; m.phase = i * 1.3 + n; m.r = Math.min(m.r, 16);
        out.push(m);
      }
      n++;
    });
    return out;
  }
  function tracks(name) { var t = []; (LIFE[name] || []).forEach(function (r) { if (r[2].rail || r[2].dirt) t.push({ d: r[2].d, rc: 60, rail: !!r[2].rail }); }); return t; }
  PLACES.forEach(function (row) { row.forEach(function (p) { var l = LOOK[p.name]; p.tracks = tracks(p.name); p.ground = l[0]; p.zones = l[1]; p.far = l[2]; }); });
  for (var k in MORE) MAKE[k] = MORE[k];
  for (k in REACT2) REACT[k] = REACT2[k];

  root.Scenery = {
    count: 3, shop: 5,
    info: function (d, n) { return PLACES[d][n]; },
    /* along: position on that side of the board, -1 to 1. off: distance, 0 near to 1 far. */
    build: function (d, n) {
      var list = [], place = PLACES[d][n];
      ['n', 's', 'e', 'w'].forEach(function (side) {
        var row = place[side].split(' ').map(function (w, k) { return thing(w, k); });
        var wide = row.reduce(function (s, m) { return s + m.r * 2; }, 0), gap = Math.max(0, 400 - wide) / row.length, x = -200 + gap / 2, near = false;
        row.forEach(function (m, k) {
          near = !near;
          m.side = side; m.along = (x + m.r) / 200; x += m.r * 2 + gap;
          m.off = m.drive && place.kind === 'road' ? 0 : m.h > 45 ? 0.75 : near ? 0.3 : 0.65;
          m.turn = m.drive || m.thin ? (side === 'e' || side === 'w' ? Math.PI / 2 : 0) : 0;
          m.phase = k * 1.7 + 'nsew'.indexOf(side) * 2.3;
          list.push(m);
        });
      });
      // Further out: a loose grid with a little jitter, so things do not land on top of each other.
      var far = place.far.split(' '), seed = d * 131 + n * 17 + 5, roll = function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
      ['n', 'e', 's', 'w'].forEach(function (side, si) {
        for (var j = 0; j < 6; j++) {
          var m = thing(far[(j + si * 2) % far.length], j + si * 6);
          m.side = side; m.far = true; m.along = -1.55 + (j + 0.5) * 3.1 / 6 + (roll() - 0.5) * 0.22; m.off = 1.78 + (j % 2) * 0.56 + roll() * 0.16;
          m.turn = m.thin || m.drive ? (side === 'e' || side === 'w' ? Math.PI / 2 : 0) : roll() * 6.28; m.phase = j * 2.1 + si;
          list.push(m);
        }
      });
      return list.concat(life(place.name));
    }
  };
  function thing(w, k) {
    var m = MAKE[w.replace('*', '')](w.slice(-1) === '*', k);
    m.kind = w.replace('*', '');
    m.react = REACT[m.kind] || { jump: 16, fx: m.kind === 'crates' ? 'pop' : 'boing', bits: m.kind === 'crates' ? pop : null };
    return m;
  }
})(this);
