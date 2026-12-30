/* פרדס החתולים: the screens of the second land, column addition. docs/ORCHARD.md is the contract.
   app.js calls OrchardScreens(kit) once and hands over its tools; what the engine and the drawings do is in
   orchard-engine.js and orchard-art.js. Two rules shape everything here:
     - nothing on the screen may hint, before a mistake, whether a small 1 is needed or where,
     - the small 1 is written by finger, and the child's own handwriting stays on the page.
   Exercises have two columns or three (docs/ORCHARD-BIG.md). Columns are counted from the ones: 0 ones, 1 tens, 2 hundreds.
   A small 1 is called a mark: mark 0 stands above the tens, mark 1 above the hundreds. */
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
    showTens: 'היחידות כבר במקום. עכשיו מחברים את העשרות: {l}.',
    showTensOne: 'היחידות כבר במקום. מסתכלים על העשרות: באיזה מספר יש עשרות?',
    places: ['מקום ל־1 קטן, מעל העשרות', 'מקום ל־1 קטן, מעל המאות'],
    cells: ['ספרת היחידות', 'ספרת העשרות', 'ספרת המאות']
  };
  // The same for exercises with hundreds, where a 1 may belong in two places. What is not here is said as above.
  // {p} is where a 1 belongs, {c} the column it is added to, {l} the digits to add.
  var BIG = {
    p: ['העשרות', 'המאות'], c: ['', 'עשרות', 'מאות'],
    needsOne: 'נכון! חסר רק ה־1 הקטן מעל {p}.',
    needsBoth: 'נכון! חסרים רק שני ה־1 הקטנים למעלה.',
    extraOne: 'נכון! הפעם לא היה צריך 1 מעל {p}.',
    strokeMisplaced: 'למעלה כותבים רק מעל העשרות ומעל המאות.',
    forgot: 'כמעט! {l} הם {s}. ה־{u} כבר במקום, ואת ה־1 כותבים מעל {p}.',
    forgotWritten: 'כמעט! מוסיפים ל{c} גם את ה־1 הקטן שלמעלה.',
    both: 'כמעט! בכל משבצת כותבים ספרה אחת. {x} ועוד {y} הם {s}: את ה־{u} כותבים למטה, ואת ה־1 מעל העשרות.',
    swapped: 'כמעט! {x} ועוד {y} הם {s}. את ה־{u} כותבים למטה, ואת ה־1 מעל העשרות.',
    fullTens: 'כמעט! כשבעשרות יוצא 10 או יותר, כותבים למטה את הספרה הימנית, ואת ה־1 מעל המאות.',
    mirrored: 'כמעט! הספרות התחלפו: היחידות בצד ימין, אחר כך העשרות, והמאות בצד שמאל.',
    onesAgainCarry: '{x} ועוד {y} הם {s}. את ה־{u} כותבים למטה, ואת ה־1 מעל העשרות.',
    extraWritten: 'כמעט! {x} ועוד {y} הם {s}, אז לא צריך 1 מעל העשרות.',
    extraHundreds: 'כמעט! העשרות לא הגיעו ל־10, אז לא צריך 1 מעל המאות.',
    hundreds: 'כמעט! היחידות והעשרות נכונות. מחברים שוב את המאות.',
    showHundreds: 'היחידות והעשרות כבר במקום. עכשיו מחברים את המאות: {l}.',
    showHundredsOne: 'היחידות והעשרות כבר במקום. מסתכלים על המאות: באיזה מספר יש מאות?'
  };
  var WORDS = { 2: TEXT, 3: Object.assign({}, TEXT, BIG) };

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
  function views() { return OE.activeCats(kit.orchard).map(function (c) { return view(c.id); }); } // the cats of the hundreds only once they have come
  function isMet(v) { return v.stage !== 'hidden'; }
  // is this cat's sort of exercise being played now? If the parent has put it off, the cat does not long for a visit
  function canCome(v) { return (kit.orchard.carries !== false || !v.carry) && (v.size === 2 || OE.bigIsOpen(kit.orchard)); }
  function longs(v) { return isMet(v) && (v.waiting || v.due) && canCome(v); }
  function moodOf(v) { return longs(v) ? 'miss' : 'idle'; }
  // a cat grows up when it stops being shy and moves in
  function cat(id, stage, mood, drink) {
    return OA.cat({ variant: view(id).variant, size: stage === 'resident' ? 'grown' : 'kitten', mood: mood || 'idle', wear: kit.orchard.wear[id] || null, drink: !!drink });
  }
  function tree(id, state, mood) { return OA.tree({ variant: view(id).variant, state: state, mood: mood || 'idle', wear: kit.orchard.wear[id] || null }); }
  function owns(id) { return kit.orchard.owned.indexOf(id) >= 0; }
  function purse() { return '<div class="purse" aria-label="התפוזים שנאספו">' + OA.fruit('orange') + '<b>' + kit.orchard.oranges + '</b></div>'; }
  function hero(pose) { return kit.hero(pose, 'summer'); }
  function many(n, one, more) { return n === 1 ? one : more.replace('#', n); }
  function digits(n) { return String(n).split('').reverse().map(Number); }
  // where the small 1s stand in a + b, for pictures of solved exercises
  function marksOf(a, b) {
    var x = digits(a), y = digits(b), n = digits(a + b).length, marks = [], one = 0;
    for (var i = 0; i < n - 1; i++) { one = (x[i] || 0) + (y[i] || 0) + one > 9 ? 1 : 0; marks.push(!!one); }
    return marks;
  }

  // ------------------------------------------------------------------ the squared page
  // All positions are in squares of the page: x runs from the left edge, y from the top one. A page has a column for the +
  // and one for every digit of the result; x, y: where its first whole square begins.
  var PAGES = { 2: { n: 2, w: 4.5, h: 4.5, x: 0.5, y: 0.2 }, 3: { n: 3, w: 5.05, h: 4.5, x: 0.25, y: 0.2 } }; // the same in .paper.big
  var ROWS = { carry: 0, top: 1, bottom: 2, result: 3 };
  function pageFor(q) { return PAGES[q.result.length]; }
  function colOf(i, page) { return page.n - i; } // digits are listed ones first; column 0 holds the +
  function spot(page, col, row) { return 'left:calc(var(--sq)*' + (page.x + col) + ');top:calc(var(--sq)*' + (page.y + row) + ')'; }
  // the places for a small 1, the same in every exercise of this size
  function placesOf(page) {
    var list = [];
    for (var m = 0; m < page.n - 1; m++) list.push({ x: page.x + colOf(m + 1, page), y: page.y + ROWS.carry, w: 1, h: 1 });
    return list;
  }

  // the printed part of an exercise: two numbers, the +, and the line under them
  function printed(q) {
    var page = pageFor(q);
    function row(list, at) {
      return list.map(function (d, i) { return d == null ? '' : '<span class="dg" style="' + spot(page, colOf(i, page), at) + '">' + d + '</span>'; }).join('');
    }
    return row(q.top, ROWS.top) + row(q.bottom, ROWS.bottom) +
      '<span class="dg plus" style="' + spot(page, 0, ROWS.bottom) + '">+</span>' +
      '<i class="rule" style="' + spot(page, 0, ROWS.result) + ';width:calc(var(--sq)*' + (page.n + 1) + ')"></i>';
  }
  // a small picture of an exercise, for the cards and the tale. solved: with the result and the 1s
  function mini(a, b, solved) {
    var q = { top: digits(a), bottom: digits(b), result: digits(a + b) }, page = pageFor(q), marks = marksOf(a, b), ink = [];
    if (solved) placesOf(page).forEach(function (p, m) { if (marks[m]) ink = ink.concat(plainOne(p)); });
    return '<div class="paper mini' + (page.n > 2 ? ' big' : '') + '">' + printed(q) + (solved ? q.result.map(function (d, i) {
      return '<span class="dg mine" style="' + spot(page, colOf(i, page), ROWS.result) + '">' + d + '</span>';
    }).join('') + (ink.length ? '<div class="one">' + inkSvg(ink, page) + '</div>' : '') : '') + '</div>';
  }

  // ---- ink
  // A stroke is a list of {x, y, w}: the pen's place and its width there, in squares, so ink survives any change of size.
  var INK = '#3f51b5';
  function middle(p, q) { return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; }
  // the curve between two neighbouring points of a stroke: from the middle before point i-1 to the middle after it
  function piece(s, i) {
    return { from: i === 1 ? s[0] : middle(s[i - 2], s[i - 1]), by: s[i - 1], to: middle(s[i - 1], s[i]), end: s[i], w: (s[i - 1].w + s[i].w) / 2 };
  }
  function inkSvg(strokes, page) {
    var body = strokes.map(function (s) {
      if (s.length === 1) return '<path d="M' + s[0].x + ' ' + s[0].y + 'h.001" stroke-width="' + s[0].w + '"/>';
      var out = '';
      for (var i = 1; i < s.length; i++) {
        var p = piece(s, i), f = function (q) { return q.x.toFixed(3) + ' ' + q.y.toFixed(3); };
        out += '<path d="M' + f(p.from) + 'Q' + f(p.by) + ' ' + f(p.to) + (i === s.length - 1 ? 'L' + f(p.end) : '') + '" stroke-width="' + p.w.toFixed(3) + '"/>';
      }
      return out;
    }).join('');
    return '<svg viewBox="0 0 ' + page.w + ' ' + page.h + '" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + body + '</g></svg>';
  }
  function boundsOf(strokes) {
    var x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    strokes.forEach(function (s) { s.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }); });
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }
  // Ease a handwritten 1 into its place: only as much as needed, so it still looks like the child's own.
  function settle(strokes, place) {
    var b = boundsOf(strokes), mid = { x: place.x + 0.5, y: place.y + 0.52 };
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
  // a plain 1, for the keyboard, for writing over, and on the cards
  function plainOne(place) {
    return [[[-0.13, -0.17], [-0.05, -0.23], [0.03, -0.31], [0.035, -0.2], [0.03, 0], [0.03, 0.17], [0.03, 0.31]].map(function (p) {
      return { x: place.x + 0.5 + p[0], y: place.y + 0.52 + p[1], w: 0.09 };
    })];
  }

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
    var pages = [
      { title: 'הגענו לפרדס!', art: '<div class="c">' + hero('cart') + '</div>' + hiding(2, 'peek') + hiding(6, 'hidden'),
        text: 'המזחלת יצאה מהשלג והגיעה לארץ חמה, לפרדס מלא תפוזים. המון חתולים גרים כאן.' },
      { title: 'יש רק בעיה אחת', art: kitty(9, 'idle') + '<div class="smudge">' + mini(47, 38) + '<span class="pw a">' + OA.paw('#e06f12') + '</span><span class="pw b">' + OA.paw('#e06f12') + '</span><span class="pw c">' + OA.paw('#e06f12') + '</span></div>' + kitty(19, 'miss'),
        text: 'החתולים קוטפים תפוזים כל היום ורושמים הכול במחברת. אבל קשה מאוד לכתוב עם כפות!' },
      { title: 'צריך כאן מישהו שיודע לכתוב', art: '<div class="b">' + hero('think') + '</div>' + mini(47, 38, true),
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
      (homes.length || shy.length ? '' : '<p class="lonely">כאן יגורו החתולים.<br>עם כל תרגיל שפותרים, חתול יורד מהעץ!</p>') +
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
        for (var r = 1; r <= (total > 24 ? 6 : 4); r++) {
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
        : longs(v) ? 'מחכה לעוד תרגיל ביחד.'
        : home ? 'כבר לא מתבייש בכלל. הפרדס הוא הבית!'
        : v.credits ? 'כבר פחות ביישן. עוד קצת, והוא עובר לגור בפרדס!'
        : 'עדיין ביישן. אם פותרים איתו לבד בשלושה ימים שונים, הוא עובר לגור בפרדס!';
      var paws = '', days = Math.min(3, v.credits);
      for (var i = 0; i < 3; i++) paws += '<span class="' + (i < days ? 'got' : '') + '">' + OA.paw(i < days ? '#ff9a2e' : '#cfd6ea') + '</span>';
      var buttons = [{ label: 'סגירה', cls: '', value: null }];
      if (!met) buttons.unshift({ label: 'יוצאים לקטוף!', cls: 'rasp', value: 'off' });
      else if (!wears.length) buttons.unshift({ label: 'בגדים בחנות', cls: 'gold', icon: 'shop', value: 'shop' });
      kit.modal({
        html: '<div class="catcard"><div class="art">' + (met ? cat(id, v.stage, 'happy') : tree(id, 'hidden')) + '</div>' +
          (v.last ? mini(v.last.a, v.last.b, true) : '') + '</div>' +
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
      }).then(function (r) { if (r === 'shop') go('stall'); else if (r === 'off') setOut(); });
    }

    wire(node, {
      back: function () { tap(); go('world'); },
      shop: function () { tap(); go('stall'); },
      tale: function () { tap(); go('tale'); },
      off: function () { tap(); setOut(); },
      card: function (n) { tap(); card(n.getAttribute('data-id')); },
      guest: function () { kit.visit(guest); }
    });
    return { node: node, land: 'orchard', enter: function () { draw(); announce(); }, onResize: draw, back: function () { go('world'); } };
  };
  function variantOf(factId) {
    var i = window.PenguinEngine.FACTS.map(function (f) { return f.id; }).indexOf(factId);
    return Math.max(0, i);
  }

  // ------------------------------------------------------------------ HARVEST, the round
  var SOIL = { face: ['#d79a5b', '#a86c3c', '#7a4a29'], lip: '#8cc466', under: '#6aa84f', edge: '#e9bd86' }; // the keypad shelf, in this land's colours
  var READ_AFTER = 450; // ms after the pen lifts
  // faint paw prints on the margins: x, y in squares, and the turn
  var PRINTS = {
    2: [[0.02, 0.62, -18], [0.09, 2.3, 14], [3.72, 0.5, 12], [3.86, 1.55, -14], [3.7, 2.55, 16], [3.88, 3.5, -8]],
    3: [[4.36, 0.5, 12], [4.52, 1.55, -14], [4.34, 2.55, 16], [4.54, 3.5, -8]]
  };
  var DROP = [{ transform: 'translateY(-14%) rotate(-2deg)', opacity: 0 }, { transform: 'translateY(1.5%) rotate(.6deg)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }]; // a pad comes down
  var praise = 0; // the praises take turns, over rounds too

  screens.harvest = function () {
    var dead = false;
    var orchard = kit.orchard;
    var round = OE.startRound(orchard, { day: kit.today(), rng: Math.random });
    var total = OE.ROUND_LENGTH;
    var before = orchard.oranges;
    var paradeLog = [];

    var q = null;
    var mode = 'locked';  // locked | answer | needs (only the 1 is missing) | wipe (a paw is at work)
    var typed = [];       // the child's digits, ones first
    var active = 0;       // the cell that takes the next digit
    var marks = [];       // the small 1s on the page, by place: null or {strokes, plain: not in the child's hand}
    var picked = -1;      // the 1 that is selected
    var trace = [];       // what was written, in order: 0, 1, 2 for the digits, 'm0', 'm1' for the 1s
    var pale = false;     // after three misses the ones digit and the 1s are shown faintly. Never the tens or the hundreds, those are the child's to solve
    var paleMarks = [];   // which of the 1s are shown then
    var missing = [];     // the 1s that are asked for, while only they are missing
    var onesMissed = 0;
    var refused = 0;      // marks in this exercise that could not be read as a 1
    var keepMarks = true; // false while a paw is about to wipe a 1
    var next = null;      // the waiting step of the flow
    var pal = null;       // id of the cat that sits by the page
    var G = null;         // the page of this exercise, one of PAGES
    var places = [];      // where a 1 may be written on it
    var L = {};

    var trailHtml = '';
    for (var i = 0; i < total; i++) trailHtml += '<i></i>';
    var node = el('<section class="screen round harvest">' +
      '<div class="stage">' +
        '<div class="hud">' + iconBtn('home', 'exit', 'יציאה') + '<div class="trail" aria-hidden="true">' + trailHtml + '</div>' + purse() + '</div>' +
        '<div class="actors"><div class="parade ba-still"></div><div class="sled"><div class="in">' + hero('cart') + '</div></div></div>' +
        '<div class="bough" aria-hidden="true"></div>' +
        '<div class="pal" aria-hidden="true"></div>' +
        '<div class="note"><p></p><span class="tail"><svg viewBox="0 0 50 38" preserveAspectRatio="none"><path d="M4 0H48C40 10 22 26 6 37 9 24 8 12 4 0Z" fill="#fff"/></svg></span></div>' +
        '<div class="page"><i class="under a"></i><i class="under b"></i>' +
          '<div class="paper"></div>' +
          '<div class="zone"></div>' +
          '<div class="paw-box" aria-hidden="true"></div>' +
          '<canvas class="ink" aria-hidden="true"></canvas>' +
        '</div>' +
      '</div>' +
      '<div class="pad"><div class="ice"></div><div class="keys">' + kit.keysHtml() + '</div></div>' +
      '</section>');

    var stage = $('.stage', node), sled = $('.sled', node), page = $('.page', node), sheet = $('.paper', node), zone = $('.zone', node);
    var sum, cells, placeEls, glows, ones, paleOnes; // the parts of the page, set by setPage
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

    // ---- the page is built anew when the number of columns changes
    function setPage(g) {
      if (G === g) return;
      G = g;
      places = placesOf(G);
      var big = G.n > 2, html = '<div class="prints" aria-hidden="true">' + PRINTS[G.n].map(function (p) {
        return '<span style="left:calc(var(--sq)*' + p[0] + ');top:calc(var(--sq)*' + p[1] + ');transform:rotate(' + p[2] + 'deg)">' + OA.paw('#e8a15a') + '</span>';
      }).join('') + '</div><div class="sum"></div>';
      for (var i = G.n - 1; i >= 0; i--) html += '<button type="button" class="res" data-i="' + i + '" style="' + spot(G, colOf(i, G), ROWS.result) + '"><b></b></button>';
      html += places.map(function (p, m) { return '<div class="glow" style="' + spot(G, colOf(m + 1, G), ROWS.carry) + '"></div>'; }).join('') + '<div class="pale one"></div>' +
        places.map(function (p) { return '<div class="one mine" style="--at:' + p.x + '"></div>'; }).join('');
      page.classList.toggle('big', big);
      sheet.classList.toggle('big', big);
      sheet.innerHTML = html;
      $$('.place', page).forEach(function (n) { n.remove(); });
      placeEls = places.map(function (p, m) {
        var n = el('<button type="button" class="place" style="' + spot(G, colOf(m + 1, G), ROWS.carry) + '" aria-label="' + TEXT.places[m] + '"></button>');
        n.addEventListener('click', function (e) { if (e.detail === 0) togglePlain(m); });
        page.insertBefore(n, zone);
        return n;
      });
      sum = $('.sum', sheet);
      glows = $$('.glow', sheet);
      ones = $$('.one.mine', sheet);
      paleOnes = $('.pale.one', sheet);
      cells = $$('.res', sheet).reverse();
      cells.forEach(function (c, i) {
        c.addEventListener('pointerdown', function (e) { e.preventDefault(); if (!ink.busy()) touchCell(i); }); // a hand resting there while writing changes nothing
        c.addEventListener('click', function (e) { if (e.detail === 0) touchCell(i); }); // switch devices and screen readers
      });
    }

    // ---- layout. The page comes first: as large as fits above the cart, in whole pixels so that its lines stay sharp
    function layout() {
      var w = stage.clientWidth, h = stage.clientHeight, size = kit.size, k = size.k, tall = size.portrait;
      var top = $('.hud', node).offsetTop + $('.hud', node).offsetHeight + (tall ? 6 : 10) * k;
      var base = stage.getBoundingClientRect().bottom - World.groundAt(0.735); // the wheels run in the lane
      var ph = h * (tall ? 0.165 : 0.215);
      var noteH = tall ? Math.max(60, 98 * k) : 0;
      var floor = h - base - ph * 1.14 - noteH;
      var two = PAGES[2]; // everything is measured for a page with two columns; a wider one changes nothing around it
      var sq = Math.max(26, Math.floor(Math.min((floor - top) / two.h, w * (tall ? 0.6 : 0.52) / two.w)));
      var pw = sq * two.w, pageH = sq * two.h;
      var px = tall ? Math.round((w - pw) * 0.5) : Math.round(w - pw - 20 * k);
      var py = Math.round(top + Math.max(0, floor - top - pageH) * 0.5);
      var palH = tall ? Math.min(sq * 1.5, (w - px - pw) * 1.15) : sq * 1.22, palW = palH * 0.8;
      var th = tall ? Math.min(ph * 2.3, px * 1.02 / 0.8125) : Math.min(ph * 1.95, (px - palW) * 1.02 / 0.8125), tw = th * 0.8125;
      var stopX = tall ? 0 : w * 0.012;

      L = { w: w, h: h, ph: ph, base: base, stopX: stopX, th: th, catX: stopX + tw / 2 - ph * 0.36, px: px, py: py, tall: tall };
      L.sledX = L.catX + ph * 0.86;
      L.sledW = ph * 1.36;
      L.paradeX = L.sledX + L.sledW * 0.97;
      L.sq = sq;
      ride.place(L);

      var st = stage.style;
      st.setProperty('--sq', sq + 'px');
      st.setProperty('--th', th.toFixed(1) + 'px');
      palEl.style.cssText = 'left:' + (tall ? px + pw + (w - px - pw - palW) / 2 : px - palW - 2 * k).toFixed(1) + 'px;top:' + (py + pageH - palH * 0.95).toFixed(1) + 'px;height:' + palH.toFixed(1) + 'px;width:' + palW.toFixed(1) + 'px';
      if (tall) {
        var side = 12 * k;
        var nx = Math.max(side, tw * 0.94); // clear of the tree, so that whoever comes down is seen
        note.style.cssText = 'left:' + nx.toFixed(1) + 'px;right:' + side + 'px;top:' + (py + pageH + sq * 0.24).toFixed(1) + 'px;--tail:' + (px + pw + (w - px - pw) / 2 - nx - 24 * k).toFixed(0) + 'px';
      } else {
        note.style.cssText = 'left:' + (14 * k) + 'px;width:' + (px - 34 * k).toFixed(1) + 'px;bottom:' + (h - (py + pageH - palH * 0.95) + 16 * k).toFixed(1) + 'px;--tail:' + (px - palW * 0.62 - 34 * k).toFixed(0) + 'px';
      }
      drawBough(px, py + pageH, w, tall);
      layPage();
      $('.ice', pad).innerHTML = kit.shelf(size.portrait, SOIL);
    }

    // The squares of a wide page are as large as always. It only reaches further to the left, behind the cat, where it is empty
    function layPage() {
      var wide = (G.w - PAGES[2].w) * L.sq;
      page.style.left = Math.round(L.px - wide * (L.tall ? 0.25 : 1)) + 'px';
      page.style.top = L.py + 'px';
      ink.resize();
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
      var open = mode === 'answer';
      cells.forEach(function (c, i) {
        var has = typed[i] != null, ghost = !has && pale && q && i === 0;
        c.className = 'res' + (open && i === active && picked < 0 ? ' on' : '') + (has ? ' has' : '') + (ghost ? ' ghost' : '') + (mode === 'needs' || mode === 'done' ? ' good' : '');
        $('b', c).textContent = has ? typed[i] : ghost ? q.result[i] : '';
        c.setAttribute('aria-label', TEXT.cells[i] + (has ? ', ' + typed[i] : ', ריקה'));
      });
      var faint = [];
      places.forEach(function (p, m) {
        placeEls[m].setAttribute('aria-pressed', !!marks[m]);
        ones[m].classList.toggle('sel', picked === m);
        if (marks[m]) glows[m].classList.remove('on');
        else if (pale && paleMarks[m]) faint = faint.concat(plainOne(p));
      });
      paleOnes.innerHTML = faint.length ? inkSvg(faint, G) : '';
    }
    function pop(node, big) { anim(node, [{ transform: 'scale(' + (big ? 0.6 : 0.8) + ')' }, { transform: 'scale(' + (big ? 1.18 : 1.08) + ')', offset: 0.6 }, { transform: 'none' }], big ? 300 : 130); }
    function shake(node) { anim(node, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7%)' }, { transform: 'translateX(7%)' }, { transform: 'translateX(-4%)' }, { transform: 'translateX(0)' }], 220); }
    function firstEmpty() { for (var i = 0; i < typed.length; i++) if (typed[i] == null) return i; return -1; }
    function coolDown() { glows.forEach(function (n) { n.classList.remove('on'); }); }
    function forget(x) { trace = trace.filter(function (t) { return t !== x; }); }

    function setMark(m, strokes, from, plain) {
      var n = ones[m];
      marks[m] = { strokes: strokes, plain: !!plain };
      picked = -1;
      forget('m' + m);
      trace.push('m' + m);
      n.innerHTML = inkSvg(strokes, G);
      if (from) {
        n.style.transformOrigin = 'calc(var(--sq)*' + from.x.toFixed(3) + ') calc(var(--sq)*' + from.y.toFixed(3) + ')';
        anim(n, [{ transform: 'translate(' + (from.dx * L.sq).toFixed(1) + 'px,' + (from.dy * L.sq).toFixed(1) + 'px) scale(' + from.scale.toFixed(3) + ')' }, { transform: 'none' }], 260, { easing: 'cubic-bezier(.3,0,.2,1)' });
      }
      draw();
      Snd.play('write');
    }
    // when nothing but a 1 was missing, writing it moves things on
    function wrote() { if (mode === 'needs') { mode = 'locked'; step(); } }
    function dropMark(m, quiet) {
      if (!marks[m]) return;
      marks[m] = null;
      picked = -1;
      forget('m' + m);
      ones[m].innerHTML = '';
      draw();
      if (!quiet) Snd.play('tap');
    }
    function mayWrite() { return mode === 'answer' || mode === 'needs' || (mode === 'wipe' && keepMarks); }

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
    // c: a column {x, y, one: the 1 that comes in, sum}; m: the mark it is about
    function fill(text, c, m) {
      var to = { x: c.x, y: c.y, s: c.sum, u: c.sum % 10, l: toAdd(c).join(' ועוד '), p: BIG.p[m], c: BIG.c[m + 1] };
      return text.replace(/\{(\w)\}/g, function (all, k) { return to[k]; });
    }
    function toAdd(c) { return [c.one, c.x, c.y].filter(Boolean); }
    // the third miss says which digits to add in a column, never what they come to
    function addText(k, c) {
      var W = WORDS[G.n], more = toAdd(c).length > 1;
      return fill(k === 2 ? more ? W.showHundreds : W.showHundredsOne : more ? W.showTens : W.showTensOne, c);
    }
    function wrongText(r) {
      var W = WORDS[G.n], t = r.slip, k = r.place, first = r.columns[0], over = !!marks[k - 1]; // k: the column of the slip; over: a 1 stands above it
      var open = r.wrongCells[0]; // the first column that is empty now
      if (r.show && open === 0) return fill(first.sum >= 10 ? W.onesAgainCarry : W.onesAgain, first);
      if (r.show && !(t === 'extra' && over)) return addText(open, r.columns[open]);
      if (t === 'forgot') return fill(over ? W.forgotWritten : W.forgot, r.columns[k - 1], k - 1);
      if (t === 'extra' && over) return k === 2 ? W.extraHundreds : fill(W.extraWritten, first);
      if (t === 'extra') return k === 2 ? W.hundreds : W.tens;
      if (t === 'ones') return fill(onesMissed < 2 ? W.ones : first.sum >= 10 ? W.onesAgainCarry : W.onesAgain, first);
      if (t === 'both' && marks[k] && (r.columns[k].x + r.columns[k].y + r.columns[k].one) % 10 === 1) return k ? W.hundreds : W.tens; // both 1s are where they belong
      if (k === 1 && (t === 'both' || t === 'swapped')) return W.fullTens;
      return fill(W[t] || W.tens, first);
    }
    function needsText(list) { return G.n < 3 ? TEXT.needsOne : list.length > 1 ? BIG.needsBoth : fill(BIG.needsOne, {}, list[0]); }
    function extraText(list) { return G.n < 3 || list.length > 1 ? TEXT.extraOne : fill(BIG.extraOne, {}, list[0]); }

    // Who sits by the page: a cat we know. Not chosen by who is hiding now, because that would tell something
    function choosePal(not) {
      var known = views().filter(function (v) { return v.id !== not && isMet(v); }).sort(function (a, b) { return b.credits - a.credits; });
      pal = known.length ? known[0].id : not === 'c20' ? 'c19' : 'c20';
      palEl.innerHTML = OA.cat({ variant: view(pal).variant, size: 'kitten', mood: 'idle', wear: orchard.wear[pal] || null, drink: false });
    }

    // ---- the tree at the stop. Every cat always brings the same sort of exercise, so whoever knows the cat would know
    // whether a 1 is needed. Until it is solved there are just two eyes in there, the same for all; who comes down is a surprise
    function stopTree(state) { return OA.tree({ look: q.index, state: state }); }
    function makeTree() { return el('<div class="stop tree"><div class="in">' + stopTree('secret') + '</div></div>'); }

    // ---- one exercise
    async function present(first) {
      setPage(pageFor(q));
      typed = q.result.map(function () { return null; });
      trace = [];
      active = 0;
      pale = false;
      paleMarks = [];
      missing = [];
      refused = 0;
      onesMissed = 0;
      mode = 'locked';
      marks = places.map(function () { return null; });
      ones.forEach(function (n) { n.innerHTML = ''; });
      picked = -1;
      coolDown();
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

    // ---- a paw reaches in and wipes these columns below and these 1s above
    async function wipe(columns, above) {
      var v = view(pal).variant, rubbed = [];
      function across(list, mid) { // from right to left over all of them
        var one = list.length === 1;
        return [mid(list[0]) + (one ? 0.25 : 0.05), mid(list[list.length - 1]) - (one ? 0.25 : 0.05)];
      }
      if (columns.length) {
        var x = across(columns, function (i) { return G.x + colOf(i, G) + 0.5; });
        await sweep(v, x[0], x[1], G.y + ROWS.result + 0.5, false, function () {
          columns.forEach(function (i) { rubbed.push(rub(cells[i].firstChild)); });
        });
        columns.forEach(function (i) { typed[i] = null; forget(i); });
        draw();
        rubbed.forEach(function (a) { if (a) a.cancel(); }); // the square is empty now; the next digit must be seen
      }
      above = above.filter(function (m) { return marks[m]; });
      if (above.length) {
        var y = across(above, function (m) { return places[m].x + 0.5; });
        await sweep(v, y[0], y[1], places[0].y + 0.5, true, function () { above.forEach(function (m) { rub(ones[m].firstChild); }); });
        above.forEach(function (m) { dropMark(m, true); });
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
        var dy = away ? (above ? -1 : 1) * (above ? y + 0.6 : G.h - y + 0.6) * sq : 0;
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
        keepMarks = !res.wrongMarks.length;
        draw();
        Snd.play('oops');
        tell(wrongText(res), 'miss');
        var spoken = { forgot: res.place - 1, both: res.place, swapped: res.place }[res.slip]; // the message says that a 1 goes there
        if (spoken !== undefined && !marks[spoken] && !res.show) glows[spoken].classList.add('on');
        await pause(240);
        await wipe(res.wrongCells, res.wrongMarks);
        keepMarks = true;
        pale = res.show;
        // the 1 above the hundreds would tell about the tens, so it waits until they are right
        if (pale) paleMarks = q.marks.map(function (needed, m) { return needed && (!m || !!paleMarks[m] || res.wrongCells[0] > m); });
        mode = 'answer';
        picked = -1;
        active = Math.max(0, firstEmpty());
        draw();
        return;
      }
      if (res.status === 'needsOne') {
        mode = 'needs';
        missing = res.missing;
        coolDown();
        Snd.play('correct');
        draw();
        cells.forEach(function (c) { pop(c.firstChild, true); });
        tell(needsText(missing));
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
      var res = OE.check(orchard, round, { digits: typed.slice(), marks: places.map(function (p, m) { return !!marks[m]; }), day: kit.today() });
      if (!res) { mode = 'answer'; draw(); return; }
      if (res.status === 'solved') { kit.save(); res.added = added; }
      kit.run(resolve(res), isDead);
    }

    async function solved(res) {
      var solo = res.grade === 'solo';
      mode = 'done';
      pale = false;
      picked = -1;
      coolDown();
      draw();
      cells.forEach(function (c) { pop(c.firstChild, true); });
      tell(res.extraOne ? extraText(res.extraMarks) : res.added ? TEXT.oneAdded : solo ? TEXT.solo[praise++ % TEXT.solo.length] : TEXT.helped, 'good');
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
      turnPage(q && pageFor(q));
      ride.travel(ms, left, q && makeTree);
      await pause(q ? ms - 40 : ms + 250);
      if (q) { await present(false); return; }
      var sumUp = OE.finishRound(orchard, round, { day: kit.today() });
      kit.save();
      go('feast', { summary: sumUp, parade: paradeLog, gained: orchard.oranges - before });
    }
    // The used sheet lifts off the pad; a clean one is already under it. For another size, another pad comes down
    function turnPage(g) {
      var other = g && g !== G, old = (other ? page : sheet).cloneNode(true);
      if (other) {
        $$('.ink, .paw-box, .zone, .place', old).forEach(function (n) { n.remove(); });
        stage.insertBefore(old, page);
        sheet.classList.add('gone');
        setPage(g);
        layPage();
        anim(page, DROP, 400, { delay: 90, fill: 'backwards' });
      } else {
        old.classList.add('flying');
        page.insertBefore(old, pawBox);
        sheet.classList.add('gone');
      }
      anim(old, [{ transform: 'none', opacity: 1 }, { transform: 'translate(16%,-30%) rotate(9deg)', opacity: 0 }], 320, { easing: 'ease-in' });
      setTimeout(function () { old.remove(); }, kit.calm() ? 0 : 310);
    }

    // ---- the keypad
    function press(k) {
      if (mode === 'needs') { if (k === 'erase') ink.cancel(); else again(); return; } // only the 1 is missing, and it is written, not typed
      if (mode !== 'answer') return;
      if (k === 'ok') { checkKey(); return; }
      if (k === 'erase') { erase(); return; }
      picked = -1;
      typed[active] = Number(k);
      forget(active);
      trace.push(active);
      pop(cells[active].firstChild);
      if (typed[active + 1] === null) active++;
      draw();
    }
    function again() { anim(note, [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], 220); }
    function erase() {
      if (ink.cancel()) return; // what was only just drawn goes first
      if (picked >= 0) { dropMark(picked); return; }
      var what = typed[active] != null ? active : trace[trace.length - 1];
      if (what === undefined) return;
      if (typeof what === 'string') { dropMark(Number(what.slice(1))); return; }
      typed[what] = null;
      forget(what);
      active = what;
      draw();
    }
    function checkKey() {
      var read = ink.finish(); // a 1 that was only just written counts
      if (read === 'other' || read === 'misplaced') return; // first the message about it
      if (mode !== 'answer') return;
      var e = firstEmpty();
      if (e >= 0) { active = e; picked = -1; draw(); shake(cells[e]); return; }
      check();
    }

    function touchCell(i) {
      if (mode !== 'answer') return;
      active = i;
      picked = -1;
      tap();
      draw();
    }

    // ---- the small 1, written by finger
    var ink = Ink();
    function Ink() {
      var strokes = [], cur = null, id = null, box = null, timer = 0, fading = null;
      var quiet = false; // drawn while the paw was wiping: the explanation on show must not be replaced

      function sizeUp() {
        var d = Math.min(window.devicePixelRatio || 1, 2.5), over = 0.5; // the canvas reaches half a square beyond the page
        var w = Math.round((G.w + over * 2) * L.sq), h = Math.round((G.h + over) * L.sq);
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
        if (strokes.length >= 3 * places.length) read(); // a 1 has three strokes at most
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
        else timer = setTimeout(read, strokes.length >= 3 * places.length ? 120 : READ_AFTER);
      }

      // What was written? With two places, two 1s may have come one right after the other.
      // -> 'one' | 'none' | 'other' or 'misplaced' when something could not be taken
      function read() {
        clearTimeout(timer);
        if (dead || !strokes.length) return 'none';
        var got = strokes, hushed = quiet || mode === 'wipe', asked = mode === 'needs', took = false, refusal = null, left = false;
        strokes = [];
        quiet = false;
        if (!mayWrite()) { fade(); return 'none'; }
        var groups = places.length < 2 ? [{ kind: OE.readStroke(got, places[0]), mark: 0, ink: got }]
          : OE.readMarks(got, places).map(function (g) { return { kind: g.kind, mark: g.mark, ink: g.strokes.map(function (i) { return got[i]; }) }; });
        groups.forEach(function (g) {
          var r = understand(g);
          if (r.kind === 'one') {
            if (!took) clear();
            took = true;
            if (r.plain) setMark(r.mark, plainOne(places[r.mark]), null, true);
            else { var fit = settle(r.ink, places[r.mark]); setMark(r.mark, fit.strokes, fit.from); }
          } else if (r.kind === 'other' || r.kind === 'misplaced') refusal = refusal || r.kind;
          else if (r.kind === 'belongs') left = true;
          else if (groups.length === 1) touch(boundsOf(g.ink));
        });
        if (!took) { if (refusal || left) fade(); else clear(); }
        if (refusal && !hushed && !(asked && took)) tell(refusal === 'other' ? TEXT.strokeOther : WORDS[G.n].strokeMisplaced, 'miss');
        if (took) wrote();
        return refusal || (took ? 'one' : 'none');
      }
      // One mark, seen together with the 1s that are already there -> {kind, mark, ink, plain}. 'belongs': nothing new
      function understand(g) {
        var b = boundsOf(g.ink), kind = g.kind, m = g.mark == null ? nearest(b) : g.mark;
        // Right at the border, or off to one side and well away from the 1 that is there: meant for the empty place on that side
        if (kind === 'one' && marks[m] && (Math.abs(off(b, m)) > 0.4 || (Math.abs(off(b, m)) > 0.28 && Math.abs(b.cx - boundsOf(marks[m].strokes).cx) > 0.4))) {
          var side = off(b, m) < 0 ? m + 1 : m - 1;
          if (places[side] && !marks[side]) m = side;
        }
        if (Math.max(b.w, b.h) >= 0.12) {
          // a flag or a foot added in no hurry belongs to the 1 that is already there; a whole new 1 takes its place
          for (var n = 0; n < places.length; n++) {
            var i = (m + n) % places.length, old = marks[i];
            if (!old || old.plain || (kind === 'one' && i !== m) || (places.length > 1 && !near(b, boundsOf(old.strokes)))) continue;
            var both = old.strokes.concat(g.ink);
            if (OE.readStroke(both, places[i]) === 'one') return { kind: 'one', mark: i, ink: both };
          }
          if (marks[m] && kind !== 'one' && !(kind === 'misplaced' && marks.filter(Boolean).length < places.length)) return { kind: 'belongs' };
          if (marks[m] && kind === 'one' && b.h < boundsOf(marks[m].strokes).h * 0.6) return { kind: 'belongs' };
        }
        if (kind === 'other') {
          var wanted = places.map(function (p, i) { return i; }).filter(function (i) { return !marks[i] && asks(i); });
          var to = wanted.indexOf(m) >= 0 ? m : wanted.length === 1 ? wanted[0] : -1;
          if (to >= 0 && ++refused >= 3) { refused = 0; return { kind: 'one', mark: to, plain: true }; } // no dead end: after three honest tries the cat accepts it
        }
        return { kind: kind, mark: m, ink: g.ink };
      }
      function asks(m) { return mode === 'needs' ? missing.indexOf(m) >= 0 : pale && !!paleMarks[m]; }
      function off(b, m) { return b.cx - places[m].x - 0.5; } // from the middle of a place
      function nearest(b) { return places.reduce(function (best, p, m) { return Math.abs(off(b, m)) < Math.abs(off(b, best)) ? m : best; }, 0); }
      function near(a, b) { return Math.abs(a.cx - b.cx) - (a.w + b.w) / 2 < 0.3 && Math.abs(a.cy - b.cy) - (a.h + b.h) / 2 < 0.3; }
      // a tap on a 1 selects it, so that it can be erased
      function touch(b) {
        var m = nearest(b), on = marks[m] && mode === 'answer' && Math.abs(off(b, m)) < 0.62 && Math.abs(b.cy - places[m].y - 0.5) < 0.62;
        if (on) { picked = picked === m ? -1 : m; tap(); draw(); }
        else if (picked >= 0) { picked = -1; draw(); }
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
    // keyboard and switch path: a plain 1, and away again
    function togglePlain(m) {
      if (!mayWrite()) return;
      if (!marks[m]) { setMark(m, plainOne(places[m]), null, true); wrote(); }
      else if (mode === 'answer') dropMark(m);
    }

    var padKey = kit.keypad(pad, { press: press, locked: function () { return mode !== 'answer' && mode !== 'needs'; } });
    wire(node, { exit: function () { kit.askExit(isDead); } });

    return {
      node: node,
      land: 'orchard',
      enter: function () {
        q = OE.nextQuestion(orchard, round, { day: kit.today(), rng: Math.random });
        if (!q) { go('grove'); return; }
        setPage(pageFor(q));
        sheet.classList.add('gone');
        layout();
        World.measure();
        choosePal();
        ride.wait(makeTree());
        ride.arrive(800);
        anim(page, DROP, 480, { delay: 260, fill: 'backwards' });
        anim(palEl, [{ transform: 'translateY(-60%)', opacity: 0 }, { transform: 'translateY(4%) scale(1.06,.94)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 420, { delay: 420, fill: 'backwards' });
        kit.run(pause(820).then(function () { return present(true); }), isDead);
      },
      leave: function () { dead = true; ink.stop(); if (next) next(); },
      back: function () { kit.askExit(isDead); },
      onResize: layout,
      onKey: function (e) {
        var here = document.activeElement;
        if ((e.key === 'Enter' || e.key === ' ') && here && here.closest && here.closest('.page')) return; // the focused square answers for itself
        if (e.key === 'ArrowUp') { e.preventDefault(); if (!e.repeat) togglePlain(mode === 'needs' ? missing[0] : Math.max(0, active - 1)); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); touchCell(clamp(active + (e.key === 'ArrowRight' ? -1 : 1), 0, typed.length - 1)); }
        else padKey(e);
      },
      peek: function () { return { q: q, mode: mode, typed: typed.slice(), active: active, one: !!marks[0], marks: places.map(function (p, m) { return !!marks[m]; }), picked: picked, pale: pale, parade: ride.parade.length, note: note.classList.contains('on') ? noteP.textContent : '', glow: glows.map(function (n) { return n.classList.contains('on'); }), round: round }; }
    };
  };

  // Every way into a round goes through here: news of the big exercises comes before the first of them, not after it
  function setOut() {
    var here = $('.screen'), news = announce();
    if (news) news.then(function () { if (here.isConnected) go('harvest'); });
    else go('harvest');
  }

  // the cats who bring the hundreds have come: said once, in the grove or at the end of a round, whichever comes first. -> a promise, or null when there is no news
  function announce() {
    if (!OE.bigIsOpen(kit.orchard) || !kit.orchard.bigNews) return null;
    kit.orchard.bigNews = false;
    kit.save();
    var two = [20, 25].map(function (v) { return '<div>' + OA.cat({ variant: v, size: 'grown', mood: 'happy', wear: null, drink: false }) + '</div>'; }).join('');
    Snd.play('join');
    return kit.modal({
      html: '<div class="duo">' + two + '</div><h2>הגיעו חתולים חדשים!</h2><p>הם באו מהצד הרחוק של הפרדס, ומביאים איתם תרגילים גדולים יותר: עם מאות!</p>',
      buttons: [{ label: 'איזה כיף!', cls: 'rasp', value: null }],
      ready: function (m) {
        kit.say('הגיעו חתולים חדשים! הם באו מהצד הרחוק של הפרדס, ומביאים איתם תרגילים גדולים יותר: עם מאות!');
        $$('.duo > div', m).forEach(function (n, i) {
          anim(n, [{ transform: 'translateY(40%) scale(.6)', opacity: 0 }, { transform: 'translateY(-10%) scale(1.06)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], 420, { delay: 120 + i * 140, fill: 'backwards' });
        });
      }
    });
  }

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
      (news.length ? '<div class="news' + (news.length > 3 ? ' lots' : '') + (news.some(function (n) { var last = view(n.id).last; return last && last.sum > 99; }) ? ' long' : '') + '" style="--fit:' + (size.portrait ? 0.84 : clamp(3.7 / news.length, 0.55, 1)).toFixed(2) + '">' + news.map(function (n) {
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
      again: function () {
        tap();
        setOut();
      },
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
      back: 'grove', backLabel: 'לפרדס', backIcon: 'orchard', setOut: setOut, kinds: ['orange', 'blossom', 'goldOrange'], land: 'orchard'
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
  var BIG_KINDS = {
    bigPlain: { name: 'בלי 1 למעלה', a: 243, b: 325 },
    bigTens: { name: '1 מעל העשרות', a: 247, b: 325 },
    bigHundreds: { name: '1 מעל המאות', a: 263, b: 375 },
    bigBoth: { name: '1 בשני המקומות', a: 247, b: 385 },
    bigChain: { name: 'ה־1 הראשון מביא גם את השני', a: 247, b: 358 }
  };
  var BIG_SLIPS = {
    both: 'מקלידים למטה סכום שלם של עמודה אחת. למשל ב־{247 + 385} סכום היחידות הוא 12, וגם ה־1 וגם ה־2 נכתבים למטה, במקום 2 למטה ו־1 למעלה.',
    mirrored: 'הספרות של התוצאה נכתבות בסדר הפוך. למשל ב־{247 + 385} נכתב {236} במקום {632}.',
    swapped: 'כותבים למטה את ה־1 במקום את הספרה הימנית של הסכום. למשל ב־{247 + 385} סכום היחידות הוא 12, ולמטה נכתב 1 במקום 2.',
    ones: 'טעות בחיבור של היחידות עצמן. למשל ב־{247 + 385}, כש־7 ועוד 5 יוצא 11 או 13.',
    forgot: 'שוכחים להוסיף את ה־1 הקטן לעמודה שהוא כתוב מעליה. למשל ב־{247 + 385} יוצא {622} במקום {632}.',
    extra: 'מוסיפים 1 גם כשלא צריך. למשל ב־{243 + 325} יוצא {578} במקום {568}.',
    tens: 'היחידות נכונות, והטעות היא בחיבור של העשרות. למשל ב־{243 + 325} יוצא {558} במקום {568}.',
    hundreds: 'היחידות והעשרות נכונות, והטעות היא בחיבור של המאות. למשל ב־{243 + 325} יוצא {468} במקום {568}.'
  };
  // when the exercises with hundreds appear
  var WHEN = [
    ['auto', 'כשמוכנים', 'מומלץ. נפתח לבד אחרי שפוגשים את 20 החתולים הראשונים, כשתרגילים עם 1 למעלה הולכים טוב לבד.'],
    ['on', 'כבר עכשיו', 'התרגילים עם המאות מצטרפים כבר בקטיף הבא.'],
    ['off', 'עוד לא', 'נשארים בינתיים עם מספרים דו־ספרתיים.']
  ];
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
    function rowsOf(kinds, info) {
      return '<div class="kinds">' + kinds.map(function (k) {
        var it = info[k.key], lv = level(k), solo = k.asked ? k.solo / k.asked * 100 : 0;
        return '<div class="kind"><div class="kd"><b>' + it.name + '</b><span class="ex">' + mx(it.a + ' + ' + it.b) + '</span></div>' +
          '<div class="bar" aria-hidden="true"><i style="width:' + solo.toFixed(0) + '%"></i></div>' +
          '<div class="kd sm"><span>' + (k.asked ? k.solo + ' מתוך ' + k.asked + ' נפתרו לבד' + (k.reminded ? ', ' + many(k.reminded, 'אחד עם תזכורת קטנה', '# עם תזכורת קטנה') : '') : 'עוד לא היו תרגילים כאלה') + '</span>' +
          '<span class="lv ' + lv[0] + '">' + lv[1] + '</span></div></div>';
      }).join('') + '</div>';
    }
    function slipOf(ins, texts) { return ins.slips[0] && ins.slips[0].count > 1 && texts[ins.slips[0].slip] ? '<p>' + ltr(texts[ins.slips[0].slip]) + '</p><p class="muted">זה קרה ב־' + ins.slips[0].count + ' מתוך ' + ins.asked + ' התרגילים האחרונים' : ''; }
    var big = OE.insight(o, 3), bigShown = OE.bigIsOpen(o) || big.asked > 0;
    var slip = slipOf(ins, SLIPS), bigSlip = bigShown ? slipOf(big, BIG_SLIPS) : '';
    var weeks = kit.fortnight({
      history: o.history, part: 'solo', least: 6,
      line: function (x) { return many(x.asked, 'תרגיל אחד', '# תרגילים') + ', ' + (x.solo ? many(x.solo, 'אחד מהם', '# מהם') + ' בלי שום עזרה.' : 'עם קצת עזרה.'); }
    });

    var html = '<div class="cols"><div class="col">' +
      '<div class="card"><h2>מה הולך טוב לבד</h2>' +
        '<p class="lead">' + (ins.asked ? (ins.asked === 1 ? 'התרגיל הראשון כבר נפתר.' : 'מתוך ' + ins.asked + ' התרגילים האחרונים, ' + many(ins.solo, 'אחד נפתר', '# נפתרו') + ' בלי שום עזרה.') : 'עוד לא התחלנו. אחרי הקטיף הראשון יופיע כאן מה כבר הולך טוב ומה עוד צריך תרגול.') + '</p>' +
        rowsOf(ins.kinds, KINDS) +
        (bigShown ? '<h3>תרגילים עם מאות</h3><p>' + (big.asked ? 'מתוך ' + many(big.asked, 'תרגיל אחד', '# התרגילים האחרונים') + ', ' + many(big.solo, 'אחד נפתר', '# נפתרו') + ' בלי שום עזרה.' : 'הם מצטרפים בקטיף הבא.') + '</p>' + rowsOf(big.kinds, BIG_KINDS) : '') +
        '<p class="muted">"לבד" זה כשכל הספרות נכונות כבר בבדיקה הראשונה, וה־1 הקטן כתוב רק כשצריך אותו.</p>' +
        (down ? '<p class="muted">' + many(down, 'חתול אחד כבר ירד מהעץ', '# חתולים כבר ירדו מהעץ') + ' מתוך ' + p.total + (p.residents ? ', ו־' + many(p.residents, 'אחד מהם גר בפרדס', '# מהם גרים בפרדס') + '. חתול עובר לגור בפרדס אחרי שלושה ימים שונים של פתרון לבד.' : '.') + '</p>' : '') + '</div>' +
      '<div class="card"><h2>הטעות הנפוצה</h2>' + (slip ? slip + '. במשחק מופיע הסבר קצר מיד אחרי הטעות.</p>'
        : '<p>' + (ins.asked ? 'אין כרגע טעות שחוזרת על עצמה.' : 'אחרי כמה תרגילים יופיע כאן אם יש טעות שחוזרת על עצמה.') + '</p>') +
        (bigSlip ? '<h3>בתרגילים עם מאות</h3>' + bigSlip + '.</p>' : '') + '</div>' +
      (ins.ones.asked >= 12 && ins.ones.missed >= ins.ones.asked / 4 ? '<div class="card tip-card"><h2>כדאי לחזק חיבור עד 20</h2><p>בחלק מהתרגילים הטעות הייתה כבר בחיבור של היחידות, למשל 7 ועוד 8. כשהתרגילים הקטנים יושבים טוב בזיכרון, כל החיבור הארוך נעשה קל יותר. אפשר לשאול כמה מהם בעל פה, דקה או שתיים ביום, בלי לחץ.</p></div>' : '') +
      '<div class="card"><h2>איך זה עובד</h2>' +
        '<p>זה דף מחברת, כמו בכיתה: כותבים ספרה בכל משבצת, ואת ה־1 הקטן כותבים עם האצבע למעלה, מעל העמודה שאליה מוסיפים אותו. המשחק לא מלמד שיטה. איך פותרים, זה מה שלומדים בבית הספר.</p>' +
        '<p>המשחק אף פעם לא מגלה מראש אם צריך 1 למעלה, ואיפה. ההחלטה הזאת היא חלק מהתרגיל, ולכן התרגילים תמיד מעורבבים.</p>' +
        '<p>אין כאן שעון, ומהירות לא נמדדת. אחרי טעות מופיע הסבר קצר ומנסים שוב. אחרי שלוש טעויות באותו תרגיל מופיעה בבהיר ספרת היחידות, וגם ה־1 הקטן אם צריך אותו, והחתול אומר אילו ספרות מחברים עכשיו. את ספרת העשרות ואת ספרת המאות המשחק לא מגלה, אותן פותרים תמיד לבד.</p>' +
        '<p>תרגיל שנפתר עם עזרה חוזר בקרוב במספרים אחרים, ותרגיל שכבר הולך טוב חוזר אחרי כמה ימים. דבר שנאסף לא נלקח.</p></div>' +
      '</div><div class="col">' +
      '<div class="card"><h2>תרגילים עם 1 קטן למעלה</h2><p>בכל סיבוב יש תרגילים שצריך בהם לכתוב 1 קטן מעל העשרות, וגם תרגילים שלא. אם הנושא עוד לא נלמד בכיתה, אפשר לתרגל בינתיים בלעדיו.</p>' +
        '<button type="button" class="switch" role="switch" data-act="carries"><span class="sw"></span><b></b></button></div>' +
      '<div class="card"><h2>תרגילים עם מאות</h2><p>אחרי שהחיבור עם שתי ספרות הולך טוב, מצטרפים בהדרגה תרגילים כמו ' + mx('247 + 385') + ', ואיתם חתולים חדשים. ה־1 הקטן יכול להיות בהם מעל העשרות, מעל המאות, בשני המקומות או בכלל לא.</p>' +
        '<div class="cell-info big-now" role="status"></div>' +
        '<div class="pace" role="radiogroup" aria-label="מתי מופיעים תרגילים עם מאות">' + WHEN.map(function (x) {
          return '<button type="button" role="radio" data-act="big" data-v="' + x[0] + '"><span class="dot"></span><span><b>' + x[1] + '</b>' + x[2] + '</span></button>';
        }).join('') + '</div></div>' +
      '<div class="card"><h2>התרגול בשבועיים האחרונים</h2>' + weeks.html +
        '<div class="legend inline"><div><span class="key-dot s3"></span>נפתרו לבד</div><div><span class="key-dot s1"></span>נפתרו עם עזרה</div></div>' +
        '<div class="cell-info day-info" style="margin-top:12px">' + weeks.today + '</div>' +
        '<p class="muted" style="margin-top:10px">' + (weeks.practised ? 'היה תרגול ב־' + weeks.practised + ' מתוך 14 הימים האחרונים. ' : '') + 'סיבוב אחד הוא ' + OE.ROUND_LENGTH + ' תרגילים. סיבוב אחד או שניים ביום מספיקים בהחלט.</p></div>' +
      kit.sharedCards() + '</div></div>';

    function sync() {
      var on = kit.orchard.carries !== false, b = $('.switch', node);
      b.setAttribute('aria-checked', on);
      $('b', b).textContent = on ? 'מופיעים' : 'עוד לא למדו בכיתה';
      var choice = kit.orchard.big || 'auto', isOpen = OE.bigIsOpen(kit.orchard);
      $('.big-now', node).textContent = !on ? 'הם מחכים: קודם לומדים בכיתה את ה־1 הקטן למעלה. כשמחזירים למעלה את הבחירה ל"מופיעים", גם הם יכולים להצטרף.'
        : isOpen ? 'עכשיו הם פתוחים, ומשולבים בכל קטיף יחד עם התרגילים הדו־ספרתיים.'
        : choice === 'off' ? 'עכשיו הם סגורים.' : 'עכשיו הם עוד סגורים, וייפתחו לבד בזמן הנכון.';
      $$('.pace button', node).forEach(function (x) {
        var it = x.getAttribute('data-v') === choice;
        x.classList.toggle('on', it);
        x.setAttribute('aria-checked', it);
      });
    }
    // the choice changes what the whole page says, so draw it again, with the button still under the finger
    function again(sel) {
      var top = $(sel, node).getBoundingClientRect().top;
      sync();
      kit.save();
      go('parent', { tab: 'orchard' });
      var page = $('.screen.parent'), b = $(sel, page);
      page.scrollTop += b.getBoundingClientRect().top - top;
      b.focus({ preventScroll: true });
    }
    return {
      html: html,
      acts: {
        day: function (x) {
          kit.select(node, '.days button', x);
          $('.day-info', node).textContent = weeks.line(Number(x.getAttribute('data-i')));
        },
        carries: function () { kit.orchard.carries = kit.orchard.carries === false; again('.switch'); },
        big: function (x) { kit.orchard.big = x.getAttribute('data-v'); again('.pace [data-v="' + x.getAttribute('data-v') + '"]'); }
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
