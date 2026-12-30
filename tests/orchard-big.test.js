'use strict';
// The cats' orchard: three-digit exercises, and rounds that hold both sizes.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  E, IDS, SMALL, BIG, CAT, GRADES, D, seeded, copy, view, percent, right, reply, assertLegal, longestRun, newWatch, playRound, always, sometimes,
  stateWith, shy, resident, allCats, everyone,
} = require('./orchard.test.js');

/** Only this big cat can come: it waits, and today's new cats were all met already. */
const only = (id) => stateWith({ ...allCats(() => resident({ metDay: D })), [id]: shy({ waiting: true }) }, { big: 'on' });

test('exercises: every rule holds for every big cat over thousands of draws, with good variety', (t) => {
  const PER_CAT = 3000;
  for (const id of BIG) {
    const cat = CAT[id];
    const rng = seeded(cat.variant + 1);
    const state = only(id);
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

test('exercises: also with no luck at all there is always a legal one, never twice in a round', () => {
  for (const id of BIG) {
    for (const rng of [() => 0, () => 0.9999999999, () => 0.5, () => 0.24]) {
      const state = only(id);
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

test('rounds of both sizes: 2 big ones twice, then 3, and 4 after 8 big cats', (t) => {
  for (let seed = 1; seed <= 150; seed++) {
    const rng = seeded(seed);
    const state = stateWith(allCats(() => shy()), { big: 'on' });
    const watch = newWatch();
    const counts = [];
    for (let r = 0; r < 14; r++) counts.push(playRound(state, { day: D + (r >> 1), rng }, always('solo'), watch).sizes.filter((s) => s === 3).length);
    assert.deepEqual(counts.slice(0, 3), [2, 2, 3]);
    const four = counts.indexOf(4);
    assert.ok(four > 2 && four < 12, counts.join());
    assert.ok(counts.slice(four).every((n) => n === 4));
  }

  const state = stateWith(everyone(() => resident()), { big: 'on' });
  const rng = seeded(3);
  const orders = {};
  const tally = {};
  let small = 0;
  for (let r = 0; r < 2500; r++) {
    const { seen, sizes } = playRound(state, { day: D, rng }, always('solo'));
    orders[sizes.join('')] = (orders[sizes.join('')] || 0) + 1;
    seen.forEach((q) => { tally[q.marks.map(Number).join('')] = (tally[q.marks.map(Number).join('')] || 0) + 1; });
    small += 2;
  }
  assert.equal(Object.keys(orders).length, 12, 'all orders without a long run appear');
  const share = tally[1] / small;
  assert.ok(share > 0.55 && share < 0.72, `two-digit exercises with a 1: ${share.toFixed(2)}`);
  ['00', '10', '01', '11'].forEach((p) => assert.ok(tally[p] > 0.15 * 10000, `${p}: ${tally[p]}`));
  t.diagnostic(`two-digit with a 1: ${percent(tally[1], small)}; big: no 1 ${percent(tally['00'], 10000)}, above the tens ${percent(tally['10'], 10000)}, above the hundreds ${percent(tally['01'], 10000)}, both ${percent(tally['11'], 10000)}`);
});

test('the big cats arrive in the agreed order', () => {
  // playRound checks who may come when; here: that everybody does come.
  for (let seed = 1; seed <= 40; seed++) {
    const rng = seeded(seed);
    const state = stateWith(allCats(() => resident()), { big: 'on' });
    const watch = newWatch();
    const order = [];
    for (let r = 0; r < 24; r++) order.push(...playRound(state, { day: D + r, rng }, sometimes(rng), watch).summary.met);
    assert.deepEqual(order.slice().sort(), BIG);
    const at = (kind) => order.map((id, i) => (CAT[id].kind === kind ? i : -1)).filter((i) => i >= 0);
    assert.ok(at('bigHundreds')[0] > at('bigTens')[1]);
    assert.ok(at('bigBoth')[0] > at('bigHundreds')[1]);
    assert.ok(at('bigChain')[0] > at('bigBoth')[0]);
  }
});

test('after a helped exercise the same size returns two places later, nearly always with the same 1s', (t) => {
  const could = { 2: 0, 3: 0 };
  const sameSize = { 2: 0, 3: 0 };
  const sameMarks = { 2: 0, 3: 0 };
  for (let seed = 1; seed <= 4000; seed++) {
    const rng = seeded(seed);
    const at = seed % 4;
    const state = stateWith(everyone((i) => shy({ credits: i % 5 })), { big: 'on' });
    const { seen } = playRound(state, { day: D, rng }, (q) => reply[q.index === at ? 'helped' : 'solo'](q));
    const [q, next] = [seen[at], seen[at + 2]];
    could[q.size]++;
    if (next.size !== q.size) continue;
    sameSize[q.size]++;
    if (next.marks.join() === q.marks.join()) sameMarks[q.size]++;
  }
  for (const size of [2, 3]) {
    t.diagnostic(`size ${size}: same size ${percent(sameSize[size], could[size])}, and the same 1s ${percent(sameMarks[size], could[size])}`);
    assert.ok(sameSize[size] / could[size] > 0.99);
    assert.ok(sameMarks[size] / could[size] > 0.9);
  }
});

test('a brand-new child starts with two digits even when the parent opened the big ones', () => {
  const state = E.createState();
  state.big = 'on';
  const rng = seeded(2);
  const watch = newWatch();
  const one = playRound(state, { day: D, rng }, always('solo'), watch);
  assert.ok(one.first);
  assert.deepEqual(one.sizes, [2, 2, 2, 2, 2, 2]);
  assert.equal(playRound(state, { day: D, rng }, always('solo'), watch).sizes.filter((s) => s === 3).length, 2);
});

test('the parent closes the big ones, or all 1s, while a round is open', () => {
  for (const change of [{ big: 'off' }, { carries: false }]) {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = seeded(seed);
      const state = stateWith(everyone(() => shy()), { big: 'on' });
      const round = E.startRound(state, { day: D, rng });
      const seen = [];
      for (let q; (q = E.nextQuestion(state, round, { day: D, rng })); ) {
        assertLegal(q);
        assert.ok(!seen.includes(q.catId));
        seen.push(q.catId);
        if (seen.length > 2) {
          assert.equal(q.size, 2);
          if (change.carries === false) assert.equal(q.carry, false);
        }
        E.check(state, round, { ...right(q), day: D });
        if (seen.length === 2) Object.assign(state, change);
      }
      assert.equal(seen.length, 6);
      if (state.carries === false) state.carries = true;
      playRound(state, { day: D, rng }, always('solo')); // and the next one is as it should be
    }
  }
});

test('a round of both sizes never hangs, whatever the state, the clock, the answers or the randomness', () => {
  const rng = seeded(98);
  const states = {
    fresh: () => ({}),
    'small ones all met': () => allCats(() => resident()),
    'all residents, nothing due': () => everyone(() => resident()),
    'everything waiting': () => everyone(() => resident({ waiting: true, dueDay: D })),
    'everything due': () => everyone(() => shy({ dueDay: D - 9, earnDay: D - 9 })),
    'all met today': () => allCats(() => resident({ metDay: D })),
    'only plain': () => ({ c01: shy(), c02: shy(), c21: shy(), c22: shy() }),
    'only the last one': () => ({ c32: shy({ waiting: true }) }),
    'only big ones': () => allCats(() => shy(), BIG),
    'met but never unaided': () => everyone(() => ({ stage: 'shy', seen: 2, credits: 0 })),
    random: () => Object.fromEntries(IDS.filter(() => rng() < 0.5).map((id) => [id, {
      seen: 1 + Math.floor(rng() * 9), credits: Math.floor(rng() * 7), waiting: rng() < 0.3, turn: Math.floor(rng() * 50),
      metDay: rng() < 0.3 ? D : null,
      dueDay: rng() < 0.2 ? null : D - 30 + Math.floor(rng() * 60), earnDay: rng() < 0.2 ? null : D - 30 + Math.floor(rng() * 60),
    }])),
  };
  for (const name of Object.keys(states)) {
    for (const day of [D, 0, -500, 1e9, D + 1, D - 1]) {
      for (const r of [rng, () => 0, () => 0.9999999, () => 0.5, undefined]) {
        for (const grade of GRADES.concat('mix')) {
          const state = stateWith(states[name](), { big: 'on' });
          const watch = newWatch();
          for (let n = 0; n < 3; n++) playRound(state, { day, rng: r }, grade === 'mix' ? sometimes(rng) : always(grade), watch);
        }
      }
    }
  }
});

test('a round of both sizes survives being saved and reopened', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const rng = seeded(seed);
    let state = stateWith(everyone(() => shy()), { big: 'on' });
    let round = E.startRound(state, { day: D, rng });
    for (let n = 0; n < 6; n++) {
      const q = E.nextQuestion(state, round, { day: D, rng });
      if (n % 2) assert.equal(E.check(state, round, { digits: q.result.map(() => 0), marks: [], day: D }).status, 'wrong');
      round = copy(round);
      state = E.migrate(copy(state));
      assert.deepEqual(E.nextQuestion(state, round, { day: D, rng }), q);
      assert.equal(E.check(state, round, { ...right(q), day: D }).grade, n % 2 ? 'helped' : 'solo');
    }
    assert.equal(E.nextQuestion(state, round, { day: D, rng }), null);
    assert.equal(E.finishRound(state, round, { day: D }).bonus, 5);
  }
});
