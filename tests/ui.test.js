// Plays the game with real touch events. Needs Playwright: NODE_PATH=<node_modules> node tests/ui.test.js [screenshot dir]
const { chromium } = require('playwright');
const assert = require('assert'), path = require('path');
const out = process.argv[2];
const url = 'file://' + path.resolve(__dirname, '../app/src/main/assets/index.html');

(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[320, 568], [360, 640], [412, 915], [800, 1100]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    const shot = n => out && page.screenshot({ path: `${out}/${w}-${n}.png` });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('state')));
    const mid = async s => { const b = await page.locator(s).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b.height]; };
    async function drag(d, cell, hold) {
      const [tx, ty, th] = await mid(`.tile >> nth=${d - 1}`), [cx, cy] = await mid(`.cell[data-i="${cell}"]`);
      const ey = cy + th * 0.8;                        // the tile floats above the finger
      await touch('touchStart', tx, ty);
      await touch('touchMove', (tx + cx) / 2, (ty + ey) / 2);
      await touch('touchMove', cx, ey);
      if (hold) { await page.waitForTimeout(500); await hold(); }
      await touch('touchEnd');
    }
    await page.goto(url); await page.waitForTimeout(150); await shot('menu-empty');
    assert(await page.locator('#resume').isHidden());

    await page.tap('#newGame'); await page.waitForTimeout(350); await shot('new');
    await page.tap('#diffList .row:nth-child(3)'); await page.waitForTimeout(200);
    const fits = await page.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect(), i = document.querySelector('.info').getBoundingClientRect(),
        t = document.querySelector('#tray').getBoundingClientRect();
      return { ok: b.left >= 0 && b.right <= innerWidth && b.top >= i.bottom && b.bottom <= t.top && t.bottom <= innerHeight,
        tile: document.querySelector('.tile').offsetWidth, cell: document.querySelector('.cell').offsetWidth };
    });
    assert(fits.ok, 'board and tray fit'); assert(fits.tile >= 44, 'tiles are thumb sized');

    let g = (await state()).game;
    const empty = g.grid.map((v, i) => v ? -1 : i).filter(i => i >= 0);

    // Preview outline sits exactly on the square, and the drop lands there.
    const a = empty[Math.floor(empty.length / 2)];
    await drag(g.solution[a], a, async () => {
      const [gx, gy] = await mid('#ghost'), [cx, cy] = await mid(`.cell[data-i="${a}"]`);
      assert(await page.locator('#ghost.on').count() === 1); assert(Math.abs(gx - cx) < 1 && Math.abs(gy - cy) < 1, 'outline on target');
      const tile = await page.locator('.held > div').boundingBox(), o = await page.locator('#ghost').boundingBox();
      assert(tile.y + tile.height < o.y + o.height * 0.35, 'tile does not hide the outline');
      await shot('drag');
    });
    await page.waitForTimeout(300);
    g = (await state()).game; assert.strictEqual(g.grid[a], g.solution[a]); assert.strictEqual(g.mistakes, 0);

    // Wrong number: one mistake, square stays empty.
    const b = empty.find(i => i !== a && !g.grid[i]);
    let bad = 1; while (bad === g.solution[b] || g.grid.filter(v => v === bad).length === 9) bad++;
    await drag(bad, b); await page.waitForTimeout(250); await shot('wrong'); await page.waitForTimeout(700);
    g = (await state()).game; assert.strictEqual(g.grid[b], 0); assert.strictEqual(g.mistakes, 1);
    assert.strictEqual(await page.locator('.held').count(), 0);

    // Filled square: no outline, nothing happens.
    const filled = g.puzzle.findIndex(v => v);
    await drag(bad, filled, async () => assert.strictEqual(await page.locator('#ghost.on').count(), 0));
    await page.waitForTimeout(300);
    assert.deepStrictEqual((await state()).game.grid, g.grid); assert.strictEqual((await state()).game.mistakes, 1);

    // Notes
    await page.tap('#notes');
    for (const n of [1, 2, 3]) if (g.grid.filter(v => v === n).length < 9) { await drag(n, b); await page.waitForTimeout(200); }
    assert((await state()).game.notes[b] > 0); assert.strictEqual((await state()).game.mistakes, 1);
    await shot('notes'); await page.tap('#notes');

    // Pause with the arrow: the clock stops, also after the app is closed and opened again.
    await page.waitForTimeout(1100); await page.tap('#back'); await page.waitForTimeout(100); await shot('menu-paused');
    const t1 = (await state()).game.ms; assert(t1 > 1000);
    await page.waitForTimeout(1200); assert.strictEqual((await state()).game.ms, t1);
    await page.reload(); await page.waitForTimeout(500);
    const s2 = await state(); assert.strictEqual(s2.game.ms, t1); assert.strictEqual(s2.game.mistakes, 1);
    await page.tap('#resume'); await page.waitForTimeout(200);
    assert.strictEqual(await page.locator(`.cell[data-i="${a}"]`).textContent(), String(g.solution[a]));

    // Finish it.
    g = (await state()).game;
    for (const i of empty) if (!g.grid[i]) { await drag(g.solution[i], i); await page.waitForTimeout(240); }
    await page.waitForTimeout(2600); await shot('result');
    let s = await state();
    assert.strictEqual(s.game, null); assert.strictEqual(s.beaten[2], 1); assert.strictEqual(s.xp, 180);
    assert.strictEqual(s.history.length, 1); assert.strictEqual(s.history[0].m, 1);
    assert.strictEqual(s.history[0].p, Math.round(110 * Math.min(1.3, 1 + (1 - s.history[0].t / 840) * 0.6) * 0.92));
    assert.strictEqual(await page.evaluate(() => onBack()), true);
    assert(await page.locator('#menu').isVisible()); assert(await page.locator('#resume').isHidden());

    // Profile
    await page.tap('#editProfile'); await page.fill('#nameInput', 'Maja');
    await page.setInputFiles('#photoInput', path.resolve(__dirname, '../app/src/main/res/mipmap-xxxhdpi/ic_launcher.png'));
    await page.waitForTimeout(400); await shot('profile'); await page.tap('#saveProfile');
    assert.strictEqual(await page.textContent('#name'), 'Maja');

    // A long-time player, dark theme
    await page.evaluate(() => { const s = JSON.parse(localStorage.state); s.xp = 4200; s.played = 5.2e7; s.beaten = [12, 20, 31, 9, 2];
      s.history = Array.from({ length: 25 }, (_, i) => ({ p: 90 + i, d: 2 + i % 2, t: 600 + i * 7, m: i % 4 })); s.theme = 'dark'; localStorage.state = JSON.stringify(s);
      Storage.prototype.setItem = () => {}; });   // the closing page must not overwrite this
    await page.reload(); await page.waitForTimeout(1200); await shot('menu-dark');
    await page.tap('#rankBtn'); await page.waitForTimeout(350); await shot('ranks');
    assert.strictEqual(await page.evaluate(() => onBack()), true); assert.strictEqual(await page.evaluate(() => onBack()), false);
    await page.tap('#newGame'); await page.tap('#diffList .row:nth-child(5)'); await page.waitForTimeout(200);
    g = (await state()).game; const m = g.grid.indexOf(0);
    await drag(g.solution[m], m, () => shot('drag-dark'));
    assert.deepStrictEqual(errors, []);
    console.log(`${w}x${h} ok, cell ${fits.cell}px, tile ${fits.tile}px`);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
