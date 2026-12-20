/* Draws badges, frames and stations as SVG strings. Top-down, lit from the upper left. */
(function (root) {
  'use strict';
  var METAL = ['#c07a42', '#b3bac1', '#e6ae2c', '#86b4b0', '#62b6ee'];

  function shade(hex, f) {                    // f > 0 toward white, f < 0 toward black
    var to = f > 0 ? 255 : 0, k = Math.abs(f), o = '#';
    for (var i = 1; i < 7; i += 2) {
      var c = parseInt(hex.substr(i, 2), 16);
      o += ('0' + Math.round(c + (to - c) * k).toString(16)).slice(-2);
    }
    return o;
  }
  function ring(n, r, turn, cx, cy, r2) {     // polygon, or a star when r2 is given
    var p = [], m = r2 ? n * 2 : n;
    for (var i = 0; i < m; i++) {
      var a = (turn + 360 * i / m - 90) * Math.PI / 180, q = r2 && i % 2 ? r2 : r;
      p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]);
    }
    return p;
  }
  function pts(p) { return p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }
  function poly(p, fill, extra) { return '<polygon points="' + pts(p) + '" fill="' + fill + '" ' + (extra || '') + '/>'; }
  function light(a, b) {                      // brightness of the sloped side between two corners
    var nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1;
    return (nx / l * -0.5 + ny / l * -0.86);
  }
  function bevel(outer, inner, hex, k) {      // sloped sides from outer to inner
    return outer.map(function (a, i) {
      var j = (i + 1) % outer.length, f = shade(hex, light(a, outer[j]) * (k || 0.42));
      return poly([a, outer[j], inner[j], inner[i]], f, 'stroke="' + f + '" stroke-width=".6"');
    }).join('');
  }
  function peak(outer, cx, cy, hex, k) {      // sides rising to a point
    return bevel(outer, outer.map(function () { return [cx, cy]; }), hex, k);
  }
  function side(p, depth, hex) {              // thickness below the shape
    var s = '';
    for (var d = depth; d > 0; d -= 1.5) s += poly(p.map(function (q) { return [q[0], q[1] + d]; }), hex, 'stroke="' + hex + '" stroke-width="1" stroke-linejoin="round"');
    return s;
  }
  function slab(p, inner, hex, depth, face) {
    return side(p, depth, shade(hex, -0.55)) + bevel(p, inner, hex) + poly(inner, face || hex);
  }
  function svg(box, body, cls) { return '<svg class="' + (cls || 'art') + '" viewBox="' + box + '" aria-hidden="true">' + body + '</svg>'; }

  var GEM = [[24, 12], [76, 12], [96, 40], [50, 90], [4, 40]];
  function badge(i) {
    var m = METAL[i], c = 50, y = 48, dark = shade(m, -0.34), pale = shade(m, 0.25), s = '';
    s += poly((i === 4 ? GEM : [ring(48, 40, 0, c, y), ring(6, 44, 0, c, y), ring(10, 47, 0, c, y, 39), ring(8, 48, 0, c, y, 33)][i])
      .map(function (q) { return [q[0] + 5, q[1] + 12]; }), '#000', 'opacity=".18"');
    if (i === 0) s += slab(ring(48, 40, 0, c, y), ring(48, 32, 0, c, y), m, 7, dark) + side(ring(3, 22, 0, c, y + 4), 3, shade(m, -0.6)) + peak(ring(3, 22, 0, c, y + 4), c, y + 4, pale);
    if (i === 1) s += slab(ring(6, 44, 0, c, y), ring(6, 34, 0, c, y), m, 7, dark) + side(ring(4, 23, 0, c, y), 3, shade(m, -0.6)) + peak(ring(4, 23, 0, c, y), c, y, pale);
    if (i === 2) s += slab(ring(10, 47, 0, c, y, 39), ring(10, 40, 0, c, y, 34), m, 7) + slab(ring(48, 34, 0, c, y), ring(48, 29, 0, c, y), pale, 0, dark) + side(ring(5, 25, 0, c, y + 1, 11), 3, shade(m, -0.6)) + peak(ring(5, 25, 0, c, y + 1, 11), c, y + 1, pale);
    if (i === 3) s += side(ring(8, 48, 0, c, y, 33), 7, shade(m, -0.55)) + peak(ring(8, 48, 0, c, y, 33), c, y, m) + slab(ring(8, 34, 22.5, c, y), ring(8, 28, 22.5, c, y), pale, 3, dark) + side(ring(4, 25, 0, c, y, 9), 3, shade(m, -0.6)) + peak(ring(4, 25, 0, c, y, 9), c, y, shade(m, 0.45));
    if (i === 4) {
      s += side(GEM, 7, shade(m, -0.6));
      [[[0, 1, 5], 0.72], [[0, 5, 4], 0.3], [[1, 2, 6], 0.12], [[1, 6, 5], 0.5], [[4, 5, 3], 0.12], [[5, 6, 3], 0.38], [[6, 2, 3], -0.28]].forEach(function (f) {
        var h = shade(m, f[1]), all = GEM.concat([[35, 40], [65, 40]]);
        s += poly(f[0].map(function (k) { return all[k]; }), h, 'stroke="' + h + '" stroke-width=".6"');
      });
    }
    return svg('-4 -5 108 108', s, 'art badge');
  }

  /* Station shapes: circle, triangle, square, pentagon, star. */
  function outline(k, r, cx, cy) {
    if (k === 0) return ring(40, r, 0, cx, cy);
    if (k === 1) return ring(3, r * 1.22, 0, cx, cy + r * 0.16);
    if (k === 2) return ring(4, r * 1.26, 45, cx, cy);
    if (k === 3) return ring(5, r * 1.12, 0, cx, cy + r * 0.04);
    return ring(5, r * 1.28, 0, cx, cy + r * 0.06, r * 0.66);
  }
  /* A raised token. Colors are CSS variables, so it follows theme and accent by itself. */
  function token(k, r, cx, cy, w, depth) {
    var p = outline(k, r, cx, cy), a = 'stroke-linejoin="round" stroke-width="' + w + '"', s = '';
    for (var d = depth; d > 0; d -= 1.5) s += '<polygon class="t-side" points="' + pts(p.map(function (q) { return [q[0], q[1] + d]; })) + '" ' + a + '/>';
    return s + '<polygon class="t-top" points="' + pts(p) + '" ' + a + '/>';
  }
  function shape(k) { return svg('0 0 48 48', token(k, 14, 24, 22, 5, 4), 'art token'); }
  function clean(k, accent) {                 // the station on a raised seal
    var p = ring(12, 23, 0, 24, 22, 18.5);
    return svg('0 0 48 48', side(p, 4, shade(accent, -0.55)) + peak(p, 24, 22, accent) + token(k, 8.5, 24, 22, 3.5, 2), 'art token');
  }

  /* Frames surround a round picture of radius 33 in a 100 x 100 box. Rank frames are metal,
     the others take the accent color. */
  function frame(id, accent) {
    var n = +id.slice(-1), rank = id.indexOf('rank') === 0, m = rank ? METAL[n] : accent, c = 50, s = '', i;
    var pale = shade(m, 0.3), dark = shade(m, -0.55);
    function rim(r, hex) { return bevel(ring(60, r, 0, c, c), ring(60, 33, 0, c, c), hex, 0.5); }
    function base(p) { return poly(p.map(function (q) { return [q[0] + 3, q[1] + 7]; }), '#000', 'opacity=".16"') + side(p, 4, dark) + peak(p, c, c, m); }
    if (rank) {
      if (n === 0) return base(ring(60, 42, 0, c, c)) + rim(42, m);
      if (n === 1) return base(ring(6, 48, 0, c, c)) + rim(38, pale);
      if (n === 2) return base(ring(14, 48, 0, c, c, 41)) + rim(39, pale);
      if (n === 3) return base(ring(8, 49, 0, c, c, 39)) + rim(38, pale);
      return base(ring(8, 48, 22.5, c, c)) + rim(38, shade(m, 0.5));
    }
    if (n === 0) {                            // beads
      s = base(ring(60, 38, 0, c, c));
      ring(14, 41, 0, c, c).forEach(function (q) {
        s += side(ring(16, 7, 0, q[0], q[1]), 3, dark) + bevel(ring(16, 7, 0, q[0], q[1]), ring(16, 3, 0, q[0] - 1, q[1] - 1), m, 0.5) + poly(ring(16, 3, 0, q[0] - 1, q[1] - 1), shade(m, 0.45));
      });
      return s + rim(36, pale);
    }
    if (n === 1) return base(ring(12, 49, 0, c, c, 37)) + rim(38, pale);                       // spikes
    if (n === 2) return base([[5, 5], [95, 5], [95, 95], [5, 95]]) + rim(39, pale);             // picture frame
    if (n === 3) {                            // gear
      var teeth = [];
      for (i = 0; i < 10; i++) [[-11, 40], [-7, 49], [7, 49], [11, 40]].forEach(function (t) {
        var a = (i * 36 + t[0] - 90) * Math.PI / 180; teeth.push([c + Math.cos(a) * t[1], c + Math.sin(a) * t[1]]);
      });
      return base(teeth) + rim(38, pale);
    }
    var crown = [[27, 24], [22, 5], [37, 13], [50, -3], [63, 13], [78, 5], [73, 24]], gold = shade(m, 0.2);   // crown
    s = base(ring(60, 42, 0, c, c)) + rim(42, m) + side(crown, 4, dark) + poly(crown, gold) +
      poly([[50, -3], [63, 13], [78, 5], [73, 24], [50, 24]], shade(gold, -0.2)) + poly([[27, 24], [26, 18], [74, 18], [73, 24]], pale);
    [[22, 5], [50, -1], [78, 5]].forEach(function (q) {
      s += side(ring(16, 5, 0, q[0], q[1]), 2, dark) + poly(ring(16, 5, 0, q[0], q[1]), shade(m, 0.4)) + poly(ring(12, 2, 0, q[0] - 1.2, q[1] - 1.2), shade(m, 0.75));
    });
    return s;
  }
  function framed(id, accent) { return svg('-4 -4 108 108', id === 'none' ? '<circle class="t-none" cx="50" cy="50" r="33"/>' : frame(id, accent), 'art frame'); }

  var api = { shade: shade, badge: badge, shape: shape, clean: clean, token: token, framed: framed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Art = api;
})(this);
