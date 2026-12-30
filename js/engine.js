/*
 * פינגווינים: learning engine.
 *
 * Pure logic: no DOM, no storage, no clock, no Math.random. Time (`day`) and randomness (`rng`)
 * are always passed in. Classic script: window.PenguinEngine in a browser, module.exports in Node.
 *
 * The child this is built for can recite 8, 16, 24... but cannot answer 8×6 on its own. So:
 *   1. the question order never lets him ride the series (see `choose`),
 *   2. correct but slow means "still counting", never "known" (see `gradeAnswer`, `record`),
 *   3. a shaky fact comes back after a gap in the same round (see `replan`),
 *   4. a fact is only trusted after recall on separate days (see `record`).
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else root.PenguinEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- constants

  const ROUND_LENGTH = 14;
  const MAX_ACTIVE = 3; // facts being learned at once
  const MAX_VISITORS = 2;
  const TYPING_MS = 4000; // allowed between the first key and the check button
  const PACE_MS = { relaxed: 6000, regular: 4000, quick: 3000 };
  const CREDIT_GAPS = [1, 1, 3, 7, 14, 30]; // days until next due, indexed by credits (5+ = 30)
  const ADULT_CREDITS = 3;
  const BERRIES = { fluent: 3, slow: 2, wrong: 0 };
  const FINISH_BONUS = 5;
  const HISTORY_DAYS = 60;

  const PARTNER_ORDER = [2, 5, 3, 4, 9, 6, 7, 8]; // order in which new facts of a table appear
  const TABLE_ORDER = [2, 5, 3, 4, 9, 6, 8, 7]; // order in which tables are recommended
  const STRONG_SHARE = 0.75; // table is "strong" when this share is chick or better
  const STAGES = ['egg', 'cracked', 'chick', 'adult'];
  const STAGE_PERCENT = { egg: 0, cracked: 0.2, chick: 0.6, adult: 1 };

  const FACTS = [];
  for (let a = 2; a <= 9; a++) {
    for (let b = a; b <= 9; b++) FACTS.push(Object.freeze({ id: a + 'x' + b, a, b, product: a * b }));
  }
  Object.freeze(FACTS);
  const FACT = Object.create(null);
  FACTS.forEach((f) => { FACT[f.id] = f; });

  const SHOP = Object.freeze([
    { id: 'hat-red', kind: 'wear', price: 20, name: 'כובע אדום' },
    { id: 'scarf-blue', kind: 'wear', price: 40, name: 'צעיף כחול' },
    { id: 'bow', kind: 'wear', price: 70, name: 'פפיון' },
    { id: 'earmuffs', kind: 'wear', price: 120, name: 'מחממי אוזניים' },
    { id: 'glasses', kind: 'wear', price: 180, name: 'משקפיים' },
    { id: 'crown', kind: 'wear', price: 700, name: 'כתר' },
    { id: 'bush', kind: 'decor', price: 30, name: 'שיח פירות יער' },
    { id: 'snowman', kind: 'decor', price: 90, name: 'איש שלג' },
    { id: 'lights', kind: 'decor', price: 150, name: 'שרשרת אורות' },
    { id: 'sled', kind: 'decor', price: 240, name: 'מזחלת' },
    { id: 'igloo', kind: 'decor', price: 350, name: 'איגלו' },
    { id: 'slide', kind: 'decor', price: 500, name: 'מגלשת קרח' },
  ].map(Object.freeze));

  // ---------------------------------------------------------------- small helpers

  const isInt = (n) => typeof n === 'number' && Number.isInteger(n);
  const isTable = (t) => isInt(t) && t >= 2 && t <= 9;
  const isObject = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const count = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  const inTable = (id, t) => FACT[id].a === t || FACT[id].b === t;
  const inTables = (id, tables) => tables.some((t) => inTable(id, t));
  const tableFacts = (t) => FACTS.filter((f) => f.a === t || f.b === t).map((f) => f.id);
  const partner = (id, t) => (FACT[id].a === t ? FACT[id].b : FACT[id].a);
  const isKnown = (rec) => rec.stage === 'chick' || rec.stage === 'adult';

  function cleanTables(list) {
    if (!Array.isArray(list)) return [];
    return list.filter((t, i) => isTable(t) && list.indexOf(t) === i);
  }

  /** Has day `target` arrived? A target further away than any real gap means the tablet clock moved: count it as arrived. */
  function arrived(target, day) {
    return target === null || target <= day || target > day + 30;
  }

  const isDue = (rec, day) => isKnown(rec) && arrived(rec.dueDay, day);

  /** Used only if a caller forgets `rng`, so orientation and order still vary. */
  function fallbackRng(seed) {
    let s = (seed * 2654435761 + 12345) >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function pickFrom(list, rng) {
    return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  }

  // ---------------------------------------------------------------- state

  function newRecord() {
    return {
      stage: 'egg',
      seen: 0,
      correct: 0,
      fluent: 0,
      streak: 0, // fluent answers in a row, over any days (clears `hungry`)
      dayStreak: 0, // fluent answers in a row today (hatches a chick)
      testedDay: null, // last day with an answer that says something about memory
      credits: 0,
      dueDay: null, // when it should be asked again
      earnDay: null, // earliest day the next credit can be earned
      hungry: false,
      lastAsk: -1, // value of state.asks when last answered
      ms: [], // thinking time of the last 5 correct answers
    };
  }

  function createState() {
    return {
      version: 1,
      berries: 0,
      owned: [],
      wear: {},
      settings: { pace: 'regular', sound: true },
      lastTables: [],
      history: [],
      roundsPlayed: 0,
      asks: 0, // questions answered, ever
      lastFact: null, // so a new round does not open with the fact that closed the last one
      facts: {}, // only facts that were asked at least once
    };
  }

  const peek = (state, id) => (has(state.facts, id) ? state.facts[id] : newRecord());

  function migrateRecord(raw) {
    const rec = newRecord();
    if (!isObject(raw) || STAGES.indexOf(raw.stage) < 0) return null;
    const day = (d) => (isInt(d) ? d : null);
    rec.stage = raw.stage;
    rec.seen = count(raw.seen);
    if (rec.stage === 'egg') {
      if (!rec.seen) return null;
      rec.stage = 'cracked';
    }
    rec.seen = Math.max(1, rec.seen);
    rec.correct = Math.min(rec.seen, count(raw.correct));
    rec.fluent = Math.min(rec.correct, count(raw.fluent));
    rec.streak = count(raw.streak);
    rec.testedDay = day(raw.testedDay);
    rec.dayStreak = rec.testedDay === null ? 0 : count(raw.dayStreak);
    rec.lastAsk = isInt(raw.lastAsk) && raw.lastAsk >= 0 ? raw.lastAsk : -1;
    rec.ms = Array.isArray(raw.ms) ? raw.ms.filter((n) => count(n) > 0).slice(-5) : [];
    if (isKnown(rec)) {
      rec.credits = Math.min(99, count(raw.credits));
      rec.dueDay = day(raw.dueDay); // null counts as due now
      rec.earnDay = day(raw.earnDay);
      rec.hungry = raw.hungry === true;
    }
    return rec;
  }

  // The game keeps growing. A save may hold whole sections (a new land, say) written by a newer copy of the
  // game; this copy cannot use them, but must hand them back untouched instead of erasing them.
  const SECTIONS = Object.keys(createState());
  function keepUnknown(state, raw) {
    if (!isObject(raw)) return state;
    Object.keys(raw).forEach((k) => {
      if (SECTIONS.indexOf(k) < 0 && k !== '__proto__' && raw[k] !== undefined && typeof raw[k] !== 'function') state[k] = raw[k];
    });
    return state;
  }

  function migrate(raw) {
    const state = createState();
    try {
      if (!isObject(raw)) return state;
      if (isObject(raw.facts)) {
        FACTS.forEach((f) => {
          const rec = has(raw.facts, f.id) ? migrateRecord(raw.facts[f.id]) : null;
          if (rec) state.facts[f.id] = rec;
        });
      }
      state.berries = count(raw.berries);
      state.roundsPlayed = count(raw.roundsPlayed);
      state.asks = Object.keys(state.facts).reduce((m, id) => Math.max(m, state.facts[id].lastAsk + 1), count(raw.asks));
      if (typeof raw.lastFact === 'string' && FACT[raw.lastFact]) state.lastFact = raw.lastFact;
      state.lastTables = cleanTables(raw.lastTables);
      if (Array.isArray(raw.owned)) {
        state.owned = SHOP.map((s) => s.id).filter((id) => raw.owned.indexOf(id) >= 0);
        // things bought in a newer copy of the game stay bought
        raw.owned.forEach((id) => {
          if (typeof id === 'string' && /^[a-z][a-z0-9-]{1,30}$/.test(id) && state.owned.indexOf(id) < 0) state.owned.push(id);
        });
      }
      if (isObject(raw.wear)) {
        FACTS.forEach((f) => { if (has(raw.wear, f.id)) dress(state, f.id, raw.wear[f.id]); });
      }
      if (isObject(raw.settings)) {
        // Unknown simple settings are kept, so the screens can store small flags there.
        Object.keys(raw.settings).forEach((k) => {
          const v = raw.settings[k];
          if (k !== '__proto__' && ['string', 'number', 'boolean'].indexOf(typeof v) >= 0) state.settings[k] = v;
        });
        if (!has(PACE_MS, state.settings.pace)) state.settings.pace = 'regular';
        if (typeof state.settings.sound !== 'boolean') state.settings.sound = true;
      }
      if (Array.isArray(raw.history)) {
        raw.history.forEach((h) => {
          if (!isObject(h) || !isInt(h.day) || state.history.some((x) => x.day === h.day)) return;
          const asked = count(h.asked);
          const correct = Math.min(asked, count(h.correct));
          state.history.push({ day: h.day, asked, correct, fluent: Math.min(correct, count(h.fluent)) });
        });
        trimHistory(state);
      }
      return keepUnknown(state, raw);
    } catch (e) {
      return createState();
    }
  }

  function trimHistory(state) {
    state.history.sort((x, y) => x.day - y.day);
    state.history = state.history.slice(-HISTORY_DAYS);
  }

  /** Integer calendar day in local time. Built from the local date parts, so DST never shifts it. */
  function dayOf(date) {
    const d = date instanceof Date ? date : new Date(date);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  // ---------------------------------------------------------------- grading and memory

  function gradeAnswer(state, correct, input) {
    if (!correct) return 'wrong';
    if (input.interrupted) return 'slow';
    const first = input.firstKeyMs;
    const total = input.totalMs;
    // Missing timing is no proof of recall, so it is never fluent.
    if (!Number.isFinite(first) || !Number.isFinite(total)) return 'slow';
    const limit = PACE_MS[state.settings.pace] || PACE_MS.regular;
    return first <= limit && total - first <= TYPING_MS ? 'fluent' : 'slow';
  }

  /** Update what we believe about one fact after one answer. */
  function record(rec, grade, uncounted, day, askNo) {
    const othersBetween = rec.lastAsk < 0 || askNo - rec.lastAsk >= 2;
    rec.seen++;
    rec.lastAsk = askNo;
    if (grade !== 'wrong') rec.correct++;
    if (rec.stage === 'egg') rec.stage = 'cracked';
    if (uncounted) return; // interrupted but correct: tells us nothing either way

    const firstToday = rec.testedDay !== day;
    rec.testedDay = day;
    if (firstToday) rec.dayStreak = 0;

    if (grade === 'fluent') {
      rec.fluent++;
      if (othersBetween) {
        rec.streak++;
        rec.dayStreak++;
      }
      if (rec.stage === 'cracked') {
        if (rec.dayStreak >= 2) {
          rec.stage = 'chick';
          giveCredit(rec, day);
        }
      } else if (firstToday && arrived(rec.dueDay, day)) {
        if (arrived(rec.earnDay, day)) giveCredit(rec, day);
        else rec.dueDay = rec.earnDay; // an early check-up after a slow answer: fine again, back to plan
      }
      if (rec.streak >= 2) rec.hungry = false;
      return;
    }

    rec.streak = 0;
    rec.dayStreak = 0;
    if (!isKnown(rec)) return;
    rec.dueDay = day + 1;
    if (grade === 'wrong') {
      rec.hungry = true;
      if (firstToday) {
        rec.credits = Math.max(0, rec.credits - 1);
        rec.earnDay = day + 1;
      }
    }
  }

  function giveCredit(rec, day) {
    rec.credits++;
    rec.dueDay = rec.earnDay = day + CREDIT_GAPS[Math.min(rec.credits, CREDIT_GAPS.length - 1)];
    if (rec.credits >= ADULT_CREDITS) rec.stage = 'adult';
  }

  // ---------------------------------------------------------------- order of questions

  /** Do two facts sit next to each other in some table (8×6 and 8×7, or 8×6 and 7×6)? */
  function areNeighbours(idA, idB) {
    const p = FACT[idA];
    const q = FACT[idB];
    if (!p || !q || p === q) return false;
    const step = (x, y) => Math.abs(x - y) === 1;
    return (p.a === q.a && step(p.b, q.b)) || (p.b === q.b && step(p.a, q.a)) ||
      (p.a === q.b && step(p.b, q.a)) || (p.b === q.a && step(p.a, q.b));
  }

  /** Three facts of one table going up or down in equal steps (8×2, 8×4, 8×6) also sound like a series. */
  function isEvenRun(id1, id2, id3) {
    if (!FACT[id1] || !FACT[id2]) return false;
    return [FACT[id3].a, FACT[id3].b].some((t) => {
      if (!inTable(id1, t) || !inTable(id2, t)) return false;
      const step = partner(id2, t) - partner(id1, t);
      return step !== 0 && partner(id3, t) - partner(id2, t) === step;
    });
  }

  function startRound(state, opts) {
    const o = opts || {};
    const day = isInt(o.day) ? o.day : 0;
    const rng = typeof o.rng === 'function' ? o.rng : fallbackRng(state.asks + 1);
    let tables = cleanTables(o.tables);
    if (!tables.length) tables = recommend(state, day).tables;

    const own = FACTS.map((f) => f.id).filter((id) => inTables(id, tables));
    const visitors = FACTS.map((f) => ({ id: f.id, rec: peek(state, f.id), tie: rng() }))
      .filter((x) => !inTables(x.id, tables) && isKnown(x.rec) && (x.rec.hungry || isDue(x.rec, day)))
      .sort((x, y) => urgency(y.rec, day) - urgency(x.rec, day) || x.tie - y.tie)
      .slice(0, MAX_VISITORS)
      .map((x) => x.id);

    return {
      tables,
      day,
      total: ROUND_LENGTH,
      asked: 0, // questions already answered
      current: null, // the open question
      pool: own.concat(visitors),
      visitors,
      plan: {}, // factId -> {asks, last, at, then, firm}: re-asks inside this round
      log: [], // {factId, kind, grade}
      hatched: [],
      joined: [],
      berries: 0,
      doneBefore: TABLE_ORDER.filter((t) => isTableDone(state, t)),
      summary: null,
    };
  }

  /** Hungry first, then the most overdue relative to the gap it was meant to survive. */
  function urgency(rec, day) {
    const gap = CREDIT_GAPS[Math.min(rec.credits, CREDIT_GAPS.length - 1)];
    const late = rec.dueDay === null || rec.dueDay > day ? 0 : day - rec.dueDay;
    return (rec.hungry ? 1000 : 0) + Math.min(900, late / gap);
  }

  /** After an answer: when should this fact come back in this round? */
  function replan(round, id, rec, grade, uncounted, day, knownCount) {
    const i = round.asked;
    const p = round.plan[id] || (round.plan[id] = { asks: 0, last: -1, at: null, then: null, firm: false });
    p.asks++;
    p.last = i;
    p.firm = false;
    const stillShaky = !isKnown(rec) || rec.hungry;
    if (grade === 'wrong') {
      p.at = i + 2;
      p.then = 5;
      p.firm = true;
    } else if (uncounted) {
      p.at = stillShaky || isDue(rec, day) ? i + 4 : null;
    } else if (grade === 'slow') {
      p.at = i + 3;
      p.then = 6;
    } else if (p.then) {
      p.at = i + p.then; // the gap only grows after real recall
      p.then = null;
    } else {
      p.at = stillShaky ? i + 4 : null;
    }
    // Enough for today: with other things to practise, do not grind one stubborn fact.
    if (!isKnown(rec) && grade !== 'fluent' && p.asks >= 4 && knownCount >= 4) p.at = p.then = null;
  }

  function choose(state, round, day, rng) {
    const i = round.asked;
    const log = round.log;
    const prev = log.length ? log[log.length - 1].factId : state.lastFact;
    const prev2 = log.length > 1 ? log[log.length - 2].factId : null;

    const all = round.pool.map((id) => {
      const rec = peek(state, id);
      const p = round.plan[id];
      return {
        id,
        rec,
        known: isKnown(rec),
        waiting: isKnown(rec) && (rec.hungry || isDue(rec, day)),
        asks: p ? p.asks : 0,
        gap: p ? i - p.last : Infinity,
        at: p ? p.at : null,
        firm: !!(p && p.firm),
        neighbour: areNeighbours(prev, id),
        run: isEvenRun(prev2, prev, id),
      };
    });
    const items = all.filter((x) => x.id !== prev);
    const knownCount = all.filter((x) => x.known).length;
    const cracked = all.filter((x) => x.rec.stage === 'cracked');
    const active = cracked.filter((x) => x.asks > 0).length;

    // How much of this round may go to facts he does not know yet. With nothing known: all of it.
    // With 6+ known facts: about a third. Fluent answers cost half, so a child who knows moves on fast.
    const budget = round.total - Math.min(9, Math.round(knownCount * 1.5));
    let cost = 0;
    let lastHard = -9;
    log.forEach((e, k) => {
      if (e.kind !== 'new' && e.kind !== 'learning') return;
      cost += e.grade === 'fluent' ? 0.5 : 1;
      lastHard = k;
    });
    const spread = knownCount < 3 || (i > 0 && i - lastHard >= 2); // open with a success, then alternate
    const room = active < MAX_ACTIVE && spread && cost + 2 * active + 2 <= budget;
    const mayHatchNew = cracked.length < MAX_ACTIVE;
    const timeToRepeat = i <= round.total - 4;

    const oldest = (x, y) => x.rec.lastAsk - y.rec.lastAsk;
    const amongFirst = (list, n) => pickFrom(list.slice(0, n), rng);

    const pickPlanned = (list) => {
      const first = Math.min.apply(null, list.map((x) => x.at));
      const firm = list.filter((x) => x.firm && x.at <= i);
      if (firm.length) return firm.sort((x, y) => x.at - y.at)[0];
      const late = list.filter((x) => x.at <= i - 2);
      if (late.length) return late.sort((x, y) => x.at - y.at)[0];
      // "About 3 later": a free choice inside a small window, so three facts never turn into a chant.
      return pickFrom(list.filter((x) => x.at <= Math.max(i, first) + 1), rng);
    };
    const pickEgg = (list) => {
      const rank = (x) => Math.min.apply(null, round.tables.filter((t) => inTable(x.id, t))
        .map((t) => PARTNER_ORDER.indexOf(partner(x.id, t))));
      const calm = list.filter((x) => !cracked.some((c) => areNeighbours(c.id, x.id)));
      const from = calm.length ? calm : list;
      const best = Math.min.apply(null, from.map(rank));
      return pickFrom(from.filter((x) => rank(x) === best), rng);
    };
    const pickWaiting = (list) => {
      const sorted = list.slice().sort((x, y) => urgency(y.rec, day) - urgency(x.rec, day));
      const hungry = sorted.filter((x) => x.rec.hungry);
      return amongFirst(hungry.length ? hungry : sorted, 4);
    };
    const pickFiller = (list) => {
      const least = Math.min.apply(null, list.map((x) => x.asks));
      return amongFirst(list.filter((x) => x.asks === least).sort(oldest), 4);
    };
    const pickOldest = (list) => list.slice().sort(oldest)[0];

    const isUp = (x) => x.at !== null && x.at <= i;
    const somethingUp = (x) => x.at !== null && x.at <= i + 1 && !x.firm; // may join when another one is up
    const resting = (x) => x.rec.stage === 'cracked' && x.asks === 0;
    const egg = (x) => x.rec.stage === 'egg';
    // One egg is next in line. If the last question rules it out, it waits a turn: no jumping ahead to 7×8.
    const eggs = items.filter(egg);
    const nextEgg = eggs.length ? pickEgg(eggs) : null;

    // Highest priority first. `minGap` 3 = at least two other questions in between.
    const tiers = [
      { test: isUp, extra: somethingUp, pick: pickPlanned, minGap: 2 },
      { test: (x) => room && resting(x), pick: pickOldest },
      { test: (x) => x.waiting && x.asks === 0, pick: pickWaiting },
      { test: (x) => room && mayHatchNew && timeToRepeat && x === nextEgg, pick: () => nextEgg },
      { test: (x) => x.known && x.at === null && x.asks < 2, pick: pickFiller },
      { test: (x) => x.at !== null, pick: pickPlanned },
      { test: (x) => active < MAX_ACTIVE && resting(x), pick: pickOldest },
      { test: (x) => x.known, pick: pickFiller },
      { test: (x) => mayHatchNew && egg(x), pick: pickEgg },
      { test: (x) => !egg(x) && !resting(x), pick: pickFiller },
    ];
    // Relax gently: first give up the ideal gap, and only when nothing else is left, the series rule.
    const passes = [
      (x, t) => !x.neighbour && !x.run && x.gap >= (t.minGap || 3),
      (x) => !x.neighbour,
      () => true,
    ];
    for (const ok of passes) {
      for (const t of tiers) {
        const list = items.filter((x) => t.test(x) && ok(x, t));
        if (!list.length) continue;
        const more = t.extra ? items.filter((x) => !t.test(x) && t.extra(x) && ok(x, t)) : [];
        return t.pick(list.concat(more));
      }
    }
    return items[0]; // unreachable with a pool of 8 or more, kept so a round can never hang
  }

  function nextQuestion(state, round, opts) {
    if (!round || round.summary || round.asked >= round.total) return null;
    if (round.current) return Object.assign({}, round.current); // still open: same question again
    const o = opts || {};
    const day = isInt(o.day) ? o.day : round.day;
    const rng = typeof o.rng === 'function' ? o.rng : fallbackRng(state.asks + 1);

    const chosen = choose(state, round, day, rng);
    const f = FACT[chosen.id];
    const flip = rng() < 0.5;
    round.current = {
      factId: f.id,
      left: flip ? f.b : f.a,
      right: flip ? f.a : f.b,
      answer: f.product,
      index: round.asked,
      total: round.total,
      kind: chosen.rec.stage === 'egg' ? 'new' : !chosen.known ? 'learning' : chosen.waiting ? 'review' : 'known',
      visitor: round.visitors.indexOf(f.id) >= 0,
    };
    return Object.assign({}, round.current);
  }

  function submit(state, round, input) {
    const q = round && round.current;
    if (!q) return null; // double tap, or no open question
    const o = input || {};
    const day = isInt(o.day) ? o.day : round.day;
    const given = typeof o.answer === 'string' ? Number(o.answer) : o.answer;
    const correct = given === q.answer;
    const grade = gradeAnswer(state, correct, o);
    const uncounted = correct && !!o.interrupted;
    const id = q.factId;

    const rec = state.facts[id] || (state.facts[id] = newRecord());
    const stageBefore = rec.stage;
    record(rec, grade, uncounted, day, state.asks);
    if (correct && !uncounted && Number.isFinite(o.firstKeyMs) && o.firstKeyMs > 0) {
      rec.ms = rec.ms.concat(Math.min(60000, Math.round(o.firstKeyMs))).slice(-5);
    }
    const stageAfter = rec.stage;
    const hatched = !(stageBefore === 'chick' || stageBefore === 'adult') && isKnown(rec);
    const joined = stageBefore !== 'adult' && stageAfter === 'adult';

    const knownCount = round.pool.filter((x) => isKnown(peek(state, x))).length;
    replan(round, id, rec, grade, uncounted, day, knownCount);

    const berries = BERRIES[grade];
    state.berries += berries;
    state.asks++;
    state.lastFact = id;
    state.lastTables = round.tables.slice();
    let today = state.history.find((h) => h.day === day);
    if (!today) {
      today = { day, asked: 0, correct: 0, fluent: 0 };
      state.history.push(today);
      trimHistory(state);
    }
    today.asked++;
    if (correct) today.correct++;
    if (grade === 'fluent') today.fluent++;

    round.berries += berries;
    round.log.push({ factId: id, kind: q.kind, grade });
    if (hatched) round.hatched.push(id);
    if (joined) round.joined.push(id);
    round.asked++;
    round.current = null;

    return {
      correct,
      grade,
      answer: q.answer,
      factId: id,
      berries,
      stageBefore,
      stageAfter,
      hatched,
      joined,
      hint: hint(q.left, q.right),
      showHint: grade === 'wrong' && state.settings.hints !== false && hintReady(state, q.left, q.right),
    };
  }

  function finishRound(state, round) {
    if (round.summary) return round.summary; // calling twice never pays twice
    const complete = round.asked >= round.total;
    const bonus = complete ? FINISH_BONUS : 0;
    state.berries += bonus;
    if (complete) state.roundsPlayed++;
    round.current = null;
    round.summary = {
      correct: round.log.filter((e) => e.grade !== 'wrong').length,
      fluent: round.log.filter((e) => e.grade === 'fluent').length,
      total: round.asked,
      berries: round.berries,
      bonus,
      hatched: round.hatched.slice(),
      joined: round.joined.slice(),
      tablesCompleted: TABLE_ORDER.filter((t) => round.doneBefore.indexOf(t) < 0 && isTableDone(state, t)),
    };
    return round.summary;
  }

  // ---------------------------------------------------------------- another way to the same answer
  // Shows how multiplication is built, from a nearby anchor instead of counting up from ×1.

  const HINT_RULES = [
    [2, (n) => ({
      steps: [[`${n} + ${n}`, 2 * n]],
      text: `כפול 2 זה אותו מספר פעמיים: ${n} ועוד ${n}.`,
    })],
    [5, (n) => ({
      steps: [[`10 × ${n}`, 10 * n], [`${10 * n} ÷ 2`, 5 * n]],
      text: `5 זה חצי מ-10. קודם 10 כפול ${n}, ואז לוקחים חצי.`,
    })],
    [9, (n) => ({
      steps: [[`10 × ${n}`, 10 * n], [`${10 * n} − ${n}`, 9 * n]],
      text: `9 זה כמעט 10. קודם 10 כפול ${n}, ואז מורידים ${n}.`,
    })],
    [4, (n) => ({
      steps: [[`2 × ${n}`, 2 * n], [`${2 * n} + ${2 * n}`, 4 * n]],
      text: `4 זה פעמיים 2. קודם 2 כפול ${n}, ואז עוד פעם אותו דבר.`,
    })],
    [3, (n) => ({
      steps: [[`2 × ${n}`, 2 * n], [`${2 * n} + ${n}`, 3 * n]],
      text: `3 זה 2 ועוד 1. קודם 2 כפול ${n}, ואז מוסיפים עוד ${n}.`,
    })],
    [6, (n) => ({
      steps: [[`5 × ${n}`, 5 * n], [`${5 * n} + ${n}`, 6 * n]],
      text: `6 זה 5 ועוד 1. קודם 5 כפול ${n}, ואז מוסיפים עוד ${n}.`,
    })],
    [7, (n) => ({
      steps: [[`5 × ${n}`, 5 * n], [`2 × ${n}`, 2 * n], [`${5 * n} + ${2 * n}`, 7 * n]],
      text: `7 זה 5 ועוד 2. קודם 5 כפול ${n}, אחר כך 2 כפול ${n}, ואז מחברים.`,
    })],
    [8, (n) => ({
      steps: [[`4 × ${n}`, 4 * n], [`${4 * n} + ${4 * n}`, 8 * n]],
      text: `8 זה פעמיים 4. קודם 4 כפול ${n}, ואז עוד פעם אותו דבר.`,
    })],
  ];

  function hint(left, right) {
    const rule = HINT_RULES.find((r) => r[0] === left || r[0] === right);
    if (!rule) return { steps: [{ expr: `${left} × ${right}`, result: left * right }], text: '' };
    const h = rule[1](left === rule[0] ? right : left);
    return { steps: h.steps.map((s) => ({ expr: s[0], result: s[1] })), text: h.text };
  }

  // The facts each rule above leans on. ×10 and plain doubling are taken as known.
  const ANCHORS = { 2: [], 5: [], 9: [], 4: [2], 3: [2], 6: [5], 7: [5, 2], 8: [4] };

  /** Is the explanation built only on facts this child already recalls? If not, it is just one more thing to work out. */
  function hintReady(state, left, right) {
    const rule = HINT_RULES.find((r) => r[0] === left || r[0] === right);
    if (!rule) return false;
    const n = left === rule[0] ? right : left;
    return ANCHORS[rule[0]].every((m) => {
      const rec = peek(state, Math.min(m, n) + 'x' + Math.max(m, n));
      return isKnown(rec) && !rec.hungry;
    });
  }

  // ---------------------------------------------------------------- views for the screens

  function factView(state, factId, day) {
    const f = FACT[factId];
    if (!f) return null;
    const rec = peek(state, factId);
    return {
      id: f.id,
      a: f.a,
      b: f.b,
      product: f.product,
      stage: rec.stage,
      hungry: rec.hungry,
      due: isDue(rec, day),
      credits: rec.credits,
      seen: rec.seen,
      avgMs: rec.ms.length ? Math.round(rec.ms.reduce((s, n) => s + n, 0) / rec.ms.length) : null,
    };
  }

  function tableProgress(state, t, day) {
    const views = tableFacts(t).map((id) => factView(state, id, day));
    const number = (test) => views.filter(test).length;
    return {
      table: t,
      eggs: number((v) => v.stage === 'egg'),
      cracked: number((v) => v.stage === 'cracked'),
      chicks: number((v) => v.stage === 'chick'),
      adults: number((v) => v.stage === 'adult'),
      hungry: number((v) => v.hungry),
      due: number((v) => v.due),
      percent: Math.round((100 * views.reduce((s, v) => s + STAGE_PERCENT[v.stage], 0)) / views.length),
    };
  }

  const isTableDone = (state, t) => tableFacts(t).every((id) => peek(state, id).stage === 'adult');

  function isStrong(state, tables) {
    const ids = FACTS.map((f) => f.id).filter((id) => inTables(id, tables));
    return ids.filter((id) => isKnown(peek(state, id))).length >= STRONG_SHARE * ids.length;
  }

  /** Up to 3 tables that together hold the most facts waiting for review, preferring tables with few eggs. */
  function reviewTables(state, day) {
    let waiting = FACTS.map((f) => f.id).filter((id) => {
      const rec = peek(state, id);
      return rec.hungry || isDue(rec, day);
    });
    const eggs = (t) => tableFacts(t).filter((id) => !isKnown(peek(state, id))).length;
    const chosen = [];
    while (waiting.length && chosen.length < 3) {
      const score = (t) => waiting.filter((id) => inTable(id, t)).length - eggs(t) / 4;
      const best = TABLE_ORDER.filter((t) => chosen.indexOf(t) < 0 && waiting.some((id) => inTable(id, t)))
        .sort((x, y) => score(y) - score(x))[0];
      chosen.push(best);
      waiting = waiting.filter((id) => !inTable(id, best));
    }
    return chosen;
  }

  /** Everything is well under way: mix 3 tables, starting with leftovers, then what is due, then the weakest. */
  function mixedReview(state, day) {
    const records = (t) => tableFacts(t).map((id) => peek(state, id));
    const unfinished = (t) => records(t).filter((rec) => !isKnown(rec)).length;
    const credits = (t) => records(t).reduce((sum, rec) => sum + rec.credits, 0);
    const weakest = TABLE_ORDER.slice().sort((x, y) => unfinished(y) - unfinished(x) || credits(x) - credits(y));
    const leftovers = weakest.slice(0, 1).filter(unfinished);
    return cleanTables(leftovers.concat(reviewTables(state, day), weakest)).slice(0, 3);
  }

  function recommend(state, day) {
    const last = cleanTables(state.lastTables);
    const weak = TABLE_ORDER.filter((t) => !isStrong(state, [t]));
    if (!last.length) return { tables: [weak.length ? weak[0] : TABLE_ORDER[0]], reason: 'start', add: null };

    // Only 2 visitors fit in a round, so a pile of waiting facts in other tables needs its own rounds.
    const outside = FACTS.filter((f) => {
      const rec = peek(state, f.id);
      return !inTables(f.id, last) && (rec.hungry || isDue(rec, day));
    });
    if (outside.length >= 5) return { tables: reviewTables(state, day), reason: 'review', add: null };

    if (!isStrong(state, last)) return { tables: last, reason: 'continue', add: null };
    const add = weak.find((t) => last.indexOf(t) < 0);
    if (add) return { tables: last.concat(add), reason: 'add', add };
    return { tables: mixedReview(state, day), reason: 'review', add: null };
  }

  // ---------------------------------------------------------------- shop

  function buy(state, itemId) {
    const item = SHOP.find((s) => s.id === itemId);
    if (!item) return { ok: false, reason: 'unknown' };
    if (state.owned.indexOf(itemId) >= 0) return { ok: false, reason: 'owned' };
    if (state.berries < item.price) return { ok: false, reason: 'poor' };
    state.berries -= item.price;
    state.owned.push(itemId);
    return { ok: true };
  }

  function dress(state, factId, itemId) {
    if (!FACT[factId] || !isKnown(peek(state, factId))) return false; // eggs wear nothing
    if (itemId === null) {
      delete state.wear[factId];
      return true;
    }
    const item = SHOP.find((s) => s.id === itemId);
    if (!item || item.kind !== 'wear' || state.owned.indexOf(itemId) < 0) return false;
    state.wear[factId] = itemId;
    return true;
  }

  return {
    ROUND_LENGTH,
    FACTS,
    TABLE_ORDER: Object.freeze(TABLE_ORDER),
    SHOP,
    createState,
    migrate,
    dayOf,
    startRound,
    nextQuestion,
    submit,
    finishRound,
    hint,
    hintReady,
    keepUnknown,
    factView,
    tableProgress,
    recommend,
    buy,
    dress,
    areNeighbours,
  };
});
