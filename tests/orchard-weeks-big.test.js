'use strict';
// The cats' orchard: whole weeks of play in which the three-digit exercises open by themselves.

const test = require('node:test');
const assert = require('node:assert/strict');
const { E, SMALL, BIG, simulate, SEEDS, median, KIDS } = require('./orchard.test.js');

test('three digits open by themselves: whole weeks of play for several children', (t) => {
  const runs = {};
  const day = (n) => (n === Infinity ? 'never' : n);
  for (const name of Object.keys(KIDS)) {
    const list = (runs[name] = SEEDS.slice(0, 10).map((seed) => simulate({ ...KIDS[name], seed })));
    const mid = (f) => median(list.map(f));
    const at = [1, 3, 7, 14, 28, 56].filter((d) => d <= KIDS[name].days);
    t.diagnostic(`${name}: open on day ${day(mid((s) => s.opened))} with ${mid((s) => s.met(Math.min(s.opened, 999), SMALL))} two-digit cats met, `
      + `${Math.round(100 * mid((s) => s.solo))}% unaided | met/residents, two digits + three, by day ${at.map((d) => `${d}: ${mid((s) => s.met(d, SMALL))}/${mid((s) => s.settled(d, SMALL))}+${mid((s) => s.met(d, BIG))}/${mid((s) => s.settled(d, BIG))}`).join(', ')}`
      + ` | big ones all met day ${day(mid((s) => s.allMet(BIG)))}, residents ${day(mid((s) => s.allSettled(BIG)))}, all 32 residents ${day(mid((s) => s.allSettled()))}`);
  }
  for (const [name, list] of Object.entries(runs)) {
    for (const s of list) {
      assert.ok(s.opened > 1, 'never on the first day');
      assert.ok(s.met(s.opened - 1, SMALL) >= 12 && s.met(s.opened, SMALL) === 20 || s.opened === Infinity, 'first everybody who is here');
      assert.ok(s.allSettled() > 6, 'nobody finishes in six days');
      const mixed = s.watch.rounds.filter((r) => r.mixed);
      // Two digits go on: every round has at least two (see playRound), and nobody there is forgotten.
      const last = s.graded.slice(-120);
      if (mixed.length > 20) assert.ok(new Set(last.filter((q) => q.size === 2).map((q) => q.catId)).size >= 12, name + ': two-digit cats still come');
      if (mixed.length > 40) assert.ok(s.met(999, BIG) === 12 && s.settled(999, BIG) >= 6, `${name}: ${s.met(999, BIG)} met, ${s.settled(999, BIG)} settled`);
      assert.ok(s.settled(60) >= 1);
    }
  }
  ['accurate, 1 round a day', 'accurate, 2 rounds a day', 'accurate, 5 rounds a day'].forEach((name) => runs[name].forEach((s) => {
    assert.ok(s.opened <= 12, `${name}: day ${s.opened}`);
    assert.ok(s.allMet(BIG) <= 28 && s.allSettled(BIG) <= 45, name);
  }));
  // Whoever still needs help with nearly everything is not given three digits.
  runs['nearly everything is hard, 1 a day'].forEach((s) => assert.equal(s.opened, Infinity));
});
