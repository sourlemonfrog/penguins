/* פינגווינים: screens, round flow, storage, input. */
(function () {
  'use strict';

  var E = window.PenguinEngine;
  var A = window.PenguinArt;
  var Snd = window.PenguinAudio;
  var OE = window.OrchardEngine;
  var KEY = 'penguins-v1';
  var EARLIER_KEY = /^[a-z]+-penguins-v1$/; // the game once had a longer name; saves made then carry over

  var app = document.getElementById('app');
  var root = document.getElementById('screen');
  var fx = document.getElementById('fx');
  var modals = document.getElementById('modals');
  var live = document.getElementById('live');

  if (!E || !A || !Snd || !OE || !window.OrchardArt || !window.OrchardScreens) {
    root.innerHTML = '<p style="padding:32px;font-size:24px">חסר קובץ של המשחק. כדאי להעתיק שוב את כל התיקייה.</p>';
    return;
  }

  // ------------------------------------------------------------------ helpers
  var LAND_ICONS = ['orchard', 'world', 'pencil'];
  var calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  function calm() { return calmQuery.matches; }

  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function $(sel, from) { return (from || document).querySelector(sel); }
  function $$(sel, from) { return Array.prototype.slice.call((from || document).querySelectorAll(sel)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // next painted frame. While the app is hidden this waits, so a question never starts unseen;
  // the timer only covers a visible page whose frames are being held back.
  function frame() {
    return new Promise(function (r) {
      var done = false;
      function ok() { if (!done) { done = true; r(); } }
      requestAnimationFrame(ok);
      (function late() { setTimeout(function () { if (document.hidden) late(); else ok(); }, 250); })();
    });
  }
  function today() { return E.dayOf(new Date()); }
  function mx(expr) { return '<bdi dir="ltr" class="mx">' + expr + '</bdi>'; }
  function fact(a, b, p) { return mx(a + ' × ' + b + ' = <b>' + p + '</b>'); }
  // another way to the same answer: "איך עוד מגיעים ל־48?"
  function waysOn() { return state.settings.hints !== false; }
  function waysTitle(product) { return 'איך עוד מגיעים ל־' + product + '?'; }
  function waysSteps(h) {
    return h.steps.map(function (s, i) {
      var res = i === h.steps.length - 1 ? '<b>' + s.result + '</b>' : s.result;
      var expr = String(s.expr).replace(/\*/g, '×');
      // the division sign may not have been taught yet, so halving is said in words
      var half = /^(\d+) ÷ 2$/.exec(expr);
      if (half) return '<span dir="rtl" class="stp">חצי של ' + half[1] + ' זה ' + res + '</span>';
      return '<bdi dir="ltr" class="stp">' + expr + ' = ' + res + '</bdi>';
    }).join('');
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function say(text) { live.textContent = text; }
  function icon(name) { return (LAND_ICONS.indexOf(name) >= 0 ? window.OrchardArt : A).icon(name); }

  // Animation that never blocks the game: with reduced motion it jumps to the end.
  function anim(node, frames, ms, opts) {
    if (!node || !node.animate) return null;
    var o = { duration: ms, easing: 'ease-out', fill: 'none' };
    for (var k in opts) if (k !== 'fade') o[k] = opts[k];
    if (calm() && !(opts && opts.fade)) { o.duration = 1; o.delay = 0; }
    return node.animate(frames, o);
  }

  function svgUrl(svg, stretch) {
    if (stretch && !/^<svg[^>]*preserveAspectRatio/.test(svg)) svg = svg.replace('<svg', '<svg preserveAspectRatio="none"');
    if (!/^<svg[^>]*\sxmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  // hash -> stable pseudo-random 0..1, for layouts that must not jump between visits
  function wobble(n) {
    var x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // ------------------------------------------------------------------ state
  var storageOk = true, carriedOver = false;
  var saved = null; // the save as this copy of the game last knew it
  function load() {
    var raw = null;
    try {
      var ls = window.localStorage, s = ls.getItem(KEY);
      for (var i = 0; !s && i < ls.length; i++) {
        if (EARLIER_KEY.test(ls.key(i))) { s = ls.getItem(ls.key(i)); carriedOver = !!s; }
      }
      saved = s;
      raw = s ? JSON.parse(s) : null;
    } catch (e) { raw = null; }
    try {
      window.localStorage.setItem(KEY + '-probe', '1');
      window.localStorage.removeItem(KEY + '-probe');
    } catch (e2) { storageOk = false; }
    return E.migrate(raw);
  }
  function save() {
    try { E.keepUnknown(state, JSON.parse(window.localStorage.getItem(KEY))); } catch (e0) { /* nothing stored yet */ }
    // to engine.js the orchard is one of those unknown sections, so the line above has just put back the stored,
    // older one. The orchard in hand is always the newer
    state.orchard = orchard;
    try {
      var text = JSON.stringify(state);
      window.localStorage.setItem(KEY, text);
      saved = text;
      storageOk = true;
    } catch (e) { storageOk = false; }
  }
  var state, orchard;
  // every way a state comes in goes through here, so that the two lands always travel together
  function adopt(s) {
    state = s;
    orchard = state.orchard = OE.migrate(state.orchard);
  }
  adopt(load());
  if (carriedOver) save();
  function soundOn() { return state.settings.sound !== false; }
  Snd.setEnabled(soundOn());

  var FACT = {};
  E.FACTS.forEach(function (f, i) { FACT[f.id] = { id: f.id, a: f.a, b: f.b, product: f.product, variant: i }; });

  function view(id) { return E.factView(state, id, today()); }
  function grown(v) { return v.stage === 'chick' || v.stage === 'adult'; }
  function moodOf(v) { return (v.hungry || v.due) && grown(v) ? 'hungry' : 'idle'; }
  function penguin(id, stage, mood) {
    return A.penguin({ stage: stage, variant: FACT[id].variant, mood: mood || 'idle', wear: (state.wear && state.wear[id]) || null });
  }
  function owns(id) { return state.owned.indexOf(id) >= 0; }

  // The hero has no built-in name. A name and hair may be chosen; they are kept in settings, on this device only.
  var NAME_MAX = 12;
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function cleanName(t) { return Array.from(String(t == null ? '' : t).replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('').trim(); }
  function heroName() { return cleanName(state.settings.name); }
  function hero(pose, outfit) { return A.hero({ pose: pose, hair: state.settings.hair, style: state.settings.hairStyle, outfit: outfit }); }
  // The title is the child's name, or just the name of the game
  function logo() {
    var name = heroName(), word = name || 'פינגווינים';
    var letters = Array.from(word), rtl = /[\u0590-\u08ff]/.test(word);
    // Arabic letters must stay joined, so that name is one piece
    var html = /[\u0600-\u06ff]/.test(word) ? '<i>' + esc(word) + '</i>'
      : letters.map(function (c) { return '<i>' + (c === ' ' ? '&nbsp;' : esc(c)) + '</i>'; }).join('');
    return '<span class="logo' + (rtl ? ' rtl' : '') + '" style="--fit:' + Math.min(1, (name ? 6.4 : 8.2) / letters.length).toFixed(2) + '" aria-label="' + esc(word) + '">' +
      ['d', 'o', 'c'].map(function (layer) { return '<span class="lg ' + layer + '" aria-hidden="true">' + html + '</span>'; }).join('') + '</span>' +
      (name ? '<span class="sub">והפינגווינים</span>' : '');
  }

  // ------------------------------------------------------------------ sizing
  var size = { w: 0, h: 0, k: 1, portrait: false };
  function measure() {
    var w = app.clientWidth || window.innerWidth;
    var h = app.clientHeight || window.innerHeight;
    var portrait = w <= h;
    var k = portrait ? Math.min(w / 800, h / 1200) : Math.min(w / 1280, h / 800);
    size = { w: w, h: h, k: clamp(k, 0.46, 1.5), portrait: portrait };
    app.style.setProperty('--k', size.k.toFixed(4));
    app.style.setProperty('--vw', w / 100 + 'px');
    app.style.setProperty('--vh', h / 100 + 'px');
    app.style.setProperty('--vmax', Math.max(w, h) / 100 * 100 + 'px');
  }

  // ------------------------------------------------------------------ world backdrop
  // One backdrop for all lands. A land only brings other drawings: the geometry is the same everywhere.
  var World = {
    layers: [],
    land: 'snow',
    lands: { snow: function (layer) { return A.scene(layer); } }, // the orchard adds its own. Called with the layer and the hour, 'sky' or 'dusk'
    init: function () {
      var w = document.getElementById('world');
      var flakes = '';
      for (var i = 0; i < 14; i++) {
        var d = 9 + wobble(i) * 10;
        flakes += '<i style="left:' + (wobble(i + 40) * 104 - 8).toFixed(1) + '%;animation-duration:' + d.toFixed(1) +
          's;animation-delay:-' + (wobble(i + 80) * d).toFixed(1) + 's;width:' + (4 + wobble(i + 9) * 7).toFixed(1) +
          'px;height:' + (4 + wobble(i + 9) * 7).toFixed(1) + 'px"></i>';
      }
      var waves = '';
      for (var j = 0; j < 22; j++) {
        waves += '<i style="left:' + (wobble(j + 200) * 96).toFixed(1) + '%;top:' + (6 + wobble(j + 230) * 90).toFixed(1) +
          '%;width:' + (3 + wobble(j + 260) * 8).toFixed(1) + '%"></i>';
      }
      w.innerHTML = '<div class="sky"></div><div class="wv">' +
        '<div class="layer far"></div><div class="sea">' + waves + '</div><div class="layer near"></div><div class="layer ground"></div>' +
        '</div><div class="flakes">' + flakes + '</div>';
      this.layers = [['far', 0.14], ['near', 0.42], ['ground', 1]].map(function (d) {
        var node = $('.layer.' + d[0], w);
        return { name: d[0], el: node, speed: d[1], off: 0, tile: 1000, img: '', built: '' };
      });
      this.paint();
      this.measure();
    },
    images: {}, // finished tiles, so going back and forth between the lands draws nothing twice
    paint: function (sky) {
      this.sky = sky || 'sky';
      var draw = this.lands[this.land], hour = this.sky, key = this.land + ':' + hour + ':', images = this.images;
      $('#world .sky').innerHTML = draw(hour, hour);
      var svg = $('#world .sky svg');
      if (svg) svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      this.layers.forEach(function (l) {
        l.img = images[key + l.name] || (images[key + l.name] = 'url("' + svgUrl(draw(l.name, hour), true) + '")');
        l.built = '';
      });
    },
    show: function (land, sky) {
      if (land === this.land && (sky || 'sky') === this.sky) return;
      this.land = land;
      this.paint(sky);
      anim($('#world'), [{ opacity: 0 }, { opacity: 1 }], 240, { fade: true });
    },
    measure: function () {
      var vw = size.w;
      this.layers.forEach(function (l) {
        // whole-pixel tiles that overlap by 1px, so no seam shows and wrapping never jumps
        l.tile = Math.max(200, Math.round(l.el.getBoundingClientRect().height * 4));
        var lead = Math.ceil(l.tile + vw * 1.3 * l.speed), key = l.tile + ':' + lead + ':' + vw;
        if (l.built !== key) {
          l.built = key;
          l.el.style.left = -lead + 'px';
          l.el.style.width = vw + lead + 'px';
          l.el.innerHTML = '';
          for (var x = 0; x < vw + lead; x += l.tile) {
            var t = document.createElement('i');
            t.style.cssText = 'left:' + x + 'px;width:' + (l.tile + 1) + 'px';
            t.style.backgroundImage = l.img;
            l.el.appendChild(t);
          }
        }
        l.off = l.off % l.tile;
        l.el.style.transform = 'translate3d(' + l.off + 'px,0,0)';
      });
    },
    // screen y of a line in the ground drawing, 0 to 1 from its top
    groundAt: function (part) {
      var r = this.layers[2].el.getBoundingClientRect();
      return r.top + r.height * part;
    },
    // screen y of the snow surface (y=60 of 400 in the ground drawing)
    snowLine: function () { return this.groundAt(0.17); },
    // scenery runs to the right, so the sled seems to run to the left
    travel: function (px, ms, easing) {
      this.layers.forEach(function (l) {
        var from = l.off % l.tile;
        var to = from + px * l.speed;
        l.off = to;
        l.el.style.transform = 'translate3d(' + to + 'px,0,0)';
        anim(l.el, [{ transform: 'translate3d(' + from + 'px,0,0)' }, { transform: 'translate3d(' + to + 'px,0,0)' }], ms, { easing: easing });
      });
    }
  };

  // ------------------------------------------------------------------ flying things
  var pool = {};
  var flyers = { // what can fly besides the fruit
    puff: function () { return '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#fff"/></svg>'; }
  };
  function sprite(kind) {
    var list = pool[kind] || (pool[kind] = []);
    for (var i = 0; i < list.length; i++) if (!list[i].busy) return list[i];
    var node = el('<div style="width:' + Math.round(62 * Math.max(size.k, 0.6)) + 'px">' +
      (flyers[kind] ? flyers[kind]() : A.fruit(kind)) + '</div>');
    fx.appendChild(node);
    var s = { node: node, busy: false };
    list.push(s);
    return s;
  }
  function resetPool() { fx.innerHTML = ''; pool = {}; }

  // fly along an arc; from/to are {x,y} in viewport px; lift is the arc height
  function fly(kind, from, to, o) {
    var s = sprite(kind);
    var half = Math.round(62 * Math.max(size.k, 0.6)) / 2;
    s.busy = true;
    var frames = [];
    var n = 10;
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      var x = from.x + (to.x - from.x) * t - half;
      var y = from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * o.lift - half;
      var sc = (o.s0 || 0.7) + ((o.s1 || 0.6) - (o.s0 || 0.7)) * t + Math.sin(Math.PI * t) * 0.45;
      frames.push({
        transform: 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + Math.round((o.spin || 0) * t) + 'deg) scale(' + sc.toFixed(3) + ')',
        opacity: i === n ? (o.keep ? 1 : 0) : 1
      });
    }
    anim(s.node, frames, o.ms, { delay: o.delay || 0, easing: o.easing || 'linear', fill: 'none' });
    setTimeout(function () { s.busy = false; if (o.done) o.done(); }, (calm() ? 0 : o.ms + (o.delay || 0)));
  }
  function burst(at, kinds, count, reach, ms, big) {
    if (calm()) return;
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      var r = reach * (0.7 + Math.random() * 0.5);
      fly(kinds[i % kinds.length], at, { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.8 + reach * 0.25 },
        { ms: ms * (0.8 + Math.random() * 0.4), lift: reach * 0.35, s0: big ? 0.6 : 0.3, s1: big ? 0.75 : 0.25, spin: 260, easing: 'cubic-bezier(.2,.7,.5,1)' });
    }
  }
  function centre(node, fxp, fyp) {
    var r = node.getBoundingClientRect();
    return { x: r.left + r.width * (fxp == null ? 0.5 : fxp), y: r.top + r.height * (fyp == null ? 0.5 : fyp) };
  }

  // ------------------------------------------------------------------ modal
  var openModal = null;
  // buttons: [{label, cls, value, icon}] -> promise of value (null when closed by back/veil)
  function modal(o) {
    closeModal(null);
    return new Promise(function (resolve) {
      var m = el('<div class="modal" role="dialog" aria-modal="true"><div class="veil"></div><div class="box">' +
        (o.art ? '<div class="art">' + o.art + '</div>' : '') +
        (o.title ? '<h2>' + o.title + '</h2>' : '') + (o.html || '') + '<div class="acts"></div></div></div>');
      var acts = $('.acts', m);
      (o.buttons || []).forEach(function (b) {
        var n = el(btn(b.label, b.cls, b.icon));
        n.addEventListener('click', function () { tap(); closeModal(b.value); });
        acts.appendChild(n);
      });
      if (!o.buttons || !o.buttons.length) acts.remove();
      $('.veil', m).addEventListener('click', function () { if (!o.firm) closeModal(null); });
      modals.appendChild(m);
      if (o.ready) o.ready(m);
      anim($('.veil', m), [{ opacity: 0 }, { opacity: 1 }], 140, { fade: true });
      anim($('.box', m), [{ transform: 'translateY(26px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], 170);
      openModal = { node: m, resolve: resolve };
    });
  }
  function closeModal(value) {
    if (!openModal) return;
    var m = openModal;
    openModal = null;
    m.node.remove();
    m.resolve(value);
  }

  function btn(label, cls, ic, extra) {
    return '<button type="button" class="btn ' + (cls || '') + '" ' + (extra || '') + '><span class="f">' +
      (ic ? icon(ic) : '') + (label ? '<span>' + label + '</span>' : '') + '</span></button>';
  }
  function iconBtn(ic, act, label, cls) {
    return '<button type="button" class="btn round-b ' + (cls || '') + '" data-act="' + act + '" aria-label="' + label + '"><span class="f">' + icon(ic) + '</span></button>';
  }
  function purse() { return '<div class="purse" aria-label="פירות היער שנאספו">' + A.fruit('blue') + '<b>' + state.berries + '</b></div>'; }
  function tap() { Snd.play('tap'); }

  function countUp(node, from, to, ms) {
    if (calm() || from === to) { node.textContent = to; return; }
    var t0 = performance.now();
    (function tick(now) {
      var t = clamp((now - t0) / ms, 0, 1);
      node.textContent = Math.round(from + (to - from) * t);
      if (t < 1 && node.isConnected) requestAnimationFrame(tick);
    })(t0);
  }

  // ------------------------------------------------------------------ navigation
  var screens = {};
  var current = null; // {name, node, leave, onKey, onResize, back}
  var guard = false;

  // Did another open copy of the game save something since? Then go on from there. -> bool
  function refresh() {
    var s = null;
    try { s = window.localStorage.getItem(KEY); } catch (e) { return false; }
    if (!s || s === saved) return false;
    adopt(load());
    Snd.setEnabled(soundOn());
    return true;
  }

  function go(name, params) {
    if (!screens[name]) return;
    closeModal(null);
    if (current && current.leave) current.leave();
    refresh();
    resetPool();
    app.className = 'app at-' + name;
    var scr = screens[name](params || {});
    scr.name = name;
    current = scr;
    if (scr.land) app.classList.add('in-' + scr.land);
    World.show(scr.land || 'snow', scr.sky);
    root.innerHTML = '';
    root.appendChild(scr.node);
    World.measure();
    anim(scr.node, [{ opacity: 0 }, { opacity: 1 }], 160, { fade: true });
    if (scr.enter) scr.enter();
    if (name !== 'home' && !guard) {
      try { history.pushState({ game: 1 }, ''); guard = true; } catch (e) { /* file:// quirks */ }
    }
  }

  // Android back button: close what is open, else step back inside the game
  window.addEventListener('popstate', function () {
    guard = false;
    if (openModal) { closeModal(null); }
    else if (current && current.name !== 'home') {
      if (current.back) current.back(); else go('home');
    } else return;
    if (current && current.name !== 'home' && !guard) {
      try { history.pushState({ game: 1 }, ''); guard = true; } catch (e) { /* ignore */ }
    }
  });

  // delegated clicks: data-act="name"
  function wire(node, handlers) {
    node.addEventListener('click', function (e) {
      var t = e.target.closest('[data-act]');
      if (!t || !node.contains(t) || t.disabled) return;
      var fn = handlers[t.getAttribute('data-act')];
      if (fn) fn(t, e);
    });
  }

  // On touch, browsers only allow sound once the finger lifts, so wait for that the first time
  ['pointerup', 'click'].forEach(function (type) {
    document.addEventListener(type, function () { Snd.unlock(); }, { capture: true, passive: true });
  });
  document.addEventListener('keydown', function (e) {
    Snd.unlock();
    if (openModal) { if (e.key === 'Escape') closeModal(null); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (current && current.onKey) current.onKey(e);
  });
  function inField(e) { return !!(e.target.closest && e.target.closest('input')); }
  document.addEventListener('contextmenu', function (e) { if (!inField(e)) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { e.preventDefault(); });
  document.addEventListener('selectstart', function (e) { if (!inField(e) && (!e.target.closest || !e.target.closest('.parent'))) e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  var resizeTimer = 0;
  function onResize() {
    measure();
    World.measure();
    if (current && current.onResize) current.onResize();
  }
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    onResize();
    resizeTimer = setTimeout(onResize, 120);
  });

  // ------------------------------------------------------------------ HOME
  screens.home = function () {
    var grownIds = E.FACTS.filter(function (f) { return grown(view(f.id)); }).map(function (f) { return f.id; });
    var friends = grownIds.slice(-3).map(function (id) { return penguin(id, view(id).stage, 'happy'); });
    var stock = [
      A.penguin({ stage: 'adult', variant: 4, mood: 'happy', wear: null }),
      A.penguin({ stage: 'chick', variant: 9, mood: 'idle', wear: null }),
      A.penguin({ stage: 'adult', variant: 14, mood: 'idle', wear: null })
    ];
    while (friends.length < 3) friends.push(stock[friends.length]);
    friends[2] = orchardLand.friend() || friends[2];

    var node = el('<section class="screen home">' +
      '<div class="corner r">' + iconBtn(soundOn() ? 'sound' : 'mute', 'sound', 'צלילים') +
        '<button type="button" class="btn round-b ask" data-act="help" aria-label="איך משחקים"><span class="f">?</span></button></div>' +
      '<div class="corner l">' + purse() + '</div>' +
      '<h1 class="title">' + logo() + '</h1>' +
      '<div class="cast">' +
        '<div style="left:9%;height:66%">' + friends[0] + '</div>' +
        '<div style="left:24%;height:50%;bottom:-6%">' + friends[1] + '</div>' +
        '<div class="hero" style="left:50%;height:97%;transform:translateX(-50%)">' + hero('idle') + '</div>' +
        '<div style="right:9%;height:68%;bottom:-2%">' + friends[2] + '</div>' +
      '</div>' +
      '<div class="play">' + btn('משחקים!', 'rasp big', null, 'data-act="play"') + '</div>' +
      '<div class="colony-b">' + btn('המושבה', '', 'colony', 'data-act="colony"') + '</div>' +
      (orchard.introSeen ? '<div class="grove-b">' + btn('הפרדס', '', 'orchard', 'data-act="grove"') + '</div>' : '') +
      '<button type="button" class="parent-b" aria-label="להורים, לחיצה של שתי שניות"><span class="fill"></span>' + icon('lock') + '<span>להורים</span></button>' +
      '<div class="tip">להחזיק לחוץ 2 שניות</div>' +
      '</section>');

    wire(node, {
      play: function () { tap(); go('world'); },
      colony: function () { tap(); go('colony'); },
      grove: function () { tap(); go('grove'); },
      help: function () { tap(); go('help'); },
      sound: function (b) {
        state.settings.sound = !soundOn();
        save();
        Snd.setEnabled(soundOn());
        Snd.unlock();
        $('.f', b).innerHTML = icon(soundOn() ? 'sound' : 'mute');
        setTimeout(tap, 60);
      }
    });

    // parent gate: hold for 2 seconds
    var pb = $('.parent-b', node), fill = $('.fill', pb), tip = $('.tip', node);
    var timer = 0, tipTimer = 0, fillAnim = null;
    function start(e) {
      if (e && e.preventDefault) e.preventDefault();
      if (timer) return;
      if (fill.animate) fillAnim = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 2000, easing: 'linear' });
      timer = setTimeout(function () { timer = 0; go('parent'); }, 2000);
    }
    function stop() {
      if (!timer) return;
      clearTimeout(timer);
      timer = 0;
      if (fillAnim) fillAnim.cancel();
      tip.classList.add('on');
      clearTimeout(tipTimer);
      tipTimer = setTimeout(function () { tip.classList.remove('on'); }, 1800);
    }
    pb.addEventListener('pointerdown', function (e) {
      try { pb.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ }
      start(e);
    });
    pb.addEventListener('pointerup', stop);
    pb.addEventListener('pointercancel', stop);
    pb.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') start(e); });
    pb.addEventListener('keyup', stop);

    return {
      node: node,
      leave: function () { clearTimeout(timer); clearTimeout(tipTimer); }
    };
  };

  // ------------------------------------------------------------------ HERO
  // Name and hair. Opens before the first game, and from the parent screen.
  var HAIR_NAMES = { blond: 'בלונדיני', ginger: 'ג׳ינג׳י', light: 'חום בהיר', brown: 'חום כהה', black: 'שחור', pink: 'ורוד' };
  screens.hero = function (params) {
    var editing = params.from === 'parent';
    var colours = A.hairColours();
    var hair = HAIR_NAMES[state.settings.hair] ? state.settings.hair : 'blond';
    var style = state.settings.hairStyle === 'long' ? 'long' : 'short';
    var node = el('<section class="screen hero-pick">' +
      '<div class="topbar">' + (editing ? iconBtn('back', 'back', 'חזרה') : '') + '<h1>מי יוצא להרפתקה?</h1></div>' +
      '<div class="sheet"><div class="look" aria-hidden="true"></div><div class="form">' +
        '<label class="nm"><span>איך קוראים לך?</span><input type="text" maxlength="' + NAME_MAX + '" placeholder="השם שלך" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" dir="auto"></label>' +
        '<div class="grp"><span id="hc-l">צבע השיער</span><div class="chips" role="radiogroup" aria-labelledby="hc-l">' + colours.map(function (c) {
          return '<button type="button" role="radio" class="hc" data-act="hair" data-v="' + c.id + '" aria-label="' + HAIR_NAMES[c.id] + '" style="--c:' + c.colour + ';--cd:' + c.shade + '">' + icon('check') + '</button>';
        }).join('') + '</div></div>' +
        '<div class="grp"><span id="hs-l">התסרוקת</span><div class="chips" role="radiogroup" aria-labelledby="hs-l">' +
          '<button type="button" role="radio" class="hs" data-act="style" data-v="short">קצר</button><button type="button" role="radio" class="hs" data-act="style" data-v="long">ארוך</button></div></div>' +
        '<p class="priv">השם נשמר רק במכשיר הזה.</p>' +
      '</div></div>' +
      '<div class="nav">' + btn(editing ? 'שמירה' : 'ממשיכים', 'rasp big', null, 'data-act="done"') + '</div></section>');
    var input = $('input', node), look = $('.look', node);
    input.value = heroName();

    function draw(pose) {
      look.innerHTML = A.hero({ pose: pose, hair: hair, style: style });
      $$('.hc', node).forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-v') === hair); });
      $$('.hs', node).forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-v') === style); });
    }
    function bounce() { anim(look, [{ transform: 'scale(.95,.92)' }, { transform: 'scale(1.03,1.05)' }, { transform: 'none' }], 260); }
    input.addEventListener('keydown', function (e) {
      e.stopPropagation(); // typing a name is not a game key
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    });
    wire(node, {
      hair: function (b) { hair = b.getAttribute('data-v'); tap(); draw('cheer'); bounce(); },
      style: function (b) { style = b.getAttribute('data-v'); tap(); draw('cheer'); bounce(); },
      back: function () { tap(); go('parent', params); },
      done: function () {
        state.settings.name = cleanName(input.value);
        state.settings.hair = hair;
        state.settings.hairStyle = style;
        state.settings.heroSeen = true;
        save();
        tap();
        if (editing) go('parent', params); else go(state.settings.helpSeen ? 'home' : 'help');
      }
    });
    draw('idle');
    return { node: node, back: function () { if (editing) go('parent', params); else go('home'); } };
  };

  // ------------------------------------------------------------------ HELP
  // A few picture pages that turn. o: {cls, title, pages: [{title, art, text}], last: label of the last button, done, leave}
  function book(o) {
    var pages = o.pages, at = 0;
    var node = el('<section class="screen help' + (o.cls ? ' ' + o.cls : '') + '">' +
      '<div class="topbar">' + iconBtn('back', 'back', 'חזרה') + '<h1>' + o.title + '</h1></div>' +
      '<div class="leaf"><div class="pic" aria-hidden="true"></div><h2></h2><p></p></div>' +
      '<div class="nav"><div class="dots" aria-hidden="true">' + pages.map(function () { return '<i></i>'; }).join('') + '</div>' +
      btn('הלאה', 'rasp big', null, 'data-act="next"') + '</div></section>');
    var card = $('.leaf', node);

    function show(dir) {
      var p = pages[at];
      $('.pic', node).className = 'pic pg' + (at + 1);
      $('.pic', node).innerHTML = p.art;
      $('h2', card).textContent = p.title;
      $('p', card).textContent = p.text;
      $$('.dots i', node).forEach(function (d, i) { d.classList.toggle('on', i === at); });
      $('.nav .btn .f span', node).textContent = at === pages.length - 1 ? o.last : 'הלאה';
      say(p.title + '. ' + p.text);
      if (dir) anim(card, [{ transform: 'translateX(' + (dir * -5) + '%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, { easing: 'ease-out' });
    }
    function next() {
      tap();
      if (at < pages.length - 1) { at++; show(1); return; }
      o.done();
    }
    function back() {
      tap();
      if (at > 0) { at--; show(-1); return; }
      o.leave();
    }
    wire(node, { next: next, back: back });

    // pages turn like a Hebrew book: a swipe to the right moves on
    var downX = null;
    card.addEventListener('pointerdown', function (e) { downX = e.clientX; });
    card.addEventListener('pointerup', function (e) {
      var dx = downX === null ? 0 : e.clientX - downX;
      downX = null;
      if (dx > 60) { if (at < pages.length - 1) next(); }
      else if (dx < -60 && at > 0) back();
    });
    card.addEventListener('pointercancel', function () { downX = null; });

    show(0);
    return {
      node: node,
      back: back,
      onKey: function (e) {
        if (e.key === 'ArrowLeft') next();
        else if (e.key === 'ArrowRight' && at > 0) back();
      }
    };
  }

  // Four picture pages. Opens by itself the first time, and from the "?" at home.
  screens.help = function () {
    var arrow = '<span class="arr" aria-hidden="true">←</span>';
    function peng(stg, wear) { return '<div class="p">' + A.penguin({ stage: stg, variant: 4, mood: 'happy', wear: wear || null }) + '</div>'; }
    var pages = [
      { title: 'בוחרים אי',
        art: '<div class="i">' + A.island({ table: 5, selected: true, percent: 40 }) + '</div><div class="i">' + A.island({ table: 8, selected: false, percent: 0 }) + '</div>',
        text: 'בכל אי מתרגלים כפולה אחרת. אפשר לבחור אי אחד, או כמה ביחד.' },
      { title: 'עונים על התרגיל',
        art: '<div class="p">' + A.penguin({ stage: 'cracked', variant: 4, mood: 'idle', wear: null }) + '</div>' +
          '<div class="q">' + mx('5 × 2 = <b>10</b>') + '</div><div class="k">' + icon('check') + '</div>' + (waysOn() ? '<div class="k bulb-k">' + icon('bulb') + '</div>' : ''),
        text: 'כותבים את התשובה ולוחצים על ה־✓. טעינו? לא נורא, ממשיכים!' + (waysOn() ? ' הנורה מראה איך עוד מגיעים לאותה תשובה.' : '') },
      { title: 'אוספים פירות יער',
        art: '<div class="b">' + hero('cheer') + '</div><div class="f3">' + A.fruit('rasp') + A.fruit('blue') + A.fruit('gold') + '</div>',
        text: 'תשובה נכונה שווה פירות יער. תשובה מהירה, ישר מהזיכרון, שווה גם פרי זהב! בפירות קונים כובעים וקישוטים.' },
      { title: 'מגדלים פינגווינים',
        art: peng('egg') + arrow + peng('chick') + arrow + peng('adult', 'hat-red'),
        text: 'שתי תשובות מהירות ברצף לאותו תרגיל, ובוקע גוזל. זוכרים אותו בשלושה ימים שונים? הוא גדל ומצטרף למושבה!' }
    ];
    function seen() { state.settings.helpSeen = true; save(); }
    return book({
      title: 'איך משחקים?', pages: pages, last: 'משחקים!',
      done: function () { seen(); go('map'); },
      leave: function () { seen(); go('home'); }
    });
  };

  // ------------------------------------------------------------------ MAP
  function listTables(ts) {
    if (ts.length === 1) return String(ts[0]);
    ts = ts.slice().sort(function (a, b) { return a - b; });
    return ts.slice(0, -1).join(', ') + ' ו־' + ts[ts.length - 1];
  }
  function islandsOf(ts) { return ts.length === 1 ? 'לאי של ' + ts[0] : 'לאיים של ' + listTables(ts); }
  // recommend() may say 'review' with nobody actually waiting, so check before saying so
  function someoneWaits() {
    for (var t = 2; t <= 9; t++) {
      var p = E.tableProgress(state, t, today());
      if (p.due > 0 || p.hungry > 0) return true;
    }
    return false;
  }
  function adviceText(rec) {
    if (rec.reason === 'start') return 'מפליגים ' + islandsOf(rec.tables) + '. שם מחכות הביצים הראשונות!';
    if (rec.reason === 'add' && rec.add) return 'איזה זיכרון! אפשר לצרף גם את האי של ' + rec.add + '.';
    if (rec.reason === 'review') {
      if (someoneWaits()) return 'יש פינגווינים שמחכים לביקור. חוזרים ' + islandsOf(rec.tables) + '!';
      return rec.tables.length > 1 ? 'היום מערבבים כמה איים ביחד. ככה הזיכרון מתחזק!' : 'מפליגים שוב ' + islandsOf(rec.tables) + '. ככה הזיכרון מתחזק!';
    }
    return 'ממשיכים ' + islandsOf(rec.tables) + '. עוד קצת והביצים בוקעות!';
  }

  screens.map = function () {
    var day = today();
    var rec = E.recommend(state, day);
    var chosen = {};
    rec.tables.forEach(function (t) { chosen[t] = true; });
    if (rec.add) chosen[rec.add] = true;
    var recommended = {};
    if (rec.reason === 'add' && rec.add) recommended[rec.add] = true;
    else rec.tables.forEach(function (t) { recommended[t] = true; });
    var percent = {};
    for (var t = 2; t <= 9; t++) percent[t] = E.tableProgress(state, t, day).percent;

    var cells = '';
    for (t = 2; t <= 9; t++) {
      cells += '<button type="button" class="isle' + (chosen[t] ? ' on' : '') + '" data-act="isle" data-t="' + t +
        '" aria-pressed="' + !!chosen[t] + '" aria-label="האי של ' + t + '"><span class="pic">' +
        (recommended[t] ? '<span class="glow"></span>' : '') +
        '<span class="art">' + A.island({ table: t, selected: !!chosen[t], percent: percent[t] }) + '</span>' +
        '</span></button>';
    }
    var node = el('<section class="screen map">' +
      '<div class="topbar">' + iconBtn('back', 'home', 'חזרה') + '<h1>לאן מפליגים?</h1><span class="grow"></span>' + purse() + '</div>' +
      '<div class="say"><span class="who">' + hero('think') + '</span><p>' + adviceText(rec) + '</p></div>' +
      '<div class="isles">' + cells + '</div>' +
      '<div class="go">' + btn('יוצאים לדרך!', 'rasp big', null, 'data-act="go"') + '</div></section>');
    var goBtn = $('.go .btn', node);

    function picked() {
      var ts = [];
      for (var i = 2; i <= 9; i++) if (chosen[i]) ts.push(i);
      return ts;
    }
    var suggested = picked().join();
    function sync() {
      var ts = picked();
      goBtn.disabled = !ts.length;
      $('.say p', node).textContent = !ts.length ? 'בוחרים אי אחד או יותר.'
        : ts.join() === suggested ? adviceText(rec)
        : ts.length > 4 ? 'וואו, מערבבים ' + ts.length + ' איים!'
        : 'מפליגים ' + islandsOf(ts) + '!';
    }
    wire(node, {
      home: function () { tap(); go('world'); },
      isle: function (b) {
        var n = Number(b.getAttribute('data-t'));
        chosen[n] = !chosen[n];
        tap();
        b.classList.toggle('on', chosen[n]);
        b.setAttribute('aria-pressed', chosen[n]);
        $('.art', b).innerHTML = A.island({ table: n, selected: chosen[n], percent: percent[n] });
        sync();
      },
      go: function () {
        var tables = picked();
        if (tables.length) { Snd.play('slide'); go('round', { tables: tables }); }
      }
    });
    sync();
    return { node: node, back: function () { go('world'); } };
  };

  // ------------------------------------------------------------------ ROUND
  var GONE = {}; // thrown to unwind the flow after the child leaves

  // ---- the keypad
  function keysHtml() {
    return ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'erase', '0', 'ok'].map(function (k) {
      var cls = k === 'erase' || k === 'ok' ? ' ' + k : '';
      var inner = k === 'erase' ? icon('erase') : k === 'ok' ? icon('check') : k;
      var label = k === 'erase' ? 'מחיקה' : k === 'ok' ? 'בדיקה' : k;
      return '<button type="button" class="key' + cls + '" data-k="' + k + '" aria-label="' + label + '"><span class="f">' + inner + '</span></button>';
    }).join('');
  }
  // o: {press: function (k, ts) with k '0'-'9', 'erase' or 'ok', locked: function () -> is input closed now}
  // -> a handler for the physical keyboard, true when the key was one of ours
  function keypad(pad, o) {
    // the browser's own timestamp is when the finger landed, not when we got to it
    function stamp(e) {
      var now = performance.now();
      return e.timeStamp > 0 && e.timeStamp <= now && now - e.timeStamp < 500 ? e.timeStamp : now;
    }
    function flash(key) {
      key.classList.add('down');
      clearTimeout(key._t);
      key._t = setTimeout(function () { key.classList.remove('down'); }, 110);
    }
    pad.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var key = e.target.closest('.key');
      if (!key || (e.button && e.pointerType === 'mouse')) return;
      flash(key);
      if (!o.locked()) tap();
      o.press(key.getAttribute('data-k'), stamp(e));
    });
    // screen readers and switch devices send a click without a pointer
    pad.addEventListener('click', function (e) {
      if (e.detail !== 0) return;
      var key = e.target.closest('.key');
      if (key) { flash(key); o.press(key.getAttribute('data-k'), stamp(e)); }
    });
    return function (e) {
      var k = /^[0-9]$/.test(e.key) ? e.key : e.key === 'Backspace' || e.key === 'Delete' ? 'erase' : e.key === 'Enter' ? 'ok' : null;
      if (!k) return false;
      e.preventDefault();
      if (e.repeat) return true;
      var key = $('.key[data-k="' + k + '"]', pad);
      if (key) flash(key);
      if (!o.locked()) tap();
      o.press(k, stamp(e));
      return true;
    };
  }

  // the lip of the keypad shelf, one drawing per orientation. c: {face: 3 stops, lip, under, edge}
  var ICE = { face: ['#4fa3bb', '#23708a', '#134a62'], lip: '#f4f7ff', under: '#cfd6f2', edge: '#a9dbe6' };
  function shelf(portrait, c) {
    c = c || ICE;
    if (portrait) {
      return '<svg viewBox="0 0 800 600" preserveAspectRatio="none"><defs><linearGradient id="pad-g" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="' + c.face[0] + '"/><stop offset=".45" stop-color="' + c.face[1] + '"/><stop offset="1" stop-color="' + c.face[2] + '"/></linearGradient></defs>' +
        '<path d="M0 42 L90 30 L190 48 L300 28 L420 46 L540 26 L660 46 L800 30 V600 H0Z" fill="url(#pad-g)"/>' +
        '<path d="M0 0H800V34C770 58 742 62 706 46 668 30 640 66 596 58 552 50 540 34 494 44 444 56 420 74 372 58 330 44 306 40 262 54 216 70 184 66 148 48 110 32 60 66 0 46Z" fill="' + c.lip + '"/>' +
        '<path d="M0 46C60 66 110 32 148 48 184 66 216 70 262 54 306 40 330 44 372 58 420 74 444 56 494 44 540 34 552 50 596 58 640 66 668 30 706 46 742 62 770 58 800 34V44C770 68 742 72 706 56 668 40 640 76 596 68 552 60 540 44 494 54 444 66 420 84 372 68 330 54 306 50 262 64 216 80 184 76 148 58 110 42 60 76 0 56Z" fill="' + c.under + '"/></svg>';
    }
    return '<svg viewBox="0 0 400 800" preserveAspectRatio="none"><defs><linearGradient id="pad-g" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="' + c.face[0] + '"/><stop offset=".3" stop-color="' + c.face[1] + '"/><stop offset="1" stop-color="' + c.face[2] + '"/></linearGradient></defs>' +
      '<path d="M26 0 L14 120 L34 236 L12 372 L30 500 L10 640 L24 800 H400 V0Z" fill="url(#pad-g)"/>' +
      '<path d="M26 0 L14 120 L34 236 L12 372 L30 500 L10 640 L24 800 H40 L30 640 L52 500 L32 372 L56 236 L34 120 L44 0Z" fill="' + c.edge + '" opacity=".75"/>' +
      '<path d="M8 0H400V14C372 34 344 30 316 20 284 10 262 34 226 30 190 26 172 10 138 20 104 32 84 34 60 24 40 16 20 26 8 18Z" fill="' + c.lip + '"/></svg>';
  }

  // ---- the ride: a vehicle runs from stop to stop, and everyone met on the way walks behind it.
  // stage holds .actors > .parade + .sled > .in. o: {member: function (m) -> svg, sound, dust, rolling: class while it moves, dead: function ()}
  var GLIDE = 'cubic-bezier(.4,.05,.25,1)';
  function Ride(stage, o) {
    var actors = $('.actors', stage), sled = $('.sled', stage), sledIn = $('.sled .in', stage), paradeEl = $('.parade', stage);
    var parade = []; // {id, stage, node}, index 0 is nearest the sled
    var L = {};
    var ride = { parade: parade, sled: sled, stop: null };
    function moving(ms) {
      if (!o.rolling) return;
      sled.classList.add(o.rolling);
      clearTimeout(sled._t);
      sled._t = setTimeout(function () { sled.classList.remove(o.rolling); }, ms);
    }

    // l: {w, h, ph: height of a penguin or a cat, base: feet line, stopX, sledX, sledW, paradeX}, in stage px
    ride.place = function (l) {
      L = l;
      var st = stage.style;
      st.setProperty('--sw', l.w / 100 + 'px');
      st.setProperty('--sh', l.h / 100 + 'px');
      st.setProperty('--ph', l.ph.toFixed(1) + 'px');
      st.setProperty('--base', l.base.toFixed(1) + 'px');
      sled.style.transform = 'translate3d(' + l.sledX + 'px,0,0)';
      if (ride.stop) ride.stop.style.transform = 'translate3d(' + l.stopX + 'px,0,0)';
      line();
    };

    // ---- parade behind the sled
    function slot(i, n) {
      var mw = L.ph * 0.46;
      var avail = L.w - L.paradeX - mw * 0.86;
      var gap = n > 1 ? Math.min(mw * 0.66, avail / (n - 1)) : 0;
      var row = i % 3;
      return {
        x: L.paradeX + i * gap,
        y: -[0.02, 0.24, 0.13][row] * L.ph,
        s: [1, 0.84, 0.92][row],
        z: 100 - [0, 60, 30][row] - i
      };
    }
    function slotCss(p) { return 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) scale(' + p.s + ')'; }
    function line(shift) {
      var n = parade.length + (shift || 0);
      parade.forEach(function (m, i) {
        var p = slot(i + (shift || 0), n);
        m.node.style.transform = slotCss(p);
        m.node.style.zIndex = p.z;
      });
    }
    function addMember(m) {
      var node = m.node = el('<div class="member"><div class="in">' + o.member(m) + '</div></div>');
      node.style.transition = 'none';
      parade.unshift(m);
      paradeEl.appendChild(node);
      line();
      void node.offsetWidth;
      node.style.transition = '';
    }

    // put something at the stop: an egg, a penguin, a tree
    ride.wait = function (node) {
      ride.stop = node;
      node.style.transform = 'translate3d(' + L.stopX + 'px,0,0)';
      actors.appendChild(node);
      return node;
    };

    // the first arrival: in from the right, up to the stop
    ride.arrive = function (ms) {
      anim(sled, [{ transform: 'translate3d(' + (L.w + L.sledW) + 'px,0,0)' }, { transform: 'translate3d(' + L.sledX + 'px,0,0)' }], ms, { easing: 'cubic-bezier(.2,.7,.25,1)' });
      World.travel(L.w * 0.5, ms, 'cubic-bezier(.2,.7,.25,1)');
      Snd.play(o.sound);
      moving(ms * 0.8);
    };

    // on to the next stop. left: what stays behind here; next: function () -> what waits there, or null when the ride is over
    ride.travel = function (ms, left, next) {
      var d = L.w * 1.02;
      World.travel(d, ms, GLIDE);
      Snd.play(o.sound);
      paradeEl.classList.add('walk');
      moving(ms);
      anim(sledIn, [
        { transform: 'rotate(0) translateY(0)' }, { transform: 'rotate(-3deg) translateY(-3%)', offset: 0.25 },
        { transform: 'rotate(1.5deg) translateY(0)', offset: 0.6 }, { transform: 'rotate(0) translateY(0)' }
      ], ms, { easing: 'ease-in-out' });
      if (!calm()) {
        for (var i = 0; i < 5; i++) {
          var from = centre(sled, 0.75 + Math.random() * 0.2, 0.96);
          fly(o.dust, from, { x: from.x + L.ph * (0.4 + Math.random() * 0.5), y: from.y - L.ph * 0.05 * i },
            { ms: 330, delay: 40 + i * 70, lift: L.ph * 0.12, s0: 0.12, s1: 0.3 });
        }
      }
      if (left) {
        left.style.zIndex = 1;
        left.style.transform = 'translate3d(' + (L.stopX + d) + 'px,0,0)';
        anim(left, [{ transform: 'translate3d(' + L.stopX + 'px,0,0)' }, { transform: 'translate3d(' + (L.stopX + d) + 'px,0,0)' }], ms, { easing: GLIDE });
        setTimeout(function () { left.remove(); }, ms + 30);
      }
      if (next) {
        anim(ride.wait(next()), [{ transform: 'translate3d(' + (L.stopX - d) + 'px,0,0)' }, { transform: 'translate3d(' + L.stopX + 'px,0,0)' }], ms, { easing: GLIDE });
      }
      setTimeout(function () { paradeEl.classList.remove('walk'); }, ms);
    };

    // the one just fed hops over the sled into the front of the parade. mover: its node, standing at x; m: {id, stage}
    ride.hop = function (mover, m, ms, x) {
      line(1);
      var p = slot(0, parade.length + 1);
      var k = 0.575 * p.s;
      var w = L.ph * 0.8, dx = p.x + L.ph * 0.23 - (x + w / 2), frames = [];
      for (var i = 0; i <= 12; i++) {
        var t = i / 12;
        var y = p.y * t - Math.sin(Math.PI * t) * L.ph * 0.95;
        frames.push({ transform: 'translate3d(' + (x + dx * t).toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + Math.round(-14 * Math.sin(Math.PI * t)) + 'deg) scale(' + (1 + (k - 1) * t).toFixed(3) + ')' });
      }
      mover.style.transformOrigin = '50% 100%';
      mover.style.zIndex = 9;
      var a = anim(mover, frames, ms, { easing: 'ease-in-out', fill: 'forwards' });
      setTimeout(function () {
        if (o.dead()) return;
        addMember(m);
        if (a) a.cancel();
        mover.remove();
      }, calm() ? 0 : ms);
    };
    return ride;
  }

  // a happy dance on the spot
  function dance(node, ms) {
    anim(node, [
      { transform: 'translateY(0) scale(1.06,.92)' }, { transform: 'translateY(-16%) scale(.96,1.05) rotate(-7deg)', offset: 0.3 },
      { transform: 'translateY(0) scale(1.06,.93)', offset: 0.55 }, { transform: 'translateY(-10%) rotate(7deg)', offset: 0.78 }, { transform: 'none' }
    ], ms, { easing: 'ease-in-out' });
  }

  // A short celebration over the whole round. o: {title, rays, before, after: svg, eq: html, said, sound, kinds: what bursts out,
  // alive: throws when the child has left}
  async function party(node, o) {
    var rays = '';
    for (var r = 0; r < 12; r++) rays += '<path d="M0 0L-11 -100H11Z" transform="rotate(' + r * 30 + ')"/>';
    var p = el('<div class="party"><span class="veil"></span><span class="rays"><svg viewBox="-100 -100 200 200"><g fill="' +
      o.rays + '" opacity=".3">' + rays + '</g></svg></span>' +
      '<h2>' + o.title + '</h2>' +
      '<div class="peng">' + o.before + '</div>' +
      '<div class="eq">' + o.eq + '</div></div>');
    node.appendChild(p);
    say(o.said);
    var peng = $('.peng', p), title = $('h2', p), eqn = $('.eq', p);
    anim(p, [{ opacity: 0 }, { opacity: 1 }], 160, { fade: true });
    anim(title, [{ opacity: 0 }, { opacity: 0 }], 520, { fade: true });
    Snd.play(o.sound);
    anim(peng, [
      { transform: 'scale(.5)' }, { transform: 'scale(1)', offset: 0.35 }, { transform: 'rotate(-8deg)', offset: 0.5 },
      { transform: 'rotate(8deg)', offset: 0.65 }, { transform: 'rotate(-9deg)', offset: 0.8 }, { transform: 'scale(1.1,.9)' }
    ], 500, { easing: 'ease-in-out' });
    var skip = new Promise(function (ok) { setTimeout(function () { p.addEventListener('pointerdown', ok, { once: true }); }, 900); });
    await sleep(500); o.alive();
    peng.innerHTML = o.after;
    burst(centre(peng), o.kinds, 16, Math.min(size.w, size.h) * 0.5, 1050, true);
    anim(peng, [{ transform: 'scale(.7,.6)' }, { transform: 'translateY(-14%) scale(1.12,1.16)', offset: 0.35 }, { transform: 'scale(1.06,.93)', offset: 0.62 }, { transform: 'none' }], 620);
    anim(title, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 320);
    anim(eqn, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 460, { delay: 320 });
    await Promise.race([sleep(1600), skip]); o.alive();
    var out = anim(p, [{ opacity: 1 }, { opacity: 0 }], 150, { fade: true, fill: 'forwards' });
    setTimeout(function () { if (out) out.cancel(); p.remove(); }, 150);
  }

  // leaving a round always asks first. dead: function () -> has the round been left already
  function askExit(dead) {
    if (openModal) return;
    tap();
    modal({
      title: 'לעצור כאן?',
      html: '<p>כל מה שנאסף כבר נשמר.</p>',
      buttons: [{ label: 'ממשיכים', cls: 'rasp', value: 'stay' }, { label: 'הביתה', cls: '', icon: 'home', value: 'home' }]
    }).then(function (v) { if (v === 'home' && !dead()) go('home'); });
  }

  // runs the flow of a round; leaving unwinds it quietly, and a bug never strands the child
  function run(promise, dead) {
    promise.catch(function (e) { if (e !== GONE) { console.error(e); if (!dead()) go('home'); } });
  }

  screens.round = function (params) {
    var dead = false;
    var tables = params.tables && params.tables.length ? params.tables : E.recommend(state, today()).tables;
    var round = E.startRound(state, { tables: tables, day: today(), rng: Math.random });
    var total = E.ROUND_LENGTH;
    var berriesBefore = state.berries;

    var q = null;
    var mode = 'locked'; // locked | answer | copy
    var typed = '';
    var t0 = 0;
    var firstAt = null;
    var interrupted = false;
    var stageNow = 'egg';
    var waiter = null;   // resolves when the child finishes the copy step
    var solved = null;   // the last answered exercise, for the bulb button
    var paradeLog = [];  // for the end screen
    var L = {};

    var trailHtml = '';
    for (var i = 0; i < total; i++) trailHtml += '<i></i>';

    var node = el('<section class="screen round">' +
      '<div class="stage">' +
        '<div class="hud">' + iconBtn('home', 'exit', 'יציאה') + '<div class="trail" aria-hidden="true">' + trailHtml + '</div>' + purse() + '</div>' +
        '<div class="bulb">' + iconBtn('bulb', 'ways', 'איך עוד מגיעים לתשובה האחרונה', 'gold') + '</div>' +
        '<div class="actors"><div class="parade ba-still"></div><div class="sled"><div class="in">' + hero('sled') + '</div></div></div>' +
        '<div class="bubble"><div class="b-note"></div><bdi dir="ltr" class="b-eq wait"></bdi><div class="b-hint"></div>' +
          '<span class="tail"><svg viewBox="0 0 50 38" preserveAspectRatio="none"><path d="M4 0H48C40 10 22 26 6 37 9 24 8 12 4 0Z" fill="#fff"/></svg></span></div>' +
      '</div>' +
      '<div class="pad"><div class="ice"></div><div class="keys">' + keysHtml() + '</div></div>' +
      '</section>');

    var stage = $('.stage', node), sled = $('.sled', node);
    var bubble = $('.bubble', node), note = $('.b-note', node), eq = $('.b-eq', node);
    var hintEl = $('.b-hint', node), pad = $('.pad', node), purseB = $('.purse b', node), trail = $$('.trail i', node);
    var ride = Ride(stage, {
      member: function (m) { return penguin(m.id, m.stage, 'happy'); },
      sound: 'slide', dust: 'puff', dead: isDead
    });

    function isDead() { return dead; }
    function alive() { if (dead) throw GONE; }
    function pause(ms) { return sleep(ms).then(alive); }

    function layout() {
      var w = stage.clientWidth, h = stage.clientHeight;
      var ph = Math.min(h * 0.31, w * 0.29);
      var base = h * (size.portrait ? 0.07 : 0.085);
      var hudH = 86 * size.k;
      var room = h - base - ph - hudH;
      // the exercise is the star: as large as the space above the penguin allows,
      // leaving room for the hint lines so nothing jumps when they appear
      var eqSize = Math.min(w * 0.135, room * 0.36);
      L = { w: w, h: h, ph: ph, base: base, stopX: w * 0.045, sledX: w * 0.045 + ph * 0.86 };
      L.sledW = ph * 1.36;
      L.paradeX = L.sledX + L.sledW * 0.97;
      var st = stage.style;
      st.setProperty('--eq', eqSize.toFixed(1) + 'px');
      st.setProperty('--eq-s', (eqSize * 0.68).toFixed(1) + 'px'); // when an explanation shares the bubble
      st.setProperty('--gap', (eqSize * 0.38).toFixed(1) + 'px');
      ride.place(L);
      $('.ice', pad).innerHTML = shelf(size.portrait);
    }

    // ---- the penguin (or egg) waiting at the stop
    function makeStop() {
      var v = view(q.factId);
      stageNow = v.stage;
      return el('<div class="stop"><div class="in">' + penguin(q.factId, v.stage, moodOf(v)) + '</div></div>');
    }
    function redrawStop(stg, mood) { $('.in', ride.stop).innerHTML = penguin(q.factId, stg, mood); }

    // ---- bubble
    function drawSlot(cls) {
      var s = $('.slot', eq);
      if (!s) return;
      if (mode === 'copy') {
        var ans = String(q.answer), h = '';
        for (var i = 0; i < ans.length; i++) h += '<span class="dg' + (i < typed.length ? ' in' : '') + '">' + ans[i] + '</span>';
        s.innerHTML = h;
        s.className = 'slot has copy';
        return;
      }
      s.innerHTML = typed ? '<span>' + typed + '</span>' : '<span class="caret"></span>';
      s.className = 'slot' + (typed ? ' has' : '') + (cls ? ' ' + cls : '');
    }
    function showBubble() {
      note.textContent = q.visitor ? 'אורח בא לבקר!' : '';
      hintEl.innerHTML = '';
      bubble.classList.remove('packed');
      eq.classList.add('wait');
      eq.innerHTML = '<span>' + q.left + '</span><span class="op">×</span><span>' + q.right + '</span><span class="op">=</span><span class="slot"><span class="caret"></span></span>';
      bubble.style.opacity = 1;
      anim(bubble, [{ transform: 'scale(.35)', opacity: 0 }, { transform: 'scale(1.05)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], 140, { easing: 'ease-out' });
    }
    function hideBubble() {
      bubble.style.opacity = 0;
      anim(bubble, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.6)', opacity: 0 }], 110, { easing: 'ease-in' });
    }
    function showHint(h, caption) {
      if (!h || !h.steps || !h.steps.length) return;
      bubble.classList.add('packed');
      hintEl.innerHTML = (caption ? '<div class="cap">' + caption + '</div>' : '') + '<div class="steps">' + waysSteps(h) + '</div>';
      $$('.stp', hintEl).forEach(function (n, i) {
        n.style.opacity = 1;
        anim(n, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 240, { delay: 180 + i * 420, fill: 'backwards', fade: true });
      });
    }

    // ---- one question: slide in, open the bubble, start the clock
    async function present(first) {
      eq.classList.add('wait');
      showBubble();
      await pause(first ? 190 : 130);
      trail.forEach(function (n, i) { n.classList.toggle('now', i === q.index); });
      typed = '';
      firstAt = null;
      await frame(); alive();
      interrupted = !!openModal; // the exit question may be covering it
      // the exercise and the live keypad arrive in the same frame
      eq.classList.remove('wait');
      mode = 'answer';
      t0 = performance.now();
      say(q.left + ' כפול ' + q.right);
      await frame(); alive();
      if (mode === 'answer' && firstAt === null) t0 = performance.now(); // that frame is now on screen
    }

    function markTrail(grade) {
      var spot = trail[q.index];
      if (!spot) return;
      spot.className = 'done';
      spot.innerHTML = A.fruit(grade === 'fluent' ? 'gold' : grade === 'slow' ? 'straw' : 'blue');
      anim(spot, [{ transform: 'scale(.2)' }, { transform: 'scale(1.5)', offset: 0.6 }, { transform: 'scale(1)' }], 320);
    }

    function feed(res) {
      var from = centre(sled, 0.81, 0.62), to = centre(ride.stop, 0.5, 0.45); // out of the basket
      var golden = res.grade === 'fluent';
      var kinds = golden ? ['straw', 'blue', 'gold'] : ['rasp', 'blue'];
      kinds.forEach(function (k, i) {
        fly(k, from, to, { ms: 340, delay: i * 55, lift: L.ph * (0.55 + i * 0.12), s0: 0.6, s1: 0.5, spin: -200 });
      });
      countUp(purseB, state.berries - res.berries, state.berries, 420);
      if (golden) {
        var spot = trail[q.index];
        setTimeout(function () { if (!dead && spot) burst(centre(spot), ['gold'], 4, 46 * size.k, 380); }, 90);
      }
      return 340 + (kinds.length - 1) * 55;
    }

    async function celebrate(res) {
      var joined = res.joined, title = joined ? 'מצטרף למושבה!' : 'בקע גוזל!', product = FACT[res.factId].product;
      await party(node, {
        title: title, rays: joined ? '#ffc23d' : '#7fe0c3',
        before: penguin(res.factId, joined ? 'chick' : 'cracked', 'happy'), after: penguin(res.factId, res.stageAfter, 'happy'),
        eq: mx(q.left + ' × ' + q.right + ' = ' + product), said: title + ' ' + q.left + ' כפול ' + q.right + ' זה ' + product,
        sound: joined ? 'join' : 'hatch', kinds: ['straw', 'gold', 'blue', 'rasp'], alive: alive
      });
    }

    // ---- what happens after the check key
    async function resolve(res) {
      mode = 'locked';
      markTrail(res.grade);
      if (res.correct) {
        drawSlot(res.grade === 'fluent' ? 'gold' : 'good');
        Snd.play(res.grade === 'fluent' ? 'golden' : 'correct');
        paradeLog.unshift({ id: res.factId, stage: res.stageAfter });
        var ms = feed(res);
        await pause(ms * 0.7);
        redrawStop(res.hatched ? res.stageBefore : res.stageAfter, 'happy');
        dance($('.in', ride.stop), 260);
        if (res.hatched || res.joined) {
          await pause(200);
          hideBubble();
          await celebrate(res);
          redrawStop(res.stageAfter, 'happy');
        } else {
          // right is right: slow answers get the same warmth and a moment longer to look, never a stop
          if (res.grade !== 'fluent') note.textContent = 'נכון!';
          await pause(res.grade === 'fluent' ? 180 : 620);
          hideBubble();
        }
        var fed = ride.stop;
        ride.stop = null;
        ride.hop(fed, { id: q.factId, stage: res.stageAfter }, 400, L.stopX);
        await pause(40);
        await onward(null);
      } else {
        Snd.play('oops');
        note.textContent = 'כמעט! כותבים ' + q.answer + ' וממשיכים';
        say('כמעט! ' + q.left + ' כפול ' + q.right + ' זה ' + q.answer);
        typed = '';
        mode = 'copy';
        drawSlot();
        mode = 'locked';
        anim($('.slot', eq), [{ transform: 'scale(.8)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 300);
        redrawStop(res.stageAfter, moodOf(view(q.factId)));
        if (res.showHint) showHint(res.hint, waysTitle(q.answer));
        await pause(280); // so a quick extra tap is not taken as the copy
        await waitFor('copy');
        $('.slot', eq).className = 'slot has good';
        Snd.play('correct');
        await pause(520);
        hideBubble();
        var left = ride.stop;
        ride.stop = null;
        await onward(left);
      }
    }

    function waitFor(m) {
      return new Promise(function (ok) {
        mode = m;
        waiter = ok;
      }).then(function () {
        waiter = null;
        alive();
        mode = 'locked';
      });
    }

    async function onward(leftBehind) {
      q = E.nextQuestion(state, round, { day: today(), rng: Math.random });
      var ms = 500;
      ride.travel(ms, leftBehind, q && makeStop);
      await pause(q ? ms - 30 : ms + 250);
      if (q) { await present(false); return; }
      var sum = E.finishRound(state, round, { day: today(), now: Date.now() });
      save();
      go('end', { summary: sum, parade: paradeLog, tables: tables, gained: state.berries - berriesBefore });
    }

    // ---- input
    function refuse() {
      anim($('.slot', eq), [{ transform: 'translateX(0)' }, { transform: 'translateX(-7%)' }, { transform: 'translateX(7%)' }, { transform: 'translateX(0)' }], 170);
    }
    function press(k, ts) {
      if (mode === 'copy') {
        if (k === 'erase' || k === 'ok') return;
        if (String(q.answer)[typed.length] !== k) { refuse(); return; }
        typed += k;
        drawSlot();
        if (typed.length === String(q.answer).length && waiter) { mode = 'locked'; waiter(); }
        return;
      }
      if (mode !== 'answer') return;
      if (k === 'erase') { typed = typed.slice(0, -1); drawSlot(); return; }
      if (k === 'ok') {
        if (!typed) { refuse(); return; }
        submit(ts);
        return;
      }
      if (typed.length >= 2) { refuse(); return; }
      if (firstAt === null) firstAt = ts;
      typed = typed === '0' ? k : typed + k;
      drawSlot();
    }
    function submit(ts) {
      var firstMs = Math.max(0, Math.round((firstAt === null ? ts : firstAt) - t0));
      var totalMs = Math.max(firstMs, Math.round(ts - t0));
      mode = 'locked';
      var res = E.submit(state, round, {
        answer: Number(typed), firstKeyMs: firstMs, totalMs: totalMs, interrupted: interrupted, day: today(), now: Date.now()
      });
      if (!res) { mode = 'answer'; return; } // no open question
      save();
      offerWays();
      debug.lastAnswer = { factId: res.factId, answer: Number(typed), firstKeyMs: firstMs, totalMs: totalMs, interrupted: interrupted, grade: res.grade };
      run(resolve(res), isDead);
    }

    var onKey = keypad(pad, { press: press, locked: function () { return mode === 'locked'; } });

    wire(node, {
      ways: openWays,
      exit: leaveRound
    });
    // The bulb always belongs to the last answered exercise, so a quick answer never has to wait for it
    function offerWays() {
      solved = { left: q.left, right: q.right, answer: q.answer };
      if (!waysOn()) return;
      var b = $('.bulb', node);
      b.classList.add('on');
      anim(b, [{ transform: 'scale(.8)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], 260);
    }
    function openWays() {
      if (openModal || !solved || !waysOn()) return;
      if (mode === 'answer') interrupted = true; // looking is free: this question is not timed any more
      tap();
      modal({
        title: waysTitle(solved.answer),
        html: '<div class="fact">' + fact(solved.left, solved.right, solved.answer) + '</div><div class="ways">' + waysSteps(E.hint(solved.left, solved.right)) + '</div>',
        buttons: [{ label: 'ממשיכים', cls: 'gold', value: null }]
      });
    }
    function leaveRound() {
      if (mode === 'answer' && !openModal) interrupted = true;
      askExit(isDead);
    }
    function onHide() { if (document.hidden && mode === 'answer') interrupted = true; }
    document.addEventListener('visibilitychange', onHide);

    return {
      node: node,
      enter: function () {
        layout();
        World.measure();
        q = E.nextQuestion(state, round, { day: today(), rng: Math.random });
        if (!q) { go('home'); return; }
        ride.wait(makeStop());
        ride.arrive(800); // the hero slides in from the right and stops at the first egg
        run(pause(820).then(function () { return present(true); }), isDead);
      },
      leave: function () {
        dead = true;
        document.removeEventListener('visibilitychange', onHide);
      },
      back: leaveRound,
      onResize: layout,
      onKey: onKey,
      peek: function () { return { q: q, mode: mode, typed: typed, parade: ride.parade.length, t0: t0 }; }
    };
  };

  // ------------------------------------------------------------------ ROUND END
  screens.end = function (p) {
    var s = p.summary || { correct: 0, fluent: 0, total: 14, berries: 0, bonus: 0, hatched: [], joined: [], tablesCompleted: [] };
    var parade = p.parade || [];
    var gained = p.gained != null ? p.gained : s.berries;
    var news = s.joined.map(function (id) { return { id: id, stage: 'adult', text: 'הצטרף למושבה!' }; })
      .concat(s.hatched.filter(function (id) { return s.joined.indexOf(id) < 0; }).map(function (id) { return { id: id, stage: 'chick', text: 'בקע מהביצה!' }; }));
    var title = s.tablesCompleted && s.tablesCompleted.length
      ? 'כל הפינגווינים מהאי של ' + listTables(s.tablesCompleted) + ' במושבה!'
      : news.length ? 'יש חברים חדשים!' : 'איזה מצעד' + (heroName() ? ', ' + esc(heroName()) : '') + '!';

    var node = el('<section class="screen end">' +
      '<h1>' + title + '</h1>' +
      '<div class="haul"><span class="chip">' + A.fruit('straw') + '<b class="n">' + gained + '</b> פירות יער בסל</span>' +
        (s.fluent ? '<span class="chip">' + A.fruit('gold') + '<b>' + s.fluent + '</b> ' + (s.fluent === 1 ? 'תשובה ישר מהזיכרון' : 'תשובות ישר מהזיכרון') + '</span>' : '') + '</div>' +
      (news.length ? '<div class="news' + (news.length > 5 ? ' many' : '') + '" style="--fit:' + (size.portrait ? 0.84 : clamp(3.7 / news.length, 0.55, 1)).toFixed(2) + '">' + news.map(function (n) {
        var f = FACT[n.id];
        return '<div class="newbie">' + penguin(n.id, n.stage, 'happy') + '<div><small>' + n.text + '</small>' + mx(f.a + ' × ' + f.b + ' = ' + f.product) + '</div></div>';
      }).join('') + '</div>' : '') +
      '<div class="march"></div>' +
      '<div class="acts">' + btn('עוד סיבוב', 'rasp big', null, 'data-act="again"') + btn('למושבה', '', 'colony', 'data-act="colony"') + iconBtn('home', 'home', 'הביתה') + '</div>' +
      '</section>');
    var march = $('.march', node);

    function drawMarch(first) {
      var w = size.w, h = march.clientHeight || size.h * 0.3;
      var bh = Math.min(h, w * 0.34);
      var bw = bh * 200 / 260;
      var x0 = w * 0.03 + bw * 0.92;
      var ph = Math.min(bh * 0.72, w * 0.2), pw = ph * 0.8;
      var gap = parade.length > 1 ? Math.min(pw * 0.8, (w * 0.98 - x0 - pw) / (parade.length - 1)) : 0;
      var html = '<div class="b" style="left:' + (w * 0.03).toFixed(0) + 'px;height:' + bh.toFixed(0) + 'px;z-index:60">' + hero('cheer') + '</div>';
      parade.forEach(function (m, i) {
        var row = i % 2;
        html += '<div class="m" style="left:' + (x0 + i * gap).toFixed(0) + 'px;height:' + (ph * (row ? 0.86 : 1)).toFixed(0) + 'px;bottom:' + (row ? ph * 0.26 : 0).toFixed(0) +
          'px;z-index:' + (50 - row * 25 - i) + '">' + penguin(m.id, m.stage, 'happy') + '</div>';
      });
      march.innerHTML = html;
      if (first) {
        $$('.m', march).forEach(function (n, i) {
          anim(n, [{ transform: 'translateX(' + w * 0.6 + 'px)', opacity: 0 }, { transform: 'translateX(0) translateY(-14%)', opacity: 1, offset: 0.8 }, { transform: 'none', opacity: 1 }], 520, { delay: 100 + i * 45, fill: 'backwards' });
        });
      }
    }

    wire(node, {
      again: function () { tap(); go('round', { tables: p.tables || state.lastTables }); },
      colony: function () { tap(); go('colony'); },
      home: function () { tap(); go('home'); }
    });
    return {
      node: node,
      enter: function () {
        drawMarch(true);
        Snd.play('finish');
        countUp($('.haul .n', node), 0, gained, 700);
      },
      onResize: function () { drawMarch(false); }
    };
  };

  // ------------------------------------------------------------------ COLONY
  // decor spots: x centre in % of the field; feet line below the snow line and height in % of the field
  var DECOR = {
    lights: { x: 50, y: 2, h: 30, wide: true },
    igloo: { x: 14, y: 5, h: 40 },
    slide: { x: 86, y: 6, h: 44 },
    snowman: { x: 33, y: 5, h: 30 },
    bush: { x: 67, y: 5, h: 22 },
    sled: { x: 50, y: 6, h: 24 }
  };

  // What was bought, standing on its spots. w, h: the field; horizon: where the ground begins in it
  function decorate(spots, owned, art, w, h, horizon) {
    var html = '';
    Object.keys(spots).forEach(function (id) {
      if (!owned(id)) return;
      var d = spots[id], s = Math.min(h * d.h / 100, w * 0.3), foot = horizon + h * d.y / 100;
      if (d.wide) {
        // neighbours share a pole: poles sit at 13 and 107 of the 120-wide drawing
        var pitch = 94 / 120, n = Math.max(2, Math.round(w / (s * pitch)));
        s = w / (n * pitch);
        for (var i = 0; i < n; i++) {
          html += '<div class="decor" style="left:' + ((i * pitch - 13 / 120) * s).toFixed(1) + 'px;top:' + (foot - s * 0.92).toFixed(1) + 'px;width:' + s.toFixed(1) + 'px;height:' + s.toFixed(1) + 'px">' + art(id) + '</div>';
        }
        return;
      }
      html += '<div class="decor" style="left:' + (w * d.x / 100 - s / 2) + 'px;top:' + (foot - s * 0.92) + 'px;width:' + s + 'px;height:' + s + 'px">' + art(id) + '</div>';
    });
    return html;
  }

  // Everyone who lives here, in as many rows as lets them be as big as possible. back: feet line of the last row;
  // look: function (one of list) -> {act: attributes, small, art}. top: if given, nobody may reach above this line
  function crowd(list, w, h, back, look, top) {
    var html = '', n = list.length, best = null;
    for (var r = 1; r <= 6 && n; r++) {
      var cols = Math.ceil(n / r);
      var ph = Math.min(h * 0.46, 250 * size.k, w * 0.96 / (cols + (r > 1 ? 0.5 : 0)) / 0.72);
      if (top) ph = Math.min(ph, (h - top) / (1 + 0.42 * (r - 1)));
      else if (r > 1) ph = Math.min(ph, (h - back) / (0.42 * (r - 1)));
      if (!best || ph > best.ph) best = { r: r, cols: cols, ph: ph };
    }
    if (!best) return html;
    if (top) back = Math.min(h, top + best.ph);
    var pw = best.ph * 0.8, stepX = Math.min(w * 0.96 / (best.cols + (best.r > 1 ? 0.5 : 0)), pw * 1.45);
    var stepY = best.r > 1 ? Math.min((h - back) / (best.r - 1), best.ph * 0.8) : 0;
    list.forEach(function (v, i) {
      var one = look(v);
      var row = best.r - 1 - Math.floor(i / best.cols), col = i % best.cols;
      var inRow = Math.min(best.cols, n - (best.r - 1 - row) * best.cols);
      var x = w / 2 + (col - (inRow - 1) / 2) * stepX + (row % 2 ? stepX * 0.24 : -stepX * 0.24) * (best.r > 1 ? 1 : 0) + (wobble(i + 3) - 0.5) * stepX * 0.14;
      var foot = h - (best.r - 1 - row) * stepY - wobble(i + 50) * best.ph * 0.06;
      var ph = best.ph * (one.small ? 0.8 : 1);
      html += '<button type="button" class="pg" ' + one.act + ' style="left:' + (x - ph * 0.4).toFixed(0) + 'px;top:' + (foot - ph).toFixed(0) +
        'px;width:' + (ph * 0.8).toFixed(0) + 'px;height:' + ph.toFixed(0) + 'px;z-index:' + (10 + row) + '">' + one.art + '</button>';
    });
    return html;
  }

  // things to wear, on a card
  function dressRow(wears, art) {
    return '<div class="dress">' + wears.map(function (it) { return '<button type="button" data-w="' + it.id + '" aria-label="' + it.name + '">' + art(it.id) + '</button>'; }).join('') + '<button type="button" data-w="">בלי</button></div>';
  }
  // now: function () -> id worn or undefined; put: function (id or null) dresses and returns the new picture
  function bindDress(m, now, put) {
    function mark() { $$('.dress button', m).forEach(function (b) { b.classList.toggle('on', (now() || '') === b.getAttribute('data-w')); }); }
    mark();
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-w]');
      if (!b) return;
      var picture = put(b.getAttribute('data-w') || null);
      save();
      Snd.play('buy');
      $('.art', m).innerHTML = picture;
      anim($('.art', m), [{ transform: 'scale(.92)' }, { transform: 'scale(1.06)' }, { transform: 'none' }], 260);
      mark();
    });
  }

  screens.colony = function () {
    var all = E.FACTS.map(function (f) { return view(f.id); });
    var here = all.filter(grown).sort(function (a, b) { return (b.stage === 'adult') - (a.stage === 'adult') || FACT[a.id].variant - FACT[b.id].variant; });
    var eggs = all.filter(function (v) { return !grown(v); }).sort(function (a, b) { return (b.stage === 'cracked') - (a.stage === 'cracked') || FACT[a.id].variant - FACT[b.id].variant; });

    var node = el('<section class="screen colony">' +
      '<div class="topbar">' + iconBtn('back', 'home', 'חזרה') + '<h1>המושבה</h1><span class="grow"></span>' + purse() + btn('חנות', 'gold', 'shop', 'data-act="shop"') + '</div>' +
      '<div class="field ba-calm"></div>' +
      (here.length ? '' : '<p class="lonely">כאן יגורו הפינגווינים.<br>תרגיל שזוכרים, ביצה שבוקעת!</p>') +
      '<div class="nest"' + (eggs.length ? '' : ' hidden') + '><div class="cap">' + (eggs.length === 1 ? 'ביצה אחת מחכה בקן' : eggs.length + ' ביצים מחכות בקן') + '</div><div class="row ba-calm">' +
        eggs.map(function (v) {
          return '<button type="button" data-act="card" data-id="' + v.id + '" aria-label="ביצה">' + penguin(v.id, v.stage, 'idle') + '</button>';
        }).join('') + '</div></div></section>');
    var field = $('.field', node);
    if (!eggs.length) field.style.bottom = '3%';
    var guest = here.length ? orchardLand.guest() : null; // on some days a cat comes to see the snow
    if (guest) here.splice(Math.ceil(here.length / 2), 0, { guest: true });

    function draw() {
      var w = field.clientWidth, h = field.clientHeight, html = '';
      var snow = clamp(World.snowLine() - field.getBoundingClientRect().top, 0, h * 0.7);
      html += decorate(DECOR, owns, A.item, w, h, snow);
      // back row: feet on the snow, a little lower when decor stands behind it
      html += crowd(here, w, h, snow + h * (Object.keys(DECOR).some(owns) ? 0.2 : 0.04), function (v) {
        return v.guest ? { act: 'data-act="guest" aria-label="חתול אורח"', small: true, art: guest.art }
          : { act: 'data-act="card" data-id="' + v.id + '" aria-label="פינגווין"', small: v.stage === 'chick', art: penguin(v.id, v.stage, moodOf(v)) };
      });
      field.innerHTML = html;
    }

    function card(id) {
      var v = view(id);
      var isGrown = grown(v);
      var wears = E.SHOP.filter(function (it) { return it.kind === 'wear' && owns(it.id); });
      var line = v.stage === 'egg' ? 'הביצה הזאת עוד מחכה לביקור ראשון.'
        : v.stage === 'cracked' ? 'כבר יש סדק! עוד כמה תשובות מהזיכרון והיא בוקעת.'
        : v.hungry || v.due ? 'מחכה לביקור ולכמה פירות יער.'
        : v.stage === 'chick' ? 'גוזל חדש. עוד ביקורים בימים אחרים, והוא גדל!'
        : 'התרגיל הזה כבר יושב חזק בזיכרון!';
      var dress = isGrown && wears.length ? dressRow(wears, A.item) : '';
      var buttons = [{ label: 'סגירה', cls: '', value: null }];
      if (isGrown && !wears.length) buttons.unshift({ label: 'בגדים בחנות', cls: 'gold', icon: 'shop', value: 'shop' });
      modal({
        art: penguin(id, v.stage, isGrown ? 'happy' : 'idle'),
        html: '<div class="fact">' + fact(v.a, v.b, v.product) + '</div><p>' + line + '</p>' +
          (waysOn() && v.stage !== 'egg' ? '<div class="ways small"><h3>' + waysTitle(v.product) + '</h3>' + waysSteps(E.hint(v.a, v.b)) + '</div>' : '') + dress,
        buttons: buttons,
        ready: function (m) {
          bindDress(m, function () { return state.wear[id]; }, function (item) {
            E.dress(state, id, item);
            draw();
            return penguin(id, v.stage, 'happy');
          });
        }
      }).then(function (r) { if (r === 'shop') go('shop', { from: 'colony' }); });
    }

    wire(node, {
      home: function () { tap(); go('home'); },
      shop: function () { tap(); go('shop'); },
      card: function (b) { tap(); card(b.getAttribute('data-id')); },
      guest: function () { visit(guest); }
    });
    return { node: node, enter: draw, onResize: draw };
  };

  // a guest from the other land says hello. g: {art, says, sound}
  function visit(g) {
    Snd.play(g.sound);
    modal({ art: g.art, title: g.says, buttons: [{ label: 'סגירה', cls: '', value: null }] });
  }

  // ------------------------------------------------------------------ SHOP
  // One shop, whatever the land. o: {title, items, groups: [[kind, heading]], art, fruit: svg, purse, owns, money: function (), one, many: names of
  // the fruit, buy: function (id), note: {wear, decor}, back: screen, backLabel, backIcon, earn: screen or setOut: function, kinds: what bursts out, land}
  function shop(o) {
    function ware(it) {
      var mine = o.owns(it.id), far = !mine && o.money() < it.price;
      return '<button type="button" class="ware' + (mine ? ' mine' : far ? ' far' : '') + '" data-act="ware" data-id="' + it.id + '"><span class="art">' + o.art(it.id) + '</span>' +
        '<span class="nm">' + it.name + '</span><span class="pr">' + (mine ? icon('check') + ' שלי' : o.fruit + it.price) + '</span></button>';
    }
    function shelves() {
      return o.groups.map(function (g) {
        return '<h2>' + g[1] + '</h2><div class="shelf">' + o.items.filter(function (it) { return it.kind === g[0]; }).map(ware).join('') + '</div>';
      }).join('');
    }
    var node = el('<section class="screen shop"><div class="topbar">' + iconBtn('back', 'back', 'חזרה') + '<h1>' + o.title + '</h1><span class="grow"></span>' + o.purse() + '</div>' +
      '<div class="shelf-wrap">' + shelves() + '</div></section>');

    function pick(id) {
      var it = o.items.filter(function (x) { return x.id === id; })[0];
      if (o.owns(id)) {
        modal({
          art: o.art(id), title: it.name,
          html: '<p>' + o.note[it.kind] + '</p>',
          buttons: [{ label: o.backLabel, cls: 'rasp', icon: o.backIcon, value: 'go' }, { label: 'סגירה', value: null }]
        }).then(function (v) { if (v) go(o.back); });
        return;
      }
      var gap = it.price - o.money();
      if (gap > 0) {
        modal({
          art: o.art(id), title: it.name,
          html: '<p>' + (gap === 1 ? 'עוד ' + o.one + ' אחד' : 'עוד ' + gap + ' ' + o.many) + ' וזה שלך!</p>',
          buttons: [{ label: 'אוספים עוד', cls: 'rasp', value: 'play' }, { label: 'סגירה', value: null }]
        }).then(function (v) { if (v) { if (o.setOut) o.setOut(); else go(o.earn); } });
        return;
      }
      modal({
        art: o.art(id), title: it.name,
        html: '<p>לקנות ב־' + it.price + ' ' + o.many + '?</p>',
        buttons: [{ label: 'קונים!', cls: 'rasp', value: 'buy' }, { label: 'לא עכשיו', value: null }]
      }).then(function (v) {
        if (v !== 'buy') return;
        var before = o.money();
        if (!o.buy(id).ok) return;
        save();
        Snd.play('buy');
        countUp($('.purse b', node), before, o.money(), 500);
        $('.shelf-wrap', node).innerHTML = shelves();
        var n = $('[data-id="' + id + '"] .art', node);
        if (n) burst(centre(n), o.kinds, 9, 130 * size.k, 700);
      });
    }
    wire(node, {
      back: function () { tap(); go(o.back); },
      ware: function (b) { tap(); pick(b.getAttribute('data-id')); }
    });
    return { node: node, land: o.land, back: function () { go(o.back); } };
  }

  screens.shop = function () {
    return shop({
      title: 'החנות', items: E.SHOP, groups: [['wear', 'לפינגווינים'], ['decor', 'למושבה']], art: A.item, fruit: A.fruit('blue'), purse: purse,
      owns: owns, money: function () { return state.berries; }, one: 'פרי יער', many: 'פירות יער',
      buy: function (id) { return E.buy(state, id); },
      note: { wear: 'נוגעים בפינגווין במושבה כדי להלביש.', decor: 'זה כבר עומד במושבה.' },
      back: 'colony', backLabel: 'למושבה', backIcon: 'colony', earn: 'map', kinds: ['gold', 'straw', 'blue']
    });
  };

  // ------------------------------------------------------------------ PARENT
  var LEVEL = { egg: 0, cracked: 1, chick: 2, adult: 3 };
  var LEVEL_NAME = ['עוד לא הופיע', 'בתהליך למידה', 'נשלף מהזיכרון, עדיין טרי', 'נזכר לאורך זמן'];
  function seconds(ms) { return (Math.round(ms / 100) / 10).toFixed(1).replace(/\.0$/, ''); }

  // Accurate but almost never fast enough: at this pace nothing would ever hatch.
  // Looks at the latest two rounds' worth of answers from the last two weeks. Only advises the parent.
  function paceTooFast(s, day) {
    if (s.settings.pace === 'relaxed') return false;
    var asked = 0, correct = 0, fluent = 0;
    (s.history || []).filter(function (h) { return day - h.day < 14; })
      .sort(function (a, b) { return b.day - a.day; })
      .some(function (h) { asked += h.asked; correct += h.correct; fluent += h.fluent; return asked >= 28; });
    return asked >= 28 && correct / asked >= 0.8 && fluent / asked < 0.1;
  }

  // The last 14 days as bars. o: {history, part: the field in the dark half of a bar, least: height of the scale, line: function (x) -> one day in words}
  function fortnight(o) {
    var day = today(), byDay = {}, days = [];
    (o.history || []).forEach(function (h) { byDay[h.day] = h; });
    for (var d = 13; d >= 0; d--) {
      var date = new Date();
      date.setDate(date.getDate() - d);
      var x = { ago: d, asked: 0, label: d === 0 ? 'היום' : 'אבגדהוש'[date.getDay()] + '׳', full: d === 0 ? 'היום' : d === 1 ? 'אתמול' : date.getDate() + '.' + (date.getMonth() + 1) };
      days.push(Object.assign({}, byDay[day - d], x, { asked: (byDay[day - d] || x).asked || 0 }));
    }
    var most = Math.max(o.least, Math.max.apply(null, days.map(function (x) { return x.asked; })));
    var practised = days.filter(function (x) { return x.asked; }).length;
    function line(x) { return x.full + ': ' + (x.asked ? o.line(x) : 'לא היה תרגול.'); }
    return {
      practised: practised,
      html: '<div class="days">' + days.map(function (x, i) {
        var fast = (x[o.part] || 0) / most * 100, rest = (x.asked - (x[o.part] || 0)) / most * 100;
        return '<button type="button" data-act="day" data-i="' + i + '" aria-label="' + line(x) + '">' +
          (rest ? '<i class="slow" style="height:' + rest.toFixed(1) + '%"></i>' : '') + (fast ? '<i class="fast' + (rest ? '' : ' top') + '" style="height:' + fast.toFixed(1) + '%"></i>' : '') + '</button>';
      }).join('') + '</div><div class="dlabels" aria-hidden="true">' + days.map(function (x) { return '<span>' + x.label + '</span>'; }).join('') + '</div>',
      today: line(days[13]),
      line: function (i) { return line(days[i]); }
    };
  }
  function select(node, group, chosen) {
    $$(group, node).forEach(function (x) { x.classList.toggle('sel', x === chosen); });
  }

  // cards that belong to the whole game, shown at the end of every page
  function sharedCards() {
    return '<div class="card who-card"><h2>הדמות במשחק</h2><div class="who-row"><span class="mini" aria-hidden="true">' + hero('idle') + '</span><div><p><b>' + esc(heroName() || 'עוד לא נבחר שם') + '</b></p>' +
        '<p class="muted">השם נשמר רק במכשיר הזה. שינוי לא משפיע על ההתקדמות.</p><button type="button" class="do" data-act="hero">שינוי שם ושיער</button></div></div></div>' +
      '<div class="card"><h2>התחלה מחדש</h2><p>מוחקת את ההתקדמות בשתי הארצות במכשיר הזה: הפינגווינים והחתולים, פירות היער והתפוזים וכל מה שנקנה.</p><button type="button" class="wipe" data-act="wipe">מחיקת ההתקדמות</button></div>';
  }

  var TABS = [['snow', 'לוח הכפל'], ['orchard', 'חיבור ארוך']];
  screens.parent = function (params) {
    var tab = params.tab === 'orchard' ? 'orchard' : 'snow';
    var page = tab === 'orchard' ? orchardLand.parentPage() : timesTablePage(); // {html, acts, ready}
    var node = el('<section class="screen parent"><div class="wrap">' +
      '<header>' + iconBtn('back', 'home', 'חזרה למשחק') + '<h1>להורים</h1><div class="tabs" role="tablist">' + TABS.map(function (t) {
        return '<button type="button" role="tab" data-act="tab" data-t="' + t[0] + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + '</button>';
      }).join('') + '</div></header>' +
      (storageOk ? '' : '<div class="warnbar">הדפדפן חוסם שמירה, ולכן ההתקדמות תימחק כשהמשחק ייסגר. פתיחה בחלון רגיל (לא בגלישה פרטית) פותרת את זה.</div>') +
      page.html + '</div></section>');
    wire(node, Object.assign({
      home: function () { go('home'); },
      tab: function (b) { if (b.getAttribute('data-t') !== tab) go('parent', { tab: b.getAttribute('data-t') }); },
      hero: function () { go('hero', { from: 'parent', tab: tab }); },
      wipe: function () {
        modal({
          title: 'למחוק את כל ההתקדמות?',
          html: '<p>הפינגווינים, החתולים, פירות היער, התפוזים והקישוטים יימחקו, ואי אפשר לשחזר אותם.</p>',
          firm: true,
          buttons: [{ label: 'ביטול', cls: 'blue', value: null }, { label: 'למחוק הכול', cls: 'rasp', value: 'yes' }]
        }).then(function (r) {
          if (r !== 'yes') return;
          var fresh = E.createState();
          fresh.settings = state.settings;
          fresh.orchard = OE.createState();
          fresh.orchard.carries = orchard.carries; // what the parent chose and what was already explained stay
          fresh.orchard.big = orchard.big;
          fresh.orchard.introSeen = orchard.introSeen;
          try { window.localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ }
          adopt(fresh);
          save();
          go('parent', { tab: tab });
        });
      }
    }, page.acts));
    if (page.ready) page.ready(node);
    return { node: node };
  };

  function timesTablePage() {
    var day = today(), node = null;
    var views = {};
    E.FACTS.forEach(function (f) { views[f.id] = view(f.id); });
    var list = E.FACTS.map(function (f) { return views[f.id]; });
    var recalled = list.filter(grown).length;
    var lasting = list.filter(function (v) { return v.stage === 'adult'; }).length;
    var seen = list.filter(function (v) { return v.stage !== 'egg'; }).length;

    var grid = '<span></span>';
    for (var c = 2; c <= 9; c++) grid += '<span class="hd">' + c + '</span>';
    for (var a = 2; a <= 9; a++) {
      grid += '<span class="hd">' + a + '</span>';
      for (var b = 2; b <= 9; b++) {
        var v = views[Math.min(a, b) + 'x' + Math.max(a, b)];
        grid += '<button type="button" class="cell s' + LEVEL[v.stage] + '" data-act="cell" data-id="' + v.id + '" data-a="' + a + '" data-b="' + b + '" aria-label="' + a + ' כפול ' + b + ', ' + LEVEL_NAME[LEVEL[v.stage]] + '">' +
          v.product + (grown(v) && (v.due || v.hungry) ? '<span class="wait"></span>' : '') + '</button>';
      }
    }

    // what to work on: forgotten facts first, then the slowest ones still being learned
    var tough = list.filter(function (x) { return x.hungry || x.stage === 'cracked'; })
      .sort(function (x, y) { return (y.hungry ? 1 : 0) - (x.hungry ? 1 : 0) || (y.avgMs || 0) - (x.avgMs || 0); }).slice(0, 6);
    var rec = E.recommend(state, day);
    var recText = rec.reason === 'start' ? 'להתחיל ' + islandsOf(rec.tables) + '. הסדר המומלץ הוא 2, 5, 3, 4, 9, 6, 8, 7: מהכפולות שקל להיאחז בהן אל הקשות יותר.'
      : rec.reason === 'add' && rec.add ? 'רוב התרגילים מהסיבוב האחרון כבר נשלפים מהזיכרון. זה זמן טוב לצרף את הכפולות של ' + rec.add + ', בלי לעזוב את הקודמות.'
      : rec.reason === 'review' && !someoneWaits() ? 'אין כרגע תרגילים שמחכים לחזרה. אפשר לערבב כמה כפולות יחד, למשל ' + listTables(rec.tables) + ', כדי לשמור על הזיכרון.'
      : rec.reason === 'review' ? 'הגיע הזמן לחזור על תרגילים שכבר נלמדו: ' + islandsOf(rec.tables) + '. חזרה אחרי הפסקה של כמה ימים היא מה שמקבע אותם.'
      : 'להמשיך ' + islandsOf(rec.tables) + '. לפני שמוסיפים כפולה חדשה, כדאי שרוב התרגילים שם יישלפו מהזיכרון.';

    var weeks = fortnight({
      history: state.history, part: 'fluent', least: 14,
      line: function (x) { return x.asked + ' תרגילים, מתוכם ' + x.correct + ' נכונים ו־' + x.fluent + ' מהזיכרון.'; }
    });

    var PACES = [
      ['relaxed', 'רגוע: עד 6 שניות', 'מתאים להתחלה, או כשהמהירות מלחיצה.'],
      ['regular', 'רגיל: עד 4 שניות', 'מספיק זמן להיזכר, לא מספיק זמן לספור.'],
      ['quick', 'מהיר: עד 3 שניות', 'כשרוב הלוח כבר יושב ורוצים לחזק.']
    ];

    var html =
      (paceTooFast(state, day) ? '<div class="card advice"><h2>אולי כדאי לעבור לקצב רגוע</h2>' +
        '<p>בסיבובים האחרונים רוב התשובות נכונות, אבל כמעט אף אחת לא הספיקה להיחשב "מהזיכרון". בקצב הנוכחי הביצים כמעט לא יבקעו, וזה עלול לתסכל. קצב רגוע נותן עד 6 שניות לענות. כשהתשובות יתחילו להגיע מהר יותר, אפשר לחזור לקצב הרגיל.</p>' +
        '<button type="button" class="do" data-act="relax">לעבור לקצב רגוע</button></div>' : '') +
      '<div class="cols"><div class="col">' +
        '<div class="card"><h2>מה כבר יושב בזיכרון</h2>' +
          '<p class="lead">' + (recalled ? recalled + ' מתוך 36 תרגילים כבר נשלפים מהזיכרון' + (lasting ? ', ו־' + lasting + ' מהם נזכרים לאורך זמן.' : '.') : seen ? 'התחלנו: ' + seen + ' מתוך 36 תרגילים כבר הופיעו.' : 'עוד לא התחלנו. אחרי הסיבוב הראשון הלוח יתחיל להתמלא.') + '</p>' +
          '<div class="grid9">' + grid + '</div>' +
          '<div class="cell-info muted">נגיעה במשבצת מראה פרטים על התרגיל.</div>' +
          '<div class="legend">' +
            '<div><span class="key-dot s0"></span><span><b>עוד לא הופיע.</b> התרגיל עדיין לא נשאל.</span></div>' +
            '<div><span class="key-dot s1"></span><span><b>בתהליך למידה.</b> התשובה מגיעה בספירה, לאט או עם טעויות.</span></div>' +
            '<div><span class="key-dot s2"></span><span><b>נשלף מהזיכרון, עדיין טרי.</b> שתי תשובות מהירות ברצף באותו יום. עוד צריך לראות שזה נשאר גם בימים הבאים.</span></div>' +
            '<div><span class="key-dot s3"></span><span><b>נזכר לאורך זמן.</b> תשובות מהירות בשלושה ימים שונים.</span></div>' +
            '<div><span class="key-dot s2"><span class="wait"></span></span><span><b>נקודה צהובה:</b> הגיע הזמן לחזור על התרגיל. המשחק ישלב אותו לבד.</span></div>' +
          '</div></div>' +
      '</div><div class="col">' +
        '<div class="card"><h2>על מה כדאי לעבוד עכשיו</h2><p>' + recText + '</p>' +
          (tough.length ? '<p>התרגילים שדורשים הכי הרבה חיזוק:</p><div class="tough">' + tough.map(function (x) {
            return '<span>' + mx(x.a + ' × ' + x.b + ' = ' + x.product) + (x.avgMs ? '<small>כ־' + seconds(x.avgMs) + ' שנ׳</small>' : '') + '</span>';
          }).join('') + '</div><p class="muted">אפשר לשאול אותם גם בעל פה, בסדר מבולבל ובלי לחץ. דקה או שתיים ביום מספיקות.</p>' : '') + '</div>' +
        '<div class="card"><h2>התרגול בשבועיים האחרונים</h2>' +
          weeks.html +
          '<div class="legend inline"><div><span class="key-dot s3"></span>ענו מהזיכרון</div><div><span class="key-dot s1"></span>שאר התשובות</div></div>' +
          '<div class="cell-info day-info" style="margin-top:12px">' + weeks.today + '</div>' +
          '<p class="muted" style="margin-top:10px">' + (weeks.practised ? 'היה תרגול ב־' + weeks.practised + ' מתוך 14 הימים האחרונים. ' : '') + 'סיבוב אחד או שניים ביום, כמעט כל יום, עוזרים לזיכרון יותר מתרגול ארוך פעם בשבוע.</p></div>' +
        '<div class="card"><h2>איך זה עובד</h2>' +
          '<p>מי שלמד את לוח הכפל כסדרה (8, 16, 24...) מגיע לתשובה בספירה מההתחלה. כאן התרגילים מגיעים תמיד בסדר מבולבל, כדי לתרגל שליפה ישירה מהזיכרון.</p>' +
          '<p>המשחק בודק גם אם התשובה נכונה וגם אם היא הגיעה מהר. תשובה נכונה ואיטית עדיין מזכה בפירות יער, אבל התרגיל יחזור בקרוב.</p>' +
          '<p>תרגיל שעוד לא יושב חוזר אחרי כמה שאלות, ותרגיל שכבר יושב חוזר אחרי כמה ימים. אין שעון על המסך, אין פסילות, ודבר שנאסף לא נלקח.</p></div>' +
        '<div class="card"><h2>"איך עוד מגיעים לתשובה?"</h2><p>המשחק יכול להראות עוד דרך להגיע לאותה תוצאה. למשל ' + mx('6 × 8') + ': קודם ' + mx('5 × 8 = 40') + ', ואז מוסיפים עוד 8. זה מראה איך הכפל בנוי.</p>' +
          '<p class="muted">לחצן הנורה פותח את ההסבר אחרי כל תשובה, והוא מופיע גם בכרטיס של כל פינגווין במושבה. אחרי טעות ההסבר נפתח לבד, אבל רק אם התרגיל שהוא נשען עליו כבר נשלף מהזיכרון.</p>' +
          '<button type="button" class="switch" role="switch" data-act="hints"><span class="sw"></span><b></b></button></div>' +
        '<div class="card"><h2>כמה זמן נחשב "מהזיכרון"</h2><p class="muted">הזמן נמדד מרגע שהתרגיל מופיע ועד הספרה הראשונה. במשחק עצמו לא רואים אותו.</p>' +
          '<div class="pace" role="radiogroup">' + PACES.map(function (x) {
            return '<button type="button" role="radio" data-act="pace" data-p="' + x[0] + '"><span class="dot"></span><span><b>' + x[1] + '</b>' + x[2] + '</span></button>';
          }).join('') + '</div></div>' +
        sharedCards() +
      '</div></div>';

    function syncHints() {
      var b = $('.switch', node);
      b.setAttribute('aria-checked', waysOn());
      $('b', b).textContent = waysOn() ? 'ההסברים מוצגים' : 'ההסברים כבויים';
    }
    function syncPace() {
      $$('.pace button', node).forEach(function (x) {
        var on = x.getAttribute('data-p') === (state.settings.pace || 'regular');
        x.classList.toggle('on', on);
        x.setAttribute('aria-checked', on);
      });
    }
    var acts = {
      cell: function (x) {
        var v = views[x.getAttribute('data-id')];
        select(node, '.cell', x);
        $('.cell-info', node).innerHTML = mx(x.getAttribute('data-a') + ' × ' + x.getAttribute('data-b') + ' = ' + v.product) + ' &nbsp;' + LEVEL_NAME[LEVEL[v.stage]] + '.' +
          (v.seen ? ' ' + (v.seen === 1 ? 'נשאל פעם אחת' : 'נשאל ' + v.seen + ' פעמים') + (v.avgMs ? ', תשובה תוך ' + seconds(v.avgMs) + ' שניות בממוצע' : '') + '.' : '');
      },
      day: function (x) {
        select(node, '.days button', x);
        $('.day-info', node).textContent = weeks.line(Number(x.getAttribute('data-i')));
      },
      hints: function () { state.settings.hints = !waysOn(); save(); syncHints(); },
      pace: function (x) { state.settings.pace = x.getAttribute('data-p'); save(); syncPace(); },
      relax: function () {
        state.settings.pace = 'relaxed';
        save();
        syncPace();
        $('.advice', node).innerHTML = '<h2>הקצב עודכן לרגוע</h2><p>אפשר לשנות אותו בכל רגע, בהמשך העמוד הזה.</p>';
      }
    };
    return { html: html, acts: acts, ready: function (n) { node = n; syncPace(); syncHints(); } };
  }

  // ------------------------------------------------------------------ the orchard: js/orchard-app.js
  // Everything it needs from this file. What changes over time is handed over as a getter
  var kit = {
    el: el, $: $, $$: $$, sleep: sleep, frame: frame, today: today, mx: mx, esc: esc, clamp: clamp, wobble: wobble, say: say, tap: tap, calm: calm,
    anim: anim, fly: fly, flyers: flyers, burst: burst, centre: centre, countUp: countUp, dance: dance, party: party,
    btn: btn, iconBtn: iconBtn, icon: icon, modal: modal, wire: wire, go: go, screens: screens, World: World, Snd: Snd,
    keysHtml: keysHtml, keypad: keypad, shelf: shelf, Ride: Ride, askExit: askExit, run: run, GONE: GONE,
    book: book, shop: shop, visit: visit, dressRow: dressRow, bindDress: bindDress, hero: hero, heroName: heroName, penguin: penguin,
    decorate: decorate, crowd: crowd, fortnight: fortnight, select: select, sharedCards: sharedCards, save: save,
    penguins: function () { return E.FACTS.map(function (f) { return view(f.id); }).filter(grown); }, // the hatched ones, chicks and adults
    get state() { return state; },
    get orchard() { return orchard; },
    get size() { return size; },
    get busy() { return !!openModal; }
  };
  var orchardLand = window.OrchardScreens(kit);

  // The game may be open twice on one device, as an app and in a browser tab. Coming back to a copy picks up what the
  // other one saved in the meantime, so that the older copy never writes over it. Never in the middle of a round.
  var RESTING = ['home', 'world', 'map', 'colony', 'grove', 'shop', 'stall', 'parent'];
  function catchUp() {
    if (document.hidden || !current || ['round', 'harvest'].indexOf(current.name) >= 0 || !refresh()) return;
    if (RESTING.indexOf(current.name) >= 0) go(current.name); // the others, such as the end of a round, stay as they are and go on from the newer save
  }
  document.addEventListener('visibilitychange', catchUp);
  window.addEventListener('pageshow', catchUp);
  window.addEventListener('storage', catchUp);

  // ------------------------------------------------------------------ start
  var debug = {
    get state() { return state; },
    setState: function (s) {
      adopt(E.migrate(s == null ? null : JSON.parse(JSON.stringify(s))));
      Snd.setEnabled(soundOn());
      save();
      go(current && ['round', 'end', 'harvest', 'feast'].indexOf(current.name) < 0 ? current.name : 'home');
    },
    go: go,
    get screen() { return current && current.name; },
    peek: function () { return current && current.peek ? current.peek() : null; },
    lastAnswer: null
  };
  window.__game = debug;

  measure();
  World.init();
  var fresh = !state.settings.helpSeen && !state.roundsPlayed;
  go(!fresh ? 'home' : state.settings.heroSeen ? 'help' : 'hero');
})();
