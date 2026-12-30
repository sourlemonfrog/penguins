'use strict';
// The cats' orchard: the numbers that every cat may bring, in both sizes.

const test = require('node:test');
const assert = require('node:assert/strict');
const { E, SMALL, BIG, CAT, D, seeded, view, percent, assertLegal, newWatch, playRound, always, sometimes, stateWith, shy, resident, allCats } = require('./orchard.test.js');

test('exercises: every rule holds for every cat over thousands of draws, with good variety', (t) => {
  const PER_CAT = 3000;
  const lines = [];
  for (const cat of SMALL.map((id) => CAT[id])) {
    const rng = seeded(cat.variant + 1);
    const pairs = new Set();
    const ones = {};
    const tens = new Set();
    let upperIsLarger = 0;
    let smallOnTop = 0;
    const state = stateWith({ [cat.id]: shy({ waiting: true }) }); // the only one calling, so it opens its type
    for (let n = 0; n < PER_CAT; n++) {
      const round = E.startRound(state, { day: D, rng });
      round.plan[0] = cat.carry;
      const q = E.nextQuestion(state, round, { day: D, rng });
      assert.equal(q.catId, cat.id);
      assertLegal(q);
      pairs.add(q.a + '+' + q.b);
      const key = [q.top[0], q.bottom[0]].sort().join('+');
      ones[key] = (ones[key] || 0) + 1;
      tens.add(q.result[1]);
      if (q.a > q.b) upperIsLarger++;
      if (q.a < 10) smallOnTop++;
    }
    const kinds = { plain: 20, carry: 20, zero: 5, short: cat.carry ? 25 : 20 }[cat.kind];
    assert.equal(Object.keys(ones).length, kinds, `${cat.id}: every pair of ones digits appears`);
    assert.ok(pairs.size > 200, `${cat.id}: ${pairs.size} different exercises`);
    if (cat.kind === 'short') assert.ok(Math.abs(smallOnTop / PER_CAT - 1 / 3) < 0.04, `${cat.id}: ${smallOnTop}`);
    else assert.ok(Math.abs(upperIsLarger / PER_CAT - 0.5) < 0.04);
    if (cat.id === 'c01' || cat.id === 'c05' || cat.id === 'c14' || cat.id === 'c17' || cat.id === 'c19') {
      lines.push(`${cat.kind}${cat.kind === 'short' && cat.carry ? ' (carry)' : ''}: ${pairs.size} different in ${PER_CAT} draws, answers in ${tens.size} decades`);
    }
  }
  lines.forEach((l) => t.diagnostic(l));
});

test('exercises: a cat does not bring the same numbers twice running, and a round varies its ones digits', () => {
  const rng = seeded(12);
  const state = E.createState();
  state.big = 'off';
  const watch = newWatch();
  let again = 0;
  for (let r = 0; r < 300; r++) {
    const last = Object.fromEntries(SMALL.map((id) => [id, view(state, id, D).last]));
    const { seen } = playRound(state, { day: D + r, rng }, sometimes(rng), watch);
    seen.forEach((q) => { if (last[q.catId] && last[q.catId].a + last[q.catId].b === q.sum && [last[q.catId].a, last[q.catId].b].includes(q.a)) again++; });
    assert.equal(new Set(seen.map((q) => [q.top[0], q.bottom[0]].sort().join())).size, 6);
  }
  assert.equal(again, 0);
});

/** Only this big cat can come: it waits, and today's new cats were all met already. */
const onlyThisOne = (id) => stateWith({ ...allCats(() => resident({ metDay: D })), [id]: shy({ waiting: true }) }, { big: 'on' });

test('three digits: every rule holds for every big cat over thousands of draws, with good variety', (t) => {
  const PER_CAT = 3000;
  for (const id of BIG) {
    const cat = CAT[id];
    const rng = seeded(cat.variant + 1);
    const state = onlyThisOne(id);
    const all = new Set();
    const columns = [new Set(), new Set(), new Set()];
    let shorter = 0;
    let onTop = 0;
    let upperIsLarger = 0;
    for (let n = 0; n < PER_CAT; n++) {
      const round = E.startRound(state, { day: D, rng });
      round.sizes[0] = true;
      const q = E.nextQuestion(state, round, { day: D, rng });
      assert.equal(q.catId, id);
      assertLegal(q);
      all.add(q.a + '+' + q.b);
      columns.forEach((c, i) => c.add([q.top[i], q.bottom[i]].join()));
      if (q.a < 100 || q.b < 100) shorter++;
      if (q.a < 100) onTop++;
      if (q.a > q.b) upperIsLarger++;
    }
    assert.ok(all.size > PER_CAT * 0.85, `${id}: ${all.size} different exercises`);
    assert.equal(columns[0].size, cat.marks[0] ? 45 : 36, `${id}: every pair of ones digits appears`);
    if (cat.kind === 'bigPlain' || cat.kind === 'bigChain') assert.equal(shorter, 0);
    else {
      assert.ok(Math.abs(shorter / PER_CAT - 1 / 4) < 0.03, `${id}: ${shorter} with a two-digit number`);
      assert.ok(Math.abs(onTop / shorter - 1 / 3) < 0.07, `${id}: ${onTop} on top`);
    }
    if (!shorter) assert.ok(Math.abs(upperIsLarger / PER_CAT - 0.5) < 0.04);
    if (id === 'c21' || cat.kind !== CAT[BIG[BIG.indexOf(id) - 1]]?.kind) {
      t.diagnostic(`${cat.kind}: ${all.size} different in ${PER_CAT} draws, ${percent(shorter, PER_CAT)} with a two-digit number`);
    }
  }
});

test('three digits: also with no luck at all there is always a legal one, never twice in a round', () => {
  for (const id of BIG) {
    for (const rng of [() => 0, () => 0.9999999999, () => 0.5, () => 0.24]) {
      const state = onlyThisOne(id);
      const round = E.startRound(state, { day: D, rng });
      const pairs = new Set();
      for (let n = 0; n < 40; n++) {
        round.sizes = [true];
        const q = E.nextQuestion(state, round, { day: D, rng });
        assertLegal(q);
        assert.equal(q.catId, id);
        pairs.add([q.a, q.b].sort().join());
        round.current = null;
      }
      assert.equal(pairs.size, 40);
    }
  }
});
