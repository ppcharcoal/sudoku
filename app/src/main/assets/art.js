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
  function clean(k) {                         // the same station with a tick
    return svg('0 0 48 48', token(k, 14, 24, 22, 5, 4) + '<circle class="t-tick" cx="38" cy="37" r="8.5" stroke-width="3"/><path class="t-check" d="m34.400 37.200 2.600 2.600 4.800-5.200" stroke-width="2.600"/>', 'art token');
  }

  /* Frames surround a round picture of radius 33 in a 100 x 100 box. Rank and prize frames are metal,
     the others take the accent color. Moving parts are CSS classes, see style.css. */
  var seq = 0;
  function uid() { return 'art' + (++seq); }
  function sparkle(x, y, r, delay) {
    return '<g transform="translate(' + x + ' ' + y + ')"><path class="twinkle" style="animation-delay:' + delay + 's" fill="#fff" d="M0 ' + -r + 'L' + r * 0.24 + ' ' + -r * 0.24 + 'L' + r + ' 0L' + r * 0.24 + ' ' + r * 0.24 + 'L0 ' + r + 'L' + -r * 0.24 + ' ' + r * 0.24 + 'L' + -r + ' 0L' + -r * 0.24 + ' ' + -r * 0.24 + 'Z"/></g>';
  }
  function glint(p, time) {                   // a band of light that sweeps across the shape now and then
    var id = uid();
    return '<clipPath id="' + id + '"><polygon points="' + pts(p) + '"/></clipPath><g clip-path="url(#' + id + ')"><g transform="rotate(28 50 50)"><rect class="sweep" style="animation-duration:' + (time || 3.8) + 's" x="-34" y="-30" width="15" height="160" fill="#fff" opacity=".62"/></g></g>';
  }
  function circle(r) { return ring(64, r, 0, 50, 50); }
  function ellipse(cx, cy, rx, ry, turn) {
    var p = [], c = Math.cos(turn), s = Math.sin(turn);
    for (var i = 0; i < 14; i++) { var a = i / 14 * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry; p.push([cx + x * c - y * s, cy + x * s + y * c]); }
    return p;
  }
  function gem() {                            // Diamond: a faceted ring; light runs around the facets
    var O = ring(16, 48, 0, 50, 50), M = ring(16, 42, 11.25, 50, 50), I = ring(16, 35, 0, 50, 50), b = '#5fb4ee', s = '', top = '', k;
    s += poly(O.map(function (q) { return [q[0] + 3, q[1] + 7]; }), '#000', 'opacity=".18"') + side(O, 4, '#174e74');
    for (var i = 0; i < 16; i++) {
      var j = (i + 1) % 16, h = (i + 15) % 16, a = (i + 0.5) / 16 * Math.PI * 2 - Math.PI / 2, f = Math.cos(a + Math.PI * 0.75) * 0.3 + (i % 2 ? 0.08 : -0.04);
      [[[O[i], O[j], M[i]], 0.32], [[M[h], O[i], M[i]], 0.5], [[M[h], M[i], I[i]], 0.12], [[I[i], I[j], M[i]], -0.06]].forEach(function (t, r) {
        var c = shade(b, f + t[1] > 0 ? Math.min(0.85, f + t[1]) : f + t[1]);
        s += poly(t[0], c, 'stroke="' + c + '" stroke-width=".5"');
        top += poly(t[0], '#fff', 'class="facet" style="animation-delay:' + (-(i / 16) * 3.2 - r * 0.05).toFixed(2) + 's"');
      });
    }
    s += top + bevel(ring(60, 35, 0, 50, 50), circle(33), '#cfeeff', 0.5);
    for (k = 0; k < 4; k++) { var q = ring(4, 46, 45 + k * 7, 50, 50)[k]; s += sparkle(q[0], q[1], 5 + k % 2 * 2, -k * 0.7); }
    return s;
  }
  function laurel() {                         // two branches of leaves, in gold
    var g = '#e6ae2c', s = '', w = '';
    s += poly(circle(40).map(function (q) { return [q[0] + 3, q[1] + 7]; }), '#000', 'opacity=".16"') + side(circle(40), 3, shade(g, -0.55)) + bevel(circle(40), circle(33), shade(g, 0.1), 0.5);
    [-1, 1].forEach(function (way) {
      for (var i = 0; i < 9; i++) {
        var a = (90 + way * (24 + i * 17)) * Math.PI / 180, r = 43 + (i % 2 ? 2.5 : -1.5), x = 50 + Math.cos(a) * r, y = 50 + Math.sin(a) * r;
        var leaf = ellipse(x, y, 6.8, 2.8, a + way * 1.15), c = shade(g, i % 2 ? 0.28 : -0.05);
        w += side(leaf, 2, shade(g, -0.5)) + poly(leaf, c) + poly(ellipse(x - 0.8, y - 0.8, 3.6, 1.1, a + way * 1.15), shade(g, 0.55));
      }
    });
    return s + '<g class="sway">' + w + '</g>' + sparkle(50, 8, 5, 0) + glint(circle(40), 4.6);
  }
  function halo() {                           // a thick gold ring with light running round it
    var g = '#e6ae2c', o = circle(46);
    return poly(o.map(function (q) { return [q[0] + 3, q[1] + 7]; }), '#000', 'opacity=".16"') + side(o, 4, shade(g, -0.55)) + bevel(o, circle(40), g, 0.5) + poly(circle(40), shade(g, 0.12)) +
      bevel(circle(40), circle(33), shade(g, 0.45), 0.5) + '<g class="spin" style="--t:3.4s"><circle cx="50" cy="50" r="43" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="26 244" opacity=".8"/></g>' +
      sparkle(14, 20, 5, 0) + sparkle(88, 76, 4, -1.3);
  }
  function frame(id, accent) {
    var n = +id.slice(-1), rank = id.indexOf('rank') === 0, m = rank ? METAL[n] : accent, c = 50, s = '', i, q;
    var pale = shade(m, 0.3), dark = shade(m, -0.55);
    function rim(r, hex) { return bevel(ring(60, r, 0, c, c), circle(33), hex, 0.5); }
    function shadow(p) { return poly(p.map(function (q) { return [q[0] + 3, q[1] + 7]; }), '#000', 'opacity=".16"'); }
    function base(p, hex) { return shadow(p) + side(p, 4, dark) + peak(p, c, c, hex || m); }
    function knob(x, y, r, hex) { var p = ring(16, r, 0, x, y); return side(p, 2, shade(hex, -0.55)) + peak(p, x - r * 0.2, y - r * 0.2, hex, 0.6); }
    if (id === 'rank4') return gem();
    if (id === 'laurel') return laurel();
    if (id === 'halo') return halo();
    if (rank) {
      if (n === 0) return base(ring(60, 42, 0, c, c)) + rim(42, m);
      if (n === 1) return base(ring(6, 48, 0, c, c)) + rim(38, pale);
      if (n === 2) return base(ring(14, 48, 0, c, c, 41)) + rim(39, pale);
      return base(ring(8, 49, 0, c, c, 39)) + rim(38, pale) + glint(ring(8, 49, 0, c, c, 39));
    }
    if (id.indexOf('line') === 0) {
      // The difficulty's shape with round corners: a small core shape grown evenly on all sides.
      var spec = [[40, 0, 42], [3, 22, 28], [4, 31, 17], [5, 34, 13], [5, 0, 8]][n], turn = n === 2 ? 45 : 0;
      var core = n === 4 ? ring(5, 43, 0, c, c, 25) : n ? ring(spec[0], spec[1], turn, c, c) : [[c, c]];
      var edge = round(core, spec[2]), inner = round(core, spec[2] - 3.5);
      s = shadow(edge) + side(edge, 4, dark) + bevel(edge, inner, m, 0.45) + poly(inner, m) + rim(36, pale);
      if (n > 2) s += glint(edge, n === 4 ? 3 : 4.4);
      if (n === 4) ring(5, 47, 0, c, c).forEach(function (p, k) { s += sparkle(p[0], p[1] + 2, 4, -k * 0.5); });
      return s;
    }
    if (id === 'dots') { s = base(circle(40)) + rim(37, pale); ring(14, 44, 0, c, c).forEach(function (p) { s += knob(p[0], p[1], 4.6, pale); }); return s; }
    if (id === 'stripes') {
      s = shadow(circle(47)) + side(circle(47), 4, dark);
      for (i = 0; i < 24; i++) { var a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2; q = []; for (var t = 0; t <= 4; t++) { var a = a0 + (a1 - a0) * t / 4; q.push([c + Math.cos(a) * 47, c + Math.sin(a) * 47]); } for (t = 4; t >= 0; t--) { a = a0 + (a1 - a0) * t / 4 + 0.12; q.push([c + Math.cos(a) * 36, c + Math.sin(a) * 36]); } s += poly(q, i % 2 ? '#ffffff' : m); }
      return s + rim(36, pale);
    }
    if (id === 'petals') { s = base(circle(38)); for (i = 0; i < 12; i++) { var b = i / 12 * Math.PI * 2, x = c + Math.cos(b) * 41, y = c + Math.sin(b) * 41, e = ellipse(x, y, 8, 5.5, b); s += side(e, 2, dark) + poly(e, i % 2 ? pale : m) + poly(ellipse(x - 1, y - 1, 4, 2.4, b), shade(m, 0.5)); } return s + rim(36, pale); }
    if (id === 'hex') { s = base(circle(38)); ring(12, 42, 15, c, c).forEach(function (p, k) { var h = ring(6, 7, 30, p[0], p[1]); s += side(h, 3, dark) + peak(h, p[0] - 1, p[1] - 1, k % 2 ? pale : m, 0.5); }); return s + rim(36, pale); }
    if (id === 'bolt') return base(ring(18, 49, 0, c, c, 39)) + rim(37, pale);
    if (id === 'waves') {
      var wv = []; for (i = 0; i < 96; i++) { var w = i / 96 * Math.PI * 2, r = 44 + 3.2 * Math.sin(w * 8); wv.push([c + Math.cos(w) * r, c + Math.sin(w) * r]); }
      return shadow(circle(46)) + '<g class="spin" style="--t:16s">' + side(wv, 4, dark) + peak(wv, c, c, m) + '</g>' + rim(37, pale);
    }
    if (id === 'orbit') {
      s = shadow(circle(40)) + side(circle(40), 3, dark) + peak(circle(40), c, c, m) + rim(36, pale) + '<circle cx="50" cy="50" r="45" fill="none" stroke="' + m + '" stroke-width="1.6" opacity=".55"/>';
      [[5, 6, 0], [3.6, 9, -3], [4.2, 13, -8]].forEach(function (o, k) { s += '<g class="spin" style="--t:' + o[1] + 's;animation-delay:' + o[2] + 's">' + knob(50, 5, o[0], k === 1 ? '#ffffff' : k ? pale : m) + '</g>'; });
      return s;
    }
    if (id === 'neon') {
      var f = uid();
      return '<filter id="' + f + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6"/></filter>' + shadow(circle(38)) + base(circle(38), shade(m, -0.3)) + rim(36, shade(m, -0.1)) +
        '<g class="pulse"><g filter="url(#' + f + ')"><circle cx="50" cy="50" r="42" fill="none" stroke="' + m + '" stroke-width="4"/><circle cx="50" cy="50" r="47" fill="none" stroke="' + m + '" stroke-width="2.5"/></g>' +
        '<circle cx="50" cy="50" r="42" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="50" cy="50" r="47" fill="none" stroke="' + pale + '" stroke-width="1.2"/></g>';
    }
    if (id === 'flames') {
      s = base(circle(39), shade(m, -0.15)) + rim(36, pale);
      for (i = 0; i < 12; i++) s += '<g transform="rotate(' + i * 30 + ' 50 50)"><path class="flick" style="animation-delay:' + (-i * 0.13).toFixed(2) + 's" d="M45 13 C45 7 48 4 50 0 C52 4 55 7 55 13 C55 16 52.500 17.500 50 17.500 C47.500 17.500 45 16 45 13Z" fill="' + (i % 2 ? m : shade(m, 0.45)) + '"/></g>';
      return s;
    }
    if (id === 'comet') {
      s = base(circle(39), shade(m, -0.2)) + rim(36, pale) + '<circle cx="50" cy="50" r="45" fill="none" stroke="' + m + '" stroke-width="1.2" opacity=".4"/><g class="spin" style="--t:4s">';
      for (i = 9; i >= 0; i--) { var ca = -i * 0.11 - Math.PI / 2; s += '<circle cx="' + (50 + Math.cos(ca) * 45).toFixed(1) + '" cy="' + (50 + Math.sin(ca) * 45).toFixed(1) + '" r="' + (5 - i * 0.42).toFixed(1) + '" fill="' + (i ? m : '#fff') + '" opacity="' + (1 - i * 0.09).toFixed(2) + '"/>'; }
      return s + '</g>';
    }
    return base(circle(42)) + rim(36, pale);
  }

  /* Animated profile pictures, drawn in a 60 x 60 circle. Colors come from the theme (see style.css). */
  var A = 'class="av-a"', K = 'class="av-i"', B = 'class="av-b"', C = 'class="av-c"', W = 'fill="#fff"';
  function eye(x, y, r, d) { return '<g class="blink" style="animation-delay:' + (d || 0) + 's"><circle cx="' + x + '" cy="' + y + '" r="' + r + '" ' + K + '/><circle cx="' + (x - r * 0.3) + '" cy="' + (y - r * 0.35) + '" r="' + r * 0.35 + '" ' + W + '/></g>'; }
  var AVATARS = {
    stopwatch: '<rect width="60" height="60" ' + A + '/><rect x="27" y="9" width="6" height="7" rx="1.500" ' + K + '/><circle cx="30" cy="34" r="18" ' + K + '/><circle cx="30" cy="34" r="14.5" ' + C + '/>' +
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (k) { var a = k * Math.PI / 6; return '<circle cx="' + (30 + Math.sin(a) * 11.5).toFixed(1) + '" cy="' + (34 - Math.cos(a) * 11.5).toFixed(1) + '" r="' + (k % 3 ? 0.9 : 1.5) + '" ' + K + '/>'; }).join('') +
      '<g class="tick" style="transform-origin:30px 34px"><rect x="29" y="23" width="2" height="12" rx="1" ' + A + '/></g><circle cx="30" cy="34" r="2.200" ' + K + '/>',
    rocket: '<rect width="60" height="60" ' + K + '/><g class="drift">' + [[10, 8], [48, 14], [20, 30], [44, 40], [8, 50], [36, 4], [52, 54]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1" ' + W + ' opacity=".7"/><circle cx="' + p[0] + '" cy="' + (p[1] + 60) + '" r="1" ' + W + ' opacity=".7"/>'; }).join('') + '</g>' +
      '<g class="bob"><path class="flick" d="M25 42 Q30 58 35 42Z" fill="#ffb02e"/><path d="M30 10 C38 18 38 32 35 42 H25 C22 32 22 18 30 10Z" ' + C + '/><path d="M30 10 C34 14 36 18 36.5 22 H23.5 C24 18 26 14 30 10Z" ' + A + '/><circle cx="30" cy="29" r="3.600" ' + A + '/><circle cx="30" cy="29" r="2" ' + K + '/><path d="M25 34 L17 44 L25 42Z" ' + A + '/><path d="M35 34 L43 44 L35 42Z" ' + A + '/></g>',
    cat: '<rect width="60" height="60" ' + A + '/><g class="twitch" style="transform-origin:19px 20px"><path d="M12 30 L15 9 L27 20Z" ' + K + '/></g><g class="twitch" style="transform-origin:41px 20px;animation-delay:-1.1s"><path d="M48 30 L45 9 L33 20Z" ' + K + '/></g>' +
      '<ellipse cx="30" cy="35" rx="19" ry="16" ' + K + '/><g class="blink"><ellipse cx="23" cy="33" rx="3.200" ry="4" fill="#c8f05a"/><ellipse cx="37" cy="33" rx="3.200" ry="4" fill="#c8f05a"/><rect x="22.400" y="30" width="1.300" height="6" rx=".6" ' + K + '/><rect x="36.400" y="30" width="1.300" height="6" rx=".6" ' + K + '/></g><path d="M28 40 h4 l-2 2.500Z" fill="#ff8aa8"/>',
    hourglass: '<rect width="60" height="60" ' + C + '/><g class="flip" style="transform-origin:30px 30px"><rect x="16" y="10" width="28" height="4" rx="2" ' + K + '/><rect x="16" y="46" width="28" height="4" rx="2" ' + K + '/>' +
      '<path d="M19 14 H41 C41 24 33 27 33 30 C33 33 41 36 41 46 H19 C19 36 27 33 27 30 C27 27 19 24 19 14Z" fill="none" stroke="currentColor" stroke-width="2" class="av-s"/>' +
      '<g class="sand-top" style="transform-origin:30px 29px"><path d="M21.500 16 H38.500 C38 23 31.500 26 30 29 C28.500 26 22 23 21.500 16Z" ' + A + '/></g><rect class="stream" x="29.300" y="29" width="1.400" height="15" ' + A + '/>' +
      '<g class="sand-low" style="transform-origin:30px 45px"><path d="M21 45 C24 39 27 37 30 36 C33 37 36 39 39 45Z" ' + A + '/></g></g>',
    coin: '<rect width="60" height="60" ' + K + '/><g class="coinspin" style="transform-origin:30px 30px"><circle cx="30" cy="30" r="19" fill="#b07d16"/><circle cx="30" cy="29" r="18" fill="#f2c14e"/><circle cx="30" cy="29" r="13.5" fill="none" stroke="#c99520" stroke-width="2"/>' +
      '<text x="30" y="36" text-anchor="middle" font-family="Overpass Variable, sans-serif" font-weight="900" font-size="18" fill="#8a5a00">S!</text></g>' + sparkle(46, 16, 4, 0),
    pencil: '<rect width="60" height="60" ' + C + '/><path class="draw" d="M8 42 C14 30 18 30 21 40 C24 50 28 46 31 36 C34 26 38 28 41 38" fill="none" stroke-width="3.200" stroke-linecap="round" class="av-line"/>' +
      '<g class="write"><g transform="rotate(35 44 26)"><rect x="40" y="6" width="8" height="24" rx="1" ' + A + '/><rect x="40" y="6" width="8" height="5" ' + K + '/><path d="M40 30 L44 38 L48 30Z" fill="#f3d2a2"/><path d="M42.600 35 L44 38 L45.400 35Z" ' + K + '/></g></g>',
    fox: '<rect width="60" height="60" ' + C + '/><g class="twitch" style="transform-origin:17px 22px"><path d="M10 28 L13 7 L25 20Z" ' + A + '/></g><g class="twitch" style="transform-origin:43px 22px;animation-delay:-1.6s"><path d="M50 28 L47 7 L35 20Z" ' + A + '/></g>' +
      '<path d="M8 26 C14 18 46 18 52 26 L30 52Z" ' + A + '/><path d="M14 30 C20 30 26 36 30 52 C34 36 40 30 46 30 L30 52Z" ' + W + '/>' + eye(22, 31, 2.600) + eye(38, 31, 2.600) + '<ellipse cx="30" cy="48" rx="3.400" ry="2.400" ' + K + '/>',
    owl: '<rect width="60" height="60" ' + A + '/><g class="tilt" style="transform-origin:30px 50px"><path d="M12 22 L16 12 L24 18 H36 L44 12 L48 22 V44 C48 54 12 54 12 44Z" ' + K + '/>' +
      '<circle cx="22" cy="28" r="8" ' + W + '/><circle cx="38" cy="28" r="8" ' + W + '/>' + eye(22, 28, 3.800) + eye(38, 28, 3.800, 0) + '<path d="M27 35 L33 35 L30 41Z" fill="#ffb02e"/><path d="M20 44 q3 -3 6 0 q3 -3 6 0 q3 -3 6 0" fill="none" stroke="#fff" stroke-width="1.400" opacity=".5"/></g>',
    penguin: '<rect width="60" height="60" ' + A + '/><g class="waddle" style="transform-origin:30px 58px"><ellipse cx="30" cy="36" rx="16" ry="20" ' + K + '/><ellipse cx="30" cy="40" rx="10.500" ry="14" ' + W + '/>' +
      eye(24.500, 27, 2.200) + eye(35.500, 27, 2.200) + '<path d="M26 32 L34 32 L30 37Z" fill="#ffb02e"/><path d="M14 34 Q8 42 14 48Z" ' + K + '/><path d="M46 34 Q52 42 46 48Z" ' + K + '/><ellipse cx="24" cy="56" rx="5" ry="2.500" fill="#ffb02e"/><ellipse cx="36" cy="56" rx="5" ry="2.500" fill="#ffb02e"/></g>',
    ghost: '<rect width="60" height="60" ' + K + '/><g class="float"><path d="M14 30 C14 10 46 10 46 30 V50 Q42 45 38 50 Q34 55 30 50 Q26 45 22 50 Q18 55 14 50Z" ' + W + '/>' +
      '<g class="blink"><ellipse cx="24" cy="29" rx="3" ry="4" ' + K + '/><ellipse cx="36" cy="29" rx="3" ry="4" ' + K + '/></g><ellipse cx="30" cy="38" rx="2.600" ry="3" ' + K + '/><circle cx="19" cy="36" r="2.400" ' + A + ' opacity=".6"/><circle cx="41" cy="36" r="2.400" ' + A + ' opacity=".6"/></g>',
    frog: '<rect width="60" height="60" ' + C + '/><ellipse cx="30" cy="40" rx="21" ry="15" ' + A + '/><g class="throat" style="transform-origin:30px 46px"><ellipse cx="30" cy="47" rx="9" ry="5" ' + W + ' opacity=".85"/></g>' +
      '<circle cx="20" cy="24" r="8" ' + A + '/><circle cx="40" cy="24" r="8" ' + A + '/><circle cx="20" cy="24" r="5" ' + W + '/><circle cx="40" cy="24" r="5" ' + W + '/>' + eye(20, 24, 2.600) + eye(40, 24, 2.600) + '<path d="M20 39 Q30 45 40 39" fill="none" stroke-width="2" stroke-linecap="round" class="av-line"/>',
    bunny: '<rect width="60" height="60" ' + A + '/><g class="twitch" style="transform-origin:24px 22px"><ellipse cx="22" cy="12" rx="5" ry="13" ' + W + '/><ellipse cx="22" cy="13" rx="2.400" ry="9" fill="#ffb6c8"/></g>' +
      '<g class="twitch" style="transform-origin:36px 22px;animation-delay:-2s"><ellipse cx="38" cy="12" rx="5" ry="13" ' + W + '/><ellipse cx="38" cy="13" rx="2.400" ry="9" fill="#ffb6c8"/></g><circle cx="30" cy="38" r="16" ' + W + '/>' +
      eye(24, 36, 2.400) + eye(36, 36, 2.400) + '<path d="M28 42 h4 l-2 2.200Z" fill="#ff8aa8"/><circle cx="19.500" cy="42" r="2.600" fill="#ffb6c8" opacity=".8"/><circle cx="40.500" cy="42" r="2.600" fill="#ffb6c8" opacity=".8"/>',
    robot: '<rect width="60" height="60" ' + A + '/><rect x="29" y="8" width="2" height="9" ' + K + '/><circle class="beacon" cx="30" cy="8" r="3.200" fill="#ff5a5a"/><rect x="12" y="17" width="36" height="30" rx="7" ' + C + '/><rect x="16" y="23" width="28" height="12" rx="6" ' + K + '/>' +
      '<g class="scan"><rect x="19" y="26" width="7" height="6" rx="2" fill="#6ff0ff"/><rect x="34" y="26" width="7" height="6" rx="2" fill="#6ff0ff"/></g><rect x="22" y="39" width="16" height="3" rx="1.500" ' + K + '/><rect x="8" y="27" width="4" height="10" rx="2" ' + K + '/><rect x="48" y="27" width="4" height="10" rx="2" ' + K + '/>',
    alien: '<rect width="60" height="60" ' + K + '/><path d="M30 8 C46 8 50 22 48 32 C46 44 38 54 30 54 C22 54 14 44 12 32 C10 22 14 8 30 8Z" ' + A + '/>' +
      [[21, 30, 0], [30, 23, -0.7], [39, 30, -1.4]].map(function (e) { return '<g class="blink" style="animation-delay:' + e[2] + 's"><ellipse cx="' + e[0] + '" cy="' + e[1] + '" rx="4" ry="5" ' + K + '/><circle cx="' + (e[0] - 1.2) + '" cy="' + (e[1] - 1.5) + '" r="1.300" ' + W + '/></g>'; }).join('') + '<path d="M25 43 Q30 46 35 43" fill="none" stroke-width="2" stroke-linecap="round" class="av-line"/>',
    sun: '<rect width="60" height="60" ' + C + '/><g class="spin2" style="transform-origin:30px 30px">' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (k) { return '<rect x="28" y="2" width="4" height="10" rx="2" ' + A + ' transform="rotate(' + k * 30 + ' 30 30)"/>'; }).join('') + '</g>' +
      '<circle cx="30" cy="30" r="15" ' + A + '/><g class="blink"><circle cx="25" cy="28" r="1.800" ' + K + '/><circle cx="35" cy="28" r="1.800" ' + K + '/></g><path d="M24 34 Q30 39 36 34" fill="none" stroke-width="2" stroke-linecap="round" class="av-line"/>',
    planet: '<rect width="60" height="60" ' + K + '/>' + sparkle(10, 12, 2.400, 0) + sparkle(50, 48, 2, -1) + '<circle cx="30" cy="30" r="14" ' + A + '/><path d="M17 26 Q30 22 43 26" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/>' +
      '<ellipse cx="30" cy="31" rx="24" ry="6" fill="none" stroke="#fff" stroke-width="2.400" opacity=".85" transform="rotate(-18 30 31)"/><path d="M16.600 26 A14 14 0 0 1 43.400 26" ' + A + ' transform="rotate(-18 30 31)"/>' +
      '<g class="orbit" style="transform-origin:30px 30px"><circle cx="30" cy="4" r="3.200" ' + C + '/></g>'
  };
  function avatar(id) { return '<svg class="av" viewBox="0 0 60 60" aria-hidden="true">' + (AVATARS[id] || '') + '</svg>'; }

  function round(core, r) {                   // farthest reach of circles of radius r around the core, per direction
    var out = [];
    for (var i = 0; i < 120; i++) {
      var a = i * Math.PI / 60, x = Math.cos(a), y = Math.sin(a), far = 0;
      for (var e = 0; e < core.length; e++) for (var s = 0; s < 12; s++) {
        var p = core[e], q = core[(e + 1) % core.length], px = p[0] + (q[0] - p[0]) * s / 12 - 50, py = p[1] + (q[1] - p[1]) * s / 12 - 50;
        var along = px * x + py * y, off = px * y - py * x, h = r * r - off * off;
        if (h >= 0) far = Math.max(far, along + Math.sqrt(h));
      }
      out.push([50 + x * far, 50 + y * far]);
    }
    return out;
  }
  function framed(id, accent) { return svg('-4 -4 108 108', id === 'none' ? '<circle class="t-none" cx="50" cy="50" r="33"/>' : frame(id, accent), 'art frame'); }

  var api = { shade: shade, badge: badge, shape: shape, clean: clean, token: token, framed: framed, avatar: avatar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Art = api;
})(this);
