// Plays the game with real touch events. Needs Playwright: NODE_PATH=<node_modules> node tests/ui.test.js [screenshot dir]
const { chromium } = require('playwright');
const assert = require('assert'), path = require('path');
const out = process.argv[2];
const url = 'file://' + path.resolve(__dirname, '../app/src/main/assets/index.html');

(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[412, 870], [320, 568], [360, 640], [800, 1100]]) {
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

    await page.goto(url); await page.waitForTimeout(600); assert(await page.locator('#loading').isHidden());
    assert(await page.locator('#resume').isHidden()); await noSideScroll(); await shot('play');

    // Only Easy is open at first.
    await page.waitForTimeout(2500); await shot('demo');
    await page.tap('#newGame'); await page.waitForTimeout(350); await shot('new');
    assert.strictEqual(await page.locator('.level.locked[aria-disabled=true]').count(), 4);
    await page.tap('.level >> nth=3', { force: true }); assert.strictEqual((await state())?.game || null, null);
    await page.tap('.level >> nth=0'); await page.waitForTimeout(300); await shot('swing1'); await page.waitForTimeout(300); await shot('swing2');
    await page.waitForTimeout(1500); assert.strictEqual((await state()).game.diff, 0);
    assert(await page.locator('#scene').isVisible()); assert.match(await page.evaluate(() => Scene.look().place), /Park|Cat garden|Farm/);
    assert.strictEqual(await page.locator('#game.entering').count(), 0);

    // With Medium beaten, Hard is open and Expert is not.
    await restart(() => ({ beaten: [1, 1, 0, 0, 0], flawless: [0, 0, 0, 0, 0], got: ['beat0', 'beat1', 'rank0'], theme: 'light' }));
    await page.tap('#newGame'); await page.waitForTimeout(350);
    assert.strictEqual(await page.locator('.level.locked').count(), 2);
    await page.evaluate(() => { Storage.prototype.setItem = function (k, v) { this[k] = v; }; });
    await page.tap('.level >> nth=2'); await page.waitForTimeout(60); assert(await page.locator('#loading').isVisible()); await shot('loading'); await page.waitForTimeout(2300); await shot('game');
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
    await page.tap('#notes'); await page.waitForTimeout(250); await drag(4, b, () => shot('notedrag')); await page.waitForTimeout(350); await drag(4, b); await page.waitForTimeout(350);
    for (const n of [1, 2, 3, 5, 8]) if (g.grid.filter(v => v === n).length < 9) { await drag(n, b); await page.waitForTimeout(300); }
    assert((await state()).game.notes[b] > 0); assert.strictEqual((await state()).game.mistakes, 1);
    await page.tap(`.cell[data-i="${b}"]`); await page.waitForTimeout(200); await shot('notes'); await page.tap('#notes');

    // Pause with the arrow: the clock stops, also after the app is closed and opened again.
    await page.waitForTimeout(600); await page.tap('#back'); await page.waitForTimeout(100);
    const t1 = (await state()).game.ms; assert(t1 > 1000);
    await page.waitForTimeout(1200); assert.strictEqual((await state()).game.ms, t1);
    await page.reload(); await page.waitForTimeout(500);
    const s2 = await state(); assert.strictEqual(s2.game.ms, t1); assert.strictEqual(s2.game.mistakes, 1);
    // The picker warns that the paused game would be given up; backing out keeps it.
    await shot('opening'); await page.tap('#newGame'); await page.waitForTimeout(350); assert.match(await page.textContent('#replaceNote'), /paused Hard/);
    await page.evaluate(() => onBack());
    assert.strictEqual((await state()).game.ms, t1);
    await page.waitForTimeout(2600); await shot('paused');
    // The menu never shows the paused puzzle, and it can be played with.
    const look = () => page.evaluate(() => Scene.look()), g9 = (await state()).game.grid;
    let l = await look(); assert(l.tiles.filter((v, i) => v && v === g9[i]).length < 20, 'menu board is not the paused one');
    const st = await page.locator('#stage').boundingBox(), px = st.x + st.width / 2, py = st.y + st.height * 0.53;
    await touch('touchStart', px, py); for (let i = 1; i < 9; i++) await touch('touchMove', px, py + i * 14);
    l = await look(); const canFlip = await page.evaluate(() => Scenery.info(2, JSON.parse(localStorage.state).places[2]).flip); assert.strictEqual(Math.abs(l.flip) > 0.3, !!canFlip, 'the board turns over only where that makes sense'); await page.waitForTimeout(80); await shot('flip'); await touch('touchEnd'); await page.waitForTimeout(2200);
    assert.strictEqual((await look()).flip, 0, 'board lands face up');
    // Hard flicks, up and down, in a place that allows flipping: one smooth turn, no jitter.
    await page.evaluate(() => Scene.theme(0, 0, true)); await page.waitForTimeout(100);
    for (const way of [-1, 1]) {
      await touch('touchStart', px, py); for (let i = 1; i < 7; i++) { await touch('touchMove', px, py + way * i * 30); } await touch('touchEnd');
      const track = await page.evaluate(() => new Promise(done => { const a = [], t = performance.now(); (function go() { const l = Scene.look(); a.push([l.flip, l.speed]); performance.now() - t < 2600 ? requestAnimationFrame(go) : done(a); })(); }));
      const speeds = track.map(t => t[1]).filter(v => Math.abs(v) > 0.6), turns = speeds.filter((v, i) => i && Math.sign(v) !== Math.sign(speeds[i - 1])).length;
      assert(Math.max(...track.map(t => Math.abs(t[1]))) < 17, 'flip is not wild'); assert(turns <= 2, 'flip does not change its mind: ' + turns); assert.strictEqual(track[track.length - 1][0], 0, 'ends face up');
    }
    const y0 = (await look()).yaw; await touch('touchStart', px, py); for (let i = 1; i < 8; i++) await touch('touchMove', px - i * 10, py); await touch('touchEnd');
    assert(Math.abs((await look()).yaw - y0) > 0.1, 'dragging sideways spins it'); await page.waitForTimeout(1500);
    l = await look(); const n = l.at.findIndex(a => a[0] > 20 && a[0] < w - 20 && a[1] > st.y + 30 && a[1] < st.y + st.height - 10);
    if (n >= 0) { await touch('touchStart', l.at[n][0], l.at[n][1] - 3); await touch('touchEnd'); assert((await look()).act.includes('tap'), 'scenery bounces'); }
    await touch('touchStart', px, py); await touch('touchEnd'); await page.waitForTimeout(250); await shot('spun'); await page.waitForTimeout(500);
    await page.tap('#resume'); await page.waitForTimeout(450); await shot('swing3'); await page.waitForTimeout(1300);
    assert.strictEqual(await page.locator(`.cell[data-i="${a}"]`).textContent(), String(g.solution[a]));

    // Finish it, dropping tiles faster than they land.
    g = (await state()).game;
    for (const i of empty) if (!g.grid[i]) { await drag(g.solution[i], i); await page.waitForTimeout(60); }
    await page.waitForTimeout(650); await shot('win'); await page.waitForTimeout(2200); await shot('result');
    let s = await state();
    assert.strictEqual(s.game, null); assert.strictEqual(s.beaten[2], 1); assert.strictEqual(s.flawless[2], 0); assert.strictEqual(s.xp, 180);
    assert.strictEqual(s.history.length, 1); assert.strictEqual(s.history[0].m, 1);
    assert.strictEqual(s.history[0].p, Math.round(110 * Math.min(1.3, 1 + (1 - s.history[0].t / 840) * 0.6) * 0.92));
    assert.deepStrictEqual(s.got.sort(), ['beat0', 'beat1', 'beat2', 'rank0']);
    assert.match(await page.textContent('#rUnlocks'), /ExpertDifficulty unlocked/);
    assert(!/Elo is/.test(await page.textContent('#sheet-result')), 'no Elo explanation on the result');
    await page.tap('#rUnlocks [aria-label="Use Orange color"]'); assert.strictEqual((await state()).accent, 'orange');
    assert.strictEqual(await page.evaluate(() => onBack()), true);
    assert(await page.locator('#play').isVisible()); assert(await page.locator('#resume').isHidden());
    assert.strictEqual(await page.locator('#tabs .dot').count(), 1);

    // Achievements and profile
    await page.tap('[data-tab=awards]'); await page.waitForTimeout(100); await noSideScroll(); await shot('awards');
    assert.strictEqual(await page.locator('.award.got').count() - await page.locator('#rUnlocks .award.got').count(), 4);
    await page.tap('[data-tab=profile]'); await page.fill('#name', 'Maja'); await page.press('#name', 'Enter');
    await page.setInputFiles('#photoInput', path.resolve(__dirname, '../app/src/main/res/mipmap-xxxhdpi/ic_launcher.png'));
    await page.waitForTimeout(400); await noSideScroll();
    s = await state(); assert.strictEqual(s.name, 'Maja'); assert.strictEqual(s.avatar, 'photo');
    await page.tap('#accents .locked >> nth=0'); await page.waitForTimeout(250);
    assert.strictEqual((await state()).accent, 'orange'); assert.match(await page.textContent('#toast'), /to unlock/); await shot('profile'); await page.waitForTimeout(100);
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
    await page.waitForTimeout(400); await page.tap('#newGame'); await page.waitForTimeout(300); await shot('new-dark'); await page.tap('.level >> nth=4'); await page.waitForTimeout(2500);
    if (w === 412) { await page.tap('#notes'); await page.waitForTimeout(300); await shot('notes-dark'); await page.tap('#notes'); }
    g = (await state()).game; const m = g.grid.indexOf(0, 30);
    await drag(g.solution[m], m, () => shot('drag-dark'));
    assert.deepStrictEqual(errors, []);
    console.log(`${w}x${h} ok, cell ${fits.cell}px, tile ${fits.tile}px`);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
