/*
 * OrchardArt: every picture of the cats' orchard, as SVG strings. No DOM, no network. Needs js/art.js first.
 *
 * Same hand as js/art.js (see its header): light from the upper left, one flat colour plus one soft shade, no
 * outlines, faces in ink with round caps. The drawing tools come from there (PenguinArt._).
 * Motion lives in css/orchard-art.css (prefix oa-) and css/art.css (ba-). Every drawing is right without any CSS.
 *
 *  cat({variant 0-31, size 'kitten'|'grown', mood 'idle'|'happy'|'miss', wear, drink})   0 0 160 200, feet on y=192
 *  tree({variant, state 'hidden'|'peek'|'empty', mood})                                   0 0 260 320, trunk foot on y=312
 *  tree({look 0-5, state 'secret'|'empty'}): a stop of a round. Two eyes, the same for every cat; look changes only the leaves
 *  fruit(kind) 64x64 | scene(layer) | land(name) 480x360 | stand() 320x260 | wiper(variant) 120x260, paw centre 60,46
 *  paw(colour) 64x64 | item(id) 120x120 | icon(name) 48x48
 *
 * Beyond the spec: scene() also draws the three layers in evening light, 'far-dusk', 'near-dusk' and 'ground-dusk', to go
 * with 'dusk'. tree() takes wear, so that a shy cat that peeks out keeps what it was dressed in. land() has rounded,
 * transparent corners. The cart's wheels turn only inside an element with the class oa-roll.
 */
(function (root, factory) {
  var node = typeof module !== 'undefined' && module.exports;
  var api = factory(node ? require('./art.js') : window.PenguinArt);
  if (node) module.exports = api;
  if (typeof window !== 'undefined') window.OrchardArt = api;
})(this, function (P) {
  'use strict';

  var T = P._, Kit = T.Kit, INK = T.INK, W = T.W, r1 = T.r1, mix = T.mix, path = T.path, line = T.line, oval = T.oval, dot = T.dot, dots = T.dots,
    g = T.g, origin = T.origin, ground = T.ground, sym = T.sym, soft = T.soft, eye = T.eye, leaf = T.leaf, mini = T.mini, hill = T.hill, wrap = T.wrap, rnd = T.rnd;

  function mirror(inner) { return g(inner, 'translate(160 0) scale(-1 1)'); }
  function heart(x, y, s, fill, more) {
    return path('M0 0c-2.5 -8 -14 -6 -10.5 3 c1.7 4.4 7 7 10.5 10.5 c3.5 -3.5 8.8 -6.1 10.5 -10.5 c3.5 -9 -8 -11 -10.5 -3Z', fill,
      ' transform="translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')"' + (more || ''));
  }

  // ---------------------------------------------------------------- cats

  // T head top, H head half-width (at M), E eye line, C chin, dx eye offset, W body half-width (at B), e eye size, q ear size.
  var BUILDS = {
    regular: { T: 55, H: 51, E: 97, M: 105, C: 135, dx: 20.5, W: 43, B: 166, e: 1, q: 1 },
    plump: { T: 63, H: 56, E: 103, M: 112, C: 141, dx: 22, W: 53, B: 166, e: 1, q: 1 },
    slim: { T: 47, H: 47, E: 88, M: 95, C: 124, dx: 19.5, W: 38, B: 164, e: 1, q: 1 },
    ball: { T: 68, H: 57, E: 107, M: 115, C: 145, dx: 22.5, W: 54, B: 167, e: 1.03, q: 1 },
    kitten: { T: 86, H: 49, E: 127, M: 134, C: 162, dx: 20.5, W: 32, B: 176, e: 1.06, q: 0.94 }
  };

  // b coat, s shade, w light parts, m markings, m2 second marking, i iris (or two), n nose, in inner ear
  var CATS = [
    { /* apricot tabby */ build: 'regular', b: '#fbc78d', s: '#e9a263', w: '#fff7ea', m: '#ea9350', i: '#2f9a63', n: '#ea6f86', ear: 'point', tail: 'hook', rings: 1, pat: 'tabby', face: 'muzzle', bib: 1, socks: 'w' },
    { /* evening suit */ build: 'regular', b: '#454e74', s: '#2f3657', w: '#fffaf3', m: '#2f3657', i: '#ffc23d', n: '#ff9fb2', ear: 'point', tail: 'up', tip: 'w', face: 'blaze', bib: 1, socks: 'w', dark: 1, brow: 2 },
    { /* calico */ build: 'plump', b: '#fff8ee', s: '#ead8cc', w: '#fff8ee', m: '#f79f52', m2: '#6f4d4a', i: '#23a39a', n: '#ea6f86', ear: 'point', earL: 'm2', earR: 'm', tail: 'bob', tailC: 'm', pat: 'calico', cheek: 1, mouth: 'side' },
    { /* folded ears */ build: 'plump', b: '#93abc9', s: '#6f87aa', w: '#cfdbe9', m: '#6f87aa', i: '#ff9a3d', n: '#f08fa3', ear: 'fold', tail: 'wrap', face: 'muzzle', bib: 1, pat: 'tabby', cheek: 0 },
    { /* chocolate points */ build: 'slim', b: '#fdf0dc', s: '#ead2b4', w: '#fdf0dc', m: '#80574b', i: '#3f8ae0', n: '#4c3230', ear: 'wide', earL: 'm', earR: 'm', tail: 'up', tailC: 'm', face: 'mask', socks: 'm' },
    { /* odd eyes */ build: 'regular', b: '#ffffff', s: '#d7dbf0', w: '#ffffff', m: '#d7dbf0', i: ['#2f9fe0', '#f29a1f'], n: '#ff8fa5', ear: 'point', tail: 'plume', fluffy: 1, tuft: 1 },
    { /* forest cat */ build: 'plump', b: '#b07c54', s: '#8a5a3a', w: '#fbe8cd', m: '#643e2b', i: '#86bb35', n: '#d9727a', ear: 'lynx', tail: 'plume', rings: 1, pat: 'tabby', face: 'muzzle', bib: 1, fluffy: 1 },
    { /* night */ build: 'slim', b: '#443e5c', s: '#2d2941', w: '#fff3e0', m: '#5a5378', i: '#ffd44f', n: '#a08fc0', ear: 'wide', tail: 'question', locket: 1, dark: 1, mouth: 'fang' },
    { /* cinnamon heart */ build: 'regular', b: '#d8875a', s: '#b0623c', w: '#fff0dd', m: '#a65433', i: '#8a4f2c', n: '#7a3f35', ear: 'round', tail: 'hook', tip: 'w', face: 'heart', bib: 1, brow: 3 },
    { /* half and half */ build: 'regular', b: '#57434f', s: '#3d2d39', w: '#ffe9d0', m: '#f5a052', i: '#8fd04f', n: '#ffab98', ear: 'point', earR: 'm', tail: 'question', tip: 'm', pat: 'split', dark: 1 },
    { /* sand spots */ build: 'slim', b: '#f5d596', s: '#dbb068', w: '#fff5df', m: '#a26f3e', i: '#1f9f8c', n: '#c9685f', ear: 'wide', tail: 'up', rings: 1, tip: 'm', pat: 'spots', face: 'muzzle', mouth: 'side', brow: 2 },
    { /* silver tabby */ build: 'regular', b: '#e3e7f1', s: '#b7c0d6', w: '#ffffff', m: '#8290b0', i: '#2f9a78', n: '#ea7f92', ear: 'point', tail: 'plume', rings: 1, pat: 'tabby', face: 'muzzle', fluffy: 1, tuft: 1 },
    { /* little cap */ build: 'regular', b: '#fffaf3', s: '#e6d9d2', w: '#fffaf3', m: '#7b90bb', i: '#f0982b', n: '#ff8fa5', ear: 'round', earL: 'm', earR: 'm', tail: 'hook', tailC: 'm', pat: 'cap', cheek: 3 },
    { /* splotches */ build: 'plump', b: '#fffdf8', s: '#dedbe4', w: '#fffdf8', m: '#41435c', i: '#74b23c', n: '#ff8fa5', ear: 'point', earL: 'm', tail: 'up', tip: 'm', pat: 'cow', mouth: 'blep' },
    { /* one floppy ear */ build: 'regular', b: '#e0a45f', s: '#bd7d40', w: '#fff6e6', m: '#bd7d40', i: '#2f8fd6', n: '#a0533c', ear: 'point', flop: 1, tail: 'question', tip: 'w', face: 'soft', socks: 'w', brow: 1, tuft: 2 },
    { /* peach points */ build: 'plump', b: '#fff5e8', s: '#eed8c4', w: '#fff5e8', m: '#f4a878', i: '#3b9be6', n: '#e8788a', ear: 'round', earL: 'm', earR: 'm', tail: 'plume', tailC: 'm', face: 'mask', fluffy: 1, socks: 'm' },
    { /* smoke and milk */ build: 'plump', b: '#8089a6', s: '#5f6785', w: '#fffaf3', m: '#5f6785', i: '#ee9a24', n: '#ff9fb2', ear: 'round', tail: 'wrap', face: 'milk', bib: 1, brow: 4, cheek: 0 },
    { /* curly */ build: 'regular', b: '#96604e', s: '#724436', w: '#f3d6bb', m: '#b98570', i: '#f5a63a', n: '#d9838a', ear: 'curl', tail: 'question', pat: 'curls', face: 'muzzle', tuft: 3, dark: 1, mouth: 'blep' },
    { /* lilac patches */ build: 'plump', b: '#fff3ec', s: '#e6d2d6', w: '#fff3ec', m: '#b3acd0', m2: '#f9c49f', i: '#7a5fd0', n: '#ea7f92', ear: 'lynx', earL: 'm2', earR: 'm', tail: 'plume', tailC: 'm', pat: 'calico', fluffy: 1 },
    { /* star */ build: 'slim', b: '#8a5570', s: '#653a52', w: '#ffe0bd', m: '#ffe0bd', i: '#7fe0c3', n: '#ffab98', ear: 'point', tail: 'up', tip: 'w', pat: 'star', socks: 'w', dark: 1 },

    // Visitors from the far side of the orchard: bolder coats, ears, tails and fluff.
    // Also here: mane, fringe, arm (colour of the forelegs), earTip, rim (light eye rims without a dark coat), inn (inside of the ear), tuftC (ear tufts).
    { /* sunflower mane */ build: 'regular', b: '#f8d27c', s: '#e0a848', w: '#fff5dc', m: '#d0683a', m2: '#a94c2a', i: '#1c9aa8', n: '#b9553f', ear: 'round', tail: 'lion', face: 'muzzle', bib: 1, mane: 1, cheek: 0, mouth: 'side' },
    { /* snow rosettes */ build: 'plump', b: '#e9f0f8', s: '#bccbe2', w: '#ffffff', m: '#3f4b86', m2: '#b7c4ea', i: '#2f9fe0', n: '#ef8ba0', ear: 'round', earTip: 'm', tail: 'hug', rings: 1, tip: 'm', pat: 'rosettes', face: 'muzzle', bib: 1, fluffy: 1 },
    { /* zebra with a crest */ build: 'slim', b: '#fff6e4', s: '#e8d3bf', w: '#fff6e4', m: '#4a3551', i: '#c257c4', n: '#ef8094', ear: 'point', earL: 'm', earR: 'm', tail: 'zig', rings: 1, tip: 'm', pat: 'zebra', tuft: 4, mouth: 'fang' },
    { /* candy cloud */ build: 'ball', b: '#ffb9d2', s: '#f190b5', w: '#ffe9f1', m: '#f190b5', i: '#2f86dc', n: '#d64f80', ear: 'tiny', tail: 'pom', face: 'moon', fluffy: 'cloud', socks: 'w', cheek: 0 },
    { /* raspberry with a stripe */ build: 'regular', b: '#c5446f', s: '#98304f', w: '#fff0dc', m: '#fff0dc', i: '#ffd257', n: '#ffb4a6', ear: 'point', tail: 'banner', pat: 'stripe', bib: 1, socks: 'w', fluffy: 1, dark: 1 },
    { /* lagoon waves */ build: 'regular', b: '#6fd0c8', s: '#41a8a8', w: '#f2fcf2', m: '#24808c', i: '#f0752f', n: '#ff8a80', ear: 'wide', earTip: 'm', inn: '#f7a9b0', tail: 'spiral', pat: 'waves', face: 'muzzle', bib: 1 },
    { /* the stern softy */ build: 'ball', b: '#cdb99c', s: '#a48d70', w: '#fff6e6', m: '#5a4a42', i: '#f0b92e', n: '#c96f74', ear: 'low', tail: 'bottle', rings: 1, tip: 'm', pat: 'steppe', face: 'muzzle', bib: 1, fluffy: 1, brow: 5 },
    { /* lemon fringe */ build: 'regular', b: '#fff0b4', s: '#f0cd72', w: '#fffdf0', m: '#f8c353', i: '#4a6fdc', n: '#ea7a78', ear: 'feather', tail: 'plume', fringe: 1, fluffy: 1, mouth: 'blep' },
    { /* hearts */ build: 'slim', b: '#fff8f1', s: '#ecd5cf', w: '#fff8f1', m: '#ff7f9f', m2: '#e8486f', i: '#7a4a35', n: '#e8486f', ear: 'wide', earL: 'm', tail: 'heart', pat: 'hearts', cheek: 2 },
    { /* violet and lemon */ build: 'plump', b: '#9a82e2', s: '#7259bd', w: '#ffe794', m: '#ffe794', i: '#22a58f', n: '#ff9aa8', ear: 'point', earTip: 'm', tail: 'zig', tip: 'm', pat: 'dapple', face: 'muzzle', socks: 'm', rim: 1 },
    { /* all ears */ build: 'slim', b: '#ffa45f', s: '#e67f3b', w: '#fff3e0', m: '#e0732f', i: '#55a63a', n: '#cf4f5c', ear: 'giant', inn: '#ffd8b8', tail: 'whip', tip: 'w', pat: 'velvet', face: 'muzzle', bib: 1, socks: 'w', mouth: 'side' },
    { /* sunset */ build: 'regular', b: '#ffcf6b', s: '#f5a04f', w: '#fff1d6', m: '#8a5cc0', m2: '#ff8468', i: '#5b4fcf', n: '#e0567a', ear: 'lynx', earTip: 'm2', tuftC: '#8a5cc0', tail: 'banner', pat: 'sunset', socks: 'm', arm: '#f9785f', fluffy: 1 }
  ];

  function look(variant) {
    var n = CATS.length, v = (((variant | 0) % n) + n) % n;
    return { v: v, c: CATS[v], delay: -r1((v * 2.37) % 9) };
  }
  function colour(c, key, or) { return key ? (c[key] || key) : or; }

  // A smooth half outline, mirrored and re-cut into n soft lobes.
  function woolly(y0, segs, n, amp) {
    var right = T.sampleSegs(0, y0, segs, 20), all = right.slice(), i, len = [0], pts = [], j = 1, d;
    for (i = right.length - 2; i > 0; i--) all.push([-right[i][0], right[i][1]]);
    all.push(all[0]);
    for (i = 1; i < all.length; i++) len.push(len[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
    for (i = 0; i < n; i++) {
      var at = len[len.length - 1] * (i + 0.5) / n;
      while (len[j] < at) j++;
      var t = (at - len[j - 1]) / (len[j] - len[j - 1] || 1);
      pts.push([80 + all[j - 1][0] + (all[j][0] - all[j - 1][0]) * t, all[j - 1][1] + (all[j][1] - all[j - 1][1]) * t]);
    }
    d = 'M' + r1(pts[0][0]) + ' ' + r1(pts[0][1]);
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      d += 'Q' + r1((p[0] + q[0]) / 2 + dy / l * amp) + ' ' + r1((p[1] + q[1]) / 2 - dx / l * amp) + ' ' + r1(q[0]) + ' ' + r1(q[1]);
    }
    return d + 'Z';
  }
  function headD(a, fluffy) {
    var H = a.H, M = a.M, C = a.C, q = C - M, y = function (t) { return M + q * t; };
    if (fluffy === 'cloud') return woolly(a.T + 2, [[H * 0.64, a.T + 2, H - 3, a.T + (M - a.T) * 0.34, H - 3, M], [H - 3, y(0.72), H * 0.6, C - 2, 0, C - 2]], 15, 11);
    if (!fluffy) return sym(80, a.T, [[H * 0.64, a.T, H, a.T + (M - a.T) * 0.34, H, M], [H, y(0.72), H * 0.6, C, 0, C]]);
    return sym(80, a.T, [[H * 0.64, a.T, H - 1, a.T + (M - a.T) * 0.34, H - 1, M - 7],
      [H + 3, M - 5, H + 7, M - 4, H + 10, M + 1], [H + 6, M + 4, H + 3, M + 5, H - 1, M + 6],
      [H + 2, y(0.36), H + 3, y(0.46), H + 5, y(0.56)], [H, y(0.58), H - 4, y(0.6), H - 7, y(0.62)],
      [H - 9, y(0.72), H - 12, y(0.8), H - 15, y(0.88)], [H * 0.56, y(0.9), H * 0.4, C, 0, C]]);
  }
  function bodyD(a, fluffy) {
    var t = a.C - 14, w = a.W;
    if (fluffy === 'cloud') return woolly(t, [[w * 0.5, t, w * 0.66, t + 8, w * 0.76, t + 20], [w * 0.9, t + (a.B - t) * 0.62, w - 3, a.B - 10, w - 3, a.B], [w - 3, a.B + (186 - a.B) * 0.7, w * 0.7, 186, 0, 186]], a.W < 34 ? 13 : 15, a.W < 34 ? 7 : 10);
    return sym(80, t, [[w * 0.5, t, w * 0.68, t + 8, w * 0.78, t + 20], [w * 0.92, t + (a.B - t) * 0.62, w, a.B - 10, w, a.B], [w, a.B + (188 - a.B) * 0.7, w * 0.7, 188, 0, 188]]);
  }

  // ---- ears: drawn upright around their base, then set on the head
  var EARS = {
    point: { d: 'M-18 10C-18 -8 -12 -24 -5 -30C-2 -33 2 -33 5 -29C13 -19 18 -4 18 10Z', i: 'M-10 9C-10 -4 -6 -15 -1 -20C6 -13 10 -3 10 9Z', rot: -20, at: 0.63 },
    round: { d: 'M-19 10C-20 -6 -13 -19 -5 -23C-2 -25 2 -25 5 -23C13 -16 19 -4 19 10Z', i: 'M-11 9C-11 -3 -7 -10 -1 -14C6 -9 11 -2 11 9Z', rot: -24, at: 0.62 },
    wide: { d: 'M-21 12C-23 -8 -18 -31 -9 -40C-6 -43 -2 -43 1 -40C12 -29 20 -8 20 12Z', i: 'M-13 10C-14 -6 -10 -21 -4 -28C5 -19 11 -5 12 10Z', rot: -25, at: 0.62 },
    lynx: { d: 'M-18 10C-18 -8 -12 -26 -4 -34C-2 -36 1 -36 3 -33C12 -21 18 -4 18 10Z', i: 'M-10 9C-10 -4 -6 -16 -1 -21C6 -14 10 -3 10 9Z', rot: -19, at: 0.63 },
    curl: { d: 'M-17 10C-15 -6 -17 -17 -25 -25C-27 -28 -25 -31 -21 -31C-4 -31 15 -14 17 10Z', i: 'M-9 9C-8 -4 -10 -14 -15 -21C-3 -20 7 -8 9 9Z', rot: -6, at: 0.62 },
    fold: { d: 'M-18 14C-19 0 -13 -12 -5 -15C4 -15 14 -4 17 12Z', i: '', rot: -20, at: 0.6 },
    flop: { d: 'M-18 10C-19 -4 -15 -15 -8 -20C1 -24 14 -14 18 10Z', i: '', rot: -22, at: 0.63 },
    giant: { d: 'M-22 14C-31 -10 -32 -38 -23 -53C-19 -60 -11 -60 -6 -54C11 -36 24 -10 21 14Z', i: 'M-14 11C-20 -8 -22 -30 -16 -42C-3 -31 12 -9 12 11Z', rot: -27, at: 0.56 },
    tiny: { d: 'M-15 10C-16 -5 -10 -17 -4 -20C-1 -22 2 -21 4 -19C11 -12 15 -2 15 10Z', i: 'M-8 8C-9 -2 -5 -9 -1 -12C5 -7 8 -1 8 8Z', rot: -24, at: 0.56 },
    feather: { d: 'M-17 11C-24 9 -31 11 -36 15C-35 8 -32 4 -28 2C-34 0 -40 1 -45 4C-42 -5 -35 -10 -27 -10C-31 -14 -36 -15 -41 -14C-35 -23 -25 -24 -18 -21C-14 -27 -10 -31 -6 -33C-3 -35 1 -35 4 -31C13 -20 18 -4 18 10Z', i: 'M-10 9C-11 -4 -7 -15 -1 -21C6 -14 10 -3 10 9Z', rot: -10, at: 0.6 },
    low: { d: 'M-16 10C-19 -5 -12 -16 -4 -18C5 -19 15 -8 17 10Z', i: 'M-8 9C-10 -2 -6 -9 -1 -10C4 -9 9 -2 9 9Z', rot: -38, at: 0.8, y: 0.25 }
  };
  // The upper part of an ear, for ears that are dipped in another colour.
  var EAR_TIPS = {
    point: 'M-12.4 -17C-10 -24 -7 -28 -5 -30C-2 -33 2 -33 5 -29C8.4 -25.4 11 -21 13 -16.6Q0 -10 -12.4 -17Z',
    round: 'M-13.4 -14.6C-10.6 -19 -8 -21.6 -5 -23C-2 -25 2 -25 5 -23C8.4 -20.6 11 -17.4 13 -14Q0 -9 -13.4 -14.6Z',
    wide: 'M-18 -22C-15.6 -31 -12.6 -37 -9 -40C-6 -43 -2 -43 1 -40C6 -35 10.4 -28 13.6 -20.4Q-2 -13 -18 -22Z',
    lynx: 'M-13.6 -18C-11 -26 -7.6 -31 -4 -34C-2 -36 1 -36 3 -33C7 -28 10.6 -22 13 -16Q0 -10 -13.6 -18Z'
  };
  // One ear, on the left. front: only the part that hangs over the head.
  function ear(k, c, a, side, mood, front) {
    var flop = c.flop && side === 'L', type = flop ? 'flop' : c.ear, E = EARS[type], fill = colour(c, side === 'L' ? c.earL : c.earR, c.b);
    var shade = fill === c.b ? c.s : mix(fill, INK, 0.2), s = a.q, out = '';
    var lid = mix(fill, shade, 0.45), under = mix(shade, INK, 0.12);
    if (type === 'fold') { // the tip is folded down over the forehead
      out = front ? soft('M-17 -1C-15 -10 -9 -15 -4 -15C3 -14 11 -7 14 2C8 3 3 7 -1 14C-3 16 -5 16 -7 14C-12 9 -16 4 -17 -1Z', k.tone(lid, under), 3) : soft(E.d, k.tone(fill, shade), 3);
    } else if (type === 'flop') { // half up, then bent outwards
      out = front ? soft('M-20 -6C-19 -17 -10 -24 -1 -21C5 -18 8 -12 9 -7C1 -9 -5 -3 -10 8C-17 7 -21 1 -20 -6Z', k.tone(lid, under), 3) : soft(E.d, k.tone(fill, shade), 3);
    } else if (!front) {
      if (type === 'lynx') out += line('M-3 -32C-4 -40 -8 -45 -12 -48M1 -33C1 -40 0 -45 -2 -50', c.tuftC || mix(c.m2 ? fill : c.m, INK, 0.12), 4.5);
      out += soft(E.d, k.tone(fill, shade), 3) + path(E.i, c.inn || mix(fill, '#ff8fa5', c.dark && fill === c.b ? 0.45 : 0.62));
      if (c.earTip) out += soft(EAR_TIPS[type], colour(c, c.earTip), 3);
    }
    if (!out) return '';
    var rot = E.rot - (mood === 'miss' && type !== 'fold' ? 12 : 0), x = 80 - a.H * E.at, y = a.T + (a.C - a.T) * (type === 'fold' ? 0.09 : E.y || 0.13);
    return g(g(out, 'rotate(' + rot + ') scale(' + s + ')'), 'translate(' + r1(x) + ' ' + r1(y) + ')');
  }

  // ---- tails: all on the viewer's right, behind the body
  var TAILS = {
    hook: 'M108 178C138 184 152 170 149 152C146 137 131 137 132 149',
    up: 'M108 180C142 184 152 162 145 142C140 128 143 117 150 110',
    question: 'M106 180C140 182 144 160 139 145C133 127 143 113 154 120',
    wrap: ''
  };
  function tail(k, c, a, kitten) {
    var base = colour(c, c.tailC, mix(c.b, c.s, 0.45)), dark = c.tailC ? mix(base, INK, 0.18) : c.s, w = 14, out = '', d;
    if (c.tail === 'wrap' || c.tail === 'hug') return '';
    if (FAR_TAILS[c.tail]) return g(g(FAR_TAILS[c.tail](k, c, base, dark), kitten ? 'translate(-9 5) translate(108 184) scale(.8) translate(-108 -184)' : a.W > 50 ? 'translate(4 0)' : ''), '', 'oa-tail', origin(108, 180));
    if (c.tail === 'bob') {
      out = dot(127, 166, 9, base) + dot(136, 159, 10, base) + dot(139, 170, 9, base) + dot(129, 172, 10, dark) + dot(131, 164, 9, base);
      return g(g(out, kitten ? 'translate(-15 8)' : a.W < 50 ? 'translate(-7 0)' : ''), '', 'oa-tail', origin(112, 176));
    }
    if (c.tail === 'plume') {
      d = 'M104 184C128 190 148 178 153 160C158 144 153 126 148 116C147 122 144 125 141 127C141 122 139 118 135 114C134 121 130 126 127 133C122 144 124 156 116 164Z';
      out = soft(d, k.tone(c.tailC ? base : c.b, dark, { cx: 0.4, cy: 0.3, r: 0.9, e: 0.6, w: 0.14 }), 5);
      if (c.rings) out += line('M127 137C133 142 142 143 151 139M125 151C133 156 143 157 153 153M120 165C128 170 138 171 147 168', c.m, 5.5);
      return g(g(out, kitten ? 'translate(-9 5) translate(108 184) scale(.8) translate(-108 -184)' : a.W > 50 ? 'translate(4 0)' : ''), '', 'oa-tail', origin(108, 180));
    }
    d = TAILS[c.tail];
    out = line(d, dark, w) + line(d, base, w - 3, ' transform="translate(-.7 -1)"');
    if (c.rings) out += '<path d="' + d + '" fill="none" stroke="' + c.m + '" stroke-width="' + (w - 1) + '" stroke-dasharray="6 9" stroke-dashoffset="-26" pathLength="' + (c.tail === 'up' ? 92 : 100) + '"/>';
    if (c.tip) {
      var e = { hook: 'M149 153C146 137 131 137 132 149', up: 'M143.5 129C143 121 146 114 150 110', question: 'M137.5 134C137 122 145 115 154 120' }[c.tail];
      out += line(e, colour(c, c.tip), w);
    }
    return g(g(out, kitten ? 'translate(-9 5) translate(108 184) scale(.8) translate(-108 -184)' : a.W > 50 ? 'translate(5 0)' : ''), '', 'oa-tail', origin(108, 180));
  }
  // A tail of even thickness: shade, coat, rings and a tip. len: how the rings are spaced along it.
  function rope(c, d, w, base, dark, tipD, on, off, start) {
    var o = line(d, dark, w) + line(d, base, w - 3, ' transform="translate(-.8 -1)"');
    if (c.rings) o += '<path d="' + d + '" fill="none" stroke="' + c.m + '" stroke-width="' + (w - 0.5) + '" stroke-dasharray="' + on + ' ' + off + '" stroke-dashoffset="' + start + '"/>';
    return o + (c.tip && tipD ? line(tipD, colour(c, c.tip), w) : '');
  }
  var FAR_TAILS = {
    lion: function (k, c, base, dark) {
      return rope(c, 'M108 180C140 187 154 168 148 148C145 138 146 130 150 124', 9, base, dark) + soft('M150 128C139 124 137 113 143 104C144 108 146 110 148 111C148 104 151 98 157 95C156 100 158 104 160 109C163 118 160 127 150 128Z', k.tone(c.m, c.m2), 3);
    },
    zig: function (k, c, base, dark) { return rope(c, 'M106 180C138 186 152 174 144 162C137 152 154 146 148 133C143 122 146 114 152 107', 14, base, dark, 'M147.6 131C144 121 146.6 113.6 152 107', 7, 9, -34); },
    pom: function (k, c, base, dark) { return line('M106 178C118 180 124 176 128 170', base, 11) + path(lobes(134, 159, 14, 14, 8, 0.3, 1.3), k.tone(c.b, c.s)) + oval(129.5, 153, 4.4, 3, '#fff', ' opacity=".4" transform="rotate(-36 129.5 153)"'); },
    // a great plume held high, with a light streak
    banner: function (k, c, base, dark) {
      var d = 'M103 183C130 192 154 178 158 150C160 132 158 112 150 92C149 99 147 103 144 106C142 99 138 93 132 88C131 98 127 106 124 116C119 134 124 150 114 162Z';
      if (c.pat === 'sunset') return soft(d, k.lin([[0, c.b], [0.4, c.m2], [1, c.m]]), 5) + line('M120 176C140 170 148 152 146 130', '#fff', 4, ' opacity=".28"');
      return soft(d, k.tone(c.b, c.s, { cx: 0.4, cy: 0.3, r: 0.9, e: 0.6, w: 0.14 }), 5) + soft('M112 178C138 178 148 158 147 136C146 122 143 112 137 102C137 114 134 122 133 132C131 148 132 164 112 178Z', c.m, 3);
    },
    spiral: function (k, c, base, dark) { return rope(c, 'M106 181C144 188 163 164 155 142C147 121 119 126 121 146C122 160 141 159 140 147C139 142 135 141 133 143', 10.5, base, dark); },
    bottle: function (k, c, base, dark) { return rope(c, 'M106 178C140 184 151 160 147 138C145 124 146 116 149 108', 24, base, dark, 'M146.6 119C146.8 115 147.8 111.4 149 108', 9, 12, -30); },
    heart: function (k, c, base, dark) { return rope(c, 'M108 180C140 184 151 163 146 146C142 133 143 126 146 120', 12, base, dark) + heart(147, 104, 1.3, c.m2); },
    whip: function (k, c, base, dark) { return rope(c, 'M106 181C134 187 148 176 142 163C137 152 154 146 151 133C149 124 138 124 139 132', 8.5, base, dark, 'M148.6 128C146 123.6 138.4 124.6 139 132'); }
  };
  function wrapTail(c, a, kitten) {
    if (c.tail === 'hug') { // a tail so thick and long that it warms the feet
      var e = 80 + a.W, q = kitten ? 0.76 : 1, from = 'M' + r1(e - 10 * q) + ' ' + r1(190 - 26 * q) + 'C' + r1(e + 15 * q) + ' ' + r1(190 - 14 * q) + ' ' + r1(e + 4 * q) + ' 187 ' + r1(e - 26 * q) + ' 186', tipX = 80 - a.W * 0.62;
      return g(rope(c, from + 'C' + r1(e - 50 * q) + ' 185 ' + r1(tipX + 24 * q) + ' 189 ' + r1(tipX) + ' ' + r1(186 - 5 * q), 19 * q, mix(c.b, c.s, 0.4), c.s, 'M' + r1(tipX + 13 * q) + ' ' + r1(186 - 0.6 * q) + 'Q' + r1(tipX + 6 * q) + ' ' + r1(186 - 1.6 * q) + ' ' + r1(tipX) + ' ' + r1(186 - 5 * q), r1(8 * q), r1(10 * q), r1(-14 * q)), '', 'oa-hug', origin(e - 6, 178));
    }
    if (c.tail !== 'wrap') return '';
    var x = 80 + a.W, d = 'M' + r1(x - 6) + ' 172C' + r1(x + 7) + ' 188 ' + r1(x - 14) + ' 189 ' + r1(x - 34) + ' 187', w = kitten ? 11 : 13;
    return g(line(d, c.s, w) + line(d, mix(c.b, c.s, 0.4), w - 3, ' transform="translate(-.5 -1.2)"'), '', 'oa-tip', origin(x - 6, 176));
  }

  // ---- coats. h: marks on the head, b: marks on the body. Both are clipped to their form.
  // A stripe that starts broad at (x1, y1) and runs out to a point at (x2, y2); bow bends it.
  function wedge(x1, y1, x2, y2, w, bow) {
    var dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, mx = (x1 + x2) / 2 + nx * bow, my = (y1 + y2) / 2 + ny * bow, h = w / 2;
    return 'M' + r1(x1 + nx * h) + ' ' + r1(y1 + ny * h) + 'Q' + r1(mx + nx * h * 0.9) + ' ' + r1(my + ny * h * 0.9) + ' ' + r1(x2) + ' ' + r1(y2) + 'Q' + r1(mx - nx * h * 0.9) + ' ' + r1(my - ny * h * 0.9) + ' ' + r1(x1 - nx * h) + ' ' + r1(y1 - ny * h) + 'Z';
  }
  // The same stripe on both sides of the middle line.
  function pair(f1, y1, f2, y2, w, bow) { return wedge(80 - f1, y1, 80 - f2, y2, w, bow) + wedge(80 + f1, y1, 80 + f2, y2, w, -bow); }
  function rosette(x, y, r, c) {
    // an open ring around a tinted middle
    return dot(x, y, r, c.m2) + '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r + '" fill="none" stroke="' + c.m + '" stroke-width="' + r1(r * 0.56) + '" stroke-linecap="round" stroke-dasharray="' + r1(r * 1.9) + ' ' + r1(r * 1.25) + '" transform="rotate(' + Math.round(x * 13 % 120) + ' ' + r1(x) + ' ' + r1(y) + ')"/>';
  }
  function headMarks(c, a, k) {
    var H = a.H, T0 = a.T, E = a.E, M = a.M, C = a.C, m = c.m, m2 = c.m2, X = function (f) { return r1(80 + H * f); }, o = '';
    switch (c.pat) {
      case 'tabby':
        o += line('M80 ' + (T0 - 4) + 'V' + r1(T0 + 15) + 'M69 ' + (T0 - 2) + 'Q69 ' + (T0 + 7) + ' 71.5 ' + (T0 + 12) + 'M91 ' + (T0 - 2) + 'Q91 ' + (T0 + 7) + ' 88.5 ' + (T0 + 12), m, 6);
        o += line('M' + X(-1.1) + ' ' + (M - 3) + 'Q' + X(-0.92) + ' ' + (M - 3) + ' ' + X(-0.8) + ' ' + (M + 1) + 'M' + X(-1.05) + ' ' + (M + 9) + 'Q' + X(-0.86) + ' ' + (M + 9) + ' ' + X(-0.74) + ' ' + (M + 11) +
          'M' + X(1.1) + ' ' + (M - 3) + 'Q' + X(0.92) + ' ' + (M - 3) + ' ' + X(0.8) + ' ' + (M + 1) + 'M' + X(1.05) + ' ' + (M + 9) + 'Q' + X(0.86) + ' ' + (M + 9) + ' ' + X(0.74) + ' ' + (M + 11), m, 5);
        break;
      case 'calico':
        o += oval(80 + H * 0.62, T0 + 14, H * 0.62, (E - T0) * 0.92, m, ' transform="rotate(24 ' + r1(80 + H * 0.62) + ' ' + (T0 + 14) + ')"') +
          oval(80 - H * 0.66, T0 + 6, H * 0.46, (E - T0) * 0.56, m2, ' transform="rotate(-24 ' + r1(80 - H * 0.66) + ' ' + (T0 + 6) + ')"');
        break;
      case 'split':
        o += path('M80 ' + (T0 - 5) + 'C74 ' + (T0 + 14) + ' 87 ' + (T0 + 26) + ' 81 ' + E + 'C78 ' + (E + 10) + ' 80 ' + (E + 20) + ' 80 ' + (C + 4) + 'H150V' + (T0 - 5) + 'Z', m);
        o += oval(80, E + 22, 15, 11, c.w);
        break;
      case 'spots':
        o += dots([[80, T0 + 4], [70, T0 + 10], [90, T0 + 10], [80, T0 + 15]], m, 6.5) + dots([[80 - H * 0.88, M + 4], [80 - H * 0.8, M + 14], [80 + H * 0.88, M + 4], [80 + H * 0.8, M + 14]], m, 5.5);
        break;
      case 'cap':
        o += path('M' + X(-1.2) + ' ' + (E + 6) + 'C' + X(-0.94) + ' ' + (E - 8) + ' ' + X(-0.74) + ' ' + (E - 17) + ' ' + X(-0.42) + ' ' + (E - 18) + 'C' + X(-0.16) + ' ' + (E - 18) + ' ' + X(-0.08) + ' ' + (T0 + 17) + ' 80 ' + (T0 + 4) + 'C' + X(0.08) + ' ' + (T0 + 17) + ' ' + X(0.16) + ' ' + (E - 18) + ' ' + X(0.42) + ' ' + (E - 18) + 'C' + X(0.74) + ' ' + (E - 17) + ' ' + X(0.94) + ' ' + (E - 8) + ' ' + X(1.2) + ' ' + (E + 6) + 'V' + (T0 - 5) + 'H' + X(-1.2) + 'Z', m);
        break;
      case 'cow':
        o += oval(80 - H * 0.6, T0 + 20, H * 0.58, (E - T0) * 0.8, m, ' transform="rotate(-18 ' + r1(80 - H * 0.6) + ' ' + (T0 + 20) + ')"') +
          oval(80 + H * 1.02, M + 12, H * 0.3, 15, m);
        break;
      case 'curls':
        o += line('M66 ' + (T0 + 13) + 'q4 -7 8 0t8 0t8 0t8 0M' + X(-0.94) + ' ' + (M + 3) + 'q3.5 -5 7 0M' + X(0.94) + ' ' + (M + 3) + 'q-3.5 -5 -7 0M' + X(-0.86) + ' ' + (M + 14) + 'q3.5 -5 7 0M' + X(0.86) + ' ' + (M + 14) + 'q-3.5 -5 -7 0', m, 3.8);
        break;
      case 'star':
        o += path('M0 -12Q2.4 -3 11 0Q2.4 3 0 12Q-2.4 3 -11 0Q-2.4 -3 0 -12Z', m, ' transform="translate(80 ' + (T0 + 16) + ')"');
        break;
    }
    switch (c.pat) {
      case 'rosettes':
        o += dots([[80, T0 + 5], [70, T0 + 11], [90, T0 + 11], [80, T0 + 16]], m, 6) + [[-0.62, T0 + 21, 6], [0.66, T0 + 22, 6], [-0.93, M - 1, 5.6], [0.95, M, 5.6], [-0.36, T0 + 3, 4.6], [0.42, T0 + 4, 4.6]].map(function (p) { return rosette(80 + H * p[0], p[1], p[2], c); }).join('');
        break;
      case 'zebra':
        o += path(wedge(80, T0 - 5, 80, T0 + 24, 9, 0) + pair(15, T0 - 5, 11, T0 + 19, 8, 2) + pair(31, T0 - 3, 23, T0 + 15, 8, 3) + pair(H + 4, E - 12, H * 0.72, E - 6, 9, -3) + pair(H + 4, E + 5, H * 0.74, E + 7, 9, -2) + pair(H + 3, E + 21, H * 0.6, E + 19, 9, 3), m);
        break;
      case 'stripe':
        o += path('M58 ' + (T0 - 6) + 'C64 ' + (T0 + 12) + ' 73 ' + (E - 16) + ' 78 ' + (E + 6) + 'H82C87 ' + (E - 16) + ' 96 ' + (T0 + 12) + ' 102 ' + (T0 - 6) + 'Z', m) + oval(80, E + 23, 21, 13, c.w);
        break;
      case 'waves':
        o += line('M61 ' + (T0 + 8) + 'q6.3 -9 12.6 0q6.4 -9 12.8 0q6.3 -9 12.6 0M67.4 ' + (T0 + 17.5) + 'q6.3 -9 12.6 0q6.3 -9 12.6 0', m, 4);
        o += line('M' + X(-1.02) + ' ' + (M - 1) + 'q5 -7.4 10 0M' + X(1.02) + ' ' + (M - 1) + 'q-5 -7.4 -10 0M' + X(-0.94) + ' ' + (M + 10) + 'q5 -7.4 10 0M' + X(0.94) + ' ' + (M + 10) + 'q-5 -7.4 -10 0', m, 4);
        break;
      case 'hearts':
        o += heart(80 + a.dx, E - 15, 2.9, m) + heart(80 - H * 0.44, T0 + 9, 1.15, c.m2) + heart(80 - H * 0.86, M + 6, 0.9, m);
        break;
      case 'dapple':
        o += dots([[80, T0 + 6], [58, T0 + 16], [102, T0 + 16]], m, 8) + dots([[69, T0 + 12], [91, T0 + 12], [80 - H * 0.86, E - 12], [80 + H * 0.86, E - 12]], m, 5.6) + dots([[80, T0 + 17], [80 - H * 0.92, E + 3], [80 + H * 0.92, E + 3]], m, 4);
        break;
      case 'steppe': // speckled forehead, and two streaks from each eye across the cheek
        o += dots([[80, T0 + 7], [70, T0 + 8], [90, T0 + 8], [75, T0 + 14], [85, T0 + 14], [61, T0 + 13], [99, T0 + 13]], m, 4.6) +
          path(pair(H + 3, E + 15, a.dx + 13, E + 4, 6, 3) + pair(H + 1, E + 28, a.dx + 11, E + 13, 6, 3), m);
        break;
      case 'velvet':
        o += line('M66 ' + (T0 + 9) + 'Q80 ' + (T0 + 4) + ' 94 ' + (T0 + 9) + 'M70 ' + (T0 + 16) + 'Q80 ' + (T0 + 12.4) + ' 90 ' + (T0 + 16), m, 3, ' opacity=".75"') + dots([[80 - a.dx - 17, E + 7], [80 - a.dx - 11, E + 5], [80 + a.dx + 17, E + 7], [80 + a.dx + 11, E + 5]], m, 3.2);
        break;
      case 'sunset':
        o += '<rect x="10" y="' + (T0 - 6) + '" width="140" height="' + (C - T0 + 12) + '" fill="' + k.lin([[0, c.m2, 0], [0.36, c.m2, 0], [1, c.m2, 0.95]]) + '"/>' + oval(80, E + 23, 23, 13, c.w);
        break;
    }
    switch (c.face) {
      case 'moon': // a lighter face in the wool
        o += oval(80, E + 9, H * 0.8, (C - E) * 0.86, c.w);
        break;
      case 'mask':
        o += oval(80, E + 11, a.dx + 21, 34, m, ' opacity=".3"') + oval(80, E + 12, a.dx + 15.5, 29, m);
        break;
      case 'blaze':
        o += path('M80 ' + (T0 + 7) + 'C83 ' + (T0 + 16) + ' 84 ' + (E - 14) + ' 87 ' + (E + 2) + 'C92 ' + (E + 12) + ' 112 ' + (E + 14) + ' 110 ' + (E + 26) + 'C106 ' + (C + 6) + ' 54 ' + (C + 6) + ' 50 ' + (E + 26) + 'C48 ' + (E + 14) + ' 68 ' + (E + 12) + ' 73 ' + (E + 2) + 'C76 ' + (E - 14) + ' 77 ' + (T0 + 16) + ' 80 ' + (T0 + 7) + 'Z', c.w);
        break;
      case 'heart':
        o += path(sym(80, E - 14, [[5, E - 28, H - 7, E - 32, H - 7, E + 2], [H - 7, E + 24, 24, C - 2, 0, C + 2]]), c.w);
        break;
      case 'milk':
        o += path('M80 ' + (E - 18) + 'C86 ' + (E + 2) + ' ' + X(0.7) + ' ' + (E + 12) + ' ' + X(1.3) + ' ' + (E + 14) + 'V' + (C + 8) + 'H' + X(-1.3) + 'V' + (E + 14) + 'C' + X(-0.7) + ' ' + (E + 12) + ' 74 ' + (E + 2) + ' 80 ' + (E - 18) + 'Z', c.w);
        break;
      case 'muzzle':
        o += oval(70, E + 22, 15, 11.5, c.w) + oval(90, E + 22, 15, 11.5, c.w) + oval(80, E + 29, 13, 9, c.w);
        break;
      case 'soft':
        o += oval(80, E + 24, 25, 14, mix(c.b, c.w, 0.55));
        break;
    }
    if (c.dark && !c.face && c.pat !== 'split' && c.pat !== 'stripe') o += oval(80, E + 23, 21, 12, mix(c.b, '#ffffff', 0.13));
    return o;
  }

  function bodyMarks(c, a, k) {
    var W0 = a.W, y = a.C, B = a.B, m = c.m, m2 = c.m2, X = function (f) { return r1(80 + W0 * f); }, o = '', kit = a.W < 34;
    var tint = mix(c.b, c.s, 0.75);
    if (c.bib) o += path(sym(80, y - 12, [[W0 * 0.5, y - 12, W0 * 0.66, y, W0 * 0.66, y + 12], [W0 * 0.66, y + 24, W0 * 0.54, B - 12, W0 * 0.54, B], [W0 * 0.54, B + 12, W0 * 0.32, 184, 0, 184]]), c.w);
    switch (c.pat) {
      case 'tabby':
        [0.2, 0.52, 0.84].forEach(function (t) {
          var yy = r1(y + 4 + (B + 8 - y) * t);
          o += line('M' + X(-1.1) + ' ' + yy + 'Q' + X(-0.9) + ' ' + yy + ' ' + X(-0.74) + ' ' + (yy + 3) + 'M' + X(1.1) + ' ' + yy + 'Q' + X(0.9) + ' ' + yy + ' ' + X(0.74) + ' ' + (yy + 3), m, kit ? 4 : 5.5);
        });
        break;
      case 'calico': o += oval(80 - W0 * 0.86, B - 6, W0 * 0.44, 20, m) + oval(80 + W0 * 0.8, B + 14, W0 * 0.4, 16, m2); break;
      case 'split': o += path('M80 ' + (y - 16) + 'C70 ' + (y + 12) + ' 86 ' + (B - 6) + ' 78 190H30V' + (y - 16) + 'Z', m) + oval(80, B + 2, W0 * 0.42, 17, c.w); break;
      case 'spots': o += oval(80, B + 2, W0 * 0.56, 24, mix(c.b, c.w, 0.75)) + dots([[80 - W0 * 0.86, y + 18], [80 - W0 * 0.92, B], [80 - W0 * 0.74, B + 13], [80 + W0 * 0.86, y + 18], [80 + W0 * 0.92, B], [80 + W0 * 0.74, B + 13], [80 - W0 * 0.62, y + 8], [80 + W0 * 0.62, y + 8]], m, kit ? 5 : 7); break;
      case 'cap': o += oval(80 + W0 * 0.92, B - 6, W0 * 0.5, 21, m); break;
      case 'cow': o += oval(80 - W0 * 0.9, B + 2, W0 * 0.42, 17, m) + oval(80 + W0 * 0.66, y + 7, W0 * 0.4, 11, m); break;
      case 'curls': o += oval(80, B, W0 * 0.56, 24, mix(c.b, c.w, 0.5)) + (kit ? '' : line('M' + X(-0.36) + ' ' + (B - 6) + 'q4 -6 8 0t8 0t8 0M' + X(-0.24) + ' ' + (B + 5) + 'q4 -6 8 0t8 0', m, 3.6)); break;
      case 'star': o += oval(80, B + 2, W0 * 0.56, 23, mix(c.b, '#ffffff', 0.16)); break;
    }
    switch (c.pat) {
      case 'rosettes': o += [[-0.84, 0.28, 6], [-0.94, 0.72, 7], [-0.7, 1.02, 5.6], [0.84, 0.28, 6], [0.94, 0.72, 7], [0.7, 1.02, 5.6]].map(function (p) { return rosette(80 + W0 * p[0], y + (B + 4 - y) * p[1], kit ? p[2] * 0.72 : p[2], c); }).join(''); break;
      case 'zebra': o += path([0.12, 0.46, 0.8, 1.1].map(function (t, n) { var yy = y + (B + 4 - y) * t; return pair(W0 + 3, yy - 2, W0 * (n % 2 ? 0.2 : 0.34), yy + 5, kit ? 6.4 : 9, 3); }).join(''), m); break;
      case 'steppe': o += path([0.3, 0.66, 1].map(function (t) { var yy = y + (B + 4 - y) * t; return pair(W0 + 2, yy, W0 * 0.62, yy + 4, kit ? 4.6 : 6.4, 2); }).join(''), m, ' opacity=".8"'); break;
      case 'waves': [0.34, 0.68, 1].forEach(function (t) { var yy = r1(y + (B + 6 - y) * t), q = kit ? 7 : 9; o += line('M' + X(-1.04) + ' ' + yy + 'q' + q / 2 + ' ' + -q * 0.8 + ' ' + q + ' 0q' + q / 2 + ' ' + -q * 0.8 + ' ' + q + ' 0M' + X(1.04) + ' ' + yy + 'q' + -q / 2 + ' ' + -q * 0.8 + ' ' + -q + ' 0q' + -q / 2 + ' ' + -q * 0.8 + ' ' + -q + ' 0', m, kit ? 3 : 4); }); break;
      case 'hearts': o += heart(80 - W0 * 0.84, B - 18, kit ? 0.9 : 1.5, c.m2) + heart(80 + W0 * 0.8, B - 2, kit ? 1 : 1.6, m) + heart(80, B - (kit ? 6 : 12), kit ? 0.7 : 1.05, m); break;
      case 'dapple': o += oval(80, B + 2, W0 * 0.56, 24, mix(c.b, '#ffffff', 0.28)) + dots([[80 - W0 * 0.86, y + 16], [80 + W0 * 0.86, y + 16], [80 - W0 * 0.92, B + 4], [80 + W0 * 0.92, B + 4]], m, kit ? 5.5 : 8) + dots([[80 - W0 * 0.78, B - 9], [80 + W0 * 0.78, B - 9]], m, kit ? 3.6 : 5); break;
      case 'velvet': o += dots([[80 - W0 * 0.84, y + 18], [80 + W0 * 0.84, y + 18], [80 - W0 * 0.92, B - 8], [80 + W0 * 0.92, B - 8], [80 - W0 * 0.76, B + 4], [80 + W0 * 0.76, B + 4]], m, kit ? 3.4 : 4.6); break;
      case 'sunset': o += '<rect x="20" y="' + (y - 16) + '" width="120" height="' + (206 - y) + '" fill="' + k.lin([[0, c.m2], [0.35, c.m2], [1, c.m]]) + '"/>' + oval(80, B, W0 * 0.54, 23, '#ffffff', ' opacity=".22"'); break;
    }
    if (!c.bib && !c.pat && !c.locket) o += oval(80, B + 2, W0 * 0.58, 24, c.face === 'soft' ? mix(c.b, c.w, 0.5) : mix(c.b, '#ffffff', c.dark ? 0.12 : 0.42));
    if (c.locket) o += oval(80, B + 4, W0 * 0.56, 22, mix(c.b, '#ffffff', 0.1)) + heart(80, y + (kit ? 7 : 13), kit ? 0.62 : 0.86, c.w);
    if (c.face === 'soft' && !kit) o += line('M66 ' + (B - 1) + 'q4 5 8 0M86 ' + (B - 1) + 'q4 5 8 0M76 ' + (B + 9) + 'q4 5 8 0', tint, 3.4);
    return o;
  }

  function tuft(k, type, c, a) {
    if (!type) return '';
    if (type === 4) { // a brush of a crest, standing up
      return soft('M-19 13C-22 2 -23 -4 -21 -9Q-15 -8 -12 -2C-13 -9 -12 -16 -8 -20Q-3 -17 -1 -9C1 -16 5 -21 11 -23Q14 -16 12 -8Q16 -12 22 -13C23 -5 22 4 18 13Z', k.tone(c.m, mix(c.m, INK, 0.35)), 2.4, ' transform="translate(80 ' + (a.T + 3) + ') scale(' + (a.W < 34 ? 0.86 : 1) + ')"');
    }
    var f = k.tone(c.b, c.s), y = a.T + 5;
    var d = type === 1 ? 'M-13 8C-17 -4 -14 -12 -8 -16C-7 -9 -4 -7 -2 -5C-1 -13 4 -18 11 -18C8 -12 11 -6 15 -3C15 1 14 5 13 8Z'
      : type === 2 ? 'M-9 8C-13 -6 -7 -17 7 -18C3 -13 4 -10 8 -8C12 -6 13 1 10 8Z'
      : 'M-19 9C-24 2 -18 -5 -12 -4C-13 -12 -3 -15 0 -9C4 -15 14 -11 12 -4C19 -4 23 3 18 9Z';
    return soft(d, f, 2, ' transform="translate(80 ' + y + ') scale(' + (a.W < 34 ? 0.85 : 1) + ')"');
  }

  function brows(type, a, mood, ink) {
    var y = a.E - 20 * a.e, l = 80 - a.dx, r = 80 + a.dx;
    if (mood === 'miss') return line('M' + (l - 7) + ' ' + y + 'Q' + (l - 1) + ' ' + (y - 6) + ' ' + (l + 6) + ' ' + (y - 5) + 'M' + (r + 7) + ' ' + y + 'Q' + (r + 1) + ' ' + (y - 6) + ' ' + (r - 6) + ' ' + (y - 5), ink, 3.6);
    switch (type) {
      case 1: return line('M' + (l - 6) + ' ' + (y + 1) + 'L' + (l + 5) + ' ' + (y - 1) + 'M' + (r + 6) + ' ' + (y - 3) + 'Q' + r + ' ' + (y - 8) + ' ' + (r - 6) + ' ' + (y - 4), ink, 4.2);
      case 2: return line('M' + (l - 6) + ' ' + (y + 1) + 'Q' + l + ' ' + (y - 5) + ' ' + (l + 6) + ' ' + y + 'M' + (r + 6) + ' ' + (y + 1) + 'Q' + r + ' ' + (y - 5) + ' ' + (r - 6) + ' ' + y, ink, 3.6);
      case 3: return dots([[l + 1, y - 1], [r - 1, y - 1]], ink, 7);
      case 5: return line('M' + (l - 9) + ' ' + (y - 2) + 'L' + (l + 7) + ' ' + (y + 5) + 'M' + (r + 9) + ' ' + (y - 2) + 'L' + (r - 7) + ' ' + (y + 5), ink, 5.4);
      case 4: return line('M' + (l - 6) + ' ' + y + 'L' + (l + 6) + ' ' + y + 'M' + (r - 6) + ' ' + y + 'L' + (r + 6) + ' ' + y, ink, 4.2);
      default: return '';
    }
  }

  function face(k, c, a, mood, opt) {
    var E = a.E, l = 80 - a.dx, r = 80 + a.dx, o = '', i = Array.isArray(c.i) ? c.i : [c.i, c.i];
    var ink = mix(c.s, INK, c.dark ? 0.3 : 0.55), lit = '#ffeed3';
    // cheeks
    var cx = a.dx + 13.5, cy = E + 15, type = mood === 'happy' ? 0 : c.cheek || 0;
    if (type === 1) o += dots([[80 - cx - 4, cy - 1], [80 - cx + 2, cy + 3], [80 - cx + 3, cy - 4], [80 + cx + 4, cy - 1], [80 + cx - 2, cy + 3], [80 + cx - 3, cy - 4]], '#ff9f8f', 3.6);
    else if (type === 3) o += heart(80 - cx, cy - 3, 0.62, '#ff8fa5') + heart(80 + cx, cy - 3, 0.62, '#ff8fa5');
    else if (type === 2) o += line('M' + (80 - cx - 4) + ' ' + cy + 'a3.2 3.2 0 1 1 3.2 3.2M' + (80 + cx + 4) + ' ' + cy + 'a3.2 3.2 0 1 0 -3.2 3.2', '#ff7f9c', 3);
    else o += oval(80 - cx, cy, 6.8, 4.6, '#ff8f9f', ' opacity="' + (c.dark ? 0.6 : 0.72) + '"') + oval(80 + cx, cy, 6.8, 4.6, '#ff8f9f', ' opacity="' + (c.dark ? 0.6 : 0.72) + '"');
    // whiskers
    var wx = a.H - 7, wc = c.dark ? '#f3e6e0' : mix(c.s, INK, 0.32), wh = 'M' + r1(80 - wx) + ' ' + (E + 15) + 'Q' + r1(80 - wx - 9) + ' ' + (E + 12) + ' ' + r1(80 - wx - 17) + ' ' + (E + 13) + 'M' + r1(80 - wx) + ' ' + (E + 21) + 'Q' + r1(80 - wx - 9) + ' ' + (E + 22) + ' ' + r1(80 - wx - 15) + ' ' + (E + 26);
    o += line(wh, wc, 2.2, ' opacity=".75"') + mirror(line(wh, wc, 2.2, ' opacity=".75"'));
    o += brows(c.brow, a, mood, c.dark ? mix(c.b, '#ffffff', 0.42) : c.pat === 'cow' ? '#8d8aa0' : mix(c.s, INK, 0.45));
    // eyes
    if (mood === 'happy') {
      var arc = function (x) { return 'M' + (x - 9) + ' ' + (E + 3) + 'Q' + x + ' ' + (E - 12) + ' ' + (x + 9) + ' ' + (E + 3); };
      var on = function (side) { return c.dark && !(c.pat === 'split' && side) || c.face === 'mask' && c.m === '#80574b' || c.pat === 'cow' && side === 0 ? lit : INK; };
      o += line(arc(l), on(0), 5.5) + (c.fringe ? '' : line(arc(r), on(1), 5.5)); // one eye may be behind the hair
    } else {
      var rx = 11.4 * a.e, ry = 13.4 * a.e, up = mood === 'miss', rim = function (x, col) { return oval(x, E, rx + 2.6, ry + 2.4, mix(col, '#ffffff', 0.35)); };
      var needs = function (side) { return c.rim || c.dark || c.face === 'mask' && c.m === '#80574b' || c.pat === 'cow' && side === 0; };
      o += g((needs(0) ? rim(l, i[0]) : '') + (needs(1) ? rim(r, i[1]) : '') + eye(l, E, rx, ry, i[0], up) + (c.fringe ? '' : eye(r, E, rx, ry, i[1], up)), '', 'ba-blink', origin(80, E + 2));
    }
    // nose and mouth
    var ny = E + 13, my = E + 20, mc = c.dark && !c.face && c.pat !== 'split' ? '#1f1a30' : mix(INK, '#7a3040', 0.45);
    if (c.face === 'mask' && c.m === '#80574b') mc = '#33201f';
    if (opt.drink) o += oval(82, my + 2.5, 4, 3.4, '#8c1f45');
    else if (mood === 'happy') {
      o += path('M72 ' + my + 'C76 ' + (my + 3) + ' 84 ' + (my + 3) + ' 88 ' + my + 'C89 ' + (my + 9) + ' 85 ' + (my + 14) + ' 80 ' + (my + 14) + 'C75 ' + (my + 14) + ' 71 ' + (my + 9) + ' 72 ' + my + 'Z', '#8c1f45') + oval(80, my + 10, 4.6, 3, '#ff8aa0');
      o += line('M69.5 ' + (my - 1) + 'Q75 ' + (my + 5) + ' 80 ' + (my - 0.5) + 'Q85 ' + (my + 5) + ' 90.5 ' + (my - 1), mc, 3);
    } else if (mood === 'miss') o += line('M74.5 ' + my + 'Q77 ' + (my + 4) + ' 80 ' + (my + 0.5) + 'Q83 ' + (my + 4) + ' 85.5 ' + my, mc, 3);
    else {
      if (c.mouth === 'blep') o += path('M76.5 ' + (my + 2) + 'H84.5V' + (my + 6.5) + 'C84.5 ' + (my + 11.5) + ' 76.5 ' + (my + 11.5) + ' 76.5 ' + (my + 6.5) + 'Z', '#ff8aa0');
      if (c.mouth === 'fang') o += path('M85 ' + (my + 2.5) + 'L89 ' + (my + 1) + 'L88 ' + (my + 7.5) + 'Z', '#fff', ' stroke="#fff" stroke-width="1.4" stroke-linejoin="round"');
      o += c.mouth === 'side' ? line('M72 ' + (my + 1) + 'Q76 ' + (my + 5.5) + ' 80 ' + (my + 0.5) + 'Q85.5 ' + (my + 7) + ' 91 ' + (my - 1.5), mc, 3)
        : line('M71 ' + my + 'Q75.5 ' + (my + 6.5) + ' 80 ' + (my + 0.5) + 'Q84.5 ' + (my + 6.5) + ' 89 ' + my, mc, 3);
    }
    o += path('M74 ' + (ny - 1.5) + 'C74 ' + (ny - 4.5) + ' 86 ' + (ny - 4.5) + ' 86 ' + (ny - 1.5) + 'C86 ' + (ny + 1.5) + ' 82.5 ' + (ny + 5) + ' 80 ' + (ny + 5) + 'C77.5 ' + (ny + 5) + ' 74 ' + (ny + 1.5) + ' 74 ' + (ny - 1.5) + 'Z', c.n) + oval(77.6, ny - 1.6, 1.8, 0.9, '#fff', ' opacity=".7"');
    return o;
  }

  // ---- paws. A soft capsule with a (sometimes white) end. pads: the paw is turned to the viewer.
  function arm(c, x1, y1, x2, y2, w, pads, bend) {
    var main = c.arm || mix(c.b, c.s, 0.55), sock = c.socks ? colour(c, c.socks) : main, out, dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    var mx = (x1 + x2) / 2 - uy * (bend || 0), my = (y1 + y2) / 2 + ux * (bend || 0);
    out = line('M' + r1(x1) + ' ' + r1(y1) + 'Q' + r1(mx) + ' ' + r1(my) + ' ' + r1(x2) + ' ' + r1(y2), main, w);
    if (c.pat === 'tabby' && !c.socks) out += line('M' + r1(mx - uy * w * 0.34) + ' ' + r1(my + ux * w * 0.34) + 'L' + r1(mx + uy * w * 0.34) + ' ' + r1(my - ux * w * 0.34), c.m, 4);
    if (c.pat === 'zebra') out += line([0.3, 0.62].map(function (t) { var px = x1 + dx * t - uy * (bend || 0) * 0.5, py = y1 + dy * t + ux * (bend || 0) * 0.5; return 'M' + r1(px - uy * w * 0.36) + ' ' + r1(py + ux * w * 0.36) + 'L' + r1(px + uy * w * 0.36) + ' ' + r1(py - ux * w * 0.36); }).join(''), c.m, w > 16 ? 4.6 : 3.8);
    out += dot(x2, y2, w * 0.56, c.socks ? mix(sock, c.socks === 'w' ? c.s : INK, 0.06) : main);
    var ang = Math.atan2(uy, ux) * 180 / Math.PI - 90, z = w / 18;
    if (pads) out += g(oval(0, -0.5, 4.6, 3.8, '#ff9fae') + dots([[-5.4, 3.4], [0, 6.2], [5.4, 3.4]], '#ff9fae', 3.7), 'translate(' + r1(x2) + ' ' + r1(y2) + ') rotate(' + r1(ang) + ') scale(' + r1(z * 100) / 100 + ')');
    else out += g(line('M-3 4.6V8.2M3 4.6V8.2', c.socks ? mix(sock, INK, c.socks === 'w' ? 0.28 : 0.4) : mix(c.s, INK, 0.25), 2.2), 'translate(' + r1(x2) + ' ' + r1(y2) + ') rotate(' + r1(ang) + ') scale(' + r1(z * 100) / 100 + ')');
    return out;
  }
  function arms(k, c, a, mood, drink) {
    var kit = a.W < 34, w = kit ? 14.5 : 18, sx = 80 - a.W * (kit ? 0.72 : 0.74), sy = a.C + (kit ? 5 : 9), L, R;
    if (drink) { L = arm(c, sx, sy, 80 - (kit ? 12 : 16.5), a.C + (kit ? 16 : 27), w, false, kit ? 5 : 9); return L + mirror(L); }
    if (mood === 'happy') {
      L = g(arm(c, sx, sy + 2, 80 - a.H - (kit ? 1 : 5), a.C - (kit ? 9 : 13), w, true, -3), '', 'ba-flap', origin(sx, sy + 2));
      return L + mirror(L);
    }
    if (mood === 'miss') { L = arm(c, sx, sy, 80 - (kit ? 7.5 : 9.5), a.C + (kit ? 9 : 15), w, false, kit ? 4 : 9); return L + mirror(L); }
    L = arm(c, sx, sy, 80 - a.W * (kit ? 0.5 : 0.4), kit ? 173 : a.B - 5, w, false, 3);
    return L + mirror(L);
  }
  function feet(k, c, a) {
    var kit = a.W < 34, s = kit ? 0.8 : 1, fill = c.socks ? colour(c, c.socks) : c.b, dark = c.socks === 'w' ? mix(c.w, c.s, 0.4) : c.socks ? mix(fill, INK, 0.2) : c.s;
    var toe = mix(dark, INK, 0.3), f = k.tone(fill, dark, { cy: 0.2 });
    var one = function (x) { return g(path('M-18 -5C-18 -14 -9 -18 0 -18C9 -18 18 -14 18 -5C18 1 11 2 0 2C-11 2 -18 1 -18 -5Z', f) + line('M-5.5 -4V-9M5.5 -4V-9', toe, 2.4), 'translate(' + r1(x) + ' 190) scale(' + s + ')'); };
    var d = kit ? 17 : a.W * 0.52;
    return one(80 - d) + one(80 + d);
  }

  function bubble(k, a) {
    var y = Math.max(19, a.T - 25), x = 143;
    return g(dots([[121, y + 28]], '#fff', 5.5) + dots([[127, y + 20]], '#fff', 8.5) + oval(x, y, 20, 19, '#fff') + heart(x, y - 4, 0.95, '#f2527c'), '', 'ba-think');
  }

  function catBody(k, L, o) {
    var c = L.c, kitten = o.size === 'kitten', a = BUILDS[kitten ? 'kitten' : c.build], mood = o.mood, wear = o.wear;
    var out = '', bd = bodyD(a, c.fluffy);
    out += tail(k, c, a, kitten);
    out += path(bd, k.tone(c.b, c.s, { cy: 0.2, r: 0.82 }));
    var bm = bodyMarks(c, a, k);
    if (bm) out += '<g clip-path="' + k.clip(bd) + '">' + bm + '</g>' + seam(k, c, bd, 0, 80);
    out += feet(k, c, a) + wrapTail(c, a, kitten);
    if (c.fluffy && c.fluffy !== 'cloud') out += ruff(k, c, a);
    if (c.mane) out += mane(k, c, a);
    // resting paws lie under a scarf; raised or folded ones go over it
    var early = mood === 'idle' && !o.drink, paws = arms(k, c, a, mood, o.drink), neck = wearable(k, wear, a, c, 'neck');
    out += early || kitten && wear === 'bandana' && mood === 'miss' ? paws + neck : neck;
    out += catHead(k, c, a, mood, wear, o);
    if (!early && !(kitten && wear === 'bandana' && mood === 'miss')) out += paws;
    if (o.drink) {
      var gx = kitten ? 12.5 : 17, gy = a.C + (kitten ? 17.5 : 29), pc = c.socks ? mix(colour(c, c.socks), c.socks === 'w' ? c.s : INK, 0.06) : c.arm || mix(c.b, c.s, 0.55), pr = kitten ? 6 : 7.6;
      out += glass(k, 80, a.C + (kitten ? 25 : 42), kitten ? 0.92 : 1.3, 82, a.E + 22.5) + oval(80 - gx + 1, gy, pr, pr * 0.8, pc) + oval(80 + gx - 1, gy, pr, pr * 0.8, pc);
    }
    return [out, a];
  }
  // The half-and-half coat: keeps the dark base from showing as a hairline around the light half.
  function seam(k, c, d, x, w) {
    return c.pat === 'split' ? '<g clip-path="' + k.clip('M' + x + ' 0H' + (x + w) + 'V200H' + x + 'Z') + '"><path d="' + d + '" fill="none" stroke="' + c.m + '" stroke-width="1"/></g>' : '';
  }
  function catHead(k, c, a, mood, wear, o) {
    var hd = headD(a, c.fluffy), hm = headMarks(c, a, k), coat = k.tone(c.b, c.s), hat = wear === 'straw-hat' || wear === 'leaf-crown', out = '';
    out += g(ear(k, c, a, 'L', mood), '', 'oa-ear', origin(80 - a.H * 0.6, a.T + 14)) + mirror(ear(k, c, a, 'R', mood));
    if (!hat) out += tuft(k, c.tuft, c, a);
    out += path(hd, coat);
    if (hm) out += '<g clip-path="' + k.clip(hd) + '">' + hm + '</g>' + seam(k, c, hd, 84, 80);
    out += oval(80 - a.H * 0.5, a.T + 15, 8, 4.5, '#fff', ' opacity="' + (c.dark ? 0.2 : 0.4) + '" transform="rotate(-36 ' + r1(80 - a.H * 0.5) + ' ' + (a.T + 15) + ')"');
    out += ear(k, c, a, 'L', mood, true) + (c.flop ? '' : mirror(ear(k, c, a, 'R', mood, true)));
    out += face(k, c, a, mood, o || {});
    if (c.fringe) out += fringe(k, c, a);
    return out + wearable(k, wear, a, c, 'head');
  }
  // A ring of thick locks all around the face. It lies over the chest and under a scarf.
  function mane(k, c, a) {
    var cy = (a.T + a.C) / 2 + 3, rx = a.H + 4, ry = (a.C - a.T) / 2 + 8;
    return path(lobes(80, cy, rx + 3, ry + 3, 15, 0.1, 1.2), c.m2) + path(lobes(80, cy - 1, rx, ry, 15, 0.31, 1.18), k.tone(c.m, mix(c.m, c.m2, 0.8), { r: 0.8, e: 0.72 }));
  }
  // Long hair that falls over one eye.
  function fringe(k, c, a) {
    var tf = ' transform="translate(80 ' + r1(a.T) + ') scale(' + r1(a.H / 51 * 100) / 100 + ')"';
    var d = 'M-33 13C-29 0 -13 -8 8 -8C29 -7 43 3 47 18C50 32 49 43 44 53C42 48 40 45 37 43C37 50 34 57 28 61C27 55 25 51 22 48C21 53 18 57 12 58C13 50 11 42 4 35C3 32 1 29 -1 27C-3 31 -8 33 -13 33C-11 29 -12 25 -15 21C-19 25 -26 26 -32 24C-30 20 -31 17 -33 13Z';
    return path(d, c.s, ' opacity=".55" transform="translate(80 ' + r1(a.T + 4) + ') scale(' + r1(a.H / 51 * 100) / 100 + ')"') + soft(d, k.tone(mix(c.m, c.b, 0.42), mix(c.m, c.b, 0.06), { cx: 0.36, cy: 0.2, r: 0.95, e: 0.62, w: 0.24 }), 2, tf) +
      line('M10 1C20 11 26 24 25 38M25 3C35 12 40 24 39 36M-4 0C3 7 8 16 9 27M-18 4C-14 9 -13 14 -15 18', mix(c.m, '#d98a2a', 0.34), 2.4, tf);
  }
  function ruff(k, c, a) {
    var w = a.W * 0.78, y = a.C - 8, h = a.W < 34 ? 17 : 27, f = c.bib ? c.w : mix(c.b, '#ffffff', 0.5);
    return soft('M' + r1(80 - w) + ' ' + y + 'C' + r1(80 - w) + ' ' + r1(y + h * 0.4) + ' ' + r1(80 - w * 0.8) + ' ' + r1(y + h * 0.6) + ' ' + r1(80 - w * 0.62) + ' ' + r1(y + h * 0.78) +
      'L' + r1(80 - w * 0.46) + ' ' + r1(y + h * 0.66) + 'L' + r1(80 - w * 0.3) + ' ' + r1(y + h) + 'L' + r1(80 - w * 0.14) + ' ' + r1(y + h * 0.86) + 'L80 ' + r1(y + h * 1.2) +
      'L' + r1(80 + w * 0.14) + ' ' + r1(y + h * 0.86) + 'L' + r1(80 + w * 0.3) + ' ' + r1(y + h) + 'L' + r1(80 + w * 0.46) + ' ' + r1(y + h * 0.66) + 'L' + r1(80 + w * 0.62) + ' ' + r1(y + h * 0.78) +
      'C' + r1(80 + w * 0.8) + ' ' + r1(y + h * 0.6) + ' ' + r1(80 + w) + ' ' + r1(y + h * 0.4) + ' ' + r1(80 + w) + ' ' + y + 'Z', f, 4);
  }
  // Orange juice. x, y is the foot of the glass; the straw ends at (mx, my).
  function glass(k, x, y, s, mx, my) {
    var top = y - 31 * s, tx = mx == null ? x + 7 * s : mx, ty = my == null ? top - 15 * s : my, bx = x + 1.5 * s, w = 12.5 * s, f = 9.6 * s;
    var d = 'M' + r1(bx - 3 * s) + ' ' + r1(y - 6 * s) + 'L' + r1(x + 5 * s) + ' ' + r1(top - 3 * s) + 'L' + r1(tx) + ' ' + r1(ty);
    var cup = function (t, inset) { return 'M' + r1(x - w + inset) + ' ' + r1(t) + 'L' + r1(x - f + inset * 0.7) + ' ' + r1(y - 3 * s) + 'Q' + r1(x - f + inset * 0.7) + ' ' + r1(y) + ' ' + r1(x - f + 3 * s) + ' ' + r1(y) + 'H' + r1(x + f - 3 * s) + 'Q' + r1(x + f - inset * 0.7) + ' ' + r1(y) + ' ' + r1(x + f - inset * 0.7) + ' ' + r1(y - 3 * s) + 'L' + r1(x + w - inset) + ' ' + r1(t) + 'Z'; };
    return path(cup(top, 0), '#eaf7fb', ' opacity=".95"') + path(cup(top + 7 * s, 1.6 * s), k.tone('#ffa63a', '#ef7f17', { cx: 0.4, cy: 0.3 })) +
      line(d, '#fff', r1(4.4 * s)) + '<path d="' + d + '" fill="none" stroke="#f2527c" stroke-width="' + r1(4.4 * s) + '" stroke-dasharray="' + r1(4 * s) + ' ' + r1(5 * s) + '"/>' +
      g(dot(0, 0, 8.4, '#ff9a2e') + dot(0, 0, 6.6, '#ffe7b0') + line('M0 -5.2V5.2M-4.5 -2.6L4.5 2.6M-4.5 2.6L4.5 -2.6', '#ffb04d', 1.6), 'translate(' + r1(x - w + 1.5 * s) + ' ' + r1(top + 1 * s) + ') scale(' + r1(s * 100) / 100 + ')') +
      line('M' + r1(x - w * 0.42) + ' ' + r1(top + 13 * s) + 'V' + r1(y - 8 * s), '#fff', r1(2.6 * s), ' opacity=".75"');
  }

  function cat(opts) {
    opts = opts || {};
    var o = { size: opts.size === 'kitten' ? 'kitten' : 'grown', mood: opts.mood || 'idle', wear: opts.wear || null, drink: !!opts.drink };
    var L = look(opts.variant), k = new Kit(), res = catBody(k, L, o), a = res[1];
    var body = g(res[0], '', o.mood === 'happy' ? 'ba-hop' : 'ba-tilt', origin(80, 190));
    if (o.mood === 'miss') body += bubble(k, a);
    return k.svg(160, 200, 'ba-char oa-cat oa-' + o.size + ' oa-mood-' + o.mood, ground(80, 190, a.W + 8, 7) + body, ' style="--ba-d:' + L.delay + 's"');
  }

  // ---- wearables, drawn from the cat's own measurements. part: 'neck' goes under the chin, 'head' on top of everything.
  function wearable(k, id, a, c, part) {
    if (!id) return '';
    var H = a.H, s = H / 51, top = a.T, y, i, d, w = a.W, o = '';
    if (part === 'neck') {
      y = a.C - 7; w = a.W * (a.W < 34 ? 1.02 : 0.86);
      var h = a.W < 34 ? 0.72 : 1, band = 'M' + r1(80 - w) + ' ' + r1(y) + 'C' + r1(80 - w * 0.7) + ' ' + r1(y + 17 * h) + ' ' + r1(80 + w * 0.7) + ' ' + r1(y + 17 * h) + ' ' + r1(80 + w) + ' ' + r1(y);
      if (id === 'bandana') {
        var p = w * 0.8, yb = y + 7 * h, tip = y + 40 * h;
        o = soft('M' + r1(80 - p) + ' ' + r1(yb) + 'Q80 ' + r1(yb + 11 * h) + ' ' + r1(80 + p) + ' ' + r1(yb) + 'Q' + r1(80 + p * 0.55) + ' ' + r1(tip - 10 * h) + ' 80 ' + r1(tip) + 'Q' + r1(80 - p * 0.55) + ' ' + r1(tip - 10 * h) + ' ' + r1(80 - p) + ' ' + r1(yb) + 'Z', k.tone('#ee3f63', '#b81f4c', { cx: 0.4, cy: 0.1 }), 4) +
          line(band, '#b81f4c', 11 * h) + line(band, '#f2527c', 8.4 * h, ' transform="translate(-.4 -1)"') +
          dots([[80 - p * 0.5, yb + 13 * h], [80 + p * 0.5, yb + 13 * h], [80, yb + 13 * h], [80 - p * 0.24, yb + 21 * h], [80 + p * 0.24, yb + 21 * h], [80, yb + 27 * h]], '#fff1dc', 4 * h);
      }
      if (id === 'scarf') {
        var tx = 80 + w * 0.46, ty = y + 11 * h;
        o = g(path('M-8 0L8 0L10.5 32L-9 32Z', k.tone('#ff9a2e', '#d96c12')) + '<path d="M-7.7 8.5L8.6 8.5M-8.2 20.5L9.4 20.5" stroke="#fff3df" stroke-width="5"/>' + line('M-6.5 33v4.5M.5 33v5.5M7.5 33v4.5', '#ff9a2e', 3.8), 'translate(' + r1(tx) + ' ' + r1(ty) + ') rotate(-8) scale(' + r1(h * 100) / 100 + ')') +
          line(band, '#d96c12', 16 * h) + line(band, '#ff9a2e', 12.4 * h, ' transform="translate(-.5 -1.4)"') +
          '<path d="' + band + '" fill="none" stroke="#fff3df" stroke-width="' + r1(12.4 * h) + '" stroke-dasharray="6 13" stroke-dashoffset="-7" transform="translate(-.5 -1.4)"/>' +
          '<rect x="-10" y="-9" width="20" height="18" rx="7.5" fill="' + k.tone('#ffb155', '#e07a1c') + '" transform="translate(' + r1(tx) + ' ' + r1(y + 8 * h) + ') rotate(-12) scale(' + h + ')"/>';
      }
      return o;
    }
    switch (id) {
      case 'straw-hat':
        return g(strawHat(k), 'translate(80 ' + r1(top + 11 * s) + ') rotate(-5) scale(' + r1(s * 100) / 100 + ')');
      case 'shades': {
        var r = 16.4 * a.e, l = 80 - a.dx - 0.5, q = 80 + a.dx + 0.5, ey = a.E + 0.5, rr = r * 0.94;
        var lens = function (x) { return 'M' + r1(x - r) + ' ' + r1(ey - rr * 0.5) + 'Q' + r1(x - r) + ' ' + r1(ey - rr * 0.95) + ' ' + r1(x - r * 0.5) + ' ' + r1(ey - rr * 0.95) + 'H' + r1(x + r * 0.5) + 'Q' + r1(x + r) + ' ' + r1(ey - rr * 0.95) + ' ' + r1(x + r) + ' ' + r1(ey - rr * 0.5) + 'C' + r1(x + r) + ' ' + r1(ey + rr * 0.62) + ' ' + r1(x + r * 0.62) + ' ' + r1(ey + rr) + ' ' + r1(x) + ' ' + r1(ey + rr) + 'C' + r1(x - r * 0.62) + ' ' + r1(ey + rr) + ' ' + r1(x - r) + ' ' + r1(ey + rr * 0.62) + ' ' + r1(x - r) + ' ' + r1(ey - rr * 0.5) + 'Z'; };
        var glassy = k.lin([[0, '#2a2350'], [0.45, '#5a3377'], [1, '#ff8a5c']]), rims = lens(l) + lens(q);
        return line('M' + r1(l - r) + ' ' + r1(ey - 6) + 'L' + r1(80 - H + 1) + ' ' + r1(ey - 9) + 'M' + r1(q + r) + ' ' + r1(ey - 6) + 'L' + r1(80 + H - 1) + ' ' + r1(ey - 9), '#b81f4c', 5) +
          path(lens(l), glassy, ' opacity=".93"') + path(lens(q), glassy, ' opacity=".93"') +
          line('M' + r1(l + r) + ' ' + r1(ey - 6) + 'Q80 ' + r1(ey - 11) + ' ' + r1(q - r) + ' ' + r1(ey - 6), '#f0415f', 5) +
          line(rims, '#b81f4c', 4.6, ' transform="translate(.4 1.2)"') + line(rims, '#f0415f', 4) +
          line('M' + r1(l - r * 0.52) + ' ' + r1(ey + 1) + 'l7 -9M' + r1(l - r * 0.2) + ' ' + r1(ey + 4) + 'l4.5 -6M' + r1(q - r * 0.52) + ' ' + r1(ey + 1) + 'l7 -9M' + r1(q - r * 0.2) + ' ' + r1(ey + 4) + 'l4.5 -6', '#fff', 3, ' opacity=".85"');
      }
      case 'flower':
        return g(bloom(k), 'translate(' + r1(80 + H * 0.68) + ' ' + r1(top + 9 * s) + ') rotate(14) scale(' + r1(s * 90) / 100 + ')');
      case 'leaf-crown': {
        var A0 = [80 - H * 0.8, top + 22 * s], A1 = [80, top - 9 * s], n = 11, back = '', front = '';
        for (i = 0; i <= n; i++) {
          var t = i / n, u = 1 - t, X = u * u * A0[0] + 2 * u * t * A1[0] + t * t * (160 - A0[0]), Y = u * u * A0[1] + 2 * u * t * A1[1] + t * t * A0[1];
          var slope = Math.atan2(2 * u * (A1[1] - A0[1]) + 2 * t * (A0[1] - A1[1]), 2 * u * (A1[0] - A0[0]) + 2 * t * (160 - A0[0] - A1[0])) * 180 / Math.PI, dir = t < 0.5 ? 0 : 180;
          back += leaf(X, Y, 19 * s, r1(slope + dir + (t < 0.5 ? -42 : 42)), i % 2 ? '#2f8a53' : '#3e9a5c');
          front += leaf(X, Y + 1, 17 * s, r1(slope + dir + (t < 0.5 ? 24 : -24)), i % 2 ? '#74c475' : '#56b06a');
        }
        var P1 = function (t) { var u = 1 - t; return [u * u * A0[0] + 2 * u * t * A1[0] + t * t * (160 - A0[0]), u * u * A0[1] + 2 * u * t * A1[1] + t * t * A0[1]]; };
        var b1 = P1(0.24), b2 = P1(0.76), mid = P1(0.5);
        return back + front + g(blossom(), 'translate(' + r1(b1[0]) + ' ' + r1(b1[1]) + ') scale(' + r1(0.3 * s * 100) / 100 + ')') + g(blossom(), 'translate(' + r1(b2[0]) + ' ' + r1(b2[1]) + ') rotate(30) scale(' + r1(0.3 * s * 100) / 100 + ')') +
          mini(k, 'orange', mid[0], mid[1] - 1, 9 * s);
      }
    }
    return '';
  }

  // Straw hat, origin at the middle of the brim.
  function strawHat(k) {
    return oval(0, 1.5, 42, 10.5, '#d39a3c') + oval(0, 0, 42, 10, k.tone('#ffdf8e', '#edb755', { cy: 0.2, r: 0.85, e: 0.6, w: 0.2 })) +
      line('M-34 1.5Q-20 7.5 0 7.5T34 1.5M-28 -3.5Q-20 -6 -12 -7M28 -3.5Q20 -6 12 -7', '#dca544', 2.2, ' stroke-dasharray="5 4"') +
      path('M-23 -1C-24 -20 -15 -29 0 -29C15 -29 24 -20 23 -1Q0 6 -23 -1Z', k.tone('#ffe49c', '#edb755')) +
      line('M-15 -20Q0 -14 15 -20M-9 -26Q0 -23 9 -26', '#dca544', 2.2, ' stroke-dasharray="5 4"') +
      path('M-23 -1C-23.4 -5 -23 -8 -22.4 -10.5Q0 -4 22.4 -10.5C23 -8 23.4 -5 23 -1Q0 6 -23 -1Z', k.tone('#f2527c', '#c42a57', { cy: 0.1 }));
  }
  // A big soft summer flower with two leaves, about 36 wide.
  function bloom(k) {
    var p = '', i;
    for (i = 0; i < 5; i++) p += '<path d="M0 2C-12 -3 -13 -19 -4 -20.5C-2 -21 -1 -19.5 0 -18C1 -19.5 2 -21 4 -20.5C13 -19 12 -3 0 2Z" fill="' + (i % 2 ? '#ff7fa6' : '#ff8fb2') + '" transform="rotate(' + (i * 72) + ')"/>';
    var veins = '';
    for (i = 0; i < 5; i++) veins += '<path d="M0 -5V-13" stroke="#e8487a" stroke-width="2.6" stroke-linecap="round" transform="rotate(' + (i * 72) + ')"/>';
    return leaf(6, 8, 24, 28, '#3e9a5c') + leaf(-6, 8, 22, 148, '#2c7a4b') + p + veins + dot(0, 0, 5.4, k.tone('#ffe066', '#f5b02e')) + dots([[-1.6, -1.4], [1.8, 0.4], [-0.6, 2]], '#fff6cf', 1.6);
  }
  // Orange blossom, five petals, about 50 wide, centred.
  function blossom() {
    var p = '';
    for (var i = 0; i < 5; i++) p += '<path d="M0 0C-13 -7 -13 -25 0 -27C13 -25 13 -7 0 0Z" fill="' + (i < 2 || i === 4 ? '#ffffff' : '#fbe9dc') + '" transform="rotate(' + (i * 72) + ')"/>';
    return p + dot(0, 0, 7.5, '#ffc93f') + dots([[-2, -2], [2.6, 0.5], [-0.5, 3]], '#f29a1f', 2.4);
  }

  // ---------------------------------------------------------------- the orange tree

  var LEAF = '#3e9a5c', LEAF_L = '#74c475', HOLLOW = '#1c5237';

  // A leafy cloud: an oval cut into soft lobes.
  function lobes(cx, cy, rx, ry, n, turn, amp) {
    var d = '', i, a = amp || 1.24;
    for (i = 0; i <= n; i++) {
      var t = (i / n) * Math.PI * 2 + (turn || 0), u = ((i - 0.5) / n) * Math.PI * 2 + (turn || 0), q = i % 2 ? a : a * 1.05;
      d += i ? 'Q' + r1(cx + rx * q * Math.cos(u)) + ' ' + r1(cy + ry * q * Math.sin(u)) + ' ' + r1(cx + rx * Math.cos(t)) + ' ' + r1(cy + ry * Math.sin(t)) : 'M' + r1(cx + rx * Math.cos(t)) + ' ' + r1(cy + ry * Math.sin(t));
    }
    return d + 'Z';
  }
  // dark, middle and light green of a crown, and its scattered leaves
  var GREENS = [
    { d: '#2f8350', dd: '#24693f', m: '#45a463', l: '#5bb56e', ll: '#3e9a5c', on: '#69bd74', off: '#2b7b49' },
    { d: '#3f8a4a', dd: '#2f703c', m: '#5caa55', l: '#7abf62', ll: '#54a052', on: '#93cf70', off: '#377f44' },
    { d: '#277a5a', dd: '#1d6148', m: '#3a9a70', l: '#54b085', ll: '#338f68', on: '#6cc298', off: '#226f52' }
  ];
  function puff(k, cx, cy, rx, ry, n, turn, kind, pal) {
    var c = GREENS[pal || 0], f = kind === 'dark' ? k.tone(c.d, c.dd) : kind === 'light' ? k.tone(c.l, c.ll, { r: 0.7, e: 0.62, w: 0.16 }) : k.tone(c.m, c.d, { r: 0.78, e: 0.7, w: 0.12 });
    return path(lobes(cx, cy, rx, ry, n, turn), f);
  }
  // Many leaves of one colour in a single path. Each is [x, y, turn, length].
  function leaves(list, col, more) {
    var d = '';
    list.forEach(function (p) {
      var t = p[2] * Math.PI / 180, c = Math.cos(t) * p[3], s = Math.sin(t) * p[3], at = function (u, v) { return r1(p[0] + u * c - v * s) + ' ' + r1(p[1] + u * s + v * c); };
      d += 'M' + at(0, 0) + 'C' + at(0.2, -0.42) + ' ' + at(0.75, -0.4) + ' ' + at(1, 0) + 'C' + at(0.75, 0.3) + ' ' + at(0.2, 0.3) + ' ' + at(0, 0) + 'Z';
    });
    return path(d, col, more);
  }
  // Little pairs of leaves that catch the light: [x, y, turn, length].
  function sprigs(list, col) {
    var all = [];
    list.forEach(function (p) { var l = p[3] || 15; all.push([p[0], p[1], p[2], l], [p[0], p[1], p[2] + 62, l * 0.86]); });
    return leaves(all, col);
  }
  function trunk(k) {
    var f = k.tone('#a06d47', '#7a4c30', { cx: 0.3, cy: 0.4, r: 0.8, e: 0.55, w: 0.2 });
    return path('M99 313C111 306 115 288 114 262C113 238 104 222 84 204L98 194C112 204 121 212 127 224C133 210 145 200 160 190L172 202C154 216 147 236 147 262C147 288 151 306 163 313C150 309 143 311 137 314C131 309 122 309 117 314C112 310 106 310 99 313Z', f) +
      line('M125 296C128 280 127 262 124 246M137 276C138 264 138 252 141 240M121 268C122 262 121 256 120 250', '#6b432a', 3.2, ' opacity=".55"');
  }
  // Oranges hang around the rim of the crown, never over the hollow.
  var HANG = [
    [[44, 104], [70, 186], [196, 188], [222, 120], [98, 40], [168, 34]],
    [[36, 138], [58, 74], [92, 198], [206, 172], [214, 90], [136, 28]],
    [[52, 160], [40, 92], [124, 30], [196, 58], [224, 146], [176, 200]],
    [[72, 56], [34, 124], [66, 178], [186, 196], [226, 112], [140, 27]]
  ];
  var BLOOMS = [[[208, 70], [28, 138]], [[218, 128], [40, 108]], [[206, 88], [74, 196]], [[222, 82], [44, 86]]];

  function treeFoot(k) {
    return ground(131, 311, 62, 8) + path('M72 313Q74 303 80 300Q82 306 85 309Q88 299 95 295Q96 304 99 310L104 313ZM158 313Q162 303 169 300Q170 306 172 309Q176 302 183 299Q184 307 188 313Z', '#5f9f4a') + trunk(k);
  }

  // The trees of a round. Who sits in them is a secret, so nothing here may depend on the cat: only leaves, blossom and
  // oranges differ from one look to the next. o oranges, b blossoms, g the green of the crown.
  // Everything keeps clear of the hollow, and open and closed trees share all but the four leafy lids in front of it.
  var LOOKS = [
    { g: 0, o: [[48, 88], [40, 146], [70, 194], [196, 190], [222, 116], [138, 24]], b: [[212, 72], [28, 112]] },
    { g: 1, o: [[34, 134], [212, 66], [96, 204], [220, 162]], b: [[50, 82], [122, 24], [172, 206], [228, 112], [50, 180], [144, 34]] },
    { g: 2, o: [[50, 76], [36, 122], [54, 174], [124, 26], [214, 84], [222, 142], [166, 204], [102, 206]], b: [[144, 36], [206, 180]] },
    { g: 0, o: [[210, 66], [226, 132], [116, 28], [84, 202], [32, 104]], b: [[56, 72], [50, 160], [184, 198], [142, 26], [214, 172]] },
    { g: 1, o: [[42, 90], [36, 150], [130, 24], [208, 62], [226, 110], [198, 188], [126, 208]], b: [[66, 186], [222, 156]] },
    { g: 2, o: [[56, 70], [30, 124], [80, 198], [214, 170], [224, 96], [142, 28]], b: [[118, 24], [48, 170], [150, 208], [208, 58]] }
  ];
  function secretTree(n, open) {
    var S = LOOKS[((n % 6) + 6) % 6], p = S.g, G = GREENS[p], k = new Kit(), i, front = '', deco = '';
    var crown = puff(k, 66, 146, 48, 46, 9, 0.2, 'dark', p) + puff(k, 196, 146, 48, 46, 9, 0.5, 'dark', p) + puff(k, 130, 170, 66, 40, 11, 0, 'dark', p) + puff(k, 131, 74, 62, 52, 11, 0.3, '', p) +
      puff(k, 60, 108, 44, 46, 9, 0.9, '', p) + puff(k, 202, 106, 44, 46, 9, 0.1, '', p) + path(lobes(130, 126, 62, 56, 11, 0.2, 1.1), HOLLOW) + path(lobes(130, 118, 44, 36, 9, 0, 1.12), '#174630');
    var sill = puff(k, 62, 160, 30, 34, 9, 0.2, '', p) + puff(k, 200, 160, 30, 34, 9, 0.5, '', p) + puff(k, 92, 192, 38, 25, 9, 0.2, '', p) + puff(k, 170, 192, 38, 25, 9, 0.6, '', p) + puff(k, 118, 191, 34, 20, 9, 0.35, 'light', p);
    if (open) {
      front = sill + g(leaf(76, 132, 28, 214, G.on) + leaf(76, 134, 24, 160, G.ll), '', 'oa-rustle', origin(76, 134)) + g(leaf(186, 132, 28, -34, G.ll) + leaf(186, 134, 24, 22, G.on), '', 'oa-rustle ba-late', origin(186, 134));
    } else {
      // two eyes that shine out of the dark, golden for everybody
      var eyeAt = function (x) {
        return oval(x, 124, 21, 21.5, '#ffe9a0', ' opacity=".14"') + oval(x, 124, 15.9, 17.4, '#ffe39a') + eye(x, 124, 13, 14.8, '#e9a42c');
      };
      var tip = soft(EARS.point.d, '#205c3d', 3) + path(EARS.point.i, '#357a56');
      front = g(g(tip, 'translate(94 62) rotate(-19) scale(1.12)'), '', 'oa-ear', origin(96, 70)) + g(tip, 'translate(166 62) rotate(19) scale(-1.12 1.12)') +
        g(g(eyeAt(106.5) + eyeAt(153.5), '', 'ba-blink', origin(130, 126)), '', 'oa-look') + sill +
        puff(k, 88, 83, 40, 25, 9, 0.1, '', p) + puff(k, 173, 83, 40, 25, 9, 0.5, '', p) + puff(k, 106, 74, 32, 20, 9, 0.25, 'light', p) + puff(k, 94, 168, 30, 16, 8, 0.2, '', p) + puff(k, 164, 170, 32, 16, 8, 0.6, '', p) + puff(k, 134, 174, 30, 15, 8, 0.1, 'light', p) +
        leaves([[70, 88, 160, 13], [122, 92, 200, 13], [150, 78, -20, 13], [84, 66, 210, 12], [100, 176, 170, 13], [150, 172, 10, 13]], G.on) + leaves([[190, 88, 20, 14], [168, 96, 150, 13], [92, 100, 200, 12], [178, 176, 20, 13], [120, 184, 160, 12]], G.off) +
        g(leaf(78, 146, 28, -30, G.on) + leaf(80, 149, 23, 24, G.ll), '', 'oa-rustle', origin(78, 148)) + g(leaf(182, 148, 28, 212, G.ll) + leaf(182, 149, 23, 158, G.on), '', 'oa-rustle ba-late', origin(182, 148));
    }
    var free = function (q) { return Math.abs(q[0] - 130) > 62 || q[1] < 38 || q[1] > 186; };
    deco += leaves([[58, 72, 130, 14], [30, 118, 60, 14], [50, 126, 150, 13], [104, 34, -20, 14], [128, 36, 210, 13], [62, 196, 30, 14], [114, 194, 190, 14], [64, 178, 200, 14], [150, 190, 10, 14], [60, 96, 200, 13]].filter(free), G.on) +
      leaves([[198, 78, 20, 15], [214, 92, 70, 14], [224, 134, 100, 14], [212, 166, 60, 15], [196, 178, 20, 14], [168, 206, 150, 14], [128, 206, 10, 13], [204, 120, 140, 13], [178, 34, -30, 14], [106, 208, 170, 13], [64, 116, 20, 13]].filter(free), G.off) +
      sprigs([[72, 36, -60], [136, 20, -80, 13], [28, 84, -50, 13], [214, 56, -100, 13], [38, 182, -20, 13]], G.on);
    S.o.forEach(function (q, j) { deco += mini(k, 'orange', q[0], q[1], j % 3 ? 12 : 13.5); });
    S.b.forEach(function (q, j) { deco += g(blossom(), 'translate(' + q[0] + ' ' + q[1] + ') rotate(' + j * 25 + ') scale(.37)'); });
    return k.svg(260, 320, 'ba-char oa-tree oa-tree-' + (open ? 'empty' : 'secret'), treeFoot(k) + g(crown + front + deco, '', 'oa-crown', origin(130, 230)), ' style="--ba-d:-' + (n % 6) * 1.3 + 's"');
  }

  function tree(opts) {
    opts = opts || {};
    if (opts.look != null) return secretTree(opts.look | 0, opts.state === 'empty');
    var L = look(opts.variant), c = L.c, v = L.v, k = new Kit(), state = opts.state || 'hidden', mood = opts.mood || 'idle', open = state !== 'hidden';
    var a = BUILDS.kitten, dy = -3, put = function (s) { return g(s, 'translate(50 ' + dy + ')'); }, i;
    var b = treeFoot(k);
    // back of the crown
    var crown = puff(k, 66, 146, 48, 46, 9, 0.2, 'dark') + puff(k, 196, 146, 48, 46, 9, 0.5, 'dark') + puff(k, 130, 170, 66, 40, 11, 0, 'dark') + puff(k, 131, 74, 62, 52, 11, 0.3) +
      puff(k, 60, 108, 44, 46, 9, 0.9) + puff(k, 202, 106, 44, 46, 9, 0.1);
    crown += path(lobes(130, 126, open ? 62 : 58, open ? 56 : 42, 11, 0.2, 1.1), HOLLOW) + (open ? path(lobes(130, 118, 44, 36, 9, 0, 1.12), '#174630') : '');
    var cast = '', front = '', deco = '', dangle = v % 3 === 0 && c.tail !== 'bob' && c.ear !== 'giant' || c.ear === 'fold' || c.ear === 'low';
    if (state === 'hidden') {
      var E = a.E + dy, l = 130 - a.dx, r = 130 + a.dx, iris = Array.isArray(c.i) ? c.i : [c.i, c.i], sh = mix(c.b, HOLLOW, 0.52);
      cast = put(path(headD(a, c.fluffy), sh) + '<g clip-path="' + k.clip(headD(a, c.fluffy)) + '" opacity=".4">' + headMarks(c, a, k) + '</g>');
      if (c.mane) cast = put(path(lobes(80, (a.T + a.C) / 2 + 3, a.H + 7, 46, 15, 0.1, 1.2), mix(c.m, HOLLOW, 0.5))) + cast;
      cast += path('M125.5 ' + (E + 12) + 'C125.5 ' + (E + 9.5) + ' 134.5 ' + (E + 9.5) + ' 134.5 ' + (E + 12) + 'C134.5 ' + (E + 14) + ' 132 ' + (E + 16.5) + ' 130 ' + (E + 16.5) + 'C128 ' + (E + 16.5) + ' 125.5 ' + (E + 14) + ' 125.5 ' + (E + 12) + 'Z', c.n);
      var peep = function (x, col) { return oval(x, E, 15.4, 16.6, mix(col, '#fffbe0', 0.62)) + eye(x, E, 11.8, 13.6, col, false); };
      cast += g(g(peep(l, iris[0]) + peep(r, iris[1]), '', 'ba-blink', origin(130, E + 2)), '', 'oa-look');
    } else if (state === 'peek') {
      cast = put(g((c.mane ? mane(k, c, a) : '') + wearable(k, opts.wear, a, c, 'neck') + catHead(k, c, a, mood, opts.wear || null, {}), '', mood === 'happy' ? 'oa-bounce' : 'oa-peer', origin(80, 160)));
    } else {
      cast = sprigs([[96, 146, -30], [160, 150, -80, 13]], '#2c7a4b');
    }
    // front of the crown: closed over the cat, or parted
    if (!open) {
      var tailCol = colour(c, c.tailC, mix(c.b, c.s, 0.3)), tipCol = c.tip ? colour(c, c.tip) : tailCol;
      if (dangle) {
        var td = 'M182 186C188 204 186 222 178 232C172 240 176 250 186 247';
        front += g(line(td, mix(tailCol, INK, 0.16), 15) + line(td, tailCol, 12.5, ' transform="translate(-.6 -1)"') + (c.rings ? '<path d="' + td + '" fill="none" stroke="' + c.m + '" stroke-width="13" stroke-dasharray="6 9" stroke-dashoffset="-5"/>' : '') +
          (c.tip ? line('M179 231C172 240 176 250 186 247', tipCol, 14) : ''), '', 'oa-dangle', origin(182, 190));
      }
      front += puff(k, 88, 186, 42, 28, 9, 0.2) + puff(k, 172, 186, 44, 28, 9, 0.6) + puff(k, 146, 180, 34, 22, 9, 0.35, 'light');
      if (!dangle) {
        var R = v % 3 === 1, e = ear(k, c, a, R ? 'R' : 'L', 'idle'), z = c.ear === 'giant' ? 0.9 : 1.2;
        front += g(g(e, 'translate(' + (R ? 182 : 80) + ' 50) scale(' + (R ? -z : z) + ' ' + z + ') translate(-49 -92)'), '', 'oa-ear', origin(R ? 182 : 80, 56));
      }
      front += puff(k, 88, 82, 40, 26, 9, 0.1) + puff(k, 174, 82, 40, 26, 9, 0.5) + puff(k, 114, 74, 34, 22, 9, 0.25, 'light');
      front += g(leaf(82, 148, 26, -34, LEAF_L) + leaf(84, 150, 22, 22, LEAF), '', 'oa-rustle', origin(82, 150)) + g(leaf(178, 150, 26, 214, LEAF) + leaf(178, 150, 22, 160, LEAF_L), '', 'oa-rustle ba-late', origin(178, 150));
    } else {
      front += puff(k, 62, 160, 30, 34, 9, 0.2) + puff(k, 200, 160, 30, 34, 9, 0.5) + puff(k, 92, 192, 38, 25, 9, 0.2) + puff(k, 170, 192, 38, 25, 9, 0.6) + puff(k, 118, 191, 34, 20, 9, 0.35, 'light');
      if (state === 'peek') {
        var sock = c.socks ? mix(colour(c, c.socks), c.socks === 'w' ? c.s : INK, 0.06) : mix(c.b, c.s, 0.5), toe = c.socks === 'w' ? mix(c.w, INK, 0.3) : mix(c.socks ? sock : c.s, INK, 0.28);
        var pw = function (x) { return path('M' + (x - 13) + ' 176C' + (x - 14) + ' 162 ' + (x + 14) + ' 162 ' + (x + 13) + ' 176C' + (x + 12) + ' 185 ' + (x - 12) + ' 185 ' + (x - 13) + ' 176Z', sock) + line('M' + (x - 4.5) + ' 175.5V180M' + (x + 4.5) + ' 175.5V180', toe, 2.3); };
        front += pw(101) + pw(159);
      }
      front += g(leaf(76, 132, 28, 214, LEAF_L) + leaf(76, 134, 24, 160, LEAF), '', 'oa-rustle', origin(76, 134)) + g(leaf(186, 132, 28, -34, LEAF) + leaf(186, 134, 24, 22, LEAF_L), '', 'oa-rustle ba-late', origin(186, 134));
    }
    // scattered leaves, light where the sun reaches and dark on the far side
    // nothing may lie on the cat: keep clear of the open hollow and of an ear that sticks out
    var clear = function (p) {
      if (open) return Math.abs(p[0] - 130) > 58 || p[1] < 40 || p[1] > 182;
      return dangle || Math.hypot(p[0] - (v % 3 === 1 ? 188 : 72), p[1] - 40) > 30;
    };
    deco += leaves([[84, 58, 200, 15], [58, 72, 130, 14], [30, 118, 60, 14], [50, 126, 150, 13], [104, 52, -20, 14], [128, 38, 210, 13], [62, 196, 30, 14], [98, 84, 160, 15], [138, 66, 20, 15], [114, 186, 190, 14], [84, 178, 200, 14], [150, 190, 10, 14]].filter(clear), '#69bd74') +
      leaves([[190, 78, 20, 15], [214, 92, 70, 14], [168, 92, 160, 14], [224, 134, 100, 14], [212, 166, 60, 15], [186, 178, 20, 14], [168, 202, 150, 14], [128, 204, 10, 13], [204, 120, 140, 13], [176, 58, -30, 14], [106, 206, 170, 13], [66, 92, 20, 13]].filter(clear), '#2b7b49');
    deco += sprigs([[72, 40, -60], [122, 22, -80, 13], [30, 84, -50, 13], [212, 58, -100, 13], [40, 178, -20, 13]].filter(clear), LEAF_L);
    HANG[v % 4].filter(clear).forEach(function (p, n) { deco += mini(k, 'orange', p[0], p[1], n % 3 ? 12 : 13.5); });
    BLOOMS[v % 4].filter(clear).forEach(function (p) { deco += g(blossom(), 'translate(' + p[0] + ' ' + p[1] + ') scale(.34)'); });
    b += g(crown + cast + front + deco, '', 'oa-crown', origin(130, 230));
    if (state === 'peek' && mood === 'miss') b += g(bubble(k, { T: 60 }), 'translate(72 -6)');
    return k.svg(260, 320, 'ba-char oa-tree oa-tree-' + state, b, ' style="--ba-d:' + L.delay + 's"');
  }

  // ---------------------------------------------------------------- scenery. Same geometry as the snow scenes.

  var TAU = Math.PI * 2;
  // An orange (or lemon) tree with nobody in it, for hills and pictures. x, y is the trunk foot; about 120 high at s = 1.
  function smallTree(k, x, y, s, fruitKind, seed) {
    var n = seed || 0, b = path('M-11 1C-6 -12 -6 -26 -8 -44H9C7 -26 7 -12 12 1Q0 4 -11 1Z', k.tone('#a06d47', '#7a4c30')) +
      puff(k, -24, -58, 24, 22, 8, 0.2, 'dark') + puff(k, 25, -57, 24, 22, 8, 0.5, 'dark') + puff(k, 0, -72, 35, 31, 10, 0.3) + puff(k, -9, -80, 19, 15, 8, 0.1, 'light');
    b += leaves([[14, -92, 20, 9], [24, -72, 60, 9], [-30, -72, 200, 9], [8, -56, 10, 9]], n % 2 ? '#2b7b49' : '#69bd74');
    [[-28, -52], [22, -86], [-6, -100], [30, -56], [2, -58], [-22, -84]].forEach(function (p, i) { if ((i + n) % 4) b += mini(k, 'orange', p[0], p[1], 6.4); });
    if (fruitKind === 'lemon') b = b.replace(/#ff9f33/g, '#ffdf5a').replace(/#e8780f/g, '#f0b52a').replace(/#f08a1e/g, '#f3c23a').replace(/#ffd9a0/g, '#fff7cf');
    return g(b, 'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')');
  }
  function cypress(k, x, y, s) {
    return g('<rect x="-3.5" y="-10" width="7" height="12" rx="2" fill="#7a4c30"/>' + path('M0 -98C10 -80 17 -48 15 -24C14 -8 8 -5 0 -5C-8 -5 -14 -8 -15 -24C-17 -48 -10 -80 0 -98Z', k.tone('#3a8a5e', '#276a48', { cx: 0.25, cy: 0.4, r: 0.8, e: 0.6 })) +
      line('M-6 -66Q-3 -72 -1 -80M-8 -38Q-5 -46 -3 -54M3 -30Q5 -40 5 -48', '#58ab78', 3), 'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')');
  }
  function cottage(k, x, y, s) {
    return g('<rect x="28" y="-84" width="12" height="24" fill="#e9d3b4"/>' + '<rect x="26" y="-88" width="16" height="7" rx="2" fill="#c4673a"/>' +
      '<rect x="-44" y="-42" width="88" height="44" rx="4" fill="' + k.tone('#fff6e4', '#ead0ac', { cx: 0.3, cy: 0.3, r: 0.85 }) + '"/>' +
      path('M-56 -36C-44 -50 -34 -66 -26 -76H26C34 -66 44 -50 56 -36C40 -32 -40 -32 -56 -36Z', k.tone('#f08a4b', '#c9602c', { cx: 0.3, cy: 0.2, r: 0.9, e: 0.66 })) + line('M-38 -46H-24M-12 -46H2M14 -46H28M-26 -58H-12M0 -58H14M-18 -68H-6M6 -68H18', '#ffb37c', 3) +
      path('M-10 2V-14C-10 -28 10 -28 10 -14V2Z', '#5a8fc4') + dots([[5.5, -9]], '#ffe066', 3) + '<rect x="-35" y="-26" width="16" height="15" rx="3" fill="#ffd257"/><rect x="19" y="-26" width="16" height="15" rx="3" fill="#ffd257"/>' +
      line('M-27 -26V-11M-35 -18.5H-19M27 -26V-11M19 -18.5H35', '#c08146', 2.2) + dots([[-31, -8], [-25, -7], [23, -8], [29, -7]], '#f2527c', 5), 'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')');
  }
  function windmill(k, x, y, s) {
    var sail = path('M-3 -4L-3.5 -40H9L4 -4Z', '#fff6e4') + line('M-3 -14H5.5M-3 -24H7M-3 -33H8M-3 0V-40', '#d9a86c', 2);
    return g(path('M-17 2L-11 -56H11L17 2Z', k.lin([[0, '#fff6e4'], [0.55, '#fbe8cb'], [1, '#e2c49a']], 0, 0, 1, 0)) + path('M-14 -54C-12 -70 12 -70 14 -54Z', k.tone('#f08a4b', '#c9602c')) + path('M-5 2V-9C-5 -16 5 -16 5 -9V2Z', '#8f562c') + dots([[0, -32]], '#5a8fc4', 7) +
      g(g(sail + g(sail, 'rotate(90)') + g(sail, 'rotate(180)') + g(sail, 'rotate(270)'), 'rotate(24)'), 'translate(0 -56)') + dot(0, -56, 4, '#8f562c'), 'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')');
  }
  function flowerBush(k, x, y, s, col) {
    return g(puff(k, -22, -14, 19, 15, 7, 0.2, 'dark') + puff(k, 22, -14, 19, 15, 7, 0.5, 'dark') + puff(k, 0, -20, 26, 20, 9, 0.3) + '<rect x="-36" y="-10" width="72" height="12" rx="6" fill="#2f8350"/>' +
      dots([[-24, -18], [-8, -30], [10, -22], [26, -16], [-12, -10], [16, -34], [6, -8]], col, 8) + dots([[-24, -18], [-8, -30], [10, -22], [26, -16], [-12, -10], [16, -34], [6, -8]], '#ffe066', 3), 'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')');
  }
  function fence(x, y, n, s) {
    var b = '', i;
    for (i = 0; i < n; i++) b += line('M' + i * 34 + ' 2V-30', '#a9713f', 8) + line('M' + (i * 34 - 1.2) + ' 0V-29', '#d9a263', 3.6);
    return g(line('M-10 -22H' + ((n - 1) * 34 + 10) + 'M-10 -9H' + ((n - 1) * 34 + 10), '#bd8450', 6) + b, 'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')');
  }
  function tufts(list, col, w) {
    var d = '';
    list.forEach(function (p) { d += 'M' + p[0] + ' ' + p[1] + 'q-2 -9 -8 -13M' + p[0] + ' ' + p[1] + 'q0 -10 1 -17M' + p[0] + ' ' + p[1] + 'q3 -8 9 -11'; });
    return line(d, col, w || 4.5);
  }
  function cloud(x, y, s, col, shade, op) {
    return g(path('M-92 22C-106 22 -108 2 -90 0C-90 -20 -62 -28 -48 -14C-40 -42 6 -46 18 -18C36 -32 64 -20 62 0C82 -4 98 20 82 22Z', col) + path('M-92 22C-104 22 -107 8 -97 3C-80 14 -50 8 -30 12C0 18 40 8 66 14C76 16 84 14 88 12C91 17 88 22 82 22Z', shade), 'translate(' + x + ' ' + y + ') scale(' + s + ')', '', op ? 'opacity:' + op : '');
  }
  // The lit top edge of a hill, and the strip between two such edges. (Never lay a whole shape of another colour
  // under a hill: at a tile edge that falls between two pixels it would shine through as a thin line.)
  function edgeOf(fn) { return hill(fn, 400).replace(/V400H0Z$/, ''); }
  function rim(fn, col) { return line(edgeOf(fn), col, 5); }
  function band(top, low) {
    // the lower edge is walked from right to left by mirroring it
    var d = edgeOf(function (t) { return low(-t); }).replace(/^M/, 'L').replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, x, y) { return r1(W - x) + ' ' + y; });
    return edgeOf(top) + d + 'Z';
  }
  // Wide ribbons of light that share a lower edge, like the curtains over the snow.
  function ribbon(y, amp, h, col, op, ph, sheets) {
    var n = 12, out = '', j, i, edge = function (lift, back) {
      var p = [], d = '';
      for (i = -1; i <= n + 1; i++) { var t = i / n * TAU; p.push([-60 + i * 1720 / n, y + amp * Math.sin(t * 1.5 + ph) + amp * 0.35 * Math.sin(t * 3.5 + ph * 2) - lift * (1 + 0.3 * Math.sin(t * 2 + ph * 3))]); }
      if (back) p.reverse();
      for (i = 1; i < p.length - 2; i++) {
        var a = p[i - 1], b = p[i], c = p[i + 1], e = p[i + 2];
        if (i === 1) d = (back ? 'L' : 'M') + r1(b[0]) + ' ' + r1(b[1]);
        d += 'C' + r1(b[0] + (c[0] - a[0]) / 6) + ' ' + r1(b[1] + (c[1] - a[1]) / 6) + ' ' + r1(c[0] - (e[0] - b[0]) / 6) + ' ' + r1(c[1] - (e[1] - b[1]) / 6) + ' ' + r1(c[0]) + ' ' + r1(c[1]);
      }
      return d;
    };
    for (j = 1; j <= sheets; j++) out += path(edge(0) + edge(h * j / sheets, true) + 'Z', col, ' opacity="' + op + '"');
    return out;
  }
  function sun(k, x, y, r, core, rim, glow) {
    return dot(x, y, r * 2.5, glow, ' opacity=".13"') + dot(x, y, r * 1.9, glow, ' opacity=".18"') + dot(x, y, r * 1.42, glow, ' opacity=".28"') + dot(x, y, r, k.tone(core, rim, { r: 0.8, e: 0.7, w: 0.2 }));
  }
  function birds(list, col, w) {
    var d = '';
    list.forEach(function (p) { var s = p[2]; d += 'M' + r1(p[0] - 11 * s) + ' ' + r1(p[1] - 4 * s) + 'q' + r1(7 * s) + ' ' + r1(-5 * s) + ' ' + r1(11 * s) + ' ' + r1(4 * s) + 'q' + r1(4 * s) + ' ' + r1(-9 * s) + ' ' + r1(11 * s) + ' ' + r1(-4 * s); });
    return line(d, col, w);
  }

  var SCENES = {
    sky: function (k) {
      var b = '<rect width="1600" height="900" fill="' + k.lin([[0, '#1f7f96'], [0.12, '#3691a0'], [0.23, '#7cc4b8'], [0.32, '#e6dcb4'], [0.39, '#ffdca6'], [0.58, '#ffc684'], [1, '#ffb768']]) + '"/>';
      b += ribbon(222, 32, 130, '#fff2cf', 0.05, 0.5, 5) + ribbon(392, 28, 150, '#fff0c0', 0.1, 2.4, 5);
      b += sun(k, 1130, 286, 60, '#fffbe2', '#ffe08a', '#fff3c0');
      b += cloud(300, 270, 1.15, '#fffaf0', '#ffdcb8', 0.96) + cloud(740, 196, 0.72, '#f3faf2', '#cfe6d8', 0.8) + cloud(1410, 214, 0.95, '#fffaf0', '#ffdcb8', 0.92) + cloud(900, 372, 0.8, '#fff6e2', '#ffcf9c', 0.95) + cloud(70, 392, 0.8, '#fff6e2', '#ffcf9c', 0.95) + cloud(1510, 400, 0.72, '#fff6e2', '#ffcf9c', 0.95);
      return b + birds([[520, 290, 1.2], [566, 268, 1], [606, 296, 0.8], [1230, 190, 0.8], [1262, 208, 0.65]], '#2f6f7d', 3.4);
    },
    dusk: function (k) {
      var b = '<rect width="1600" height="900" fill="' + k.lin([[0, '#2c2f63'], [0.17, '#4f3d7c'], [0.34, '#94477f'], [0.48, '#dd5f69'], [0.6, '#ff9355'], [0.72, '#ffc063'], [1, '#ffd98c']]) + '"/>';
      var rand = rnd(311), sets = [[], []], i;
      for (i = 0; i < 46; i++) sets[i % 2].push([rand() * 1600, Math.pow(rand(), 1.5) * 300]);
      b += dots(sets[0], '#ffe9d6', 2.8, ' opacity=".8"') + g(dots(sets[1], '#fff6e0', 4), '', 'ba-twinkle');
      b += ribbon(290, 36, 170, '#ff7a86', 0.085, 0.8, 5) + ribbon(470, 28, 150, '#ffd27a', 0.1, 2.9, 5);
      b += sun(k, 830, 452, 96, '#fff0b0', '#ffc95c', '#ffd978');
      return b + cloud(330, 330, 1.2, '#c25a86', '#ffa36b', 0.9) + cloud(1290, 300, 1.05, '#b4538a', '#ff9c6e', 0.9) + cloud(1050, 512, 0.95, '#ffb36b', '#ffd98a', 0.95) + cloud(560, 486, 0.8, '#ff9f66', '#ffd384', 0.95) + cloud(1520, 470, 0.8, '#f0806a', '#ffc27a', 0.9) + cloud(80, 480, 0.9, '#ee7c6a', '#ffc27a', 0.9) + cloud(760, 206, 0.6, '#7d4a8a', '#c4628a', 0.8) +
        birds([[610, 300, 1.1], [652, 282, 0.9], [1110, 372, 0.9]], '#5b2f5e', 3.4);
    },
    far: function (k) {
      // round hills, one behind the other, lit from the left
      var dome = function (x, y, w, top, side, edge) {
        return wrap(x, w, function (X) {
          var q = function (f, yy) { return r1(X + w * f) + ' ' + r1(yy); }, h = 404 - y;
          var left = 'M' + q(-1, 404) + 'C' + q(-0.72, 404 - h * 0.5) + ' ' + q(-0.42, y) + ' ' + q(0, y), right = 'C' + q(0.42, y) + ' ' + q(0.72, 404 - h * 0.5) + ' ' + q(1, 404);
          return path(left + right + 'Z', top) + line(left + right, edge, 2.6, ' opacity=".6"') + line(left, edge, 5) +
            path('M' + q(0.06, y + 3) + 'C' + q(0.44, y + 3) + ' ' + q(0.72, 404 - h * 0.5) + ' ' + q(1, 404) + 'H' + r1(X + w * 0.42) + 'C' + q(0.5, 404 - h * 0.3) + ' ' + q(0.34, y + h * 0.26) + ' ' + q(0.06, y + 3) + 'Z', side);
        });
      };
      // an orchard seen from far away: rows that follow the slope
      var rows = function (cx, y, cols, n, gap, bend, dark, light, fruits) {
        var a = [], f = [], o = [], i, j;
        for (j = 0; j < n; j++) for (i = 0; i < cols + j; i++) {
          var u = i - (cols + j - 1) / 2, px = cx + u * gap, py = y + j * 23 + u * u * bend;
          a.push([px, py]); f.push([px - 1.6, py - 2]);
          if (fruits) o.push([px - 5, py + 1.5], [px + 3.5, py - 4], [px + 2, py + 4.5]);
        }
        var draw = function (X) { var s = function (l) { return l.map(function (p) { return [p[0] - cx + X, p[1]]; }); }; return dots(s(a), dark, 21) + dots(s(f), light, 16.5) + (fruits ? dots(s(o), '#ffb04a', 3.6) : ''); };
        return wrap(cx, cols * gap, draw);
      };
      var b = dome(180, 118, 330, '#93c9a6', '#80bb9b', '#d5e6b4') + dome(700, 84, 380, '#93c9a6', '#80bb9b', '#d5e6b4') + dome(1250, 104, 360, '#93c9a6', '#80bb9b', '#d5e6b4');
      b += rows(660, 134, 3, 4, 31, 1.6, '#7eb797', '#8bc4a1') + windmill(k, 1262, 112, 0.95) + rows(150, 166, 4, 3, 31, 1.5, '#7eb797', '#8bc4a1');
      b += dome(430, 168, 330, '#6db584', '#5fa37a', '#c3dd93') + dome(960, 150, 320, '#6db584', '#5fa37a', '#c3dd93') + dome(1500, 160, 340, '#6db584', '#5fa37a', '#c3dd93');
      b += rows(404, 216, 4, 5, 32, 1.5, '#428d62', '#549f6e', 1) + rows(1476, 210, 4, 5, 32, 1.5, '#428d62', '#549f6e', 1) + cottage(k, 950, 158, 0.72) + cypress(k, 1000, 166, 0.52) + cypress(k, 1018, 172, 0.42) + cypress(k, 896, 166, 0.48);
      b += rows(936, 212, 5, 5, 32, 1.3, '#428d62', '#549f6e', 1);
      var low = function (t) { return 306 + 16 * Math.sin(2 * t + 1) + 8 * Math.sin(5 * t); };
      return b + path(hill(low, 400), k.lin([[0, '#64ad72'], [1, '#4f9a68']])) + rim(low, '#c9e08d');
    },
    near: function (k) {
      var h1 = function (t) { return 214 + 34 * Math.sin(2 * t + 0.6) + 15 * Math.sin(5 * t); };
      var h2 = function (t) { return 290 + 26 * Math.sin(3 * t + 2) + 10 * Math.sin(4 * t); };
      var at = function (h, x) { return h(x / W * TAU); };
      var b = path(hill(h1, 400), k.lin([[0, '#6cb36c'], [1, '#4d9a62']])) + rim(h1, '#cfe28c');
      [[62, 1, 0], [140, 0.76, 1], [430, 1.12, 2], [512, 0.82, 3, 'lemon'], [664, 0.78, 1], [990, 0.98, 2], [1064, 0.74, 0, 'lemon'], [1326, 1.14, 3], [1416, 0.86, 1], [1560, 0.78, 2]].forEach(function (p) {
        b += wrap(p[0], 60, function (x) { return smallTree(k, x, at(h1, p[0]) + 12, p[1], p[3], p[2]); });
      });
      b += cottage(k, 818, at(h1, 818) + 12, 1) + cypress(k, 748, at(h1, 748) + 10, 0.9) + cypress(k, 890, at(h1, 890) + 10, 0.76) + cypress(k, 1240, at(h1, 1240) + 10, 0.8) + cypress(k, 300, at(h1, 300) + 10, 0.86);
      b += path(hill(h2, 400), k.lin([[0, '#94cb69'], [1, '#74b254']])) + rim(h2, '#dbe996');
      [[236, 1.3, 1], [1150, 1.34, 0]].forEach(function (p) { b += smallTree(k, p[0], at(h2, p[0]) + 14, p[1], '', p[2]); });
      b += fence(318, at(h2, 370) + 16, 4, 1) + fence(1228, at(h2, 1280) + 14, 4, 1);
      b += flowerBush(k, 574, at(h2, 574) + 12, 1, '#ff8fb2') + flowerBush(k, 1484, at(h2, 1484) + 12, 1.08, '#fff6ee') + flowerBush(k, 900, at(h2, 900) + 12, 0.84, '#ffb45c');
      b += tufts([[70, r1(at(h2, 70) + 30)], [690, r1(at(h2, 690) + 34)], [780, r1(at(h2, 780) + 26)], [1050, r1(at(h2, 1050) + 34)], [1390, r1(at(h2, 1390) + 40)]], '#569a47');
      return b;
    },
    ground: function (k) {
      var top = function (t) { return 60 + 5 * Math.sin(2 * t) + 3 * Math.sin(5 * t + 1); };
      var b = path(hill(top, 400), k.lin([[0, '#9fd373'], [0.2, '#90c869'], [1, '#79b857']])) + rim(top, '#dcec99');
      // a fold in the meadow, then the lane. In a round the cart stands on y = 292 and the trees on y = 305.
      b += path(hill(function (t) { return 138 + 13 * Math.sin(3 * t + 0.5) + 7 * Math.sin(4 * t); }, 400), '#84c05f');
      var a1 = function (t) { return 236 + 7 * Math.sin(3 * t + 1) + 4 * Math.sin(4 * t); }, a2 = function (t) { return 326 + 7 * Math.sin(2 * t + 2) + 4 * Math.sin(5 * t); };
      b += path(band(a1, a2), k.lin([[0, '#f8e7bd'], [1, '#e9cc92']])) + rim(a1, '#d3b277');
      b += path(hill(a2, 400), k.lin([[0, '#86c260'], [1, '#6cab50']])) + rim(a2, '#b5dc7e');
      [[110, 268, 46], [360, 312, 62], [610, 264, 54], [880, 308, 70], [1190, 266, 50], [1470, 310, 64]].forEach(function (m) {
        b += wrap(m[0], m[2] + 12, function (x) { return line('M' + (x - m[2]) + ' ' + m[1] + 'Q' + x + ' ' + (m[1] - 6) + ' ' + (x + m[2]) + ' ' + m[1], '#d9b980', 6, ' opacity=".8"'); });
      });
      // paw prints along the lane
      var pads = [], toes = [];
      for (var i = 0; i < 8; i++) { var px = 1010 + i * 46, py = 286 + (i % 2 ? 14 : 0); pads.push([px, py]); toes.push([px - 9.5, py - 4.5], [px - 9, py + 2], [px - 6, py - 10]); }
      b += dots(pads, '#cfa768', 10) + dots(toes, '#cfa768', 4.8);
      b += tufts([[60, 104], [250, 92], [470, 112], [742, 96], [1015, 108], [1330, 98], [1545, 106], [150, 184], [560, 206], [880, 178], [1180, 206], [1430, 186], [330, 222], [40, 366], [700, 372], [1040, 366], [1390, 374]], '#5f9f4a');
      var flower = function (x, y, c, s) { return dots([[x - 5 * s, y], [x + 5 * s, y], [x, y - 5 * s], [x, y + 5 * s]], c, 7 * s) + dots([[x, y]], '#ffd94a', 5 * s); };
      [[206, 158, '#fff6ee', 1], [240, 174, '#fff6ee', 0.76], [640, 150, '#ff8fb2', 1], [980, 172, '#fff6ee', 1.1], [1018, 156, '#fff6ee', 0.8], [1322, 160, '#ff8fb2', 1.1], [1362, 178, '#ff8fb2', 0.8], [430, 372, '#fff6ee', 1.3], [470, 384, '#fff6ee', 0.95], [1250, 372, '#fff6ee', 1.3], [190, 382, '#ff8fb2', 1.3], [860, 94, '#fff6ee', 0.7], [390, 88, '#ff8fb2', 0.7], [1160, 90, '#fff6ee', 0.7], [780, 220, '#ff8fb2', 1.1], [90, 218, '#fff6ee', 1]].forEach(function (f) { b += flower(f[0], f[1], f[2], f[3]); });
      // windfalls
      [[318, 162, 10], [340, 169, 8], [1108, 146, 10], [1506, 164, 11], [716, 186, 11], [570, 370, 14], [1140, 378, 13], [1168, 384, 11]].forEach(function (o) { b += oval(o[0] + 2, o[1] + o[2] * 0.9, o[2], 3.4, '#4f8f3e', ' opacity=".5"') + mini(k, 'orange', o[0], o[1], o[2]); });
      return b;
    }
  };
  // Evening light over a daytime layer: the land turns blue-green, its edges catch the last sun, and the windows are lit.
  var EDGES = { '#cfe28c': 1, '#dbe996': 1, '#c9e08d': 1, '#d5e6b4': 1, '#c3dd93': 1, '#dcec99': 1, '#b5dc7e': 1 };
  function evening(svg) {
    return svg.replace(/#[0-9a-f]{6}(?=")/g, function (h) {
      if (h === '#ffd257') return '#ffe27a';
      if (EDGES[h]) return mix(h, '#ff9d6b', 0.72);
      var n = parseInt(h.slice(1), 16), r = n >> 16, gr = (n >> 8) & 255;
      return mix(h, r > gr ? '#7a3a78' : '#2f3c78', r > gr ? 0.3 : 0.42);
    });
  }

  // 'sky', 'dusk', 'far', 'near', 'ground', and the same three in evening light: 'far-dusk', 'near-dusk', 'ground-dusk'.
  function scene(layer) {
    var late = /-dusk$/.test(layer), name = String(layer).replace(/-dusk$/, ''), k = new Kit();
    if (late && name === 'sky') name = 'dusk';
    if (!Object.prototype.hasOwnProperty.call(SCENES, name)) name = 'sky';
    var tall = name === 'sky' || name === 'dusk', body = SCENES[name](k);
    var svg = k.svg(W, tall ? 900 : 400, 'ba-scene oa-scene-' + name, body, tall ? ' preserveAspectRatio="xMidYMid slice"' : '');
    return late && !tall ? evening(svg) : svg;
  }

  // ---------------------------------------------------------------- fruit

  function sparkle(x, y, s, col) { return path('M0 -8Q1.5 -1.5 8 0Q1.5 1.5 0 8Q-1.5 1.5 -8 0Q-1.5 -1.5 0 -8Z', col || '#fffbe6', ' transform="translate(' + r1(x) + ' ' + r1(y) + ') scale(' + s + ')"'); }
  function fruit(kind) {
    var k = new Kit(), b, stalk = function (x, y) { return leaf(x, y, 22, -12, '#3e9a5c') + leaf(x + 1, y + 1, 18, 196, '#2c7a4b') + line('M' + x + ' ' + (y + 5) + 'V' + (y - 2), '#7a4c30', 4); };
    var glint = function (x, y, rx, ry, rot) { return oval(x, y, rx, ry, '#fff', ' opacity=".75" transform="rotate(' + rot + ' ' + x + ' ' + y + ')"'); };
    if (kind === 'blossom') {
      b = '';
      for (var i = 0; i < 5; i++) b += g(path('M0 1C-15 -6 -16 -27 -3 -28.5C-1.4 -28.6 -.6 -27 0 -25.6C.6 -27 1.4 -28.6 3 -28.5C16 -27 15 -6 0 1Z', k.tone('#fffdf8', '#f3dccb', { cx: 0.4, cy: 0.3 })), 'translate(32 34) rotate(' + i * 72 + ')');
      b = leaf(40, 44, 24, 38, '#3e9a5c') + leaf(24, 44, 22, 142, '#2c7a4b') + b + dot(32, 34, 7.6, k.tone('#ffd65e', '#f3a11f')) + dots([[29.6, 31.6], [34.8, 33], [31, 37]], '#fff6cf', 2.2);
    } else if (kind === 'lemon') {
      b = stalk(33, 13) + path('M32 14C35 14 36.5 16 39 17.5C50 22 55 30 55 38C55 47 47 54 38 56.5C35.5 57.5 35 61 32 61C29 61 28.5 57.5 26 56.5C17 54 9 47 9 38C9 30 14 22 25 17.5C27.5 16 29 14 32 14Z', k.tone('#ffe15c', '#f2b429')) +
        dots([[27, 47], [36, 43], [43, 48], [45, 36], [34, 52]], '#f0bd34', 2.4) + glint(17.5, 34, 3, 6.4, 22) + dots([[21, 45]], '#fff7cf', 3.2);
    } else {
      var gold = kind === 'gold';
      b = stalk(32, 13) + dot(32, 37.5, 23.5, gold ? k.tone('#ffc42e', '#e58a0c') : k.tone('#ff9f33', '#e06f12')) +
        path('M32 21L25.5 18.5L29.4 15.2L32 11L34.6 15.2L38.5 18.5Z', '#2c7a4b') + dots([[26, 47], [36, 42], [43, 47], [45, 34], [34, 53], [22, 38]], gold ? '#eda319' : '#ee8420', 2.6) + (gold ? line('M14.5 43A18.5 18.5 0 0 0 27 55', '#ffe98f', 4) : '') + glint(17, 33, 3.2, 6.4, 24) + dots([[20.5, 44.5]], gold ? '#fff6cf' : '#ffd9a0', 3.4);
      if (gold) b += g(sparkle(53, 50, 1.25) + sparkle(8.5, 18, 0.85) + sparkle(47, 24, 0.6), '', 'ba-glint');
    }
    return k.svg(64, 64, 'ba-fruit oa-fruit-' + kind, b);
  }

  // ---------------------------------------------------------------- the juice stand

  // A slice of orange, r = 20.
  function slice(col) {
    var d = '';
    for (var i = 0; i < 8; i++) { var t = i * Math.PI / 4 + 0.39; d += 'M0 0L' + r1(16 * Math.cos(t)) + ' ' + r1(16 * Math.sin(t)); }
    return dot(0, 0, 20, col || '#ff9a2e') + dot(0, 0, 17, '#fff0cf') + dot(0, 0, 15, '#ffb44d') + line(d, '#fff0cf', 2.4) + dot(0, 0, 2.6, '#fff0cf');
  }
  function stand() {
    var k = new Kit(), i, b = ground(160, 245, 144, 9), cream = '#fff6e4', orange = '#ff9a2e';
    var post = function (x) { return '<rect x="' + (x - 6) + '" y="60" width="12" height="184" rx="4" fill="#a9713f"/>' + line('M' + (x - 2.5) + ' 66V238', '#cf9a5e', 3.4); };
    b += path('M52 74H268V150H52Z', '#8a5a3b', ' opacity=".28"') + post(46) + post(274);
    // counter
    b += '<rect x="34" y="160" width="252" height="84" rx="8" fill="' + k.tone('#d9a263', '#b27a42', { cx: 0.36, cy: 0.1, r: 0.9, e: 0.6, w: 0.2 }) + '"/>' + line('M76 170V238M118 170V238M160 170V238M202 170V238M244 170V238', '#b98148', 2.6);
    b += g(slice(), 'translate(160 206) scale(1.35)') + leaf(178, 184, 26, -30, '#3e9a5c') + leaf(176, 186, 20, 22, '#2c7a4b') + pawMark(82, 206, 0.6, '#c08a50', -14) + pawMark(238, 206, 0.6, '#c08a50', 14);
    b += '<rect x="24" y="148" width="272" height="16" rx="8" fill="' + k.tone('#f2c48a', '#cf9150', { cy: 0 }) + '"/>';
    // on the counter: a jar with a tap, three glasses, a bowl of fruit
    b += '<rect x="58" y="140" width="46" height="9" rx="3" fill="#8f562c"/>' + path('M58 104C58 98 62 96 66 96H96C100 96 104 98 104 104V134C104 139 101 141 97 141H65C61 141 58 139 58 134Z', '#eaf7fb', ' opacity=".9"') +
      path('M61 111Q71 107 81 111T101 111V134C101 137 99 138.5 96 138.5H66C63 138.5 61 137 61 134Z', k.tone('#ffa63a', '#ef7f17')) + g(slice(), 'translate(74 125) scale(.4)') + g(slice(), 'translate(90 121) scale(.34)') + dots([[82, 131], [70, 116], [94, 131]], '#ffd08a', 3) +
      '<rect x="62" y="88" width="38" height="9" rx="4" fill="#cf9150"/>' + dots([[81, 87]], '#8f562c', 7) + line('M64 106V130', '#fff', 3.4, ' opacity=".8"') + line('M106 133H113V138', '#8f562c', 5);
    b += glass(k, 134, 149, 0.92) + glass(k, 160, 149, 0.92, 171, 106) + glass(k, 186, 149, 0.92);
    b += mini(k, 'orange', 222, 126, 11) + mini(k, 'orange', 250, 126, 11) + mini(k, 'orange', 236, 119, 12) + mini(k, 'orange', 212, 130, 8.5) + mini(k, 'orange', 260, 130, 8.5) + path('M204 130H268C267 142 259 149 250 149H222C213 149 205 142 204 130Z', k.tone('#5aa5d8', '#3f7fb4')) + line('M210 136H262', '#cfeaf7', 3.4);
    // awning
    var n = 8, w = 272 / n, aw = '';
    for (i = 0; i < n; i++) { var x0 = 24 + i * w, t0 = 46 + i * (228 / n), t1 = 46 + (i + 1) * (228 / n); aw += path('M' + r1(t0) + ' 40H' + r1(t1) + 'L' + r1(x0 + w) + ' 78A' + r1(w / 2) + ' 14 0 0 1 ' + r1(x0) + ' 78Z', i % 2 ? cream : orange) + path('M' + r1(x0) + ' 78H' + r1(x0 + w) + 'A' + r1(w / 2) + ' 14 0 0 1 ' + r1(x0) + ' 78Z', i % 2 ? '#efd9ba' : '#e67c1b'); }
    b += aw + '<rect x="40" y="34" width="240" height="10" rx="5" fill="#a9713f"/>' + line('M46 37H270', '#cf9a5e', 3);
    b += leaf(178, 16, 30, -24, '#3e9a5c') + leaf(142, 16, 26, 206, '#2c7a4b') + g(slice(), 'translate(160 28) scale(1.2)');
    // beside it
    b += tufts([[46, 249], [300, 247], [292, 249]], '#5f9f4a') + g(mini(k, 'orange', 0, 0, 10) + mini(k, 'orange', 17, 2, 8.5), 'translate(16 236)');
    return k.svg(320, 260, 'ba-item oa-stand', b);
  }

  // ---------------------------------------------------------------- paws

  function pawMark(x, y, s, col, rot) {
    return g(path('M0 -1C8 -1 15 7 15 13C15 18.5 10.5 20 6.5 18.6C3 17.4 -3 17.4 -6.5 18.6C-10.5 20 -15 18.5 -15 13C-15 7 -8 -1 0 -1Z', col) + oval(-17, -3, 5.4, 7, col, ' transform="rotate(-24 -17 -3)"') + oval(17, -3, 5.4, 7, col, ' transform="rotate(24 17 -3)"') +
      oval(-6.6, -13, 5.8, 7.6, col, ' transform="rotate(-8 -6.6 -13)"') + oval(6.6, -13, 5.8, 7.6, col, ' transform="rotate(8 6.6 -13)"'), 'translate(' + x + ' ' + y + ') rotate(' + (rot || 0) + ') scale(' + s + ')');
  }
  function paw(col) { return new Kit().svg(64, 64, 'ba-item oa-paw', pawMark(32, 33, 1.22, col || '#c98a5e')); }

  // A foreleg that reaches in from below. The soft end is centred on 60,46.
  function wiper(variant) {
    var c = look(variant).c, k = new Kit(), pale = parseInt(c.b.slice(1, 3), 16) > 244 && parseInt(c.b.slice(5), 16) > 220, fur = pale ? mix(c.b, c.s, 0.3) : c.b, deep = pale ? mix(c.s, INK, 0.1) : c.s;
    var leg = 'M31 264C32 200 32 150 32 116C31 98 23 82 23 54C23 27 39 11 60 11C81 11 97 27 97 54C97 82 89 98 88 116C88 150 88 200 89 264Z';
    var sock = c.socks ? colour(c, c.socks) : c.pat === 'split' ? c.m : null, white = c.socks === 'w', toe = mix(sock ? (white ? c.s : sock) : deep, INK, 0.3), marks = '';
    var base = k.tone(fur, deep, { cx: 0.36, cy: 0.2, r: 0.86, e: 0.62, w: 0.14 });
    if (c.pat === 'tabby') marks += line('M24 128Q46 140 62 136M98 152Q76 164 58 160M24 178Q46 190 62 186M98 202Q76 214 58 210M24 228Q46 240 62 236', c.m, 9);
    if (c.pat === 'spots') marks += dots([[48, 118], [72, 132], [49, 154], [73, 172], [48, 194], [72, 214], [48, 236]], c.m, 11);
    if (c.pat === 'curls') marks += line('M44 126q4 -8 8 0t8 0t8 0t8 0M44 162q4 -8 8 0t8 0t8 0t8 0M44 198q4 -8 8 0t8 0t8 0t8 0', c.m, 4.4);
    if (c.pat === 'cow' || c.pat === 'calico') marks += oval(86, 166, 24, 32, c.m) + (c.m2 ? oval(34, 226, 20, 26, c.m2) : '');
    if (c.pat === 'rosettes') marks += [[48, 122], [74, 142], [46, 166], [74, 190], [48, 216]].map(function (p) { return rosette(p[0], p[1], 7.4, c); }).join('');
    if (c.pat === 'zebra') marks += path([126, 156, 186, 216, 246].map(function (y, n) { return n % 2 ? wedge(94, y, 42, y + 9, 13, -4) : wedge(26, y, 78, y + 9, 13, 4); }).join(''), c.m);
    if (c.pat === 'steppe') marks += path([132, 166, 200, 234].map(function (y, n) { return n % 2 ? wedge(94, y, 52, y + 7, 9, -3) : wedge(26, y, 68, y + 7, 9, 3); }).join(''), c.m, ' opacity=".8"');
    if (c.pat === 'stripe') marks += path('M46 112C56 150 54 200 48 264H72C66 200 64 150 74 112Z', c.m);
    if (c.pat === 'waves') marks += line([130, 156, 182, 208, 234].map(function (y, n) { return 'M' + (n % 2 ? 29 : 36) + ' ' + y + 'q7 -10 14 0q7 -10 14 0q7 -10 14 0q7 -10 14 0'; }).join(''), c.m, 4.6);
    if (c.pat === 'hearts') marks += heart(48, 122, 1.4, c.m2) + heart(74, 158, 1.7, c.m) + heart(47, 196, 1.5, c.m);
    if (c.pat === 'dapple') marks += dots([[48, 134], [73, 152], [47, 180], [72, 204], [49, 232]], c.m, 11) + dots([[70, 130], [54, 158], [66, 180], [54, 208]], c.m, 5.5);
    if (c.pat === 'velvet') marks += dots([[48, 132], [70, 146], [50, 166], [72, 184], [47, 206], [70, 226]], c.m, 6);
    if (c.pat === 'sunset') marks += '<rect y="60" width="120" height="204" fill="' + k.lin([[0, c.m], [0.25, c.m], [0.7, c.m2], [1, c.b]]) + '"/>';
    if (sock) marks += path('M0 -4H120V110Q90 120 78 110T58 112T38 110T0 110Z', k.tone(sock, white ? mix(c.w, c.s, 0.55) : mix(sock, INK, 0.2), { cx: 0.42, cy: 0.36, r: 0.6, e: 0.6, w: 0.14 }));
    var fluff = c.fluffy || c.mane ? path(lobes(60, 140, 34, 20, 9, 0.2, 1.3) + lobes(60, 172, 33, 22, 9, 0.5, 1.3), c.mane ? c.m : mix(fur, deep, 0.55)) : '';
    var b = g(path(leg, T.SHADOW), 'translate(5 6)', '', 'opacity:.16') + fluff + path(leg, base) + (marks ? '<g clip-path="' + k.clip(leg) + '">' + marks + '</g>' : '');
    b += line('M48.5 20Q46.5 28 47 36M71.5 20Q73.5 28 73 36', toe, 4, ' opacity=".7"') + oval(34, 41, 4.4, 8, '#fff', ' opacity="' + (c.dark ? 0.16 : 0.5) + '" transform="rotate(24 34 41)"');
    return k.svg(120, 260, 'ba-item oa-wiper', b);
  }

  // ---------------------------------------------------------------- shop items

  var MODEL = BUILDS.regular;

  function lantern(k, x, y, col, dark, i) {
    return g(line('M' + x + ' ' + (y - 5) + 'V' + y, '#5a3a2a', 2) + dot(x, y + 11, 16, col, ' opacity=".22"') + oval(x, y + 11, 10, 11, k.tone(col, dark)) + line('M' + (x - 5) + ' ' + (y + 2.5) + 'Q' + (x - 8) + ' ' + (y + 11) + ' ' + (x - 5) + ' ' + (y + 19.5) + 'M' + (x + 5) + ' ' + (y + 2.5) + 'Q' + (x + 8) + ' ' + (y + 11) + ' ' + (x + 5) + ' ' + (y + 19.5), '#fff', 1.7, ' opacity=".55"') +
      '<rect x="' + (x - 4.5) + '" y="' + (y - 1) + '" width="9" height="3.6" rx="1.6" fill="#7a4c30"/><rect x="' + (x - 4.5) + '" y="' + (y + 20) + '" width="9" height="3.6" rx="1.6" fill="#7a4c30"/>' + line('M' + x + ' ' + (y + 23) + 'v5', dark, 2.4), '', i % 2 ? 'ba-lamp ba-late' : 'ba-lamp');
  }
  var ITEMS = {
    'straw-hat': function (k) { return ground(60, 88, 44, 6) + g(strawHat(k), 'translate(60 76) rotate(-5) scale(1.28)'); },
    shades: function (k) { return g(wearable(k, 'shades', MODEL, {}, 'head'), 'translate(60 60) scale(1.06) translate(-80 -97.5)'); },
    flower: function (k) { return g(bloom(k), 'translate(60 56) scale(1.95)'); },
    bandana: function (k) { return g(path('M42 128C50 116 110 116 118 128C104 138 56 138 42 128Z', '#9c1a41') + wearable(k, 'bandana', MODEL, {}, 'neck'), 'translate(60 56) scale(1.3) translate(-80 -146)'); },
    'leaf-crown': function (k) { return g(wearable(k, 'leaf-crown', MODEL, {}, 'head'), 'translate(60 66) scale(1.14) translate(-80 -66)'); },
    scarf: function (k) { return g(line('M46 128C54 114 106 114 114 128', '#b85a0c', 14) + wearable(k, 'scarf', MODEL, {}, 'neck'), 'translate(57 54) scale(1.2) translate(-80 -144)'); },
    // poles stand at 13 and 107, so that a row of these can share them
    lanterns: function (k) {
      var pole = function (x) { return line('M' + x + ' 108V24', '#8a5434', 7) + line('M' + (x - 1.5) + ' 106V26', '#c98a4d', 2.6) + leaf(x, 25, 14, -36, '#3e9a5c') + leaf(x, 25, 14, 216, '#2c7a4b') + dots([[x, 22]], '#ff9a2e', 11) + dots([[x - 1.6, 20.4]], '#ffd9a0', 3); };
      return ground(60, 111, 54, 5) + pole(13) + pole(107) + tufts([[8, 111], [20, 111], [101, 111], [113, 111]], '#5f9f4a', 3.6) + line('M13 32C30 62 90 62 107 32', '#5a3a2a', 3) +
        lantern(k, 26, 51, '#ffcf57', '#f09a2a', 0) + lantern(k, 48, 60, '#ff8f6b', '#dc5a48', 1) + lantern(k, 72, 60, '#8fd6a4', '#4fa878', 0) + lantern(k, 94, 51, '#ffcf57', '#f09a2a', 1);
    },
    hammock: function (k) {
      var post = function (x) { return line('M' + x + ' 106V30', '#8a5434', 9) + line('M' + (x - 2) + ' 104V32', '#c98a4d', 3.2) + dots([[x, 27]], '#cf9150', 12); };
      var bed = 'M22 50C34 92 86 92 98 50C92 60 76 65 60 65C44 65 28 60 22 50Z';
      return ground(60, 108, 52, 7) + post(12) + post(108) + tufts([[6, 109], [114, 109], [102, 110]], '#5f9f4a', 3.6) + line('M13 40L26 53M13 46L24 54M107 40L94 53M107 46L96 54', '#fff1d0', 2.4) +
        path('M20 47C40 62 80 62 100 47C94 58 78 63 60 63C42 63 26 58 20 47Z', '#c42a57') + path(bed, k.tone('#ff8f3a', '#d9661a', { cx: 0.35, cy: 0.1, r: 0.9 })) + '<g clip-path="' + k.clip(bed) + '">' + line('M36 48C38 70 42 80 46 92M60 56V92M84 48C82 70 78 80 74 92', '#fff1d0', 6) + '</g>' +
        oval(38, 55, 13, 6.6, k.tone('#fff6e4', '#ecd3b4'), ' transform="rotate(20 38 55)"') + line('M36 74.5v6M44 78.6v6M52 80.6v6M60 81v6M68 80.6v6M76 78.6v6M84 74.5v6', '#fff1d0', 2.6);
    },
    swing: function (k) {
      return ground(60, 110, 50, 6) + line('M28 18L12 108M28 18L38 108M92 18L82 108M92 18L108 108', '#8a5434', 7) + line('M26.6 19L11 106M91 19L81 106', '#c98a4d', 2.6) + line('M20 18H100', '#8a5434', 9) + line('M21 16H98', '#c98a4d', 3.2) +
        g(line('M46 20V78M74 20V78', '#dcb67a', 3.4) + '<rect x="37" y="76" width="46" height="9" rx="4.5" fill="' + k.tone('#f0587c', '#c42a57', { cy: 0 }) + '"/>', '', 'oa-swing', origin(60, 18)) +
        leaves([[24, 17, -150, 12], [32, 15, -60, 12], [44, 17, -140, 11], [56, 15, -50, 11], [66, 17, -130, 11], [78, 15, -50, 12], [90, 17, -140, 12], [98, 16, -30, 12], [36, 20, 60, 10], [60, 20, 110, 10], [84, 20, 70, 10]], '#3e9a5c') +
        g(blossom(), 'translate(28 13) scale(.26)') + g(blossom(), 'translate(60 12) scale(.3)') + g(blossom(), 'translate(93 13) scale(.26)') + tufts([[8, 112], [44, 112], [112, 112]], '#5f9f4a', 3.6);
    },
    fountain: function (k) {
      var st1 = k.tone('#f4ead8', '#cdb896', { cx: 0.32, cy: 0.2, r: 0.9, e: 0.55, w: 0.2 });
      return ground(60, 108, 54, 7) + path('M10 84H110C110 100 100 109 88 109H32C20 109 10 100 10 84Z', st1) + oval(60, 84, 50, 11, '#e2d2b4') + oval(60, 84, 44, 8.4, '#5fb8d6') + oval(56, 82.6, 34, 5, '#8fd6e8') +
        path('M53 84C56 74 56 66 54 56H66C64 66 64 74 67 84Z', st1) + path('M30 50H90C88 60 76 65 60 65C44 65 32 60 30 50Z', st1) + oval(60, 50, 30, 7, '#e2d2b4') + oval(60, 50, 25.5, 5, '#5fb8d6') +
        g(line('M36 53C32 62 30 70 30 80M84 53C88 62 90 70 90 80M48 56C46 64 45 72 45 82M72 56C74 64 75 72 75 82', '#bfeaf5', 3.6), '', 'oa-water') + g(mini(k, 'orange', 0, 0, 15), 'translate(60 34)') +
        g(line('M60 16C52 6 40 12 38 24M60 16C68 6 80 12 82 24M60 17V7', '#bfeaf5', 3.6) + dots([[35, 32], [85, 32], [44, 6], [77, 6]], '#8fd6e8', 4), '', 'oa-water ba-late') + line('M22 95H34M44 101H58M70 95H84M90 100H98', '#d8c6a4', 3.4);
    },
    treehouse: function (k) {
      return ground(60, 111, 46, 6) + path('M48 112C52 100 52 84 48 66H70C67 84 68 100 73 112Q60 115 48 112Z', k.tone('#a06d47', '#7a4c30')) + puff(k, 26, 40, 22, 20, 8, 0.2, 'dark') + puff(k, 94, 40, 22, 20, 8, 0.5, 'dark') + puff(k, 60, 26, 36, 22, 10, 0.3) +
        '<rect x="22" y="70" width="78" height="8" rx="4" fill="' + k.tone('#d9a263', '#a9713f', { cy: 0 }) + '"/>' + '<rect x="34" y="40" width="52" height="31" rx="3" fill="' + k.tone('#f2c48a', '#cf9150', { cx: 0.3, cy: 0.2, r: 0.9 }) + '"/>' + line('M36 50H84M36 60H84', '#cf9a5e', 2) +
        path('M26 43C36 34 46 24 52 18H68C74 24 84 34 94 43C80 47 40 47 26 43Z', k.tone('#f0587c', '#c42a57', { cx: 0.3, cy: 0.2, r: 0.9, e: 0.64 })) + line('M40 37H50M56 37H66M72 37H82M47 28H57M63 28H72', '#ff9db4', 2.6) +
        path('M64 71V58C64 49 78 49 78 58V71Z', '#8f562c') + dots([[74.6, 63]], '#ffd257', 2.6) + '<circle cx="48" cy="56" r="7.6" fill="#fff6e4"/><circle cx="48" cy="56" r="5.6" fill="#ffd257"/>' + line('M48 50.5V61.5M42.5 56H53.5', '#fff6e4', 1.8) +
        line('M82 78V111M96 78V111M82 85H96M82 94H96M82 103H96', '#8a5434', 4) + line('M81 80V110M95 80V110', '#c98a4d', 1.6) + puff(k, 22, 62, 14, 11, 7, 0.2) + puff(k, 104, 60, 12, 11, 7, 0.4) + mini(k, 'orange', 18, 38, 6.4) + mini(k, 'orange', 103, 36, 6.4) + mini(k, 'orange', 24, 64, 5.8) + mini(k, 'orange', 84, 16, 6) +
        line('M60 18V5', '#8a5434', 3) + path('M61 4L78 9L61 14Z', '#ffc23d') + tufts([[34, 113], [106, 113]], '#5f9f4a', 3.6);
    }
  };
  function item(id) {
    var k = new Kit(), known = Object.prototype.hasOwnProperty.call(ITEMS, id);
    return k.svg(120, 120, 'ba-item oa-item-' + (known ? id : 'other'), known ? ITEMS[id](k) : g(mini(k, 'orange', 0, 0, 34), 'translate(60 62)'));
  }

  // ---------------------------------------------------------------- the two pictures for the world map
  // One composition, two climates: sky ribbons and a round light at the top, hills, a landmark on the left, two friends on
  // the right, fruit in front. The corners are rounded (radius 34) and transparent.

  // The inside of a finished drawing, placed in another one. (Not a nested <svg>: page styles for svg must not reach it.)
  function placed(svg, x, y, s) { return g(svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''), 'translate(' + x + ' ' + y + ') scale(' + s + ')'); }
  function wave(y, amp, ph, n) {
    var d = 'M0 ' + r1(y + amp * Math.sin(ph)), i, step = 480 / n;
    for (i = 0; i < n; i++) { var x = i * step, f = function (t) { return y + amp * Math.sin(ph + t / 480 * TAU); }, sl = function (t) { return amp * Math.cos(ph + t / 480 * TAU) / 480 * TAU; }; d += 'C' + r1(x + step / 3) + ' ' + r1(f(x) + sl(x) * step / 3) + ' ' + r1(x + step * 2 / 3) + ' ' + r1(f(x + step) - sl(x + step) * step / 3) + ' ' + r1(x + step) + ' ' + r1(f(x + step)); }
    return d;
  }
  // Layers of light with a wavy lower edge.
  function veil(y, amp, ph, h, col, op) {
    var o = '', i, back = function (yy) {
      // the same kind of wave, walked from right to left
      return wave(yy, amp * 0.8, -ph - 0.5, 6).replace(/^M/, 'L').replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, x, v) { return r1(480 - x) + ' ' + v; });
    };
    for (i = 1; i <= 4; i++) o += path(wave(y, amp, ph, 6) + back(y - h * i / 4) + 'Z', col, ' opacity="' + op + '"');
    return o;
  }
  function land(name) {
    var k = new Kit(), b, frame = 'M34 0H446C466 0 480 14 480 34V326C480 346 466 360 446 360H34C14 360 0 346 0 326V34C0 14 14 0 34 0Z';
    if (name === 'snow') {
      var peak = function (x, y, w, h) {
        return path('M' + (x - w) + ' 270L' + (x - 6) + ' ' + (y + 5) + 'Q' + x + ' ' + (y - 2) + ' ' + (x + 6) + ' ' + (y + 5) + 'L' + (x + w) + ' 270Z', '#3f879f') + path('M' + (x + 1) + ' ' + y + 'Q' + (x + 4) + ' ' + (y + 1) + ' ' + (x + 6) + ' ' + (y + 5) + 'L' + (x + w) + ' 270H' + (x + w * 0.26) + 'L' + (x + 8) + ' ' + (y + h * 0.5) + 'Z', '#30718b') +
          path('M' + r1(x - w * 0.36) + ' ' + r1(y + h * 0.36) + 'L' + (x - 6) + ' ' + (y + 5) + 'Q' + x + ' ' + (y - 2) + ' ' + (x + 6) + ' ' + (y + 5) + 'L' + r1(x + w * 0.36) + ' ' + r1(y + h * 0.36) + 'L' + r1(x + w * 0.16) + ' ' + r1(y + h * 0.28) + 'L' + x + ' ' + r1(y + h * 0.42) + 'L' + r1(x - w * 0.18) + ' ' + r1(y + h * 0.27) + 'Z', '#d6ecf2');
      };
      b = '<rect width="480" height="360" fill="' + k.lin([[0, '#123a52'], [0.45, '#1f6f86'], [0.75, '#4fa3ae']]) + '"/>' + veil(96, 22, 0.6, 84, '#ff4f8b', 0.09) + veil(156, 18, 3.4, 72, '#7fe0c3', 0.1) +
        dots([[40, 40], [120, 26], [206, 58], [262, 30], [448, 118], [330, 96], [92, 92], [432, 36], [170, 118]], '#dff3ff', 3.4) + dot(366, 76, 52, '#fff3cf', ' opacity=".12"') + dot(366, 76, 42, '#fff3cf', ' opacity=".14"') + dot(366, 76, 32, k.tone('#fff6dc', '#ffe0a0')) + dots([[355, 68], [374, 86]], '#ffe3ac', 9) + dots([[376, 62]], '#ffe3ac', 6);
      b += peak(120, 118, 130, 150) + peak(300, 138, 120, 130) + peak(440, 128, 120, 140) + path(wave(244, 10, 0.4, 6) + 'V360H0Z', '#aebfe9') + T.pine(k, 196, 262, 0.86) + T.pine(k, 36, 262, 0.98) + T.pine(k, 236, 258, 0.6) + T.pine(k, 462, 258, 0.74);
      b += path(wave(270, 7, 2.6, 6) + 'V360H0Z', k.lin([[0, '#ffffff'], [1, '#d5ddf7']])) + ground(112, 303, 76, 8) + T.igloo(k, 112, 304, 1.38) + path(wave(330, 6, 0.8, 6) + 'V360H0Z', '#dfe6fa');
      b += placed(P.penguin({ stage: 'adult', variant: 0, mood: 'happy' }), 196, 160, 0.9) + placed(P.penguin({ stage: 'chick', variant: 13, mood: 'idle' }), 316, 178, 0.86);
      b += g(mini(k, 'blue', 0, 0, 13) + mini(k, 'rasp', 25, 3, 13) + mini(k, 'straw', 12, -13, 12) + mini(k, 'gold', 47, 1, 11), 'translate(34 332)') + dots([[210, 344], [300, 350], [450, 338], [160, 340]], '#ffffff', 6);
    } else {
      var dome = function (x, y, w, top, side, edge) {
        var h = 290 - y, q = function (f, yy) { return r1(x + w * f) + ' ' + r1(yy); }, left = 'M' + q(-1, 290) + 'C' + q(-0.72, 290 - h * 0.5) + ' ' + q(-0.42, y) + ' ' + q(0, y);
        return path(left + 'C' + q(0.42, y) + ' ' + q(0.72, 290 - h * 0.5) + ' ' + q(1, 290) + 'Z', top) + path('M' + q(0.06, y + 1) + 'C' + q(0.44, y + 1) + ' ' + q(0.72, 290 - h * 0.5) + ' ' + q(1, 290) + 'H' + r1(x + w * 0.42) + 'C' + q(0.5, 290 - h * 0.3) + ' ' + q(0.34, y + h * 0.26) + ' ' + q(0.06, y + 1) + 'Z', side) + line(left, edge, 4);
      };
      b = '<rect width="480" height="360" fill="' + k.lin([[0, '#1f7f96'], [0.22, '#7cc4b8'], [0.42, '#ffdca6'], [0.7, '#ffc27c']]) + '"/>' + veil(96, 22, 0.6, 84, '#fff2cf', 0.09) + veil(156, 18, 3.4, 72, '#fff0c0', 0.12) +
        sun(k, 366, 76, 32, '#fffbe2', '#ffe08a', '#fff3c0') + cloud(250, 60, 0.44, '#fffaf0', '#ffdcb8', 0.95) + cloud(440, 142, 0.4, '#fff6e2', '#ffcf9c', 0.95) + birds([[212, 104, 0.8], [240, 94, 0.62]], '#2f6f7d', 3);
      b += dome(110, 132, 150, '#93c9a6', '#80bb9b', '#d5e6b4') + dome(410, 146, 150, '#93c9a6', '#80bb9b', '#d5e6b4') + dome(270, 166, 150, '#6db584', '#5fa37a', '#c3dd93') + cottage(k, 292, 172, 0.5) + cypress(k, 326, 176, 0.36) + cypress(k, 260, 172, 0.36) +
        path(wave(244, 10, 0.4, 6) + 'V360H0Z', '#6cb36c') + line(wave(244, 10, 0.4, 6), '#cfe28c', 4) + smallTree(k, 222, 268, 0.62, '', 1) + smallTree(k, 456, 262, 0.72, '', 2);
      b += path(wave(270, 7, 2.6, 6) + 'V360H0Z', k.lin([[0, '#94cb69'], [1, '#74b254']])) + line(wave(270, 7, 2.6, 6), '#dbe996', 4) + placed(tree({ variant: 4, state: 'peek', mood: 'idle' }), 10, 60, 0.82) + path(wave(330, 6, 0.8, 6) + 'V360H0Z', '#7fbb5b');
      b += placed(cat({ variant: 1, size: 'grown', mood: 'happy' }), 196, 160, 0.9) + placed(cat({ variant: 0, size: 'kitten', mood: 'idle' }), 316, 172, 0.92);
      b += g(mini(k, 'orange', 0, 0, 13) + mini(k, 'orange', 25, 3, 13) + mini(k, 'orange', 12, -13, 12) + mini(k, 'orange', 47, 1, 11), 'translate(34 332)') + tufts([[210, 350], [300, 354], [452, 344]], '#5f9f4a');
    }
    return k.svg(480, 360, 'ba-item oa-land oa-land-' + (name === 'snow' ? 'snow' : 'orchard'), '<g clip-path="' + k.clip(frame) + '">' + b + '</g>');
  }

  // ---------------------------------------------------------------- icons

  var st = T.st, fl = T.fl;
  var ICONS = {
    // a cat's face
    orchard: function () {
      return fl('M6.4 8.6C6.3 4.6 9.2 3.6 11.8 5.8L18.6 11.6Q24 10.2 29.4 11.6L36.2 5.8C38.8 3.6 41.7 4.6 41.6 8.6L41.6 20Q44 23.6 44 28C44 37.6 35.6 43 24 43C12.4 43 4 37.6 4 28Q4 23.6 6.4 20ZM16 22.6A3.3 4.1 0 1 0 16 30.8A3.3 4.1 0 1 0 16 22.6ZM32 22.6A3.3 4.1 0 1 0 32 30.8A3.3 4.1 0 1 0 32 22.6ZM21.4 31.4Q21 30.4 22.4 30.4H25.6Q27 30.4 26.6 31.4L25.4 33.4V34.4Q27.4 36.4 29.8 34.6A1.3 1.3 0 0 1 31.4 36.6Q27.4 39.4 24 36.8Q20.6 39.4 16.6 36.6A1.3 1.3 0 0 1 18.2 34.6Q20.6 36.4 22.6 34.4V33.4Z');
    },
    world: function () { return st('M24 5A19 19 0 1 0 24 43A19 19 0 1 0 24 5ZM24 5C14 14 14 34 24 43C34 34 34 14 24 5ZM6 18.5H42M6 29.5H42', 4.2); },
    pencil: function () { return fl('M31.5 7.5Q34 5 36.5 7.5L40.5 11.5Q43 14 40.5 16.5L38 19L29 10ZM26.6 12.4L35.6 21.4L17.5 39.5Q16.6 40.4 15.4 40.7L7.6 42.6Q4.9 43.1 5.4 40.4L7.3 32.6Q7.6 31.4 8.5 30.5Z'); }
  };
  function icon(name) { return new Kit().svg(48, 48, 'ba-icon oa-icon-' + name, (ICONS[name] || ICONS.orchard)()); }

  return { cat: cat, tree: tree, fruit: fruit, scene: scene, land: land, stand: stand, wiper: wiper, paw: paw, item: item, icon: icon };
});
