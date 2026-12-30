'use strict';
// The cats' orchard against the version children had before there were three digits (commit 841010b), read from git:
// two digits must be exactly as they were, and saves must pass between the two versions without harm.

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const {
  E, SMALL, BIG, D, seeded, copy, playRound, sometimes, simulate, KIDS, visit,
} = require('./orchard.test.js');
const { shapes, finger, CELLS } = require('./orchard-marks.test.js');

const LIVE = (() => {
  try {
    const source = execFileSync('git', ['show', '841010b:js/orchard-engine.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const box = { exports: {} };
    new Function('module', source)(box);
    return box.exports;
  } catch (e) {
    return null; // a copy of the project without its history
  }
})();
const only = LIVE ? {} : { skip: 'commit 841010b is not here' };

/** The same thing without what is new. */
const without = (x, ...keys) => {
  if (x === null || x === undefined) return x;
  const rest = { ...x };
  keys.forEach((k) => delete rest[k]);
  return rest;
};
const oldQuestion = (q) => without(q, 'size', 'marks');
const oldAnswer = (r) => without(r, 'place', 'wrongCells', 'wrongMarks', 'columns', 'missing', 'extraMarks');
const oldState = (s) => ({ ...without(s, 'big', 'bigOpened', 'bigNews'), recent: s.recent.slice(-60) });
const same = (now, was, what) => { if (JSON.stringify(now) !== JSON.stringify(was)) assert.deepEqual(now, was, what); };

/** Both versions play the same day side by side, with the same luck and the same child. */
function playBoth(now, was, { day, seed, wild, withRng = true }) {
  const [r1, r2] = [seeded(seed), seeded(seed)];
  const child = seeded(seed + 7);
  const opts = (rng) => (withRng ? { day, rng } : { day });
  const [a, b] = [E.startRound(now, opts(r1)), LIVE.startRound(was, opts(r2))];
  for (let n = 0; ; n++) {
    assert.ok(n < 400);
    const [p, q] = [E.nextQuestion(now, a, opts(r1)), LIVE.nextQuestion(was, b, opts(r2))];
    same(oldQuestion(p), q, 'question');
    if (!q) break;
    let input = { digits: q.result, carry: q.carry };
    if (child() < wild) {
      const near = child() < 0.5;
      input = { digits: q.result.map((d) => (near && child() < 0.6 ? d : Math.floor(child() * 10))), carry: child() < 0.5 };
    }
    // The new version may be told about the 1 in either way.
    const x = E.check(now, a, { ...(child() < 0.5 ? input : { digits: input.digits, marks: [input.carry] }), day });
    const y = LIVE.check(was, b, { ...input, day });
    same(oldAnswer(x), y, 'answer');
    same(oldState(now), was, 'save');
  }
  same(E.finishRound(now, a, { day }), LIVE.finishRound(was, b, { day }), 'end of round');
  same(oldState(now), was, 'save');
  assert.equal(r1(), r2(), 'the same amount of luck was used');
  same(SMALL.map((id) => without(E.catView(now, id, day), 'size', 'marks')), SMALL.map((id) => LIVE.catView(was, id, day)), 'cats');
  if (!E.bigIsOpen(now)) same(without(E.progress(now, day), 'total'), LIVE.progress(was, day), 'progress');
  same(E.insight(now), LIVE.insight(was), 'insight');
}

test('two digits: with the big ones closed, the same seeds give the same rounds, answers and saves', only, (t) => {
  let rounds = 0;
  for (let seed = 1; seed <= 220; seed++) {
    const rng = seeded(seed);
    let was = LIVE.createState();
    if (seed % 3 === 0) { // not only from the beginning
      was = LIVE.migrate({
        roundsPlayed: Math.floor(rng() * 4),
        cats: Object.fromEntries(SMALL.filter(() => rng() < 0.6).map((id) => [id, {
          seen: 1 + Math.floor(rng() * 9), credits: Math.floor(rng() * 7), waiting: rng() < 0.3, turn: Math.floor(rng() * 50),
          dueDay: rng() < 0.2 ? null : D - 30 + Math.floor(rng() * 60), earnDay: rng() < 0.2 ? null : D - 30 + Math.floor(rng() * 60),
        }])),
      });
    }
    let now = E.migrate(copy(was));
    now.big = 'off';
    let day = D;
    for (let r = 0; r < 14; r++) {
      if (seed % 5 === 0) now.carries = was.carries = r % 4 !== 3;
      playBoth(now, was, { day, seed: seed * 100 + r, wild: [0, 0.2, 0.5][seed % 3], withRng: seed % 7 !== 0 });
      rounds++;
      if (rng() < 0.6) day += rng() < 0.1 ? -Math.floor(rng() * 9) : Math.floor(rng() * 4); // sometimes the clock goes back
      if (rng() < 0.3) [now, was] = [E.migrate(copy(now)), LIVE.migrate(copy(was))];
    }
  }
  t.diagnostic(`${rounds} rounds side by side, no difference`);
});

test('two digits: also with "when ready", until the day they open', only, (t) => {
  let rounds = 0;
  let opened = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const was = LIVE.createState();
    const now = E.createState();
    for (let r = 0; r < 20 && !E.bigIsOpen(now); r++) {
      if (r) playBoth(now, was, { day: D + (r >> 1), seed: seed * 100 + r, wild: 0.3 });
      rounds++;
    }
    if (E.bigIsOpen(now)) opened++;
  }
  assert.ok(opened > 50);
  t.diagnostic(`${rounds} rounds, ${opened} of 100 children got to the big ones`);
});

test('two digits: every exercise with every answer gives what it gave', only, (t) => {
  const start = (engine) => { const s = engine.createState(); const r = engine.startRound(s, { day: D, rng: seeded(1) }); engine.nextQuestion(s, r, { day: D, rng: seeded(1) }); return [s, r]; };
  const [s1, r1] = start(E);
  const [s2, r2] = start(LIVE);
  const numbers = Array.from({ length: 99 }, (_, i) => i + 1).filter((n) => n % 10 && n !== 11);
  const parts = (n) => [n % 10, n > 9 ? Math.floor(n / 10) : null];
  let n = 0;
  for (const a of numbers) {
    for (const b of numbers) {
      if (a === b || a + b > 99 || (a < 10 && b < 10)) continue;
      const q = { catId: 'c05', a, b, sum: a + b, top: parts(a), bottom: parts(b), result: parts(a + b), carry: (a % 10) + (b % 10) >= 10 };
      const q3 = { ...q, size: 2, marks: [q.carry] };
      for (let typed = 0; typed < 100; typed++) {
        const digits = [typed % 10, Math.floor(typed / 10)];
        if (digits[0] === q.result[0] && digits[1] === q.result[1]) continue;
        for (const carry of [false, true]) {
          r1.current = q3;
          r2.current = q;
          r1.open = { tries: n % 4, reminded: false, slip: null };
          r2.open = { tries: n % 4, reminded: false, slip: null };
          const x = E.check(s1, r1, { digits, marks: [carry], day: D });
          const y = LIVE.check(s2, r2, { digits, carry, day: D });
          if (x.slip !== y.slip || x.status !== y.status || x.tries !== y.tries || x.show !== y.show || x.wrong.join() !== y.wrong.join() ||
            x.ones.x !== y.ones.x || x.ones.y !== y.ones.y || x.ones.sum !== y.ones.sum || x.tens.x !== y.tens.x || x.tens.y !== y.tens.y || x.tens.sum !== y.tens.sum) {
            assert.fail(`${a} + ${b}, typed ${typed}, 1: ${carry}: ${JSON.stringify(x)}, was ${JSON.stringify(y)}`);
          }
          // and the new names say the same thing
          if (x.wrongCells.map((i) => ['ones', 'tens'][i]).concat(x.wrongMarks.map(() => 'carry')).join() !== y.wrong.join()) assert.fail('new names');
          n++;
        }
      }
    }
  }
  t.diagnostic(`${n} answers compared`);
});

test('cats, shop and reading a 1 are what they were', only, (t) => {
  assert.deepEqual(E.CATS.slice(0, 20).map((c) => without(c, 'size', 'marks')), LIVE.CATS.map((c) => ({ ...c })));
  assert.deepEqual(E.SHOP, LIVE.SHOP);
  const rng = seeded(8);
  const seen = {};
  for (const group of ['ones', 'others']) {
    for (const name of Object.keys(shapes(rng)[group])) {
      for (let i = 0; i < 60; i++) {
        const box = { x: 10, y: 20, w: CELLS[i % 5], h: CELLS[i % 5] };
        const strokes = finger(shapes(rng)[group][name](), { height: box.h * (0.1 + rng()), cx: box.x + box.w * (2 * rng() - 0.5), cy: box.y + box.h * rng(), rng });
        const was = LIVE.readStroke(strokes, box);
        assert.equal(E.readStroke(strokes, box), was, name);
        seen[was] = (seen[was] || 0) + 1;
      }
    }
  }
  t.diagnostic(`marks read the same: ${JSON.stringify(seen)}`);
});

test('a save of the live version opens here without any loss', only, (t) => {
  let ready = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const rng = seeded(seed);
    let was = LIVE.createState();
    for (let r = 0; r < seed; r++) {
      const round = LIVE.startRound(was, { day: D + (r >> 1), rng });
      for (let q; (q = LIVE.nextQuestion(was, round, { day: D + (r >> 1), rng })); ) {
        if (rng() < 0.2) LIVE.check(was, round, { digits: [q.result[0], 0], carry: true, day: D });
        LIVE.check(was, round, { digits: q.result, carry: q.carry, day: D + (r >> 1) });
      }
      LIVE.finishRound(was, round);
    }
    was.oranges += 100;
    LIVE.buy(was, 'straw-hat');
    LIVE.dress(was, 'c01', 'straw-hat');
    was.introSeen = true;
    const now = E.migrate(copy(was));
    assert.deepEqual(without(now, 'big', 'bigOpened', 'bigNews'), was);
    assert.equal(now.big, 'auto');
    // A child who was ready already finds them open, and is told.
    assert.equal(now.bigNews, E.bigIsOpen(now) ? true : null);
    assert.equal(now.bigOpened, E.bigIsOpen(now));
    if (now.bigOpened) ready++;
  }
  t.diagnostic(`${ready} of 60 children were ready and find the big ones open at once`);
  assert.ok(ready > 10 && ready < 60);
});

test('a save of this version, opened and saved by the live one, comes back unharmed', only, () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { state } = simulate({ ...KIDS['weak at adding to 20, 1 a day'], days: 30, seed, big: 'on' });
    for (let i = 0; i < 30; i++) visit(state, i % 2 ? 'c31' : 'c06', D + 30, i % 3 ? 'solo' : 'helped');
    state.oranges = 900;
    E.buy(state, 'shades');
    E.buy(state, 'straw-hat');
    E.dress(state, 'c23', 'shades');
    E.dress(state, 'c05', 'straw-hat');
    if (seed % 2) state.bigNews = false;
    assert.equal(state.recent.length, 120);
    assert.ok(state.recent.some((e) => e.slip === 'hundreds') || seed > 1);
    assert.ok(BIG.some((id) => state.cats[id]));

    // Only opened and saved. The live version keeps 60 entries of `recent`, so the older ones are lost: they feed
    // nothing but the parent's page, and fill up again.
    const saved = copy(LIVE.migrate(copy(state)));
    assert.deepEqual(saved, { ...copy(state), recent: copy(state).recent.slice(-60) });
    assert.deepEqual(E.migrate(copy(saved)), { ...copy(state), recent: copy(state).recent.slice(-60) });

    // And played there for two days.
    const rng = seeded(seed);
    for (let r = 0; r < 4; r++) {
      const day = D + 31 + (r >> 1);
      const round = LIVE.startRound(saved, { day, rng });
      for (let q; (q = LIVE.nextQuestion(saved, round, { day, rng })); ) LIVE.check(saved, round, { digits: q.result, carry: q.carry, day });
      LIVE.finishRound(saved, round);
    }
    const back = E.migrate(copy(LIVE.migrate(copy(saved))));
    BIG.forEach((id) => assert.deepEqual(back.cats[id], copy(state).cats[id], id));
    assert.deepEqual([back.big, back.bigOpened, back.bigNews, back.wear, back.owned], [state.big, state.bigOpened, state.bigNews, state.wear, state.owned]);
    assert.equal(back.roundsPlayed, state.roundsPlayed + 4);
    SMALL.forEach((id) => assert.ok(!state.cats[id] || back.cats[id].credits >= state.cats[id].credits));
    assert.equal(E.bigIsOpen(back), true);
    playRound(back, { day: D + 33, rng }, sometimes(rng));
  }
});
