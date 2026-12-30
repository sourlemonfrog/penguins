'use strict';
// The cats' orchard: reading a 1 written by finger. Two of them at once: orchard-two-marks.test.js, which borrows the pen below.

const test = require('node:test');
const assert = require('node:assert/strict');
const { E, seeded, copy, percent } = require('./orchard.test.js');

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

module.exports = { shapes, finger, CELLS };
if (require.main !== module) return; // only the pen was wanted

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
