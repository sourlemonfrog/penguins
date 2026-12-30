'use strict';
// The cats' orchard: saves. Good ones stay exactly as they are, newer ones lose nothing, damaged ones are repaired.
// Saves of the version that is live on the web: orchard-live.test.js.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  E, IDS, RANK, D, seeded, copy, view, playRound, always, sometimes, simulate, SEEDS, KIDS,
} = require('./orchard.test.js');

test('migrate keeps a good state exactly', () => {
  for (const seed of SEEDS) {
    const { state } = simulate({ ...KIDS['weak at adding to 20, 1 a day'], days: 3 * seed, seed, big: ['auto', 'on', 'off'][seed % 3] });
    state.oranges = 500;
    E.buy(state, 'treehouse');
    E.buy(state, 'straw-hat');
    E.dress(state, 'c05', 'straw-hat');
    state.introSeen = true;
    if (seed % 2) state.bigNews = false; // told
    if (seed % 5 === 0) {
      state.carries = false;
      E.bigIsOpen(state); // the parent's page asks this at once
    }
    assert.deepEqual(E.migrate(copy(state)), state);
    assert.equal(JSON.stringify(E.migrate(copy(state))), JSON.stringify(state));
  }
});

test('a save written by a newer game keeps the parts this game does not know', () => {
  const raw = copy(simulate({ days: 6, seed: 2 }).state);
  Object.assign(raw, { version: 3, subtraction: { cats: { s01: { credits: 2 } } }, note: 'x', flag: false, nothing: null });
  raw.cats.c40 = { stage: 'dragon', fourDigits: true };
  raw.cats.c05.mood = 'sleepy';
  raw.owned = ['treehouse', 'cape', 'straw-hat'];
  raw.wear = { c05: 'cape', c40: 'straw-hat' };
  raw.history[0].minutes = 7;
  raw.recent[0].columns = 3;
  raw.recent.push({ day: D + 6, catId: 'c40', grade: 'solo', slip: 'borrow' });
  const s = E.migrate(copy(raw));
  assert.deepEqual(s, raw);

  const rng = seeded(4);
  playRound(s, { day: D + 9, rng }, always('solo'));
  const later = E.migrate(copy(s));
  assert.deepEqual([later.subtraction, later.cats.c40, later.cats.c05.mood, later.owned, later.wear, later.nothing, later.version],
    [raw.subtraction, raw.cats.c40, 'sleepy', raw.owned, raw.wear, null, 3]);
  assert.equal(E.insight(later).kinds.reduce((n, k) => n + k.asked, 0), E.insight(later).asked);
  const p = E.progress(later, D);
  assert.equal(p.hidden + p.shy + p.residents, p.total);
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
    { big: 'maybe', bigOpened: 1, bigNews: 'x', cats: { c23: { stage: 'shy', last: { a: 247, b: 325, sum: 572 } }, c05: { stage: 'shy', last: { a: 247, b: 325, sum: 572 } }, c24: { credits: 4, last: { a: 900, b: 900, sum: 1800 } } } },
    { big: ['on'], bigNews: true, bigOpened: 'yes' }, { big: 'on', bigNews: null }, { big: 'off', bigNews: true, bigOpened: true }, { carries: false, big: 'on', bigNews: true },
    JSON.parse('{"__proto__":{"oranges":5},"cats":{"__proto__":{"stage":"resident"},"c01":{"__proto__":{"x":1},"stage":"shy"}},"wear":{"__proto__":"shades"}}'),
  ];
  garbage.forEach((raw, i) => {
    const s = E.migrate(raw);
    assert.ok(Number.isInteger(s.oranges) && s.oranges >= 0, `case ${i}`);
    assert.deepEqual([typeof s.carries, typeof s.introSeen], ['boolean', 'boolean']);
    assert.ok(['auto', 'on', 'off'].includes(s.big) && typeof s.bigOpened === 'boolean' && [null, true, false].includes(s.bigNews));
    if (s.bigNews) assert.ok(E.bigIsOpen(s), 'news only of what is there');
    IDS.forEach((id) => assert.ok(view(s, id, D).stage in RANK));
    assert.ok(E.progress(s, D).percent >= 0 && E.insight(s).asked >= 0);
    assert.deepEqual(E.migrate(copy(s)), s, `case ${i} settles`);
    playRound(s, { day: D, rng: seeded(i + 1) }, always('solo'));
  });
  assert.deepEqual(E.migrate(null), E.createState());
  assert.equal({}.oranges, undefined);
  assert.equal({}.stage, undefined);
  const three = E.migrate(garbage.find((x) => x && x.big === 'maybe'));
  assert.deepEqual(['c23', 'c05', 'c24'].map((id) => view(three, id, D).last), [{ a: 247, b: 325, sum: 572 }, null, null]);
  const repaired = E.migrate(garbage[17]);
  assert.deepEqual(['c01', 'c05', 'c06', 'c07'].map((id) => view(repaired, id, D).stage), ['hidden', 'resident', 'shy', 'resident']);
});

test('migrate survives random damage to a real save', () => {
  const goods = ['off', 'on'].map((big) => JSON.stringify(simulate({ ...KIDS['weak at adding to 20, 1 a day'], days: 12, seed: 11, big }).state));
  const rng = seeded(77);
  const junk = [null, -1, 1e12, 1e300, 0.5, 'x', '', [], {}, true, [null], { day: 1 }];
  for (let i = 0; i < 2000; i++) {
    const raw = JSON.parse(goods[i % 2]);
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
    E.insight(state, 3);
  }
});
