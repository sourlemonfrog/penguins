'use strict';
// Run: node --test tests/orchard.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ENGINE_FILE = path.join(__dirname, '..', 'js', 'orchard-engine.js');
const E = require(ENGINE_FILE);

const IDS = E.CATS.map((c) => c.id);
const CAT = Object.fromEntries(E.CATS.map((c) => [c.id, c]));
const RANK = { hidden: 0, shy: 1, resident: 2 };
const GRADES = ['solo', 'reminded', 'helped'];
const D = 20000; // an arbitrary first day

// ------------------------------------------------------------------ helpers

function seeded(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const copy = (x) => JSON.parse(JSON.stringify(x));
const view = (state, id, day) => E.catView(state, id, day);
const percent = (n, of) => (100 * n / of).toFixed(1) + '%';

/** What the child writes at each check, in order, for the wanted grade. */
const reply = {
  solo: (q) => [{ digits: q.result, carry: q.carry }],
  reminded: (q) => (q.carry ? [{ digits: q.result, carry: false }, { digits: q.result, carry: true }] : [{ digits: q.result, carry: true }]),
  helped: (q) => [{ digits: [q.result[0], (q.result[1] + 3) % 10], carry: q.carry }, { digits: q.result, carry: q.carry }],
};

/** Written separately from the engine on purpose: is this a legal exercise for this cat? */
function assertLegal(q) {
  const cat = CAT[q.catId];
  const [oa, ob] = [q.a % 10, q.b % 10];
  const [ta, tb] = [(q.a - oa) / 10, (q.b - ob) / 10];
  const label = `${cat.id}: ${q.a} + ${q.b}`;
  assert.deepEqual(q.top, [oa, ta || null], label);
  assert.deepEqual(q.bottom, [ob, tb || null], label);
  assert.equal(q.sum, q.a + q.b);
  assert.deepEqual(q.result, [q.sum % 10, Math.floor(q.sum / 10)]);
  assert.ok(q.sum <= 99 && oa > 0 && ob > 0 && q.a !== q.b, label);
  assert.equal(q.carry, oa + ob >= 10, label);
  assert.equal(q.carry, cat.carry, label);
  assert.ok(ta + tb + (q.carry ? 1 : 0) <= 9, label);
  [q.a, q.b].forEach((n) => assert.ok(n < 10 || n >= 12, label));
  if (cat.kind === 'short') assert.equal((q.a < 10) + (q.b < 10), 1, label);
  else assert.ok(q.a > 9 && q.b > 9, label);
  if (cat.kind === 'carry') assert.ok(oa + ob >= 11 && oa + ob <= 18, label);
  if (cat.kind === 'zero') assert.equal(oa + ob, 10, label);
}

function longestRun(list) {
  let run = 0;
  return list.reduce((best, x, i) => {
    run = i && list[i - 1] === x ? run + 1 : 1;
    return Math.max(best, run);
  }, 0);
}

function unlocked(state, id) {
  const met = (kind) => E.CATS.filter((c) => c.kind === kind && view(state, c.id, D).stage !== 'hidden').length;
  const { kind, carry } = CAT[id];
  if (kind === 'zero' || (kind === 'short' && carry)) return met('carry') >= 3;
  return kind !== 'short' || met('plain') >= 2;
}

/** Remembers everything a state goes through, and asserts the rules that must hold for every child, always. */
const newWatch = () => ({ soloDays: {}, stages: {}, rounds: [] });

/** `respond(q, day)` returns the list of checks to make. After it runs out, the child copies the answer. */
function playRound(state, opts, respond, watch = newWatch()) {
  const { day, rng } = opts;
  const met = IDS.filter((id) => view(state, id, day).stage !== 'hidden');
  const first = state.roundsPlayed === 0 && met.length < 6;
  const maxNew = first ? 6 : 4;
  const oranges = state.oranges;
  // Credits from before this watch began count as days of their own.
  IDS.forEach((id) => { watch.soloDays[id] ??= new Set(Array.from({ length: view(state, id, day).credits }, (_, i) => 'before' + i)); });
  let saved = JSON.stringify(state);
  const round = E.startRound(state, { day, rng });
  const seen = [];
  let earned = 0;

  for (let guard = 0; ; guard++) {
    assert.ok(guard <= 6, 'a round must end');
    const q = E.nextQuestion(state, round, { day, rng });
    if (q === null) break;
    assert.equal(JSON.stringify(state), saved, 'asking changes nothing');
    assertLegal(q);
    assert.equal(q.index, seen.length);
    assert.equal(q.total, 6);

    const before = view(state, q.catId, day);
    assert.equal(q.stage, before.stage);
    assert.ok(seen.every((x) => [x.a, x.b].sort().join() !== [q.a, q.b].sort().join()), 'same pair twice in a round');
    if (state.carries !== false) assert.ok(seen.every((x) => x.catId !== q.catId), 'same cat twice');
    else {
      assert.equal(q.carry, false);
      if (seen.length) assert.notEqual(seen.at(-1).catId, q.catId, 'same cat twice in a row');
    }
    // Who comes first: waiting or due, then hidden in table order, then met cats with the fewest credits.
    const same = E.CATS.filter((c) => c.carry === q.carry && !seen.some((x) => x.catId === c.id)).map((c) => view(state, c.id, day));
    const calling = same.filter((v) => v.stage !== 'hidden' && (v.waiting || v.due));
    const hidden = same.filter((v) => v.stage === 'hidden' && unlocked(state, v.id));
    const fresh = seen.filter((x) => x.stage === 'hidden').length;
    const pressing = calling.filter((v) => v.waiting || v.stage !== 'resident');
    const newToday = IDS.filter((id) => (state.cats[id] || {}).metDay === day).length;
    if (pressing.length) {
      assert.ok(pressing.some((v) => v.id === q.catId), 'waiting and due shy cats come first');
      if (calling.some((v) => v.waiting)) assert.ok(before.waiting, 'waiting before due');
    } else if (hidden.length && fresh < maxNew && newToday < 8) {
      assert.equal(q.catId, hidden[0].id, 'hidden cats come in table order');
    } else if (calling.length) {
      assert.ok(before.due, 'then residents who are due');
    } else if (same.some((v) => v.stage !== 'hidden')) {
      assert.equal(before.credits, Math.min(...same.filter((v) => v.stage !== 'hidden').map((v) => v.credits)));
    } else {
      assert.ok(hidden.length, 'more new cats than planned only when there is nobody else');
    }
    if (q.stage === 'hidden') assert.ok(unlocked(state, q.catId), q.catId + ' came too early');

    const inputs = respond(q, day).slice();
    let r;
    let misses = 0;
    let asked = false;
    for (let n = 0; ; n++) {
      assert.ok(n < 30, 'an exercise must end');
      const input = inputs.length ? inputs.shift() : { digits: q.result, carry: q.carry };
      r = E.check(state, round, { ...input, day });
      if (r.status === 'solved') break;
      assert.equal(JSON.stringify(state), saved, 'nothing changes before it is solved');
      if (r.status === 'needsOne') asked = true;
      else {
        assert.equal(r.status, 'wrong');
        assert.equal(r.tries, ++misses);
        assert.equal(r.show, misses >= 3);
      }
      assert.deepEqual(E.nextQuestion(state, round, { day, rng }), q, 'the exercise stays open');
    }
    assert.equal(E.check(state, round, { digits: q.result, carry: q.carry, day }), null, 'a second tap does nothing');

    assert.equal(r.grade, misses ? 'helped' : asked || r.extraOne ? 'reminded' : 'solo');
    assert.equal(r.oranges, { solo: 3, reminded: 2, helped: 1 }[r.grade]);
    assert.equal(r.catId, q.catId);
    assert.equal(r.stageBefore, before.stage);
    const after = view(state, q.catId, day);
    assert.equal(r.stageAfter, after.stage);
    assert.equal(r.credits, after.credits);
    assert.equal(r.met, before.stage === 'hidden');
    assert.equal(r.settled, before.stage !== 'resident' && after.stage === 'resident');
    assert.ok(after.credits - before.credits <= 1 && after.credits >= before.credits, 'credits are never taken away');
    assert.deepEqual(after.last, { a: q.a, b: q.b, sum: q.sum });
    if (r.grade === 'solo') {
      watch.soloDays[q.catId].add(day);
      assert.equal(after.waiting, false);
    } else {
      assert.equal(after.credits, before.credits, 'only unaided work earns credit');
      assert.equal(after.waiting, before.waiting || (r.grade === 'helped' && !r.met));
    }
    if (r.settled) assert.ok(watch.soloDays[q.catId].size >= 3, 'settled before 3 different days');
    IDS.forEach((id) => {
      const now = view(state, id, day).stage;
      assert.ok(RANK[now] >= RANK[watch.stages[id] || 'hidden'], id + ' went backwards');
      watch.stages[id] = now;
    });
    earned += r.oranges;
    seen.push({ ...q, grade: r.grade });
    saved = JSON.stringify(state);
  }

  assert.equal(seen.length, 6);
  const types = seen.map((q) => q.carry);
  if (state.carries !== false) {
    assert.ok(longestRun(types) <= 3, 'four of one type in a row');
    assert.equal(new Set(types).size, 2, 'both types in every round');
    if (first) assert.deepEqual(types.slice(0, 2), [false, false]);
  }
  const summary = E.finishRound(state, round, { day });
  assert.deepEqual(summary, {
    total: 6,
    solo: seen.filter((q) => q.grade === 'solo').length,
    oranges: earned,
    bonus: 5,
    met: seen.filter((q) => q.stage === 'hidden').map((q) => q.catId),
    settled: summary.settled,
  });
  assert.equal(state.oranges, oranges + earned + 5);
  assert.deepEqual(E.finishRound(state, round, { day }), summary, 'pays once');
  assert.equal(state.oranges, oranges + earned + 5);
  assert.equal(E.nextQuestion(state, round, { day, rng }), null);
  const result = { day, seen, types, summary, round, first };
  watch.rounds.push(result);
  return result;
}

const always = (grade) => (q) => reply[grade](q);
const sometimes = (rng, solo = 0.6, reminded = 0.2) => (q) => {
  const x = rng();
  return reply[x < solo ? 'solo' : x < solo + reminded ? 'reminded' : 'helped'](q);
};

/** A state in which the given cats were met. */
const stateWith = (cats, over = {}) => E.migrate({ cats, roundsPlayed: 9, ...over });
const shy = (over = {}) => ({ stage: 'shy', seen: 1, credits: 1, dueDay: D + 1, earnDay: D + 1, turn: 1, ...over });
const resident = (over = {}) => ({ stage: 'resident', seen: 3, credits: 3, dueDay: D + 5, earnDay: D + 5, turn: 1, ...over });
const allCats = (make) => Object.fromEntries(IDS.map((id, i) => [id, make(i)]));

/** An open exercise of our choosing. */
function open(a, b, catId = 'c05', state = E.createState()) {
  const digits = (n) => [n % 10, n > 9 ? Math.floor(n / 10) : null];
  const round = E.startRound(state, { day: D, rng: seeded(1) });
  E.nextQuestion(state, round, { day: D, rng: seeded(1) });
  Object.assign(round.current, {
    catId, a, b, sum: a + b, top: digits(a), bottom: digits(b), result: digits(a + b), carry: (a % 10) + (b % 10) >= 10,
  });
  return { state, round, check: (ones, tens, carry, day = D) => E.check(state, round, { digits: [ones, tens], carry, day }) };
}

// ------------------------------------------------------------------ cats and exercises

test('20 cats in the agreed order', () => {
  assert.equal(E.ROUND_LENGTH, 6);
  assert.deepEqual(E.CATS[0], { id: 'c01', kind: 'plain', carry: false, variant: 0 });
  const expected = [];
  const add = (from, to, kind, carry) => {
    for (let n = from; n <= to; n++) expected.push({ id: 'c' + String(n).padStart(2, '0'), kind, carry, variant: n - 1 });
  };
  add(1, 4, 'plain', false);
  add(5, 13, 'carry', true);
  add(14, 16, 'zero', true);
  add(17, 18, 'short', false);
  add(19, 20, 'short', true);
  assert.deepEqual(E.CATS, expected);
});

test('exercises: every rule holds for every cat over thousands of draws, with good variety', (t) => {
  const PER_CAT = 3000;
  const lines = [];
  for (const cat of E.CATS) {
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
  let again = 0;
  for (let r = 0; r < 300; r++) {
    const last = Object.fromEntries(IDS.map((id) => [id, view(state, id, D).last]));
    const { seen } = playRound(state, { day: D + r, rng }, sometimes(rng));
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
  const state = stateWith(allCats(() => resident()));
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
    const state = stateWith(allCats((i) => shy({ credits: 1 + (i % 4) })));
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
    'random': () => stateWith(Object.fromEntries(IDS.filter(() => rng() < 0.5).map((id) => [id, {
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

// ------------------------------------------------------------------ checking

test('slips: every exercise and every pair of digits agree with the table in the spec', (t) => {
  const { round, state } = open(47, 38);
  const seen = {};
  let n = 0;
  const addends = [];
  for (let x = 1; x <= 99; x++) if (x % 10 && x !== 11) addends.push(x);
  for (const a of addends) {
    for (const b of addends) {
      if (a === b || a + b > 99 || (a < 10 && b < 10)) continue;
      const [oa, ob] = [a % 10, b % 10];
      const [ta, tb] = [Math.floor(a / 10), Math.floor(b / 10)];
      const s = oa + ob;
      const tt = ta + tb;
      const right = [(a + b) % 10, Math.floor((a + b) / 10)];
      const q = { catId: 'c05', a, b, sum: a + b, top: [oa, ta || null], bottom: [ob, tb || null], result: right, carry: s >= 10 };
      for (let typed = 0; typed < 100; typed++) {
        const [o, d] = [typed % 10, Math.floor(typed / 10)];
        if (o === right[0] && d === right[1]) continue;
        const rules = [
          ['forgot', s >= 10 && o === right[0] && d === tt],
          ['both', s >= 10 && o === 1 && d === s % 10],
          ['mirrored', o === right[1] && d === right[0]],
          ['swapped', s >= 10 && o === 1 && s % 10 !== 1],
          ['ones', o !== right[0]],
          ['extra', s < 10 && d === tt + 1],
          ['tens', true],
        ];
        const expected = rules.find((r) => r[1])[0];
        for (const carry of [false, true]) {
          round.current = q;
          round.open = { tries: 0, reminded: false, slip: null };
          const r = E.check(state, round, { digits: [o, d], carry, day: D });
          if (r.slip !== expected || r.status !== 'wrong') assert.fail(`${a} + ${b}, typed ${d}${o}: ${r.slip}, not ${expected}`);
          const wipe = o !== right[0] ? 'ones,tens' : expected === 'extra' && carry ? 'tens,carry' : 'tens';
          if (r.wrong.join() !== wipe) assert.fail(`${a} + ${b}, typed ${d}${o}: wipes ${r.wrong}`);
          if (r.ones.x !== oa || r.ones.y !== ob || r.ones.sum !== s || r.tens.x !== ta || r.tens.y !== tb || r.tens.sum !== tt) assert.fail('columns');
          seen[expected] = (seen[expected] || 0) + 1;
          n++;
        }
      }
    }
  }
  assert.equal(Object.keys(seen).length, 7);
  assert.deepEqual(E.createState(), state);
  t.diagnostic(`${n} wrong answers classified`);
});

test('slips: the examples a teacher would recognise', () => {
  const slip = (a, b, ones, tens, carry = false) => { const r = open(a, b).check(ones, tens, carry); return [r.slip, ...r.wrong].join(' '); };
  assert.equal(slip(47, 38, 1, 5), 'both ones tens'); // 15 typed straight through
  assert.equal(slip(12, 9, 1, 1, true), 'forgot tens'); // the 1 is on top but was not added
  assert.equal(slip(46, 35, 1, 1), 'both tens'); // 6 + 5 = 11: the ones digit happens to be right, so it stays
  assert.equal(slip(47, 38, 8, 5), 'mirrored ones tens');
  assert.equal(slip(47, 38, 1, 8), 'swapped ones tens');
  assert.equal(slip(47, 38, 4, 8, true), 'ones ones tens');
  assert.equal(slip(47, 38, 5, 7), 'forgot tens');
  assert.equal(slip(47, 38, 5, 7, true), 'forgot tens');
  assert.equal(slip(23, 45, 8, 7), 'extra tens');
  assert.equal(slip(23, 45, 8, 7, true), 'extra tens carry');
  assert.equal(slip(23, 45, 8, 5, true), 'tens tens');
  assert.equal(slip(58, 7, 5, 5), 'forgot tens');
  assert.equal(slip(46, 34, 0, 7), 'forgot tens');
});

test('grades', () => {
  const run = (a, b, ...checks) => {
    const x = open(a, b);
    const out = checks.map((c) => x.check(...c));
    const last = out.at(-1);
    return [...out.slice(0, -1).map((r) => r.status), last.status, last.grade, last.oranges, last.extraOne].join(' ');
  };
  const [right, bare] = [[5, 8, true], [5, 8, false]];
  assert.equal(run(47, 38, right), 'solved solo 3 false');
  assert.equal(run(47, 38, bare, right), 'needsOne solved reminded 2 false');
  assert.equal(run(47, 38, bare, bare, bare, right), 'needsOne needsOne needsOne solved reminded 2 false');
  assert.equal(run(47, 38, bare, [5, 7, true], right), 'needsOne wrong solved helped 1 false'); // spoiled after being asked
  assert.equal(run(47, 38, [5, 7, false], bare, right), 'wrong needsOne solved helped 1 false');
  assert.equal(run(47, 38, [5, 7, false], right), 'wrong solved helped 1 false');
  assert.equal(run(23, 45, [8, 6, false]), 'solved solo 3 false');
  assert.equal(run(23, 45, [8, 6, true]), 'solved reminded 2 true');
  assert.equal(run(23, 45, [8, 7, true], [8, 6, false]), 'wrong solved helped 1 false'); // the extra 1 was wiped
  assert.equal(run(23, 45, [8, 7, true], [8, 6, true]), 'wrong solved helped 1 true');
  assert.equal(run(47, 38, [1, 1, false], [2, 2, false], [3, 3, false], [4, 4, false], right), 'wrong wrong wrong wrong solved helped 1 false');
});

test('an empty cell is not a zero, and digits may arrive as text', () => {
  for (const nothing of [null, undefined, '', ' ', NaN, [], {}, true]) {
    const x = open(46, 34); // 80
    assert.equal(x.check(nothing, 8, true).status, 'wrong');
    assert.equal(x.check(0, nothing, true).status, 'wrong');
  }
  const x = open(46, 34);
  for (const bad of [undefined, null, {}, { digits: '08' }, { digits: [] }]) assert.equal(E.check(x.state, x.round, bad).status, 'wrong');
  assert.deepEqual(x.state, E.createState());
  assert.equal(open(46, 34).check('0', '8', true).grade, 'solo');
});

// ------------------------------------------------------------------ memory over days

/** Solve one exercise with exactly this cat. */
function visit(state, id, day, grade) {
  const { round } = open(CAT[id].carry ? 47 : 23, CAT[id].carry ? 38 : 45, id, state);
  let r;
  reply[grade](round.current).forEach((x) => { r = E.check(state, round, { ...x, day }); });
  assert.equal(r.grade, grade);
  return r;
}

test('three unaided days bring a cat into the orchard, and the gaps are 1, 2, 5, 10, 20, 20', () => {
  const s = E.createState();
  const first = visit(s, 'c05', D, 'solo');
  assert.deepEqual([first.stageBefore, first.stageAfter, first.met, first.settled, first.credits], ['hidden', 'shy', true, false, 1]);
  let day = D;
  [1, 2, 5, 10, 20, 20].forEach((gap, k) => {
    assert.equal(visit(s, 'c05', day, 'solo').credits, k + 1, 'one credit a day');
    assert.equal(view(s, 'c05', day + gap - 1).due, false);
    if (gap > 1) assert.equal(visit(s, 'c05', day + gap - 1, 'solo').credits, k + 1, 'early practice earns no credit');
    day += gap;
    assert.equal(view(s, 'c05', day).due, true);
    const r = visit(s, 'c05', day, 'solo');
    assert.equal(r.credits, k + 2);
    assert.equal(r.settled, k === 1);
  });
});

test('help brings a cat back tomorrow and takes nothing away', () => {
  const s = E.createState();
  visit(s, 'c05', D, 'helped'); // the first meeting: known now, and simply still at the start
  let v = view(s, 'c05', D + 1);
  assert.deepEqual([v.stage, v.credits, v.waiting, v.due], ['shy', 0, false, false]);
  visit(s, 'c05', D, 'solo');
  assert.equal(view(s, 'c05', D).credits, 1);
  visit(s, 'c05', D + 1, 'solo');
  visit(s, 'c05', D + 3, 'solo');
  assert.equal(view(s, 'c05', D + 3).stage, 'resident');

  visit(s, 'c05', D + 4, 'helped');
  v = view(s, 'c05', D + 4);
  assert.deepEqual([v.stage, v.credits, v.waiting, v.due], ['resident', 3, true, false]);
  assert.equal(view(s, 'c05', D + 5).due, true);
  visit(s, 'c05', D + 5, 'reminded'); // right, but not unaided: still waiting
  assert.equal(view(s, 'c05', D + 5).waiting, true);
  visit(s, 'c05', D + 5, 'solo'); // fine again, back to the plan, but no shortcut to a credit
  v = view(s, 'c05', D + 5);
  assert.deepEqual([v.credits, v.waiting, v.due], [3, false, false]);
  assert.equal(view(s, 'c05', D + 7).due, false);
  assert.equal(view(s, 'c05', D + 8).due, true);
  assert.equal(visit(s, 'c05', D + 8, 'solo').credits, 4);
});

test('a tablet clock that jumped to the future and back does not lock a cat out', () => {
  for (const jump of [2, 9, 400, 40000]) {
    const s = E.createState();
    visit(s, 'c05', D + jump, 'solo');
    assert.equal(view(s, 'c05', D).due, true, `jump of ${jump}`);
    visit(s, 'c05', D, 'solo');
    assert.equal(view(s, 'c05', D + 1).due, false);
    assert.equal(visit(s, 'c05', D + 2, 'solo').settled, true);
    visit(s, 'c06', D + jump, 'helped');
    visit(s, 'c06', D + jump, 'helped');
    assert.equal(visit(s, 'c06', D, 'solo').credits, 1);
  }
});

// ------------------------------------------------------------------ simulated children

/**
 * Each slip has its own chance at the first try. After a message the child looks again, and `fix` is how often that
 * helps. `learn` below 1 makes slips rarer with every exercise.
 */
function makeChild(rng, { sum20 = 0.03, sum10 = 0.01, forget = 0.03, tens = 0.01, extra = 0.01, fix = 0.8, learn = 0.99 } = {}) {
  let k = 1;
  return (q) => {
    const attempt = (again) => {
      const hit = (p) => rng() < p * k * (again ? 1 - fix : 1);
      let s = q.top[0] + q.bottom[0];
      let t = (q.top[1] || 0) + (q.bottom[1] || 0);
      if (hit(s >= 10 ? sum20 : sum10)) s += rng() < 0.5 ? 1 : -1;
      let carry = s >= 10;
      if (carry && !hit(forget)) t++;
      else if (carry) { carry = false; if (rng() < 0.4) t++; } // added it in the head, only did not write it
      else if (hit(extra)) { carry = true; if (rng() < 0.5) t++; }
      if (hit(tens)) t++;
      return { digits: [s % 10, t % 10], carry };
    };
    // At the third miss the answer is there to copy. If only the 1 is missing, it is written when asked for.
    const tries = [attempt(false), attempt(true), attempt(true)];
    k *= learn;
    return tries.flatMap((x) => (x.digits.join() === q.result.join() && q.carry && !x.carry ? [x, { ...x, carry: true }] : [x]))
      .filter((x, i, all) => all.slice(0, i).every((y) => y.digits.join() !== q.result.join() || y.carry !== q.carry && q.carry));
  };
}

function simulate({ child, days, seed, rounds = 1, every = 1 }) {
  const rng = seeded(seed);
  const respond = makeChild(seeded(seed + 1000), child);
  const watch = newWatch();
  let state = E.createState();
  const metAt = {};
  const settledAt = {};
  let dry = 0; // rounds in a row that brought nobody new and settled nobody, before all had settled
  let longestDry = 0;
  for (let d = 0; d < days; d += every) {
    for (let r = 0; r < rounds; r++) {
      const { summary } = playRound(state, { day: D + d, rng }, respond, watch);
      summary.met.forEach((id) => { metAt[id] = d + 1; });
      const before = Object.keys(settledAt).length;
      summary.settled.forEach((id) => { settledAt[id] = d + 1; });
      dry = summary.met.length + summary.settled.length || before === 20 ? 0 : dry + 1;
      longestDry = Math.max(longestDry, dry);
      state = E.migrate(copy(state)); // as if the app was closed and reopened
    }
  }
  const by = (at, day) => Object.values(at).filter((d) => d <= day).length;
  const all = (at) => (Object.keys(at).length === 20 ? Math.max(...Object.values(at)) : Infinity);
  const graded = watch.rounds.flatMap((r) => r.seen);
  return {
    state, watch, longestDry,
    met: (day) => by(metAt, day), settled: (day) => by(settledAt, day),
    allMet: all(metAt), allSettled: all(settledAt), firstSettled: Math.min(...Object.values(settledAt)),
    solo: graded.filter((q) => q.grade === 'solo').length / graded.length,
  };
}

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const median = (list) => list.slice().sort((x, y) => x - y)[Math.floor(list.length / 2)];
const KIDS = {
  'accurate, 1 round a day': { days: 60 },
  'accurate, 2 rounds a day': { days: 60, rounds: 2 },
  'accurate, 5 rounds a day': { days: 28, rounds: 5 },
  'forgets the 1 half the time, 1 a day': { days: 90, child: { forget: 0.5, learn: 1 } },
  'weak at adding to 20, 1 a day': { days: 90, child: { sum20: 0.35, sum10: 0.05, forget: 0.15, fix: 0.6, learn: 1 } },
  'once a week, 2 rounds': { days: 120, rounds: 2, every: 7 },
  'once a week, 1 round': { days: 180, every: 7 },
  'nearly everything is hard, 1 a day': { days: 60, child: { sum20: 0.7, sum10: 0.3, forget: 0.5, tens: 0.2, fix: 0.4, learn: 1 } },
};

test('sim: whole weeks of play for several children', (t) => {
  const runs = {};
  for (const name of Object.keys(KIDS)) {
    const list = (runs[name] = SEEDS.map((seed) => simulate({ ...KIDS[name], seed })));
    const mid = (f) => median(list.map(f));
    const at = [1, 3, 7, 14, 28, 56].filter((d) => d <= KIDS[name].days);
    t.diagnostic(`${name}: ${Math.round(100 * mid((s) => s.solo))}% unaided | met/residents by day ${at.map((d) => `${d}: ${mid((s) => s.met(d))}/${mid((s) => s.settled(d))}`).join(', ')}`
      + ` | all met day ${mid((s) => s.allMet)}, all residents day ${mid((s) => s.allSettled)}, longest dry spell ${Math.max(...list.map((s) => s.longestDry))} rounds`);
  }
  for (const s of Object.values(runs).flat()) {
    assert.ok(s.allSettled > 3, 'nobody finishes in three days');
    assert.ok(s.met(1) >= 6);
    assert.ok(s.settled(60) >= 1, 'everybody gets residents');
  }
  runs['accurate, 1 round a day'].forEach((s) => assert.ok(s.allSettled <= 24 && s.longestDry <= 4));
  runs['accurate, 2 rounds a day'].forEach((s) => assert.ok(s.allSettled <= 14));
  runs['forgets the 1 half the time, 1 a day'].forEach((s) => assert.ok(s.met(21) === 20 && s.settled(28) >= 8));
  runs['weak at adding to 20, 1 a day'].forEach((s) => assert.ok(s.met(21) === 20 && s.settled(28) >= 8));
  runs['once a week, 2 rounds'].forEach((s) => assert.ok(s.settled(29) >= 6 && s.met(29) >= 12));
  runs['nearly everything is hard, 1 a day'].forEach((s) => assert.ok(s.met(21) === 20 && s.settled(60) >= 4));
});

test('sim: the parent screen can tell the children apart', (t) => {
  const after = (name, seed) => E.insight(simulate({ ...KIDS[name], days: 20, seed }).state);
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

// ------------------------------------------------------------------ views, shop, saves

test('views: catView, progress', () => {
  const s = stateWith({ c01: resident({ dueDay: D }), c05: shy({ waiting: true, last: { a: 47, b: 38, sum: 85 } }), c14: shy({ credits: 0, dueDay: null }) });
  assert.deepEqual(view(s, 'c05', D), {
    id: 'c05', kind: 'carry', carry: true, variant: 4, stage: 'shy', credits: 1, waiting: true, due: false, seen: 1, last: { a: 47, b: 38, sum: 85 },
  });
  assert.deepEqual(view(s, 'c20', D), {
    id: 'c20', kind: 'short', carry: true, variant: 19, stage: 'hidden', credits: 0, waiting: false, due: false, seen: 0, last: null,
  });
  assert.equal(view(s, 'c01', D).due, true);
  assert.equal(E.catView(s, 'c21', D), null);
  assert.equal(E.catView(s, 'toString', D), null);
  view(s, 'c05', D).last.a = 1;
  assert.equal(view(s, 'c05', D).last.a, 47);
  assert.deepEqual(E.progress(s, D), { hidden: 17, shy: 2, residents: 1, waiting: 1, percent: 9 });
  assert.deepEqual(E.progress(E.createState(), D), { hidden: 20, shy: 0, residents: 0, waiting: 0, percent: 0 });
  assert.equal(E.progress(stateWith(allCats(() => resident())), D).percent, 100);
});

test('insight reads the last 40 exercises', () => {
  const s = E.createState();
  assert.deepEqual(E.insight(s), {
    asked: 0, solo: 0, slips: [], ones: { asked: 0, missed: 0 },
    kinds: ['plain', 'carry', 'zero', 'short'].map((key) => ({ key, asked: 0, solo: 0, reminded: 0, helped: 0 })),
  });
  const add = (n, catId, grade, slip = null) => { for (let i = 0; i < n; i++) s.recent.push({ day: D, catId, grade, slip }); };
  add(20, 'c05', 'helped', 'tens'); // too old to count
  add(9, 'c01', 'solo');
  add(1, 'c01', 'helped', 'ones'); // 3 + 4 went wrong: says nothing about adding up to 20
  add(8, 'c05', 'helped', 'forgot');
  add(9, 'c06', 'helped', 'ones');
  add(3, 'c14', 'reminded');
  add(6, 'c17', 'solo');
  add(4, 'c19', 'helped', 'swapped');
  assert.deepEqual(E.insight(s), {
    asked: 40,
    solo: 15,
    kinds: [
      { key: 'plain', asked: 10, solo: 9, reminded: 0, helped: 1 },
      { key: 'carry', asked: 17, solo: 0, reminded: 0, helped: 17 },
      { key: 'zero', asked: 3, solo: 0, reminded: 3, helped: 0 },
      { key: 'short', asked: 10, solo: 6, reminded: 0, helped: 4 },
    ],
    slips: [{ slip: 'ones', count: 10 }, { slip: 'forgot', count: 8 }, { slip: 'swapped', count: 4 }],
    ones: { asked: 24, missed: 9 },
  });
});

test('recent keeps 60 with the first slip, history adds up per day and keeps 60 days', () => {
  const x = open(47, 38);
  x.check(4, 8, true);
  x.check(5, 7, true);
  x.check(5, 8, false);
  x.check(5, 8, true);
  assert.deepEqual(x.state.recent, [{ day: D, catId: 'c05', grade: 'helped', slip: 'ones' }]);

  const state = E.createState();
  const rng = seeded(1);
  const watch = newWatch();
  for (let d = 0; d < 65; d++) playRound(state, { day: D + d, rng }, always('solo'), watch);
  playRound(state, { day: D + 64, rng }, always('helped'), watch);
  assert.equal(state.recent.length, 60);
  assert.equal(state.history.length, 60);
  assert.deepEqual(state.history.at(-1), { day: D + 64, asked: 12, solo: 6 });
  assert.equal(state.history[0].day, D + 5);
  assert.equal(state.roundsPlayed, 66);
});

test('shop', () => {
  assert.deepEqual(E.SHOP.map((s) => [s.id, s.kind, s.price, s.name].join(' ')), [
    'straw-hat wear 15 כובע קש', 'shades wear 30 משקפי שמש', 'flower wear 45 פרח', 'bandana wear 70 בנדנה', 'leaf-crown wear 120 כתר עלים',
    'lanterns decor 40 שרשרת אורות', 'hammock decor 70 ערסל', 'swing decor 100 נדנדה', 'fountain decor 160 מזרקה', 'treehouse decor 300 בית עץ',
  ]);
  const s = stateWith({ c01: shy(), c05: resident() }, { oranges: 10 });
  assert.deepEqual(E.buy(s, 'castle'), { ok: false, reason: 'unknown' });
  assert.deepEqual(E.buy(s, 'straw-hat'), { ok: false, reason: 'poor' });
  s.oranges = 60;
  assert.deepEqual(E.buy(s, 'straw-hat'), { ok: true });
  assert.deepEqual(E.buy(s, 'straw-hat'), { ok: false, reason: 'owned' });
  assert.deepEqual(E.buy(s, 'lanterns'), { ok: true });
  assert.equal(s.oranges, 5);
  assert.equal(E.dress(s, 'c01', 'straw-hat'), true);
  assert.equal(E.dress(s, 'c05', 'straw-hat'), true);
  assert.equal(E.dress(s, 'c02', 'straw-hat'), false, 'not met yet');
  assert.equal(E.dress(s, 'c01', 'lanterns'), false);
  assert.equal(E.dress(s, 'c01', 'shades'), false);
  assert.equal(E.dress(s, 'nope', 'straw-hat'), false);
  assert.equal(E.dress(s, 'c05', null), true);
  assert.deepEqual(s.wear, { c01: 'straw-hat' });
});

test('createState has exactly the agreed shape', () => {
  assert.deepEqual(E.createState(), {
    version: 1, oranges: 0, owned: [], wear: {}, cats: {}, carries: true, introSeen: false, history: [], recent: [], roundsPlayed: 0,
  });
});

test('migrate keeps a good state exactly', () => {
  for (const seed of SEEDS) {
    const { state } = simulate({ ...KIDS['weak at adding to 20, 1 a day'], days: 3 * seed, seed });
    state.oranges = 500;
    E.buy(state, 'treehouse');
    E.buy(state, 'straw-hat');
    E.dress(state, 'c05', 'straw-hat');
    state.introSeen = true;
    state.carries = false;
    assert.deepEqual(E.migrate(copy(state)), state);
    assert.equal(JSON.stringify(E.migrate(copy(state))), JSON.stringify(state));
  }
});

test('a save written by a newer game keeps the parts this game does not know', () => {
  const raw = copy(simulate({ days: 6, seed: 2 }).state);
  Object.assign(raw, { version: 3, subtraction: { cats: { s01: { credits: 2 } } }, note: 'x', flag: false, nothing: null });
  raw.cats.c21 = { stage: 'dragon', threeDigits: true };
  raw.cats.c05.mood = 'sleepy';
  raw.owned = ['treehouse', 'cape', 'straw-hat'];
  raw.wear = { c05: 'cape', c21: 'straw-hat' };
  raw.history[0].minutes = 7;
  raw.recent[0].columns = 3;
  raw.recent.push({ day: D + 6, catId: 'c21', grade: 'solo', slip: 'borrow' });
  const s = E.migrate(copy(raw));
  assert.deepEqual(s, raw);

  const rng = seeded(4);
  playRound(s, { day: D + 9, rng }, always('solo'));
  const later = E.migrate(copy(s));
  assert.deepEqual([later.subtraction, later.cats.c21, later.cats.c05.mood, later.owned, later.wear, later.nothing, later.version],
    [raw.subtraction, raw.cats.c21, 'sleepy', raw.owned, raw.wear, null, 3]);
  assert.equal(E.insight(later).kinds.reduce((n, k) => n + k.asked, 0), E.insight(later).asked);
  assert.equal(E.progress(later, D).hidden + E.progress(later, D).shy + E.progress(later, D).residents, 20);
});

test('migrate survives garbage', () => {
  const bomb = {};
  Object.defineProperty(bomb, 'cats', { enumerable: true, get() { throw new Error('boom'); } });
  const garbage = [
    null, undefined, 42, NaN, '', 'hello', true, [], [1, 2], {}, () => 1, bomb, { version: 'two' },
    { cats: null }, { cats: [] }, { cats: 'x' }, { cats: { c01: null, c02: 7, c03: [], c04: {} } },
    { cats: { c01: { stage: 'dragon' }, c05: { stage: 'resident' }, c06: { stage: 'hidden', seen: 3 }, c07: { credits: 5 } } },
    { cats: { c01: { stage: 'shy', credits: -5, dueDay: 'soon', earnDay: 1e999, seen: 1e999, turn: -4, last: { a: 5 } } } },
    { cats: { c01: { stage: 'shy', last: { a: 47, b: 38, sum: 99 } }, c05: { stage: 'shy', last: 'x', waiting: 'yes', turn: 1e300 } } },
    { oranges: -10, owned: 'cape', wear: [], history: {}, recent: 'x', roundsPlayed: 'many', carries: 'no', introSeen: 1 },
    { oranges: '99', owned: ['shades', 'shades', '<b>', null, 7], wear: { c01: 'shades', c05: 'lanterns', zzz: 'shades' } },
    { history: [null, 3, { day: 'x' }, { day: 5, asked: 2, solo: 9 }, { day: 5, asked: 1 }], recent: [null, { day: 1 }, { day: 1, catId: 'c05', grade: 'super' }, { day: 1, catId: 'c05', grade: 'solo', slip: 9 }] },
    JSON.parse('{"__proto__":{"oranges":5},"cats":{"__proto__":{"stage":"resident"},"c01":{"__proto__":{"x":1},"stage":"shy"}},"wear":{"__proto__":"shades"}}'),
  ];
  garbage.forEach((raw, i) => {
    const s = E.migrate(raw);
    assert.ok(Number.isInteger(s.oranges) && s.oranges >= 0, `case ${i}`);
    assert.deepEqual([typeof s.carries, typeof s.introSeen], ['boolean', 'boolean']);
    IDS.forEach((id) => assert.ok(view(s, id, D).stage in RANK));
    assert.ok(E.progress(s, D).percent >= 0 && E.insight(s).asked >= 0);
    assert.deepEqual(E.migrate(copy(s)), s, `case ${i} settles`);
    playRound(s, { day: D, rng: seeded(i + 1) }, always('solo'));
  });
  assert.deepEqual(E.migrate(null), E.createState());
  assert.equal({}.oranges, undefined);
  assert.equal({}.stage, undefined);
  const repaired = E.migrate(garbage[17]);
  assert.deepEqual(['c01', 'c05', 'c06', 'c07'].map((id) => view(repaired, id, D).stage), ['hidden', 'resident', 'shy', 'resident']);
});

test('migrate survives random damage to a real save', () => {
  const good = JSON.stringify(simulate({ ...KIDS['weak at adding to 20, 1 a day'], days: 12, seed: 11 }).state);
  const rng = seeded(77);
  const junk = [null, -1, 1e12, 1e300, 0.5, 'x', '', [], {}, true, [null], { day: 1 }];
  for (let i = 0; i < 2000; i++) {
    const raw = JSON.parse(good);
    for (let hits = 0; hits < 4; hits++) {
      let node = raw;
      let keys = Object.keys(node);
      let key = keys[Math.floor(rng() * keys.length)];
      while (rng() < 0.7 && node[key] && typeof node[key] === 'object' && Object.keys(node[key]).length) {
        node = node[key];
        keys = Object.keys(node);
        key = keys[Math.floor(rng() * keys.length)];
      }
      if (rng() < 0.2) delete node[key];
      else node[key] = copy(junk[Math.floor(rng() * junk.length)]);
    }
    const state = E.migrate(raw);
    assert.deepEqual(E.migrate(copy(state)), state);
    for (let n = 0; n < 2; n++) playRound(state, { day: D + 12, rng }, sometimes(rng));
    assert.ok(Number.isFinite(state.oranges));
    E.insight(state);
  }
});

// ------------------------------------------------------------------ reading the finger

// Marks are drawn in units of their own height, y downwards, then turned, sized, shaken and sampled like a finger.
const RAD = Math.PI / 180;
const arc = (cx, cy, rx, ry, from, to, n = 24) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (from + ((to - from) * i) / n) * RAD;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
});
const turn = (degrees) => (strokes) => strokes.map((s) => s.map(([x, y]) => { // positive: the top moves right
  const a = degrees * RAD;
  return [x * Math.cos(a) - (y - 0.5) * Math.sin(a), 0.5 + x * Math.sin(a) + (y - 0.5) * Math.cos(a)];
}));

function shapes(rng) {
  const r = (lo, hi) => lo + (hi - lo) * rng();
  const flagEnd = (len, angle) => [-len * Math.cos(angle * RAD), len * Math.sin(angle * RAD)];
  const flag = () => flagEnd(r(0.18, 0.5), r(28, 65));
  const footOf = () => { const w = r(0.25, 0.7); const k = r(0.3, 0.7); return [[-w * k, 1 + r(-0.03, 0.03)], [w * (1 - k), 1 + r(-0.03, 0.03)]]; };
  const stem = [[0, 0], [0, 1]];
  const lean = () => turn(r(-6, 24));
  const seven = (bar = r(0.5, 0.8)) => { const tilt = r(-0.05, 0.05); return [[-bar, tilt], [0, 0], [-bar * r(0.15, 0.75), 1]]; };
  return {
    ones: {
      straight: () => turn(r(-8, 8))([stem]),
      'leaning right': () => turn(r(10, 40))([stem]),
      'leaning left': () => turn(r(-40, -10))([stem]),
      'with a flag': () => lean()([[flag(), ...stem]]),
      'with a round flag': () => { const [x, y] = flagEnd(r(0.2, 0.42), r(30, 60)); return lean()([[[x, y], [x * 0.55, y * 0.42], [x * 0.2, y * 0.08], [0, 0.03], [0.01, 0.12], [0, 1]]]); },
      'with a foot': () => turn(r(-8, 16))([stem, footOf()]),
      'flag and foot': () => turn(r(-6, 14))([[flag(), ...stem], footOf()]),
      'flag and foot, one stroke': () => { const [left, right] = footOf(); return turn(r(-6, 14))([[flag(), ...stem, left, right]]); },
      wobbly: () => Object.assign(turn(r(-15, 25))([stem]), { wobble: r(0.03, 0.06) }),
      bowed: () => { const b = r(-0.1, 0.1); return turn(r(-10, 25))([[0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map((y) => [b * 4 * y * (1 - y), y])]); },
      'drawn upward': () => turn(r(-20, 35))([[[0, 1], [0, 0]]]),
      'flag as its own stroke': () => { const [x, y] = flag(); return lean()([[[r(-0.05, 0.05), r(-0.05, 0.05)], [x, y]], stem]); },
      'three strokes': () => { const [x, y] = flag(); return turn(r(-6, 14))([stem, [[x, y], [r(-0.05, 0.05), r(-0.04, 0.06)]], footOf()]); },
      'line in two pieces': () => { const cut = r(0.35, 0.65); return turn(r(-10, 25))([[[0, 0], [0, cut]], [[r(-0.05, 0.05), cut + r(-0.1, 0.08)], [r(-0.05, 0.05), 1]]]); },
      'gone over twice': () => turn(r(-10, 25))([[[0, 0], [r(-0.03, 0.03), 1], [r(-0.05, 0.05), r(0, 0.1)]].concat(rng() < 0.5 ? [[0, 1]] : [])]),
    },
    others: {
      0: () => turn(r(-8, 15))([arc(0, 0.5, r(0.2, 0.42), 0.5, -90 + r(-30, 30), -450 + r(-25, 25))]),
      '0, narrow': () => turn(r(-8, 15))([arc(0, 0.5, r(0.13, 0.2), 0.5, -90, -450 + r(-15, 25))]),
      2: () => { const w = r(0.24, 0.34); return turn(r(-6, 8))([[...arc(0, w, w, w, 195, 375), [-w, 1], [w * r(1, 1.5), 1 + r(-0.04, 0.04)]]]); },
      '2, like a Z': () => { const w = r(0.5, 0.75); return [[[0, r(0, 0.1)], [w, 0], [0, 1], [w * r(0.9, 1.2), 1]]]; },
      3: () => turn(r(-8, 8))([[...arc(0, 0.25, r(0.24, 0.36), 0.25, 210, 450), ...arc(0, 0.75, r(0.28, 0.4), 0.25, 270, 500)]]),
      '4, open': () => { const w = r(0.45, 0.65); return turn(r(-5, 10))([[[0.05, 0], [0, r(0.5, 0.65)], [w, r(0.52, 0.66)]], [[w * 0.7, r(0.05, 0.3)], [w * 0.7, 1]]]); },
      '4, closed': () => { const w = r(0.45, 0.65); return turn(r(-5, 10))([[[w * 0.8, 1], [w * 0.8, 0], [0, 0.66], [w * 1.15, 0.67]]]); },
      5: () => turn(r(-6, 10))([[[0.05, 0], [0, 0.42], ...arc(0.05, 0.7, r(0.3, 0.42), 0.3, -80, 140)], [[0.05, 0], [r(0.35, 0.5), 0]]]),
      6: () => { const w = r(0.2, 0.3); return turn(r(-6, 10))([[[w * 1.6, 0], [w * 0.6, 0.2], [0.05, 0.5], ...arc(w, 0.72, w, 0.28, 180, -170)]]); },
      7: () => turn(r(-6, 6))([seven()]),
      '7, short bar (close to a 1)': () => turn(r(-6, 6))([seven(r(0.34, 0.5))]),
      '7, crossed': () => { const s = seven(); const x = s[2][0] / 2; return [s, [[x - 0.22, 0.5], [x + 0.22, 0.48]]]; },
      8: () => { const w = r(0.2, 0.3); return turn(r(-6, 10))([[...arc(0, 0.25, w, 0.25, -90, 90), ...arc(0, 0.75, w * 1.15, 0.25, -90, 270), ...arc(0, 0.25, w, 0.25, 90, 270)]]); },
      9: () => { const w = r(0.2, 0.3); return turn(r(-6, 10))([[...arc(-w, 0.27, w, 0.27, 0, -360), [r(-0.1, 0.02), 1]]]); },
      'level line': () => turn(r(75, 105))([stem]),
      circle: () => [arc(0, 0.5, r(0.42, 0.55), 0.5, 0, r(330, 400))],
      scribble: () => [Array.from({ length: 9 }, (_, i) => [(i % 2 ? 1 : 0) * r(0.4, 0.9), i / 8 + r(-0.15, 0.15)])],
      plus: () => [stem, [[-r(0.3, 0.5), 0.5], [r(0.3, 0.5), 0.5]]],
      'two lines': () => { const g = r(0.3, 0.5); return [stem, [[g, 0], [g, 1]]]; },
    },
  };
}

/** A finger on glass: `height` in px, starting at (left, top); unevenly timed points, tremble and a slow wobble. */
function finger(strokes, { height, cx, cy, rng }) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const points = strokes.flat();
  const mid = (k) => (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2;
  const tremble = 0.35 + 0.006 * height;
  const wobble = (strokes.wobble || 0.012 * rng()) * height;
  return strokes.map((s) => {
    const phase = rng() * 7;
    const rate = 0.05 + rng() * 0.06;
    const pace = 1.5 + rng() * 9; // px between reports, changing along the way
    const px = s.map(([x, y]) => ({ x: cx + (x - mid(0)) * height, y: cy + (y - mid(1)) * height }));
    const out = [];
    let run = 0;
    const put = (x, y) => out.push({ x: x + tremble * gauss() + wobble * Math.sin(phase + run * rate * (90 / height)), y: y + tremble * gauss() });
    put(px[0].x, px[0].y);
    for (let i = 1; i < px.length; i++) {
      const d = Math.hypot(px[i].x - px[i - 1].x, px[i].y - px[i - 1].y);
      for (let at = 0; ;) {
        const step = pace * (0.2 + 1.8 * rng());
        at += step;
        if (at >= d) break;
        run += step;
        put(px[i - 1].x + ((px[i].x - px[i - 1].x) * at) / d, px[i - 1].y + ((px[i].y - px[i - 1].y) * at) / d);
      }
      put(px[i].x, px[i].y);
    }
    return out;
  });
}

const CELLS = [40, 60, 80, 100, 120];

/** How often each result comes back for a shape, over all cell sizes. */
function tally(make, seed, n = 160, place = (rng) => [0.5 + (rng() - 0.5) * 0.5, 0.5 + (rng() - 0.5) * 0.4]) {
  const out = { one: 0, other: 0, misplaced: 0, none: 0, total: 0 };
  CELLS.forEach((cell) => {
    const rng = seeded(seed * 1000 + cell);
    for (let i = 0; i < n; i++) {
      const box = { x: 200 + rng() * 50, y: 100 + rng() * 50, w: cell, h: cell };
      const [px, py] = place(rng);
      const strokes = finger(make(rng), { height: cell * (0.45 + 0.6 * rng()), cx: box.x + px * cell, cy: box.y + py * cell, rng });
      out[E.readStroke(strokes, box)]++;
      out.total++;
    }
  });
  return out;
}

test('a child\'s 1 is read in any honest form', (t) => {
  Object.keys(shapes(seeded(1)).ones).forEach((name, i) => {
    const got = tally((rng) => shapes(rng).ones[name](), i + 1);
    t.diagnostic(`1 ${name}: accepted ${percent(got.one, got.total)}`);
    assert.ok(got.one / got.total >= 0.97, `${name}: ${JSON.stringify(got)}`);
  });
});

test('clearly different marks are not a 1', (t) => {
  const lenient = { 7: 0.12, '7, short bar (close to a 1)': 1 }; // refusing a real 1 is much worse than taking a 7
  const failed = [];
  Object.keys(shapes(seeded(1)).others).forEach((name, i) => {
    const got = tally((rng) => shapes(rng).others[name](), i + 50);
    t.diagnostic(`${name}: accepted as a 1 ${percent(got.one, got.total)}`);
    if (got.one / got.total > (lenient[name] || 0.04) || got.none) failed.push(`${name}: ${JSON.stringify(got)}`);
  });
  assert.deepEqual(failed, []);
});

test('taps and specks are nothing, and a stray touch beside a 1 is ignored', () => {
  const rng = seeded(6);
  CELLS.forEach((cell) => {
    const box = { x: 50, y: 50, w: cell, h: cell };
    for (let i = 0; i < 300; i++) {
      const at = () => ({ x: 50 + cell * rng(), y: 50 + cell * rng() });
      const tap = (n) => { const p = at(); return Array.from({ length: n }, () => ({ x: p.x + (rng() - 0.5) * 2.4, y: p.y + (rng() - 0.5) * 2.4 })); };
      assert.equal(E.readStroke([tap(1)], box), 'none');
      assert.equal(E.readStroke([tap(25)], box), 'none'); // a finger resting on the glass
      assert.equal(E.readStroke([tap(3), tap(1), tap(9)], box), 'none');
      const p = at();
      assert.equal(E.readStroke([[p, { x: p.x + cell * 0.15 * rng(), y: p.y + cell * 0.15 * rng() }]], box), 'none');
      const one = finger([[[0, 0], [0, 1]]], { height: cell * 0.8, cx: 50 + cell / 2, cy: 50 + cell / 2, rng });
      assert.equal(E.readStroke([tap(4)].concat(one), box), 'one');
    }
  });
});

test('a 1 written elsewhere is misplaced, with some room for a loose hand', () => {
  const box = { x: 100, y: 100, w: 80, h: 80 };
  const at = (px, py) => E.readStroke([[{ x: 100 + 80 * px, y: 100 + 80 * (py - 0.35) }, { x: 100 + 80 * px, y: 100 + 80 * (py + 0.35) }]], box);
  assert.equal(at(0.5, 0.5), 'one');
  [[-0.3, 0.5], [1.3, 0.5], [0.5, -0.3], [0.5, 1.3], [-0.3, -0.3]].forEach(([x, y]) => assert.equal(at(x, y), 'one', `${x}, ${y}`));
  [[-0.4, 0.5], [1.4, 0.5], [0.5, -0.4], [0.5, 1.4], [1.5, 0.5], [0.5, 3]].forEach(([x, y]) => assert.equal(at(x, y), 'misplaced', `${x}, ${y}`));
  // Above the ones, a whole cell to the right: not the place for it.
  Object.values(shapes(seeded(1)).ones).forEach((_, i) => {
    const name = Object.keys(shapes(seeded(1)).ones)[i];
    const got = tally((rng) => shapes(rng).ones[name](), i + 90, 60, () => [1.5, 0.5]);
    assert.ok(got.misplaced / got.total >= 0.95, `${name}: ${JSON.stringify(got)}`);
  });
  // Something else in the wrong place is still something else.
  assert.ok(tally((rng) => shapes(rng).others[0](), 5, 60, () => [1.5, 0.5]).other === 300);
});

test('the same 1 reads the same with few points, many points, or strokes in another order', () => {
  const box = { x: 0, y: 0, w: 90, h: 90 };
  const line = (n) => Array.from({ length: n }, (_, i) => ({ x: 50 - (10 * i) / (n - 1), y: 10 + (65 * i) / (n - 1) }));
  [2, 3, 5, 20, 400].forEach((n) => assert.equal(E.readStroke([line(n)], box), 'one', `${n} points`));
  const bunched = line(200).filter((_, i) => i < 60 || i % 40 === 0 || i === 199);
  assert.equal(E.readStroke([bunched], box), 'one');
  const parts = [[{ x: 45, y: 10 }, { x: 45, y: 80 }], [{ x: 25, y: 28 }, { x: 45, y: 10 }], [{ x: 30, y: 80 }, { x: 60, y: 80 }]];
  [[0, 1, 2], [2, 1, 0], [1, 2, 0]].forEach((order) => assert.equal(E.readStroke(order.map((i) => parts[i]), box), 'one'));
  assert.equal(E.readStroke(copy(parts).map((s) => s.reverse()), box), 'one');
  // The screens may measure in notebook squares instead of pixels.
  const small = (s) => s.map((p) => ({ x: 2 + p.x / 90, y: p.y / 90 }));
  assert.equal(E.readStroke(parts.map(small), { x: 2, y: 0, w: 1, h: 1 }), 'one');
  assert.equal(E.readStroke(parts.map(small), { x: 1, y: 0, w: 1, h: 1 }), 'misplaced');
  assert.equal(E.readStroke([small([{ x: 10, y: 50 }, { x: 80, y: 50 }])], { x: 2, y: 0, w: 1, h: 1 }), 'other');
});

test('readStroke never throws and never hangs', () => {
  const box = { x: 0, y: 0, w: 90, h: 90 };
  const line = [{ x: 45, y: 10 }, { x: 45, y: 80 }];
  for (const junk of [undefined, null, [], [[]], [null], 'x', 7, [[null]], [[{ x: NaN, y: 1 }]], [[{ x: 1 }]], [{}], [[{ x: Infinity, y: 0 }]]]) {
    assert.equal(E.readStroke(junk, box), 'none');
  }
  for (const bad of [undefined, null, {}, 7, { x: 0, y: 0, w: 0, h: 0 }, { x: NaN, y: 0, w: 9, h: 9 }]) assert.equal(E.readStroke([line], bad), 'none');
  assert.equal(E.readStroke([[null, line[0], { x: 'a', y: 2 }, line[1]]], box), 'one');
  const rng = seeded(1);
  const mess = Array.from({ length: 3 }, () => Array.from({ length: 20000 }, () => ({ x: rng() * 90, y: rng() * 90 })));
  const before = process.hrtime.bigint();
  assert.equal(E.readStroke(mess, box), 'other');
  assert.ok(Number(process.hrtime.bigint() - before) / 1e6 < 400);
});

test('loads as a classic browser script and uses no clock or randomness of its own', () => {
  const browser = {};
  browser.self = browser;
  browser.window = browser;
  vm.createContext(browser);
  vm.runInContext('Math.random = Date.now = () => { throw new Error("impure"); };', browser);
  vm.runInContext(fs.readFileSync(ENGINE_FILE, 'utf8'), browser);
  assert.deepEqual(Object.keys(browser.OrchardEngine), Object.keys(E));
  const B = browser.OrchardEngine;
  const state = B.createState();
  const round = B.startRound(state, { day: D, rng: seeded(1) });
  for (let q; (q = B.nextQuestion(state, round, { day: D, rng: seeded(1) })); ) B.check(state, round, { digits: q.result, carry: q.carry, day: D });
  assert.equal(B.finishRound(state, round, { day: D }).solo, 6);
});
