'use strict';
// The cats' orchard: rules of one exercise, memory, saves. The other files, tests/orchard-*.test.js, use the helpers below.
// Run all of them side by side: node --test "tests/orchard*.test.js"

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ENGINE_FILE = path.join(__dirname, '..', 'js', 'orchard-engine.js');
const E = require(ENGINE_FILE);

const IDS = E.CATS.map((c) => c.id);
const SMALL = IDS.slice(0, 20); // the cats that bring two digits
const BIG = IDS.slice(20); // and three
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
const stageOf = (state, id) => (state.cats[id] ? state.cats[id].stage : 'hidden'); // the quick way, for the loops below
const percent = (n, of) => (100 * n / of).toFixed(1) + '%';
const digits = (n, size) => Array.from({ length: size }, (_, i) => (n >= 10 ** i ? Math.floor(n / 10 ** i) % 10 : null));

/** What the child writes at each check, in order, for the wanted grade. */
const right = (q) => ({ digits: q.result, marks: q.marks });
const reply = {
  solo: (q) => [right(q)],
  reminded: (q) => (q.carry ? [{ digits: q.result, marks: q.marks.map(() => false) }, right(q)] : [{ digits: q.result, marks: [true, false].slice(0, q.size - 1) }]),
  helped: (q) => [{ digits: q.result.map((d, i) => (i === q.size - 1 ? (d + 3) % 10 : d)), marks: q.marks }, right(q)],
};

/** Written separately from the engine on purpose: is this a legal exercise for this cat? */
function assertLegal(q) {
  const cat = CAT[q.catId];
  const label = `${cat.id}: ${q.a} + ${q.b}`;
  const at = (n, i) => Math.floor(n / 10 ** i) % 10;
  assert.equal(q.size, cat.size, label);
  assert.deepEqual(q.top, digits(q.a, q.size), label);
  assert.deepEqual(q.bottom, digits(q.b, q.size), label);
  assert.equal(q.sum, q.a + q.b);
  assert.ok(q.sum < 10 ** q.size && q.a !== q.b, label);
  assert.deepEqual(q.result, digits(q.sum, q.size));
  [q.a, q.b].forEach((n) => assert.ok(!String(n).includes('0') && n !== 11 && !/^(.)\1\1$/.test(n), label));

  const marks = [];
  for (let i = 0, one = 0; i < q.size - 1; i++) {
    one = at(q.a, i) + at(q.b, i) + one >= 10 ? 1 : 0;
    marks.push(!!one);
  }
  assert.deepEqual(q.marks, marks, label);
  assert.deepEqual(q.marks, cat.marks, label);
  assert.equal(q.carry, marks.includes(true), label);
  assert.equal(cat.carry, q.carry);

  const ones = at(q.a, 0) + at(q.b, 0);
  const tens = at(q.a, 1) + at(q.b, 1);
  const lengths = [q.a, q.b].map((n) => String(n).length).sort().join('+');
  const expected = {
    plain: ['2+2'], carry: ['2+2'], zero: ['2+2'], short: ['1+2'],
    bigPlain: ['3+3'], bigTens: ['3+3', '2+3'], bigHundreds: ['3+3', '2+3'], bigBoth: ['3+3', '2+3'], bigChain: ['3+3'],
  }[cat.kind];
  assert.ok(expected.includes(lengths), label);
  if (cat.kind === 'carry') assert.ok(ones >= 11 && ones <= 18, label);
  if (cat.kind === 'zero') assert.equal(ones, 10, label);
  if (cat.kind === 'bigBoth') assert.ok(tens >= 10, label);
  if (cat.kind === 'bigChain') assert.equal(tens, 9, label);
}

function longestRun(list) {
  let run = 0;
  return list.reduce((best, x, i) => {
    run = i && list[i - 1] === x ? run + 1 : 1;
    return Math.max(best, run);
  }, 0);
}

function unlocked(state, id) {
  const met = (kind) => E.CATS.filter((c) => c.kind === kind && stageOf(state, c.id) !== 'hidden').length;
  const { kind, carry } = CAT[id];
  if (kind === 'zero' || (kind === 'short' && carry)) return met('carry') >= 3;
  if (kind === 'short') return met('plain') >= 2;
  if (kind === 'bigHundreds') return met('bigTens') >= 2;
  if (kind === 'bigBoth') return met('bigHundreds') >= 2;
  return kind !== 'bigChain' || met('bigBoth') >= 1;
}

/** Remembers everything a state goes through, and asserts the rules that must hold for every child, always. */
const newWatch = () => ({ soloDays: {}, stages: {}, rounds: [] });

/** `respond(q, day)` returns the list of checks to make. After it runs out, the child copies the answer. */
function playRound(state, opts, respond, watch = newWatch()) {
  const { day, rng } = opts;
  const met = IDS.filter((id) => stageOf(state, id) !== 'hidden');
  const first = state.roundsPlayed === 0 && met.length < 6;
  const maxNew = first ? 6 : 4;
  const mixed = E.bigIsOpen(state) && !first;
  const bigSeen = BIG.reduce((n, id) => n + view(state, id, day).seen, 0);
  const settling = (ids) => ids.some((id) => view(state, id, day).stage !== 'resident');
  const bigPlanned = !mixed ? 0 : !settling(BIG) && settling(SMALL) ? 2 : met.filter((id) => CAT[id].size === 3).length >= 8 ? 4 : bigSeen < 4 ? 2 : 3;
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
    // Who comes first: waiting or due, then hidden in table order, then residents who are due, then met cats with the fewest credits.
    const free = E.CATS.filter((c) => c.size === q.size && !seen.some((x) => x.catId === c.id));
    const same = free.filter((c) => c.marks.join() === q.marks.join()).map((c) => view(state, c.id, day));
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
      assert.equal(q.catId, hidden[0].id);
      // In a mixed round another pattern of 1s would have done, except at the end, when one kind of exercise was still missing.
      const others = free.filter((c) => stageOf(state, c.id) !== 'hidden');
      assert.ok(!mixed || !others.length || (q.index === 5 && others.every((c) => c.carry !== q.carry)), 'more new cats than planned only when there is nobody else');
    }
    if (q.stage === 'hidden') assert.ok(unlocked(state, q.catId), q.catId + ' came too early');

    const inputs = respond(q, day).slice();
    let r;
    let misses = 0;
    let asked = false;
    for (let n = 0; ; n++) {
      assert.ok(n < 30, 'an exercise must end');
      const input = inputs.length ? inputs.shift() : right(q);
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
    assert.equal(E.check(state, round, { ...right(q), day }), null, 'a second tap does nothing');

    assert.equal(r.grade, misses ? 'helped' : asked || r.extraOne ? 'reminded' : 'solo');
    assert.equal(r.oranges, { solo: 3, reminded: 2, helped: 1 }[r.grade] + (q.size === 3 ? 1 : 0));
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
      const now = stageOf(state, id);
      if (now === watch.stages[id]) return;
      assert.ok(RANK[now] >= RANK[watch.stages[id] || 'hidden'], id + ' went backwards');
      watch.stages[id] = now;
    });
    earned += r.oranges;
    seen.push({ ...q, grade: r.grade });
    saved = JSON.stringify(state);
  }

  assert.equal(seen.length, 6);
  const types = seen.map((q) => q.carry);
  const sizes = seen.map((q) => q.size);
  const bigOnes = sizes.filter((s) => s === 3).length;
  if (state.carries !== false) assert.equal(new Set(types).size, 2, 'with and without a 1 in every round');
  if (mixed) {
    assert.ok(longestRun(sizes) <= 3, 'four of one size in a row');
    assert.ok(bigOnes >= 2 && bigOnes <= 4, `${bigOnes} big ones`);
    if (seen.every((q) => q.grade !== 'helped')) assert.equal(bigOnes, bigPlanned);
  } else {
    assert.equal(bigOnes, 0);
    if (state.carries !== false) assert.ok(longestRun(types) <= 3, 'four of one type in a row');
    if (first && state.carries !== false) assert.deepEqual(types.slice(0, 2), [false, false]);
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
  const result = { day, seen, types, sizes, summary, round, first, mixed };
  watch.rounds.push(result);
  return result;
}

const always = (grade) => (q) => reply[grade](q);
const sometimes = (rng, solo = 0.6, reminded = 0.2) => (q) => {
  const x = rng();
  return reply[x < solo ? 'solo' : x < solo + reminded ? 'reminded' : 'helped'](q);
};

/** A state in which the given cats were met. Big ones stay closed unless `over` says otherwise. */
const stateWith = (cats, over = {}) => E.migrate({ cats, roundsPlayed: 9, ...over });
const shy = (over = {}) => ({ stage: 'shy', seen: 1, credits: 1, dueDay: D + 1, earnDay: D + 1, turn: 1, ...over });
const resident = (over = {}) => ({ stage: 'resident', seen: 3, credits: 3, dueDay: D + 5, earnDay: D + 5, turn: 1, ...over });
const allCats = (make, ids = SMALL) => Object.fromEntries(ids.map((id, i) => [id, make(i)]));
const everyone = (make) => allCats(make, IDS);

/** An open exercise of our choosing. */
function open(a, b, catId = 'c05', state = E.createState()) {
  const size = CAT[catId].size;
  const round = E.startRound(state, { day: D, rng: seeded(1) });
  E.nextQuestion(state, round, { day: D, rng: seeded(1) });
  const marks = [(a % 10) + (b % 10) >= 10, (a % 100) + (b % 100) >= 100].slice(0, size - 1);
  Object.assign(round.current, {
    catId, a, b, sum: a + b, size, top: digits(a, size), bottom: digits(b, size), result: digits(a + b, size), marks, carry: marks.includes(true),
  });
  return {
    state,
    round,
    check: (ones, tens, carry, day = D) => E.check(state, round, { digits: [ones, tens], carry, day }),
    // as it is read on paper: write('632', '11') has both 1s, write('632', '10') only the one above the hundreds
    write: (answer, ones = '', day = D) => E.check(state, round, {
      digits: [...answer].reverse().map((d) => (d === '_' ? null : Number(d))), marks: [...ones].reverse().map((m) => m === '1'), day,
    }),
  };
}

/** Solve one exercise with exactly this cat. */
function visit(state, id, day, grade) {
  const [a, b] = { plain: [23, 45], carry: [47, 38], bigPlain: [243, 325], bigTens: [247, 325], bigHundreds: [263, 375], bigBoth: [247, 385], bigChain: [247, 358] }[
    CAT[id].size === 3 ? CAT[id].kind : CAT[id].carry ? 'carry' : 'plain'];
  const { round } = open(a, b, id, state);
  let r;
  reply[grade](round.current).forEach((x) => { r = E.check(state, round, { ...x, day }); });
  assert.equal(r.grade, grade);
  return r;
}

/**
 * An imagined child. Each slip has its own chance at the first try, column by column. After a message the child looks
 * again, and `fix` is how often that helps. `learn` below 1 makes slips rarer with every exercise.
 */
function makeChild(rng, { sum20 = 0.03, sum10 = 0.01, forget = 0.03, tens = 0.01, extra = 0.01, fix = 0.8, learn = 0.99 } = {}) {
  let k = 1;
  return (q) => {
    const attempt = (again) => {
      const hit = (p) => rng() < p * k * (again ? 1 - fix : 1);
      const written = [];
      const marks = [];
      let one = 0;
      for (let i = 0; i < q.size; i++) {
        const two = (q.top[i] || 0) + (q.bottom[i] || 0);
        let s = two + one;
        if (hit(two >= 10 ? sum20 : sum10)) s += rng() < 0.5 ? 1 : -1;
        if (i > 0 && hit(tens)) s++;
        written.push(Math.max(0, s) % 10);
        if (i === q.size - 1) break;
        marks.push(s >= 10);
        one = s >= 10 ? 1 : 0;
        if (one && hit(forget)) { // forgotten altogether, or added in the head and only not written
          marks[i] = false;
          one = rng() < 0.4 ? 1 : 0;
        } else if (!one && hit(extra)) {
          marks[i] = true;
          one = rng() < 0.5 ? 1 : 0;
        }
      }
      return { digits: written, marks };
    };
    // At the third miss the child is helped along. If only a 1 is missing, it is written when asked for.
    const tries = [];
    for (let n = 0; n < 3; n++) {
      const x = attempt(n > 0);
      tries.push(x);
      if (x.digits.join() !== q.result.join()) continue;
      if (q.marks.some((m, i) => m && !x.marks[i])) tries.push(right(q));
      break;
    }
    k *= learn;
    return tries;
  };
}

/** Days of play from the very beginning. `big` is the parent's switch. */
function simulate({ child, days, seed, rounds = 1, every = 1, big = 'auto', from = null }) {
  const rng = seeded(seed);
  const respond = makeChild(seeded(seed + 1000), child);
  const watch = newWatch();
  let state = from ? copy(from) : E.createState();
  state.big = big;
  const metAt = {};
  const settledAt = {};
  let opened = Infinity;
  let dry = 0; // rounds in a row that brought nobody new and settled nobody, while there was somebody to wait for
  let longestDry = 0;
  for (let d = 0; d < days; d += every) {
    for (let r = 0; r < rounds; r++) {
      const { summary } = playRound(state, { day: D + d, rng }, respond, watch);
      summary.met.forEach((id) => { metAt[id] = d + 1; });
      const done = Object.keys(settledAt).length === E.activeCats(state).length;
      summary.settled.forEach((id) => { settledAt[id] = d + 1; });
      dry = summary.met.length + summary.settled.length || done ? 0 : dry + 1;
      longestDry = Math.max(longestDry, dry);
      if (E.bigIsOpen(state)) opened = Math.min(opened, d + 1);
      state = E.migrate(copy(state)); // as if the app was closed and reopened
    }
  }
  const dates = (at, ids) => ids.filter((id) => at[id]).map((id) => at[id]);
  const by = (at, day, ids = IDS) => dates(at, ids).filter((d) => d <= day).length;
  const all = (at, ids = IDS) => (dates(at, ids).length === ids.length ? Math.max(...dates(at, ids)) : Infinity);
  const graded = watch.rounds.flatMap((r) => r.seen);
  const solo = (list) => list.filter((q) => q.grade === 'solo').length / list.length;
  return {
    state, watch, longestDry, opened,
    met: (day, ids) => by(metAt, day, ids),
    settled: (day, ids) => by(settledAt, day, ids),
    allMet: (ids) => all(metAt, ids),
    allSettled: (ids) => all(settledAt, ids),
    solo: solo(graded),
    soloBig: solo(graded.filter((q) => q.size === 3)),
    graded,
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

module.exports = {
  E, ENGINE_FILE, IDS, SMALL, BIG, CAT, RANK, GRADES, D, seeded, copy, view, percent, digits, right, reply, assertLegal, longestRun, unlocked,
  newWatch, playRound, always, sometimes, stateWith, shy, resident, allCats, everyone, open, visit,
  makeChild, simulate, SEEDS, median, KIDS,
};
if (require.main !== module) return; // only the helpers were wanted

// ------------------------------------------------------------------ cats

test('32 cats in the agreed order', () => {
  assert.equal(E.ROUND_LENGTH, 6);
  assert.deepEqual(E.CATS[0], { id: 'c01', kind: 'plain', size: 2, marks: [false], carry: false, variant: 0 });
  const expected = [];
  const add = (from, to, kind, ...marks) => {
    for (let n = from; n <= to; n++) {
      expected.push({ id: 'c' + String(n).padStart(2, '0'), kind, size: marks.length + 1, marks, carry: marks.includes(true), variant: n - 1 });
    }
  };
  add(1, 4, 'plain', false);
  add(5, 13, 'carry', true);
  add(14, 16, 'zero', true);
  add(17, 18, 'short', false);
  add(19, 20, 'short', true);
  add(21, 22, 'bigPlain', false, false);
  add(23, 25, 'bigTens', true, false);
  add(26, 28, 'bigHundreds', false, true);
  add(29, 30, 'bigBoth', true, true);
  add(31, 32, 'bigChain', true, true);
  assert.deepEqual(E.CATS, expected);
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
      const want = [(a + b) % 10, Math.floor((a + b) / 10)];
      const q = { catId: 'c05', a, b, sum: a + b, size: 2, top: [oa, ta || null], bottom: [ob, tb || null], result: want, marks: [s >= 10], carry: s >= 10 };
      for (let typed = 0; typed < 100; typed++) {
        const [o, d] = [typed % 10, Math.floor(typed / 10)];
        if (o === want[0] && d === want[1]) continue;
        const rules = [
          ['forgot', s >= 10 && o === want[0] && d === tt],
          ['both', s >= 10 && o === 1 && d === s % 10],
          ['mirrored', o === want[1] && d === want[0]],
          ['swapped', s >= 10 && o === 1 && s % 10 !== 1],
          ['ones', o !== want[0]],
          ['extra', s < 10 && d === tt + 1],
          ['tens', true],
        ];
        const expected = rules.find((r) => r[1])[0];
        for (const carry of [false, true]) {
          round.current = q;
          round.open = { tries: 0, reminded: false, slip: null };
          const r = E.check(state, round, { digits: [o, d], carry, day: D });
          if (r.slip !== expected || r.status !== 'wrong') assert.fail(`${a} + ${b}, typed ${d}${o}: ${r.slip}, not ${expected}`);
          const wipe = o !== want[0] ? 'ones,tens' : expected === 'extra' && carry ? 'tens,carry' : 'tens';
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

// ------------------------------------------------------------------ three digits

test('slips, three digits: every answer to many exercises of each kind, with and without each 1', (t) => {
  /** The table of the spec, written out by hand and apart from the engine. */
  const table = (a, b, d) => {
    const [oa, ta, ha] = [a % 10, Math.floor(a / 10) % 10, Math.floor(a / 100)];
    const [ob, tb, hb] = [b % 10, Math.floor(b / 10) % 10, Math.floor(b / 100)];
    const s = oa + ob;
    const c1 = s >= 10 ? 1 : 0;
    const tt = ta + tb + c1;
    const c2 = tt >= 10 ? 1 : 0;
    const h = ha + hb + c2;
    const r = [s % 10, tt % 10, h];
    const k = d[0] !== r[0] ? 0 : d[1] !== r[1] ? 1 : 2;
    const rules = [
      ['forgot', k, (k === 1 && c1 && d[1] === (ta + tb) % 10) || (k === 2 && c2 && d[2] === ha + hb)],
      ['both', 0, k === 0 && s >= 10 && d[0] === 1 && d[1] === s % 10],
      ['both', 1, k === 1 && tt >= 10 && d[1] === 1 && d[2] === tt % 10],
      ['both', 0, k === 1 && s === 11 && d[0] === 1 && d[1] === 1], // 11 typed straight through: its first digit is right
      ['both', 1, k === 2 && tt === 11 && d[1] === 1 && d[2] === 1],
      ['mirrored', k, d[0] === r[2] && d[1] === r[1] && d[2] === r[0]],
      ['swapped', k, (k === 0 && s >= 10 && d[0] === 1) || (k === 1 && tt >= 10 && d[1] === 1)],
      ['ones', 0, k === 0],
      ['extra', k, (k === 1 && !c1 && d[1] === (tt + 1) % 10) || (k === 2 && !c2 && d[2] === h + 1)],
      ['tens', 1, k === 1],
      ['hundreds', 2, true],
    ];
    const [slip, place] = rules.find((x) => x[2]);
    return { slip, place, k, columns: [{ x: oa, y: ob, one: 0, sum: s }, { x: ta, y: tb, one: c1, sum: tt }, { x: ha, y: hb, one: c2, sum: h }] };
  };
  const { round, state } = open(247, 385, 'c29');
  const rng = seeded(31);
  const seen = {};
  let n = 0;
  for (const id of ['c21', 'c23', 'c26', 'c29', 'c31']) {
    const from = stateWith({ [id]: shy({ waiting: true }) }, { big: 'on' });
    for (let e = 0; e < 60; e++) {
      const r = E.startRound(from, { day: D, rng });
      r.sizes[0] = true;
      let q;
      for (let guard = 0; (q = E.nextQuestion(from, r, { day: D, rng })).marks.join() !== CAT[id].marks.join() || q.size === 2; guard++) {
        assert.ok(guard < 500);
        r.current = null;
      }
      for (let answer = 0; answer < 1000; answer++) {
        const d = digits(answer + 1000, 3).map(Number);
        if (d.join() === q.result.join()) continue;
        const want = table(q.a, q.b, d);
        for (let w = 0; w < 4; w++) {
          const marks = [w % 2 === 1, w > 1];
          round.current = q;
          round.open = { tries: 0, reminded: false, slip: null };
          const got = E.check(state, round, { digits: d, marks, day: D });
          const label = `${q.a} + ${q.b}, typed ${answer}, marks ${marks}`;
          if (got.status !== 'wrong' || got.slip !== want.slip || got.place !== want.place) assert.fail(`${label}: ${got.slip} in ${got.place}, not ${want.slip} in ${want.place}`);
          if (got.wrongCells.join() !== [0, 1, 2].slice(want.k).join()) assert.fail(`${label}: wipes ${got.wrongCells}`);
          if (got.wrongMarks.join() !== (want.slip === 'extra' && marks[want.k - 1] ? String(want.k - 1) : '')) assert.fail(`${label}: wipes marks ${got.wrongMarks}`);
          if (JSON.stringify(got.columns) !== JSON.stringify(want.columns)) assert.fail(`${label}: columns`);
          if ('wrong' in got || 'ones' in got || 'tens' in got) assert.fail('old names are for two digits only');
          seen[want.slip + want.place] = (seen[want.slip + want.place] || 0) + 1;
          n++;
        }
      }
    }
  }
  assert.deepEqual(state, E.createState());
  assert.deepEqual(Object.keys(seen).sort(), ['both0', 'both1', 'extra1', 'extra2', 'forgot1', 'forgot2', 'hundreds2', 'mirrored0', 'ones0', 'swapped0', 'swapped1', 'tens1']);
  t.diagnostic(`${n} wrong answers of 300 exercises classified`);
});

test('slips, three digits: the examples a teacher would recognise', () => {
  const slip = (a, b, answer, ones) => {
    const r = open(a, b, 'c29').write(answer, ones);
    return `${r.slip} in ${r.place}, wipes ${r.wrongCells.join('')}${r.wrongMarks.length ? ' and 1 number ' + r.wrongMarks : ''}`;
  };
  assert.equal(slip(247, 385, '622', '10'), 'forgot in 1, wipes 12'); // the 1 above the tens was not added
  assert.equal(slip(247, 385, '532', '01'), 'forgot in 2, wipes 2');
  assert.equal(slip(247, 358, '595', '01'), 'forgot in 1, wipes 12'); // 4 + 5 = 9, and nothing reaches the hundreds
  assert.equal(slip(247, 385, '651', '01'), 'swapped in 0, wipes 012');
  assert.equal(slip(247, 385, '612', '01'), 'swapped in 1, wipes 12');
  assert.equal(slip(247, 385, '312', '01'), 'both in 1, wipes 12'); // 13 typed straight through
  assert.equal(slip(247, 385, '521', '00'), 'both in 0, wipes 012');
  assert.equal(slip(247, 385, '236', '11'), 'mirrored in 0, wipes 012');
  assert.equal(slip(247, 385, '633', '11'), 'ones in 0, wipes 012');
  assert.equal(slip(243, 325, '578', '01'), 'extra in 1, wipes 12 and 1 number 0');
  assert.equal(slip(243, 325, '578', '00'), 'extra in 1, wipes 12');
  assert.equal(slip(243, 325, '668', '10'), 'extra in 2, wipes 2 and 1 number 1');
  assert.equal(slip(243, 325, '668', '01'), 'extra in 2, wipes 2'); // the stray 1 is above the tens: not what went wrong here
  assert.equal(slip(247, 385, '662', '11'), 'tens in 1, wipes 12');
  assert.equal(slip(247, 385, '732', '11'), 'hundreds in 2, wipes 2');
  assert.equal(slip(247, 385, '_32', '11'), 'hundreds in 2, wipes 2');
  assert.equal(slip(247, 85, '232', '01'), 'forgot in 2, wipes 2'); // the hundreds hold one digit
});

test('grades and 1s, three digits', () => {
  const run = (a, b, ...checks) => {
    const x = open(a, b, 'c29');
    return checks.map((c) => {
      const r = x.write(...c);
      if (r.status === 'needsOne') return 'needs ' + r.missing;
      return r.status === 'wrong' ? 'wrong' : `${r.grade} ${r.oranges}${r.extraOne ? ' extra ' + r.extraMarks : ''}`;
    }).join(', ');
  };
  assert.equal(run(247, 385, ['632', '11']), 'solo 4');
  assert.equal(run(247, 385, ['632', '00'], ['632', '11']), 'needs 0,1, reminded 3');
  assert.equal(run(247, 385, ['632', '00'], ['632', '01'], ['632', '10'], ['632', '11']), 'needs 0,1, needs 1, needs 0, reminded 3');
  assert.equal(run(247, 385, ['632', '10'], ['622', '11'], ['632', '11']), 'needs 0, wrong, helped 2');
  assert.equal(run(243, 325, ['568', '00']), 'solo 4');
  assert.equal(run(243, 325, ['568', '01']), 'reminded 3 extra 0');
  assert.equal(run(243, 325, ['568', '11']), 'reminded 3 extra 0,1');
  assert.equal(run(247, 325, ['572', '10'], ['572', '11']), 'needs 0, reminded 3 extra 1'); // one missing and one too many
  assert.equal(run(247, 325, ['572', '10'], ['572', '01']), 'needs 0, reminded 3');
  assert.equal(run(263, 375, ['638', '01'], ['638', '10']), 'needs 1, reminded 3');
  assert.equal(run(263, 375, ['738', '10'], ['638', '10']), 'wrong, helped 2');
});

// ------------------------------------------------------------------ when the big ones open

/** `recent` from a line such as '+++-+': solo or not, all exercises with a 1; a space starts a new day. */
const practice = (line, over = {}) => {
  let day = D;
  const recent = [];
  [...line].forEach((x) => {
    if (x === ' ') day++;
    else recent.push({ day, catId: x === '.' ? 'c01' : 'c05', grade: x === '+' || x === '.' ? 'solo' : x === 'r' ? 'reminded' : 'helped', slip: null });
  });
  return E.migrate({ recent, roundsPlayed: 9, cats: allCats(() => resident()), ...over });
};

test('the big ones open after 9 unaided of the last 12 with a 1, on 2 different days, and stay open', () => {
  const opens = (line) => E.bigIsOpen(practice(line));
  assert.equal(E.bigIsOpen(E.createState()), false);
  assert.equal(E.bigIsOpen(practice('++++++++ +++', { cats: allCats(() => shy(), SMALL.slice(0, 19)) })), false, 'one two-digit cat is still hiding');
  assert.equal(opens('+++++++++ '), false, 'one day');
  assert.equal(opens('++++++++ +'), true);
  assert.equal(opens('++++++++ .......'), false, 'exercises without a 1 do not count, for the days either');
  assert.equal(opens('+++++ +++'), false, 'only 8');
  assert.equal(opens('------ ++++++ +++'), true);
  assert.equal(opens('------ ++++++ ++'), false);
  assert.equal(opens('+++++++++ +-r-'), true);
  assert.equal(opens('+++++++++ ----'), false);
  assert.equal(opens('+ ++++++++++++'), false, 'the first day is out of the last 12');

  // It happens in the middle of play, and nothing closes it again but the parent.
  const s = practice('++++ ++++');
  assert.deepEqual([s.bigOpened, s.bigNews], [false, null]);
  visit(s, 'c06', D + 1, 'solo');
  assert.deepEqual([s.bigOpened, s.bigNews, E.bigIsOpen(s)], [true, true, true]);
  s.bigNews = false; // the child was told
  for (let i = 0; i < 12; i++) visit(s, 'c07', D + 2, 'helped');
  assert.deepEqual([E.bigIsOpen(s), s.bigNews], [true, false]);
  s.big = 'off';
  assert.equal(E.bigIsOpen(s), false);
  s.big = 'auto';
  assert.equal(E.bigIsOpen(s), true);
  s.carries = false;
  assert.equal(E.bigIsOpen(s), false);
  s.carries = true;
  assert.deepEqual([E.bigIsOpen(s), s.bigNews], [true, false], 'told once is enough');
});

test('the parent can open and close them, and the child hears of it at the right time', () => {
  const s = E.createState();
  s.big = 'on';
  assert.deepEqual([E.bigIsOpen(s), s.bigNews, s.bigOpened], [true, true, false]);
  s.big = 'off'; // changed their mind before the child saw anything
  assert.deepEqual([E.bigIsOpen(s), s.bigNews], [false, null]);
  s.big = 'on';
  E.activeCats(s);
  assert.equal(s.bigNews, true, 'any look at the cats notices the switch');
  s.bigNews = false;
  s.big = 'auto'; // back to "when ready"
  assert.deepEqual([E.bigIsOpen(s), s.bigNews], [false, false]);

  // With 1s switched off they wait, whatever the switch says.
  const none = E.createState();
  Object.assign(none, { big: 'on', carries: false });
  assert.deepEqual([E.bigIsOpen(none), none.bigNews], [false, null]);
});

test('while closed the new cats do not exist, but whoever was met stays', () => {
  const s = stateWith(allCats(() => resident()));
  assert.deepEqual(E.activeCats(s).map((c) => c.id), SMALL);
  assert.deepEqual(E.progress(s, D), { total: 20, hidden: 0, shy: 0, residents: 20, waiting: 0, percent: 100 });
  s.big = 'on';
  assert.deepEqual(E.activeCats(s).map((c) => c.id), IDS);
  assert.deepEqual(E.progress(s, D), { total: 32, hidden: 12, shy: 0, residents: 20, waiting: 0, percent: 63 });
  visit(s, 'c23', D, 'solo');
  visit(s, 'c23', D, 'helped');
  s.big = 'off';
  assert.deepEqual(E.activeCats(s).map((c) => c.id), SMALL.concat('c23'));
  assert.deepEqual(E.progress(s, D), { total: 21, hidden: 0, shy: 1, residents: 20, waiting: 1, percent: 98 });
  s.oranges = 50;
  E.buy(s, 'straw-hat');
  assert.equal(E.dress(s, 'c23', 'straw-hat'), true);
  assert.equal(E.dress(s, 'c24', 'straw-hat'), false);
});

test('insight keeps the two sizes apart', () => {
  const s = E.createState();
  const add = (n, catId, grade, slip = null) => { for (let i = 0; i < n; i++) s.recent.push({ day: D, catId, grade, slip }); };
  add(30, 'c05', 'solo');
  add(20, 'c01', 'solo');
  const before = E.insight(s);
  add(3, 'c21', 'solo');
  add(9, 'c23', 'helped', 'ones');
  add(7, 'c26', 'helped', 'hundreds');
  add(4, 'c29', 'reminded');
  add(5, 'c31', 'helped', 'forgot');
  assert.deepEqual(E.insight(s), before, 'today\'s page does not notice them');
  assert.deepEqual(E.insight(s, 2), before);
  assert.deepEqual(E.insight(s, 3), {
    asked: 28,
    solo: 3,
    kinds: [
      { key: 'bigPlain', asked: 3, solo: 3, reminded: 0, helped: 0 },
      { key: 'bigTens', asked: 9, solo: 0, reminded: 0, helped: 9 },
      { key: 'bigHundreds', asked: 7, solo: 0, reminded: 0, helped: 7 },
      { key: 'bigBoth', asked: 4, solo: 0, reminded: 4, helped: 0 },
      { key: 'bigChain', asked: 5, solo: 0, reminded: 0, helped: 5 },
    ],
    slips: [{ slip: 'ones', count: 9 }, { slip: 'hundreds', count: 7 }, { slip: 'forgot', count: 5 }],
    ones: { asked: 18, missed: 9 },
  });
});

// ------------------------------------------------------------------ views, shop, saves

test('views: catView, progress', () => {
  const s = stateWith({ c01: resident({ dueDay: D }), c05: shy({ waiting: true, last: { a: 47, b: 38, sum: 85 } }), c14: shy({ credits: 0, dueDay: null }) });
  assert.deepEqual(view(s, 'c05', D), {
    id: 'c05', kind: 'carry', size: 2, marks: [true], carry: true, variant: 4, stage: 'shy', credits: 1, waiting: true, due: false, seen: 1, last: { a: 47, b: 38, sum: 85 },
  });
  assert.deepEqual(view(s, 'c20', D), {
    id: 'c20', kind: 'short', size: 2, marks: [true], carry: true, variant: 19, stage: 'hidden', credits: 0, waiting: false, due: false, seen: 0, last: null,
  });
  assert.deepEqual(view(s, 'c32', D).marks, [true, true]);
  assert.equal(view(s, 'c01', D).due, true);
  assert.equal(E.catView(s, 'c33', D), null);
  assert.equal(E.catView(s, 'toString', D), null);
  view(s, 'c05', D).last.a = 1;
  assert.equal(view(s, 'c05', D).last.a, 47);
  assert.deepEqual(E.progress(s, D), { total: 20, hidden: 17, shy: 2, residents: 1, waiting: 1, percent: 9 });
  assert.deepEqual(E.progress(E.createState(), D), { total: 20, hidden: 20, shy: 0, residents: 0, waiting: 0, percent: 0 });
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

test('recent keeps 120 with the first slip, history adds up per day and keeps 60 days', () => {
  const x = open(47, 38);
  x.check(4, 8, true);
  x.check(5, 7, true);
  x.check(5, 8, false);
  x.check(5, 8, true);
  assert.deepEqual(x.state.recent, [{ day: D, catId: 'c05', grade: 'helped', slip: 'ones' }]);

  const state = E.createState();
  state.big = 'off';
  const rng = seeded(1);
  const watch = newWatch();
  for (let d = 0; d < 65; d++) playRound(state, { day: D + d, rng }, always('solo'), watch);
  playRound(state, { day: D + 64, rng }, always('helped'), watch);
  assert.equal(state.recent.length, 120);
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
    big: 'auto', bigOpened: false, bigNews: null,
  });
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
