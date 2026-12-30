'use strict';
// Run: node --test tests/engine.test.js
process.env.TZ = 'Asia/Jerusalem'; // a zone with DST, for the dayOf test

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ENGINE_FILE = path.join(__dirname, '..', 'js', 'engine.js');
const E = require(ENGINE_FILE);

const RANK = { egg: 0, cracked: 1, chick: 2, adult: 3 };
const TABLES = [2, 3, 4, 5, 6, 7, 8, 9];
const IDS = E.FACTS.map((f) => f.id);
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

const FAST = { firstKeyMs: 1500, totalMs: 2500 };
const COUNTING = { firstKeyMs: 9000, totalMs: 10000 };
const reply = {
  fluent: (q) => ({ answer: q.answer, ...FAST }),
  slow: (q) => ({ answer: q.answer, ...COUNTING }),
  wrong: (q) => ({ answer: q.answer + 1, ...COUNTING }),
};

const factors = (id) => id.split('x').map(Number);
const holds = (id, t) => factors(id).includes(t);

/** Written separately from the engine on purpose: do two facts follow each other in any table? */
function seriesStep(idA, idB) {
  if (idA === idB) return false;
  return TABLES.some((t) => {
    if (!holds(idA, t) || !holds(idB, t)) return false;
    return Math.abs(E.FACTS.find((f) => f.id === idA).product - E.FACTS.find((f) => f.id === idB).product) === t;
  });
}

/** Answer exactly one chosen fact, with another fact answered in between so it counts as spaced. */
function ask(state, id, day, kind, extra = {}) {
  const one = (factId, input) => {
    const [a, b] = factors(factId);
    const round = E.startRound(state, { tables: [a], day, rng: seeded(1) });
    const q = { factId, left: a, right: b, answer: a * b, index: 0, total: 14, kind: 'known', visitor: false };
    round.current = q;
    return E.submit(state, round, { ...reply[input](q), day, ...extra });
  };
  const savedBerries = state.berries;
  one(id === '2x2' ? '5x5' : '2x2', 'fluent');
  state.berries = savedBerries;
  return one(id, kind);
}

const view = (state, id, day) => E.factView(state, id, day);

/** A state in which the given facts are chicks or adults. */
function stateWith(facts) {
  return E.migrate({ facts, asks: 500 });
}
const chick = (over = {}) => ({ stage: 'chick', seen: 5, correct: 5, fluent: 5, credits: 1, testedDay: D, dueDay: D + 1, earnDay: D + 1, lastAsk: 10, ...over });
const adult = (over = {}) => chick({ stage: 'adult', credits: 3, dueDay: D + 7, earnDay: D + 7, ...over });
const allKnown = (make) => Object.fromEntries(IDS.map((id) => [id, make()]));

/** Tracks everything a state goes through and asserts the rules that must hold for every child, always. */
function newWatch() {
  return { questions: 0, followUps: 0, fluentDays: {}, stages: {}, lastFact: null, rounds: [] };
}

function playRound(state, opts, respond, watch = newWatch()) {
  const { tables, day, rng } = opts;
  const round = E.startRound(state, { tables, day, rng });
  const before = Object.fromEntries(IDS.map((id) => [id, view(state, id, day)]));
  const own = IDS.filter((id) => round.tables.some((t) => holds(id, t)));
  const seen = [];
  const inPlay = new Set();
  let berries = 0;

  for (let guard = 0; ; guard++) {
    assert.ok(guard <= 14, 'a round must end');
    const q = E.nextQuestion(state, round, { day, rng });
    if (q === null) break;

    assert.equal(q.index, seen.length);
    assert.equal(q.total, 14);
    assert.equal(q.left * q.right, q.answer);
    assert.equal(q.factId, Math.min(q.left, q.right) + 'x' + Math.max(q.left, q.right));
    assert.notEqual(q.factId, watch.lastFact, 'same fact twice in a row');
    assert.equal(q.visitor, !own.includes(q.factId));
    if (q.visitor) assert.ok(before[q.factId].due || before[q.factId].hungry, 'visitors are due or hungry');

    const isEgg = view(state, q.factId, day).stage === 'egg';
    assert.equal(q.kind === 'new', isEgg);
    if (isEgg) {
      const cracked = round.pool.filter((id) => view(state, id, day).stage === 'cracked').length;
      assert.ok(cracked < 3, 'a new egg needs room');
    }
    if (watch.lastFact && seriesStep(watch.lastFact, q.factId)) watch.followUps++;

    const s = E.submit(state, round, { ...respond(q, day), day });
    assert.equal(s.factId, q.factId);
    assert.equal(s.answer, q.answer);
    assert.equal(s.berries, { fluent: 3, slow: 2, wrong: 0 }[s.grade]);
    assert.equal(s.hint.steps.at(-1).result, q.answer);
    if (s.grade === 'wrong') assert.equal(s.showHint, E.hintReady(state, q.left, q.right));
    else assert.equal(s.showHint, false);
    if (s.grade === 'fluent') {
      (watch.fluentDays[q.factId] ??= new Set()).add(day);
    }
    if (s.joined) assert.ok(watch.fluentDays[q.factId].size >= 3, 'adult before 3 different days');
    berries += s.berries;

    if (s.stageAfter === 'cracked') inPlay.add(q.factId);
    else inPlay.delete(q.factId);
    assert.ok(inPlay.size <= 3, 'more than 3 facts being learned at once');

    IDS.forEach((id) => {
      const now = view(state, id, day).stage;
      assert.ok(RANK[now] >= RANK[watch.stages[id] || 'egg'], id + ' went backwards');
      watch.stages[id] = now;
    });
    watch.lastFact = q.factId;
    watch.questions++;
    seen.push({ ...q, grade: s.grade });
  }

  assert.equal(seen.length, 14);
  assert.ok(new Set(seen.filter((q) => q.visitor).map((q) => q.factId)).size <= 2);
  const summary = E.finishRound(state, round, { day });
  assert.equal(summary.total, 14);
  assert.equal(summary.berries, berries);
  assert.equal(summary.bonus, 5);
  assert.equal(E.nextQuestion(state, round, { day, rng }), null);
  const result = { seen, summary, round, before, day };
  watch.rounds.push(result);
  return result;
}

// ------------------------------------------------------------------ simulated children

/**
 * Each fact has a memory strength that grows with practice and fades over days.
 * When he recalls, he is quick. When he does not, he counts up, which takes longer the more steps there are.
 */
function makeChild(rng, { learn = 0.45, slips = 0.12, base = 1500, step = 800, knows = false } = {}) {
  const memory = {};
  return (q, day) => {
    const m = (memory[q.factId] ??= { strength: 0, day });
    const kept = m.strength * Math.exp(-(day - m.day) / (1 + 2 * m.strength));
    m.strength = kept + 1;
    m.day = day;
    if (knows || rng() < 1 - Math.exp(-kept * learn)) {
      const firstKeyMs = 1200 + rng() * 1500;
      return { answer: q.answer, firstKeyMs, totalMs: firstKeyMs + 900 };
    }
    const steps = Math.min(q.left, q.right);
    const firstKeyMs = base + step * steps + rng() * 500;
    const miscounted = rng() < slips;
    return { answer: miscounted ? q.answer - Math.max(q.left, q.right) : q.answer, firstKeyMs, totalMs: firstKeyMs + 1200 };
  };
}

function simulate({ child, days, seed, tables, roundsPerDay = 2, skip = () => false }) {
  const rng = seeded(seed);
  const respond = makeChild(seeded(seed + 1000), child);
  const watch = newWatch();
  let state = E.createState();
  for (let d = 0; d < days; d++) {
    if (skip(d)) continue;
    for (let r = 0; r < roundsPerDay; r++) {
      const picked = tables || (state.lastTables.length ? E.recommend(state, D + d).tables : [8]);
      playRound(state, { tables: picked, day: D + d, rng }, respond, watch);
      state = E.migrate(JSON.parse(JSON.stringify(state))); // as if the app was closed and reopened
    }
  }
  const stage = (s) => IDS.filter((id) => view(state, id, D + days).stage === s);
  return { state, watch, adults: stage('adult'), chicks: stage('chick'), eggs: stage('egg'), cracked: stage('cracked') };
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

test('sim: a counter who gradually learns gets there, with mostly known questions on the way', () => {
  let known = 0;
  let total = 0;
  for (const seed of SEEDS) {
    const sim = simulate({ seed, days: 42 });
    assert.ok(sim.adults.length >= 30, `seed ${seed}: only ${sim.adults.length} adults after 6 weeks`);
    assert.ok(sim.adults.includes('6x8'), 'the fact this game was built for');
    assert.ok(sim.watch.followUps <= sim.watch.questions * 0.002, `${sim.watch.followUps} series steps`);
    // Once enough facts are known, and while there is still something to learn: roughly 60-70% known.
    sim.watch.rounds.forEach((r) => {
      const knownAtStart = r.round.pool.filter((id) => RANK[r.before[id].stage] >= 2).length;
      const learning = r.seen.filter((q) => q.kind === 'new' || q.kind === 'learning').length;
      if (knownAtStart < 6 || !learning) return;
      known += 14 - learning;
      total += 14;
    });
  }
  const share = known / total;
  assert.ok(share > 0.58 && share < 0.75, `known share ${share.toFixed(2)}`);
});

test('sim: a child who errs often is never stuck, keeps succeeding, and still makes progress', () => {
  for (const seed of SEEDS) {
    const sim = simulate({ seed, days: 28, child: { slips: 0.45, learn: 0.3 } });
    assert.ok(sim.adults.length >= 12, `seed ${seed}: ${sim.adults.length} adults`);
    assert.ok(sim.watch.followUps <= sim.watch.questions * 0.005);
    const late = sim.watch.rounds.slice(10);
    const right = late.reduce((s, r) => s + r.summary.correct, 0) / (late.length * 14);
    assert.ok(right > 0.75, `seed ${seed}: success rate ${right.toFixed(2)}`);
  }
});

test('sim: a child who already knows everything moves on quickly, but adults still take days', () => {
  for (const seed of SEEDS) {
    const sim = simulate({ seed, days: 21, child: { knows: true } });
    assert.equal(sim.adults.length, 36, `seed ${seed}`);
    assert.equal(sim.watch.followUps, 0);
    const firstAdult = sim.watch.rounds.find((r) => r.summary.joined.length);
    assert.equal(firstAdult.day, D + 4); // chick today, +1, +3
    const done = sim.watch.rounds.find((r) => r.round.pool.length && Object.values(r.before).every((v) => RANK[v.stage] >= 2));
    assert.ok(done.day <= D + 12, 'all facts hatched within 12 days');
  }
});

test('sim: a child who skips a week keeps every penguin and comes back to review first', () => {
  for (const seed of SEEDS) {
    const sim = simulate({ seed, days: 35, skip: (d) => d >= 8 && d < 15 });
    const back = sim.watch.rounds.find((r) => r.day >= D + 15);
    const waiting = back.round.pool.filter((id) => back.before[id].due || back.before[id].hungry);
    assert.ok(waiting.length >= 5, 'reviews piled up');
    const firstNew = back.seen.findIndex((q) => q.kind === 'new');
    if (firstNew >= 0) {
      const asked = new Set(back.seen.slice(0, firstNew).map((q) => q.factId));
      assert.ok(waiting.filter((id) => !asked.has(id)).length <= 2, 'reviews come before new facts');
    }
    assert.ok(sim.adults.length >= 20, `seed ${seed}: ${sim.adults.length} adults`);
  }
});

test('sim: a counter who never gets faster never hatches a chick, however many days and right answers', () => {
  for (const seed of SEEDS) {
    const sim = simulate({ seed, days: 28, child: { learn: 0, slips: 0.08, base: 3200, step: 700 } });
    assert.equal(sim.adults.length, 0);
    assert.equal(sim.chicks.length, 0);
    assert.ok(sim.state.berries > 1000, 'but is still rewarded');
    assert.equal(sim.watch.followUps, 0);
    // Only 3 facts in play here, so the order itself must not become a chant (A B C A B C...).
    const ids = sim.watch.rounds.flatMap((r) => r.seen.map((q) => q.factId));
    const chant = ids.filter((id, i) => i >= 3 && ids[i - 3] === id).length / ids.length;
    assert.ok(chant < 0.75, `predictable ${chant.toFixed(2)}`);
  }
});

test('sim: with realistic counting speed, only facts he can reach in time are trusted', () => {
  // 2 steps take 3.1 to 3.6 seconds, 3 steps over 4: so only the ×2 facts can ever look fluent.
  const sim = simulate({ seed: 3, days: 28, child: { learn: 0, slips: 0, base: 1700, step: 800 }, tables: [2, 8] });
  assert.ok(sim.adults.length > 0);
  sim.adults.concat(sim.chicks).forEach((id) => assert.ok(holds(id, 2), id));
});

test('sim: practising tables one at a time leaves nobody behind (visitors and review)', () => {
  const rng = seeded(5);
  const state = E.createState();
  const watch = newWatch();
  let visitors = 0;
  for (let d = 0; d < 16; d++) {
    const r = playRound(state, { tables: [TABLES[7 - (d >> 1)]], day: D + d, rng }, reply.fluent, watch);
    visitors += r.seen.filter((q) => q.visitor).length;
  }
  assert.ok(visitors > 10);
  assert.equal(watch.followUps, 0);
});

// ------------------------------------------------------------------ round behaviour

test('a brand-new player on one table never hangs, whatever the answers', () => {
  const styles = {
    fluent: reply.fluent,
    slow: reply.slow,
    wrong: reply.wrong,
    interrupted: (q) => ({ ...reply.slow(q), interrupted: true }),
  };
  for (const t of TABLES) {
    for (const name of Object.keys(styles)) {
      for (let seed = 1; seed <= 5; seed++) {
        const state = E.createState();
        const watch = newWatch();
        const rng = seeded(seed);
        for (let r = 0; r < 4; r++) playRound(state, { tables: [t], day: D, rng }, styles[name], watch);
        assert.equal(watch.followUps, 0, `table ${t}, ${name}`);
      }
    }
  }
  // Degenerate randomness must not break it either.
  for (const rng of [() => 0, () => 0.999999, undefined]) {
    playRound(E.createState(), { tables: [7], day: D, rng }, reply.slow);
  }
});

test('order never looks like the series, for any selection of tables', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = seeded(seed);
    const tables = TABLES.filter(() => rng() < 0.35);
    const state = E.createState();
    const watch = newWatch();
    const child = makeChild(rng);
    for (let d = 0; d < 6; d++) playRound(state, { tables: tables.length ? tables : [6], day: D + d, rng }, child, watch);
    assert.ok(watch.followUps <= 1, `seed ${seed}: ${watch.followUps} steps in ${watch.questions} questions`);
  }
});

test('order has no even runs like 8×2, 8×4, 8×6 when everything is known', () => {
  let runs = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { seen } = playRound(stateWith(allKnown(() => adult())), { tables: [8], day: D + 1, rng: seeded(seed) }, reply.fluent);
    const partners = seen.map((q) => q.answer / 8);
    for (let i = 2; i < 14; i++) if (partners[i] - partners[i - 1] === partners[i - 1] - partners[i - 2]) runs++;
  }
  assert.ok(runs <= 2, `${runs} runs`);
});

test('both orientations appear', () => {
  const state = E.createState();
  const rng = seeded(4);
  const lefts = new Set();
  for (let r = 0; r < 5; r++) {
    playRound(state, { tables: [8], day: D, rng }, (q) => { if (q.factId === '2x8') lefts.add(q.left); return reply.fluent(q); });
  }
  assert.deepEqual([...lefts].sort(), [2, 8]);
});

test('new facts arrive in the taught order, skipping a neighbour of a fact still being learned', () => {
  const first = (respond) => {
    const { seen } = playRound(E.createState(), { tables: [8], day: D, rng: seeded(2) }, respond);
    return seen.filter((q) => q.kind === 'new').map((q) => q.answer / 8);
  };
  // 8×3 is next in line after 8×2 and 8×5, but it would sit right beside 8×2 (16, 24).
  assert.deepEqual(first(reply.slow), [2, 5, 9]);
  // Once 8×2 is a chick, 8×3 is welcome. It is never skipped in favour of a hard one like 8×7.
  for (let seed = 1; seed <= 20; seed++) {
    const order = playRound(E.createState(), { tables: [8], day: D, rng: seeded(seed) }, reply.fluent).seen
      .filter((q) => q.kind === 'new').map((q) => q.answer / 8);
    assert.deepEqual(order.slice(0, 4), [2, 5, 9, 3]);
  }
});

test('after a wrong answer the fact returns about 2 and then about 5 questions later', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let missedAt = -1;
    const { seen } = playRound(stateWith(allKnown(() => adult())), { tables: [6, 8], day: D + 1, rng: seeded(seed) }, (q) => {
      if (q.index === 2) { missedAt = 2; return reply.wrong(q); }
      return reply.fluent(q);
    });
    const id = seen[missedAt].factId;
    const at = seen.filter((q) => q.factId === id && q.index >= missedAt).map((q) => q.index);
    assert.ok(at[1] - at[0] >= 2 && at[1] - at[0] <= 3, `first gap ${at[1] - at[0]}`);
    assert.ok(at[2] - at[1] >= 4 && at[2] - at[1] <= 7, `second gap ${at[2] - at[1]}`);
  }
});

test('after a slow answer the fact returns about 3 and then about 6 questions later', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { seen } = playRound(stateWith(allKnown(() => adult())), { tables: [6, 8], day: D + 1, rng: seeded(seed) },
      (q) => (q.index === 1 ? reply.slow(q) : reply.fluent(q)));
    const at = seen.filter((q) => q.factId === seen[1].factId && q.index >= 1).map((q) => q.index);
    assert.ok(at[1] - at[0] >= 3 && at[1] - at[0] <= 5, `first gap ${at[1] - at[0]}`);
    assert.ok(at[2] - at[1] >= 5 && at[2] - at[1] <= 8, `second gap ${at[2] - at[1]}`);
  }
});

test('hungry and due facts come first, and at most 2 visitors join', () => {
  const facts = allKnown(() => adult({ dueDay: D + 20, earnDay: D + 20 }));
  facts['6x8'] = adult({ dueDay: D, hungry: true });
  facts['3x8'] = adult({ dueDay: D });
  ['5x5', '5x7', '7x7', '3x3'].forEach((id) => { facts[id] = adult({ dueDay: D - 2 }); });
  const { seen, round } = playRound(stateWith(facts), { tables: [8], day: D + 1, rng: seeded(8) }, reply.fluent);
  assert.equal(round.visitors.length, 2);
  assert.equal(seen[0].factId, '6x8');
  assert.deepEqual(new Set(seen.slice(0, 4).map((q) => q.factId)), new Set(['6x8', '3x8', ...round.visitors]));
  assert.ok(seen.slice(0, 4).every((q) => q.kind === 'review'));
});

test('switching between tables cannot pile up facts in learning', () => {
  const state = E.createState();
  const rng = seeded(9);
  const watch = newWatch();
  [[8], [6], [7], [6, 7, 8], [6, 7, 8]].forEach((tables) => playRound(state, { tables, day: D, rng }, reply.slow, watch));
  assert.ok(IDS.filter((id) => view(state, id, D).stage === 'cracked').length > 3); // over all tables
  // The "3 in play" rule itself is asserted inside playRound.
});

test('nextQuestion repeats the open question, submit ignores a double tap, finish pays once', () => {
  const state = E.createState();
  const rng = seeded(1);
  const round = E.startRound(state, { tables: [8], day: D, rng });
  assert.equal(E.submit(state, round, { answer: 1, day: D }), null);
  const q = E.nextQuestion(state, round, { day: D, rng });
  assert.deepEqual(E.nextQuestion(state, round, { day: D, rng }), q);
  assert.ok(E.submit(state, round, { ...reply.fluent(q), day: D }).correct);
  assert.equal(E.submit(state, round, { ...reply.fluent(q), day: D }), null);
  assert.equal(state.berries, 3);

  const early = E.finishRound(state, round, { day: D }); // left in the middle
  assert.equal(early.bonus, 0);
  assert.equal(state.roundsPlayed, 0);
  assert.equal(E.nextQuestion(state, round, { day: D, rng }), null);
  assert.equal(view(state, q.factId, D).seen, 1); // what was learned stays

  const { round: full, summary } = playRound(state, { tables: [8], day: D, rng }, reply.fluent);
  const berries = state.berries;
  assert.deepEqual(E.finishRound(state, full, { day: D }), summary);
  assert.equal(state.berries, berries);
  assert.equal(state.roundsPlayed, 1);
});

test('startRound survives a missing or silly table selection and does not touch the state', () => {
  for (const tables of [undefined, [], [1, 99, 'x', null], [8, 8]]) {
    const state = E.createState();
    const copy = JSON.stringify(state);
    const round = E.startRound(state, { tables, day: D, rng: seeded(1) });
    assert.equal(JSON.stringify(state), copy);
    assert.equal(round.pool.length, 8);
    JSON.parse(JSON.stringify(round));
  }
});

// ------------------------------------------------------------------ grading

test('grading: correct but slow is not known', () => {
  const grade = (pace, input) => {
    const state = E.createState();
    if (pace) state.settings.pace = pace;
    const round = E.startRound(state, { tables: [8], day: D, rng: seeded(1) });
    const q = E.nextQuestion(state, round, { day: D, rng: seeded(1) });
    return E.submit(state, round, { answer: q.answer, day: D, ...input }).grade;
  };
  assert.equal(grade(null, { firstKeyMs: 4000, totalMs: 8000 }), 'fluent');
  assert.equal(grade(null, { firstKeyMs: 4001, totalMs: 4500 }), 'slow');
  assert.equal(grade(null, { firstKeyMs: 1000, totalMs: 5001 }), 'slow'); // typed one digit, then counted
  assert.equal(grade('relaxed', { firstKeyMs: 6000, totalMs: 7000 }), 'fluent');
  assert.equal(grade('quick', { firstKeyMs: 3001, totalMs: 4000 }), 'slow');
  assert.equal(grade('nonsense', { firstKeyMs: 4000, totalMs: 5000 }), 'fluent');
  assert.equal(grade(null, {}), 'slow');
  assert.equal(grade(null, { firstKeyMs: null, totalMs: NaN }), 'slow');
  assert.equal(grade(null, { ...FAST, interrupted: true }), 'slow');
  for (const answer of [0, null, undefined, '', 'abc', NaN]) assert.equal(grade(null, { ...FAST, answer }), 'wrong');
});

test('answers may arrive as text from the keypad', () => {
  const state = E.createState();
  const round = E.startRound(state, { tables: [8], day: D, rng: seeded(1) });
  const q = E.nextQuestion(state, round, { day: D, rng: seeded(1) });
  assert.equal(E.submit(state, round, { answer: String(q.answer), ...FAST, day: D }).grade, 'fluent');
});

test('the explanation opens by itself only after a mistake, and only on facts he already recalls', () => {
  const known = () => stateWith({ '5x8': chick() });
  assert.equal(ask(E.createState(), '6x8', D, 'wrong').showHint, false, '5×8 is not known yet');
  assert.equal(ask(known(), '6x8', D, 'wrong').showHint, true);
  assert.equal(ask(known(), '6x8', D, 'slow').showHint, false, 'a right answer is never interrupted');
  assert.equal(ask(known(), '6x8', D, 'fluent').showHint, false);
  assert.equal(ask(stateWith({ '5x8': chick({ hungry: true }) }), '6x8', D, 'wrong').showHint, false, 'a forgotten anchor is no anchor');
  const off = known();
  off.settings.hints = false;
  assert.equal(ask(off, '6x8', D, 'wrong').showHint, false, 'switched off by the parent');
  assert.equal(E.migrate(JSON.parse(JSON.stringify(off))).settings.hints, false, 'and it stays off');
});

test('each explanation knows which facts it leans on', () => {
  const need = (l, r) => E.FACTS.map((f) => f.id).filter((id) => {
    const all = Object.fromEntries(E.FACTS.map((f) => [f.id, chick()]));
    delete all[id];
    return !E.hintReady(stateWith(all), l, r);
  });
  assert.deepEqual(need(6, 8), ['5x8']);
  assert.deepEqual(need(8, 6), ['5x8']);
  assert.deepEqual(need(7, 8), ['2x8', '5x8']);
  assert.deepEqual(need(8, 8), ['4x8']);
  assert.deepEqual(need(4, 7), ['2x7']);
  assert.deepEqual(need(9, 7), []);
  assert.deepEqual(need(5, 5), []);
  // and the steps really do use those facts, for all 36
  E.FACTS.forEach((f) => {
    const used = E.hint(f.a, f.b).steps.map((s) => /^(\d+) × (\d+)$/.exec(s.expr)).filter((m) => m && m[1] !== '10')
      .map((m) => [Number(m[1]), Number(m[2])].sort((x, y) => x - y).join('x'));
    assert.deepEqual(need(f.a, f.b).sort(), [...new Set(used)].sort(), f.id);
  });
});

// ------------------------------------------------------------------ memory over days

test('hatching needs 2 fluent answers in a row on the same day', () => {
  const s = E.createState();
  assert.equal(ask(s, '6x8', D, 'fluent').stageAfter, 'cracked');
  assert.equal(ask(s, '6x8', D, 'slow').stageAfter, 'cracked');
  assert.equal(ask(s, '6x8', D, 'fluent').stageAfter, 'cracked');
  assert.equal(ask(s, '6x8', D + 1, 'fluent').stageAfter, 'cracked'); // new day, new pair
  const hatch = ask(s, '6x8', D + 1, 'fluent');
  assert.deepEqual([hatch.stageBefore, hatch.stageAfter, hatch.hatched, hatch.joined], ['cracked', 'chick', true, false]);
  assert.equal(view(s, '6x8', D + 1).credits, 1);
  assert.equal(view(s, '6x8', D + 1).due, false);
  assert.equal(view(s, '6x8', D + 2).due, true);
});

test('credits need a due day, and the gaps are 1, 3, 7, 14, 30, 30', () => {
  const s = E.createState();
  ask(s, '6x8', D, 'fluent');
  ask(s, '6x8', D, 'fluent');
  let day = D;
  [1, 3, 7, 14, 30, 30].forEach((gap, k) => {
    assert.equal(view(s, '6x8', day + gap - 1).due, false);
    if (gap > 1) {
      ask(s, '6x8', day + gap - 1, 'fluent'); // early practice is welcome but earns no credit
      assert.equal(view(s, '6x8', day).credits, k + 1);
    }
    day += gap;
    assert.equal(view(s, '6x8', day).due, true);
    const r = ask(s, '6x8', day, 'fluent');
    assert.equal(view(s, '6x8', day).credits, k + 2);
    assert.equal(r.joined, k === 1); // the third credit
    ask(s, '6x8', day, 'fluent');
    assert.equal(view(s, '6x8', day).credits, k + 2); // one credit a day
  });
});

test('slow on a due day: no credit, due again tomorrow, nothing lost', () => {
  const s = stateWith({ '6x8': chick({ credits: 2 }) });
  ask(s, '6x8', D + 1, 'slow');
  ask(s, '6x8', D + 1, 'fluent'); // second answer of the day does not earn it back
  const v = view(s, '6x8', D + 1);
  assert.deepEqual([v.stage, v.credits, v.hungry, v.due], ['chick', 2, false, false]);
  assert.equal(view(s, '6x8', D + 2).due, true);
  assert.equal(ask(s, '6x8', D + 2, 'fluent').joined, true);
});

test('wrong on a due day: one credit less, hungry, due tomorrow, same stage', () => {
  const s = stateWith({ '6x8': adult({ dueDay: D + 1, earnDay: D + 1 }) });
  const r = ask(s, '6x8', D + 1, 'wrong');
  assert.equal(r.stageAfter, 'adult');
  ask(s, '6x8', D + 1, 'wrong');
  let v = view(s, '6x8', D + 1);
  assert.deepEqual([v.credits, v.hungry], [2, true]); // the second slip that day does not cost another
  ask(s, '6x8', D + 1, 'fluent');
  assert.equal(view(s, '6x8', D + 1).hungry, true);
  ask(s, '6x8', D + 1, 'fluent');
  v = view(s, '6x8', D + 1);
  assert.deepEqual([v.credits, v.hungry, v.due], [2, false, false]);
  const back = ask(s, '6x8', D + 2, 'fluent');
  assert.equal(back.joined, false); // it already lives in the colony
  assert.equal(view(s, '6x8', D + 2).credits, 3);

  const low = stateWith({ '6x8': chick({ credits: 0 }) });
  ask(low, '6x8', D + 1, 'wrong');
  assert.equal(view(low, '6x8', D + 1).credits, 0);
});

test('forgetting shown on a day that was not due also brings the fact back tomorrow', () => {
  const s = stateWith({ '6x8': adult({ credits: 4, dueDay: D + 14, earnDay: D + 14 }) });
  ask(s, '6x8', D + 3, 'slow');
  assert.equal(view(s, '6x8', D + 4).due, true);
  ask(s, '6x8', D + 4, 'fluent'); // fine again: back to the plan, but a slow answer is no shortcut to a credit
  assert.equal(view(s, '6x8', D + 4).credits, 4);
  assert.equal(view(s, '6x8', D + 13).due, false);
  assert.equal(view(s, '6x8', D + 14).due, true);
});

test('an interrupted correct answer never counts against him', () => {
  const s = stateWith({ '6x8': chick({ credits: 2, streak: 1, dayStreak: 0 }) });
  const before = JSON.stringify([s.facts['6x8'].credits, s.facts['6x8'].dueDay, s.facts['6x8'].streak]);
  const r = ask(s, '6x8', D + 1, 'slow', { interrupted: true });
  assert.deepEqual([r.correct, r.grade, r.berries, r.showHint], [true, 'slow', 2, false]);
  assert.equal(JSON.stringify([s.facts['6x8'].credits, s.facts['6x8'].dueDay, s.facts['6x8'].streak]), before);
  assert.equal(view(s, '6x8', D + 1).due, true);
  assert.equal(ask(s, '6x8', D + 1, 'fluent').joined, true); // today's chance is still open
});

test('a tablet clock that jumped to the future and back does not freeze a fact', () => {
  const s = stateWith({ '6x8': adult({ dueDay: D + 4000, earnDay: D + 4000, testedDay: D + 3993 }) });
  assert.equal(view(s, '6x8', D).due, true);
  ask(s, '6x8', D, 'fluent');
  assert.equal(view(s, '6x8', D).credits, 4);
  assert.equal(view(s, '6x8', D + 1).due, false);
});

// ------------------------------------------------------------------ hints

test('all 36 hints are right, start from an anchor, and end at the product', () => {
  const math = { '×': (x, y) => x * y, '+': (x, y) => x + y, '−': (x, y) => x - y, '÷': (x, y) => x / y };
  E.FACTS.forEach((f) => {
    [[f.a, f.b], [f.b, f.a]].forEach(([l, r]) => {
      const h = E.hint(l, r);
      const results = [];
      h.steps.forEach((s) => {
        const m = /^(\d+) ([×+−÷]) (\d+)$/.exec(s.expr);
        assert.ok(m, s.expr);
        assert.equal(math[m[2]](+m[1], +m[3]), s.result, s.expr);
        results.push(s.result);
      });
      assert.equal(results.at(-1), f.product, f.id);
      assert.deepEqual(E.hint(r, l), h);
      assert.ok(/[א-ת]/.test(h.text));
      assert.ok(!/[–—×÷+]/.test(h.text), 'expressions belong in steps, words in text');
      if (f.a > 2) assert.notEqual(h.steps[0].result, f.product, 'a hint must not just state the answer');
    });
  });
});

test('hints follow the agreed rules', () => {
  const steps = (l, r) => E.hint(l, r).steps.map((s) => `${s.expr}=${s.result}`).join(' | ');
  assert.equal(steps(8, 2), '8 + 8=16');
  assert.equal(steps(5, 9), '10 × 9=90 | 90 ÷ 2=45');
  assert.equal(steps(9, 8), '10 × 8=80 | 80 − 8=72');
  assert.equal(steps(4, 8), '2 × 8=16 | 16 + 16=32');
  assert.equal(steps(3, 8), '2 × 8=16 | 16 + 8=24');
  assert.equal(steps(8, 6), '5 × 8=40 | 40 + 8=48');
  assert.equal(steps(7, 8), '5 × 8=40 | 2 × 8=16 | 40 + 16=56');
  assert.equal(steps(8, 8), '4 × 8=32 | 32 + 32=64');
});

// ------------------------------------------------------------------ state, recommendations, shop

test('36 facts', () => {
  assert.equal(E.FACTS.length, 36);
  assert.equal(new Set(IDS).size, 36);
  assert.deepEqual(E.FACTS[0], { id: '2x2', a: 2, b: 2, product: 4 });
  assert.equal(E.ROUND_LENGTH, 14);
});

test('migrate keeps a good state exactly', () => {
  const sim = simulate({ seed: 7, days: 12 });
  sim.state.berries = 200;
  E.buy(sim.state, 'crown');
  E.dress(sim.state, '2x8', 'crown');
  sim.state.settings.introSeen = true;
  const raw = JSON.parse(JSON.stringify(sim.state));
  assert.deepEqual(E.migrate(raw), sim.state);
});

test('a save written by a newer game keeps the parts this game does not know', () => {
  const raw = JSON.parse(JSON.stringify(simulate({ seed: 5, days: 4 }).state));
  raw.lands = { citrus: { facts: { '48/8': { stage: 'adult' } }, fruit: 120 } };
  raw.version = 2;
  raw.owned = ['hat-red', 'straw-hat', '<b>', 7, null];
  const s = E.migrate(JSON.parse(JSON.stringify(raw)));
  assert.deepEqual(s.lands, raw.lands);
  assert.deepEqual(s.owned, ['hat-red', 'straw-hat']);
  assert.deepEqual(Object.keys(s.facts).sort(), Object.keys(raw.facts).sort());
  const rng = seeded(4);
  const round = E.startRound(s, { tables: [8], day: D + 9, rng });
  for (let q; (q = E.nextQuestion(s, round, { day: D + 9, rng })); ) E.submit(s, round, { ...reply.fluent(q), day: D + 9 });
  E.finishRound(s, round, { day: D + 9 });
  assert.deepEqual(E.migrate(JSON.parse(JSON.stringify(s))).lands, raw.lands, 'still there after playing and saving');

  // an old copy left open: its memory predates the new land, the stored save does not
  const open = E.createState();
  E.keepUnknown(open, { berries: 999, lands: { citrus: 1 }, facts: { '6x8': 1 } });
  assert.deepEqual(open.lands, { citrus: 1 });
  assert.equal(open.berries, 0);
  assert.deepEqual(open.facts, {});
  [null, undefined, 3, 'x', []].forEach((junk) => assert.deepEqual(E.keepUnknown(E.createState(), junk), E.createState()));
});

test('migrate survives garbage', () => {
  const bomb = {};
  Object.defineProperty(bomb, 'facts', { enumerable: true, get() { throw new Error('boom'); } });
  const garbage = [
    null, undefined, 42, NaN, '', 'hello', true, [], [1, 2], {}, () => 1, bomb,
    { facts: null }, { facts: [] }, { facts: 'x' }, { facts: { '6x8': null, '8x6': adult(), '1x1': adult() } },
    { facts: { '6x8': { stage: 'dragon' } } }, { facts: { '6x8': { stage: 'adult' } } },
    { facts: { '6x8': { stage: 'chick', credits: -5, dueDay: 'soon', seen: 1e999, ms: [null, 'a', -1] } } },
    { berries: -10, owned: 'crown', wear: [], settings: 7, lastTables: { 0: 8 }, history: {}, roundsPlayed: 'many' },
    { berries: '99', owned: ['crown', 'crown', 'castle', null], wear: { '6x8': 'crown' }, lastTables: [8, 8, 0, 11, '7'] },
    { settings: { pace: 'constructor', sound: 'yes' }, history: [null, 3, { day: 'x' }, { day: 5, asked: 2, correct: 9, fluent: 99 }] },
    JSON.parse('{"__proto__":{"berries":5},"settings":{"__proto__":{"pace":"quick"}},"facts":{"__proto__":{"stage":"adult"}}}'),
  ];
  garbage.forEach((raw, i) => {
    const s = E.migrate(raw);
    assert.ok(['relaxed', 'regular', 'quick'].includes(s.settings.pace), `case ${i}`);
    assert.equal(typeof s.settings.sound, 'boolean');
    assert.ok(Number.isInteger(s.berries) && s.berries >= 0);
    assert.ok(E.recommend(s, D).tables.length >= 1);
    TABLES.forEach((t) => assert.ok(Number.isFinite(E.tableProgress(s, t, D).percent)));
    assert.deepEqual(E.migrate(JSON.parse(JSON.stringify(s))), s);
    playRound(s, { tables: [8], day: D, rng: seeded(i + 1) }, reply.fluent, Object.assign(newWatch(), {
      fluentDays: { '6x8': new Set([1, 2]) }, // the garbage cases may start with credits already earned
    }));
  });
  assert.deepEqual(E.migrate(null), E.createState());
  assert.equal({}.berries, undefined);
});

test('migrate survives random damage to a real save', () => {
  const good = JSON.stringify(simulate({ seed: 11, days: 9 }).state);
  const rng = seeded(77);
  const junk = [null, -1, 1e12, 0.5, 'x', '', [], {}, true, [null], { day: 1 }];
  for (let i = 0; i < 300; i++) {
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
      else node[key] = junk[Math.floor(rng() * junk.length)];
    }
    const state = E.migrate(raw);
    const round = E.startRound(state, { tables: E.recommend(state, D + 9).tables, day: D + 9, rng });
    let n = 0;
    let q;
    while ((q = E.nextQuestion(state, round, { day: D + 9, rng }))) {
      E.submit(state, round, { ...reply.fluent(q), day: D + 9 });
      n++;
    }
    assert.equal(n, 14);
    E.finishRound(state, round, { day: D + 9 });
    assert.ok(Number.isFinite(state.berries));
  }
});

test('views: factView and tableProgress', () => {
  const s = stateWith({ '6x8': adult({ dueDay: D, hungry: true }), '2x8': chick({ dueDay: D + 5 }), '5x8': { stage: 'cracked', seen: 2 } });
  assert.deepEqual(view(s, '6x8', D), {
    id: '6x8', a: 6, b: 8, product: 48, stage: 'adult', hungry: true, due: true, credits: 3, seen: 5, avgMs: null,
  });
  assert.equal(view(s, '3x3', D).stage, 'egg');
  assert.equal(view(s, '3x3', D).due, false);
  assert.equal(E.factView(s, 'nope', D), null);
  assert.deepEqual(E.tableProgress(s, 8, D), { table: 8, eggs: 5, cracked: 1, chicks: 1, adults: 1, hungry: 1, due: 1, percent: 23 });
  assert.equal(E.tableProgress(E.createState(), 8, D).percent, 0);
  assert.equal(E.tableProgress(stateWith(allKnown(() => adult())), 8, D).percent, 100);
  ask(s, '6x8', D, 'fluent', { firstKeyMs: 2000, totalMs: 3000 });
  ask(s, '6x8', D, 'fluent', { firstKeyMs: 3000, totalMs: 4000 });
  ask(s, '6x8', D, 'slow', { firstKeyMs: 50000, totalMs: 51000, interrupted: true });
  assert.equal(view(s, '6x8', D).avgMs, 2500);
});

test('recommend: start, continue, add, review', () => {
  assert.deepEqual(E.recommend(E.createState(), D), { tables: [2], reason: 'start', add: null });

  const of8 = IDS.filter((id) => holds(id, 8));
  const known = (n, last) => Object.assign(
    stateWith(Object.fromEntries(of8.slice(0, n).map((id) => [id, chick({ dueDay: D + 3, earnDay: D + 3 })]))), { lastTables: last });
  assert.deepEqual(E.recommend(known(5, [8]), D), { tables: [8], reason: 'continue', add: null });
  assert.deepEqual(E.recommend(known(6, [8]), D), { tables: [8, 2], reason: 'add', add: 2 });

  // A pile of waiting penguins in tables he is not practising: go feed them.
  const away = Object.assign(stateWith(Object.fromEntries(of8.map((id) => [id, adult({ dueDay: D - 3 })]))), { lastTables: [7] });
  const r = E.recommend(away, D);
  assert.equal(r.reason, 'review');
  assert.ok(r.tables.includes(8));

  const all = Object.assign(stateWith(allKnown(() => adult())), { lastTables: [8] });
  const end = E.recommend(all, D);
  assert.equal(end.reason, 'review');
  assert.equal(end.tables.length, 3); // stays mixed
});

test('finishing the last fact of a table reports it once', () => {
  const facts = Object.fromEntries(IDS.filter((id) => holds(id, 8)).map((id) => [id, adult()]));
  facts['8x8'] = chick({ credits: 2, dueDay: D + 1, earnDay: D + 1 });
  const s = stateWith(facts);
  const watch = Object.assign(newWatch(), { fluentDays: { '8x8': new Set([1, 2]) } });
  const first = playRound(s, { tables: [8], day: D + 1, rng: seeded(1) }, reply.fluent, watch);
  assert.deepEqual(first.summary.joined, ['8x8']);
  assert.deepEqual(first.summary.tablesCompleted, [8]);
  assert.deepEqual(playRound(s, { tables: [8], day: D + 1, rng: seeded(2) }, reply.fluent, watch).summary.tablesCompleted, []);
});

test('history adds up per day and keeps 60 days', () => {
  const state = E.createState();
  const rng = seeded(1);
  const watch = newWatch();
  for (let d = 0; d < 65; d++) playRound(state, { tables: [2, 5], day: D + d, rng }, reply.fluent, watch);
  playRound(state, { tables: [2, 5], day: D + 64, rng }, reply.wrong, watch);
  assert.equal(state.history.length, 60);
  assert.deepEqual(state.history.at(-1), { day: D + 64, asked: 28, correct: 14, fluent: 14 });
  assert.equal(state.history[0].day, D + 5);
  assert.deepEqual(state.lastTables, [2, 5]);
});

test('shop', () => {
  const prices = Object.fromEntries(E.SHOP.map((s) => [s.id, s.kind + s.price]));
  assert.deepEqual(prices, {
    'hat-red': 'wear20', 'scarf-blue': 'wear40', bow: 'wear70', earmuffs: 'wear120', glasses: 'wear180', crown: 'wear700',
    bush: 'decor30', snowman: 'decor90', lights: 'decor150', sled: 'decor240', igloo: 'decor350', slide: 'decor500',
  });
  E.SHOP.forEach((s) => assert.match(s.name, /^[א-ת ]+$/));

  const s = stateWith({ '6x8': chick(), '2x8': adult(), '5x8': { stage: 'cracked', seen: 1 } });
  assert.deepEqual(E.buy(s, 'castle'), { ok: false, reason: 'unknown' });
  assert.deepEqual(E.buy(s, 'hat-red'), { ok: false, reason: 'poor' });
  s.berries = 55;
  assert.deepEqual(E.buy(s, 'hat-red'), { ok: true });
  assert.deepEqual(E.buy(s, 'hat-red'), { ok: false, reason: 'owned' });
  assert.deepEqual(E.buy(s, 'bush'), { ok: true });
  assert.equal(s.berries, 5);

  assert.equal(E.dress(s, '6x8', 'hat-red'), true);
  assert.equal(E.dress(s, '2x8', 'hat-red'), true); // buying unlocks it for everyone
  assert.equal(E.dress(s, '6x8', 'crown'), false);
  assert.equal(E.dress(s, '6x8', 'bush'), false);
  assert.equal(E.dress(s, '5x8', 'hat-red'), false);
  assert.equal(E.dress(s, 'nope', 'hat-red'), false);
  assert.deepEqual(s.wear, { '6x8': 'hat-red', '2x8': 'hat-red' });
  assert.equal(E.dress(s, '6x8', null), true);
  assert.deepEqual(s.wear, { '2x8': 'hat-red' });
});

test('dayOf counts local calendar days, also across DST changes', () => {
  let previous = null;
  for (let i = 0; i < 800; i++) {
    const day = E.dayOf(new Date(2026, 0, 1 + i, 12));
    assert.equal(E.dayOf(new Date(2026, 0, 1 + i, 0, 5)), day);
    assert.equal(E.dayOf(new Date(2026, 0, 1 + i, 23, 55)), day);
    if (previous !== null) assert.equal(day, previous + 1);
    previous = day;
  }
});

test('loads as a classic browser script and uses no clock or randomness of its own', () => {
  const browser = {};
  browser.self = browser;
  browser.window = browser;
  vm.createContext(browser);
  vm.runInContext('Math.random = Date.now = () => { throw new Error("impure"); };', browser);
  vm.runInContext(fs.readFileSync(ENGINE_FILE, 'utf8'), browser);
  assert.deepEqual(Object.keys(browser.PenguinEngine), Object.keys(E));
  const B = browser.PenguinEngine;
  const state = B.createState();
  const rng = seeded(1);
  const round = B.startRound(state, { tables: [8], day: D, rng });
  let q;
  while ((q = B.nextQuestion(state, round, { day: D, rng }))) B.submit(state, round, { ...reply.slow(q), day: D, now: 1 });
  assert.equal(B.finishRound(state, round, { day: D, now: 1 }).total, 14);
});
