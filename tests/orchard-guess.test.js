'use strict';
// The cats' orchard: can a child guess whether a 1 is needed, without doing the sum? The guesser here is the best
// possible one: it has seen thousands of rounds and knows, for every beginning, what came next most often. It is
// tested on rounds it has not seen.

const test = require('node:test');
const assert = require('node:assert/strict');
const { E, D, seeded, reply, percent, stateWith, shy, allCats, everyone } = require('./orchard.test.js');

test('the order gives little away: guessing from the round so far is hardly better than always saying "with a 1"', (t) => {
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

test('three digits: the 1 above the tens and earlier exercises say little about the 1 above the hundreds', (t) => {
  const measure = (name, helped, most) => {
    const state = stateWith(everyone((i) => shy({ credits: 1 + (i % 4) })), { big: 'on' });
    const rng = seeded(7);
    const rounds = [];
    for (let r = 0; r < 14000; r++) {
      const round = E.startRound(state, { day: D, rng });
      const line = [];
      for (let q; (q = E.nextQuestion(state, round, { day: D, rng })); ) {
        const wrong = rng() < helped;
        reply[wrong ? 'helped' : 'solo'](q).forEach((x) => E.check(state, round, { ...x, day: D }));
        line.push({ marks: q.marks.map(Number).join(''), wrong });
      }
      rounds.push(line);
    }
    const knows = {
      'the 1 above the tens': (line, i) => line[i].marks[0],
      'also the big one before': (line, i) => line[i].marks[0] + (line.slice(0, i).filter((x) => x.marks.length === 2).at(-1) || { marks: '' }).marks,
      'also all that came before': (line, i) => line[i].marks[0] + i + line.slice(0, i).map((x) => x.marks + (x.wrong ? '!' : '')).sort().join(),
    };
    const guess = (key, column) => {
      const table = {};
      let right = 0;
      let total = 0;
      rounds.forEach((line, r) => line.forEach((x, i) => {
        if (x.marks.length !== 2) return;
        const k = key(line, i);
        const y = +x.marks[column];
        if (r < 10000) { (table[k] ??= [0, 0])[y]++; return; }
        const [no, yes] = table[k] || [0, 1];
        if ((yes >= no ? 1 : 0) === y) right++;
        total++;
      }));
      return right / total;
    };
    const lazy = guess(() => '', 1);
    const scores = Object.keys(knows).map((k) => [k, guess(knows[k], 1)]);
    t.diagnostic(`${name}: always the same answer ${(100 * lazy).toFixed(1)}%, knowing ${scores.map(([k, s]) => `${k} ${(100 * s).toFixed(1)}%`).join(', ')}`);
    assert.ok(lazy < 0.62);
    scores.forEach(([k, s]) => assert.ok(s < most, `${k}: ${s.toFixed(3)}`));
  };
  measure('no mistakes', 0, 0.63);
  measure('30% helped', 0.3, 0.7); // the follow-up after help is a promise, so it can be foreseen
});
