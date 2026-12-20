/* What stands around the board: one place per difficulty. Each prop is a list of simple solids.
   Units are the same as the board's. x, y: on the ground, z: up. Shade: 0 black to 1 white, 'a' is the accent color. */
(function (root) {
  'use strict';
  function ring(n, r, turn) {
    var p = [];
    for (var i = 0; i < n; i++) { var a = (turn || 0) + Math.PI * 2 * i / n; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return p;
  }
  /* A solid with the same outline at the bottom and top, the top scaled by `taper`. */
  function prism(base, z0, z1, taper, shade, x, y) {
    var n = base.length, v = [], f = [], i;
    x = x || 0; y = y || 0;
    base.forEach(function (p) { v.push([x + p[0], y + p[1], z0]); });
    base.forEach(function (p) { v.push([x + p[0] * taper, y + p[1] * taper, z1]); });
    for (i = 0; i < n; i++) f.push([i, (i + 1) % n, n + (i + 1) % n, n + i]);
    if (taper > 0.02) f.push(v.slice(n).map(function (_, k) { return n + k; }));
    return { v: v, f: f, s: shade };
  }
  function block(w, d, z0, z1, shade, x, y) { return prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], z0, z1, 1, shade, x, y); }
  function gable(w, d, z0, z1, shade) {
    var a = w / 2, b = d / 2;
    return { v: [[-a, -b, z0], [a, -b, z0], [a, b, z0], [-a, b, z0], [-a, 0, z1], [a, 0, z1]], f: [[0, 1, 5, 4], [3, 2, 5, 4], [0, 3, 4], [1, 2, 5]], s: shade };
  }
  function ball(r, z, shade, x, y) { return { ball: r, at: [x || 0, y || 0, z], s: shade }; }
  function disc(r, shade, squash) { return prism(ring(18, r).map(function (p) { return [p[0], p[1] * (squash || 1)]; }), 0, 1.5, 1, shade); }

  var MAKE = {
    tree: function (a) { return { r: 17, h: 52, parts: [prism(ring(6, 3.5), 0, 18, 1, 0.42), ball(16, 28, a ? 'a' : 0.6), ball(11, 41, a ? 'a+' : 0.7)] }; },
    bush: function () { return { r: 13, h: 18, parts: [ball(10, 7, 0.58, -4, 1), ball(8, 8, 0.68, 7, 2)] }; },
    pond: function () { return { r: 30, h: 2, flat: true, parts: [disc(30, 0.88, 0.62), disc(25, 0.72, 0.6)] }; },
    stones: function () { return { r: 15, h: 11, parts: [prism(ring(6, 9, 0.3), 0, 10, 0.6, 0.72, -5, 0), prism(ring(5, 6, 1), 0, 6, 0.6, 0.62, 9, 5)] }; },
    house: function (a) { return { r: 23, h: 38, parts: [block(32, 25, 0, 20, 0.93), block(6, 1.5, 0, 11, 0.4, -6, 12.8), block(7, 1.5, 8, 14, 0.5, 6, 12.8), block(5, 5, 20, 37, 0.62, 9, -5), gable(38, 31, 19, 37, a ? 'a' : 0.48)] }; },
    barn: function () { return { r: 25, h: 34, parts: [block(40, 24, 0, 17, 0.66), gable(45, 29, 16, 32, 0.9), block(11, 1.5, 0, 12, 0.35, 0, 12.5)] }; },
    well: function () { return { r: 10, h: 26, parts: [prism(ring(8, 9), 0, 8, 1, 0.7), block(2, 2, 8, 20, 0.4, -7, 0), block(2, 2, 8, 20, 0.4, 7, 0), gable(20, 14, 19, 27, 0.55)] }; },
    tower: function (a, n) {
      var h = [84, 62, 100, 48][n % 4], w = [26, 30, 22, 34][n % 4], p = [block(w, w, 0, h, n % 2 ? 0.8 : 0.9)], z;
      for (z = 12; z < h - 8; z += 13) p[0].f.length && p.push({ band: [w, z, z + 6], s: 0.5 });
      p.push(block(w * 0.5, w * 0.5, h, h + 6, a ? 'a' : 0.6)); if (a) p.push(prism(ring(5, 1.6), h + 6, h + 22, 0.3, 'a'));
      return { r: w * 0.72, h: h + (a ? 22 : 6), parts: p };
    },
    shop: function () { return { r: 24, h: 26, parts: [block(40, 26, 0, 20, 0.84), { band: [40, 4, 11, 26], s: 0.45 }, block(43, 29, 20, 24, 0.6)] }; },
    car: function (a) { return { r: 11, h: 11, parts: [block(20, 10, 2, 7, a ? 'a' : 0.36), block(11, 9, 7, 11, 0.85)] }; },
    peak: function (a, n) {
      var r = [32, 26, 38][n % 3], h = [84, 62, 104][n % 3], o = ring(6, r, 0.25 + n), p = [prism(o, 0, h * 0.58, 0.42, 0.6), prism(o.map(function (q) { return [q[0] * 0.42, q[1] * 0.42]; }), h * 0.58, h, 0.01, 1)];
      if (a) p.push(block(1.6, 1.6, h - 4, h + 20, 0.3), block(12, 1.2, h + 11, h + 19, 'a', 6.5, 0));
      return { r: r, h: h + (a ? 20 : 0), parts: p };
    },
    pine: function () { return { r: 13, h: 46, parts: [prism(ring(5, 3), 0, 9, 1, 0.4), prism(ring(7, 13), 8, 26, 0.25, 0.5), prism(ring(7, 10), 19, 35, 0.2, 0.58), prism(ring(7, 7), 29, 46, 0.02, 0.68)] }; },
    rocket: function () {
      var fin = [0, 1, 2].map(function (i) { var t = i * 2.094 + 0.5; return prism(ring(4, 5, t), 0, 22, 0.3, 0.4, Math.cos(t) * 13, Math.sin(t) * 13); });
      return { r: 20, h: 92, parts: fin.concat([prism(ring(12, 12), 8, 62, 1, 0.95), prism(ring(12, 12.4), 44, 50, 1, 0.4), prism(ring(12, 12), 62, 92, 0.02, 'a')]) };
    },
    dome: function () { return { r: 26, h: 27, parts: [prism(ring(14, 26), 0, 5, 1, 0.55), prism(ring(14, 23), 5, 16, 0.82, 0.92), prism(ring(14, 18.8), 16, 23, 0.68, 0.96), prism(ring(14, 12.8), 23, 27, 0.35, 1)] }; },
    crater: function (a, n) { var r = [24, 16, 30][n % 3]; return { r: r, h: 4, flat: true, parts: [prism(ring(16, r), 0, 4, 0.86, 0.72), prism(ring(16, r * 0.8), 4, 4.5, 1, 0.45)] }; },
    dish: function () { return { r: 14, h: 36, parts: [prism(ring(5, 8), 0, 16, 0.3, 0.5), prism(ring(12, 5), 16, 25, 2.8, 0.85), prism(ring(5, 1.5), 25, 36, 0.6, 0.35)] }; },
    rock: function (a, n) { return { r: 15, h: 18, parts: [prism(ring(6, 13, n), 0, 16, 0.5, 0.68), prism(ring(5, 7, n + 1), 0, 8, 0.5, 0.56, 13, 6)] }; }
  };

  /* Per side of the board: [what, position along the side from -1 to 1, distance 0 (near) to 1 (far), accent]. */
  var PLACES = [
    { name: 'Park', n: [['tree', -0.9, 0.6], ['bush', -0.58, 0.15], ['tree', -0.28, 0.75, 1], ['stones', 0.06, 0.3], ['tree', 0.4, 0.55], ['bush', 0.66, 0.2], ['tree', 0.95, 0.7]],
      s: [['bush', -0.92, 0.3], ['tree', -0.6, 0.6], ['pond', -0.12, 0.5], ['bush', 0.3, 0.2], ['stones', 0.55, 0.75], ['tree', 0.88, 0.5]],
      e: [['tree', -0.75, 0.4], ['bush', -0.3, 0.2], ['tree', 0.1, 0.7], ['stones', 0.5, 0.4], ['tree', 0.85, 0.3]], w: [['bush', -0.8, 0.5], ['tree', -0.35, 0.35], ['pond', 0.25, 0.55], ['tree', 0.8, 0.5]] },
    { name: 'Village', n: [['house', -0.82, 0.45], ['tree', -0.48, 0.7], ['house', -0.12, 0.6, 1], ['bush', 0.2, 0.2], ['barn', 0.55, 0.5], ['tree', 0.95, 0.5]],
      s: [['barn', -0.78, 0.5], ['well', -0.35, 0.45], ['house', 0.05, 0.45], ['bush', 0.42, 0.6], ['house', 0.8, 0.5]],
      e: [['house', -0.6, 0.4], ['tree', -0.1, 0.6], ['house', 0.45, 0.5, 1], ['bush', 0.9, 0.3]], w: [['tree', -0.8, 0.4], ['house', -0.3, 0.4], ['well', 0.15, 0.3], ['barn', 0.65, 0.5]] },
    { name: 'City', n: [['tower', -0.88, 0.6], ['tower', -0.5, 0.45], ['car', -0.2, 0.05, 1], ['tower', 0.12, 0.7, 1], ['shop', 0.5, 0.4], ['tower', 0.9, 0.6]],
      s: [['shop', -0.8, 0.5], ['car', -0.42, 0.2], ['tower', -0.05, 0.6], ['car', 0.3, 0.75, 1], ['shop', 0.72, 0.5]],
      e: [['tower', -0.7, 0.5], ['shop', -0.2, 0.35], ['tower', 0.3, 0.6], ['car', 0.65, 0.2], ['tower', 0.95, 0.5]], w: [['tower', -0.75, 0.6], ['car', -0.35, 0.2], ['tower', 0.05, 0.5, 1], ['shop', 0.6, 0.45]] },
    { name: 'Mountains', n: [['peak', -0.85, 0.65], ['pine', -0.45, 0.25], ['peak', -0.05, 0.75, 1], ['pine', 0.32, 0.35], ['pine', 0.48, 0.15], ['peak', 0.88, 0.65]],
      s: [['pine', -0.92, 0.4], ['rock', -0.6, 0.6], ['pine', -0.25, 0.5], ['peak', 0.2, 0.6], ['pine', 0.6, 0.3], ['rock', 0.9, 0.6]],
      e: [['peak', -0.7, 0.6], ['pine', -0.15, 0.3], ['rock', 0.2, 0.6], ['peak', 0.75, 0.6]], w: [['pine', -0.85, 0.3], ['peak', -0.35, 0.6], ['pine', 0.15, 0.25], ['peak', 0.7, 0.65]] },
    { name: 'Moon', n: [['crater', -0.85, 0.4], ['dish', -0.45, 0.5], ['rocket', -0.02, 0.6], ['rock', 0.38, 0.25], ['dome', 0.8, 0.5]],
      s: [['dome', -0.78, 0.5], ['rock', -0.35, 0.6], ['crater', 0.1, 0.5], ['dish', 0.5, 0.45], ['rock', 0.88, 0.5]],
      e: [['crater', -0.65, 0.5], ['rock', -0.15, 0.3], ['dome', 0.35, 0.5], ['crater', 0.85, 0.4]], w: [['dome', -0.6, 0.5], ['crater', 0, 0.4], ['rocket', 0.5, 0.6], ['rock', 0.9, 0.3]] }
  ];

  root.Scenery = {
    names: PLACES.map(function (p) { return p.name; }),
    build: function (i) {
      var list = [];
      ['n', 's', 'e', 'w'].forEach(function (side) {
        PLACES[i][side].forEach(function (p, k) {
          var m = MAKE[p[0]](p[3], k);
          list.push({ kind: p[0], side: side, along: p[1], off: p[2], r: m.r, h: m.h, flat: m.flat, parts: m.parts, turn: p[0] === 'car' ? (side === 'e' || side === 'w' ? 1.57 : 0) : 0 });
        });
      });
      return list;
    }
  };
})(this);
