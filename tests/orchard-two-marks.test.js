'use strict';
// The cats' orchard: two small 1s, above the tens and above the hundreds, written one right after the other.

const test = require('node:test');
const assert = require('node:assert/strict');
const { E, seeded, percent } = require('./orchard.test.js');
const { shapes, finger, CELLS } = require('./orchard-marks.test.js');

const ONES = Object.keys(shapes(seeded(1)).ones);
const OTHERS = Object.keys(shapes(seeded(1)).others);
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

/** The place above the tens, and to its left the one above the hundreds. */
const placesOf = (cell) => [{ x: 300 + cell, y: 100, w: cell, h: cell }, { x: 300, y: 100, w: cell, h: cell }];

/** One mark by finger, its middle within `loose` of a cell from the middle of its place. */
function mark(rng, cell, m, make, size, loose = 0.2) {
  const box = placesOf(cell)[m];
  return finger(make, { height: cell * size, cx: box.x + cell * (0.5 + (rng() - 0.5) * 2 * loose), cy: box.y + cell * (0.5 + (rng() - 0.5) * 0.4), rng });
}

/** Strokes of several marks in one heap, and what should be read: parts are [kind and place, strokes]. */
function heap(rng, parts, order) {
  const all = parts.flatMap(([key, strokes]) => strokes.map((s, n) => ({ key, n, s })));
  if (order === 'flags and feet later') all.sort((a, b) => a.n - b.n);
  if (order === 'any order') all.sort(() => rng() - 0.5);
  return {
    strokes: all.map((x) => x.s),
    want: parts.map(([key]) => `${key}:${all.map((x, i) => (x.key === key ? i : -1)).filter((i) => i >= 0)}`).sort().join(' '),
  };
}
const say = (read) => read.map((x) => `${x.kind}${x.mark === null ? '' : x.mark}:${x.strokes}`).sort().join(' ');

/** How often a heap is read exactly right: kinds, places, and which stroke belongs to which. */
function score(make, n, seed = 0) {
  let ok = 0;
  let total = 0;
  const wrong = {};
  for (const cell of CELLS) {
    const rng = seeded(cell + seed);
    for (let i = 0; i < n; i++) {
      const { strokes, want } = make(rng, cell);
      const got = say(E.readMarks(strokes, placesOf(cell)));
      total++;
      if (got === want) ok++;
      else wrong[got.replace(/:[\d,]*/g, '')] = (wrong[got.replace(/:[\d,]*/g, '')] || 0) + 1;
    }
  }
  return { share: ok / total, text: percent(ok, total), wrong: JSON.stringify(wrong) };
}
const height = (rng) => 0.45 + 0.55 * rng();

test('two 1s are read as two, each in its place and with its own flag and foot', (t) => {
  for (const order of ['one after the other', 'flags and feet later', 'any order']) {
    for (const loose of [0.2, 0.3]) {
      const got = score((rng, cell) => {
        const size = height(rng);
        const parts = [0, 1].map((m) => [`one${m}`, mark(rng, cell, m, shapes(rng).ones[pick(ONES, rng)](), size * (0.9 + 0.2 * rng()), loose)]);
        return heap(rng, rng() < 0.5 ? parts : parts.reverse(), order);
      }, 400);
      t.diagnostic(`two 1s, ${order}, up to ${loose} of a cell off: ${got.text} exactly right ${got.wrong}`);
      assert.ok(got.share > (loose > 0.2 ? 0.96 : 0.985), `${order}: ${got.text} ${got.wrong}`);
    }
  }
});

test('a single 1 is one 1 in the right place, or misplaced above the ones', (t) => {
  for (const m of [0, 1]) {
    const got = score((rng, cell) => heap(rng, [[`one${m}`, mark(rng, cell, m, shapes(rng).ones[pick(ONES, rng)](), height(rng))]], 'any order'), 400);
    t.diagnostic(`one 1 above the ${m ? 'hundreds' : 'tens'}: ${got.text}`);
    assert.ok(got.share > 0.985, got.wrong);
  }
  const over = score((rng, cell) => {
    const strokes = mark(rng, cell, 0, shapes(rng).ones[pick(ONES, rng)](), height(rng), 0.1).map((s) => s.map((p) => ({ x: p.x + cell, y: p.y })));
    return heap(rng, [['misplaced', strokes]], 'any order');
  }, 200);
  t.diagnostic(`a 1 above the ones is misplaced: ${over.text}`);
  assert.ok(over.share > 0.97, over.wrong);
});

test('a wrong shape in either place is refused there, and does not spoil the 1 beside it', (t) => {
  const lines = { alone: [], 'beside a 1': [] };
  const close = '7, short bar (close to a 1)'; // taken for a 1 on purpose
  for (const name of OTHERS.filter((x) => x !== close)) {
    for (const m of [0, 1]) {
      const alone = score((rng, cell) => heap(rng, [[`other${m}`, mark(rng, cell, m, shapes(rng).others[name](), height(rng))]]), 40);
      const beside = score((rng, cell) => {
        const size = height(rng);
        return heap(rng, [[`other${m}`, mark(rng, cell, m, shapes(rng).others[name](), size)], [`one${1 - m}`, mark(rng, cell, 1 - m, shapes(rng).ones[pick(ONES, rng)](), size)]]);
      }, 40);
      const least = { 7: 0.84, '4, open': 0.92, '2': 0.95, 'two lines': 0.94 }[name] || 0.97;
      assert.ok(alone.share >= least, `${name} at ${m}: ${alone.text} ${alone.wrong}`);
      assert.ok(beside.share >= least, `${name} at ${m} beside a 1: ${beside.text} ${beside.wrong}`);
      if (alone.share < 1) lines.alone.push(`${name} at ${m} ${alone.text}`);
      if (beside.share < 1) lines['beside a 1'].push(`${name} at ${m} ${beside.text}`);
    }
  }
  Object.keys(lines).forEach((k) => t.diagnostic(`read exactly right ${k}, all others 100%: ${lines[k].join(', ')}`));
});

test('with one place it says what readStroke says', () => {
  const rng = seeded(5);
  for (const group of ['ones', 'others']) {
    for (const name of Object.keys(shapes(rng)[group])) {
      for (let i = 0; i < 12; i++) {
        const cell = pick(CELLS, rng);
        const strokes = mark(rng, cell, 0, shapes(rng)[group][name](), height(rng), 0.9);
        const [box] = placesOf(cell);
        const got = E.readMarks(strokes, [box]);
        assert.deepEqual(got.map((x) => x.kind), [E.readStroke(strokes, box)]);
        assert.deepEqual(got[0].strokes, strokes.map((_, k) => k));
        if (got[0].kind === 'one') assert.equal(got[0].mark, 0);
        if (got[0].kind === 'misplaced') assert.equal(got[0].mark, null);
      }
    }
  }
});

test('taps, stray touches, and notebook squares instead of pixels', () => {
  const places = [{ x: 2, y: 0, w: 1, h: 1 }, { x: 1, y: 0, w: 1, h: 1 }];
  const line = (x, from = 0.1, to = 0.85) => [{ x, y: from }, { x, y: to }];
  const tap = (x, y = 0.5) => [{ x, y }, { x: x + 0.01, y }];
  const read = (...strokes) => say(E.readMarks(strokes, places));
  assert.equal(read(line(2.5), line(1.5)), 'one0:0 one1:1');
  assert.equal(read(line(1.5)), 'one1:0');
  assert.equal(read(line(1.5), line(3.7)), 'misplaced:1 one1:0');
  assert.equal(read(line(1.5), line(2.5), line(3.7)), 'misplaced:2 one0:1 one1:0');
  assert.equal(read(line(2.05), line(2.7)), 'one0:1 one1:0', 'the left one nearly reached its place');
  assert.equal(read(line(2.4), line(2.7)), 'other0:0,1', 'two lines in one place');
  assert.equal(read(tap(2.5)), 'none0:0');
  assert.equal(read(tap(1.4), tap(2.5), tap(1.5)), 'none0:1 none1:0,2');
  assert.equal(read(tap(4.5)), 'none:0');
  assert.equal(read(line(2.5), tap(2.2), line(1.5), tap(1.2)), 'one0:0,1 one1:2,3', 'stray touches go along');
  assert.equal(read([{ x: 1.4, y: 0.5 }, { x: 2.6, y: 0.5 }]), 'other1:0'.replace('1', read([{ x: 1.4, y: 0.5 }, { x: 2.6, y: 0.5 }]).slice(5, 6)), 'one long level line is one wrong mark');
});

test('readMarks never throws and never hangs', () => {
  const places = placesOf(90);
  const line = [{ x: 345, y: 110 }, { x: 345, y: 180 }];
  for (const junk of [undefined, null, [], [[]], [null], 'x', 7, [[null]], [[{ x: NaN, y: 1 }]], [{}], [[{ x: Infinity, y: 0 }]]]) assert.deepEqual(E.readMarks(junk, places), []);
  for (const bad of [undefined, null, [], {}, 7, [null], [{ x: 0, y: 0, w: 0, h: 9 }], [places[0], null]]) assert.deepEqual(E.readMarks([line], bad), []);
  assert.equal(say(E.readMarks([null, line, [{ x: 'a' }]], places)), 'one1:1');

  const rng = seeded(1);
  const mess = (n, m) => Array.from({ length: n }, () => Array.from({ length: m }, () => ({ x: 300 + rng() * 180, y: 100 + rng() * 90 })));
  for (const strokes of [mess(3, 20000), mess(12, 300), mess(400, 20), Array.from({ length: 300 }, () => line)]) {
    const before = process.hrtime.bigint();
    const got = E.readMarks(strokes, places);
    const ms = Number(process.hrtime.bigint() - before) / 1e6;
    assert.ok(ms < 700, `${ms} ms`);
    assert.deepEqual(got.flatMap((x) => x.strokes).sort((a, b) => a - b), strokes.map((_, i) => i), 'every stroke is accounted for');
    assert.ok(!got.some((x) => x.kind === 'one'));
  }
});
