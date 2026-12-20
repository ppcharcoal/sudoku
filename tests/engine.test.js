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
console.log('ok');
