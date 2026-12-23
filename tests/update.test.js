// The update section with a stand-in for the Android app. NODE_PATH=<node_modules> node tests/update.test.js [screenshot dir]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 412, height: 870 } }), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    const d = JSON.parse(localStorage.d || '{}'); window.calls = [];
    window.say = (step, o) => setTimeout(() => onUpdate(step, btoa(unescape(encodeURIComponent(typeof o === 'string' ? o : JSON.stringify(o))))), 60);
    const log = n => (...a) => { calls.push([n, ...a]); };
    window.Android = { load: k => d[k] ?? null, save: (k, v) => { d[k] = v; localStorage.d = JSON.stringify(d); }, haptic() {}, bars() {}, systemDark: () => false, shell: () => 1,
      started: log('started'), checkUpdate: log('check'), installUpdate: log('install'), restart: log('restart'), openDownload: log('open') };
  });
  await p.goto('file://' + path.resolve(__dirname, '../app/src/main/assets/index.html')); await p.waitForTimeout(500);
  const calls = n => p.evaluate(n => calls.filter(c => c[0] === n), n), text = s => p.textContent(s), V = await p.evaluate(() => VERSION);
  assert.strictEqual((await calls('started')).length, 1);
  await p.click('[data-tab=profile]'); await p.waitForTimeout(500); await p.click('#toSettings'); await p.waitForTimeout(500); await p.waitForTimeout(450); await p.evaluate(() => { document.querySelector('#profile').scrollTop = 99999; });
  assert.match(await text('#updNow'), new RegExp(V.name));
  const check = async (step, o) => { await p.click('#updCheck'); assert(await p.isDisabled('#updCheck')); await p.evaluate(([s, o]) => say(s, o), [step, o]); await p.waitForTimeout(400); };
  await check('found', { version: V.name, code: V.code }); assert.match(await text('#updText'), /newest release/); assert.deepStrictEqual((await calls('check'))[0], ['check', 'release']);
  await check('found', { version: '1.0', code: 1 }); assert.match(await text('#updText'), /ahead/);
  await check('failed', 'Unable to resolve host'); assert.match(await text('#updText'), /internet/);
  await check('failed', 'status 404'); assert.match(await text('#updText'), /could not be found/);
  await check('found', '<html>'); assert.match(await text('#updText'), /No update information/);
  await p.click('#channels button:nth-child(2)');
  const next = { version: '9.9', code: V.code + 1, shell: 1, size: 240000, sha256: 'ab', signature: 'cd', notes: ['Snow on every roof', '<b>Not bold</b>'] };
  await check('found', next); assert.strictEqual((await calls('check')).pop()[1], 'testing');
  assert(await p.isVisible('#sheet-update')); assert.strictEqual(await p.locator('#updNotes b').count(), 0); if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/offer.png' });
  await p.click('#updGo'); assert.deepStrictEqual(await calls('install'), [['install', V.code + 1, 1, 'ab', 'cd']]);
  await p.evaluate(() => say('refused', 'content')); await p.waitForTimeout(500); assert.match(await text('#updText'), /safety check/); assert.strictEqual((await calls('restart')).length, 0);
  await check('found', next); await p.click('#updGo'); await p.evaluate(() => say('ready', '')); await p.waitForTimeout(1100);
  assert.strictEqual((await calls('restart')).length, 1); assert(await p.isVisible('#loading'));
  await p.addInitScript(() => { const load = Android.load; Android.load = k => k === 'state' ? JSON.stringify({ ...JSON.parse(load(k) || '{}'), last: 1, channel: 'testing' }) : load(k); });   // as if version 1 had just updated itself
  await p.reload(); await p.waitForTimeout(600); assert.match(await text('#toast'), /Updated to version/);
  await p.click('[data-tab=profile]'); await p.waitForTimeout(500); await p.click('#toSettings'); await p.waitForTimeout(500); await p.waitForTimeout(450);
  await check('found', { ...next, shell: 2 }); assert.match(await text('#updNotes'), /new app file/); await p.click('#updGo'); assert.strictEqual((await calls('open')).length, 1); assert.strictEqual((await calls('install')).length, 0);
  assert.deepStrictEqual(errors, []); await b.close(); console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
