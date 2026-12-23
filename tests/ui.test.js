// Plays the game with real touch events. Needs Playwright: NODE_PATH=<node_modules> node tests/ui.test.js [screenshot dir]
const { chromium } = require('playwright');
const assert = require('assert'), path = require('path');
const out = process.argv[2];
// PAGE=updates/games/<code>.html tests a published version instead of the source.
const url = 'file://' + path.resolve(process.env.PAGE || path.join(__dirname, '../app/src/main/assets/index.html'));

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
    const wear = async k => { await page.evaluate(k => { [...document.querySelectorAll('#wearKinds button')].find(b => b.textContent === k).click(); }, k); await page.waitForTimeout(60); };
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
// Dragging the ground turns the scene, sliding over the board plays its tiles, and things react to taps.
    await page.evaluate(() => Scene.theme(0, 0, true)); await page.waitForTimeout(100);
    const corner = await page.evaluate(() => Scene.look().cell(80)), gx = corner[0] + 50, gy = Math.min(st.y + st.height - 6, corner[1] + 26);
    const y0 = (await look()).yaw; await touch('touchStart', gx, gy); for (let i = 1; i < 8; i++) await touch('touchMove', gx - i * 10, gy); await touch('touchEnd');
    assert(Math.abs((await look()).yaw - y0) > 0.1, 'dragging the ground spins it'); await page.waitForTimeout(2200);
    const at = i => page.evaluate(i => Scene.look().cell(i), i), y1 = (await look()).yaw, c0 = await at(36), c1 = await at(44);
    await touch('touchStart', ...c0); for (let i = 1; i <= 10; i++) await touch('touchMove', c0[0] + (c1[0] - c0[0]) * i / 10, c0[1] + (c1[1] - c0[1]) * i / 10);
    l = await look(); assert(l.acts.slice(36, 45).filter(a => a === 'hop').length >= Math.min(2, l.tiles.slice(36, 45).filter(Boolean).length), 'tiles jump under the finger'); await shot('slide');
    await touch('touchEnd'); assert.strictEqual((await look()).yaw, y1, 'and the board stays where it is'); await page.waitForTimeout(700);
    l = await look(); const hole = l.tiles.findIndex((v, i) => !v && i > 20); if (hole >= 0) { await touch('touchStart', ...await at(hole)); await touch('touchEnd'); await page.waitForTimeout(800); assert((await look()).tiles[hole] > 0, 'an empty hole gets a tile'); }
    l = await look(); const n = l.at.findIndex((a, i) => l.kinds[i] === 'tree' && a[0] > 24 && a[0] < w - 24 && a[1] > st.y + 40 && a[1] < st.y + st.height - 10);
    if (n >= 0) { await touch('touchStart', l.at[n][0], l.at[n][1] - 8); await touch('touchEnd'); await page.waitForTimeout(200); l = await look(); assert(l.hit.some(Boolean) && l.bits > 0, 'a tree drops leaves'); await shot('react'); }
    // A free patch of ground ripples.
    l = await look(); const mids = await Promise.all([0, 8, 72, 80].map(at)), low = mids.sort((a, b) => b[1] - a[1])[0];
    for (let k = 14, done = false; k < 60 && !done; k += 8) { const y = low[1] + k; if (y > st.y + st.height - 4) break; await touch('touchStart', low[0], y); await touch('touchEnd'); done = (await look()).rings > 0; if (done && w > 400) { await page.waitForTimeout(200); await shot('ripple'); } if (k > 50) assert(done, 'the ground ripples'); }
    assert.strictEqual(await page.evaluate(() => 'flip' in Scene.look()), false);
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
    const quick = s.history[0].t < 480;
    assert.deepStrictEqual(s.got.sort(), ['beat0', 'beat1', 'beat2'].concat(quick ? ['fastHard'] : [], ['rank0']));
    assert.strictEqual(s.coins, 30 + 35, 'paid for earlier wins, and 35 for this Hard'); assert.match(await page.textContent('#rXp'), /\+35 coins/);
    assert.match(await page.textContent('#rUnlocks'), /ExpertDifficulty unlocked/); assert.match(await page.textContent('#rUnlocks'), /City, Oil rig, Factory/);
    assert(!/Elo is/.test(await page.textContent('#sheet-result')), 'no Elo explanation on the result');
    await page.tap('#rUnlocks [aria-label="Use Orange color"]'); assert.strictEqual((await state()).accent, 'orange');
    assert.strictEqual(await page.evaluate(() => onBack()), true);
    assert(await page.locator('#play').isVisible()); assert(await page.locator('#resume').isHidden());
    assert.strictEqual(await page.locator('#tabs .dot').count(), 1);

    // Switching screens slides, and quick taps never leave two screens up.
    await page.tap('[data-tab=profile]'); await page.waitForTimeout(90); assert.strictEqual(await page.locator('.screen.out-left').count(), 1); await shot('switch'); await page.waitForTimeout(450);
    for (const t of ['awards', 'play', 'profile', 'play']) { await page.evaluate(t => document.querySelector(`[data-tab=${t}]`).click(), t); await page.waitForTimeout(40); }
    await page.waitForTimeout(400); assert.deepStrictEqual(await page.evaluate(() => [...document.querySelectorAll('.screen:not([hidden])')].map(e => e.id)), ['play']);
    assert(await page.locator('#scene').isVisible()); assert.strictEqual(await page.locator('.in-left, .in-right, .out-left, .out-right').count(), 0);
    // Achievements and profile
    await page.tap('[data-tab=awards]'); await page.waitForTimeout(100); await noSideScroll(); await shot('awards');
    assert.strictEqual(await page.locator('.award.got').count() - await page.locator('#rUnlocks .award.got').count(), quick ? 5 : 4);
    assert.match(await page.textContent('#miniCoins'), /^65$/);
    await page.tap('[data-tab=profile]'); await page.fill('#name', 'Maja'); await page.press('#name', 'Enter');
    await page.setInputFiles('#photoInput', path.resolve(__dirname, '../app/src/main/res/mipmap-xxxhdpi/ic_launcher.png'));
    await page.waitForTimeout(400); await noSideScroll();
    s = await state(); assert.strictEqual(s.name, 'Maja'); assert.strictEqual(s.avatar, 'photo');
    await wear('Colors'); await page.tap('#accents .pick[aria-label="Purple, locked"]'); await page.waitForTimeout(250);
    assert.strictEqual((await state()).accent, 'orange'); assert.match(await page.textContent('#toast'), /to unlock/); await shot('profile'); await page.waitForTimeout(100);
    await wear('Frames'); await page.tap('#frames .pick[aria-label=Bronze]'); assert.strictEqual((await state()).frame, 'rank0');

    // Backgrounds: open for beaten difficulties only, and used in every difficulty.
    await wear('Places'); await noSideScroll(); await page.evaluate(() => document.querySelector('[data-place="3/0"]').click()); assert.strictEqual((await state()).place, 'random'); assert.match(await page.textContent('#toast'), /Beat Expert/);
    await page.evaluate(() => document.querySelector('[data-place="2/1"]').click()); assert.strictEqual((await state()).place, '2/1');
    await page.waitForTimeout(500); await page.evaluate(() => { document.querySelector('#profile').scrollTop = document.querySelector('#placesTitle').offsetTop - 12; }); await page.waitForTimeout(700); await shot('places');
    assert(await page.evaluate(() => { const c = document.querySelector('[data-place="0/1"] canvas'), d = c.getContext('2d').getImageData(150, 120, 1, 1).data; return d[3] > 0; }), 'previews are drawn');
    await page.tap('[data-tab=play]'); await page.waitForTimeout(500); assert.strictEqual(await page.evaluate(() => Scene.look().place), 'Oil rig');
    await page.tap('#newGame'); await page.waitForTimeout(350); await page.tap('.level >> nth=0'); await page.waitForTimeout(2300);
    assert.strictEqual((await state()).game.diff, 0); assert.strictEqual(await page.evaluate(() => Scene.look().place), 'Oil rig'); await page.tap('#back'); await page.waitForTimeout(900);
    await page.tap('[data-tab=profile]'); await page.waitForTimeout(400);
    await wear('Pictures'); await noSideScroll(); await page.evaluate(() => { document.querySelector('#profile').scrollTop = 0; });
    await page.tap('#toSettings'); await page.waitForTimeout(500); await noSideScroll(); assert(await page.locator('#updCheck').isVisible()); assert(await page.locator('#tabs').isHidden()); await shot('settings');
    await page.tap('#settingsBack'); await page.waitForTimeout(500); assert(await page.locator('#profile').isVisible());

    // Version 1 save: stats carry over and earned achievements are credited.
    await restart(() => ({ name: 'Maja', avatar: 2, theme: 'dark', xp: 4200, played: 5.2e7, beaten: [12, 20, 31, 9, 2], game: null,
      history: Array.from({ length: 25 }, (_, i) => ({ p: 90 + i, d: 2 + i % 2, t: 600 + i * 7, m: i % 4 })) }));
    s = await state();
    assert.deepStrictEqual(s.got.filter(x => !/beat/.test(x)).sort(), ['clean2', 'coins1000', 'hours10', 'level10', 'rank0', 'rank1', 'rank2', 'total10', 'total50']);
    assert.strictEqual(s.coins, 12 * 10 + 20 * 20 + 31 * 35 + 9 * 60 + 2 * 100, 'old wins are paid for');

    // The shop: too little money, buying, using, and shop places in every difficulty.
    await page.tap('[data-tab=shop]'); await page.waitForTimeout(450); await noSideScroll(); await shot('shop');
    assert.strictEqual(await page.locator('#shopGrid .item').count(), 10);
    const buy = async (kind, name) => {
      await page.evaluate(k => { [...document.querySelectorAll('#shopKinds button')].find(b => b.textContent === k).click(); }, kind); await page.waitForTimeout(150);
      await page.tap(`#shopGrid .item[aria-label^="${name},"]`); await page.waitForTimeout(350);
      const before = (await state()).coins, go = await page.textContent('#itemGo');
      await page.tap('#itemGo'); await page.waitForTimeout(150); assert.strictEqual(await page.textContent('#itemGo'), 'Use it');
      await page.tap('#itemGo'); await page.waitForTimeout(150); assert.strictEqual(await page.textContent('#itemGo'), 'In use');
      const after = await state(); assert.strictEqual(after.coins, before - +go.match(/\d+/)[0]); await page.evaluate(() => onBack()); await page.waitForTimeout(250); return after;
    };
    s = await buy('Colors', 'Neon'); assert.strictEqual(s.accent, 'neon'); assert(await page.evaluate(() => document.documentElement.classList.contains('fx-neon')));
    s = await buy('Frames', 'Comet'); assert.strictEqual(s.frame, 'comet');
    s = await buy('Pictures', 'Fox'); assert.strictEqual(s.avatar, 'fox');
    await page.evaluate(() => { [...document.querySelectorAll('#shopKinds button')].find(b => b.textContent === 'Places').click(); }); await page.waitForTimeout(700); await shot('shop-places');
    s = await buy('Places', 'Beach'); assert.strictEqual(s.place, '5/0'); assert.deepStrictEqual(s.owned, ['neon', 'comet', 'fox', '5/0']);
    await page.tap('#shopGrid .item[aria-label^="Carnival,"]'); await page.waitForTimeout(300); assert(await page.isDisabled('#itemGo')); assert.match(await page.textContent('#itemGo'), /more coins/); await shot('item-short');
    await page.evaluate(() => onBack()); await page.waitForTimeout(250);
    await page.tap('[data-tab=play]'); await page.waitForTimeout(600); assert.strictEqual(await page.evaluate(() => Scene.look().place), 'Beach'); await shot('beach-menu');
    await shot('v1-play'); await page.tap('[data-tab=profile]'); await wear('Frames'); await page.tap('#frames .pick[aria-label=Gold]'); await wear('Colors'); await page.tap('#accents .pick[aria-label=Blue]');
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
