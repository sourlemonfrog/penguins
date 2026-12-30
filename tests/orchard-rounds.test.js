'use strict';
// The cats' orchard: exercises and the order of a round, two digits only. Rounds of both sizes: orchard-big.test.js.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  E, SMALL, CAT, GRADES, D, seeded, copy, view, percent, reply, assertLegal, newWatch, playRound, always, sometimes, stateWith, shy, resident, allCats,
} = require('./orchard.test.js');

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

// ------------------------------------------------------------------ rounds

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

test('the order gives little away: guessing from the round so far is hardly better than always saying "with a 1"', (t) => {
  // The guesser is the best possible one: it has seen thousands of rounds and knows, for every beginning, what
  // came next most often. Tested on rounds it has not seen.
  const measure = (respond, seed) => {
    const state = stateWith(allCats((i) => shy({ credits: 1 + (i % 4) })), { big: 'off' });
    const rng = seeded(seed);
    const rounds = [];
    for (let r = 0; r < 8000; r++) {
      const round = E.startRound(state, { day: D, rng });
      const line = [];
      for (let q; (q = E.nextQuestion(state, round, { day: D, rng })); ) {
        const inputs = respond(q, rng);
        inputs.forEach((x) => E.check(state, round, { ...x, day: D }));
        line.push([q.carry, inputs.length > 1 ? '!' : '']); // it also remembers which ones went wrong
      }
      rounds.push(line);
    }
    const key = (line, i) => line.slice(0, i).map((x) => +x[0] + x[1]).join('');
    const table = {};
    rounds.slice(0, 5000).forEach((line) => line.forEach((x, i) => { (table[key(line, i) + '@' + i] ??= [0, 0])[+x[0]]++; }));
    const right = [0, 0, 0, 0, 0, 0];
    const lazy = [0, 0, 0, 0, 0, 0];
    const test_ = rounds.slice(5000);
    test_.forEach((line) => line.forEach((x, i) => {
      const [no, yes] = table[key(line, i) + '@' + i] || [0, 1];
      if ((yes >= no) === x[0]) right[i]++;
      if (x[0]) lazy[i]++;
    }));
    const share = (a) => a.map((n) => n / test_.length);
    const mean = (a) => a.reduce((s, n) => s + n, 0) / a.length;
    return { best: share(right), bestMean: mean(share(right)), lazyMean: mean(share(lazy)), last: share(right)[5], lastLazy: share(lazy)[5] };
  };
  const report = (name, m) => t.diagnostic(`${name}: best guesser ${(100 * m.bestMean).toFixed(1)}% (by place ${m.best.map((x) => Math.round(100 * x)).join(' ')}), always "with a 1" ${(100 * m.lazyMean).toFixed(1)}%`);
  const calm = measure(reply.solo, 5);
  report('no mistakes', calm);
  const shaky = measure((q, rng) => (rng() < 0.3 ? reply.helped(q) : reply.solo(q)), 6);
  report('30% helped', shaky);
  assert.ok(calm.bestMean - calm.lazyMean < 0.1, `gains ${(calm.bestMean - calm.lazyMean).toFixed(3)}`);
  assert.ok(calm.last < 0.75, `the last place is guessed ${calm.last.toFixed(2)}`);
  // A follow-up after help is a promise, so it can be foreseen by whoever knows the rule.
  assert.ok(shaky.bestMean - shaky.lazyMean < 0.18, `gains ${(shaky.bestMean - shaky.lazyMean).toFixed(3)}`);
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

