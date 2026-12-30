'use strict';
// The cats' orchard: whole weeks of play with two digits. The rules themselves are asserted inside playRound, for
// every exercise of every imagined child. With three digits: orchard-weeks-big.test.js.

const test = require('node:test');
const assert = require('node:assert/strict');
const { E, SMALL, simulate, SEEDS, median, KIDS } = require('./orchard.test.js');

test('two digits only: whole weeks of play for several children', (t) => {
  const runs = {};
  for (const name of Object.keys(KIDS)) {
    const list = (runs[name] = SEEDS.map((seed) => simulate({ ...KIDS[name], seed, big: 'off' })));
    const mid = (f) => median(list.map(f));
    const at = [1, 3, 7, 14, 28, 56].filter((d) => d <= KIDS[name].days);
    t.diagnostic(`${name}: ${Math.round(100 * mid((s) => s.solo))}% unaided | met/residents by day ${at.map((d) => `${d}: ${mid((s) => s.met(d))}/${mid((s) => s.settled(d))}`).join(', ')}`
      + ` | all met day ${mid((s) => s.allMet(SMALL))}, all residents day ${mid((s) => s.allSettled(SMALL))}, longest dry spell ${Math.max(...list.map((s) => s.longestDry))} rounds`);
  }
  for (const s of Object.values(runs).flat()) {
    assert.ok(s.allSettled(SMALL) > 3, 'nobody finishes in three days');
    assert.ok(s.met(1) >= 6);
    assert.ok(s.settled(60) >= 1, 'everybody gets residents');
  }
  runs['accurate, 1 round a day'].forEach((s) => assert.ok(s.allSettled(SMALL) <= 24 && s.longestDry <= 5));
  runs['accurate, 2 rounds a day'].forEach((s) => assert.ok(s.allSettled(SMALL) <= 14));
  runs['forgets the 1 half the time, 1 a day'].forEach((s) => assert.ok(s.met(21) === 20 && s.settled(28) >= 8));
  runs['weak at adding to 20, 1 a day'].forEach((s) => assert.ok(s.met(21) === 20 && s.settled(28) >= 8));
  runs['once a week, 2 rounds'].forEach((s) => assert.ok(s.settled(29) >= 6 && s.met(29) >= 12));
  runs['nearly everything is hard, 1 a day'].forEach((s) => assert.ok(s.met(21) === 20 && s.settled(60) >= 4));
});

test('the parent screen can tell the children apart', (t) => {
  const after = (name, seed) => E.insight(simulate({ ...KIDS[name], days: 20, seed, big: 'off' }).state);
  let flagged = 0;
  for (const seed of SEEDS) {
    const weak = after('weak at adding to 20, 1 a day', seed);
    if (weak.ones.missed >= weak.ones.asked / 4) flagged++;
    const forgets = after('forgets the 1 half the time, 1 a day', seed);
    assert.equal(forgets.slips[0].slip, 'forgot');
    assert.ok(forgets.ones.missed < forgets.ones.asked / 4);
    const good = after('accurate, 1 round a day', seed);
    assert.ok(good.solo >= 0.85 * good.asked);
    assert.ok(good.ones.missed < good.ones.asked / 4);
  }
  t.diagnostic(`the note about adding to 20 would show for ${flagged} of ${SEEDS.length} children who miss a third of those sums`);
  assert.ok(flagged >= SEEDS.length / 2);
});
