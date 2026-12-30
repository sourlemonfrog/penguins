/*
 * PenguinArt: every picture in the game, as SVG strings. No DOM, no network, no dependencies.
 *
 * House style
 *  - Light always comes from the upper left: each form is one flat colour plus one soft shade on
 *    its lower right (a radial gradient with a narrow edge, so no filters and few clip paths).
 *  - No outlines on big shapes. Faces are drawn in ink with round caps.
 *  - Motion lives in css/art.css (prefix ba-). Every drawing must look right with no CSS at all,
 *    because the scenery layers may be used as background images.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.PenguinArt = api;
})(this, function () {
  'use strict';

  var INK = '#1c2b45';
  var SHADOW = '#5b6aa6';

  // ---------------------------------------------------------------- helpers

  function r1(n) { return Math.round(n * 10) / 10; }

  function mix(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), out = '#';
    for (var sh = 16; sh >= 0; sh -= 8) {
      var ca = (pa >> sh) & 255, cb = (pb >> sh) & 255;
      out += ('0' + Math.round(ca + (cb - ca) * t).toString(16)).slice(-2);
    }
    return out;
  }

  // One Kit per drawing: hands out ids that are unique across every call.
  var seq = 0;
  function Kit() {
    this.id = 'ba' + (++seq).toString(36) + '-';
    this.count = 0;
    this.defs = '';
    this.cache = {};
  }
  Kit.prototype.next = function () { return this.id + (this.count++); };
  // Soft two-tone fill: base colour with a shaded lower-right rim.
  Kit.prototype.tone = function (base, shade, o) {
    o = o || {};
    var cx = o.cx == null ? 0.36 : o.cx, cy = o.cy == null ? 0.32 : o.cy;
    var r = o.r || 0.76, e = o.e || 0.74, w = o.w || 0.1;
    var key = [base, shade, cx, cy, r, e, w].join();
    if (!this.cache[key]) {
      var id = this.next();
      this.defs += '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '">' +
        '<stop offset="' + e + '" stop-color="' + base + '"/>' +
        '<stop offset="' + r1((e + w) * 100) / 100 + '" stop-color="' + shade + '"/></radialGradient>';
      this.cache[key] = 'url(#' + id + ')';
    }
    return this.cache[key];
  };
  Kit.prototype.lin = function (stops, x1, y1, x2, y2) {
    var id = this.next(), s = '';
    for (var i = 0; i < stops.length; i++) {
      s += '<stop offset="' + stops[i][0] + '" stop-color="' + stops[i][1] + '"' +
        (stops[i][2] == null ? '' : ' stop-opacity="' + stops[i][2] + '"') + '/>';
    }
    this.defs += '<linearGradient id="' + id + '" x1="' + (x1 || 0) + '" y1="' + (y1 || 0) +
      '" x2="' + (x2 || 0) + '" y2="' + (y2 == null ? 1 : y2) + '">' + s + '</linearGradient>';
    return 'url(#' + id + ')';
  };
  Kit.prototype.clip = function (d) {
    var id = this.next();
    this.defs += '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
    return 'url(#' + id + ')';
  };
  Kit.prototype.svg = function (w, h, cls, body, extra) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" class="ba-svg ' + cls +
      '" aria-hidden="true" focusable="false"' + (extra || '') + '>' +
      (this.defs ? '<defs>' + this.defs + '</defs>' : '') + body + '</svg>';
  };

  function path(d, fill, more) { return '<path d="' + d + '" fill="' + fill + '"' + (more || '') + '/>'; }
  function line(d, stroke, w, more) {
    return '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w +
      '" stroke-linecap="round" stroke-linejoin="round"' + (more || '') + '/>';
  }
  function oval(cx, cy, rx, ry, fill, more) {
    return '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy) + '" rx="' + r1(rx) + '" ry="' + r1(ry) + '" fill="' + fill + '"' + (more || '') + '/>';
  }
  function dot(cx, cy, r, fill, more) {
    return '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(r) + '" fill="' + fill + '"' + (more || '') + '/>';
  }
  // Many round dots in one path element.
  function dots(pts, colour, w, more) {
    var d = '';
    for (var i = 0; i < pts.length; i++) d += 'M' + r1(pts[i][0]) + ' ' + r1(pts[i][1]) + 'h.01';
    return line(d, colour, w, more);
  }
  function g(inner, tf, cls, style) {
    return '<g' + (tf ? ' transform="' + tf + '"' : '') + (cls ? ' class="' + cls + '"' : '') +
      (style ? ' style="' + style + '"' : '') + '>' + inner + '</g>';
  }
  function origin(x, y) { return 'transform-origin:' + r1(x) + 'px ' + r1(y) + 'px'; }
  function ground(cx, cy, rx, ry, o) { return oval(cx, cy, rx, ry, SHADOW, ' opacity="' + (o || 0.28) + '"'); }

  // Symmetric closed path. Points are offsets from cx; segs run from top centre to bottom centre.
  function sym(cx, y0, segs) {
    var p = function (x, y) { return r1(cx + x) + ' ' + r1(y); };
    var d = 'M' + p(0, y0), i, s, prev;
    for (i = 0; i < segs.length; i++) { s = segs[i]; d += 'C' + p(s[0], s[1]) + ' ' + p(s[2], s[3]) + ' ' + p(s[4], s[5]); }
    for (i = segs.length - 1; i >= 0; i--) {
      s = segs[i]; prev = i ? [segs[i - 1][4], segs[i - 1][5]] : [0, y0];
      d += 'C' + p(-s[2], s[3]) + ' ' + p(-s[0], s[1]) + ' ' + p(-prev[0], prev[1]);
    }
    return d + 'Z';
  }

  function sampleSegs(x0, y0, segs, n) {
    var out = [[x0, y0]], px = x0, py = y0;
    segs.forEach(function (s) {
      for (var i = 1; i <= n; i++) {
        var t = i / n, u = 1 - t;
        out.push([
          u * u * u * px + 3 * u * u * t * s[0] + 3 * u * t * t * s[2] + t * t * t * s[4],
          u * u * u * py + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5]
        ]);
      }
      px = s[4]; py = s[5];
    });
    return out;
  }

  // ---------------------------------------------------------------- small berries

  // Compact berries for baskets, bushes, bubbles. x,y is the centre.
  function mini(k, kind, x, y, r) {
    var s = r / 10, b = '';
    if (kind === 'blue') {
      b = dot(0, 0, 10, k.tone('#5a6fe0', '#3442a3')) +
        path('M-4.5 -5 L-2 -8.5 L0 -5.8 L2.4 -8.6 L4.6 -5 L2.6 -2.4 L-2.6 -2.4Z', '#26327f') +
        oval(-4.2, 1, 1.9, 3, '#a9b6ff', ' transform="rotate(24 -4 1)"');
    } else if (kind === 'orange') {
      b = dot(0, 0.5, 10, k.tone('#ff9f33', '#e8780f')) + path('M0.5 -7C2 -13 8 -14.5 12.5 -12.5C10.5 -7.5 5 -5.5 0.5 -7Z', '#3e9a5c') +
        path('M0 -5.4L-3.4 -6.6L-1.4 -8.2L0 -10.4L1.4 -8.2L3.4 -6.6Z', '#2c7a4b') + oval(-4.4, -2.4, 1.8, 2.8, '#ffd9a0', ' transform="rotate(32 -4.4 -2.4)"') + dots([[-1, 5], [4.6, 2.6]], '#f08a1e', 1.6);
    } else if (kind === 'straw') {
      b = path('M0 11 C-6 8 -10.5 1 -9 -5 C-7 -9 -3 -8 0 -6.5 C3 -8 7 -9 9 -5 C10.5 1 6 8 0 11Z', k.tone('#f0415f', '#bd1f49')) +
        dots([[-4, 0], [1, 1], [5, -1], [-1.5, 5], [3, 5]], '#ffd98a', 1.7) +
        path('M0 -5 L-7.5 -6 L-3.6 -8.6 L-3.8 -12 L0 -9.6 L3.8 -12 L3.6 -8.6 L7.5 -6Z', '#3fae6d');
    } else {
      var gold = kind === 'gold', f = gold ? k.tone('#ffd257', '#f09a1f') : k.tone('#f2527c', '#b81f4f');
      var c = [[-6, -4], [0, -5.5], [6, -4], [-4, 1.5], [3.6, 1.5], [0, 6.5]];
      b = dot(0, -1, 5, gold ? '#f7b63c' : '#d93866');
      for (var i = 0; i < c.length; i++) b += dot(c[i][0], c[i][1], 4.6, f);
      b += path('M0 -5 L-6.5 -7 L-2.6 -9 L0 -12.5 L2.6 -9 L6.5 -7Z', '#3fae6d');
    }
    return g(b, 'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + r1(s * 100) / 100 + ')');
  }

  function leaf(x, y, len, rot, fill) {
    return path('M0 0 C' + r1(len * 0.2) + ' ' + r1(-len * 0.42) + ' ' + r1(len * 0.75) + ' ' + r1(-len * 0.4) + ' ' + len + ' 0 C' +
      r1(len * 0.75) + ' ' + r1(len * 0.3) + ' ' + r1(len * 0.2) + ' ' + r1(len * 0.3) + ' 0 0Z', fill || '#3fae6d',
      ' transform="translate(' + r1(x) + ' ' + r1(y) + ') rotate(' + rot + ')"');
  }

  function fruit(kind) {
    var k = new Kit(), b = '';
    var glint = function (x, y, rx, ry, rot) { return oval(x, y, rx, ry, '#fff', ' opacity=".75" transform="rotate(' + rot + ' ' + x + ' ' + y + ')"'); };
    if (kind === 'straw') {
      b = path('M32 60 C19 54 6.5 39 8 27 C9.5 16 23 14 32 20 C41 14 54.5 16 56 27 C57.5 39 45 54 32 60Z', k.tone('#f4455f', '#bf1f48')) +
        line('M19 32v2M28 38v2M38 31v2M46 35v2M23 46v2M34 49v2M42 45v2M31 28v2', '#ffdc8c', 3) +
        glint(16, 28, 2.6, 5, 24) +
        path('M32 24 C26 28 16 25 13 18 C19 18 21 17 23 15 C20 12 20 8 21 5 C26 6 29 9 31 12 L31 4 L35 4 L34 12 C37 8 41 6 45 7 C45 11 44 13 41 16 C44 18 47 19 51 18 C48 25 38 28 32 24Z', k.tone('#4cc07c', '#2b8f5a'));
    } else if (kind === 'rasp' || kind === 'gold') {
      var gold = kind === 'gold';
      var f = gold ? k.tone('#ffd65e', '#f3a11f') : k.tone('#f4577f', '#c02253');
      var under = gold ? '#d9820f' : '#8f1640';
      var pts = [[18, 27], [27, 24.5], [37, 24.5], [46, 27], [15.5, 36.5], [25, 35], [35, 35], [45.5, 35.5], [20, 45], [30, 45.5], [41, 44.5], [25.5, 53.5], [35, 53.5]];
      b = path('M32 60 C16 55 10 38 14 27 C20 18 44 18 50 27 C54 38 48 55 32 60Z', under);
      for (var i = 0; i < pts.length; i++) b += dot(pts[i][0], pts[i][1], 6.4, f);
      b += dots([[15.5, 25], [24.5, 22.5], [13.5, 34], [22.8, 32.8], [18, 42.5]], gold ? '#fff6cf' : '#ffc4d4', 2.8);
      b += path('M32 21 C27 25 18 23 13 17 C19 17 22 15 24 13 C22 10 22 7 23 4 C27 6 29 8 31 11 L31 3 L35 3 L34 11 C36 8 39 6 42 5 C43 8 42 11 40 13 C43 15 46 16 51 16 C46 23 37 25 32 21Z', k.tone('#4cc07c', '#2b8f5a'));
      if (gold) b += g(path('M54 36 Q55.5 42.5 62 44 Q55.5 45.5 54 52 Q52.5 45.5 46 44 Q52.5 42.5 54 36Z', '#fffbe6') +
        path('M8 6 Q9 10 13 11 Q9 12 8 16 Q7 12 3 11 Q7 10 8 6Z', '#fffbe6'), '', 'ba-glint');
    } else {
      b = leaf(30, 14, 22, -28, '#3fae6d') + leaf(33, 15, 18, 200, '#2f9460') +
        dot(32, 37, 23.5, k.tone('#5b70e2', '#3140a0')) +
        path('M22 25 L24 18.5 L29 21.5 L32 16.5 L35.5 21.5 L41 18.5 L42.5 25 L38 30 L26.5 30Z', '#7f91f2') +
        oval(32.3, 25, 7.2, 4, '#222d74') +
        glint(16.5, 36, 3, 6, 18) + dots([[21, 48]], '#a9b6ff', 3.4);
    }
    return k.svg(64, 64, 'ba-fruit ba-fruit-' + kind, b);
  }

  // ---------------------------------------------------------------- penguins

  // T head top, H head half-width at the eye line E, W belly half-width at B, dx eye offset.
  var SHAPES = {
    egg: { T: 42, H: 46, E: 90, W: 56, B: 142, dx: 18.5 },
    round: { T: 55, H: 51, E: 102, W: 64, B: 146, dx: 20 },
    tall: { T: 30, H: 43, E: 78, W: 50, B: 138, dx: 17.5 },
    chick: { T: 80, H: 47, E: 122, W: 54, B: 152, dx: 19 }
  };
  var SHAPE_ORDER = ['egg', 'round', 'tall'];

  function bodySegs(a) {
    return [
      [a.H * 0.72, a.T, a.H, a.T + (a.E - a.T) * 0.45, a.H, a.E],
      [a.H, a.E + 18, a.W, a.B - 26, a.W, a.B],
      [a.W, 173, a.W * 0.62, 184, 0, 184]
    ];
  }
  function halfWidth(a, y) {
    var pts = a.pts || (a.pts = sampleSegs(0, a.T, bodySegs(a), 24)), best = 0;
    for (var i = 1; i < pts.length; i++) {
      if (pts[i - 1][1] <= y && pts[i][1] >= y) {
        var span = pts[i][1] - pts[i - 1][1] || 1;
        best = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * (y - pts[i - 1][1]) / span;
        break;
      }
    }
    return best;
  }

  // Fluffy outline for chicks: the body curve re-cut into soft scallops.
  function fluffPath(a, n, amp) {
    var right = sampleSegs(0, a.T, bodySegs(a), 24), all = right.slice(), i;
    for (i = right.length - 2; i > 0; i--) all.push([-right[i][0], right[i][1]]);
    all.push(all[0]);
    var len = [0];
    for (i = 1; i < all.length; i++) len.push(len[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
    var total = len[len.length - 1], pts = [], j = 1;
    for (i = 0; i < n; i++) {
      var at = total * i / n;
      while (len[j] < at) j++;
      var t = (at - len[j - 1]) / (len[j] - len[j - 1] || 1);
      pts.push([80 + all[j - 1][0] + (all[j][0] - all[j - 1][0]) * t, all[j - 1][1] + (all[j][1] - all[j - 1][1]) * t]);
    }
    var d = 'M' + r1(pts[0][0]) + ' ' + r1(pts[0][1]);
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      var k = amp * (i % 2 ? 1 : 1.35);
      d += 'Q' + r1((p[0] + q[0]) / 2 + dy / l * k + dx * 0.12) + ' ' + r1((p[1] + q[1]) / 2 - dx / l * k + dy * 0.12) + ' ' + r1(q[0]) + ' ' + r1(q[1]);
    }
    return d + 'Z';
  }
  var CHICK_BODY = fluffPath(SHAPES.chick, 19, 8);

  // body, shade, accent (tuft), beak, belly, iris
  var COATS = [
    { b: '#4459c4', s: '#2f3f97', a: '#ff6f8f', k: '#ffb02e', w: '#fbf7ff', i: '#4b6be0' }, // blueberry
    { b: '#b93a6c', s: '#8d2551', a: '#ffc23d', k: '#ffa24a', w: '#fff3ee', i: '#a8386a' }, // raspberry jam
    { b: '#1f8f98', s: '#156a75', a: '#ff8a6b', k: '#ff8a5c', w: '#f3fffb', i: '#1c8a92' }, // lagoon
    { b: '#34436b', s: '#222e50', a: '#ffc23d', k: '#ff7d6b', w: '#f7f9ff', i: '#7a5a35' }, // midnight
    { b: '#8468cf', s: '#634aad', a: '#7fe0c3', k: '#ff9a4d', w: '#fdf6ff', i: '#7a4fd0' }, // violet
    { b: '#3aa981', s: '#268162', a: '#f7577f', k: '#ffb02e', w: '#fbfff2', i: '#2b8a5f' }, // mint
    { b: '#5a9fe0', s: '#3f7dc0', a: '#ffe066', k: '#ff8a5c', w: '#f8fcff', i: '#2f7fc9' }, // sky
    { b: '#8d5b4c', s: '#6a4037', a: '#ffb87a', k: '#ffb02e', w: '#fff4e2', i: '#7b4a2e' }, // cocoa
    { b: '#ee7a66', s: '#c95848', a: '#5a6fe0', k: '#ffc23d', w: '#fff6ec', i: '#c2503f' }  // coral
  ];

  function look(variant) {
    var v = (((variant | 0) % 36) + 36) % 36, c = v % 9, b = (v - c) / 9;
    return {
      v: v, coat: COATS[c],
      shape: SHAPE_ORDER[(c + b) % 3],
      tuft: (3 * c + 3 * b + 1) % 8,
      belly: (c + 2 * b) % 5,
      brow: (2 * c + b) % 5,
      cheek: (c + b) % 4,
      extra: (c + 3 * b + 2) % 4,
      delay: -r1((v * 2.37) % 9)
    };
  }

  // Head decorations, drawn behind the head so the roots are hidden. Origin: top of head.
  function tuft(type, k, main, dark) {
    var f = k.tone(main, dark);
    switch (type) {
      case 0: // three feathers
        return path('M-3 10 C-22 2 -23 -9 -20 -15 C-12 -13 -5 -6 -2 4Z', f) + path('M3 10 C22 2 23 -9 20 -15 C12 -13 5 -6 2 4Z', f) +
          path('M-7 8 C-10 -8 -5 -20 0 -24 C5 -20 10 -8 7 8Z', f);
      case 1: // swept wave
        return path('M-15 10 C-20 -10 -4 -24 24 -20 C17 -17 14 -13 15 -9 C21 -10 25 -8 28 -5 C19 -3 14 2 13 12Z', f);
      case 2: // mohawk
        return path('M-26 14 L-25 -4 Q-19 -5 -15 1 L-12 -16 Q-6 -15 -3 -7 L2 -23 Q8 -20 9 -9 L17 -16 Q20 -8 18 0 L26 -4 Q28 6 25 15Z', f, ' stroke="' + main + '" stroke-width="2" stroke-linejoin="round"');
      case 3: // long crest feathers, one spray to each side
        return path('M2 12C8 -14 28 -20 47 -10C39 -8 35 -5 33 -1C40 -1 46 3 50 10C40 8 30 11 24 18Z', f) + path('M-2 12C-8 -14 -28 -20 -47 -10C-39 -8 -35 -5 -33 -1C-40 -1 -46 3 -50 10C-40 8 -30 11 -24 18Z', f);
      case 4: // leafy sprig
        return line('M0 8 C0 -4 -1 -8 -3 -13', '#2b8f5a', 4) +
          leaf(-1, -3, 25, -24, k.tone('#56c987', '#2f9a63')) + leaf(-1, -5, 23, 208, k.tone('#56c987', '#2f9a63'));
      case 5: // spring curl
        return line('M5 13C10 -5 5 -20 -7 -20C-18 -20 -19 -5 -9 -4C-4 -4 -2 -8 -4 -11', main, 6);
      case 6: // pom-pom puff
        return dot(-11, 0, 10, f) + dot(11, 0, 10, f) + dot(0, -9, 12, f);
      default: // floppy cowlick
        return path('M-10 10 C-18 -6 -30 -8 -36 -4 C-32 -18 -12 -20 -3 -8 C0 -18 10 -22 18 -19 C12 -13 11 -4 12 10Z', f);
    }
  }

  function bellyPaths(type, a) {
    var E = a.E, L = a.H - 5, n = a.H * 0.64, bw = a.W * 0.74, B = a.B, low = [[bw, 171, bw * 0.62, 180, 0, 180]];
    var join = [[L, E + 19, n, E + 23, n, E + 34], [n, E + 43, bw, Math.max(B - 14, E + 40), bw, B + 9]];
    var heart = [[5, E - 27, L, E - 32, L, E + 1]];
    switch (type) {
      case 1: // separate mask and tummy with a coloured collar between
        return [sym(80, E - 11, heart.concat([[L, E + 21, 22, E + 26, 0, E + 26]])),
          sym(80, E + 38, [[bw * 0.6, E + 38, bw, B - 12, bw, B + 8]].concat(low))];
      case 2: // one big soft shape
        return [sym(80, E - 27, [[L * 0.7, E - 27, L, E - 15, L, E + 2]].concat(join, low))];
      case 3: // deep forehead point
        return [sym(80, E + 3, [[2, E - 14, 7, E - 27, 19, E - 27], [L - 5, E - 27, L, E - 13, L, E + 2]].concat(join, low))];
      case 4: // mask plus sweetheart bib
        return [sym(80, E - 11, heart.concat([[L, E + 21, 22, E + 26, 0, E + 26]])),
          sym(80, E + 48, [[5, E + 36, bw + 2, E + 28, bw + 2, B + 4]].concat(low))];
      default: // heart-shaped face running into the tummy
        return [sym(80, E - 11, heart.concat(join, low))];
    }
  }

  function eye(x, y, rx, ry, iris, up) {
    return oval(x, y, rx, ry, INK) +
      oval(x, y + ry * 0.42, rx * 0.68, ry * 0.46, iris, ' opacity=".85"') +
      dot(x - rx * 0.28, y - ry * (up ? 0.46 : 0.38), rx * 0.42, '#fff') +
      dot(x + rx * 0.36, y + ry * 0.36, rx * 0.19, '#fff');
  }

  function brows(type, a, mood, ink, accent, hat) {
    if (hat && mood !== 'hungry') return '';
    var y = a.E - 19, dx = a.dx, l = 80 - dx, r = 80 + dx;
    if (mood === 'hungry') return line('M' + (l - 7) + ' ' + (y + 3) + 'Q' + (l + 1) + ' ' + (y - 3) + ' ' + (l + 7) + ' ' + (y - 5) + 'M' + (r + 7) + ' ' + (y + 3) + 'Q' + (r - 1) + ' ' + (y - 3) + ' ' + (r - 7) + ' ' + (y - 5), ink, 4);
    switch (type) {
      case 1: return line('M' + (l - 6) + ' ' + (y + 1) + 'L' + (l + 5) + ' ' + (y - 1) + 'M' + (r + 6) + ' ' + (y + 1) + 'L' + (r - 5) + ' ' + (y - 1), accent, 5.5);
      case 2: return line('M' + (l - 7) + ' ' + (y + 1) + 'Q' + l + ' ' + (y - 7) + ' ' + (l + 7) + ' ' + y + 'M' + (r + 7) + ' ' + (y + 1) + 'Q' + r + ' ' + (y - 7) + ' ' + (r - 7) + ' ' + y, ink, 3.6);
      case 3: return dots([[l, y - 1], [r, y - 1]], ink, 6.5);
      case 4: return line('M' + (l - 7) + ' ' + y + 'L' + (l + 6) + ' ' + y + 'M' + (r + 7) + ' ' + (y - 3) + 'Q' + r + ' ' + (y - 9) + ' ' + (r - 7) + ' ' + (y - 4), ink, 4);
      default: return '';
    }
  }

  function cheeks(type, a, coat, chick) {
    var y = a.E + 15, x = a.dx + 13;
    if (chick || type === 0) return oval(80 - x, y, 6.5, 4.5, '#ff9fb2', ' opacity=".8"') + oval(80 + x, y, 6.5, 4.5, '#ff9fb2', ' opacity=".8"');
    if (type === 1) return dots([[80 - x - 4, y - 1], [80 - x + 2, y + 3], [80 - x + 3, y - 4], [80 + x + 4, y - 1], [80 + x - 2, y + 3], [80 + x - 3, y - 4]], mix(coat.b, '#ffffff', 0.25), 3.4);
    if (type === 2) return line('M' + (80 - x - 4) + ' ' + y + 'a3.2 3.2 0 1 1 3.2 3.2M' + (80 + x + 4) + ' ' + y + 'a3.2 3.2 0 1 0 -3.2 3.2', '#ff7f9c', 3);
    // little hearts
    var h = 'c-1.5 -5 -8 -3.5 -6 1.5 c1 2.5 4 4 6 6 c2 -2 5 -3.5 6 -6 c2 -5 -4.5 -6.5 -6 -1.5Z';
    return path('M' + (80 - x) + ' ' + (y - 2) + h + 'M' + (80 + x) + ' ' + (y - 2) + h, '#ff7f9c');
  }

  function beak(y, mood, main, dark, s) {
    var b;
    if (mood === 'happy') {
      b = path('M69 ' + y + 'C69 ' + (y + 19) + ' 91 ' + (y + 19) + ' 91 ' + y + 'Z', '#8c1f45') +
        oval(80, y + 11, 5.5, 3.4, '#ff8aa0') +
        path('M66 ' + (y + 1) + 'C70 ' + (y - 9) + ' 90 ' + (y - 9) + ' 94 ' + (y + 1) + 'C88 ' + (y + 5) + ' 72 ' + (y + 5) + ' 66 ' + (y + 1) + 'Z', main);
    } else if (mood === 'hungry') {
      b = path('M70 ' + (y + 3) + 'C73 ' + (y - 7) + ' 87 ' + (y - 7) + ' 90 ' + (y + 3) + 'C88 ' + (y + 9) + ' 72 ' + (y + 9) + ' 70 ' + (y + 3) + 'Z', main) +
        line('M73 ' + (y + 5) + 'Q80 ' + (y - 0.5) + ' 87 ' + (y + 5), dark, 2.8);
    } else {
      b = path('M67.5 ' + y + 'C72 ' + (y - 8) + ' 88 ' + (y - 8) + ' 92.5 ' + y + 'C90 ' + (y + 7) + ' 84 ' + (y + 11) + ' 80 ' + (y + 11) + 'C76 ' + (y + 11) + ' 70 ' + (y + 7) + ' 67.5 ' + y + 'Z', dark) +
        path('M67.5 ' + y + 'C72 ' + (y - 8) + ' 88 ' + (y - 8) + ' 92.5 ' + y + 'C86 ' + (y + 5) + ' 74 ' + (y + 5) + ' 67.5 ' + y + 'Z', main);
    }
    b += oval(76, y - 3, 3, 1.3, '#fff', ' opacity=".6"');
    return s ? g(b, 'translate(80 ' + y + ') scale(' + s + ') translate(-80 ' + (-y) + ')') : b;
  }

  function feet(dx, main, dark, s) {
    var foot = 'M-17 -4C-17 -13 -8 -16 0 -16C8 -16 17 -13 17 -4C17 1 9 2 6 -1.5C4 2 -4 2 -6 -1.5C-9 2 -17 1 -17 -4Z';
    var one = function (x) {
      return g(path(foot, main) + line('M-5.5 -3V-8M5.5 -3V-8', dark, 2.4), 'translate(' + x + ' 191) scale(' + (s || 1) + ')');
    };
    return one(80 - dx) + one(80 + dx);
  }

  var WING = 'M-9 -3C-15 13 -15 32 -5 45C0 51 8 48 10 40C14 26 13 9 9 -3C5 -11 -5 -11 -9 -3Z';
  function wings(a, fill, mood, s, chick, waves) {
    var y = a.E + (chick ? 24 : 25), x = halfWidth(a, y) - 3;
    var ang = mood === 'happy' ? 138 + (a.W - 50) * 1.2 : mood === 'hungry' ? (chick ? -52 : -46) : a.W > 60 ? 13 : 20;
    if (mood === 'hungry') y += 6;
    var wing = function (cls) {
      return g(g(path(WING, fill), '', cls, origin(0, 0)), 'rotate(' + ang + ') scale(' + s + ')');
    };
    var idle = mood === 'idle', flap = mood === 'happy' ? 'ba-flap' : '';
    return g(wing(flap), 'translate(' + r1(80 - x) + ' ' + y + ')') +
      g(wing(idle && waves ? 'ba-wave' : flap), 'translate(' + r1(80 + x) + ' ' + y + ') scale(-1 1)');
  }

  function bubble(k, a) {
    var y = Math.max(23, a.T - 12);
    return g(dots([[115, y + 25]], '#fff', 6) + dots([[121, y + 18]], '#fff', 9) + oval(137, y, 21, 20, '#fff') + mini(k, 'rasp', 137, y + 2, 12.5), '', 'ba-think');
  }

  function eyesFor(a, mood, iris, rx, ry) {
    var y = a.E, l = 80 - a.dx, r = 80 + a.dx;
    if (mood === 'happy') {
      return line('M' + (l - 9) + ' ' + (y + 3) + 'Q' + l + ' ' + (y - 12) + ' ' + (l + 9) + ' ' + (y + 3) + 'M' + (r - 9) + ' ' + (y + 3) + 'Q' + r + ' ' + (y - 12) + ' ' + (r + 9) + ' ' + (y + 3), INK, 5.5);
    }
    var up = mood === 'hungry';
    return g(eye(l, y, rx, ry, iris, up) + eye(r, y, rx, ry, iris, up), '', 'ba-blink', origin(80, y + 2));
  }

  function adult(k, o, L) {
    var a = SHAPES[L.shape], c = L.coat, wear = o.wear, mood = o.mood;
    var body = k.tone(c.b, c.s), white = k.tone(c.w, mix(c.w, c.b, 0.2), { cx: 0.4, cy: 0.3, r: 0.78, e: 0.72 });
    var out = '', coversTop = wear === 'hat-red' || wear === 'crown';
    var accentDark = mix(c.a, '#7a1f3a', 0.28);
    if (!coversTop) out += g(tuft(L.tuft, k, c.a, accentDark), 'translate(80 ' + (a.T + 5) + ')');
    out += path(sym(80, a.T, bodySegs(a)), body);
    out += oval(80 - a.H * 0.5, a.T + 15, 8, 4.5, '#fff', ' opacity=".28" transform="rotate(-38 ' + r1(80 - a.H * 0.5) + ' ' + (a.T + 15) + ')"');
    bellyPaths(L.belly, a).forEach(function (d) { out += path(d, white); });
    // tummy marks
    var ty = Math.max(a.B - 2, a.E + 52), tint = mix(c.b, c.w, 0.5);
    if (L.extra === 1) out += dots([[62, ty], [97, ty + 3], [72, ty + 13], [88, ty + 17], [104, ty + 16], [57, ty + 16]], tint, 5);
    if (L.extra === 2) out += path('M80 ' + ty + 'c-2.5 -8 -14 -6 -10.5 3 c1.7 4.4 7 7 10.5 10.5 c3.5 -3.5 8.8 -6.1 10.5 -10.5 c3.5 -9 -8 -11 -10.5 -3Z', c.a);
    if (L.extra === 3) out += line('M66 ' + (ty + 4) + 'q4 5 8 0M86 ' + (ty + 4) + 'q4 5 8 0M76 ' + (ty + 14) + 'q4 5 8 0', tint, 3.6);
    out += brows(L.brow, a, mood, mix(c.s, INK, 0.35), c.a, wear === 'hat-red');
    out += cheeks(mood === 'happy' ? 0 : L.cheek, a, c);
    out += eyesFor(a, mood, c.i, 10.5, 12.5);
    out += beak(a.E + 11, mood, c.k, mix(c.k, '#c2331f', 0.42));
    out += wings(a, mix(c.b, c.s, 0.6), mood, 1, false, L.v % 2);
    out += feet(23, k.tone(c.k, mix(c.k, '#c2331f', 0.35)), mix(c.k, '#c2331f', 0.5));
    out += wearable(k, wear, a);
    return [out, a];
  }

  function chick(k, o, L) {
    var a = SHAPES.chick, c = L.coat, wear = o.wear, mood = o.mood;
    var base = mix('#b3abd8', c.b, 0.16), shade = mix('#8f86bd', c.b, 0.2), face = '#f6f2ff';
    var out = '', coversTop = wear === 'hat-red' || wear === 'crown';
    if (!coversTop) out += g(tuft(L.tuft, k, mix(c.a, '#ffffff', 0.12), mix(c.a, '#7a6aa8', 0.35)), 'translate(80 ' + (a.T - 1) + ') scale(.8)');
    out += path(CHICK_BODY, k.tone(base, shade));
    out += path(sym(80, a.E + 20, [[24, a.E + 20, 36, a.B - 10, 36, a.B + 6], [36, 174, 22, 181, 0, 181]]), mix(base, '#ffffff', 0.42));
    out += path(sym(80, a.T + 1, [[33, a.T + 1, 47, a.E - 24, 46, a.E + 2], [45, a.E + 20, 26, a.E + 22, 0, a.E + 22]]), k.tone(mix(shade, '#4a3f80', 0.12), mix(shade, '#4a3f80', 0.34)));
    out += path(sym(80, a.E - 13, [[5, a.E - 27, 40, a.E - 30, 40, a.E + 2], [40, a.E + 22, 20, a.E + 27, 0, a.E + 27]]), k.tone(face, '#dcd3f3'));
    out += line('M66 158q5 5 10 0M84 158q5 5 10 0M75 167q5 5 10 0', base, 3.4);
    out += brows(mood === 'hungry' ? 0 : (L.brow === 1 ? 2 : L.brow), a, mood, mix(shade, INK, 0.45), shade, wear === 'hat-red');
    out += cheeks(0, a, c, true);
    out += eyesFor(a, mood, c.i, 11.5, 13.5);
    out += beak(a.E + 11, mood, c.k, mix(c.k, '#c2331f', 0.42), 0.82);
    out += wings(a, mix(base, shade, 0.75), mood, 0.74, true, L.v % 2);
    out += feet(19, c.k, mix(c.k, '#c2331f', 0.5), 0.8);
    out += wearable(k, wear, a);
    return [out, a];
  }

  // ------------------------------------------------------------- eggs

  var EGG = 'M80 66C106 66 129 106 129 142C129 172 108 190 80 190C52 190 31 172 31 142C31 106 54 66 80 66Z';

  function eggPattern(type, col, lite) {
    switch (type) {
      case 0: return dots([[52, 118], [80, 98], [108, 122], [66, 146], [96, 150], [40, 156], [122, 160], [78, 174], [70, 74]], col, 13);
      case 1: return line('M24 132L38 118L52 132L66 118L80 132L94 118L108 132L122 118L136 132', col, 8) + line('M24 152L38 138L52 152L66 138L80 152L94 138L108 152L122 138L136 152', lite, 5);
      case 2: return line('M26 108Q80 124 134 108M26 160Q80 178 134 160', col, 9) + line('M26 134Q80 152 134 134', lite, 9);
      case 3: // hearts
        return ['M58 118', 'M98 108', 'M80 144', 'M48 158', 'M112 154'].map(function (m) {
          return path(m + 'c-2.5 -8 -14 -6 -10.5 3 c1.7 4.4 7 7 10.5 10.5 c3.5 -3.5 8.8 -6.1 10.5 -10.5 c3.5 -9 -8 -11 -10.5 -3Z', col);
        }).join('');
      case 4: // big soft patches
        return oval(50, 104, 22, 16, col, ' transform="rotate(-30 50 104)"') + oval(116, 136, 17, 23, col) + oval(62, 168, 24, 15, col) + dots([[86, 118], [84, 146]], lite, 9);
      default: // stars
        return ['56 112', '100 100', '80 138', '46 154', '114 150', '84 176'].map(function (p) {
          return path('M0 -10Q2 -2 10 0Q2 2 0 10Q-2 2 -10 0Q-2 -2 0 -10Z', col, ' transform="translate(' + p + ')"');
        }).join('');
    }
  }

  function egg(k, o, L) {
    var c = L.coat, soft = mix(c.b, '#ffffff', 0.74), sh = mix(c.b, '#ffffff', 0.5);
    var fill = k.tone(soft, sh), clip = k.clip(EGG), type = (L.v + Math.floor(L.v / 9)) % 6;
    var marks = eggPattern(type, mix(c.b, '#ffffff', 0.18), mix(c.a, '#ffffff', 0.1));
    var glint = oval(58, 98, 6, 13, '#fff', ' opacity=".8" transform="rotate(28 58 98)"');
    if (o.stage === 'egg') {
      return g(path(EGG, fill) + '<g clip-path="' + clip + '">' + marks + '</g>' + glint, '', o.mood === 'happy' ? 'ba-hop' : 'ba-wobble', origin(80, 190));
    }
    // Cracked: the shell has split and somebody is peeking out.
    var a = { E: 117, dx: 17.5 }, zig = 'L118 137L105 150L93 138L80 151L67 138L55 150L42 137L';
    var lower = 'M136 151' + zig + '24 151L24 196L136 196Z';
    var upper = 'M136 121L117 108L104 120L92 107L80 121L68 107L56 120L43 108L24 121L24 50L136 50Z';
    var clipLow = k.clip(lower), clipUp = k.clip(upper);
    var shell = function (cp) { return '<g clip-path="' + cp + '"><g clip-path="' + clip + '">' + path(EGG, fill) + marks + '</g></g>'; };
    var base = mix('#b3abd8', c.b, 0.16), dark = mix('#8f86bd', c.b, 0.2);
    var peek = path('M36 158C32 118 46 92 80 92C114 92 128 118 124 158Z', k.tone(base, dark)) +
      path(sym(80, 104, [[5, 90, 38, 88, 38, 119], [38, 142, 20, 156, 0, 156]]), '#f6f2ff') +
      cheeks(0, { E: 116, dx: 17 }, c, true) +
      (o.mood === 'happy' ? eyesFor(a, 'happy', c.i, 10, 12) : g(eyesFor(a, o.mood, c.i, 10.5, 12), '', 'ba-peek')) +
      beak(128, o.mood, c.k, mix(c.k, '#c2331f', 0.42), 0.78);
    return g(peek + shell(clipLow) +
      g(g(shell(clipUp) + glint, 'translate(5 -17) rotate(10 80 100)'), '', 'ba-lid', origin(118, 108)), '', o.mood === 'happy' ? 'ba-hop' : 'ba-wobble', origin(80, 190));
  }

  function penguin(opts) {
    opts = opts || {};
    var o = { stage: opts.stage || 'egg', mood: opts.mood || 'idle', wear: opts.wear || null };
    var L = look(opts.variant), k = new Kit(), body;
    if (o.stage === 'adult' || o.stage === 'chick') {
      var res = o.stage === 'adult' ? adult(k, o, L) : chick(k, o, L);
      body = g(res[0], '', o.mood === 'happy' ? 'ba-hop' : L.v % 2 && o.mood === 'idle' ? '' : 'ba-tilt', origin(80, 190));
      if (o.mood === 'hungry') body += bubble(k, res[1]);
    } else body = egg(k, o, L);
    return k.svg(160, 200, 'ba-char ba-penguin ba-' + o.stage + ' ba-mood-' + o.mood,
      ground(80, 190, o.stage === 'adult' ? 52 : 46, 7) + body, ' style="--ba-d:' + L.delay + 's"');
  }

  // ------------------------------------------------------------- wearables
  // Each one is drawn from the wearer's own measurements, so it sits right on every body shape.

  function wearable(k, id, a) {
    if (!id) return '';
    var s = a.H / 46, T = a.T, E = a.E, w, y, d;
    switch (id) {
      case 'hat-red': {
        y = T + 21 * s; w = halfWidth(a, y) + 5;
        var peak = Math.max(16, y - (a.hat || 40) * s), top = y - (y - peak) / 0.75, hh = y - peak;
        d = 'M' + r1(80 - w + 3) + ' ' + r1(y) + 'C' + r1(80 - w - 1) + ' ' + r1(top) + ' ' + r1(80 + w + 1) + ' ' + r1(top) + ' ' + r1(80 + w - 3) + ' ' + r1(y) + 'Z';
        var seeds = '';
        [[-0.56, 0.38], [-0.3, 0.66], [0.02, 0.44], [0.12, 0.8], [0.36, 0.6], [0.62, 0.36]].forEach(function (q) { seeds += 'M' + r1(80 + w * q[0]) + ' ' + r1(y - hh * q[1]) + 'v2.6'; });
        var cuff = function (dy) { return 'M' + r1(80 - w + 3) + ' ' + r1(y + dy) + 'Q80 ' + r1(y + dy - 8 * s) + ' ' + r1(80 + w - 3) + ' ' + r1(y + dy); };
        return leaf(80, peak + 3, 18 * s, -30, '#3fae6d') + leaf(80, peak + 3, 18 * s, 210, '#2f9460') + leaf(80, peak + 4, 14 * s, -92, '#56c987') +
          path(d, k.tone('#ee3f5f', '#b81f47')) + line(seeds, '#ffd98a', 3.2) +
          line(cuff(1.5), '#dcc6c4', 13 * s) + line(cuff(0), '#fff6ec', 10.5 * s) +
          '<path d="' + cuff(0) + '" fill="none" stroke="#e9d6d0" stroke-width="' + r1(9 * s) + '" stroke-dasharray="1.8 6.2" stroke-dashoffset="-3"/>';
      }
      case 'crown': {
        y = T + 15 * s; w = 29 * s; var h = 27 * s;
        var X = function (f) { return r1(80 + w * f); }, Y = function (f) { return r1(y - h * f); };
        d = 'M' + X(-1) + ' ' + Y(0) + 'L' + X(-1.18) + ' ' + Y(1) + 'L' + X(-0.55) + ' ' + Y(0.55) + 'L' + X(0) + ' ' + Y(1.3) + 'L' + X(0.55) + ' ' + Y(0.55) + 'L' + X(1.18) + ' ' + Y(1) + 'L' + X(1) + ' ' + Y(0) + 'Q80 ' + Y(-0.4) + ' ' + X(-1) + ' ' + Y(0) + 'Z';
        return g(path(d, k.tone('#ffd257', '#f0a01f'), ' stroke="#ffd257" stroke-width="3" stroke-linejoin="round"') +
          line('M' + X(-0.98) + ' ' + Y(0.08) + 'Q80 ' + Y(-0.3) + ' ' + X(0.98) + ' ' + Y(0.08), '#ffe79a', 3) +
          dots([[80 - w * 1.18, y - h], [80 + w * 1.18, y - h]], '#5a6fe0', 9 * s) + dots([[80, y - h * 1.32]], '#f0415f', 11 * s) +
          oval(80, y - h * 0.26, 5 * s, 6 * s, '#f0415f') + dots([[80 - w * 0.56, y - h * 0.22], [80 + w * 0.56, y - h * 0.22]], '#5a6fe0', 7 * s) +
          dots([[78.5, y - h * 0.36]], '#ffd0da', 2.6), 'rotate(-5 80 ' + r1(y) + ')');
      }
      case 'bow': {
        var bx = 80 + a.H * 0.56, by = T + 13 * s, f = k.tone('#ff6f9c', '#d63a70');
        return g(path('M-2 0C-10 -16 -26 -17 -27 -9C-28 -3 -28 4 -26 10C-23 17 -9 13 -2 0Z', f) + path('M2 0C10 -16 26 -17 27 -9C28 -3 28 4 26 10C23 17 9 13 2 0Z', f) +
          dots([[-19, -6], [-20, 5], [-12, 1], [19, -6], [20, 5], [12, 1]], '#ffe1ea', 4) +
          '<rect x="-7" y="-8" width="14" height="16" rx="6" fill="' + k.tone('#ff8db2', '#d63a70') + '"/>', 'translate(' + r1(bx) + ' ' + r1(by) + ') rotate(26) scale(' + r1(s * 100) / 100 + ')');
      }
      case 'glasses': {
        var r = 17 * s, fr = '#ffb52e', fd = '#d9861a', l = 80 - a.dx - 1, q = 80 + a.dx + 1, ey = E + 1;
        var ring = function (cx) { return '<circle cx="' + r1(cx) + '" cy="' + ey + '" r="' + r1(r) + '" fill="#d9f4ff" fill-opacity=".1"/>'; };
        var rings = function (dy, col, sw) {
          return '<path d="M' + r1(l - r) + ' ' + (ey + dy) + 'a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(2 * r) + ' 0a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(-2 * r) + ' 0M' +
            r1(q - r) + ' ' + (ey + dy) + 'a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(2 * r) + ' 0a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(-2 * r) + ' 0" fill="none" stroke="' + col + '" stroke-width="' + sw + '"/>';
        };
        var hw = halfWidth(a, ey - 2);
        return ring(l) + ring(q) + line('M' + r1(l - r) + ' ' + (ey - 2) + 'L' + r1(80 - hw) + ' ' + (ey - 6) + 'M' + r1(q + r) + ' ' + (ey - 2) + 'L' + r1(80 + hw) + ' ' + (ey - 6), fd, 4.5) +
          rings(1.2, fd, 5) + rings(0, fr, 4.2) +
          line('M' + r1(l - r * 0.62) + ' ' + r1(ey - r * 0.38) + 'q3 -6 8 -7M' + r1(q - r * 0.62) + ' ' + r1(ey - r * 0.38) + 'q3 -6 8 -7', '#fff', 3);
      }
      case 'earmuffs':
        return muffBand(80, T - 3, a.H + 1, E - 4, (E - T) * 0.45, 7) + muffCup(k, 80 - a.H - 2, E + 3, 0.86 * s) + muffCup(k, 80 + a.H + 2, E + 3, 0.86 * s);
      case 'scarf-blue': {
        y = E + 27; w = halfWidth(a, y) - 4;
        var drop = a === SHAPES.chick ? 0.68 : 1;
        var band = 'M' + r1(80 - w) + ' ' + r1(y - 5) + 'C' + r1(80 - w * 0.6) + ' ' + r1(y + 11) + ' ' + r1(80 + w * 0.6) + ' ' + r1(y + 11) + ' ' + r1(80 + w) + ' ' + r1(y - 5);
        var tail = 'M-9 0L9 0L12 38L-10 38Z', tx = 80 + w * 0.42, ty = y + 9;
        return g(path(tail, k.tone('#3f8fe6', '#2566b8')) + line('M-8.5 10L9.5 10M-9 25L10.5 25', '#e9f4ff', 5, ' stroke-linecap="butt"') +
          line('M-7 39v5M0 39v6M8 39v5', '#3f8fe6', 4), 'translate(' + r1(tx) + ' ' + r1(ty) + ') rotate(-9) scale(1 ' + drop + ')') +
          line(band, '#2566b8', 17) + line(band, '#3f8fe6', 13, ' transform="translate(-.5 -1.5)"') +
          '<path d="' + band + '" fill="none" stroke="#e9f4ff" stroke-width="13" stroke-dasharray="6 17" stroke-dashoffset="-9" transform="translate(-.5 -1.5)"/>' +
          '<rect x="-11" y="-10" width="22" height="20" rx="8" fill="' + k.tone('#5aa5f2', '#2f74c8') + '" transform="translate(' + r1(tx) + ' ' + r1(y + 4) + ') rotate(-12)"/>';
      }
    }
    return '';
  }

  function muffBand(cx, top, hw, yEnd, bend, w) {
    var d = 'M' + r1(cx - hw) + ' ' + r1(yEnd) + 'C' + r1(cx - hw) + ' ' + r1(top + bend) + ' ' + r1(cx - hw * 0.72) + ' ' + r1(top) + ' ' + cx + ' ' + r1(top) +
      'C' + r1(cx + hw * 0.72) + ' ' + r1(top) + ' ' + r1(cx + hw) + ' ' + r1(top + bend) + ' ' + r1(cx + hw) + ' ' + r1(yEnd);
    return line(d, '#33449f', w) + line(d, '#5468d8', w * 0.56, ' transform="translate(-.6 -1)"');
  }
  // Fluffy blueberry cup.
  function muffCup(k, x, y, s) {
    var d = 'M', n = 9;
    for (var i = 0; i <= n; i++) {
      var t = i / n * Math.PI * 2, u = (i - 0.5) / n * Math.PI * 2, px = 12.5 * Math.cos(t), py = 16 * Math.sin(t);
      d += i ? 'Q' + r1(17 * Math.cos(u)) + ' ' + r1(21 * Math.sin(u)) + ' ' + r1(px) + ' ' + r1(py) : r1(px) + ' ' + r1(py);
    }
    return g(path(d + 'Z', k.tone('#6b80ee', '#4153c0')) + oval(0, 0, 8, 11, k.tone('#4459c4', '#2c3a90')) + oval(-2.6, -4, 2, 3.2, '#a9b6ff'),
      'translate(' + r1(x) + ' ' + r1(y) + ') scale(' + r1(s * 100) / 100 + ')');
  }

  // ---------------------------------------------------------------- the hero

  // hair, shade, shine, eyebrows. The first one is the hero as drawn; an unknown name falls back to it.
  var HAIRS = {
    blond: ['#fbd673', '#e6b352', '#ffeeb8', '#b58645'],
    ginger: ['#f2914f', '#cf662c', '#ffc79a', '#a9562b'],
    light: ['#bf8a56', '#966138', '#e3bb8c', '#7c5231'],
    brown: ['#7b4d33', '#573421', '#ab7f5e', '#4c2e1e'],
    black: ['#433b4d', '#292331', '#7d7391', '#332b3b'],
    pink: ['#f792ba', '#d86294', '#ffcbdf', '#a9587d']
  };
  var HAIR, HAIR_D, HAIR_L, BROW, LONG = false;
  function useHair(opts) {
    var name = opts && opts.hair, h = Object.prototype.hasOwnProperty.call(HAIRS, name) ? HAIRS[name] : HAIRS.blond;
    HAIR = h[0]; HAIR_D = h[1]; HAIR_L = h[2]; BROW = h[3];
    LONG = !!(opts && opts.style === 'long');
  }
  useHair();
  var SKIN = '#ffdcc4', SKIN_D = '#f4b697';
  var COAT = '#ea3a62', COAT_D = '#b81f4c';

  function basket(k, x, y, s, spill) {
    var b = line('M-25 2C-24 -40 24 -40 25 2', '#8f562c', 6.5) + line('M-25 2C-24 -40 24 -40 25 2', '#c98a4d', 3, ' transform="translate(-.8 -.8)"');
    b += mini(k, 'blue', -17, -5, 9) + mini(k, 'gold', 17, -5, 9.5) + mini(k, 'straw', 5, -10, 10.5) + mini(k, 'rasp', -6, -8, 10) + mini(k, 'blue', 10, -1, 8);
    b += path('M-28 0H28C27 18 24 32 20 38C12 43 -12 43 -20 38C-24 32 -27 18 -28 0Z', k.tone('#c98a4d', '#9a5f30')) +
      line('M-22 10.5h8M-7 10.5h8M8 10.5h8M-14 18.5h7M0 18.5h7M14 18.5h7M-20 26.5h7M-7 26.5h7M7 26.5h7M-12 34h6M1 34h6', '#e7b67a', 5.5) +
      '<rect x="-31" y="-5" width="62" height="10" rx="5" fill="' + k.tone('#e7b67a', '#c08146') + '"/>';
    if (spill) b += g(mini(k, 'rasp', -20, -34, 8) + mini(k, 'blue', 2, -46, 7.5) + mini(k, 'gold', 24, -34, 8), '', 'ba-pop');
    return g(b, 'translate(' + x + ' ' + y + ') scale(' + s + ')');
  }

  // A chain of puffs makes a poseable puffer sleeve.
  function sleeve(k, pts) {
    var f = k.tone(COAT, COAT_D, { r: 0.7, e: 0.78 }), out = '';
    for (var i = pts.length - 1; i >= 0; i--) out += dot(pts[i][0], pts[i][1], pts[i][2], f);
    return out;
  }
  // Mitten with cream cuff. Points up at rot 0; flip puts the thumb on the other side.
  function mitten(k, x, y, rot, flip, s) {
    var f = k.tone('#5468d8', '#3443a4');
    return g(oval(-10, -7, 5, 8, f, ' transform="rotate(-32 -10 -7)"') + path('M-10 3C-14 -9 -10 -22 1 -22C12 -22 14 -9 10 3Z', f) +
      '<rect x="-12" y="-2" width="24" height="9" rx="4.5" fill="' + k.tone('#fff6ec', '#e6d3cc') + '"/>',
      'translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + (flip ? -(s || 1) : (s || 1)) + ' ' + (s || 1) + ')');
  }

  function boots(k, x, y, flip) {
    return g('<rect x="-13" y="-30" width="26" height="24" rx="8" fill="' + k.tone('#35557d', '#243c5e') + '"/>' +
      path('M-13 -14H12V-2C12 1 10 2 7 2H-17C-23 2 -24 -8 -13 -10Z', k.tone('#a8683c', '#7d4726')) +
      '<rect x="-15" y="-18" width="29" height="8" rx="4" fill="#fff6ec"/>', 'translate(' + x + ' ' + y + ') scale(' + (flip ? -1 : 1) + ' 1)');
  }

  function torso(k) {
    var f = k.tone(COAT, COAT_D, { cx: 0.4, cy: 0.1, r: 0.8, e: 0.72 }), b = '';
    [[54, 178, 92, 34], [57, 156, 86, 34], [61, 133, 78, 34]].forEach(function (r) {
      b += '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" rx="15" fill="' + f + '"/>';
    });
    b += line('M100 142V208', '#8f1640', 2.6) + '<rect x="97" y="146" width="6" height="10" rx="3" fill="#ffc23d"/>';
    b += mini(k, 'blue', 120, 165, 6);
    return b;
  }
  function collar(k) {
    return path('M66 134C64 124 78 122 100 122C122 122 136 124 134 134C132 145 118 147 100 147C82 147 68 145 66 134Z', k.tone('#fff6ec', '#e3cfca'));
  }

  function heroFace(o) {
    var e = o.eyes, out = '', l = 82, r = 118, y = 98;
    out += oval(68, 112, 8.5, 6, '#ff9d95', ' opacity=".75"') + oval(132, 112, 8.5, 6, '#ff9d95', ' opacity=".75"');
    out += dots([[66, 107], [72, 110], [128, 110], [134, 107]], '#d98a6a', 2);
    if (e === 'happy') out += line('M' + (l - 9) + ' ' + (y + 3) + 'Q' + l + ' ' + (y - 11) + ' ' + (l + 9) + ' ' + (y + 3) + 'M' + (r - 9) + ' ' + (y + 3) + 'Q' + r + ' ' + (y - 11) + ' ' + (r + 9) + ' ' + (y + 3), INK, 5);
    else {
      var one = function (x) {
        return e === 'up'
          ? oval(x + 1, y - 2, 8.5, 10.5, INK) + oval(x - 0.5, y + 2.5, 5.4, 4.6, '#3f8ae0') + dot(x + 3.6, y - 6.5, 3.6, '#fff') + dot(x - 2.6, y + 1.5, 1.6, '#fff')
          : oval(x, y, 8.5, 10.5, INK) + oval(x, y + 4.5, 5.8, 4.8, '#3f8ae0') + dot(x - 2.5, y - 4, 3.5, '#fff') + dot(x + 3, y + 4, 1.6, '#fff');
      };
      out += g(one(l) + one(r), '', 'ba-blink', origin(100, y + 2));
    }
    var by = e === 'happy' ? 82 : 83;
    out += e === 'up' ? line('M73 84Q81 79 89 83M110 77Q119 71 127 77', BROW, 4)
      : line('M73 ' + by + 'Q81 ' + (by - 5) + ' 89 ' + (by - 1) + 'M111 ' + (by - 1) + 'Q119 ' + (by - 5) + ' 127 ' + by, BROW, 4);
    out += line('M97 107Q100 110 103 107', '#e09a78', 3);
    if (o.mouth === 'open') out += path('M87 114C92 116 108 116 113 114C113 124 107 128.5 100 128.5C93 128.5 87 124 87 114Z', '#8c1f45') + path('M89.5 115.2C95 116.5 105 116.5 110.5 115.2L110 118C105 119.5 95 119.5 90 118Z', '#fff') + oval(100, 125, 5.5, 2.8, '#ff8aa0');
    else if (o.mouth === 'hmm') out += line('M94 118Q98 114.5 102 117.5T110 116', '#9c4038', 3.4);
    else out += line('M90 115.5Q100 124.5 110 115.5', '#9c4038', 3.6);
    return out;
  }

  var FACE = 'M56 86C56 60 74 47 100 47C126 47 144 60 144 86C144 114 125 131 100 131C75 131 56 114 56 86Z';

  // The hero's hair is one short messy crop, shared by every pose: a rounded mop close to the skull,
  // a few soft tufts at the crown, one flyaway, and a tousled fringe swept to the viewer's left.
  // Strokes in the fill colour round the tips off, so nothing ends in a spike.
  function soft(d, fill, w, more) { return path(d, fill, ' stroke="' + fill + '" stroke-width="' + w + '" stroke-linejoin="round"' + (more || '')); }
  function crownTufts(dx, cls) {
    var tufts = soft('M72 36C70 26 73 19 81 16C80 20 82 22 84 24C86 15 93 9 102 8C99 13 100 16 102 19C108 14 115 13 122 17C119 20 120 26 123 36Z', mix(HAIR, HAIR_D, 0.3), 3.5);
    return g(g(tufts, '', cls, cls ? origin(98, 34) : ''), dx ? 'translate(' + dx + ' 0)' : '');
  }

  // Long hair, front view: a fall behind the shoulders, and one lock in front of each.
  function backHair(k) {
    if (!LONG) return '';
    return soft('M54 66C42 90 38 122 43 152C46 163 54 168 64 166L136 166C146 168 154 163 157 152C162 122 158 90 146 66Z', k.tone(mix(HAIR, HAIR_D, 0.75), HAIR_D, { r: 0.9 }), 3);
  }
  function frontLocks(k) {
    if (!LONG) return '';
    var lock = 'M50 92C41 108 38 128 42 148C44 161 50 171 60 176C61 172 63 170 66 169C71 160 73 149 71 137C69 122 64 108 64 94Z';
    var strands = 'M53 112C49 126 50 143 57 160M61 114C60 128 63 142 65 154';
    var one = soft(lock, k.tone(HAIR, mix(HAIR, HAIR_D, 0.9), { cx: 0.35, cy: 0.2, r: 0.9, e: 0.7 }), 3) + line(strands, HAIR_D, 2.4);
    return one + g(one, 'translate(200 0) scale(-1 1)');
  }

  function heroHead(k, o) {
    var mop = 'M58 92C49 86 46 74 48 63C45 59 46 52 51 49C52 40 59 33 68 31C77 25 88 22 100 22C113 21 126 25 134 32C139 32 143 34 146 37' +
      'C150 36 154 37 157 40C153 41 151 44 151 48C155 58 155 72 151 80C149 87 147 90 142 92Z';
    var fringe = 'M53 92C46 66 60 35 100 34C140 35 154 66 147 92L138 98C139 90 138 83 135 77C136 74 138 72 141 71C133 70 127 66 124 60C120 67 113 71 103 73C107 69 108 65 107 61' +
      'C103 67 97 70 91 71C92 73 91 75 89 77C81 77 78 74 77 70C75 74 71 77 66 78C67 85 65 92 62 98Z';
    return crownTufts(0) + soft(mop, k.tone(mix(HAIR, HAIR_D, 0.3), HAIR_D, { r: 0.8 }), 3) + (o.bare ? ears(k) : '') +
      path(FACE, k.tone(SKIN, SKIN_D, { cx: 0.44, cy: 0.4, r: 0.66, e: 0.8 })) +
      path(fringe, SKIN_D, ' opacity=".6" transform="translate(0 4)"') +
      heroFace(o) +
      soft(fringe, k.tone(HAIR, mix(HAIR, HAIR_D, 0.8), { cx: 0.38, cy: 0.2, r: 0.9, e: 0.66, w: 0.2 }), 2.5) +
      line('M107 60C107 53 111 47 117 43M90 69C87 60 89 51 96 45M77 69C75 63 76 57 79 52M125 59C127 55 128 51 127 47', HAIR_D, 2.4) +
      line('M64 60C67 52 72 47 79 44', HAIR_L, 4.5) +
      frontLocks(k) + (o.bare ? '' : muffBand(100, 31, 50, 88, 26, 9) + muffCup(k, 50, 95, 1.05) + muffCup(k, 150, 95, 1.05));
  }

  // ---- the summer outfit: T-shirt, shorts, sandals, bare ears, a straw hat hanging on the back
  var SHORTS = '#4a7fc9', SHORTS_D = '#33609f';
  function ears(k) {
    var f = k.tone(SKIN, SKIN_D);
    return oval(54.5, 99, 7.5, 9.5, f) + oval(145.5, 99, 7.5, 9.5, f) + line('M52 96Q56.5 98 53.5 103M148 96Q143.5 98 146.5 103', '#e59f80', 2.4);
  }
  // Seen from behind the shoulders. The cord goes round the neck.
  function backHat(k, x, y, rot, s) {
    return g(oval(1, 2, 45, 40, '#cf9636') + oval(0, 0, 45, 40, k.tone('#ffdf8e', '#edb755', { r: 0.86, e: 0.62, w: 0.2 })) +
      line('M-37 0A37 32.5 0 0 1 37 0A37 32.5 0 0 1 -37 0M-29 0A29 25 0 0 1 29 0A29 25 0 0 1 -29 0', '#dca544', 2.2, ' stroke-dasharray="6 4.5"') +
      oval(0, 0, 21, 18, '#d8437066') + oval(0, 0, 21, 18, '#f2527c') + oval(-0.5, -1, 17, 14.5, k.tone('#ffe49c', '#edb755')), 'translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')');
  }
  function orangeBasket(k, x, y, s, spill) {
    var b = line('M-25 2C-24 -40 24 -40 25 2', '#8f562c', 6.5) + line('M-25 2C-24 -40 24 -40 25 2', '#c98a4d', 3, ' transform="translate(-.8 -.8)"');
    b += mini(k, 'orange', -16, -5, 11) + mini(k, 'orange', 16, -5, 11) + mini(k, 'orange', 0, -10, 12) + mini(k, 'orange', 8, -1, 9.5);
    b += path('M-28 0H28C27 18 24 32 20 38C12 43 -12 43 -20 38C-24 32 -27 18 -28 0Z', k.tone('#c98a4d', '#9a5f30')) +
      line('M-22 10.5h8M-7 10.5h8M8 10.5h8M-14 18.5h7M0 18.5h7M14 18.5h7M-20 26.5h7M-7 26.5h7M7 26.5h7M-12 34h6M1 34h6', '#e7b67a', 5.5) +
      '<rect x="-31" y="-5" width="62" height="10" rx="5" fill="' + k.tone('#e7b67a', '#c08146') + '"/>';
    if (spill) b += g(mini(k, 'orange', -20, -34, 8.5) + mini(k, 'orange', 3, -48, 8.5) + mini(k, 'orange', 25, -35, 8.5), '', 'ba-pop');
    return g(b, 'translate(' + x + ' ' + y + ') scale(' + s + ')');
  }
  // A bare arm through three points, with its hand, and the short sleeve over the shoulder.
  function bareArm(k, p, hand) {
    var d = 'M' + p[0] + ' ' + p[1] + 'Q' + p[2] + ' ' + p[3] + ' ' + p[4] + ' ' + p[5];
    var hx = p[4], hy = p[5], a = Math.atan2(p[5] - p[3], p[4] - p[2]) * 180 / Math.PI - 90, sx = p[0] + (p[2] - p[0]) * 0.42, sy = p[1] + (p[3] - p[1]) * 0.42;
    return line(d, mix(SKIN, SKIN_D, 0.85), 17) + line(d, SKIN, 14, ' transform="translate(-.7 -.9)"') +
      g(oval(hand ? -8 : 8, 1.5, 3.8, 6, mix(SKIN, SKIN_D, 0.5), ' transform="rotate(' + (hand ? 28 : -28) + ' ' + (hand ? -8 : 8) + ' 1.5)"') + oval(0, 4, 9.6, 10, k.tone(SKIN, SKIN_D)), 'translate(' + r1(hx) + ' ' + r1(hy) + ') rotate(' + r1(a) + ')') +
      line('M' + p[0] + ' ' + p[1] + 'L' + r1(sx) + ' ' + r1(sy), COAT_D, 28) + line('M' + p[0] + ' ' + p[1] + 'L' + r1(sx) + ' ' + r1(sy), COAT, 25, ' transform="translate(-1.1 -1.3)"');
  }
  function sandals(k, x, y, flip) {
    return g('<rect x="-9.5" y="-36" width="19" height="32" rx="8" fill="' + k.tone(SKIN, SKIN_D) + '"/>' + path('M-10 -11C-4 -14 6 -13 10 -9V0H-15C-20 0 -20 -8 -10 -11Z', k.tone(SKIN, SKIN_D)) +
      '<rect x="-20" y="-2.5" width="32" height="5.5" rx="2.7" fill="#8a5230"/>' + line('M-9 -10.5C-7 -5 -6 -3 -6 -1M8 -11.5C3 -9 -2 -5 -4 -1M-9 -15H9', '#c4702f', 4.6), 'translate(' + x + ' ' + y + ') scale(' + (flip ? -1 : 1) + ' 1)');
  }
  function shirt(k) {
    var f = k.tone(COAT, COAT_D, { cx: 0.4, cy: 0.1, r: 0.86, e: 0.72 }), sh = k.tone(SHORTS, SHORTS_D, { cy: 0.1 });
    return path('M65 186H135L139 217C139 221 136 223 132 223H107C104 223 102 222 101.4 219L100 212L98.6 219C98 222 96 223 93 223H68C64 223 61 221 61 217Z', sh) + line('M63.5 216.5H97M103 216.5H136.5', '#8fb6ea', 2.4) +
      path('M66 136C76 129 124 129 134 136C139 150 140 172 139 190C139 194 137 196 133 196H67C63 196 61 194 61 190C60 172 61 150 66 136Z', f) +
      g(mini(k, 'orange', 0, 0, 13.5), 'translate(100 165)') + line('M66 190H134', mix(COAT, COAT_D, 0.7), 2.4);
  }
  function neck(k) {
    return path('M87 124H113V134C113 142 107 146 100 146C93 146 87 142 87 134Z', k.tone(mix(SKIN, SKIN_D, 0.4), SKIN_D)) + line('M83 135Q100 154 117 135', '#ff8fa8', 4) + line('M77 133C84 142 90 149 93 156M123 133C116 142 110 149 107 156', '#a9713a', 2.4);
  }
  function heroSummer(k, pose) {
    var legs = sandals(k, 83, 248) + sandals(k, 117, 248, true), head, b, shadow = ground(100, 249, 54, 8), hat = backHat(k, 64, 146, -16, 0.98);
    if (pose === 'cheer') {
      head = heroHead(k, { eyes: 'happy', mouth: 'open', bare: true });
      b = orangeBasket(k, 160, 208, 0.9, true) + g(hat + backHair(k) + legs + shirt(k) + neck(k) + bareArm(k, [68, 147, 44, 142, 30, 112], false) + bareArm(k, [132, 147, 156, 142, 170, 112], true) + head, '', 'ba-hop', origin(100, 249));
    } else if (pose === 'think') {
      head = g(heroHead(k, { eyes: 'up', mouth: 'hmm', bare: true }), 'rotate(4 100 130)');
      b = orangeBasket(k, 38, 208, 0.9) + g(hat + g(backHair(k), '', 'ba-sway', origin(100, 132)) + legs + shirt(k) + neck(k) + g(head, '', 'ba-sway', origin(100, 132)) +
        bareArm(k, [69, 150, 56, 178, 90, 180], true) + bareArm(k, [132, 150, 156, 176, 124, 142], true)) +
        g(dots([[169, 47]], '#fff', 7) + dots([[178, 32]], '#fff', 10) + dots([[188, 13]], '#fff', 14), '', 'ba-think');
    } else {
      head = heroHead(k, { eyes: 'open', mouth: 'smile', bare: true });
      b = hat + g(backHair(k), '', 'ba-sway', origin(100, 132)) + legs + g(bareArm(k, [68, 149, 50, 166, 46, 188], false), '', 'ba-arm', origin(68, 146)) + shirt(k) + neck(k) +
        g(head, '', 'ba-sway', origin(100, 132)) + orangeBasket(k, 158, 202, 0.92) + bareArm(k, [133, 149, 152, 156, 158, 170], true);
    }
    return k.svg(200, 260, 'ba-char ba-hero ba-pose-' + pose + ' oa-summer', shadow + b);
  }

  function hero(opts) {
    var pose = (opts && opts.pose) || 'idle', k = new Kit();
    useHair(opts);
    if (pose === 'cart') return heroSled(k, true);
    if (opts && opts.outfit === 'summer' && pose !== 'sled') return heroSummer(k, pose === 'cheer' || pose === 'think' ? pose : 'idle');
    var back = LONG ? g(backHair(k), '', 'ba-sway', origin(100, 132)) : '';
    if (pose === 'sled') return heroSled(k);
    var legs = boots(k, 82, 247) + boots(k, 118, 247, true);
    var head, b, shadow = ground(100, 249, 58, 8);
    if (pose === 'cheer') {
      head = heroHead(k, { eyes: 'happy', mouth: 'open' });
      b = basket(k, 158, 208, 0.9, true) +
        g(backHair(k) + legs + torso(k) + sleeve(k, [[66, 148, 15.5], [49, 138, 14.5], [35, 124, 13.5]]) + mitten(k, 26, 109, -24, true) +
          sleeve(k, [[134, 148, 15.5], [151, 138, 14.5], [165, 124, 13.5]]) + mitten(k, 174, 109, 24) + collar(k) + head, '', 'ba-hop', origin(100, 249));
    } else if (pose === 'think') {
      head = g(heroHead(k, { eyes: 'up', mouth: 'hmm' }), 'rotate(4 100 130)');
      b = basket(k, 40, 208, 0.9) + g(back + legs + torso(k) + collar(k) + g(head, '', 'ba-sway', origin(100, 132)) +
        sleeve(k, [[66, 150, 15.5], [62, 168, 14.5], [78, 180, 13]]) +
        sleeve(k, [[136, 150, 14.5], [148, 166, 14], [138, 160, 12.5]]) + mitten(k, 131, 147, -22, false, 0.95) + mitten(k, 91, 182, 84, false, 0.95)) +
        g(dots([[169, 47]], '#fff', 7) + dots([[178, 32]], '#fff', 10) + dots([[188, 13]], '#fff', 14), '', 'ba-think');
    } else {
      head = heroHead(k, { eyes: 'open', mouth: 'smile' });
      b = back + legs + g(sleeve(k, [[66, 150, 15.5], [52, 164, 14.5], [44, 181, 13.5]]) + mitten(k, 41, 194, 188, true), '', 'ba-arm', origin(66, 146)) +
        torso(k) + collar(k) + g(head, '', 'ba-sway', origin(100, 132)) +
        basket(k, 158, 200, 0.92) + sleeve(k, [[137, 148, 14], [148, 157, 13.5], [156, 167, 12]]) + mitten(k, 158, 174, 176, false, 0.9);
    }
    return k.svg(200, 260, 'ba-char ba-hero ba-pose-' + pose, shadow + b);
  }

  // Summer: the same sled on four wooden wheels. The wheels turn inside an element with the class oa-roll.
  function wheel(k, x, y, r, far) {
    var s = r / 20, rim = far ? '#6d4029' : '#8f562c', wood = far ? '#8f5c33' : '#cf9150';
    return g(g(dot(0, 0, 20, rim) + dot(0, 0, 15.4, far ? '#4d2d1d' : '#6d4029') + line('M0 -15V15M-13 -7.5L13 7.5M-13 7.5L13 -7.5', wood, 4.6) + '<circle r="17.4" fill="none" stroke="' + wood + '" stroke-width="3.6"/>', '', 'oa-wheel', origin(0, 0)) +
      dot(0, 0, 5.6, rim) + dot(-0.6, -0.8, 3.4, far ? '#a9713f' : '#f2c48a'), 'translate(' + x + ' ' + y + ') scale(' + s + ')');
  }
  function cartBase(k, wood) {
    return wheel(k, 88, 221, 17, true) + wheel(k, 250, 221, 17, true) + line('M296 226H94C48 226 25 203 38 182C46 170 65 176 60 191', '#4a5c94', 9) + line('M296 225H94C50 225 28 203 40 183C47 173 63 178 59.5 190.5', '#aebcec', 4) +
      '<path d="M112 210V224M196 210V224M276 210V224" stroke="#7b8fc4" stroke-width="8"/>' +
      '<rect x="68" y="200" width="232" height="14" rx="7" fill="' + wood + '"/>' + line('M80 205H270', '#f2c48a', 3) + wheel(k, 106, 226, 20) + wheel(k, 268, 226, 20);
  }
  // Hero parts that differ in summer, for the seat on the cart.
  function cartRider(k, head) {
    var leg = function (dx, dy, far) {
      var skin = far ? mix(SKIN, SKIN_D, 0.75) : SKIN, d = 'M184 190L136 175L111 190';
      return g(line(d, far ? '#e2a083' : mix(SKIN, SKIN_D, 0.85), 18) + line(d, skin, 15, ' transform="translate(-.5 -1)"') +
        line('M186 190L152 180', far ? '#294f87' : SHORTS_D, 28) + line('M186 190L152 180', far ? SHORTS_D : SHORTS, 24, ' transform="translate(-.5 -1.5)"') + line('M144.5 189L148.5 167', far ? '#6a92cc' : '#8fb6ea', 2.6) +
        g(path('M-10 -11C-4 -14 6 -13 10 -9V0H-15C-20 0 -20 -8 -10 -11Z', far ? skin : k.tone(SKIN, SKIN_D)) + '<rect x="-20" y="-2.5" width="32" height="5.5" rx="2.7" fill="' + (far ? '#6a3d21' : '#8a5230') + '"/>' +
          line('M-9 -10.5C-7 -5 -6 -3 -6 -1M8 -11.5C3 -9 -2 -5 -4 -1M-9 -14H9', far ? '#9a5522' : '#c4702f', 4.6), 'translate(109 198)'), dx || dy ? 'translate(' + dx + ' ' + dy + ')' : '');
    };
    var body = path('M143 139C152 130 194 130 204 139C212 152 218 176 218 196C218 203 214 206 208 206H147C141 206 138 203 138 196C137 176 137 152 143 139Z', k.tone(COAT, COAT_D, { cx: 0.4, cy: 0.1, r: 0.86, e: 0.72 }));
    var hat = g(oval(-2.5, 1.5, 27, 41, '#cf9636') + oval(0, 0, 27, 41, k.tone('#ffdf8e', '#edb755', { r: 0.86, e: 0.62, w: 0.2 })) + '<ellipse rx="21" ry="33.5" fill="none" stroke="#dca544" stroke-width="2.2" stroke-dasharray="6 4.5"/>' +
      oval(1, 0, 13, 20, '#f2527c') + path('M2 -17C16 -18 25 -10 25 0C25 10 16 18 2 17C-6 14 -10 8 -10 0C-10 -8 -6 -14 2 -17Z', k.tone('#ffe49c', '#edb755')), 'translate(217 154) rotate(12)');
    return hat + leg(-15, -1, true) + leg(0, 0) + body +
      g(path('M157 122H187V135C187 143 180 147 172 147C164 147 157 143 157 135Z', k.tone(mix(SKIN, SKIN_D, 0.4), SKIN_D)) + line('M153 135Q172 155 191 135', '#ff8fa8', 4) + head, '', 'ba-sway', origin(172, 140)) +
      line('M134 156C104 152 76 166 60 188', '#f6e6c8', 3.6) + bareArm(k, [184, 152, 172, 176, 138, 156], false);
  }

  function heroSled(k, cart) {
    var wood = k.tone('#d9974f', '#a9682f', { cy: 0.1 }), steel = '#7b8fc4';
    var sled = line('M298 240H92C44 240 22 214 36 192C44 180 62 186 58 200', '#4a5c94', 9) + line('M298 239H92C46 239 25 214 38 193C45 183 60 188 57.5 199', '#aebcec', 4) +
      '<path d="M112 210V238M196 210V238M276 210V238" stroke="' + steel + '" stroke-width="8"/>' +
      '<rect x="68" y="200" width="232" height="14" rx="7" fill="' + wood + '"/>' + line('M80 205H270', '#f2c48a', 3);
    // The same short crop, turned three-quarters to the left. Only the crown tufts catch the wind.
    var mop = 'M122 72C113 60 118 42 131 33C141 25 156 21 170 21C187 20 202 27 210 37C214 36 219 38 222 42C218 42 216 45 216 49C222 60 223 76 218 90' +
      'C217 98 214 104 209 109C205 110 202 107 199 103L150 98Z';
    var face = 'M116 88C116 60 134 47 158 47C184 47 200 62 200 88C200 114 184 131 158 131C132 131 116 114 116 88Z';
    var fringe = 'M116 82C108 58 130 34 160 34C192 34 208 58 203 90L178 99C179 91 178 83 175 77C176 74 178 72 181 71C173 70 168 66 165 60C161 67 154 71 144 73C148 69 149 65 148 61C144 67 139 70 133 71C134 73 133 75 131 77C125 76 122 73 121 70C120 74 118 78 116 82Z';
    var y = 98, eyes = g(oval(133, y, 7.5, 10.5, INK) + oval(133, y + 4.5, 5, 4.8, '#3f8ae0') + dot(131, y - 4, 3.2, '#fff') + dot(135.5, y + 4, 1.5, '#fff') +
      oval(165, y, 8.5, 10.5, INK) + oval(165, y + 4.5, 5.8, 4.8, '#3f8ae0') + dot(162.5, y - 4, 3.5, '#fff') + dot(168, y + 4, 1.6, '#fff'), '', 'ba-blink', origin(150, y + 2));
    var head = (cart ? '' : muffCup(k, 116, 94, 0.85)) + crownTufts(72, 'ba-hair') + soft(mop, k.tone(mix(HAIR, HAIR_D, 0.3), HAIR_D, { r: 0.8 }), 3) +
      line('M209 60C211 68 211 74 210 80', HAIR_D, 2.4) +
      path(face, k.tone(SKIN, SKIN_D, { cx: 0.42, cy: 0.4, r: 0.68, e: 0.8 })) + path(fringe, SKIN_D, ' opacity=".6" transform="translate(0 4)"') +
      oval(123.5, 111, 5.5, 5.5, '#ff9d95', ' opacity=".75"') + oval(174, 112, 8.5, 6, '#ff9d95', ' opacity=".75"') + dots([[171, 108], [177, 110]], '#d98a6a', 2) +
      eyes + line('M125 83Q132 78 139 82M157 82Q166 77 174 82', BROW, 4) + line('M143 106Q140 110 145 110', '#e09a78', 3) +
      path('M134 114C140 117 154 117 160 114C160 124 154 128.5 147 128.5C140 128.5 134 124 134 114Z', '#8c1f45') + path('M136.5 115.3C142 117 152 117 157.5 115.3L157 118C152 119.5 142 119.5 137 118Z', '#fff') + oval(147, 125, 5.2, 2.7, '#ff8aa0') +
      soft(fringe, k.tone(HAIR, mix(HAIR, HAIR_D, 0.8), { cx: 0.38, cy: 0.2, r: 0.9, e: 0.66, w: 0.2 }), 2.5) +
      line('M148 60C148 53 152 47 158 43M132 69C129 60 131 51 138 45M166 59C168 55 170 51 170 47', HAIR_D, 2.4) + line('M118 57C120 51 123 47 128 44', HAIR_L, 4) +
      (cart ? oval(193, 99, 7.5, 10, k.tone(SKIN, SKIN_D)) + line('M195.5 95.5Q190.5 98 193.5 103.5', '#e59f80', 2.4)
        : line('M115 80C114 48 132 31 160 31C186 31 197 50 196 84', '#33449f', 9) + line('M115 80C114 48 132 31 160 31C186 31 197 50 196 84', '#5468d8', 5, ' transform="translate(-.6 -1)"')) +
      (LONG ? soft('M200 84C214 84 222 92 226 106C230 120 236 131 246 139C241 142 237 143 234 142C237 150 242 156 249 160C239 167 225 167 214 160C203 152 196 138 194 122C193 108 195 94 200 84Z',
        cart ? k.lin([[0, HAIR_D], [0.34, mix(HAIR, HAIR_D, 0.25)], [0.7, HAIR], [1, mix(HAIR, HAIR_D, 0.8)]]) : k.tone(HAIR, mix(HAIR, HAIR_D, 0.9), { cx: 0.35, cy: 0.2, r: 0.9, e: 0.7 }), 3) + line('M212 104C212 124 219 142 232 153M203 112C203 127 207 139 214 148', HAIR_D, 2.4) : '') +
      (cart ? '' : muffCup(k, 196, 96, 1.1));
    if (cart) {
      return k.svg(320, 260, 'ba-char ba-hero ba-pose-cart oa-summer',
        ground(178, 246, 118, 7) + g(orangeBasket(k, 270, 163, 0.94) + cartBase(k, wood) + cartRider(k, head), '', 'ba-ride', origin(170, 240)));
    }
    var f = k.tone(COAT, COAT_D, { cx: 0.4, cy: 0.1, r: 0.8, e: 0.72 });
    var body = [[138, 176, 82, 32], [136, 155, 80, 34], [136, 133, 74, 34]].map(function (r) {
      return '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" rx="15" fill="' + f + '"/>';
    }).join('');
    // Knees up, boots flat on the deck. The far leg is a darker echo of the near one.
    var leg = function (dx, dy, far) {
      var d = 'M184 188L136 174L112 187';
      return g(line(d, far ? '#1d3150' : '#243c5e', 25) + line(d, far ? '#294263' : '#35557d', 20, ' transform="translate(-.5 -1.5)"') +
        path('M-11 -15H13V-3C13 1 11 2 8 2H-18C-25 2 -25 -9 -13 -11Z', k.tone(far ? '#8a5230' : '#a8683c', far ? '#6a3d21' : '#7d4726'), ' transform="translate(108 198)"') +
        '<rect x="94" y="179" width="30" height="8.5" rx="4.2" fill="' + (far ? '#ddd0ce' : '#fff6ec') + '"/>', dx || dy ? 'translate(' + dx + ' ' + dy + ')' : '');
    };
    var spray = g(dots([[44, 236], [30, 228]], '#fff', 13) + dots([[18, 238], [58, 243]], '#fff', 9) + dots([[14, 222], [36, 214]], '#fff', 6), '', 'ba-spray') +
      g(dots([[306, 236]], '#fff', 12) + dots([[314, 226]], '#fff', 7), '', 'ba-spray ba-late');
    return k.svg(320, 260, 'ba-char ba-hero ba-pose-sled',
      ground(170, 246, 140, 8) + g(basket(k, 258, 164, 0.92) + sled + leg(-15, -1, true) + leg(0, 0) + body +
        g(path('M140 134C138 124 150 122 174 122C196 122 206 126 205 135C203 146 190 147 172 147C154 147 142 145 140 134Z', k.tone('#fff6ec', '#e3cfca')) + head, '', 'ba-sway', origin(172, 140)) +
        line('M118 150C94 154 72 174 58 197', '#f6e6c8', 3.6) +
        sleeve(k, [[184, 150, 15.5], [169, 158, 14.5], [152, 156, 13.5]]) + mitten(k, 138, 152, -80, true, 0.95), '', 'ba-ride', origin(170, 240)) + spray);
  }

  // ---------------------------------------------------------------- islands

  var DIGITS = {
    2: 'M-20 -16C-20 -39 20 -39 20 -15C20 3 -12 14 -21 33H22',
    3: 'M-19 -28C-8 -40 19 -36 19 -17C19 -5 6 -1 -4 -1C8 -1 22 4 22 16C22 38 -10 40 -21 27',
    4: 'M10 35V-34L-23 14H23',
    5: 'M18 -34H-14L-17 -5C-6 -12 21 -11 21 12C21 36 -8 39 -21 28',
    6: 'M14 -34C-6 -28 -21 -8 -21 13C-21 41 21 41 21 13C21 -10 -13 -11 -20 9',
    7: 'M-21 -33H21C10 -14 -2 8 -6 35',
    8: 'M0 -2C-22 -8 -22 -35 0 -35C22 -35 22 -8 0 -2C-27 4 -27 35 0 35C27 35 27 4 0 -2Z',
    9: 'M-14 34C6 28 21 8 21 -13C21 -41 -21 -41 -21 -13C-21 10 13 11 20 -9'
  };
  var ISLES = {
    2: { c: '#2fa37c', d: '#1c7a5b', ice: '#9fd9e6', iced: '#6fb3cf' },
    3: { c: '#8468cf', d: '#5d44a6', ice: '#c3b8f0', iced: '#9486d3' },
    4: { c: '#2f86dc', d: '#1d62ab', ice: '#a5ccf5', iced: '#74a3dd' },
    5: { c: '#f0415f', d: '#b81f47', ice: '#f5bccb', iced: '#d98fa9' },
    6: { c: '#12a5a0', d: '#0b7a7b', ice: '#a0ebdd', iced: '#66c2bd' },
    7: { c: '#f5892a', d: '#c45f13', ice: '#c7d2f7', iced: '#97a5de' },
    8: { c: '#4459c4', d: '#2c3a90', ice: '#b3c4f7', iced: '#8395da' },
    9: { c: '#c2417d', d: '#8f2558', ice: '#e3bfe6', iced: '#b98fc6' }
  };

  function pine(k, x, y, s) {
    var f = k.tone('#2c9a7a', '#1c6f5c', { cx: 0.3, cy: 0.4, r: 0.72, e: 0.7 });
    return g('<rect x="-5" y="-12" width="10" height="14" rx="3" fill="#8a5434"/>' +
      path('M0 -52C6 -40 22 -22 30 -10C22 -4 -22 -4 -30 -10C-22 -22 -6 -40 0 -52Z', f) + path('M0 -72C6 -58 18 -44 24 -34C16 -28 -16 -28 -24 -34C-18 -44 -6 -58 0 -72Z', f) +
      path('M0 -92C5 -80 13 -66 18 -58C11 -52 -11 -52 -18 -58C-13 -66 -5 -80 0 -92Z', f) +
      path('M0 -92C4 -83 9 -74 13 -67C7 -70 4 -64 0 -68C-4 -64 -8 -70 -13 -67C-9 -74 -4 -83 0 -92Z', '#fff') +
      line('M-19 -37Q-13 -33 -8 -37M-23 -13Q-16 -8 -9 -13M4 -12Q10 -8 16 -12', '#fff', 5), 'translate(' + x + ' ' + y + ') scale(' + s + ')');
  }

  function snowman(k, x, y, s, look2) {
    var f = k.tone('#fdfdff', '#c9d0ef');
    return g(line('M-20 -36L-39 -52M-33 -47L-40 -44M20 -36L38 -50M33 -46L42 -47', '#8a5434', 4) + dot(0, -20, 23, f) + dot(0, -58, 18, f) +
      line('M-17 -44Q0 -35 17 -44', '#e0315f', 8) + path('M7 -41L16 -44L20 -26L10 -24Z', '#c42650') +
      dots([[-6, -61], [6, -61]], INK, 5.5) + path('M-2 -57L-17 -52L-1 -52Z', '#ff9a4d') + line('M-4 -49.5Q2 -47 7 -51', INK, 2.6) + dots([[0, -26], [0, -15]], '#4459c4', 5) +
      (look2 === false ? '' : oval(0, -74, 17, 4.5, '#2c3a90') + path('M-11 -75L-10 -90H10L11 -75Z', k.tone('#4459c4', '#2c3a90')) + line('M-10 -78.5H10', '#ffc23d', 4, ' stroke-linecap="butt"') + mini(k, 'rasp', 12, -83, 5)),
      'translate(' + x + ' ' + y + ') scale(' + s + ')');
  }

  function iglooArt(k, x, y, s) {
    return g(path('M-52 0C-52 -36 -30 -58 0 -58C30 -58 52 -36 52 0Z', k.tone('#eaf2ff', '#b4c3ec', { cy: 0.4, r: 0.74 })) +
      line('M-49 -17H49M-42 -34H42M-26 -49H26M-30 -17V0M0 -34V-17M30 -17V0M-22 -34V-17M22 -34V-17M-10 -49V-34M12 -49V-34', '#a9b9e6', 2.6) +
      path('M-20 1V-14C-20 -40 20 -40 20 -14V1Z', k.tone('#f8fbff', '#c3cff2')) + path('M-12 1V-12C-12 -29 12 -29 12 -12V1Z', '#2b3a68') + path('M-12 1V-3C-6 -8 6 -8 12 -3V1Z', '#ffc86b', ' opacity=".85"'),
      'translate(' + x + ' ' + y + ') scale(' + s + ')');
  }

  function bushArt(k, x, y, s, kind) {
    var f = k.tone('#36a878', '#1f7a5b');
    return g(dot(-24, -16, 18, f) + dot(24, -16, 18, f) + dot(0, -24, 24, f) + '<rect x="-38" y="-16" width="76" height="17" rx="8.5" fill="#1f7a5b"/>' +
      path('M-24 -35C-18 -52 18 -53 24 -36C18 -31 14 -37 8 -34C2 -31 -2 -37 -8 -34C-14 -31 -18 -31 -24 -35Z', '#fff') +
      mini(k, kind || 'rasp', -25, -14, 8) + mini(k, kind || 'rasp', 2, -20, 8.5) + mini(k, kind || 'rasp', 26, -17, 8) + mini(k, kind || 'rasp', -11, -5, 7) + mini(k, kind || 'rasp', 14, -4, 7),
      'translate(' + x + ' ' + y + ') scale(' + s + ')');
  }

  function crystal(k, x, y, w, h, rot, lite, mid, dark) {
    return g(path('M0 ' + (-h) + 'L' + w + ' ' + (-h + w * 1.2) + 'V0H' + (-w) + 'V' + r1(-h + w * 1.2) + 'Z', mid) +
      path('M0 ' + (-h) + 'L' + (-w) + ' ' + r1(-h + w * 1.2) + 'V0H' + r1(-w * 0.3) + 'V' + r1(-h + w * 1.4) + 'Z', lite) +
      path('M0 ' + (-h) + 'L' + w + ' ' + r1(-h + w * 1.2) + 'V0H' + r1(w * 0.45) + 'V' + r1(-h + w * 1.4) + 'Z', dark), 'translate(' + x + ' ' + y + ') rotate(' + rot + ')');
  }

  var ISLE_DECOR = {
    2: function (k) { return pine(k, 48, 128, 1.08) + pine(k, 192, 128, 1.08) + bushArt(k, 208, 142, 0.42, 'blue'); },
    3: function (k) {
      var m = function (x, w, h) {
        return path('M' + (x - w) + ' 130L' + (x - 5) + ' ' + (130 - h) + 'Q' + x + ' ' + (124 - h) + ' ' + (x + 5) + ' ' + (130 - h) + 'L' + (x + w) + ' 130Z', '#8f7fd6') +
          path('M' + (x + 1) + ' ' + (126 - h) + 'Q' + (x + 4) + ' ' + (127 - h) + ' ' + (x + 5) + ' ' + (130 - h) + 'L' + (x + w) + ' 130H' + (x + w * 0.28) + 'L' + (x + 6) + ' ' + (130 - h * 0.55) + 'Z', '#6e5cba') +
          path('M' + r1(x - w * 0.38) + ' ' + r1(130 - h * 0.66) + 'L' + (x - 5) + ' ' + (130 - h) + 'Q' + x + ' ' + (124 - h) + ' ' + (x + 5) + ' ' + (130 - h) + 'L' + r1(x + w * 0.38) + ' ' + r1(130 - h * 0.66) + 'L' + r1(x + w * 0.16) + ' ' + r1(130 - h * 0.58) + 'L' + x + ' ' + r1(130 - h * 0.7) + 'L' + r1(x - w * 0.18) + ' ' + r1(130 - h * 0.56) + 'Z', '#fff');
      };
      return m(120, 56, 112) + m(60, 38, 78) + m(180, 39, 86) + oval(40, 131, 20, 4.5, '#fff') + oval(84, 132, 22, 5, '#fff') + oval(158, 132, 22, 5, '#fff') + oval(202, 131, 19, 4.5, '#fff');
    },
    4: function (k) { return iglooArt(k, 71, 128, 0.96) + iglooArt(k, 185, 128, 0.74) + oval(36, 130, 18, 4.5, '#fff') + oval(104, 131, 20, 4.5, '#fff') + oval(154, 131, 14, 4, '#fff') + oval(209, 130, 15, 4, '#fff'); },
    5: function (k) {
      var fruitBig = function (x, y, s, rot) {
        return g(path('M0 34C-17 28 -33 8 -31 -9C-28 -24 -11 -26 0 -18C11 -26 28 -24 31 -9C33 8 17 28 0 34Z', k.tone('#f4455f', '#bf1f48')) +
          line('M-16 -5v3M-3 3v3M11 -7v3M20 4v3M-11 15v3M7 17v3M-23 5v2', '#ffdc8c', 3.6) + oval(-22, -8, 3, 6, '#fff', ' opacity=".7" transform="rotate(20 -22 -8)"') +
          path('M0 -12C-8 -6 -20 -9 -24 -18C-17 -18 -14 -20 -12 -23C-15 -27 -15 -32 -14 -36C-8 -34 -4 -31 -2 -26V-38H3V-26C6 -31 10 -33 15 -33C15 -28 14 -25 11 -22C14 -19 18 -18 23 -18C19 -9 8 -6 0 -12Z', k.tone('#4cc07c', '#2b8f5a')),
          'translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')');
      };
      return bushArt(k, 120, 122, 1.3, 'straw') + fruitBig(48, 94, 1.15, -12) + fruitBig(194, 90, 1.25, 12);
    },
    6: function (k) {
      var c = function (x, y, w, h, r) { return crystal(k, x, y, w, h, r, '#d8fff4', '#7fe0c3', '#45b9ae'); };
      return c(58, 126, 15, 92, -10) + c(34, 132, 11, 60, -20) + c(82, 126, 11, 66, 4) + c(184, 126, 16, 98, 9) + c(208, 132, 11, 62, 20) + c(160, 126, 11, 70, -4);
    },
    7: function () {
      var cols = ['#f0415f', '#ff8f3a', '#ffcf4a', '#4cc98a', '#3fa4ea', '#5468d8', '#9a6bdc'], b = '';
      cols.forEach(function (c, i) { var r = 92 - i * 7.5; b += line('M' + r1(120 - r) + ' 126A' + r + ' ' + r1(r * 1.05) + ' 0 0 1 ' + r1(120 + r) + ' 126', c, 8.2, ' stroke-linecap="butt"'); });
      var cloud = function (x) { return dots([[x - 18, 124]], '#fff', 26) + dots([[x + 16, 126]], '#fff', 24) + dots([[x, 116]], '#fff', 32) + line('M' + (x - 22) + ' 132H' + (x + 20), '#d3dcf6', 7); };
      return b + cloud(46) + cloud(196);
    },
    8: function (k) { return pine(k, 40, 124, 0.8) + snowman(k, 190, 134, 1.18) + mini(k, 'blue', 66, 126, 11) + mini(k, 'blue', 50, 134, 9); },
    9: function (k) {
      return path('M190 34L20 6V52Z', k.lin([[0, '#ffe79a', 0], [1, '#ffe79a', 0.75]], 0, 0, 1, 0)) +
        path('M174 130L179 46H203L208 130Z', k.lin([[0, '#fff'], [0.55, '#fff'], [0.75, '#e3cfe0'], [1, '#e3cfe0']], 0, 0, 1, 0)) +
        path('M177.4 74L176 97H206L204.6 74ZM174.5 120L174 130H208L207.5 120ZM179 46L178.5 54H203.5L203 46Z', '#e0416f') +
        '<rect x="173" y="40" width="36" height="8" rx="4" fill="#2c3a90"/><rect x="180" y="22" width="22" height="19" rx="4" fill="#ffd257"/>' + path('M175 24Q191 0 207 24Z', k.tone('#4459c4', '#2c3a90')) + dots([[191, 9]], '#ffc23d', 6) +
        '<rect x="186" y="104" width="10" height="13" rx="5" fill="#2b3a68"/>' +
        g(line('M0 -28V2', '#8a5434', 5) + path('M3 -28L40 -8H3Z', '#fff') + path('M-3 -24L-26 -8H-3Z', '#ffd0de') + path('M-32 -2H36C32 14 24 18 16 18H-14C-24 18 -30 10 -32 -2Z', k.tone('#c98a4d', '#9a5f30')), 'translate(54 112)');
    }
  };

  function island(opts) {
    opts = opts || {};
    var t = ISLES[opts.table] ? opts.table : 2, c = ISLES[t], k = new Kit(), pct = Math.max(0, Math.min(100, +opts.percent || 0));
    var top = 'M14 132C14 116 58 108 120 108C182 108 226 116 226 132C226 148 182 158 120 158C58 158 14 148 14 132Z';
    var cliff = 'M14 132C14 148 24 164 40 170L58 178L78 176L100 186L124 182L146 187L166 177L188 176L204 168C218 162 226 148 226 132Z';
    var b = oval(120, 176, 112, 20, '#0d3147', ' opacity=".35"') + oval(120, 172, 116, 20, '#7fd0de', ' opacity=".32"');
    if (opts.selected) {
      b += g(oval(120, 150, 117, 48, k.tone('#ffdf7e', '#ffc23d')), '', 'ba-glow', origin(120, 150));
    }
    b += path(cliff, c.ice) + path('M124 182L146 187L166 177L188 176L204 168C218 162 226 148 226 132L120 140Z', c.iced, ' opacity=".7"') +
      line('M58 178L52 160M100 186L104 164M146 187L142 164M188 176L192 160', '#fff', 2.6, ' opacity=".55"') +
      path(top, k.tone('#f8faff', '#cfd6f2', { cy: 0.3, r: 0.8, e: 0.7 }));
    b += ISLE_DECOR[t](k);
    // the digit: a carved block standing in the snow
    var d = DIGITS[t], put = function (dx, dy, col, w) { return line(d, col, w, ' transform="translate(' + (120 + dx) + ' ' + (104 + dy) + ') scale(1.12)"'); };
    b += oval(122, 146, 36, 7, SHADOW, ' opacity=".3"') + put(3, 5, c.d, 25) + put(0, 0, '#ffffff', 25) + put(0, 0, c.c, 15.5) + put(-1.6, -2.4, mix(c.c, '#ffffff', 0.45), 3.6);
    // eight berries along the shore, one per fact, filling from the right like Hebrew reads
    var full = Math.round(pct / 12.5), kinds = { 2: 'blue', 3: 'rasp', 4: 'blue', 5: 'straw', 6: 'blue', 7: 'gold', 8: 'blue', 9: 'rasp' };
    for (var i = 0; i < 8; i++) {
      var u = (3.5 - i) / 3.5, x = 120 + u * 84, y = 170 - u * u * 13;
      b += i < full ? mini(k, kinds[t], x, y, 8.5) : dot(x, y, 6.5, c.iced) + dot(x, y, 4.2, '#ffffff', ' opacity=".45"');
    }
    if (opts.selected) b += g(dot(30, 38, 21, '#fff') + dot(30, 38, 17, k.tone('#3cc08a', '#239265')) + line('M21.5 39L28 45.5L39 32', '#fff', 5.5), '', 'ba-badge', origin(30, 38));
    return k.svg(240, 200, 'ba-island ba-island-' + t + (opts.selected ? ' ba-selected' : ''), b);
  }

  // ---------------------------------------------------------------- scenery

  var W = 1600;
  // Smooth closed-over-x hill built from whole-period waves, so it always tiles.
  function hill(fn, floor) {
    var n = 32, p = [], i, d;
    for (i = -1; i <= n + 2; i++) p.push([i * W / n, fn(i * W / n / W * Math.PI * 2)]);
    d = 'M0 ' + r1(p[1][1]);
    for (i = 1; i <= n; i++) {
      var a = p[i - 1], b = p[i], c = p[i + 1], e = p[i + 2];
      d += 'C' + r1(b[0] + (c[0] - a[0]) / 6) + ' ' + r1(b[1] + (c[1] - a[1]) / 6) + ' ' + r1(c[0] - (e[0] - b[0]) / 6) + ' ' + r1(c[1] - (e[1] - b[1]) / 6) + ' ' + r1(c[0]) + ' ' + r1(c[1]);
    }
    return d + 'V' + floor + 'H0Z';
  }
  // Draw something at x, and again on the other side when it crosses a tile edge.
  function wrap(x, reach, fn) {
    var s = fn(x);
    if (x - reach < 0) s += fn(x + W);
    if (x + reach > W) s += fn(x - W);
    return s;
  }
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  var SCENES = {
    sky: function (k) {
      var b = '<rect width="1600" height="900" fill="' + k.lin([[0, '#0d2a40'], [0.35, '#123a52'], [0.72, '#1f6f86'], [1, '#4fa3ae']]) + '"/>';
      var rand = rnd(77), sets = [[], [], []], i;
      for (i = 0; i < 90; i++) sets[i % 3].push([rand() * 1600, Math.pow(rand(), 1.4) * 560]);
      b += dots(sets[0], '#dff3ff', 2.6, ' opacity=".7"') + g(dots(sets[1].slice(0, 20), '#ffffff', 4), '', 'ba-twinkle') + g(dots(sets[2].slice(0, 16), '#fff3cf', 5), '', 'ba-twinkle ba-late');
      // Curtains of light: sheets that share a lower edge and add up towards it.
      var curtain = function (y, amp, h, col, op, cls, ph) {
        var n = 14, sheets = 6, out = '', j, i;
        var edge = function (lift, back) {
          var p = [], d = '';
          for (i = -1; i <= n + 1; i++) {
            var t = i / n * Math.PI * 2, wob = 1 + 0.32 * Math.sin(t * 2.5 + ph * 3);
            p.push([-60 + i * 1720 / n, y + amp * Math.sin(t * 1.5 + ph) + amp * 0.3 * Math.sin(t * 3.5 + ph * 2) - lift * wob]);
          }
          if (back) p.reverse();
          for (i = 1; i < p.length - 2; i++) {
            var a = p[i - 1], b1 = p[i], c = p[i + 1], e = p[i + 2];
            if (i === 1) d = (back ? 'L' : 'M') + r1(b1[0]) + ' ' + r1(b1[1]);
            d += 'C' + r1(b1[0] + (c[0] - a[0]) / 6) + ' ' + r1(b1[1] + (c[1] - a[1]) / 6) + ' ' + r1(c[0] - (e[0] - b1[0]) / 6) + ' ' + r1(c[1] - (e[1] - b1[1]) / 6) + ' ' + r1(c[0]) + ' ' + r1(c[1]);
          }
          return d;
        };
        for (j = 1; j <= sheets; j++) out += path(edge(0) + edge(h * j / sheets, true) + 'Z', col, ' opacity="' + op + '"');
        return g(out + line(edge(0), mix(col, '#ffffff', 0.5), 4, ' opacity=".45"'), '', cls);
      };
      b += curtain(250, 46, 210, '#ff4f8b', 0.085, 'ba-aurora', 0.4) + curtain(430, 40, 190, '#7fe0c3', 0.09, 'ba-aurora ba-late', 2.6);
      b += dot(1040, 236, 92, '#fff3cf', ' opacity=".08"') + dot(1040, 236, 70, '#fff3cf', ' opacity=".12"') + dot(1040, 236, 52, k.tone('#fff6dc', '#ffe0a0')) + dots([[1022, 222], [1054, 252]], '#ffe3ac', 14) + dots([[1056, 212]], '#ffe3ac', 9);
      return b;
    },
    far: function (k) {
      var b = '', back = [[0, 250], [130, 96], [250, 216], [400, 62], [560, 226], [700, 120], [830, 236], [990, 48], [1150, 220], [1290, 108], [1430, 230], [1520, 170], [1600, 250]];
      var range = function (p, fill, dark, snow, snowD) {
        var i, d = 'M', shade = '', caps = '', capsD = '';
        for (i = 0; i < p.length; i++) d += (i ? 'L' : '') + p[i][0] + ' ' + p[i][1];
        for (i = 1; i < p.length - 1; i += 2) {
          var a = p[i - 1], t = p[i], c = p[i + 1], f = 0.42, nx = p[i + 2] || [p[1][0] + W, p[1][1]];
          var foot = c[0] + (c[0] - nx[0]) / (c[1] - nx[1]) * (400 - c[1]);
          shade += 'M' + t[0] + ' ' + t[1] + 'L' + c[0] + ' ' + c[1] + 'L' + r1(foot) + ' 400H' + r1(t[0] + (c[0] - t[0]) * 0.1) + 'L' + r1(t[0] + (c[0] - t[0]) * 0.2) + ' ' + r1(t[1] + (c[1] - t[1]) * 0.8) + 'Z';
          var lx = t[0] + (a[0] - t[0]) * f, ly = t[1] + (a[1] - t[1]) * f, rx = t[0] + (c[0] - t[0]) * f, ry = t[1] + (c[1] - t[1]) * f, h = (ly + ry) / 2 - t[1];
          var z = [[lx + (t[0] - lx) * 0.45, t[1] + h * 0.78], [t[0] - 4, t[1] + h * 1.25], [t[0] + (rx - t[0]) * 0.5, t[1] + h * 0.76]];
          caps += 'M' + t[0] + ' ' + t[1] + 'L' + r1(lx) + ' ' + r1(ly) + 'L' + r1(z[0][0]) + ' ' + r1(z[0][1]) + 'L' + r1(z[1][0]) + ' ' + r1(z[1][1]) + 'L' + r1(z[2][0]) + ' ' + r1(z[2][1]) + 'L' + r1(rx) + ' ' + r1(ry) + 'Z';
          capsD += 'M' + t[0] + ' ' + t[1] + 'L' + r1(t[0] + 6) + ' ' + r1(t[1] + h) + 'L' + r1(z[2][0]) + ' ' + r1(z[2][1]) + 'L' + r1(rx) + ' ' + r1(ry) + 'Z';
        }
        return path(d + 'V400H0Z', fill, ' stroke="' + fill + '" stroke-width="6" stroke-linejoin="round"') + path(shade, dark) +
          path(caps, snow, ' stroke="' + snow + '" stroke-width="6" stroke-linejoin="round"') + path(capsD, snowD);
      };
      b += range(back, '#3a7f98', '#2f6d87', '#c5e3ea', '#9cc7d6');
      var front = [[0, 300], [70, 230], [180, 310], [310, 196], [470, 316], [610, 226], [760, 318], [880, 210], [1040, 320], [1200, 190], [1370, 318], [1500, 240], [1600, 300]];
      b += range(front, '#4f93ab', '#4183a0', '#dcedf3', '#b3d3e0');
      b += path(hill(function (t) { return 318 + 12 * Math.sin(2 * t) + 7 * Math.sin(5 * t + 1); }, 400), '#86b7cd');
      return b;
    },
    near: function (k) {
      var h1 = function (t) { return 214 + 34 * Math.sin(2 * t + 0.6) + 15 * Math.sin(5 * t); };
      var h2 = function (t) { return 290 + 26 * Math.sin(3 * t + 2) + 10 * Math.sin(4 * t); };
      var at = function (h, x) { return h(x / W * Math.PI * 2); };
      var b = path(hill(h1, 400), k.lin([[0, '#b4c6ee'], [1, '#9db1e2']]));
      [[60, 0.9], [120, 0.65], [420, 1.15], [486, 0.8], [660, 0.7], [935, 1], [1000, 0.7], [1340, 1.2], [1410, 0.85], [1575, 0.7]].forEach(function (p) {
        b += wrap(p[0], 40, function (x) { return pine(k, x, r1(at(h1, p[0]) + 10), p[1]); });
      });
      b += wrap(790, 60, function (x) { return iglooArt(k, x, r1(at(h1, 790) + 14), 0.95); });
      b += path(hill(h2, 400), k.lin([[0, '#d5e0fa'], [1, '#bccbf1']]));
      [[250, 1.3], [330, 0.9], [1130, 1.35], [1190, 0.95]].forEach(function (p) { b += pine(k, p[0], r1(at(h2, p[0]) + 12), p[1]); });
      b += bushArt(k, 560, r1(at(h2, 560) + 12), 1, 'rasp') + bushArt(k, 1480, r1(at(h2, 1480) + 12), 1.1, 'blue') + bushArt(k, 880, r1(at(h2, 880) + 12), 0.8, 'gold');
      return b;
    },
    ground: function (k) {
      var top = function (t) { return 60 + 5 * Math.sin(2 * t) + 3 * Math.sin(5 * t + 1); };
      var b = path(hill(top, 400), k.lin([[0, '#ffffff'], [0.16, '#f4f7ff'], [1, '#dbe2f8']]));
      b += path(hill(function (t) { return 178 + 16 * Math.sin(3 * t + 0.5) + 8 * Math.sin(4 * t); }, 400), '#e4eafb') + path(hill(function (t) { return 292 + 18 * Math.sin(2 * t + 2.5) + 9 * Math.sin(5 * t); }, 400), '#d3dbf6');
      [[90, 128, 60], [420, 150, 84], [700, 116, 54], [980, 146, 90], [1290, 122, 64], [1580, 152, 70], [230, 252, 80], [840, 246, 96], [1420, 254, 84]].forEach(function (m) {
        b += wrap(m[0], m[2] + 12, function (x) { return line('M' + (x - m[2]) + ' ' + m[1] + 'Q' + x + ' ' + (m[1] - 16) + ' ' + (x + m[2]) + ' ' + m[1], '#cfd6f2', 7, ' opacity=".75"'); });
      });
      // little penguin footprints
      var prints = '';
      for (var i = 0; i < 9; i++) { var px = 1010 + i * 44, py = 204 + (i % 2 ? 13 : 0); prints += 'M' + px + ' ' + py + 'l-9 -5M' + px + ' ' + py + 'l-11 1M' + px + ' ' + py + 'l-8 6'; }
      b += line(prints, '#bcc7ec', 4.5);
      b += dots([[160, 170], [610, 160], [770, 196], [1060, 212], [1390, 176], [360, 206], [1240, 236], [60, 232]], '#ffffff', 7);
      return b;
    }
  };

  function scene(layer) {
    var k = new Kit(), name = SCENES[layer] ? layer : 'sky', body = SCENES[name](k), tall = name === 'sky' ? 900 : 400;
    return k.svg(W, tall, 'ba-scene ba-scene-' + name, body, name === 'sky' ? ' preserveAspectRatio="xMidYMid slice"' : '');
  }

  // ---------------------------------------------------------------- shop items

  var ITEMS = {
    'hat-red': function (k) { return g(wearable(k, 'hat-red', Object.assign({}, SHAPES.egg, { T: 62, E: 110, hat: 54, pts: null })), 'translate(60 60) scale(1.08) translate(-80 -53)'); },
    crown: function (k) { return g(wearable(k, 'crown', SHAPES.egg), 'translate(60 62) scale(1.45) translate(-80 -42)'); },
    bow: function (k) { return g(wearable(k, 'bow', SHAPES.egg), 'translate(60 60) scale(1.75) rotate(-32) translate(-105.8 -55)'); },
    glasses: function (k) { return g(wearable(k, 'glasses', SHAPES.egg), 'translate(60 60) scale(1.15) translate(-80 -90)'); },
    earmuffs: function (k) { return g(wearable(k, 'earmuffs', SHAPES.egg), 'translate(60 62) scale(.9) translate(-80 -74)'); },
    'scarf-blue': function (k) {
      return g(line('M34 116C42 98 118 98 126 116', '#1f5aa3', 15) + wearable(k, 'scarf-blue', SHAPES.egg), 'translate(56 58) scale(1.02) translate(-80 -134)');
    },
    bush: function (k) { return ground(60, 104, 48, 8) + bushArt(k, 60, 106, 1.28, 'rasp'); },
    snowman: function (k) { return ground(60, 110, 32, 6) + snowman(k, 58, 111, 1.12); },
    lights: function (k) {
      var pole = function (x) { return line('M' + x + ' 108V26', '#8a5434', 7) + line('M' + (x - 1.5) + ' 106V28', '#c98a4d', 2.6) + dots([[x, 22]], '#fff', 13) + dots([[x - 7, 108], [x + 7, 108]], '#fff', 11); };
      var cols = ['#ffc23d', '#f0415f', '#7fe0c3', '#5a6fe0', '#ffc23d'], b = ground(60, 111, 54, 5) + pole(13) + pole(107) + line('M13 32C30 68 90 68 107 32', '#2c3a55', 3);
      [[23, 45], [40, 56], [60, 60], [80, 56], [97, 45]].forEach(function (p, i) {
        b += g(dot(p[0], p[1] + 13, 14, cols[i], ' opacity=".25"') + '<rect x="' + (p[0] - 4) + '" y="' + (p[1] - 1) + '" width="8" height="6" rx="2" fill="#2c3a55"/>' +
          path('M' + (p[0] - 6) + ' ' + (p[1] + 5) + 'C' + (p[0] - 11) + ' ' + (p[1] + 14) + ' ' + (p[0] - 5) + ' ' + (p[1] + 23) + ' ' + p[0] + ' ' + (p[1] + 24) + 'C' + (p[0] + 5) + ' ' + (p[1] + 23) + ' ' + (p[0] + 11) + ' ' + (p[1] + 14) + ' ' + (p[0] + 6) + ' ' + (p[1] + 5) + 'Z', cols[i]) +
          dots([[p[0] - 3.5, p[1] + 11]], '#fff', 3.6), '', i % 2 ? 'ba-lamp ba-late' : 'ba-lamp');
      });
      return b;
    },
    sled: function (k) {
      return ground(62, 103, 52, 7) + line('M112 98H34C12 98 4 82 12 70C17 63 26 67 24 74', '#4a5c94', 7) + line('M112 97H34C13 97 6 82 13 71C17 65 24 69 23 74', '#aebcec', 3) +
        '<path d="M42 74V96M74 74V96M104 74V96" stroke="#7b8fc4" stroke-width="6"/><rect x="26" y="66" width="90" height="12" rx="6" fill="' + k.tone('#ee3f5f', '#b81f47', { cy: 0.1 }) + '"/>' + line('M34 70H104', '#ff9db0', 2.6) +
        line('M24 72C36 52 40 50 54 48', '#f6e6c8', 3.4) + basket(k, 84, 40, 0.66);
    },
    igloo: function (k) { return ground(60, 102, 56, 8) + iglooArt(k, 60, 104, 1.05) + line('M8 104H40M82 104H112', '#fff', 7) + line('M60 43V24', '#8a5434', 4) + path('M61 24L84 31L61 39Z', '#f0415f'); },
    slide: function (k) {
      var ice = k.lin([[0, '#e8f6ff'], [1, '#8cc6ee']], 0, 0, 1, 1);
      return ground(60, 108, 54, 6) + line('M88 108V34M108 108V34M88 50H108M88 66H108M88 82H108M88 96H108', '#9a5f30', 6) + line('M87 106V36M107 106V36', '#c98a4d', 2.6) +
        path('M106 30H74C62 30 58 48 50 64C42 80 30 86 8 88C2 90 2 104 10 106H26C54 104 68 90 77 72C83 58 88 50 106 48Z', ice) + line('M104 32H76C65 33 61 49 53 65C44 82 30 88 10 90', '#ffffff', 5) +
        line('M100 47C88 49 82 58 76 71C67 89 52 103 26 104', '#5fa3d8', 4) + dots([[20, 97], [36, 94]], '#ffffff', 4) +
        line('M112 30V10', '#8a5434', 4) + path('M111 9L88 16L111 23Z', '#ffc23d') + '<rect x="82" y="26" width="34" height="8" rx="4" fill="' + k.tone('#ee3f5f', '#b81f47', { cy: 0.1 }) + '"/>';
    }
  };

  function item(id) {
    var k = new Kit(), body = ITEMS[id] ? ITEMS[id](k) : g(mini(k, 'rasp', 0, 0, 30), 'translate(60 60)');
    return k.svg(120, 120, 'ba-item ba-item-' + id, body);
  }

  // ---------------------------------------------------------------- icons

  function st(d, w) { return '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="' + (w || 5) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function fl(d) { return '<path d="' + d + '" fill="currentColor" fill-rule="evenodd"/>'; }
  var ICONS = {
    home: function () { return fl('M21.5 6.5Q24 4.3 26.5 6.5L43 21Q45.5 24 42 25H39V38Q39 42 35 42H29V32Q29 28 24 28Q19 28 19 32V42H13Q9 42 9 38V25H6Q2.5 24 5 21Z'); },
    sound: function () { return fl('M6 19Q6 17 8 17H14L23 9Q26 7 26 11V37Q26 41 23 39L14 31H8Q6 31 6 29Z') + st('M32.5 18Q36 24 32.5 30M38.5 12.5Q45.5 24 38.5 35.5', 4.5); },
    mute: function () { return fl('M6 19Q6 17 8 17H14L23 9Q26 7 26 11V37Q26 41 23 39L14 31H8Q6 31 6 29Z') + st('M33 19L43 29M43 19L33 29', 5); },
    shop: function () { return st('M14 20C14 5 34 5 34 20', 4.5) + fl('M7 18H41Q44 18 43.5 21L41 38Q40.3 42 36 42H12Q7.7 42 7 38L4.5 21Q4 18 7 18ZM24 24C20 20 13.5 24 16.5 29.5C18.5 33 22 34.5 24 37C26 34.5 29.5 33 31.5 29.5C34.5 24 28 20 24 24Z'); },
    colony: function () {
      return fl('M24 4C32 4 36 10 37 18C38 23 44 27 44 33C44 36 41 36 39 34C38 40 34 43 24 43C14 43 10 40 9 34C7 36 4 36 4 33C4 27 10 23 11 18C12 10 16 4 24 4ZM24 14C21 10 15 12 15 18C15 22 17 24 16 28C14 36 18 39 24 39C30 39 34 36 32 28C31 24 33 22 33 18C33 12 27 10 24 14Z') +
        '<circle cx="20" cy="18" r="2.3" fill="currentColor"/><circle cx="28" cy="18" r="2.3" fill="currentColor"/>' + fl('M20.5 22.5Q24 20.5 27.5 22.5Q26 26.5 24 26.5Q22 26.5 20.5 22.5Z');
    },
    parent: function () { return '<circle cx="17" cy="13" r="8" fill="currentColor"/><circle cx="35.5" cy="22" r="6" fill="currentColor"/>' + fl('M4 40C4 29 9 24 17 24C22 24 26 26 28 30C26 33 25.5 36 25.5 41H6Q4 41 4 40Z') + fl('M29 41C29 34 31 31 35.5 31C41 31 44 34.5 44 40Q44 41 43 41Z'); },
    back: function () { return st('M8 24H39M27 11L40 24L27 37', 6); },
    erase: function () { return fl('M17 9H39Q44 9 44 14V34Q44 39 39 39H17Q14.5 39 13 37L4 26Q2.5 24 4 22L13 11Q14.5 9 17 9ZM21.2 17.2A2.4 2.4 0 0 0 21.2 20.6L24.6 24L21.2 27.4A2.4 2.4 0 0 0 24.6 30.8L28 27.4L31.4 30.8A2.4 2.4 0 0 0 34.8 27.4L31.4 24L34.8 20.6A2.4 2.4 0 0 0 31.4 17.2L28 20.6L24.6 17.2A2.4 2.4 0 0 0 21.2 17.2Z'); },
    bulb: function () { return fl('M24 3.5C14 3.5 8 10.5 8 19C8 25 11 28.3 13.8 31.6C15.4 33.5 16 34.6 16 36.5H32C32 34.6 32.6 33.5 34.2 31.6C37 28.3 40 25 40 19C40 10.5 34 3.5 24 3.5Z') + st('M18 41H30M21 45.5H27', 3.4); },
    check: function () { return st('M8 26L19 37L40 12', 7.5); },
    lock: function () { return st('M14 22V16C14 3 34 3 34 16V22', 5) + fl('M12 20H36Q41 20 41 25V38Q41 43 36 43H12Q7 43 7 38V25Q7 20 12 20ZM24 27A3.6 3.6 0 0 0 22 33.5L21.3 37H26.7L26 33.5A3.6 3.6 0 0 0 24 27Z'); }
  };
  function icon(name) { return new Kit().svg(48, 48, 'ba-icon ba-icon-' + name, (ICONS[name] || ICONS.check)()); }

  // a flat colour chip for the picker
  function hairColours() { return Object.keys(HAIRS).map(function (n) { return { id: n, colour: HAIRS[n][0], shade: HAIRS[n][1] }; }); }

  // Drawing tools, shared with js/orchard-art.js so that both lands come from one hand.
  var tools = {
    Kit: Kit, INK: INK, SHADOW: SHADOW, W: W, r1: r1, mix: mix, path: path, line: line, oval: oval, dot: dot, dots: dots, g: g, origin: origin, ground: ground,
    sym: sym, sampleSegs: sampleSegs, soft: soft, eye: eye, leaf: leaf, mini: mini, hill: hill, wrap: wrap, rnd: rnd, st: st, fl: fl,
    pine: pine, snowman: snowman, igloo: iglooArt, bush: bushArt
  };

  return { hero: hero, hairColours: hairColours, penguin: penguin, fruit: fruit, island: island, scene: scene, item: item, icon: icon, _: tools };
});
