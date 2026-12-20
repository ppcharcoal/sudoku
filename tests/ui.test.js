// Plays the game with real touch events. Needs Playwright: NODE_PATH=<node_modules> node tests/ui.test.js [screenshot dir]
const { chromium } = require('playwright');
const assert = require('assert'), path = require('path');
const out = process.argv[2];
const url = 'file://' + path.resolve(__dirname, '../app/src/main/assets/index.html');

(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[320, 568], [360, 640], [412, 870], [800, 1100]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    const shot = n => out && page.screenshot({ path: `${out}/${w}-${n}.png` });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('state')));
    const mid = async s => { const b = await page.locator(s).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b.height]; };
    // Replaces the save. The closing page must not overwrite it.
    const restart = async change => {
      await page.evaluate(([f]) => { const s = JSON.parse(localStorage.state || '{}'); const n = (0, eval)('(' + f + ')')(s) || s; localStorage.state = JSON.stringify(n); Storage.prototype.setItem = () => {}; }, [change.toString()]);
      await page.reload(); await page.waitForTimeout(300);
    };
    async function drag(d, cell, hold) {
      const [tx, ty, th] = await mid(`.slot[data-d="${d}"] .top`), [cx, cy] = await mid(`.cell[data-i="${cell}"]`);
      const ey = cy + th * 0.8;                        // the tile floats above the finger
      await touch('touchStart', tx, ty);
      await touch('touchMove', (tx + cx) / 2, (ty + ey) / 2);
      await touch('touchMove', cx, ey);
      if (hold) { await page.waitForTimeout(500); await hold(); }
      await touch('touchEnd');
    }
    const noSideScroll = async () => assert.deepStrictEqual(await page.evaluate(() => [...document.querySelectorAll('.screen:not([hidden])')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id)), []);

    await page.goto(url); await page.waitForTimeout(150);
    assert(await page.locator('#resume').isHidden()); await noSideScroll(); await shot('play');

    // Pick Hard on the map and play it.
    await page.tap('.stop[data-i="4"]'); await page.waitForTimeout(150); await shot('train');
    await page.tap('.stop[data-i="2"]'); await page.waitForTimeout(700);
    assert.match(await page.textContent('#start'), /Play Hard/);
    await page.tap('#start'); await page.waitForTimeout(260); await shot('deal'); await page.waitForTimeout(1200); await shot('game');
    const fits = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect(), b = r('#board'), i = r('.info'), t = r('#tray');
      return { ok: b.left >= 0 && b.right <= innerWidth && b.top >= i.bottom && b.bottom + 8 <= t.top && t.bottom <= innerHeight,
        tile: document.querySelector('.slot').offsetWidth, cell: document.querySelector('.cell').offsetWidth };
    });
    assert(fits.ok, 'board and tray fit'); assert(fits.tile >= 44, 'tiles are thumb sized');

    let g = (await state()).game;
    const empty = g.grid.map((v, i) => v ? -1 : i).filter(i => i >= 0);
    const count = async d => +(await page.locator(`.slot[data-d="${d}"] small`).textContent());

    // Outline sits exactly on the square and stays visible, the stack gets one lower, and the drop lands there.
    const a = empty[Math.floor(empty.length / 2)], before = await count(g.solution[a]);
    await drag(g.solution[a], a, async () => {
      const [gx, gy] = await mid('#ghost'), [cx, cy] = await mid(`.cell[data-i="${a}"]`);
      assert(await page.locator('#ghost.on').count() === 1); assert(Math.abs(gx - cx) < 1 && Math.abs(gy - cy) < 1, 'outline on target');
      const tile = await page.locator('.held > div').boundingBox(), o = await page.locator('#ghost').boundingBox();
      assert(tile.y + tile.height < o.y + o.height * 0.35, 'tile does not hide the outline');
      assert.strictEqual(await count(g.solution[a]), before - 1);
      await shot('drag');
    });
    await page.waitForTimeout(170); await shot('fall'); await page.waitForTimeout(90); await shot('land'); await page.waitForTimeout(500);
    g = (await state()).game; assert.strictEqual(g.grid[a], g.solution[a]); assert.strictEqual(g.mistakes, 0);
    assert.strictEqual(await count(g.solution[a]), before - 1);

    // Wrong number: one mistake, square stays empty, tile goes back on its stack.
    const b = empty.find(i => i !== a && !g.grid[i]);
    let bad = 1; while (bad === g.solution[b] || g.grid.filter(v => v === bad).length === 9) bad++;
    const n0 = await count(bad);
    await drag(bad, b); await page.waitForTimeout(330); await shot('wrong'); await page.waitForTimeout(900);
    g = (await state()).game; assert.strictEqual(g.grid[b], 0); assert.strictEqual(g.mistakes, 1);
    assert.strictEqual(await page.locator('.held').count(), 0); assert.strictEqual(await count(bad), n0);

    // Filled square: no outline, nothing happens.
    const filled = g.puzzle.findIndex(v => v);
    await drag(bad, filled, async () => assert.strictEqual(await page.locator('#ghost.on').count(), 0));
    await page.waitForTimeout(400);
    assert.deepStrictEqual((await state()).game.grid, g.grid); assert.strictEqual((await state()).game.mistakes, 1);

    // Notes
    await page.tap('#notes');
    for (const n of [1, 2, 3, 5, 8]) if (g.grid.filter(v => v === n).length < 9) { await drag(n, b); await page.waitForTimeout(300); }
    assert((await state()).game.notes[b] > 0); assert.strictEqual((await state()).game.mistakes, 1);
    await page.tap(`.cell[data-i="${b}"]`); await page.waitForTimeout(200); await shot('notes'); await page.tap('#notes');

    // Pause with the arrow: the clock stops, also after the app is closed and opened again.
    await page.waitForTimeout(600); await page.tap('#back'); await page.waitForTimeout(100); await shot('paused');
    const t1 = (await state()).game.ms; assert(t1 > 1000);
    await page.waitForTimeout(1200); assert.strictEqual((await state()).game.ms, t1);
    await page.reload(); await page.waitForTimeout(500);
    const s2 = await state(); assert.strictEqual(s2.game.ms, t1); assert.strictEqual(s2.game.mistakes, 1);
    // A new game asks before replacing the paused one.
    await page.tap('#start'); await page.waitForTimeout(350); await page.tap('#replaceNo');
    assert.strictEqual((await state()).game.ms, t1);
    await page.tap('#resume'); await page.waitForTimeout(200);
    assert.strictEqual(await page.locator(`.cell[data-i="${a}"]`).textContent(), String(g.solution[a]));

    // Finish it, dropping tiles faster than they land.
    g = (await state()).game;
    for (const i of empty) if (!g.grid[i]) { await drag(g.solution[i], i); await page.waitForTimeout(60); }
    await page.waitForTimeout(650); await shot('win'); await page.waitForTimeout(2200); await shot('result');
    let s = await state();
    assert.strictEqual(s.game, null); assert.strictEqual(s.beaten[2], 1); assert.strictEqual(s.flawless[2], 0); assert.strictEqual(s.xp, 180);
    assert.strictEqual(s.history.length, 1); assert.strictEqual(s.history[0].m, 1);
    assert.strictEqual(s.history[0].p, Math.round(110 * Math.min(1.3, 1 + (1 - s.history[0].t / 840) * 0.6) * 0.92));
    assert.deepStrictEqual(s.got.sort(), ['beat2', 'rank0']);
    assert(!/Elo is/.test(await page.textContent('#sheet-result')), 'no Elo explanation on the result');
    await page.tap('#rUnlocks .btn'); assert.strictEqual((await state()).accent, 'orange');
    assert.strictEqual(await page.evaluate(() => onBack()), true);
    assert(await page.locator('#play').isVisible()); assert(await page.locator('#resume').isHidden());
    assert.strictEqual(await page.locator('#tabs .dot').count(), 1);

    // Achievements and profile
    await page.tap('[data-tab=awards]'); await page.waitForTimeout(100); await noSideScroll(); await shot('awards');
    assert.strictEqual(await page.locator('.award.got').count() - await page.locator('#rUnlocks .award').count(), 2);
    await page.tap('[data-tab=profile]'); await page.fill('#name', 'Maja'); await page.press('#name', 'Enter');
    await page.setInputFiles('#photoInput', path.resolve(__dirname, '../app/src/main/res/mipmap-xxxhdpi/ic_launcher.png'));
    await page.waitForTimeout(400); await noSideScroll();
    s = await state(); assert.strictEqual(s.name, 'Maja'); assert.strictEqual(s.avatar, 'photo');
    await page.tap('#accents .locked >> nth=0'); await page.waitForTimeout(250);
    assert.strictEqual((await state()).accent, 'orange'); assert.match(await page.textContent('#toast'), /to unlock/); await shot('profile');
    await page.tap('#frames .pick[aria-label=Bronze]'); assert.strictEqual((await state()).frame, 'rank0');

    // Version 1 save: stats carry over and earned achievements are credited.
    await restart(() => ({ name: 'Maja', avatar: 2, theme: 'dark', xp: 4200, played: 5.2e7, beaten: [12, 20, 31, 9, 2], game: null,
      history: Array.from({ length: 25 }, (_, i) => ({ p: 90 + i, d: 2 + i % 2, t: 600 + i * 7, m: i % 4 })) }));
    s = await state();
    assert.deepStrictEqual(s.got.filter(x => !/beat/.test(x)).sort(), ['clean2', 'rank0', 'rank1', 'rank2', 'total10', 'total50']);
    await shot('v1-play'); await page.tap('[data-tab=profile]'); await page.tap('#frames .pick[aria-label=Gold]'); await page.tap('#accents .pick[aria-label=Blue]');
    await page.waitForTimeout(1000); await page.evaluate(() => { document.querySelector('#profile').scrollTop = 0; }); await shot('profile-dark');
    await page.evaluate(() => { document.querySelector('#profile').scrollTop = 9999; }); await page.waitForTimeout(100); await shot('custom-dark');
    await page.tap('#toRanks'); await page.waitForTimeout(100); await noSideScroll(); await shot('ranks');
    await page.evaluate(() => { document.querySelector('#ranks').scrollTop = 9999; }); await page.waitForTimeout(100); await shot('ranks2');
    const back = []; for (let i = 0; i < 3; i++) back.push(await page.evaluate(() => onBack()));
    assert.deepStrictEqual(back, [true, true, false], 'ranks, profile, play, leave');
    await page.tap('.stop[data-i="4"]'); await page.tap('#start'); await page.waitForTimeout(1300);
    g = (await state()).game; const m = g.grid.indexOf(0, 30);
    await drag(g.solution[m], m, () => shot('drag-dark'));
    assert.deepStrictEqual(errors, []);
    console.log(`${w}x${h} ok, cell ${fits.cell}px, tile ${fits.tile}px`);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
