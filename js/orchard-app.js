/* פרדס החתולים: the screens of the second land, column addition. docs/ORCHARD.md is the contract.
   app.js calls OrchardScreens(kit) once and hands over its tools; what the engine and the drawings do is in
   orchard-engine.js and orchard-art.js. Two rules shape everything here:
     - nothing on the screen may hint, before a mistake, whether a small 1 is needed,
     - the small 1 is written by finger, and the child's own handwriting stays on the page. */
window.OrchardScreens = function (kit) {
  'use strict';

  var OE = window.OrchardEngine, OA = window.OrchardArt;

  // Everything the cats say in a round. {x} and {y} are the ones digits, {s} their sum, {u} the ones digit of the sum.
  var TEXT = {
    first: 'כותבים ספרה בכל משבצת, ובסוף ✓',
    solo: ['נכון! תפוז לחתול!', 'בדיוק ככה!', 'הכול במקום!', 'איזו כתיבה!'],
    helped: 'נכון! תפוז לחתול!',
    needsOne: 'נכון! חסר רק ה־1 הקטן למעלה.',
    oneAdded: 'עכשיו הכול במקום!',
    extraOne: 'נכון! הפעם לא היה צריך 1 למעלה.',
    strokeOther: 'כאן כותבים רק 1 קטן: קו אחד מלמעלה למטה.',
    strokeMisplaced: 'למעלה כותבים רק מעל העשרות.',
    forgot: 'כמעט! {x} ועוד {y} הם {s}. ה־{u} כבר במקום, ואת ה־1 כותבים למעלה.',
    forgotWritten: 'כמעט! מוסיפים לעשרות גם את ה־1 הקטן שלמעלה.',
    both: 'כמעט! בכל משבצת כותבים ספרה אחת. {x} ועוד {y} הם {s}: את ה־{u} כותבים למטה, ואת ה־1 למעלה.',
    swapped: 'כמעט! {x} ועוד {y} הם {s}. את ה־{u} כותבים למטה, ואת ה־1 למעלה.',
    mirrored: 'כמעט! הספרות התחלפו: היחידות בצד ימין, והעשרות בצד שמאל.',
    ones: 'כמעט! בודקים שוב את היחידות. כמה זה {x} ועוד {y}?',
    onesAgain: '{x} ועוד {y} הם {s}.',
    onesAgainCarry: '{x} ועוד {y} הם {s}. את ה־{u} כותבים למטה, ואת ה־1 למעלה.',
    extraWritten: 'כמעט! {x} ועוד {y} הם {s}, אז לא צריך 1 למעלה.',
    tens: 'כמעט! היחידות נכונות. מחברים שוב את העשרות.',
    show: 'כותבים ביחד, לפי הספרות הבהירות.',
    place: 'מקום ל־1 קטן, מעל העשרות',
    cells: ['ספרת היחידות', 'ספרת העשרות']
  };

  var el = kit.el, $ = kit.$, $$ = kit.$$, anim = kit.anim, btn = kit.btn, iconBtn = kit.iconBtn, go = kit.go, wire = kit.wire;
  var mx = kit.mx, clamp = kit.clamp, tap = kit.tap, Snd = kit.Snd, World = kit.World, screens = kit.screens;

  // ------------------------------------------------------------------ helpers
  World.lands.orchard = function (layer, hour) { return OA.scene(hour === 'dusk' && layer !== 'dusk' ? layer + '-dusk' : layer); };
  // what flies here
  kit.flyers.orange = function () { return OA.fruit('orange'); };
  kit.flyers.goldOrange = function () { return OA.fruit('gold'); };
  kit.flyers.blossom = function () { return OA.fruit('blossom'); };
  kit.flyers.leaf = function () { return '<svg viewBox="0 0 64 64"><path d="M8 40C14 14 40 8 58 12C56 36 36 56 12 50Z" fill="#3e9a5c"/><path d="M12 48C24 36 36 26 50 18" stroke="#74c475" stroke-width="4" stroke-linecap="round" fill="none"/></svg>'; };
  kit.flyers.dust = function () { return '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#f6e3b4"/></svg>'; };

  function view(id) { return OE.catView(kit.orchard, id, kit.today()); }
  function views() { return OE.CATS.map(function (c) { return view(c.id); }); }
  function isMet(v) { return v.stage !== 'hidden'; }
  function moodOf(v) { return isMet(v) && (v.waiting || v.due) ? 'miss' : 'idle'; }
  // a cat grows up when it stops being shy and moves in
  function cat(id, stage, mood, drink) {
    return OA.cat({ variant: view(id).variant, size: stage === 'resident' ? 'grown' : 'kitten', mood: mood || 'idle', wear: kit.orchard.wear[id] || null, drink: !!drink });
  }
  function tree(id, state, mood) { return OA.tree({ variant: view(id).variant, state: state, mood: mood || 'idle', wear: kit.orchard.wear[id] || null }); }
  function owns(id) { return kit.orchard.owned.indexOf(id) >= 0; }
  function purse() { return '<div class="purse" aria-label="התפוזים שנאספו">' + OA.fruit('orange') + '<b>' + kit.orchard.oranges + '</b></div>'; }
  function hero(pose) { return kit.hero(pose, 'summer'); }
  function many(n, one, more) { return n === 1 ? one : more.replace('#', n); }

  // ------------------------------------------------------------------ the squared page
  // All positions are in squares of the page: x runs from the left edge, y from the top one.
  var PAGE = { w: 4.5, h: 4.5, x: 0.5, y: 0.2 }; // x, y: where the first whole square begins
  var ROWS = { carry: 0, top: 1, bottom: 2, result: 3 };
  function colOf(i, count) { return count - i; } // digits are listed ones first; column 0 holds the +
  function spot(col, row) { return 'left:calc(var(--sq)*' + (PAGE.x + col) + ');top:calc(var(--sq)*' + (PAGE.y + row) + ')'; }
  var PLACE = { x: PAGE.x + 1, y: PAGE.y + ROWS.carry, w: 1, h: 1 }; // above the tens, the same in every exercise

  // the printed part of an exercise: two numbers, the +, and the line under them
  function printed(q) {
    var n = q.result.length;
    function digits(list, row) {
      return list.map(function (d, i) { return d == null ? '' : '<span class="dg" style="' + spot(colOf(i, n), row) + '">' + d + '</span>'; }).join('');
    }
    return digits(q.top, ROWS.top) + digits(q.bottom, ROWS.bottom) +
      '<span class="dg plus" style="' + spot(0, ROWS.bottom) + '">+</span>' +
      '<i class="rule" style="' + spot(0, ROWS.result) + ';width:calc(var(--sq)*' + (n + 1) + ')"></i>';
  }

  // ---- ink
  // A stroke is a list of {x, y, w}: the pen's place and its width there, in squares, so ink survives any change of size.
  var INK = '#3f51b5';
  function middle(p, q) { return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; }
  // the curve between two neighbouring points of a stroke: from the middle before point i-1 to the middle after it
  function piece(s, i) {
    return { from: i === 1 ? s[0] : middle(s[i - 2], s[i - 1]), by: s[i - 1], to: middle(s[i - 1], s[i]), end: s[i], w: (s[i - 1].w + s[i].w) / 2 };
  }
  function inkSvg(strokes) {
    var body = strokes.map(function (s) {
      if (s.length === 1) return '<path d="M' + s[0].x + ' ' + s[0].y + 'h.001" stroke-width="' + s[0].w + '"/>';
      var out = '';
      for (var i = 1; i < s.length; i++) {
        var p = piece(s, i), f = function (q) { return q.x.toFixed(3) + ' ' + q.y.toFixed(3); };
        out += '<path d="M' + f(p.from) + 'Q' + f(p.by) + ' ' + f(p.to) + (i === s.length - 1 ? 'L' + f(p.end) : '') + '" stroke-width="' + p.w.toFixed(3) + '"/>';
      }
      return out;
    }).join('');
    return '<svg viewBox="0 0 ' + PAGE.w + ' ' + PAGE.h + '" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + body + '</g></svg>';
  }
  function boundsOf(strokes) {
    var x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    strokes.forEach(function (s) { s.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }); });
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }
  // Ease a handwritten 1 into its place: only as much as needed, so it still looks like the child's own.
  function settle(strokes) {
    var b = boundsOf(strokes), mid = { x: PLACE.x + 0.5, y: PLACE.y + 0.52 };
    var s = clamp(b.h, 0.5, 0.72) / b.h;
    s = Math.min(s, 0.66 / Math.max(b.w, 0.01));
    var to = { x: mid.x + clamp((b.cx - mid.x) * 0.35, -0.11, 0.11), y: mid.y + clamp((b.cy - mid.y) * 0.35, -0.06, 0.06) };
    return {
      strokes: strokes.map(function (st) {
        return st.map(function (p) { return { x: to.x + (p.x - b.cx) * s, y: to.y + (p.y - b.cy) * s, w: clamp(p.w * s, 0.065, 0.12) }; });
      }),
      from: { dx: b.cx - to.x, dy: b.cy - to.y, scale: 1 / s, x: to.x, y: to.y }
    };
  }
  // a plain 1, for the keyboard, for copying, and on the cards
  var PLAIN = [[[-0.13, -0.17], [-0.05, -0.23], [0.03, -0.31], [0.035, -0.2], [0.03, 0], [0.03, 0.17], [0.03, 0.31]].map(function (p) {
    return { x: PLACE.x + 0.5 + p[0], y: PLACE.y + 0.52 + p[1], w: 0.09 };
  })];

  // ------------------------------------------------------------------ WORLD
  screens.world = function () {
    var birds = kit.penguins(), p = OE.progress(kit.orchard, kit.today()), down = p.shy + p.residents;
    var snowLine = !birds.length ? 'הביצים מחכות בקן'
      : many(birds.length, 'פינגווין אחד כבר בקע', '# פינגווינים כבר בקעו');
    var grovePart = !down ? 'החתולים מחכים בין העלים'
      : p.residents ? many(p.residents, 'חתול אחד כבר גר בפרדס', '# חתולים כבר גרים בפרדס')
      : many(down, 'חתול אחד כבר ירד מהעץ', '# חתולים כבר ירדו מהעץ');
    function land(act, art, name, topic, line, badge) {
      return '<button type="button" class="land" data-act="' + act + '"><span class="pic">' + OA.land(art) + '</span>' +
        (badge ? '<span class="badge">חדש!</span>' : '') +
        '<span class="tx"><b>' + name + '</b><span class="topic">' + topic + '</span><span class="how">' + line + '</span></span></button>';
    }
    var node = el('<section class="screen lands"><div class="topbar">' + iconBtn('back', 'home', 'חזרה') + '<h1>לאן נוסעים?</h1></div>' +
      '<div class="pair">' + land('snow', 'snow', 'ארץ השלג', 'לוח הכפל', snowLine) +
        land('orchard', 'orchard', 'פרדס החתולים', 'חיבור ארוך', grovePart, !kit.orchard.introSeen) + '</div></section>');
    wire(node, {
      home: function () { tap(); go('home'); },
      snow: function () { tap(); go('map'); },
      orchard: function () { tap(); go(kit.orchard.introSeen ? 'grove' : 'tale'); }
    });
    return {
      node: node,
      enter: function () {
        $$('.land', node).forEach(function (n, i) {
          anim(n, [{ transform: 'translateY(8%) scale(.94)', opacity: 0 }, { transform: 'translateY(-1%) scale(1.01)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 320, { delay: i * 80, fill: 'backwards' });
        });
      }
    };
  };

  // ------------------------------------------------------------------ TALE
  // The story, four pages. By itself on the first visit, later from the "?" in the grove.
  screens.tale = function () {
    var arrow = '<span class="arr" aria-hidden="true">←</span>';
    function kitty(v, mood, wear) { return '<div class="p">' + OA.cat({ variant: v, size: 'kitten', mood: mood, wear: wear || null, drink: false }) + '</div>'; }
    function hiding(v, state) { return '<div class="t">' + OA.tree({ variant: v, state: state, mood: 'happy' }) + '</div>'; }
    var sample = { top: [7, 4], bottom: [8, 3], result: [5, 8] };
    var log = '<div class="paper mini">' + printed(sample) + '</div>';
    var solved = '<div class="paper mini">' + printed(sample) + solution(sample.result) + '<div class="one">' + inkSvg(PLAIN) + '</div></div>';
    var last = OE.CATS.length - 1;
    var pages = [
      { title: 'הגענו לפרדס!', art: '<div class="c">' + hero('cart') + '</div>' + hiding(2, 'peek') + hiding(6, 'hidden'),
        text: 'המזחלת יצאה מהשלג והגיעה לארץ חמה, לפרדס מלא תפוזים. המון חתולים גרים כאן.' },
      { title: 'יש רק בעיה אחת', art: kitty(9, 'idle') + '<div class="smudge">' + log + '<span class="pw a">' + OA.paw('#e06f12') + '</span><span class="pw b">' + OA.paw('#e06f12') + '</span><span class="pw c">' + OA.paw('#e06f12') + '</span></div>' + kitty(last, 'miss'),
        text: 'החתולים קוטפים תפוזים כל היום ורושמים הכול במחברת. אבל קשה מאוד לכתוב עם כפות!' },
      { title: 'צריך כאן מישהו שיודע לכתוב', art: '<div class="b">' + hero('think') + '</div>' + solved,
        text: 'פותרים כמו במחברת, ספרה בכל משבצת. אם צריך 1 קטן למעלה, כותבים אותו עם האצבע.' },
      { title: 'החתולים יורדים מהעץ', art: hiding(3, 'hidden') + arrow + kitty(3, 'happy') + arrow + '<div class="p">' + OA.cat({ variant: 3, size: 'grown', mood: 'happy', wear: null, drink: true }) + '</div>',
        text: 'על כל תרגיל שפותרים, חתול מקבל תפוז ומצטרף לתהלוכה. אם פותרים איתו לבד בשלושה ימים שונים, הוא עובר לגור בפרדס!' }
    ];
    var again = kit.orchard.introSeen;
    var scr = kit.book({
      cls: 'tale', title: 'פרדס החתולים', pages: pages, last: 'לפרדס!',
      done: function () { kit.orchard.introSeen = true; kit.save(); go('grove'); },
      leave: function () { go(again ? 'grove' : 'world'); }
    });
    scr.land = 'orchard';
    return scr;
  };
  // the result of a solved exercise, for pictures and cards
  function solution(result) {
    return result.map(function (d, i) { return '<span class="dg mine" style="' + spot(colOf(i, result.length), ROWS.result) + '">' + d + '</span>'; }).join('');
  }

  // ------------------------------------------------------------------ GROVE
  // The land's home. Residents live in the open, shy cats peek from their trees, the others are eyes between leaves.
  var DECOR = {
    lanterns: { x: 50, y: 2, h: 32, wide: true },
    treehouse: { x: 13, y: 7, h: 54 },
    swing: { x: 85, y: 7, h: 42 },
    hammock: { x: 34, y: 7, h: 30 },
    fountain: { x: 62, y: 8, h: 34 }
  };
  var IN_ROW = { treehouse: 1.12, fountain: 0.72, hammock: 0.8, swing: 0.9 }; // size beside a tree, when they stand between the trees

  screens.grove = function () {
    var all = views();
    var homes = all.filter(function (v) { return v.stage === 'resident'; });
    var shy = all.filter(function (v) { return v.stage === 'shy'; });
    var hidden = all.filter(function (v) { return !isMet(v); });
    var birds = kit.penguins(), guest = null;
    if (kit.today() % 3 === 2 && birds.length) { // a penguin comes to feel the sun
      var b = birds[Math.floor(kit.today() / 3) % birds.length];
      guest = { art: window.PenguinArt.penguin({ stage: 'adult', variant: variantOf(b.id), mood: 'happy', wear: 'glasses' }), says: 'באתי לבקר! איזה חם ונעים.', sound: 'correct' };
    }

    var node = el('<section class="screen colony grove' + (hidden.length ? '' : ' full') + '">' +
      '<div class="topbar">' + iconBtn('back', 'back', 'חזרה') + '<h1>פרדס החתולים</h1><span class="grow"></span>' +
        '<button type="button" class="btn round-b ask" data-act="tale" aria-label="הסיפור של הפרדס"><span class="f">?</span></button>' +
        purse() + btn('חנות', 'gold', 'shop', 'data-act="shop" aria-label="חנות"') + '</div>' +
      '<div class="field ba-calm"></div>' +
      (homes.length || shy.length ? '' : '<p class="lonely">כאן יגורו החתולים.<br>כל תרגיל שפותרים, חתול שיורד מהעץ!</p>') +
      '<div class="nest"' + (hidden.length ? '' : ' hidden') + '><div class="cap">' + many(hidden.length, 'עוד חתול אחד מסתתר בין העלים', 'עוד # חתולים מסתתרים בין העלים') + '</div><div class="row ba-calm">' +
        hidden.map(function (v) {
          return '<button type="button" data-act="card" data-id="' + v.id + '" aria-label="חתול מסתתר">' + tree(v.id, 'hidden') + '</button>';
        }).join('') + '</div></div>' +
      '<div class="off">' + btn('יוצאים לקטוף!', 'rasp big', null, 'data-act="off"') + '</div></section>');
    var field = $('.field', node);

    function draw() {
      var w = field.clientWidth, h = field.clientHeight;
      var ground = clamp(World.snowLine() - field.getBoundingClientRect().top, 0, h * 0.7);
      var html = '', n = shy.length, alone = !homes.length, ceiling = 0;
      if (!n) html = kit.decorate(DECOR, owns, OA.item, w, h, ground);
      else {
        // Trees and decor share the rows at the back
        html = kit.decorate({ lanterns: DECOR.lanterns }, owns, OA.item, w, h, ground);
        var things = Object.keys(IN_ROW).filter(owns), total = n + things.length, best = null;
        for (var r = 1; r <= 4; r++) {
          // with nobody living here yet the trees fill the whole field; otherwise they leave its front to the residents
          var cols = Math.ceil(total / r), wide = cols + (r > 1 ? 0.5 : 0);
          var first = ground + h * (alone ? r === 1 ? 0.36 : 0.12 : r === 1 ? 0.1 : 0.04);
          var gap = r === 1 ? 0 : alone ? (h * 0.98 - first) / (r - 1) : Math.min(h * 0.2, h * 0.36 / (r - 1));
          var th = Math.min(first * 1.03, h * 0.74, w * 0.98 / wide * 1.08 / 0.8125, r > 1 ? gap / 0.42 : h);
          if (!best || th > best.th * 1.04) best = { r: r, cols: cols, th: th, first: first, gap: gap, step: Math.min(w * 0.98 / wide, th * 1.15) };
        }
        // what was bought stands in the front one of these rows, never behind a tree
        var behind = best.cols * (best.r - 1), front = shy.slice(behind), m = front.length + things.length;
        things.forEach(function (id, i) { front.splice(Math.round((i + 0.5) * m / things.length - 0.5), 0, { decor: id }); });
        var line = shy.slice(0, behind).concat(front);
        line.forEach(function (v, i) {
          var row = Math.floor(i / best.cols), col = i % best.cols, inRow = Math.min(best.cols, line.length - row * best.cols);
          var foot = best.first + best.gap * row, x = w / 2 - (col - (inRow - 1) / 2) * best.step;
          if (best.r > 1) x += (row % 2 ? -0.25 : 0.25) * best.step * (inRow === best.cols ? 1 : 0);
          x += (kit.wobble(i + 21) - 0.5) * best.step * 0.08;
          if (v.decor) {
            var s = best.th * IN_ROW[v.decor];
            html += '<div class="decor" style="left:' + (x - s / 2).toFixed(0) + 'px;top:' + (foot - s * 0.92).toFixed(0) + 'px;width:' + s.toFixed(0) + 'px;height:' + s.toFixed(0) + 'px;z-index:' + (3 + row) + '">' + OA.item(v.decor) + '</div>';
            return;
          }
          html += '<button type="button" class="pg tr" data-act="card" data-id="' + v.id + '" aria-label="חתול ביישן בעץ" style="left:' + (x - best.th * 0.40625).toFixed(0) + 'px;top:' + (foot - best.th * 0.975).toFixed(0) +
            'px;width:' + (best.th * 0.8125).toFixed(0) + 'px;height:' + best.th.toFixed(0) + 'px;z-index:' + (3 + row) + '">' + tree(v.id, 'peek', moodOf(v)) + '</button>';
        });
        ceiling = best.first + best.gap * (best.r - 1) - best.th * 0.36; // below the faces in the last row of trees
      }

      // the residents, and today's guest among them
      var folk = homes.slice();
      if (guest) folk.splice(Math.ceil(folk.length / 2), 0, { guest: true });
      var there = alone ? w * 0.3 : w; // a guest who comes before anybody lives here stands at the side
      html += '<div class="folk" style="width:' + there + 'px">' + kit.crowd(folk, there, h, ground + h * (Object.keys(DECOR).some(owns) ? 0.2 : 0.04), function (v) {
        return v.guest ? { act: 'data-act="guest" aria-label="פינגווין אורח"', small: true, art: guest.art }
          : { act: 'data-act="card" data-id="' + v.id + '" aria-label="חתול"', art: cat(v.id, v.stage, moodOf(v)) };
      }, alone ? h * 0.62 : ceiling) + '</div>';
      field.innerHTML = html;
    }

    function card(id) {
      var v = view(id), met = isMet(v), home = v.stage === 'resident';
      var wears = OE.SHOP.filter(function (it) { return it.kind === 'wear' && owns(it.id); });
      var line = !met ? 'מישהו מציץ מבין העלים. מי זה? כשפותרים תרגיל, הוא יורד מהעץ!'
        : v.waiting || v.due ? 'מחכה לעוד תרגיל ביחד.'
        : home ? 'כבר לא מתבייש בכלל. הפרדס הוא הבית!'
        : v.credits ? 'כבר פחות ביישן. עוד קצת, והוא עובר לגור בפרדס!'
        : 'עדיין ביישן. אם פותרים איתו לבד בשלושה ימים שונים, הוא עובר לגור בפרדס!';
      var paws = '', days = Math.min(3, v.credits);
      for (var i = 0; i < 3; i++) paws += '<span class="' + (i < days ? 'got' : '') + '">' + OA.paw(i < days ? '#ff9a2e' : '#cfd6ea') + '</span>';
      var last = v.last && { top: digits(v.last.a), bottom: digits(v.last.b), result: digits(v.last.sum) };
      var buttons = [{ label: 'סגירה', cls: '', value: null }];
      if (!met) buttons.unshift({ label: 'יוצאים לקטוף!', cls: 'rasp', value: 'off' });
      else if (!wears.length) buttons.unshift({ label: 'בגדים בחנות', cls: 'gold', icon: 'shop', value: 'shop' });
      kit.modal({
        html: '<div class="catcard"><div class="art">' + (met ? cat(id, v.stage, 'happy') : tree(id, 'hidden')) + '</div>' +
          (last ? '<div class="paper mini">' + printed(last) + solution(last.result) + (v.carry ? '<div class="one">' + inkSvg(PLAIN) + '</div>' : '') + '</div>' : '') + '</div>' +
          '<p>' + line + '</p>' +
          (met ? '<div class="paws" role="img" aria-label="' + (days ? 'פתרון לבד ב־' + days + ' מתוך 3 ימים' : 'עוד לא היה פתרון לבד') + '">' + paws + '</div>' : '') +
          (met && wears.length ? kit.dressRow(wears, OA.item) : ''),
        buttons: buttons,
        ready: function (m) {
          if (met) kit.bindDress(m, function () { return kit.orchard.wear[id]; }, function (item) {
            OE.dress(kit.orchard, id, item);
            draw();
            return cat(id, v.stage, 'happy');
          });
        }
      }).then(function (r) { if (r === 'shop') go('stall'); else if (r === 'off') go('harvest'); });
    }

    wire(node, {
      back: function () { tap(); go('world'); },
      shop: function () { tap(); go('stall'); },
      tale: function () { tap(); go('tale'); },
      off: function () { tap(); go('harvest'); },
      card: function (n) { tap(); card(n.getAttribute('data-id')); },
      guest: function () { kit.visit(guest); }
    });
    return { node: node, land: 'orchard', enter: draw, onResize: draw, back: function () { go('world'); } };
  };
  function digits(n) { return n < 10 ? [n, null] : [n % 10, Math.floor(n / 10)]; }
  function variantOf(factId) {
    var i = window.PenguinEngine.FACTS.map(function (f) { return f.id; }).indexOf(factId);
    return Math.max(0, i);
  }

  // ------------------------------------------------------------------ HARVEST, the round
  var SOIL = { face: ['#d79a5b', '#a86c3c', '#7a4a29'], lip: '#8cc466', under: '#6aa84f', edge: '#e9bd86' }; // the keypad shelf, in this land's colours
  var READ_AFTER = 450; // ms after the pen lifts
  var praise = 0; // the praises take turns, over rounds too

  screens.harvest = function () {
    var dead = false;
    var orchard = kit.orchard;
    var round = OE.startRound(orchard, { day: kit.today(), rng: Math.random });
    var total = OE.ROUND_LENGTH;
    var before = orchard.oranges;
    var paradeLog = [];

    var q = null;
    var mode = 'locked';  // locked | answer | needs (only the 1 is missing) | copy (over the pale digits) | wipe (a paw is at work)
    var typed = [];       // the child's digits, ones first
    var active = 0;       // the cell that takes the next digit
    var one = false;      // there is a 1 on top
    var picked = false;   // the 1 is selected
    var trace = [];       // what was written, in order: 0, 1 or 'one'
    var pale = false;     // digits to write over are shown
    var onesMissed = 0;
    var written = null;   // the strokes of the 1 that is on the page
    var refused = 0;      // marks in this exercise that could not be read as a 1
    var keepOne = true;   // false while a paw is about to wipe the 1
    var next = null;      // the waiting step of the flow
    var pal = null;       // id of the cat that sits by the page
    var L = {};

    var trailHtml = '';
    for (var i = 0; i < total; i++) trailHtml += '<i></i>';
    var prints = [[0.02, 0.62, -18], [0.09, 2.3, 14], [3.72, 0.5, 12], [3.86, 1.55, -14], [3.7, 2.55, 16], [3.88, 3.5, -8]].map(function (p) {
      return '<span style="left:calc(var(--sq)*' + p[0] + ');top:calc(var(--sq)*' + p[1] + ');transform:rotate(' + p[2] + 'deg)">' + OA.paw('#e8a15a') + '</span>';
    }).join('');

    var node = el('<section class="screen round harvest">' +
      '<div class="stage">' +
        '<div class="hud">' + iconBtn('home', 'exit', 'יציאה') + '<div class="trail" aria-hidden="true">' + trailHtml + '</div>' + purse() + '</div>' +
        '<div class="actors"><div class="parade ba-still"></div><div class="sled"><div class="in">' + hero('cart') + '</div></div></div>' +
        '<div class="bough" aria-hidden="true"></div>' +
        '<div class="pal" aria-hidden="true"></div>' +
        '<div class="note"><p></p><span class="tail"><svg viewBox="0 0 50 38" preserveAspectRatio="none"><path d="M4 0H48C40 10 22 26 6 37 9 24 8 12 4 0Z" fill="#fff"/></svg></span></div>' +
        '<div class="page"><i class="under a"></i><i class="under b"></i>' +
          '<div class="paper"><div class="prints" aria-hidden="true">' + prints + '</div>' +
            '<div class="sum"></div>' +
            '<button type="button" class="res" data-i="1" style="' + spot(1, ROWS.result) + '"><b></b></button>' +
            '<button type="button" class="res" data-i="0" style="' + spot(2, ROWS.result) + '"><b></b></button>' +
            '<div class="glow" style="' + spot(1, ROWS.carry) + '"></div>' +
            '<div class="pale one"></div><div class="one mine"></div>' +
          '</div>' +
          '<button type="button" class="place" style="' + spot(1, ROWS.carry) + '" aria-label="' + TEXT.place + '"></button>' +
          '<div class="zone"></div>' +
          '<div class="paw-box" aria-hidden="true"></div>' +
          '<canvas class="ink" aria-hidden="true"></canvas>' +
        '</div>' +
      '</div>' +
      '<div class="pad"><div class="ice"></div><div class="keys">' + kit.keysHtml() + '</div></div>' +
      '</section>');

    var stage = $('.stage', node), sled = $('.sled', node), page = $('.page', node), sheet = $('.paper', node), sum = $('.sum', node);
    var cells = [$('.res[data-i="0"]', node), $('.res[data-i="1"]', node)];
    var place = $('.place', node), zone = $('.zone', node), glow = $('.glow', node), oneEl = $('.one.mine', node), paleOne = $('.pale.one', node);
    var pawBox = $('.paw-box', node), note = $('.note', node), noteP = $('.note p', node), palEl = $('.pal', node);
    var pad = $('.pad', node), purseB = $('.purse b', node), trail = $$('.trail i', node);
    var canvas = $('.ink', node), pen = canvas.getContext('2d');
    var ride = kit.Ride(stage, {
      member: function (m) { return cat(m.id, m.stage, 'happy'); },
      sound: 'roll', dust: 'dust', rolling: 'oa-roll', dead: isDead
    });

    function isDead() { return dead; }
    function alive() { if (dead) throw kit.GONE; }
    function pause(ms) { return kit.sleep(ms).then(alive); }

    // ---- layout. The page comes first: as large as fits above the cart, in whole pixels so that its lines stay sharp
    function layout() {
      var w = stage.clientWidth, h = stage.clientHeight, size = kit.size, k = size.k, tall = size.portrait;
      var top = $('.hud', node).offsetTop + $('.hud', node).offsetHeight + (tall ? 6 : 10) * k;
      var base = stage.getBoundingClientRect().bottom - World.groundAt(0.735); // the wheels run in the lane
      var ph = h * (tall ? 0.165 : 0.215);
      var noteH = tall ? Math.max(60, 98 * k) : 0;
      var floor = h - base - ph * 1.14 - noteH;
      var sq = Math.max(26, Math.floor(Math.min((floor - top) / PAGE.h, w * (tall ? 0.6 : 0.52) / PAGE.w)));
      var pw = sq * PAGE.w, pageH = sq * PAGE.h;
      var px = tall ? Math.round((w - pw) * 0.5) : Math.round(w - pw - 20 * k);
      var py = Math.round(top + Math.max(0, floor - top - pageH) * 0.5);
      var palH = tall ? Math.min(sq * 1.5, (w - px - pw) * 1.15) : sq * 1.22, palW = palH * 0.8;
      var th = tall ? Math.min(ph * 2.3, px * 1.02 / 0.8125) : Math.min(ph * 1.95, (px - palW) * 1.02 / 0.8125), tw = th * 0.8125;
      var stopX = tall ? 0 : w * 0.012;

      L = { w: w, h: h, ph: ph, base: base, stopX: stopX, th: th, catX: stopX + tw / 2 - ph * 0.36 };
      L.sledX = L.catX + ph * 0.86;
      L.sledW = ph * 1.36;
      L.paradeX = L.sledX + L.sledW * 0.97;
      L.sq = sq;
      ride.place(L);

      var st = stage.style;
      st.setProperty('--sq', sq + 'px');
      st.setProperty('--th', th.toFixed(1) + 'px');
      page.style.left = px + 'px';
      page.style.top = py + 'px';
      palEl.style.cssText = 'left:' + (tall ? px + pw + (w - px - pw - palW) / 2 : px - palW - 2 * k).toFixed(1) + 'px;top:' + (py + pageH - palH * 0.95).toFixed(1) + 'px;height:' + palH.toFixed(1) + 'px;width:' + palW.toFixed(1) + 'px';
      if (tall) {
        var side = 12 * k;
        var nx = Math.max(side, tw * 0.94); // clear of the tree, so that whoever comes down is seen
        note.style.cssText = 'left:' + nx.toFixed(1) + 'px;right:' + side + 'px;top:' + (py + pageH + sq * 0.24).toFixed(1) + 'px;--tail:' + (px + pw + (w - px - pw) / 2 - nx - 24 * k).toFixed(0) + 'px';
      } else {
        note.style.cssText = 'left:' + (14 * k) + 'px;width:' + (px - 34 * k).toFixed(1) + 'px;bottom:' + (h - (py + pageH - palH * 0.95) + 16 * k).toFixed(1) + 'px;--tail:' + (px - palW * 0.62 - 34 * k).toFixed(0) + 'px';
      }
      drawBough(px, py + pageH, w, tall);
      sizeCanvas();
      $('.ice', pad).innerHTML = kit.shelf(size.portrait, SOIL);
    }

    // the branch that the page and the cat rest on; it grows from behind the keypad
    function drawBough(px, y, w, tall) {
      var sq = L.sq, t = sq * 0.17, x0 = tall ? px - sq * 0.5 : px - sq * 1.35, box = $('.bough', node);
      function leaf(x, dy, r, s, c) { return '<path d="M0 0C6 -14 24 -17 36 -6C27 7 10 9 0 0Z" fill="' + c + '" transform="translate(' + x + ' ' + (t * 1.2 + dy) + ') rotate(' + r + ') scale(' + (sq * s / 36) + ')"/>'; }
      var W = w - x0 + 30;
      box.style.cssText = 'left:' + x0 + 'px;top:' + (y - t * 0.55) + 'px;width:' + W + 'px;height:' + sq * 0.7 + 'px';
      box.innerHTML = '<svg width="' + W + '" height="' + sq * 0.7 + '">' +
        leaf(sq * 0.2, 0, 196, 0.36, '#2c7a4b') + leaf(sq * 0.12, 0, 150, 0.3, '#3e9a5c') +
        '<path d="M0 ' + t * 0.75 + 'C' + W * 0.2 + ' ' + t * 0.1 + ' ' + W * 0.5 + ' ' + t * 0.9 + ' ' + W + ' 0V' + t * 1.6 + 'C' + W * 0.6 + ' ' + t * 2 + ' ' + W * 0.2 + ' ' + t * 1.5 + ' 0 ' + t * 1.1 + 'Q-3 ' + t * 0.92 + ' 0 ' + t * 0.75 + 'Z" fill="#8a5a3b"/>' +
        '<path d="M' + sq * 0.2 + ' ' + t * 1.22 + 'C' + W * 0.25 + ' ' + t * 1.4 + ' ' + W * 0.6 + ' ' + t * 1.75 + ' ' + W + ' ' + t * 1.35 + 'V' + t * 1.6 + 'C' + W * 0.6 + ' ' + t * 2 + ' ' + W * 0.2 + ' ' + t * 1.5 + ' ' + sq * 0.2 + ' ' + t * 1.22 + 'Z" fill="#6f452b"/>' +
        leaf(W * 0.33, t * 0.2, 38, 0.38, '#3e9a5c') + leaf(W * 0.31, t * 0.2, 96, 0.32, '#2c7a4b') + leaf(sq * 0.5, t * 0.1, 58, 0.3, '#74c475') + '</svg>';
    }

    // ---- the page
    function draw() {
      var open = mode === 'answer' || mode === 'copy';
      cells.forEach(function (c, i) {
        var has = typed[i] != null, ghost = !has && pale && q;
        c.className = 'res' + (open && i === active && !picked ? ' on' : '') + (has ? ' has' : '') + (ghost ? ' ghost' : '') + (mode === 'needs' || mode === 'done' ? ' good' : '');
        $('b', c).textContent = has ? typed[i] : ghost ? q.result[i] : '';
        c.setAttribute('aria-label', TEXT.cells[i] + (has ? ', ' + typed[i] : ', ריקה'));
      });
      place.setAttribute('aria-pressed', one);
      oneEl.classList.toggle('sel', picked);
      paleOne.innerHTML = pale && q && q.carry && !one ? inkSvg(PLAIN) : '';
      if (one) glow.classList.remove('on');
    }
    function pop(node, big) { anim(node, [{ transform: 'scale(' + (big ? 0.6 : 0.8) + ')' }, { transform: 'scale(' + (big ? 1.18 : 1.08) + ')', offset: 0.6 }, { transform: 'none' }], big ? 300 : 130); }
    function shake(node) { anim(node, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7%)' }, { transform: 'translateX(7%)' }, { transform: 'translateX(-4%)' }, { transform: 'translateX(0)' }], 220); }
    function firstEmpty() { return typed[0] == null ? 0 : typed[1] == null ? 1 : -1; }
    function forget(x) { trace = trace.filter(function (t) { return t !== x; }); }

    function setOne(strokes, from) {
      one = true;
      written = strokes;
      picked = false;
      forget('one');
      trace.push('one');
      oneEl.innerHTML = inkSvg(strokes);
      if (from) {
        oneEl.style.transformOrigin = 'calc(var(--sq)*' + from.x.toFixed(3) + ') calc(var(--sq)*' + from.y.toFixed(3) + ')';
        anim(oneEl, [{ transform: 'translate(' + (from.dx * L.sq).toFixed(1) + 'px,' + (from.dy * L.sq).toFixed(1) + 'px) scale(' + from.scale.toFixed(3) + ')' }, { transform: 'none' }], 260, { easing: 'cubic-bezier(.3,0,.2,1)' });
      }
      draw();
      Snd.play('write');
      if (mode === 'needs') { mode = 'locked'; step(); }
      else if (mode === 'copy') copied();
    }
    function dropOne(quiet) {
      if (!one) return;
      one = false;
      written = null;
      picked = false;
      forget('one');
      oneEl.innerHTML = '';
      draw();
      if (!quiet) Snd.play('tap');
    }
    function mayWrite() { return mode === 'answer' || mode === 'needs' || mode === 'copy' || (mode === 'wipe' && keepOne); }

    // ---- what the cat by the page says. It has its own spot, so nothing ever moves to make room
    function tell(text, cls) {
      noteP.textContent = text;
      note.className = 'note on ' + (cls || '');
      anim(note, [{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(1.03)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 180);
      anim(palEl, [{ transform: 'none' }, { transform: 'translateY(-7%) scale(.97,1.04)', offset: 0.4 }, { transform: 'scale(1.03,.97)', offset: 0.75 }, { transform: 'none' }], 300);
      kit.say(text);
    }
    function hush() {
      if (!note.classList.contains('on')) return;
      note.className = 'note';
      anim(note, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.8)', opacity: 0 }], 120, { easing: 'ease-in' });
    }
    function fill(text, c) {
      return text.replace('{x}', c.x).replace('{y}', c.y).replace('{s}', c.sum).replace('{u}', c.sum % 10);
    }
    function wrongText(r) {
      var t = r.slip;
      if (r.show) return TEXT.show;
      if (t === 'forgot') return fill(one ? TEXT.forgotWritten : TEXT.forgot, r.ones);
      if (t === 'extra') return one ? fill(TEXT.extraWritten, r.ones) : TEXT.tens;
      if (t === 'ones') return fill(onesMissed < 2 ? TEXT.ones : r.ones.sum >= 10 ? TEXT.onesAgainCarry : TEXT.onesAgain, r.ones);
      return fill(TEXT[t] || TEXT.tens, r.ones);
    }

    // Who sits by the page: a cat we know. Not chosen by who is hiding now, because that would tell something
    function choosePal(not) {
      var known = views().filter(function (v) { return v.id !== not && isMet(v); }).sort(function (a, b) { return b.credits - a.credits; });
      var spare = OE.CATS.filter(function (c) { return c.id !== not; });
      pal = known.length ? known[0].id : spare[spare.length - 1].id;
      palEl.innerHTML = OA.cat({ variant: view(pal).variant, size: 'kitten', mood: 'idle', wear: orchard.wear[pal] || null, drink: false });
    }

    // ---- the tree at the stop. Every cat always brings the same sort of exercise, so whoever knows the cat would know
    // whether a 1 is needed. Until it is solved there are just two eyes in there, the same for all; who comes down is a surprise
    function stopTree(state) { return OA.tree({ look: q.index, state: state }); }
    function makeTree() { return el('<div class="stop tree"><div class="in">' + stopTree('secret') + '</div></div>'); }

    // ---- one exercise
    async function present(first) {
      typed = [null, null];
      trace = [];
      active = 0;
      pale = false;
      written = null;
      refused = 0;
      onesMissed = 0;
      mode = 'locked';
      dropOne(true);
      glow.classList.remove('on');
      sum.innerHTML = printed(q);
      sheet.classList.remove('gone');
      draw();
      anim(sheet, [{ opacity: 0, transform: 'translateY(-3%)' }, { opacity: 1, transform: 'none' }], 160);
      trail.forEach(function (n, i) { n.classList.toggle('now', i === q.index); });
      await kit.frame(); alive();
      mode = 'answer';
      draw();
      if (first) tell(TEXT.first);
      kit.say((first ? TEXT.first + ' ' : '') + q.a + ' ועוד ' + q.b);
    }

    function markTrail(grade) {
      var n = trail[q.index];
      if (!n) return;
      n.className = 'done';
      n.innerHTML = OA.fruit(grade === 'solo' ? 'gold' : 'orange');
      anim(n, [{ transform: 'scale(.2)' }, { transform: 'scale(1.5)', offset: 0.6 }, { transform: 'scale(1)' }], 320);
    }

    // ---- a paw reaches in and wipes. what: 'ones', 'tens', 'carry'
    async function wipe(what) {
      var below = what.filter(function (x) { return x !== 'carry'; }), v = view(pal).variant, rubbed = [];
      if (below.length) {
        var both = below.length > 1; // the middle of the ones is at 3, of the tens at 2
        await sweep(v, both ? 3.05 : 2.25, both ? 1.95 : 1.75, PAGE.y + ROWS.result + 0.5, false, function () {
          below.forEach(function (x) { rubbed.push(rub(cells[x === 'ones' ? 0 : 1].firstChild)); });
        });
        below.forEach(function (x) { var i = x === 'ones' ? 0 : 1; typed[i] = null; forget(i); });
        draw();
        rubbed.forEach(function (a) { if (a) a.cancel(); }); // the square is empty now; the next digit must be seen
      }
      if (what.indexOf('carry') >= 0 && one) {
        await sweep(v, 2.25, 1.75, PLACE.y + 0.5, true, function () { rub(oneEl.firstChild); });
        dropOne(true);
      }
    }
    function rub(n) { return anim(n, [{ opacity: 1, transform: 'none' }, { opacity: 0.5, transform: 'translateX(-6%) skewX(8deg)', offset: 0.5 }, { opacity: 0, transform: 'translateX(5%) skewX(-8deg)' }], 330, { fill: 'forwards', fade: true }); }
    async function sweep(v, x0, x1, y, above, rubbing) {
      // the drawing is 120x260 with the middle of the paw at 60,46
      var sq = L.sq, w = 1.55 * sq, u = w / 120, h = 260 * u;
      var arm = el('<div class="arm" style="width:' + w + 'px;height:' + h + 'px">' + OA.wiper(v) + '</div>');
      pawBox.appendChild(arm);
      arm.style.transformOrigin = 60 * u + 'px ' + 46 * u + 'px';
      function at(x, away) {
        var dy = away ? (above ? -1 : 1) * (above ? y + 0.6 : PAGE.h - y + 0.6) * sq : 0;
        return 'translate(' + (x * sq - 60 * u).toFixed(1) + 'px,' + (y * sq - 46 * u + dy).toFixed(1) + 'px) rotate(' + ((above ? 180 : 0) + (x - (x0 + x1) / 2) * 16).toFixed(1) + 'deg)';
      }
      arm.style.transform = at(x0, true);
      var a = anim(arm, [
        { transform: at(x0, true) }, { transform: at(x0), offset: 0.22 }, { transform: at(x1), offset: 0.38 }, { transform: at(x0), offset: 0.54 },
        { transform: at(x1), offset: 0.7 }, { transform: at(x1), offset: 0.76 }, { transform: at(x1, true) }
      ], 860, { easing: 'ease-in-out' });
      Snd.play('wipe');
      await pause(kit.calm() ? 160 : 260);
      rubbing();
      await pause(kit.calm() ? 340 : 420);
      setTimeout(function () { if (a) a.cancel(); arm.remove(); }, 200);
    }

    // ---- after the check key
    async function resolve(res) {
      if (res.status === 'wrong') {
        if (res.slip === 'ones') onesMissed++;
        mode = 'wipe';
        keepOne = res.wrong.indexOf('carry') < 0;
        draw();
        Snd.play('oops');
        tell(wrongText(res), 'miss');
        if ((res.slip === 'forgot' || res.slip === 'both' || res.slip === 'swapped') && !one && !res.show) glow.classList.add('on');
        await pause(240);
        await wipe(res.wrong);
        keepOne = true;
        pale = res.show;
        mode = res.show ? 'copy' : 'answer';
        picked = false;
        active = Math.max(0, firstEmpty());
        draw();
        if (res.show) copied(); // a 1 may have been written while the paw was at work
        return;
      }
      if (res.status === 'needsOne') {
        mode = 'needs';
        glow.classList.remove('on');
        Snd.play('correct');
        draw();
        cells.forEach(function (c) { pop(c.firstChild, true); });
        tell(TEXT.needsOne);
        await new Promise(function (ok) { next = ok; }); alive();
        next = null;
        check(true);
        return;
      }
      await solved(res);
    }
    function step() { if (next) next(); }

    function check(added) {
      mode = 'locked';
      var res = OE.check(orchard, round, { digits: typed.slice(), carry: one, day: kit.today() });
      if (!res) { mode = 'answer'; draw(); return; }
      if (res.status === 'solved') { kit.save(); res.added = added; }
      kit.run(resolve(res), isDead);
    }

    async function solved(res) {
      var solo = res.grade === 'solo';
      mode = 'done';
      pale = false;
      picked = false;
      glow.classList.remove('on');
      draw();
      cells.forEach(function (c) { pop(c.firstChild, true); });
      tell(res.extraOne ? TEXT.extraOne : res.added ? TEXT.oneAdded : solo ? TEXT.solo[praise++ % TEXT.solo.length] : TEXT.helped, 'good');
      Snd.play(solo ? 'golden' : 'correct');
      markTrail(res.grade);
      kit.countUp(purseB, orchard.oranges - res.oranges, orchard.oranges, 420);
      if (solo) setTimeout(function () { if (!dead) kit.burst(kit.centre(trail[q.index]), ['goldOrange'], 4, 46 * kit.size.k, 380); }, 90);

      // out of the basket and into the leaves
      var basket = kit.centre(sled, 0.81, 0.62), leaves = kit.centre(ride.stop, 0.5, 0.42);
      (solo ? ['orange', 'goldOrange'] : ['orange']).forEach(function (kind, i) {
        kit.fly(kind, basket, leaves, { ms: 380, delay: i * 70, lift: L.th * (0.42 + i * 0.12), s0: 0.6, s1: 0.55, spin: -200 });
      });
      await pause(360);

      // the leaves open, and there it is. If it is the one who sat by the page, somebody else takes the seat
      if (pal === res.catId) choosePal(pal);
      var kitty = el('<div class="stop kitty"><div class="in">' + cat(res.catId, res.stageBefore === 'resident' ? 'resident' : 'shy', 'happy') + '</div></div>');
      var x = L.catX, drop = L.th * 0.36;
      function at(x, up, s, r) { return 'translate3d(' + x.toFixed(1) + 'px,' + (-up).toFixed(1) + 'px,0) scale(' + s + ') rotate(' + r + 'deg)'; }
      kitty.style.transform = at(x, drop, 0.74, 0);
      $('.actors', stage).appendChild(kitty);
      $('.in', ride.stop).innerHTML = stopTree('empty');
      anim(kitty, [{ transform: at(x, drop * 0.9, 0.3, -8), opacity: 0 }, { transform: at(x, drop * 1.06, 0.8, 5), opacity: 1, offset: 0.55 }, { transform: at(x, drop, 0.74, 0), opacity: 1 }], 280);
      Snd.play('rustle');
      anim($('.in', ride.stop), [{ transform: 'rotate(0)' }, { transform: 'rotate(-2.5deg) scale(1.03,.98)' }, { transform: 'rotate(2deg)' }, { transform: 'rotate(-1deg)' }, { transform: 'none' }], 320);
      kit.burst(leaves, ['leaf', 'blossom', 'leaf'], 7, L.th * 0.42, 620);
      await pause(340);

      // down the trunk in three little slides
      kitty.style.transform = at(x, 0, 1, 0);
      anim(kitty, [
        { transform: at(x, drop, 0.74, 4), offset: 0 }, { transform: at(x, drop * 0.72, 0.8, -5), offset: 0.26, easing: 'ease-in' }, { transform: at(x, drop * 0.66, 0.82, 3), offset: 0.36 },
        { transform: at(x, drop * 0.34, 0.9, 4), offset: 0.62, easing: 'ease-in' }, { transform: at(x, drop * 0.28, 0.92, -3), offset: 0.72 }, { transform: at(x, 0, 1, 0) }
      ], 460, { easing: 'ease-in-out' });
      await pause(470);

      // a bite, a dance
      var mouth = kit.centre(kitty, 0.5, 0.52), inner = $('.in', kitty);
      kit.fly('orange', { x: mouth.x + L.ph * 0.3, y: mouth.y + L.ph * 0.1 }, mouth, { ms: 220, lift: L.ph * 0.12, s0: 0.55, s1: 0.2 });
      Snd.play('munch');
      anim(inner, [{ transform: 'none' }, { transform: 'scale(1.08,.9)', offset: 0.3 }, { transform: 'scale(.97,1.04)', offset: 0.5 }, { transform: 'scale(1.07,.92)', offset: 0.72 }, { transform: 'none' }], 260, { easing: 'ease-in-out' });
      await pause(250);
      kit.dance(inner, 300);
      Snd.play('mew');
      await pause(res.extraOne || res.added ? 700 : 280); // a moment more when there was something to read
      if (res.settled) {
        hush();
        await kit.party(node, {
          title: 'עובר לגור בפרדס!', rays: '#ffc23d', before: cat(res.catId, 'shy', 'happy'), after: cat(res.catId, 'resident', 'happy'),
          eq: mx(q.a + ' + ' + q.b + ' = ' + q.sum), said: 'עובר לגור בפרדס! ' + q.a + ' ועוד ' + q.b + ' הם ' + q.sum,
          sound: 'join', kinds: ['orange', 'blossom', 'goldOrange', 'leaf'], alive: alive
        });
        inner.innerHTML = cat(res.catId, 'resident', 'happy');
      }
      paradeLog.unshift({ id: res.catId, stage: res.stageAfter });
      ride.hop(kitty, { id: res.catId, stage: res.stageAfter }, 400, x);
      await pause(60);
      var left = ride.stop;
      ride.stop = null;
      await onward(left);
    }

    async function onward(left) {
      q = OE.nextQuestion(orchard, round, { day: kit.today(), rng: Math.random });
      var ms = 520;
      hush();
      turnPage();
      ride.travel(ms, left, q && makeTree);
      await pause(q ? ms - 40 : ms + 250);
      if (q) { await present(false); return; }
      var sumUp = OE.finishRound(orchard, round, { day: kit.today() });
      kit.save();
      go('feast', { summary: sumUp, parade: paradeLog, gained: orchard.oranges - before });
    }
    // the used sheet lifts off the pad; a clean one is already under it
    function turnPage() {
      var old = sheet.cloneNode(true);
      old.className = 'paper flying';
      page.insertBefore(old, pawBox);
      sheet.classList.add('gone');
      anim(old, [{ transform: 'none', opacity: 1 }, { transform: 'translate(16%,-30%) rotate(9deg)', opacity: 0 }], 320, { easing: 'ease-in' });
      setTimeout(function () { old.remove(); }, kit.calm() ? 0 : 310);
    }

    // ---- the keypad
    function press(k) {
      if (mode === 'needs') { if (k === 'erase') ink.cancel(); else again(); return; } // only the 1 is missing, and it is written, not typed
      if (mode !== 'answer' && mode !== 'copy') return;
      if (k === 'ok') { checkKey(); return; }
      if (k === 'erase') { erase(); return; }
      picked = false;
      if (mode === 'copy') {
        if (firstEmpty() < 0) { shake(paleOne); return; }
        if (Number(k) !== q.result[active]) { draw(); shake(cells[active]); return; }
      }
      typed[active] = Number(k);
      forget(active);
      trace.push(active);
      pop(cells[active].firstChild);
      if (typed[active + 1] === null) active++;
      else if (mode === 'copy' && firstEmpty() >= 0) active = firstEmpty();
      draw();
      if (mode === 'copy') copied();
    }
    function again() { anim(note, [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], 220); }
    function erase() {
      if (ink.cancel()) return; // what was only just drawn goes first
      if (picked) { dropOne(); return; }
      if (mode === 'copy') return; // what is there was copied right
      var what = typed[active] != null ? active : trace[trace.length - 1];
      if (what === undefined) return;
      if (what === 'one') { dropOne(); return; }
      typed[what] = null;
      forget(what);
      active = what;
      draw();
    }
    function checkKey() {
      var read = ink.finish(); // a 1 that was only just written counts
      if (read === 'other' || read === 'misplaced') return; // first the message about it
      if (mode !== 'answer' && mode !== 'copy') return; // copying was completed by that 1
      var e = firstEmpty();
      if (e >= 0) { active = e; picked = false; draw(); shake(cells[e]); return; }
      if (mode === 'copy') { shake(paleOne); return; }
      check();
    }
    // copying is over when nothing pale is left
    function copied() { if (mode === 'copy' && firstEmpty() < 0 && (one || !q.carry)) check(); }

    function touchCell(i) {
      if (mode === 'copy' ? typed[i] != null : mode !== 'answer') return;
      active = i;
      picked = false;
      tap();
      draw();
    }
    cells.forEach(function (c, i) {
      c.addEventListener('pointerdown', function (e) { e.preventDefault(); if (!ink.busy()) touchCell(i); }); // a hand resting there while writing changes nothing
      c.addEventListener('click', function (e) { if (e.detail === 0) touchCell(i); }); // switch devices and screen readers
    });

    // ---- the small 1, written by finger
    var ink = Ink();
    function Ink() {
      var strokes = [], cur = null, id = null, box = null, timer = 0, fading = null;
      var quiet = false; // drawn while the paw was wiping: the explanation on show must not be replaced

      function sizeUp() {
        var d = Math.min(window.devicePixelRatio || 1, 2.5), over = 0.5; // the canvas reaches half a square beyond the page
        var w = Math.round((PAGE.w + over * 2) * L.sq), h = Math.round((PAGE.h + over) * L.sq);
        canvas.style.cssText = 'left:' + -over * L.sq + 'px;top:' + -over * L.sq + 'px;width:' + w + 'px;height:' + h + 'px';
        canvas.width = Math.round(w * d);
        canvas.height = Math.round(h * d);
        pen.setTransform(d * L.sq, 0, 0, d * L.sq, over * L.sq * d, over * L.sq * d); // from here on one unit is one square
        pen.lineCap = pen.lineJoin = 'round';
        pen.strokeStyle = INK;
        box = null;
        strokes.concat(cur ? [cur] : []).forEach(function (s) { for (var i = 0; i < s.length; i++) line(s, i); });
      }
      function line(s, i) {
        pen.beginPath();
        if (!i) { pen.lineWidth = s[0].w; pen.moveTo(s[0].x, s[0].y); pen.lineTo(s[0].x + 0.001, s[0].y); pen.stroke(); return; }
        var p = piece(s, i);
        pen.lineWidth = p.w;
        pen.moveTo(p.from.x, p.from.y);
        pen.quadraticCurveTo(p.by.x, p.by.y, p.to.x, p.to.y);
        pen.lineTo(p.end.x, p.end.y); // right up to the finger; the next piece rounds it off
        pen.stroke();
      }
      function add(e) {
        var x = (e.clientX - box.left) / L.sq, y = (e.clientY - box.top) / L.sq, last = cur[cur.length - 1];
        var w = 0.098;
        if (last) {
          var d = Math.hypot(x - last.x, y - last.y);
          if (d < 0.012) return;
          // like a felt pen: a slow line is a little fuller than a fast one
          w = e.pointerType === 'pen' && e.pressure ? 0.06 + e.pressure * 0.07 : clamp(0.116 - 2.2 * d / Math.max(1, e.timeStamp - cur.t), 0.074, 0.112);
          w = last.w * 0.72 + w * 0.28;
        }
        cur.t = e.timeStamp;
        cur.push({ x: x, y: y, w: w });
        line(cur, cur.length - 1);
      }
      function clear() {
        if (fading) { fading.cancel(); fading = null; }
        pen.save();
        pen.setTransform(1, 0, 0, 1, 0, 0);
        pen.clearRect(0, 0, canvas.width, canvas.height);
        pen.restore();
      }
      function fade() {
        var a = fading = canvas.animate ? canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' }) : null;
        if (a) a.onfinish = function () { if (fading === a) clear(); };
        else clear();
      }

      function down(e) {
        if (e.button && e.pointerType === 'mouse') return;
        e.preventDefault();
        if (id !== null) {
          if (e.timeStamp - cur.t < 1500) return; // a second finger does not disturb the first
          up(); // the first one was lost on the way
        }
        if (!mayWrite()) return;
        clearTimeout(timer);
        if (fading) clear();
        if (strokes.length >= 3) read();
        box = page.getBoundingClientRect();
        id = e.pointerId;
        if (mode === 'wipe') quiet = true;
        cur = [];
        cur.t0 = e.timeStamp;
        try { zone.setPointerCapture(id); } catch (x) { /* fine without */ }
        add(e);
      }
      function move(e) {
        if (e.pointerId !== id) return;
        e.preventDefault();
        if (!box) box = page.getBoundingClientRect();
        var all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        if (all.length) all.forEach(add); else add(e);
      }
      function up(e) {
        if (e && e.pointerId !== id) return;
        if (e && e.type === 'pointerup') { if (!box) box = page.getBoundingClientRect(); add(e); }
        var s = cur;
        id = cur = null;
        clearTimeout(timer);
        if (e && e.type === 'pointercancel') { // the system took the finger away: that line does not count
          clear();
          strokes.forEach(function (t) { for (var i = 0; i < t.length; i++) line(t, i); });
        } else strokes.push(s);
        if (!strokes.length) return;
        var b = boundsOf(strokes), dot = strokes.length === 1 && s && Math.max(b.w, b.h) < 0.12 && e && e.timeStamp - s.t0 < 400;
        if (dot) read(); // a tap is answered at once
        else timer = setTimeout(read, strokes.length >= 3 ? 120 : READ_AFTER);
      }

      // what was written? -> 'one' | 'other' | 'misplaced' | 'none'
      function read() {
        clearTimeout(timer);
        if (dead || !strokes.length) return 'none';
        var got = strokes, b = boundsOf(got), hushed = quiet || mode === 'wipe';
        strokes = [];
        quiet = false;
        if (!mayWrite()) { fade(); return 'none'; }
        var kind = OE.readStroke(got, PLACE);
        if (one && written && Math.max(b.w, b.h) >= 0.12) {
          // a flag or a foot added in no hurry belongs to the 1 that is already there; a whole new 1 takes its place
          var both = written.concat(got);
          if (written !== PLAIN && OE.readStroke(both, PLACE) === 'one') { got = both; kind = 'one'; }
          else if (kind !== 'one' || b.h < boundsOf(written).h * 0.6) { fade(); return 'none'; }
        } else if (kind === 'other' && (mode === 'needs' || mode === 'copy') && ++refused >= 3) {
          clear(); // no dead end: after three honest tries the cat accepts it
          setOne(PLAIN);
          return 'one';
        }
        if (kind === 'one') {
          var fit = settle(got);
          clear();
          setOne(fit.strokes, fit.from);
          return kind;
        }
        if (kind === 'none') {
          clear();
          // a tap on the 1 selects it, so that it can be erased
          var on = one && mode === 'answer' && Math.abs(b.cx - PLACE.x - 0.5) < 0.62 && Math.abs(b.cy - PLACE.y - 0.5) < 0.62;
          if (on) { picked = !picked; tap(); draw(); }
          else if (picked) { picked = false; draw(); }
          return kind;
        }
        fade();
        if (!hushed) tell(kind === 'other' ? TEXT.strokeOther : TEXT.strokeMisplaced, 'miss');
        return kind;
      }

      zone.addEventListener('pointerdown', down);
      zone.addEventListener('pointermove', move);
      zone.addEventListener('pointerup', up);
      zone.addEventListener('pointercancel', up);
      return {
        resize: sizeUp,
        finish: function () { if (cur) up(); return read(); },
        busy: function () { return id !== null; },
        cancel: function () {
          if (!cur && !strokes.length) return false;
          clearTimeout(timer);
          strokes = [];
          cur = id = null;
          quiet = false;
          clear();
          return true;
        },
        stop: function () { clearTimeout(timer); }
      };
    }
    function sizeCanvas() { ink.resize(); }

    // keyboard and switch path: a plain 1, and away again
    function togglePlain() {
      if (!mayWrite()) return;
      if (!one) setOne(PLAIN);
      else if (mode === 'answer') dropOne();
    }
    place.addEventListener('click', function (e) { if (e.detail === 0) togglePlain(); });

    var padKey = kit.keypad(pad, { press: press, locked: function () { return mode !== 'answer' && mode !== 'copy' && mode !== 'needs'; } });
    wire(node, { exit: function () { kit.askExit(isDead); } });

    return {
      node: node,
      land: 'orchard',
      enter: function () {
        q = OE.nextQuestion(orchard, round, { day: kit.today(), rng: Math.random });
        if (!q) { go('grove'); return; }
        sheet.classList.add('gone');
        layout();
        World.measure();
        choosePal();
        ride.wait(makeTree());
        ride.arrive(800);
        anim(page, [{ transform: 'translateY(-14%) rotate(-2deg)', opacity: 0 }, { transform: 'translateY(1.5%) rotate(.6deg)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], 480, { delay: 260, fill: 'backwards' });
        anim(palEl, [{ transform: 'translateY(-60%)', opacity: 0 }, { transform: 'translateY(4%) scale(1.06,.94)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 420, { delay: 420, fill: 'backwards' });
        kit.run(pause(820).then(function () { return present(true); }), isDead);
      },
      leave: function () { dead = true; ink.stop(); if (next) next(); },
      back: function () { kit.askExit(isDead); },
      onResize: layout,
      onKey: function (e) {
        var here = document.activeElement;
        if ((e.key === 'Enter' || e.key === ' ') && here && here.closest && here.closest('.page')) return; // the focused square answers for itself
        if (e.key === 'ArrowUp') { e.preventDefault(); if (!e.repeat) togglePlain(); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); touchCell(e.key === 'ArrowRight' ? 0 : 1); }
        else padKey(e);
      },
      peek: function () { return { q: q, mode: mode, typed: typed.slice(), active: active, one: one, picked: picked, pale: pale, parade: ride.parade.length, note: note.classList.contains('on') ? noteP.textContent : '', glow: glow.classList.contains('on'), round: round }; }
    };
  };

  // ------------------------------------------------------------------ FEAST, the end of a round
  screens.feast = function (p) {
    var s = p.summary || { total: OE.ROUND_LENGTH, solo: 0, oranges: 0, bonus: 0, met: [], settled: [] };
    var parade = p.parade || [], gained = p.gained != null ? p.gained : s.oranges + s.bonus, size = kit.size;
    var news = s.settled.map(function (id) { return { id: id, stage: 'resident', text: 'עבר לגור בפרדס!' }; })
      .concat(s.met.filter(function (id) { return s.settled.indexOf(id) < 0; }).map(function (id) { return { id: id, stage: 'shy', text: 'ירד מהעץ!' }; }));
    var name = kit.heroName();
    var node = el('<section class="screen end feast">' +
      '<h1>' + (news.length ? 'יש חברים חדשים!' : 'איזה קטיף' + (name ? ', ' + kit.esc(name) : '') + '!') + '</h1>' +
      '<div class="haul"><span class="chip">' + OA.fruit('orange') + '<b class="n">' + gained + '</b> תפוזים בסל</span>' +
        (s.solo ? '<span class="chip">' + OA.fruit('gold') + (s.solo === 1 ? 'תרגיל <b>אחד</b> לגמרי לבד' : '<b>' + s.solo + '</b> תרגילים לגמרי לבד') + '</span>' : '') + '</div>' +
      (news.length ? '<div class="news' + (news.length > 3 ? ' lots' : '') + '" style="--fit:' + (size.portrait ? 0.84 : clamp(3.7 / news.length, 0.55, 1)).toFixed(2) + '">' + news.map(function (n) {
        var last = view(n.id).last;
        return '<div class="newbie">' + cat(n.id, n.stage, 'happy') + '<div><small>' + n.text + '</small>' + (last ? mx(last.a + ' + ' + last.b + ' = ' + last.sum) : '') + '</div></div>';
      }).join('') + '</div>' : '') +
      '<div class="march ba-calm"></div>' +
      '<div class="acts">' + btn('עוד סיבוב', 'rasp big', null, 'data-act="again"') + btn('לפרדס', '', 'orchard', 'data-act="grove"') + iconBtn('home', 'home', 'הביתה') + '</div>' +
      '</section>');
    var march = $('.march', node);

    function drawMarch(first) {
      var w = kit.size.w, h = march.clientHeight || kit.size.h * 0.3;
      var bar = Math.min(h * 0.98, w * 0.3), barW = bar * 320 / 260;
      var bh = Math.min(h * 0.86, w * 0.27), bw = bh * 200 / 260;
      var ph = Math.min(h * 0.66, w * 0.19), pw = ph * 0.8;
      var x0 = w * 0.01 + barW * 0.86 + bw * 0.86;
      var gap = parade.length > 1 ? Math.min(pw * 0.86, (w * 0.985 - x0 - pw) / (parade.length - 1)) : 0;
      var html = '<div class="bar" style="left:' + (w * 0.01).toFixed(0) + 'px;height:' + bar.toFixed(0) + 'px;z-index:55">' + OA.stand() + '</div>' +
        '<div class="b" style="left:' + (w * 0.01 + barW * 0.86).toFixed(0) + 'px;height:' + bh.toFixed(0) + 'px;z-index:60">' + hero('cheer') + '</div>';
      parade.forEach(function (m, i) {
        var row = i % 2;
        html += '<div class="m" style="left:' + (x0 + i * gap).toFixed(0) + 'px;height:' + (ph * (row ? 0.88 : 1)).toFixed(0) + 'px;bottom:' + (row ? ph * 0.24 : 0).toFixed(0) +
          'px;z-index:' + (50 - row * 25 - i) + '">' + cat(m.id, m.stage, 'happy', true) + '</div>';
      });
      march.innerHTML = html;
      if (first) {
        $$('.m', march).forEach(function (n, i) {
          anim(n, [{ transform: 'translateX(' + w * 0.6 + 'px)', opacity: 0 }, { transform: 'translateX(0) translateY(-14%)', opacity: 1, offset: 0.8 }, { transform: 'none', opacity: 1 }], 520, { delay: 100 + i * 70, fill: 'backwards' });
        });
      }
    }
    wire(node, {
      again: function () { tap(); go('harvest'); },
      grove: function () { tap(); go('grove'); },
      home: function () { tap(); go('home'); }
    });
    return {
      node: node,
      land: 'orchard',
      sky: 'dusk',
      enter: function () {
        drawMarch(true);
        Snd.play('finish');
        kit.countUp($('.haul .n', node), 0, gained, 700);
      },
      back: function () { go('grove'); },
      onResize: function () { drawMarch(false); }
    };
  };

  // ------------------------------------------------------------------ STALL, the shop
  screens.stall = function () {
    return kit.shop({
      title: 'הדוכן', items: OE.SHOP, groups: [['wear', 'לחתולים'], ['decor', 'לפרדס']], art: OA.item, fruit: OA.fruit('orange'), purse: purse,
      owns: owns, money: function () { return kit.orchard.oranges; }, one: 'תפוז', many: 'תפוזים',
      buy: function (id) { return OE.buy(kit.orchard, id); },
      note: { wear: 'נוגעים בחתול בפרדס כדי להלביש.', decor: 'זה כבר עומד בפרדס.' },
      back: 'grove', backLabel: 'לפרדס', backIcon: 'orchard', earn: 'harvest', kinds: ['orange', 'blossom', 'goldOrange'], land: 'orchard'
    });
  };

  // ------------------------------------------------------------------ for parents
  var KINDS = {
    plain: { name: 'בלי 1 למעלה', a: 23, b: 45 },
    carry: { name: 'עם 1 למעלה', a: 47, b: 38 },
    zero: { name: 'היחידות יוצאות 10 בדיוק', a: 46, b: 34 },
    short: { name: 'מספר גדול ועוד ספרה אחת', a: 58, b: 7 }
  };
  var SLIPS = {
    both: 'מקלידים למטה את כל הסכום של היחידות. למשל ב־{47 + 38} סכום היחידות הוא 15, וגם ה־1 וגם ה־5 נכתבים למטה, במקום 5 למטה ו־1 למעלה.',
    mirrored: 'הספרות של התוצאה מתחלפות. למשל ב־{47 + 38} נכתב {58} במקום {85}.',
    swapped: 'כותבים למטה את ה־1 במקום את ספרת היחידות. למשל ב־{47 + 38} סכום היחידות הוא 15, ולמטה נכתב 1 במקום 5.',
    ones: 'טעות בחיבור של היחידות עצמן. למשל ב־{47 + 38}, כש־7 ועוד 8 יוצא 14 או 16.',
    forgot: 'היחידות נכונות, אבל שוכחים להוסיף לעשרות את ה־1 הקטן. למשל ב־{47 + 38} יוצא {75} במקום {85}.',
    extra: 'מוסיפים 1 לעשרות גם כשלא צריך. למשל ב־{23 + 45} יוצא {78} במקום {68}.',
    tens: 'היחידות נכונות, והטעות היא בחיבור של העשרות. למשל ב־{23 + 45} יוצא {58} במקום {68}.'
  };
  function ltr(text) { return text.replace(/\{([^}]+)\}/g, function (all, x) { return mx(x); }); }

  function parentPage() {
    var o = kit.orchard, ins = OE.insight(o), p = OE.progress(o, kit.today()), node = null;
    var down = p.shy + p.residents;
    var level = function (k) {
      if (!k.asked) return ['', 'עוד לא הופיע'];
      if (k.asked < 3) return ['s1', 'רק התחלנו'];
      var part = k.solo / k.asked;
      return part >= 0.8 ? ['s3', 'הולך טוב לבד'] : part >= 0.5 ? ['s2', 'בדרך לשם'] : ['s1', 'עוד צריך תרגול'];
    };
    var rows = ins.kinds.map(function (k) {
      var info = KINDS[k.key], lv = level(k), solo = k.asked ? k.solo / k.asked * 100 : 0;
      return '<div class="kind"><div class="kd"><b>' + info.name + '</b><span class="ex">' + mx(info.a + ' + ' + info.b) + '</span></div>' +
        '<div class="bar" aria-hidden="true"><i style="width:' + solo.toFixed(0) + '%"></i></div>' +
        '<div class="kd sm"><span>' + (k.asked ? k.solo + ' מתוך ' + k.asked + ' נפתרו לבד' + (k.reminded ? ', ' + many(k.reminded, 'אחד עם תזכורת קטנה', '# עם תזכורת קטנה') : '') : 'עוד לא היו תרגילים כאלה') + '</span>' +
        '<span class="lv ' + lv[0] + '">' + lv[1] + '</span></div></div>';
    }).join('');
    var slip = ins.slips[0];
    var weeks = kit.fortnight({
      history: o.history, part: 'solo', least: 6,
      line: function (x) { return many(x.asked, 'תרגיל אחד', '# תרגילים') + ', ' + (x.solo ? many(x.solo, 'אחד מהם', '# מהם') + ' בלי שום עזרה.' : 'עם קצת עזרה.'); }
    });

    var html = '<div class="cols"><div class="col">' +
      '<div class="card"><h2>מה הולך טוב לבד</h2>' +
        '<p class="lead">' + (ins.asked ? (ins.asked === 1 ? 'התרגיל הראשון כבר נפתר.' : 'מתוך ' + ins.asked + ' התרגילים האחרונים, ' + many(ins.solo, 'אחד נפתר', '# נפתרו') + ' בלי שום עזרה.') : 'עוד לא התחלנו. אחרי הקטיף הראשון יופיע כאן מה כבר הולך טוב ומה עוד צריך תרגול.') + '</p>' +
        '<div class="kinds">' + rows + '</div>' +
        '<p class="muted">"לבד" זה כשכל הספרות נכונות כבר בבדיקה הראשונה, וה־1 הקטן כתוב רק כשצריך אותו.</p>' +
        (down ? '<p class="muted">' + many(down, 'חתול אחד כבר ירד מהעץ', '# חתולים כבר ירדו מהעץ') + ' מתוך ' + OE.CATS.length + (p.residents ? ', ו־' + many(p.residents, 'אחד מהם גר בפרדס', '# מהם גרים בפרדס') + '. חתול עובר לגור בפרדס אחרי שלושה ימים שונים של פתרון לבד.' : '.') + '</p>' : '') + '</div>' +
      '<div class="card"><h2>הטעות הנפוצה</h2>' + (slip && slip.count > 1 ? '<p>' + ltr(SLIPS[slip.slip]) + '</p><p class="muted">זה קרה ב־' + slip.count + ' מתוך ' + ins.asked + ' התרגילים האחרונים. במשחק מופיע הסבר קצר מיד אחרי הטעות.</p>'
        : '<p>' + (ins.asked ? 'אין כרגע טעות שחוזרת על עצמה.' : 'אחרי כמה תרגילים יופיע כאן אם יש טעות שחוזרת על עצמה.') + '</p>') + '</div>' +
      (ins.ones.asked >= 12 && ins.ones.missed >= ins.ones.asked / 4 ? '<div class="card tip-card"><h2>כדאי לחזק חיבור עד 20</h2><p>בחלק מהתרגילים הטעות הייתה כבר בחיבור של היחידות, למשל 7 ועוד 8. כשהתרגילים הקטנים יושבים טוב בזיכרון, כל החיבור הארוך נעשה קל יותר. אפשר לשאול כמה מהם בעל פה, דקה או שתיים ביום, בלי לחץ.</p></div>' : '') +
      '<div class="card"><h2>איך זה עובד</h2>' +
        '<p>זה דף מחברת, כמו בכיתה: כותבים ספרה בכל משבצת, ואת ה־1 הקטן כותבים עם האצבע מעל העשרות. המשחק לא מלמד שיטה. איך פותרים, זה מה שלומדים בבית הספר.</p>' +
        '<p>המשחק אף פעם לא מגלה מראש אם צריך 1 למעלה. ההחלטה הזאת היא חלק מהתרגיל, ולכן התרגילים תמיד מעורבבים.</p>' +
        '<p>אין כאן שעון, ומהירות לא נמדדת. אחרי טעות מופיע הסבר קצר ומנסים שוב. אחרי שלוש טעויות באותו תרגיל התשובה מופיעה בספרות בהירות, וכותבים עליהן. כל תרגיל נגמר בהצלחה.</p>' +
        '<p>תרגיל שנפתר עם עזרה חוזר בקרוב במספרים אחרים, ותרגיל שכבר הולך טוב חוזר אחרי כמה ימים. דבר שנאסף לא נלקח.</p></div>' +
      '</div><div class="col">' +
      '<div class="card"><h2>תרגילים עם 1 קטן למעלה</h2><p>בכל סיבוב יש תרגילים שצריך בהם לכתוב 1 קטן מעל העשרות, וגם תרגילים שלא. אם הנושא עוד לא נלמד בכיתה, אפשר לתרגל בינתיים בלעדיו.</p>' +
        '<button type="button" class="switch" role="switch" data-act="carries"><span class="sw"></span><b></b></button></div>' +
      '<div class="card"><h2>התרגול בשבועיים האחרונים</h2>' + weeks.html +
        '<div class="legend inline"><div><span class="key-dot s3"></span>נפתרו לבד</div><div><span class="key-dot s1"></span>נפתרו עם עזרה</div></div>' +
        '<div class="cell-info day-info" style="margin-top:12px">' + weeks.today + '</div>' +
        '<p class="muted" style="margin-top:10px">' + (weeks.practised ? 'היה תרגול ב־' + weeks.practised + ' מתוך 14 הימים האחרונים. ' : '') + 'סיבוב אחד הוא ' + OE.ROUND_LENGTH + ' תרגילים. סיבוב אחד או שניים ביום מספיקים בהחלט.</p></div>' +
      kit.sharedCards() + '</div></div>';

    function sync() {
      var on = kit.orchard.carries !== false, b = $('.switch', node);
      b.setAttribute('aria-checked', on);
      $('b', b).textContent = on ? 'מופיעים' : 'עוד לא למדו בכיתה';
    }
    return {
      html: html,
      acts: {
        day: function (x) {
          kit.select(node, '.days button', x);
          $('.day-info', node).textContent = weeks.line(Number(x.getAttribute('data-i')));
        },
        carries: function () { kit.orchard.carries = kit.orchard.carries === false; kit.save(); sync(); }
      },
      ready: function (n) { node = n; sync(); }
    };
  }

  // ------------------------------------------------------------------ what the snow land shows of the orchard
  function lastMet() {
    var turn = function (id) { return (kit.orchard.cats[id] && kit.orchard.cats[id].turn) || 0; };
    return views().filter(isMet).sort(function (a, b) { return turn(b.id) - turn(a.id); });
  }
  return {
    parentPage: parentPage,
    // one of the three friends at home, once a cat was met
    friend: function () {
      var met = lastMet();
      return met.length ? cat(met[0].id, met[0].stage, 'happy') : null;
    },
    // every third day a kitten in a scarf comes to see the penguins
    guest: function () {
      var met = lastMet(), day = kit.today();
      if (day % 3 !== 1 || !met.length) return null;
      var v = met[Math.floor(day / 3) % met.length];
      return { art: OA.cat({ variant: v.variant, size: 'kitten', mood: 'idle', wear: 'scarf', drink: false }), says: 'באתי לבקר! איזה קור נעים.', sound: 'mew' };
    }
  };
};
