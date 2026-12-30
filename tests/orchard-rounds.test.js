'use strict';
// The cats' orchard: the order of a round, two digits only. Rounds of both sizes: orchard-big.test.js.

const test = require('node:test');
const assert = require('node:assert/strict');
const { E, CAT, GRADES, D, seeded, copy, percent, reply, assertLegal, newWatch, playRound, always, sometimes, stateWith, shy, resident, allCats } = require('./orchard.test.js');

test('the very first round: 3 and 3, opens with two without a 1, six new cats', () => {
  const orders = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const { seen, types, first } = playRound(E.createState(), { day: D, rng: seeded(seed) }, always('solo'));
    assert.ok(first);
    assert.equal(types.filter(Boolean).length, 3);
    assert.deepEqual(seen.map((q) => q.catId).sort(), ['c01', 'c02', 'c03', 'c05', 'c06', 'c07']);
    orders.add(types.join());
  }
  assert.equal(orders.size, 4, 'all four possible orders appear');
});

test('later rounds: about 4 with a 1 and 2 without', () => {
  const state = stateWith(allCats(() => resident()), { big: 'off' });
  const rng = seeded(3);
  const counts = {};
  let total = 0;
  for (let r = 0; r < 3000; r++) {
    const n = playRound(state, { day: D, rng }, always('solo')).types.filter(Boolean).length;
    counts[n] = (counts[n] || 0) + 1;
    total += n;
  }
  assert.deepEqual(Object.keys(counts), ['3', '4', '5']);
  assert.ok(counts[4] > 0.6 * 3000);
  assert.ok(Math.abs(total / 3000 - 4) < 0.25);
});

test('after a helped exercise the same type returns two places later, with a cat not used yet', (t) => {
  let could = 0;
  let did = 0;
  for (let seed = 1; seed <= 4000; seed++) {
    const rng = seeded(seed);
    const at = seed % 5;
    const state = stateWith(allCats((i) => shy({ credits: i % 5 })));
    const { types } = playRound(state, { day: D, rng }, (q) => reply[q.index === at ? 'helped' : 'solo'](q));
    if (at > 3) continue;
    could++;
    if (types[at + 2] === types[at]) did++;
  }
  t.diagnostic(`came back two places later in ${percent(did, could)} of the rounds`);
  assert.ok(did / could > 0.97, percent(did, could));
});

test('with carrying switched off only exercises without a 1 appear, also from one moment to the next', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const rng = seeded(seed);
    const state = E.createState();
    state.carries = false;
    const first = playRound(state, { day: D, rng }, always('solo'));
    assert.deepEqual(first.seen.map((q) => q.catId), ['c01', 'c02', 'c03', 'c04', 'c17', 'c18']);
    for (let r = 1; r < 8; r++) playRound(state, { day: D + (r >> 1), rng }, sometimes(rng));
    state.carries = true;
    state.big = 'off';
    const { types, seen } = playRound(state, { day: D + 9, rng }, always('solo'));
    assert.ok(types.filter(Boolean).length >= 3);
    assert.equal(seen.find((q) => q.carry).catId, 'c05');
  }
  // The parent flips the switch while a round is open.
  const state = stateWith(allCats(() => shy()));
  const rng = seeded(1);
  const round = E.startRound(state, { day: D, rng });
  E.nextQuestion(state, round, { day: D, rng });
  E.check(state, round, { ...reply.solo(round.current)[0], day: D });
  state.carries = false;
  for (let q; (q = E.nextQuestion(state, round, { day: D, rng })); ) {
    assert.equal(q.carry, false);
    E.check(state, round, { ...reply.solo(q)[0], day: D });
  }
  assert.equal(round.asked, 6);
});

test('repeats when fewer than six cats can come, never twice in a row', () => {
  // Only possible in a damaged or future save, so the fallback is reached by using the cats up inside the round.
  const state = stateWith(allCats(() => shy()));
  state.carries = false;
  const rng = seeded(4);
  for (let r = 0; r < 200; r++) {
    const round = E.startRound(state, { day: D, rng });
    round.total = 20;
    let prev = null;
    const times = {};
    for (let q; (q = E.nextQuestion(state, round, { day: D, rng })); ) {
      assertLegal(q);
      assert.notEqual(q.catId, prev);
      prev = q.catId;
      times[prev] = (times[prev] || 0) + 1;
      E.check(state, round, { ...reply.solo(q)[0], day: D });
    }
    assert.ok(Math.max(...Object.values(times)) <= 5, 'visits are shared out');
  }
});

test('a round never hangs, whatever the state, the clock, the answers or the randomness', () => {
  const rng = seeded(99);
  const states = {
    fresh: () => E.createState(),
    'all residents, nothing due': () => stateWith(allCats(() => resident({ dueDay: D + 5, earnDay: D + 5 }))),
    'everything waiting': () => stateWith(allCats(() => resident({ waiting: true, dueDay: D }))),
    'everything due': () => stateWith(allCats(() => shy({ dueDay: D - 9, earnDay: D - 9 }))),
    'only plain': () => stateWith({ c01: shy(), c02: shy(), c03: shy(), c04: shy() }),
    'only the last one': () => stateWith({ c20: shy({ waiting: true }) }),
    'only carry': () => stateWith({ c05: resident(), c06: resident(), c07: resident() }),
    'met but never unaided': () => stateWith(allCats(() => ({ stage: 'shy', seen: 2, credits: 0 }))),
    'one met, first round left in the middle': () => stateWith({ c01: shy() }, { roundsPlayed: 0 }),
    'random': () => stateWith(Object.fromEntries(Object.keys(CAT).filter(() => rng() < 0.5).map((id) => [id, {
      seen: 1 + Math.floor(rng() * 9), credits: Math.floor(rng() * 7), waiting: rng() < 0.3, turn: Math.floor(rng() * 50),
      dueDay: rng() < 0.2 ? null : D - 30 + Math.floor(rng() * 60), earnDay: rng() < 0.2 ? null : D - 30 + Math.floor(rng() * 60),
    }])), { roundsPlayed: Math.floor(rng() * 3) }),
  };
  const days = [D, 0, -500, 1e9, D + 1, D - 1];
  const luck = [rng, () => 0, () => 0.9999999, () => 0.5, undefined];
  for (const name of Object.keys(states)) {
    for (const carries of [true, false]) {
      for (const day of days) {
        for (const r of luck) {
          for (const grade of GRADES.concat('mix')) {
            const state = states[name]();
            state.carries = carries;
            const watch = newWatch();
            for (let n = 0; n < 2; n++) playRound(state, { day, rng: r }, grade === 'mix' ? sometimes(rng) : always(grade), watch);
          }
        }
      }
    }
  }
  // No day at all, or nonsense.
  for (const day of [undefined, null, NaN, 'today', 3.5]) {
    const state = E.createState();
    const round = E.startRound(state, { day });
    for (let q; (q = E.nextQuestion(state, round, { day })); ) assert.equal(E.check(state, round, { ...reply.solo(q)[0], day }).status, 'solved');
    assert.equal(round.asked, 6);
    assert.deepEqual(E.migrate(copy(state)), state);
  }
  assert.equal(E.startRound(E.createState()).total, 6);
});

test('a round survives being saved and reopened, and one left in the middle keeps what was done', () => {
  const rng = seeded(8);
  let state = E.createState();
  let round = E.startRound(state, { day: D, rng });
  for (let n = 0; n < 4; n++) {
    const q = E.nextQuestion(state, round, { day: D, rng });
    if (n === 2) assert.equal(E.check(state, round, { digits: [q.result[0], 0], carry: false, day: D }).status, 'wrong');
    round = copy(round);
    state = E.migrate(copy(state));
    assert.deepEqual(E.nextQuestion(state, round, { day: D, rng }), q);
    const r = E.check(state, round, { ...reply.solo(q)[0], day: D });
    assert.equal(r.grade, n === 2 ? 'helped' : 'solo');
  }
  const oranges = state.oranges;
  const summary = E.finishRound(state, round, { day: D });
  assert.deepEqual([summary.total, summary.bonus, state.oranges, state.roundsPlayed], [4, 0, oranges, 0]);
  assert.equal(E.nextQuestion(state, round, { day: D, rng }), null);
  assert.equal(E.progress(state, D).shy, 4);
  assert.equal(E.nextQuestion(state, null, { day: D, rng }), null);
  assert.equal(E.check(state, null, {}), null);
});

test('a question handed to the screens is a copy', () => {
  const state = E.createState();
  const round = E.startRound(state, { day: D, rng: seeded(1) });
  const q = E.nextQuestion(state, round, { day: D, rng: seeded(1) });
  const kept = copy(q);
  q.result[0] = 99;
  q.top.length = 0;
  q.catId = 'c20';
  assert.deepEqual(E.nextQuestion(state, round, { day: D, rng: seeded(1) }), kept);
});

