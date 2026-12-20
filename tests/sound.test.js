// Renders every sound and checks it is audible, does not clip and ends. NODE_PATH=<node_modules> node tests/sound.test.js
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('file://' + path.resolve(__dirname, '../app/src/main/assets/index.html'));
  const r = await p.evaluate(async () => {
    const o = {};
    for (const n of Sound.names) { const d = await Sound.render(n, n === 'boing' ? 0.5 : 5); let peak = 0, end = 0; d.forEach((v, i) => { v = Math.abs(v); if (v > peak) peak = v; if (v > 0.002) end = i; }); o[n] = [+peak.toFixed(2), +(end / 44.1).toFixed(0)]; }
    return o;
  });
  console.log(Object.entries(r).map(([n, [k, ms]]) => `${n} ${k} ${ms}ms`).join(', '));
  for (const [n, [peak, ms]] of Object.entries(r)) { assert(peak > 0.02, n + ' is silent'); assert(peak < 1, n + ' clips'); assert(ms < 2150, n + ' too long'); }
  await b.close(); console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
