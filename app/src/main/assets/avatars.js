/* Animated profile pictures. Each one is a little character drawn on the same round background as the
   plain pictures, lit from the upper left. Markings are clipped to the shape they sit on, so no seams show.
   Moving parts use classes from style.css. */
(function (root) {
  'use strict';
  var n = 0;
  function make(draw) {
    var id = 'av' + (++n) + '-', k = function (name) { return id + name; };
    return '<svg class="av" viewBox="0 0 100 100" aria-hidden="true"><defs>' +
      '<radialGradient id="' + k('bg') + '" cx=".5" cy=".38" r=".72"><stop offset="0" style="stop-color:var(--av-bg1)"/><stop offset="1" style="stop-color:var(--av-bg2)"/></radialGradient>' +
      '<filter id="' + k('glow') + '" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>' +
      '</defs><circle cx="50" cy="50" r="50" fill="url(#' + k('bg') + ')"/>' + draw(k) + '</svg>';
  }
  /* A rounded body: light where the sun hits it, darker toward the far edge. */
  function grad(k, name, light, base, edge, cx, cy) {
    return '<radialGradient id="' + k(name) + '" cx="' + (cx || 0.36) + '" cy="' + (cy || 0.3) + '" r=".78"><stop offset="0" stop-color="' + light + '"/><stop offset=".58" stop-color="' + base + '"/><stop offset="1" stop-color="' + edge + '"/></radialGradient>';
  }
  function line(k, name, a, b, angle) {
    return '<linearGradient id="' + k(name) + '" gradientTransform="rotate(' + (angle || 90) + ' .5 .5)"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>';
  }
  function url(k, name) { return 'url(#' + k(name) + ')'; }
  function eye(x, y, s, delay) {
    s = s || 1;
    return '<g class="blink" style="animation-delay:' + (delay || 0) + 's"><ellipse cx="' + x + '" cy="' + y + '" rx="' + 4.6 * s + '" ry="' + 5.6 * s + '" fill="#1f1d2b"/>' +
      '<circle cx="' + (x - 1.6 * s) + '" cy="' + (y - 2.2 * s) + '" r="' + 1.9 * s + '" fill="#fff"/><circle cx="' + (x + 1.8 * s) + '" cy="' + (y + 2 * s) + '" r="' + 0.9 * s + '" fill="#fff" opacity=".85"/></g>';
  }
  function happy(x, y, w, c) { return '<path d="M' + (x - w) + ' ' + y + ' Q' + x + ' ' + (y - w * 1.1) + ' ' + (x + w) + ' ' + y + '" fill="none" stroke="' + (c || '#1f1d2b') + '" stroke-width="2.600" stroke-linecap="round"/>'; }
  function blush(x, y, r) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (r || 5) + '" ry="' + (r || 5) * 0.6 + '" fill="#ff7d9a" opacity=".5"/>'; }
  function smile(x, y, w, c) { return '<path d="M' + (x - w) + ' ' + y + ' Q' + (x - w / 2) + ' ' + (y + w * 0.7) + ' ' + x + ' ' + y + ' Q' + (x + w / 2) + ' ' + (y + w * 0.7) + ' ' + (x + w) + ' ' + y + '" fill="none" stroke="' + (c || '#5a2d1a') + '" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function shine(x, y, rx, ry, turn) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="#fff" opacity=".35" transform="rotate(' + (turn || -30) + ' ' + x + ' ' + y + ')"/>'; }
  function star(x, y, r, delay) {
    return '<g transform="translate(' + x + ' ' + y + ')"><path class="twinkle" style="animation-delay:' + delay + 's;fill:var(--av-dot)" d="M0 ' + -r + 'Q' + r * 0.18 + ' ' + -r * 0.18 + ' ' + r + ' 0Q' + r * 0.18 + ' ' + r * 0.18 + ' 0 ' + r + 'Q' + -r * 0.18 + ' ' + r * 0.18 + ' ' + -r + ' 0Q' + -r * 0.18 + ' ' + -r * 0.18 + ' 0 ' + -r + 'Z"/></g>';
  }

  var DRAW = {
    cat: function (k) {
      var head = 'M50 34 C70 34 82 45 82 58 C82 72 68 82 50 82 C32 82 18 72 18 58 C18 45 30 34 50 34Z';
      return '<defs>' + grad(k, 'fur', '#ffd29a', '#f5a04a', '#d77a2b') + '<clipPath id="' + k('h') + '"><path d="' + head + '"/></clipPath></defs>' +
        '<ellipse cx="50" cy="106" rx="34" ry="28" fill="' + url(k, 'fur') + '"/><ellipse cx="50" cy="100" rx="14" ry="16" fill="#fff4e6"/>' +
        '<g class="tilt" style="transform-origin:50px 92px">' +
        '<g class="twitch" style="transform-origin:30px 40px"><path d="M21 50 C19 38 20 24 24 16 C28 18 38 28 44 36Z" fill="' + url(k, 'fur') + '"/><path d="M25 44 C24 36 25 28 27 23 C30 26 35 31 38 36Z" fill="#ffb5c2"/></g>' +
        '<g class="twitch" style="transform-origin:70px 40px;animation-delay:-1.700s"><path d="M79 50 C81 38 80 24 76 16 C72 18 62 28 56 36Z" fill="' + url(k, 'fur') + '"/><path d="M75 44 C76 36 75 28 73 23 C70 26 65 31 62 36Z" fill="#ffb5c2"/></g>' +
        '<path d="' + head + '" fill="' + url(k, 'fur') + '"/><g clip-path="url(#' + k('h') + ')">' +
        '<path d="M44 34 Q46 41 44 46 M50 33 Q51 41 50 47 M56 34 Q54 41 56 46" stroke="#d77a2b" stroke-width="3" stroke-linecap="round" fill="none"/>' +
        '<ellipse cx="43" cy="70" rx="9" ry="7" fill="#fff4e6"/><ellipse cx="57" cy="70" rx="9" ry="7" fill="#fff4e6"/><ellipse cx="50" cy="80" rx="10" ry="6" fill="#fff4e6"/></g>' +
        eye(38, 57, 1.1) + eye(62, 57, 1.1, -0.1) + blush(29, 66) + blush(71, 66) +
        '<path d="M46.500 64 Q50 62.500 53.500 64 Q51.500 67.500 50 67.500 Q48.500 67.500 46.500 64Z" fill="#ff8aa0"/>' + smile(50, 68.500, 4.500) +
        '<path d="M36 69 L22 67 M36 72 L23 75 M64 69 L78 67 M64 72 L77 75" stroke="#7a3b1a" stroke-width="1" stroke-linecap="round" opacity=".45"/></g>';
    },
    fox: function (k) {
      var head = 'M50 32 C68 32 81 43 84 57 C85 66 78 73 68 77 C62 80 56 82 50 82 C44 82 38 80 32 77 C22 73 15 66 16 57 C19 43 32 32 50 32Z';
      return '<defs>' + grad(k, 'fur', '#ffb877', '#f37a2e', '#cf5a1a') + '<clipPath id="' + k('h') + '"><path d="' + head + '"/></clipPath></defs>' +
        '<ellipse cx="50" cy="106" rx="32" ry="28" fill="' + url(k, 'fur') + '"/><path d="M38 84 Q50 108 62 84 Q56 92 50 92 Q44 92 38 84Z" fill="#fff7ee"/>' +
        '<g class="tilt" style="transform-origin:50px 92px">' +
        '<g class="twitch" style="transform-origin:28px 42px"><path d="M20 52 C16 38 16 22 20 12 C28 16 40 28 46 38Z" fill="' + url(k, 'fur') + '"/><path d="M20 12 C18 18 18 24 19 28 C22 24 25 20 27 17Z" fill="#4a2a1d"/><path d="M24 46 C22 38 22 30 24 24 C29 28 35 33 39 38Z" fill="#ffd9c0"/></g>' +
        '<g class="twitch" style="transform-origin:72px 42px;animation-delay:-2s"><path d="M80 52 C84 38 84 22 80 12 C72 16 60 28 54 38Z" fill="' + url(k, 'fur') + '"/><path d="M80 12 C82 18 82 24 81 28 C78 24 75 20 73 17Z" fill="#4a2a1d"/><path d="M76 46 C78 38 78 30 76 24 C71 28 65 33 61 38Z" fill="#ffd9c0"/></g>' +
        '<path d="' + head + '" fill="' + url(k, 'fur') + '"/><g clip-path="url(#' + k('h') + ')">' +
        '<path d="M8 56 C22 58 34 62 42 70 C46 74 48 78 50 86 C52 78 54 74 58 70 C66 62 78 58 92 56 L92 96 L8 96Z" fill="#fff7ee"/></g>' +
        eye(37, 55, 1.15) + eye(63, 55, 1.15, -0.1) + blush(27, 64, 4.500) + blush(73, 64, 4.500) +
        '<ellipse cx="50" cy="70" rx="4.200" ry="3.200" fill="#2a1c1c"/><ellipse cx="48.800" cy="68.900" rx="1.400" ry=".9" fill="#fff" opacity=".7"/>' + smile(50, 73.500, 3.600, '#4a2a1d') + '</g>';
    },
    owl: function (k) {
      return '<defs>' + grad(k, 'body', '#c99a6d', '#946440', '#6b4427') + grad(k, 'face', '#fffaf0', '#f3e3c8', '#dcc4a0', 0.5, 0.4) + '<clipPath id="' + k('b') + '"><ellipse cx="50" cy="66" rx="32" ry="38"/></clipPath></defs>' +
        '<g class="tilt" style="transform-origin:50px 96px"><path d="M24 40 C20 30 20 22 22 16 C30 22 36 28 40 34Z" fill="#7d5233"/><path d="M76 40 C80 30 80 22 78 16 C70 22 64 28 60 34Z" fill="#7d5233"/>' +
        '<ellipse cx="50" cy="66" rx="32" ry="38" fill="' + url(k, 'body') + '"/><g clip-path="url(#' + k('b') + ')"><ellipse cx="50" cy="90" rx="20" ry="20" fill="#ead7b8"/>' +
        '<path d="M38 82 q3 3 6 0 q3 3 6 0 q3 3 6 0 M35 89 q3 3 6 0 q3 3 6 0 q3 3 6 0 q3 3 6 0" fill="none" stroke="#c4a07a" stroke-width="1.600" stroke-linecap="round"/>' +
        '<ellipse cx="19" cy="72" rx="8" ry="18" fill="#7d5233" transform="rotate(12 19 72)"/><ellipse cx="81" cy="72" rx="8" ry="18" fill="#7d5233" transform="rotate(-12 81 72)"/></g>' +
        '<circle cx="37" cy="52" r="14" fill="' + url(k, 'face') + '"/><circle cx="63" cy="52" r="14" fill="' + url(k, 'face') + '"/>' +
        eye(37, 52, 1.6) + eye(63, 52, 1.6, -0.15) + '<path d="M45.500 62 Q50 60 54.500 62 L50 70Z" fill="#f4a53a" stroke="#f4a53a" stroke-width="2" stroke-linejoin="round"/>' + blush(27, 66, 4) + blush(73, 66, 4) + '</g>';
    },
    penguin: function (k) {
      return '<defs>' + grad(k, 'body', '#5f7196', '#33415f', '#1d2740') + '<clipPath id="' + k('b') + '"><ellipse cx="50" cy="64" rx="31" ry="38"/></clipPath></defs>' +
        '<g class="waddle" style="transform-origin:50px 100px"><ellipse cx="18" cy="76" rx="7" ry="16" fill="#26324d" transform="rotate(18 18 76)"/><ellipse cx="82" cy="76" rx="7" ry="16" fill="#26324d" transform="rotate(-18 82 76)"/>' +
        '<ellipse cx="50" cy="64" rx="31" ry="38" fill="' + url(k, 'body') + '"/><g clip-path="url(#' + k('b') + ')">' +
        '<path d="M50 42 C42 32 24 36 26 52 C27 64 37 72 50 74 C63 72 73 64 74 52 C76 36 58 32 50 42Z" fill="#fdfdff"/><ellipse cx="50" cy="96" rx="22" ry="20" fill="#fdfdff"/>' +
        '<path d="M20 74 Q50 88 80 74 L80 82 Q50 96 20 82Z" class="av-a"/></g>' + shine(34, 38, 8, 4) +
        eye(41, 54, 1.15) + eye(59, 54, 1.15, -0.1) + '<path d="M44.500 61 Q50 58.500 55.500 61 Q52 67 50 67 Q48 67 44.500 61Z" fill="#ffad3b"/>' + blush(33, 63, 4.500) + blush(67, 63, 4.500) + '</g>';
    },
    ghost: function (k) {
      return '<defs>' + grad(k, 'body', '#ffffff', '#eef0ff', '#c3c8f0') + '</defs><g class="float">' +
        '<path d="M22 54 C22 31 34 20 50 20 C66 20 78 31 78 54 L78 84 Q73 78 67 84 Q61 91 55 85 Q50 80 45 85 Q39 91 33 84 Q27 78 22 84Z" fill="' + url(k, 'body') + '"/>' +
        shine(36, 32, 7, 4) + eye(40, 50, 1.2) + eye(60, 50, 1.2, -0.12) + blush(31, 60, 5) + blush(69, 60, 5) +
        '<ellipse cx="50" cy="62" rx="4" ry="4.600" fill="#2b2a44"/><ellipse cx="50" cy="64.200" rx="2.400" ry="1.800" fill="#ff8aa8"/></g>' +
        star(16, 30, 3.500, 0) + star(84, 70, 3, -1.2);
    },
    frog: function (k) {
      var head = 'M16 62 C16 46 32 40 50 40 C68 40 84 46 84 62 C84 76 70 84 50 84 C30 84 16 76 16 62Z';
      return '<defs>' + grad(k, 'skin', '#b8f07e', '#63c547', '#3b9530') + '<clipPath id="' + k('h') + '"><path d="' + head + '"/></clipPath></defs>' +
        '<ellipse cx="50" cy="108" rx="34" ry="26" fill="' + url(k, 'skin') + '"/>' +
        '<circle cx="33" cy="42" r="13" fill="' + url(k, 'skin') + '"/><circle cx="67" cy="42" r="13" fill="' + url(k, 'skin') + '"/><path d="' + head + '" fill="' + url(k, 'skin') + '"/>' +
        '<circle cx="33" cy="41" r="8.500" fill="#fff"/><circle cx="67" cy="41" r="8.500" fill="#fff"/>' + eye(33, 42, 1.15) + eye(67, 42, 1.15, -0.1) +
        blush(26, 62, 5) + blush(74, 62, 5) + '<path d="M34 64 Q50 76 66 64" fill="none" stroke="#2e6b22" stroke-width="2.600" stroke-linecap="round"/>' +
        '<circle cx="45" cy="56" r="1.200" fill="#2e6b22"/><circle cx="55" cy="56" r="1.200" fill="#2e6b22"/>';
    },
    bunny: function (k) {
      return '<defs>' + grad(k, 'fur', '#ffffff', '#f6eef6', '#d6c8dc') + '</defs>' +
        '<ellipse cx="50" cy="106" rx="30" ry="26" fill="' + url(k, 'fur') + '"/>' +
        '<g class="twitch" style="transform-origin:40px 44px"><ellipse cx="38" cy="24" rx="8.500" ry="22" fill="' + url(k, 'fur') + '" transform="rotate(-10 38 24)"/><ellipse cx="38.500" cy="25" rx="4.200" ry="15" fill="#ffc2d4" transform="rotate(-10 38 24)"/></g>' +
        '<g class="twitch" style="transform-origin:60px 44px;animation-delay:-2.200s"><ellipse cx="62" cy="24" rx="8.500" ry="22" fill="' + url(k, 'fur') + '" transform="rotate(10 62 24)"/><ellipse cx="61.500" cy="25" rx="4.200" ry="15" fill="#ffc2d4" transform="rotate(10 62 24)"/></g>' +
        '<ellipse cx="50" cy="62" rx="28" ry="25" fill="' + url(k, 'fur') + '"/>' + eye(39, 59, 1.1) + eye(61, 59, 1.1, -0.1) + blush(29, 68, 5.500) + blush(71, 68, 5.500) +
        '<path d="M47 66 Q50 64.500 53 66 Q51.500 69 50 69 Q48.500 69 47 66Z" fill="#ff8aa8"/>' + smile(50, 70, 4, '#8a5a6a') + '<rect x="47.600" y="71" width="4.800" height="5" rx="1.400" fill="#fff" stroke="#e5d6e5" stroke-width=".8"/>' +
        '<path d="M32 84 Q50 92 68 84 L66 90 Q50 98 34 90Z" class="av-a"/>';
    },
    robot: function (k) {
      return '<defs>' + line(k, 'metal', '#f2f6fa', '#8d9db0') + line(k, 'scr', '#22303e', '#0f1820') + '</defs>' +
        '<rect x="47.500" y="14" width="5" height="16" rx="2.500" fill="#8d9db0"/><circle class="beacon" cx="50" cy="13" r="7" fill="var(--accent)" filter="url(#' + k('glow') + ')"/><circle cx="50" cy="13" r="4.500" fill="var(--accent)"/><circle cx="48.500" cy="11.500" r="1.500" fill="#fff" opacity=".8"/>' +
        '<rect x="14" y="48" width="8" height="18" rx="4" fill="#8d9db0"/><rect x="78" y="48" width="8" height="18" rx="4" fill="#8d9db0"/>' +
        '<rect x="18" y="28" width="64" height="54" rx="18" fill="' + url(k, 'metal') + '"/>' + shine(32, 36, 10, 4, -15) +
        '<rect x="26" y="38" width="48" height="32" rx="12" fill="' + url(k, 'scr') + '"/>' +
        '<g class="blink"><g filter="url(#' + k('glow') + ')">' + happy(39, 54, 5.500, '#6ff6ff') + happy(61, 54, 5.500, '#6ff6ff') + '</g>' + happy(39, 54, 5.500, '#d8fdff') + happy(61, 54, 5.500, '#d8fdff') + '</g>' +
        '<path d="M44 62 Q50 66 56 62" fill="none" stroke="#6ff6ff" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="30" cy="64" r="3" fill="#ff8aa8" opacity=".8"/><circle cx="70" cy="64" r="3" fill="#ff8aa8" opacity=".8"/><rect x="30" y="86" width="40" height="18" rx="8" fill="' + url(k, 'metal') + '"/>';
    },
    alien: function (k) {
      return '<defs>' + grad(k, 'skin', '#d4ffa8', '#86dd5a', '#4fa33a') + '</defs>' +
        '<path d="M36 30 Q30 18 24 14" fill="none" stroke="#5fb544" stroke-width="3" stroke-linecap="round"/><path d="M64 30 Q70 18 76 14" fill="none" stroke="#5fb544" stroke-width="3" stroke-linecap="round"/>' +
        '<g class="beacon"><circle cx="24" cy="14" r="6" fill="#fff36a" filter="url(#' + k('glow') + ')"/><circle cx="76" cy="14" r="6" fill="#fff36a" filter="url(#' + k('glow') + ')"/></g><circle cx="24" cy="14" r="4" fill="#fff8a8"/><circle cx="76" cy="14" r="4" fill="#fff8a8"/>' +
        '<ellipse cx="50" cy="108" rx="28" ry="26" fill="' + url(k, 'skin') + '"/><path d="M50 24 C72 24 82 38 80 54 C78 70 66 84 50 84 C34 84 22 70 20 54 C18 38 28 24 50 24Z" fill="' + url(k, 'skin') + '"/>' + shine(36, 34, 9, 5) +
        eye(36, 54, 1.25) + eye(50, 46, 1.25, -0.5) + eye(64, 54, 1.25, -1) + blush(30, 66, 4) + blush(70, 66, 4) + smile(50, 69, 5, '#2f6b22');
    },
    sun: function (k) {
      var rays = ''; for (var i = 0; i < 12; i++) rays += '<path d="M50 4 Q54 14 50 18 Q46 14 50 4Z" fill="' + url(k, 'ray') + '" transform="rotate(' + i * 30 + ' 50 50)"/>';
      return '<defs>' + grad(k, 'face', '#fff6c2', '#ffd447', '#f6a521') + line(k, 'ray', '#ffe066', '#ff9d2e') + '<radialGradient id="' + k('halo') + '"><stop offset=".45" stop-color="#ffd447" stop-opacity=".55"/><stop offset="1" stop-color="#ffd447" stop-opacity="0"/></radialGradient></defs>' +
        '<circle cx="50" cy="50" r="46" fill="' + url(k, 'halo') + '" class="pulse"/><g class="spin2" style="transform-origin:50px 50px">' + rays + '</g>' +
        '<circle cx="50" cy="50" r="28" fill="' + url(k, 'face') + '"/>' + shine(40, 38, 8, 4) + happy(40, 49, 4.500, '#7a4310') + happy(60, 49, 4.500, '#7a4310') +
        blush(34, 58, 5) + blush(66, 58, 5) + '<path d="M42 58 Q50 67 58 58 Q50 62 42 58Z" fill="#c0541c"/>';
    },
    planet: function (k) {
      return '<defs>' + grad(k, 'p', '#d9c4ff', '#9a7cf2', '#5e46c2') + line(k, 'ring', '#ffe7a8', '#f2b54b', 0) + '<clipPath id="' + k('c') + '"><circle cx="50" cy="52" r="24"/></clipPath></defs>' +
        star(14, 22, 3, 0) + star(84, 18, 2.400, -0.8) + star(86, 80, 3, -1.600) + star(18, 82, 2, -0.4) +
        '<path d="M14 58 A37 11 -14 0 1 86 40" fill="none" stroke="' + url(k, 'ring') + '" stroke-width="5" stroke-linecap="round" opacity=".9"/>' +
        '<circle cx="50" cy="52" r="24" fill="' + url(k, 'p') + '"/><g clip-path="url(#' + k('c') + ')"><path d="M20 44 Q50 36 80 44 L80 49 Q50 41 20 49Z" fill="#fff" opacity=".22"/><path d="M20 62 Q50 54 80 62 L80 66 Q50 58 20 66Z" fill="#3c2a99" opacity=".25"/></g>' + shine(40, 40, 7, 4) +
        happy(42, 53, 3.500, '#2b1f66') + happy(58, 53, 3.500, '#2b1f66') + blush(37, 60, 3.500) + blush(63, 60, 3.500) + smile(50, 60, 3, '#2b1f66') +
        '<path d="M86 40 A37 11 -14 0 1 14 58" fill="none" stroke="' + url(k, 'ring') + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="0 52 200"/>' +
        '<g class="orbit" style="transform-origin:50px 52px"><circle cx="50" cy="13" r="5" fill="#e9edf2"/><circle cx="48.500" cy="11.500" r="1.800" fill="#fff"/><circle cx="52" cy="14.500" r="1.100" fill="#b9c1cc"/></g>';
    },
    stopwatch: function (k) {
      var ticks = ''; for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6; ticks += '<circle cx="' + (50 + Math.sin(a) * 19).toFixed(1) + '" cy="' + (56 - Math.cos(a) * 19).toFixed(1) + '" r="' + (i % 3 ? 1 : 1.800) + '" fill="#3a3f4a"/>'; }
      return '<defs>' + line(k, 'case', '#f4f7fa', '#7f8b99', 30) + grad(k, 'face', '#ffffff', '#f6f8fb', '#d9dee6', 0.4, 0.35) + '</defs>' +
        '<rect x="43" y="10" width="14" height="10" rx="3" fill="' + url(k, 'case') + '"/><rect x="45" y="18" width="10" height="8" fill="#8d9aa8"/><rect x="70" y="20" width="9" height="8" rx="2.500" fill="' + url(k, 'case') + '" transform="rotate(40 74 24)"/>' +
        '<circle cx="50" cy="56" r="33" fill="' + url(k, 'case') + '"/><circle cx="50" cy="56" r="27" fill="' + url(k, 'face') + '"/>' + ticks +
        '<path d="M50 56 m-17 0 a17 17 0 0 1 17 -17 L50 56Z" class="av-a" opacity=".22"/>' +
        '<g class="tick" style="transform-origin:50px 56px"><rect x="48.800" y="35" width="2.400" height="24" rx="1.200" fill="#ff4d5e"/></g><circle cx="50" cy="56" r="3.400" fill="#3a3f4a"/>' + shine(36, 40, 12, 5);
    },
    rocket: function (k) {
      var dots = [[14, 10], [80, 16], [24, 40], [76, 52], [12, 70], [58, 8], [88, 86], [30, 90]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.300" style="fill:var(--av-dot)"/><circle cx="' + p[0] + '" cy="' + (p[1] + 100) + '" r="1.300" style="fill:var(--av-dot)"/>'; }).join('');
      return '<defs>' + line(k, 'body', '#ffffff', '#c6cfdb', 0) + '<linearGradient id="' + k('fire') + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c2"/><stop offset=".4" stop-color="#ffb02e"/><stop offset="1" stop-color="#ff5a2e" stop-opacity="0"/></linearGradient>' +
        grad(k, 'glass', '#d9f6ff', '#56c2f0', '#1f6fae') + '<clipPath id="' + k('r') + '"><path d="M50 12 C66 26 68 50 63 70 L37 70 C32 50 34 26 50 12Z"/></clipPath></defs>' +
        '<g class="drift" style="--d:100px">' + dots + '</g><g class="bob">' +
        '<g class="flick" style="transform-origin:50% 0"><path d="M40 70 Q50 104 60 70Z" fill="' + url(k, 'fire') + '" filter="url(#' + k('glow') + ')"/><path d="M43 70 Q50 96 57 70Z" fill="' + url(k, 'fire') + '"/></g>' +
        '<path d="M37 52 L24 70 Q30 72 38 68Z" class="av-a"/><path d="M63 52 L76 70 Q70 72 62 68Z" class="av-a"/>' +
        '<path d="M50 12 C66 26 68 50 63 70 L37 70 C32 50 34 26 50 12Z" fill="' + url(k, 'body') + '"/><g clip-path="url(#' + k('r') + ')"><rect x="30" y="8" width="40" height="20" class="av-a"/><rect x="30" y="62" width="40" height="10" fill="#9aa6b4"/></g>' +
        '<circle cx="50" cy="42" r="8.500" fill="#9aa6b4"/><circle cx="50" cy="42" r="6.500" fill="' + url(k, 'glass') + '"/>' + shine(47.500, 39.500, 2.600, 1.400) + '</g>';
    },
    hourglass: function (k) {
      return '<defs>' + line(k, 'wood', '#c98e58', '#7d4f2a') + line(k, 'sand', '#ffe08a', '#e6a93a') + '<clipPath id="' + k('g') + '"><path d="M30 24 H70 C70 38 56 44 54 50 C56 56 70 62 70 76 H30 C30 62 44 56 46 50 C44 44 30 38 30 24Z"/></clipPath></defs>' +
        '<g class="flip" style="transform-origin:50px 50px">' +
        '<path d="M30 24 H70 C70 38 56 44 54 50 C56 56 70 62 70 76 H30 C30 62 44 56 46 50 C44 44 30 38 30 24Z" fill="#dff3ff" opacity=".5"/>' +
        '<g clip-path="url(#' + k('g') + ')"><g class="sand-top" style="transform-origin:50px 50px"><rect x="28" y="32" width="44" height="18" fill="' + url(k, 'sand') + '"/></g>' +
        '<g class="sand-low" style="transform-origin:50px 76px"><rect x="28" y="58" width="44" height="18" fill="' + url(k, 'sand') + '"/></g><rect class="stream" x="49" y="48" width="2" height="26" fill="#f0c25c"/></g>' +
        '<path d="M33 28 C34 36 40 41 45 46" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" opacity=".7"/>' +
        '<rect x="24" y="16" width="52" height="9" rx="4.500" fill="' + url(k, 'wood') + '"/><rect x="24" y="75" width="52" height="9" rx="4.500" fill="' + url(k, 'wood') + '"/>' +
        '<rect x="27" y="24" width="4" height="52" rx="2" fill="#8d5d33"/><rect x="69" y="24" width="4" height="52" rx="2" fill="#8d5d33"/></g>';
    },
    coin: function (k) {
      return '<defs>' + grad(k, 'gold', '#fff3b8', '#f2c14e', '#c58c1c', 0.35, 0.3) + '<clipPath id="' + k('c') + '"><circle cx="50" cy="50" r="30"/></clipPath></defs>' +
        star(18, 22, 4, 0) + star(82, 76, 3.500, -1.300) + star(80, 24, 2.600, -0.600) +
        '<g class="coinspin" style="transform-origin:50px 50px"><circle cx="50" cy="53" r="30" fill="#a8740f"/><circle cx="50" cy="50" r="30" fill="' + url(k, 'gold') + '"/>' +
        '<circle cx="50" cy="50" r="23" fill="none" stroke="#d9a53a" stroke-width="2.400"/><circle cx="50" cy="50" r="23" fill="none" stroke="#fff3c4" stroke-width=".8" opacity=".8" transform="translate(-.8 -.8)"/>' +
        '<text x="51" y="61" text-anchor="middle" font-family="inherit" font-weight="900" font-size="28" fill="#a8740f">S!</text>' +
        '<text x="50" y="60" text-anchor="middle" font-family="inherit" font-weight="900" font-size="28" fill="#fff0b0">S!</text>' +
        '<g clip-path="url(#' + k('c') + ')"><g transform="rotate(28 50 50)"><rect class="sweep" x="-10" y="0" width="12" height="100" fill="#fff" opacity=".55"/></g></g></g>';
    },
    pencil: function (k) {
      var heart = 'M36 62 C40 52 54 58 54 70 C54 80 36 88 36 88 C36 88 18 80 18 70 C18 58 32 52 36 62Z', t = 'dur="4s" repeatCount="indefinite"';
      return '<defs>' + line(k, 'wood', '#ffd95a', '#f2a81d', 0) + '</defs>' +
        '<path d="' + heart + '" pathLength="100" stroke-dasharray="100" fill="none" stroke="var(--accent)" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round">' +
        '<animate attributeName="stroke-dashoffset" values="100;0;0;0" keyTimes="0;.62;.9;1" ' + t + '/><animate attributeName="opacity" values="1;1;0;0" keyTimes="0;.86;.96;1" ' + t + '/></path>' +
        star(70, 76, 3.500, -0.4) + star(20, 28, 3, -1.200) +
        '<g><animateMotion path="' + heart + '" keyPoints="0;1;1" keyTimes="0;.62;1" calcMode="linear" ' + t + '/>' +
        '<g transform="rotate(35)"><g transform="translate(-64 -66)"><rect x="57" y="8" width="14" height="44" rx="2" fill="' + url(k, 'wood') + '"/><rect x="57" y="8" width="4.500" height="44" fill="#fff" opacity=".25"/>' +
        '<rect x="57" y="4" width="14" height="9" rx="3" fill="#ff9db3"/><rect x="56" y="12" width="16" height="5" fill="#c3ccd6"/>' +
        '<path d="M57 52 L64 66 L71 52Z" fill="#f3d2a2"/><path d="M61.600 61 L64 66 L66.400 61Z" fill="#3a3f4a"/></g></g></g>';
    }
  };
  var Art = root.Art || (typeof module !== 'undefined' && module.exports && require('./art.js'));
  Art.avatar = function (id) { return DRAW[id] ? make(DRAW[id]) : make(function () { return ''; }); };
})(this);
