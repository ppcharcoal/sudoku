// Tester mode: lends every item on the testing channel, and a restart puts things back. NODE_PATH=<node_modules> node tests/tester.test.js
const {chromium}=require('playwright');const assert=require('assert');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:412,height:870}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://' + require('path').resolve(__dirname, '../app/src/main/assets/index.html'));
await p.evaluate(()=>{localStorage.state=JSON.stringify({channel:'testing',beaten:[1,0,0,0,0]});Storage.prototype.setItem=()=>{};});await p.reload();await p.waitForTimeout(800);await p.click('[data-tab=profile]');await p.waitForTimeout(500);await p.click('#toSettings');await p.waitForTimeout(500);
const vis=await p.evaluate(()=>!document.getElementById('testerBox').hidden);assert(vis,'tester box hidden on testing');
await p.evaluate(()=>[...document.querySelectorAll('#testerBox button')][1].click());await p.waitForTimeout(300);await p.click('#settingsBack');await p.waitForTimeout(500);
const locked=await p.evaluate(()=>document.querySelectorAll('#accents .locked, #frames .locked, #pictures .locked').length);assert.strictEqual(locked, 0, 'items still locked in tester mode');
await p.evaluate(()=>{const b=[...document.querySelectorAll('#accents button')].find(x=>/Neon/.test(x.getAttribute('aria-label')||x.textContent));b&&b.click();});
const acc=await p.evaluate(()=>JSON.parse(localStorage.state).accent);assert.strictEqual(acc,'neon');
await p.reload();await p.waitForTimeout(800);await p.click('[data-tab=profile]');await p.waitForTimeout(500);await p.click('#toSettings');await p.waitForTimeout(500);
const after=await p.evaluate(()=>[JSON.parse(localStorage.state).accent, document.querySelectorAll('#accents .locked').length, document.querySelector('#testerBox button[aria-pressed=true]').textContent]);assert.deepStrictEqual(after,['mono',19,'Off']);
await p.evaluate(()=>{localStorage.state=JSON.stringify({channel:'release'});Storage.prototype.setItem=()=>{};});await p.reload();await p.waitForTimeout(500);await p.click('[data-tab=profile]');await p.waitForTimeout(400);await p.click('#toSettings');await p.waitForTimeout(500);
assert(await p.evaluate(()=>document.getElementById('testerBox').hidden));assert.deepStrictEqual(errs,[]);console.log('ok');
await b.close()})()
