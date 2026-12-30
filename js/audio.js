/* PenguinAudio: small, soft WebAudio synth. No files, no network. */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var echo = null;
  var noiseBuf = null;
  var enabled = true;

  function build() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch (e) {
      try { ctx = new AC(); } catch (e2) { ctx = null; return null; }
    }

    // master -> gentle limiter -> speakers, so overlapping sounds never clip
    master = ctx.createGain();
    master.gain.value = 0.55;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.18;
    master.connect(comp);
    comp.connect(ctx.destination);

    // a quiet, dark echo gives an open snowy feel
    echo = ctx.createGain();
    echo.gain.value = 0.22;
    var delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.17;
    var fb = ctx.createGain();
    fb.gain.value = 0.28;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    echo.connect(delay);
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    lp.connect(master);
    return ctx;
  }

  function noise() {
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(ctx.sampleRate * 0.7);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  // One plucked note. o: {type, vol, dur, to (glide target), wet}
  function note(freq, at, o) {
    o = o || {};
    var t = ctx.currentTime + 0.004 + (at || 0);
    var dur = o.dur || 0.3;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur * (o.glide || 0.8));
    var v = o.vol == null ? 0.3 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    if (o.wet) g.connect(echo);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  // Bell-like: fundamental plus a quiet, short overtone
  function bell(freq, at, vol, dur) {
    note(freq, at, { type: 'sine', vol: vol, dur: dur, wet: true });
    note(freq * 2.997, at, { type: 'sine', vol: vol * 0.16, dur: dur * 0.35 });
    note(freq * 2, at, { type: 'triangle', vol: vol * 0.12, dur: dur * 0.5 });
  }

  function whoosh(at, dur, from, to, vol) {
    var t = ctx.currentTime + 0.004 + at;
    var src = ctx.createBufferSource();
    src.buffer = noise();
    var f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t, Math.random() * 0.05);
    src.stop(t + dur + 0.02);
  }

  var SOUNDS = {
    tap: function () {
      note(620, 0, { type: 'sine', vol: 0.34, dur: 0.09, to: 460 });
    },
    correct: function () {
      bell(659.25, 0, 0.22, 0.34);
      bell(880, 0.09, 0.24, 0.45);
    },
    golden: function () {
      bell(783.99, 0, 0.2, 0.3);
      bell(1046.5, 0.07, 0.22, 0.36);
      bell(1318.5, 0.14, 0.22, 0.55);
      note(2637, 0.2, { type: 'sine', vol: 0.05, dur: 0.5, wet: true });
    },
    // two round, low, unhurried notes: "hm, let's see"
    oops: function () {
      note(329.63, 0, { type: 'sine', vol: 0.2, dur: 0.34, attack: 0.02, wet: true });
      note(293.66, 0.17, { type: 'sine', vol: 0.18, dur: 0.5, attack: 0.03, wet: true });
    },
    hatch: function () {
      whoosh(0, 0.07, 2600, 1400, 0.16);
      whoosh(0.13, 0.07, 3000, 1500, 0.18);
      whoosh(0.27, 0.12, 3400, 1200, 0.22);
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        bell(f, 0.36 + i * 0.075, 0.2, 0.5);
      });
      note(1500, 0.86, { type: 'sine', vol: 0.09, dur: 0.12, to: 2300 });
      note(1700, 1.0, { type: 'sine', vol: 0.09, dur: 0.14, to: 2500 });
    },
    join: function () {
      [[523.25, 0], [659.25, 0.11], [783.99, 0.22], [1046.5, 0.36], [783.99, 0.5], [1046.5, 0.62]].forEach(function (n) {
        bell(n[0], n[1], 0.22, 0.5);
      });
      note(261.63, 0.36, { type: 'triangle', vol: 0.12, dur: 0.8 });
    },
    buy: function () {
      bell(987.77, 0, 0.18, 0.18);
      bell(1318.5, 0.08, 0.22, 0.5);
    },
    finish: function () {
      [[523.25, 0], [587.33, 0.12], [659.25, 0.24], [783.99, 0.36], [659.25, 0.52], [783.99, 0.64], [1046.5, 0.78]].forEach(function (n) {
        bell(n[0], n[1], 0.2, 0.55);
      });
      [261.63, 329.63, 392].forEach(function (f) {
        note(f, 0.78, { type: 'triangle', vol: 0.08, dur: 1.2, attack: 0.03, wet: true });
      });
    },
    slide: function () {
      whoosh(0, 0.5, 500, 1500, 0.3);
    },

    // ---- the orchard
    // wooden wheels on a path: a soft rumble with a few hollow knocks
    roll: function () {
      whoosh(0, 0.52, 240, 420, 0.26);
      [0.03, 0.15, 0.26, 0.38].forEach(function (at, i) {
        note(i % 2 ? 150 : 176, at, { type: 'triangle', vol: 0.13, dur: 0.09, to: 96 });
      });
    },
    rustle: function () {
      whoosh(0, 0.1, 3200, 5200, 0.1);
      whoosh(0.09, 0.13, 4600, 2800, 0.12);
      whoosh(0.21, 0.1, 3000, 4800, 0.07);
    },
    munch: function () {
      whoosh(0, 0.06, 1500, 800, 0.2);
      whoosh(0.12, 0.07, 1300, 700, 0.17);
    },
    // a small, friendly mew: up a little, then down
    mew: function () {
      note(700, 0, { type: 'triangle', vol: 0.1, dur: 0.13, to: 980, attack: 0.03, glide: 1, wet: true });
      note(980, 0.11, { type: 'triangle', vol: 0.11, dur: 0.24, to: 620, attack: 0.02, glide: 1, wet: true });
    },
    // a soft paw over paper
    wipe: function () {
      [0.16, 0.32, 0.46].forEach(function (at, i) { whoosh(at, 0.16, i % 2 ? 900 : 620, i % 2 ? 620 : 900, 0.17); });
    },
    // a pencil's short scratch
    write: function () {
      whoosh(0, 0.07, 3000, 2300, 0.08);
      note(784, 0.03, { type: 'sine', vol: 0.1, dur: 0.14 });
    }
  };

  var api = {
    unlock: function () {
      if (!enabled) return;
      if (!build()) return;
      if (ctx.state !== 'running' && ctx.resume) {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
    },
    setEnabled: function (on) {
      enabled = !!on;
      if (!ctx) return;
      if (!enabled && ctx.state === 'running') ctx.suspend().catch(function () {});
      else if (enabled && ctx.state === 'suspended') ctx.resume().catch(function () {});
    },
    play: function (name) {
      if (!enabled || !ctx || ctx.state === 'closed' || document.hidden) return;
      var fn = SOUNDS[name];
      if (!fn) return;
      try { fn(); } catch (e) { /* sound must never break the game */ }
    }
  };

  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) {
      if (ctx.state === 'running') ctx.suspend().catch(function () {});
    } else if (enabled && ctx.state !== 'running') {
      ctx.resume().catch(function () {});
    }
  });

  window.PenguinAudio = api;
})();
