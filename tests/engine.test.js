// node tests/engine.test.js
const assert = require('assert');
const E = require('../app/src/main/assets/engine.js');
const N = +process.argv[2] || 60;

for (const d of E.DIFFS) {
  const seen = new Set(), levels = {}, clues = {};
  let max = 0, total = 0;
  for (let i = 0; i < N; i++) {
    const t = Date.now(), g = E.generate(d.id), ms = Date.now() - t;
    max = Math.max(max, ms); total += ms;
    assert.strictEqual(E.countSolutions(g.puzzle, 3), 1, 'exactly one solution');
    for (const u of E.UNITS) assert.strictEqual(new Set(u.map(c => g.solution[c])).size, 9, 'valid solution');
    g.puzzle.forEach((v, c) => assert(v === 0 || v === g.solution[c], 'clues match the solution'));
    seen.add(g.puzzle.join(''));
    levels[g.level] = (levels[g.level] || 0) + 1;
    clues[g.clues] = (clues[g.clues] || 0) + 1;
  }
  assert.strictEqual(seen.size, N, 'every game is different');
  console.log(d.name.padEnd(7), 'avg', Math.round(total / N) + 'ms', 'max', max + 'ms', 'technique', levels, 'clues', clues);
}

const par = d => E.score(d, E.DIFFS[d].par, 0).points * 25;
assert.deepStrictEqual([0, 1, 2, 3, 4].map(d => E.rankOf(par(d))), [1, 2, 3, 4, 4]);
assert(E.score(0, 1, 0).points * 25 < E.RANKS[2].min, 'Easy alone cannot reach Gold');
assert(E.score(2, 1, 0).points * 25 < E.RANKS[4].min, 'Hard alone cannot reach Diamond');
assert(E.score(2, 600, 3).points < E.score(2, 600, 0).points);
assert(E.score(2, 900, 0).points < E.score(2, 600, 0).points);
assert.strictEqual(E.elo(Array(30).fill({ p: 10 })), 250, 'only the last 25 count');
assert.deepStrictEqual(E.levelOf(0), { level: 1, into: 0, need: 100 });
assert.deepStrictEqual(E.levelOf(260), { level: 3, into: 10, need: 200 });

// Every reward has exactly one way to get it: free, one achievement, or the shop. Shop things are never achievement prizes.
assert.strictEqual(E.ACHS.length, 28);
for (const [kind, list] of [['accent', E.ACCENTS], ['frame', E.FRAMES], ['avatar', E.AVATARS]]) {
  const prizes = E.ACHS.map(a => a[kind]).filter(Boolean);
  assert.strictEqual(new Set(prizes).size, prizes.length, kind + ' prizes are unique');
  for (const p of prizes) assert(list.some(x => x.id === p && !x.price), kind + ' ' + p + ' is a prize, not for sale');
  for (const x of list.slice(kind === 'avatar' ? 0 : 1)) assert(x.price ? !prizes.includes(x.id) : prizes.includes(x.id), kind + ' ' + x.id);
  assert.strictEqual(new Set(list.map(x => x.id)).size, list.length);
}
const shop = k => k.filter(x => x.price).length;
assert.deepStrictEqual([shop(E.ACCENTS), shop(E.AVATARS), shop(E.FRAMES), E.PLACE_ITEMS.length], [10, 10, 10, 5]);
for (const list of [E.ACCENTS, E.FRAMES, E.AVATARS]) {     // moving things cost more than plain ones of the same kind
  const plain = list.filter(x => x.price && !x.anim && !x.fx).map(x => x.price), fancy = list.filter(x => x.price && (x.anim || x.fx)).map(x => x.price);
  if (plain.length) assert(Math.min(...fancy) > Math.max(...plain));
}
assert.deepStrictEqual(E.COINS.map((_, d) => E.coinsFor(d, 1)), [10, 20, 35, 60, 100]); assert.strictEqual(E.coinsFor(4, 0), 150);
const ids = s => E.earned(s).map(a => a.id), fresh = { beaten: [0, 0, 0, 0, 0], flawless: [0, 0, 0, 0, 0], best: 0 };
assert.deepStrictEqual(ids(fresh), []);
assert.deepStrictEqual(ids({ ...fresh, beaten: [0, 0, 1, 0, 0], flawless: [0, 0, 1, 0, 0] }), ['beat2', 'clean2', 'rank0']);
assert(!ids({ ...fresh, beaten: [49, 0, 0, 0, 0], best: 1 }).includes('total50'));
assert.deepStrictEqual(ids({ ...fresh, fastest: [0, 0, 470, 0, 1300], bestStreak: 5, xp: 99999, played: 3.6e7, notes: 300, earned: 1000, owned: Array(10).fill('x') }).sort(),
  ['coins1000', 'collector', 'fastHard', 'hours10', 'level10', 'level25', 'notes300', 'streak5']);
// Accents stay readable as text on tiles and under a number, in both themes
const lum = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
for (const a of E.ACCENTS) { assert(ratio(a.light, '#ffffff') > 4.5, a.name + ' light'); assert(ratio(a.dark, '#2e2e2e') > 4.5, a.name + ' dark'); }
console.log('ok');
