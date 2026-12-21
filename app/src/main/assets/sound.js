/* All sounds are made on the spot from short tones and noise, like small wooden tiles. No audio files. */
(function (root) {
  'use strict';
  var ctx = null, out = null, hiss = null, enabled = true, last = {};
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];             // pentatonic: each number has its own note and any order sounds good
  function pitch(d) { return 392 * Math.pow(2, SCALE[(d - 1) % 9] / 12); }

  function connect(c) {
    ctx = c;
    var squash = c.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; squash.release.value = 0.12;
    out = c.createGain(); out.gain.value = 1.5; out.connect(squash); squash.connect(c.destination);
    var b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    hiss = b;
  }
  function tone(at, f, to, gain, len, type) {
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function noise(at, f, to, q, gain, len, type) {
    var s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
    s.buffer = hiss; b.type = type || 'bandpass'; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain * 1.8, t + Math.min(0.004, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
  }
  function wood(at, f, gain) {                             // struck bar: a note plus two quick overtones
    tone(at, f, f, gain, 0.26); tone(at, f * 2.76, f * 2.76, gain * 0.34, 0.09); tone(at, f * 5.4, f * 5.4, gain * 0.16, 0.045);
  }

  function click(at, f, gain) {                            // a small soft click, like a plastic tile touching wood
    tone(at, f * 1.5, f, gain, 0.035); tone(at, f * 3.1, f * 3.1, gain * 0.25, 0.018);
    noise(at, f * 4, f * 4, 2.5, gain * 0.25, 0.008);
  }
  var SOUNDS = {
    pick: function (d) { noise(0, 2600, 2600, 1.2, 0.3, 0.025); tone(0, pitch(d || 3) * 0.75, pitch(d || 3) * 1.1, 0.26, 0.09, 'triangle'); },
    hover: function () { noise(0, 3800, 3800, 1.5, 0.22, 0.016); },
    land: function (d) { tone(0, 170, 62, 0.75, 0.12); noise(0, 1500, 500, 0.8, 0.5, 0.035); wood(0.004, pitch(d), 0.34); },
    home: function () { tone(0, 230, 130, 0.26, 0.06); noise(0, 1800, 1800, 1, 0.2, 0.02); },
    wrong: function () {
      [0, 0.075, 0.15].forEach(function (t, i) { noise(t, 900 - i * 120, 500, 2, 0.5 - i * 0.12, 0.04); });
      tone(0, 208, 196, 0.3, 0.16, 'triangle'); tone(0.14, 147, 131, 0.34, 0.26, 'triangle');
    },
    write: function () { noise(0, 3600, 5200, 2.2, 0.3, 0.055); noise(0.075, 5000, 3300, 2.2, 0.26, 0.06); },
    erase: function () { [0, 0.06, 0.12].forEach(function (t) { noise(t, 1900, 2500, 1.4, 0.2, 0.045); }); },
    notesOn: function () { noise(0, 2200, 6000, 1.6, 0.26, 0.1); tone(0.05, 660, 660, 0.16, 0.09, 'triangle'); tone(0.12, 990, 990, 0.16, 0.14, 'triangle'); },
    notesOff: function () { noise(0, 5000, 1600, 1.6, 0.24, 0.1); tone(0.05, 660, 660, 0.16, 0.09, 'triangle'); tone(0.12, 440, 440, 0.18, 0.14, 'triangle'); },
    select: function (d) { wood(0, pitch(d || 5) * 0.5, 0.13); },
    tap: function () { click(0, 700, 0.18); },
    open: function () { click(0, 620, 0.2); click(0.05, 830, 0.16); },
    close: function () { click(0, 830, 0.16); click(0.05, 560, 0.18); },
    grab: function () { click(0, 520, 0.14); },
    tick: function () { click(0, 900 + Math.random() * 120, 0.07); },
    locked: function () { tone(0, 150, 120, 0.4, 0.07, 'triangle'); tone(0.09, 150, 110, 0.36, 0.09, 'triangle'); },
    unit: function () { [5, 6, 7, 9].forEach(function (d, i) { wood(0.12 + i * 0.065, pitch(d), 0.24); }); },
    win: function () {
      [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (d, i) { wood(0.1 + i * 0.075, pitch(d), 0.26); });
      [1, 3, 4, 6].forEach(function (d) { tone(0.86, pitch(d), pitch(d), 0.13, 1.1, 'triangle'); });
    },
    unlock: function () { [6, 8, 9].forEach(function (d, i) { wood(i * 0.09, pitch(d) * 1.5, 0.2); }); noise(0.1, 6000, 9000, 1, 0.07, 0.35); },
    rankup: function () { [1, 3, 4, 6].forEach(function (d, i) { tone(i * 0.11, pitch(d), pitch(d), 0.2, 0.5, 'triangle'); wood(i * 0.11, pitch(d) * 2, 0.14); }); tone(0, 98, 98, 0.4, 0.7); },
    swing: function () { click(0, 520, 0.18); click(0.07, 700, 0.15); click(0.14, 940, 0.12); noise(0, 500, 900, 0.7, 0.05, 0.3, 'lowpass'); },
    note: function (d) { wood(0, pitch(d), 0.3); },
    rustle: function () { [0, 0.07, 0.15, 0.22].forEach(function (t, i) { noise(t, 3000 + i * 500, 5200, 1.2, 0.24 - i * 0.04, 0.09); }); },
    splash: function () { noise(0, 900, 3200, 0.9, 0.4, 0.2); [0.06, 0.13, 0.19].forEach(function (t, i) { tone(t, 500 + i * 190, 900 + i * 260, 0.13, 0.06); }); },
    thump: function () { tone(0, 120, 60, 0.5, 0.12); noise(0, 500, 300, 0.8, 0.25, 0.05); },
    ding: function () { tone(0, 1180, 1180, 0.16, 0.5); tone(0, 2360, 2360, 0.07, 0.25); tone(0.09, 1570, 1570, 0.13, 0.5); },
    bell: function () { [1, 2, 2.76, 4.07].forEach(function (m, i) { tone(0, 330 * m, 330 * m, 0.2 / (i + 1), 1.3 - i * 0.22); }); },
    horn: function () { [147, 185, 220].forEach(function (f) { tone(0, f, f * 0.985, 0.17, 0.75, 'triangle'); }); },
    honk: function () { [0, 0.16].forEach(function (t) { tone(t, 392, 392, 0.14, 0.11, 'square'); tone(t, 494, 494, 0.1, 0.11, 'square'); }); },
    whirr: function () { noise(0, 300, 1000, 2, 0.2, 0.4); noise(0.35, 1000, 350, 2, 0.17, 0.6); tone(0, 90, 170, 0.16, 0.45, 'triangle'); tone(0.4, 170, 80, 0.14, 0.55, 'triangle'); },
    fire: function () { noise(0, 500, 1300, 0.7, 0.25, 0.35); [0.1, 0.17, 0.27, 0.33].forEach(function (t) { noise(t, 2500, 2500, 2, 0.24, 0.015); }); },
    sparkle: function () { [7, 9, 8, 9].forEach(function (d, i) { tone(i * 0.06, pitch(d) * 2, pitch(d) * 2, 0.1, 0.25); }); },
    launch: function () { noise(0, 200, 400, 0.6, 0.22, 0.8, 'lowpass'); noise(0.5, 300, 900, 0.7, 0.16, 1.2, 'lowpass'); tone(0.5, 90, 200, 0.14, 1.2, 'triangle'); },
    pop: function () { tone(0, 300, 700, 0.3, 0.06); noise(0, 1500, 1500, 1, 0.3, 0.03); },
    baa: function () {
      var t = ctx.currentTime, o = ctx.createOscillator(), v = ctx.createOscillator(), w = ctx.createGain(), b = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(285, t + 0.5);
      v.frequency.value = 17; w.gain.value = 26; v.connect(w); w.connect(o.frequency); b.type = 'bandpass'; b.Q.value = 1.6; b.frequency.value = 1050;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.26, t + 0.05); g.gain.setValueAtTime(0.26, t + 0.34); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(b); b.connect(g); g.connect(out); o.start(t); v.start(t); o.stop(t + 0.57); v.stop(t + 0.57);
    },
    slide: function () { click(0, 640, 0.1); noise(0, 700, 1300, 1.1, 0.07, 0.1); },
    deal: function () { noise(0, 1700 + Math.random() * 1500, 1200, 1.5, 0.16, 0.022); tone(0, 240 + Math.random() * 120, 130, 0.12, 0.045); },
    boing: function (size) {                               // size 0 to 1: bigger is deeper
      var f = 520 - 330 * (size || 0); tone(0, f * 0.7, f * 1.5, 0.3, 0.09); tone(0.08, f * 1.4, f * 0.8, 0.22, 0.16); tone(0.2, f * 0.9, f * 1.15, 0.1, 0.12);
    },
    meow: function () {
      var t = ctx.currentTime, o = ctx.createOscillator(), b = ctx.createBiquadFilter(), g = ctx.createGain(), f = 0.9 + Math.random() * 0.3;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(430 * f, t); o.frequency.linearRampToValueAtTime(760 * f, t + 0.13); o.frequency.linearRampToValueAtTime(470 * f, t + 0.42);
      b.type = 'bandpass'; b.Q.value = 3; b.frequency.setValueAtTime(900, t); b.frequency.linearRampToValueAtTime(2100, t + 0.16); b.frequency.linearRampToValueAtTime(800, t + 0.42);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.06); g.gain.setValueAtTime(0.3, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
      o.connect(b); b.connect(g); g.connect(out); o.start(t); o.stop(t + 0.46);
    }
  };
  var GAP = { deal: 22, hover: 35, boing: 40, tick: 45 };            // milliseconds between repeats, so fast runs do not pile up

  root.Sound = {
    play: function (name, arg) {
      if (!enabled || !SOUNDS[name] || document.hidden) return;
      var now = performance.now();
      if (now - (last[name] || -999) < (GAP[name] || 12)) return;
      last[name] = now;
      try {
        if (!ctx) connect(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
        if (ctx.state !== 'running') ctx.resume();
        SOUNDS[name](arg);
      } catch (e) { enabled = false; }                     // no audio on this device
    },
    enable: function (yes) { enabled = yes; if (!yes && ctx) ctx.suspend(); },
    sleep: function () { if (ctx) ctx.suspend(); },
    names: Object.keys(SOUNDS),
    /* For tests: renders one sound without playing it. */
    render: function (name, arg) {
      var keep = [ctx, out, hiss], c = new OfflineAudioContext(1, 44100 * 2.2, 44100);
      connect(c); SOUNDS[name](arg); ctx = keep[0]; out = keep[1]; hiss = keep[2];
      return c.startRendering().then(function (b) { return b.getChannelData(0); });
    }
  };
})(this);
