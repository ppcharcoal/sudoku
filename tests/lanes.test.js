// Nothing may stand on a railway or in an animal's way, in the menu or in a game. NODE_PATH=<node_modules> node tests/lanes.test.js
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
(async () => {
  const b = await chromium.launch(), bad = [];
  for (const [w, h] of [[412, 870], [800, 1100]]) for (let d = 0; d < 6; d++) for (let n = 0; n < (d < 5 ? 3 : 5); n++) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto('file://' + path.resolve(__dirname, '../app/src/main/assets/index.html'));
    await p.evaluate(place => { localStorage.state = JSON.stringify({ beaten: [1, 1, 1, 1, 1], coins: 0, earned: 0, got: [], owned: ['5/0', '5/1', '5/2', '5/3', '5/4'], notes: 0, fastest: [0, 0, 0, 0, 0], streak: 0, bestStreak: 0, flawless: [0, 0, 0, 0, 0], made: [1, 1, 1, 1, 1], place }); Storage.prototype.setItem = () => {}; }, d + '/' + n);
    await p.reload(); await p.waitForTimeout(500);
    const check = async where => { for (const l of await p.evaluate(() => Scene.lanes())) if (l.room < 0) bad.push([await p.evaluate(() => Scene.look().place), w, where, l.lane, l.by, l.room].join(' ')); };
    await check('menu');
    await p.click('#newGame'); await p.waitForTimeout(350); await p.evaluate(() => document.querySelector('#levels .level').click()); await p.waitForTimeout(1500);
    await check('game'); await p.close();
  }
  await b.close(); assert.deepStrictEqual([...new Set(bad)], []); console.log('ok');
})();
