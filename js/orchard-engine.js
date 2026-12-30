/*
 * פרדס החתולים: learning engine for column addition (the second land).
 *
 * Pure logic, like engine.js: no DOM, no storage, no clock, no Math.random. Time (`day`) and randomness
 * (`rng`) are always passed in. Classic script: window.OrchardEngine in a browser, module.exports in Node.
 *
 * What it is careful about:
 *   1. nothing here gives away whether a small 1 is needed: the order of exercises is mixed (see `makePlan`),
 *   2. only accuracy counts, never speed (see `check`),
 *   3. a mistake is named by its likeliest reason, so the message can be about that (see `nameSlip`),
 *   4. a cat settles only after unaided work on separate days (see `record`),
 *   5. a child's own handwritten 1 is accepted in any honest form (see `readStroke`).
 *
 * Digits and columns are always listed ones first: 47 is [7, 4].
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else root.OrchardEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- constants

  const ROUND_LENGTH = 6;
  const CARRY_PLACES = 4; // exercises with a 1 in an ordinary round
  const FIRST_CARRY_PLACES = 3; // and in the very first one
  const LONGEST_RUN = 3; // exercises of one type in a row
  const LAST_TWIST = 1 / 3; // how often the last place is switched, so counting "two without, already" does not give it away
  const NEW_CATS = 4; // per round
  const NEW_CATS_FIRST = 6;
  const NEW_CATS_A_DAY = 8; // however many rounds are played, so that the story lasts
  const PLAIN_BEFORE_SHORT = 2; // cats to meet before the unusual shapes appear
  const CARRY_BEFORE_REST = 3;
  const SHOW_AFTER = 3; // wrong checks until the 1 and the ones digit are shown faintly
  const SMALL_ON_TOP = 1 / 3; // `short`: how often the one-digit number is the upper one

  const CREDIT_GAPS = [1, 1, 2, 5, 10, 20]; // days until the next credit, indexed by credits (5+ = 20)
  const RESIDENT_CREDITS = 3;
  const ORANGES = { solo: 3, reminded: 2, helped: 1 };
  const FINISH_BONUS = 5;
  const HISTORY_DAYS = 60;
  const RECENT_KEPT = 60;
  const RECENT_READ = 40;

  const KINDS = ['plain', 'carry', 'zero', 'short'];
  const SLIPS = ['forgot', 'both', 'mirrored', 'swapped', 'ones', 'extra', 'tens'];

  const CATS = [];
  [['plain', false, 4], ['carry', true, 9], ['zero', true, 3], ['short', false, 2], ['short', true, 2]].forEach((group) => {
    for (let i = 0; i < group[2]; i++) {
      const n = CATS.length;
      CATS.push(Object.freeze({ id: 'c' + (n < 9 ? '0' : '') + (n + 1), kind: group[0], carry: group[1], variant: n }));
    }
  });
  Object.freeze(CATS);
  const CAT = Object.create(null);
  CATS.forEach((c) => { CAT[c.id] = c; });

  const SHOP = Object.freeze([
    { id: 'straw-hat', kind: 'wear', price: 15, name: 'כובע קש' },
    { id: 'shades', kind: 'wear', price: 30, name: 'משקפי שמש' },
    { id: 'flower', kind: 'wear', price: 45, name: 'פרח' },
    { id: 'bandana', kind: 'wear', price: 70, name: 'בנדנה' },
    { id: 'leaf-crown', kind: 'wear', price: 120, name: 'כתר עלים' },
    { id: 'lanterns', kind: 'decor', price: 40, name: 'שרשרת אורות' },
    { id: 'hammock', kind: 'decor', price: 70, name: 'ערסל' },
    { id: 'swing', kind: 'decor', price: 100, name: 'נדנדה' },
    { id: 'fountain', kind: 'decor', price: 160, name: 'מזרקה' },
    { id: 'treehouse', kind: 'decor', price: 300, name: 'בית עץ' },
  ].map(Object.freeze));

  // ---------------------------------------------------------------- small helpers

  const isInt = (n) => typeof n === 'number' && Number.isInteger(n);
  const isObject = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const count = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  const orNull = (n) => (isInt(n) ? n : null);
  const pickFrom = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

  /** Used only if a caller forgets `rng`, so numbers and order still vary. */
  function fallbackRng(seed) {
    let s = (seed * 2654435761 + 12345) >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function rngFor(state, round, opts) {
    if (opts && typeof opts.rng === 'function') return opts.rng;
    return fallbackRng(state.roundsPlayed * 101 + state.recent.length * 7 + (round ? round.asked : 0) + 1);
  }

  // ---------------------------------------------------------------- the exercises

  const digitsOf = (n) => [n % 10, n >= 10 ? Math.floor(n / 10) : null];

  const unordered = (x, y) => Math.min(x, y) + '+' + Math.max(x, y);

  /** Every exercise the game may ever show, {a: upper, b: lower}, by the sort of cat that brings it. */
  const EXERCISES = { plain: [], carry: [], zero: [], short: [], shortCarry: [] };
  const shelfOf = (cat) => (cat.kind === 'short' && cat.carry ? 'shortCarry' : cat.kind);
  (function fill() {
    const addends = [];
    for (let n = 1; n < 100; n++) if (n % 10 && (n < 10 || n >= 12)) addends.push(n);
    addends.forEach((a) => addends.forEach((b) => {
      if (a === b || a + b > 99 || (a < 10 && b < 10)) return;
      const ones = (a % 10) + (b % 10);
      const shelf = a < 10 || b < 10 ? (ones >= 10 ? 'shortCarry' : 'short') : ones > 10 ? 'carry' : ones === 10 ? 'zero' : 'plain';
      EXERCISES[shelf].push({ a, b, pair: unordered(a, b), ones: unordered(a % 10, b % 10) });
    }));
  })();

  /** New numbers for a cat. Choosing from a complete list, so a tight rule can never make it hang. */
  function drawNumbers(cat, round, last, rng) {
    let list = EXERCISES[shelfOf(cat)];
    if (cat.kind === 'short') {
      const smallOnTop = rng() < SMALL_ON_TOP;
      list = list.filter((x) => x.a < 10 === smallOnTop);
    }
    const before = last ? unordered(last.a, last.b) : '';
    const unused = list.filter((x) => round.shown.every((y) => y.pair !== x.pair));
    // Other ones digits than earlier in the round, and not what this very cat brought last time.
    const fresh = unused.filter((x) => x.pair !== before && round.shown.every((y) => y.ones !== x.ones));
    return pickFrom(fresh.length ? fresh : unused.length ? unused : list, rng);
  }

  // ---------------------------------------------------------------- state

  function newRecord() {
    return {
      stage: 'hidden',
      seen: 0,
      credits: 0, // different days on which it was solved unaided
      waiting: false, // the last time needed help
      dueDay: null, // when it should be asked again
      earnDay: null, // earliest day the next credit can be earned
      metDay: null, // day of the first meeting
      turn: 0, // order in which cats were last met, 1 is the oldest
      last: null, // {a, b, sum}
    };
  }

  function createState() {
    return {
      version: 1,
      oranges: 0,
      owned: [],
      wear: {},
      cats: {}, // only cats that were met
      carries: true, // false: carrying was not taught in class yet
      introSeen: false,
      history: [],
      recent: [],
      roundsPlayed: 0,
    };
  }

  const peek = (state, id) => (has(state.cats, id) ? state.cats[id] : newRecord());
  const isMet = (rec) => rec.stage !== 'hidden';
  const gapOf = (rec) => CREDIT_GAPS[Math.min(rec.credits, CREDIT_GAPS.length - 1)];

  /** Has day `target` arrived? A target further away than this cat's own gap means the tablet clock moved: count it as arrived. */
  function arrived(target, rec, day) {
    return target === null || target <= day || target > day + gapOf(rec);
  }

  function isDue(rec, day) {
    if (!isMet(rec) || (rec.dueDay === null && !rec.credits)) return false;
    return arrived(rec.dueDay, rec, day);
  }

  /** Keep whatever a newer copy of the game wrote and this one does not understand. */
  function carryOver(into, raw) {
    Object.keys(raw).forEach((k) => {
      if (k !== '__proto__' && !has(into, k) && raw[k] !== undefined && typeof raw[k] !== 'function') into[k] = raw[k];
    });
    return into;
  }

  function migrateRecord(raw) {
    if (!isObject(raw)) return null;
    const rec = newRecord();
    rec.seen = count(raw.seen);
    rec.credits = Math.min(999, count(raw.credits));
    if (raw.stage === 'resident') rec.credits = Math.max(RESIDENT_CREDITS, rec.credits); // what was earned stays
    if (!rec.seen && !rec.credits && raw.stage !== 'shy') return null;
    rec.stage = rec.credits >= RESIDENT_CREDITS ? 'resident' : 'shy';
    rec.seen = Math.max(1, rec.seen, rec.credits);
    rec.waiting = raw.waiting === true;
    rec.dueDay = orNull(raw.dueDay); // with credits, null counts as due now
    rec.earnDay = orNull(raw.earnDay);
    rec.metDay = orNull(raw.metDay);
    rec.turn = isInt(raw.turn) ? count(raw.turn) : 0;
    const l = raw.last;
    if (isObject(l) && isInt(l.a) && isInt(l.b) && l.a > 0 && l.b > 0 && l.sum === l.a + l.b && l.sum <= 99) {
      rec.last = { a: l.a, b: l.b, sum: l.sum };
    }
    return carryOver(rec, raw);
  }

  const isItemId = (id) => typeof id === 'string' && /^[a-z][a-z0-9-]{1,30}$/.test(id);

  function migrate(raw) {
    const state = createState();
    try {
      if (!isObject(raw)) return state;
      if (isInt(raw.version) && raw.version > state.version) state.version = raw.version;
      if (isObject(raw.cats)) {
        Object.keys(raw.cats).forEach((id) => {
          if (id === '__proto__') return;
          const rec = CAT[id] ? migrateRecord(raw.cats[id]) : isObject(raw.cats[id]) ? raw.cats[id] : null;
          if (rec) state.cats[id] = rec;
        });
      }
      state.oranges = count(raw.oranges);
      state.roundsPlayed = count(raw.roundsPlayed);
      if (typeof raw.carries === 'boolean') state.carries = raw.carries;
      if (typeof raw.introSeen === 'boolean') state.introSeen = raw.introSeen;
      if (Array.isArray(raw.owned)) state.owned = raw.owned.filter((id, i) => isItemId(id) && raw.owned.indexOf(id) === i);
      if (isObject(raw.wear)) {
        Object.keys(raw.wear).forEach((id) => {
          const item = raw.wear[id];
          if (id === '__proto__' || !has(state.cats, id) || state.owned.indexOf(item) < 0) return;
          const known = SHOP.find((s) => s.id === item);
          if (!known || known.kind === 'wear') state.wear[id] = item;
        });
      }
      if (Array.isArray(raw.history)) {
        raw.history.forEach((h) => {
          if (!isObject(h) || !isInt(h.day) || state.history.some((x) => x.day === h.day)) return;
          const asked = count(h.asked);
          state.history.push(carryOver({ day: h.day, asked, solo: Math.min(asked, count(h.solo)) }, h));
        });
        trimHistory(state);
      }
      if (Array.isArray(raw.recent)) {
        state.recent = raw.recent
          .filter((e) => isObject(e) && isInt(e.day) && typeof e.catId === 'string' && has(ORANGES, e.grade))
          .map((e) => carryOver({ day: e.day, catId: e.catId, grade: e.grade, slip: typeof e.slip === 'string' ? e.slip : null }, e))
          .slice(-RECENT_KEPT);
      }
      return carryOver(state, raw);
    } catch (e) {
      return createState();
    }
  }

  function trimHistory(state) {
    state.history.sort((x, y) => x.day - y.day);
    state.history = state.history.slice(-HISTORY_DAYS);
  }

  // ---------------------------------------------------------------- memory over days

  /** Update what we believe about one cat after its exercise was solved. */
  function record(rec, grade, day) {
    const wasMet = isMet(rec);
    rec.seen++;
    if (!wasMet) {
      rec.stage = 'shy';
      rec.metDay = day;
    }
    if (grade === 'solo') {
      rec.waiting = false;
      if (arrived(rec.earnDay, rec, day)) {
        rec.credits++;
        rec.dueDay = rec.earnDay = day + gapOf(rec);
        if (rec.credits >= RESIDENT_CREDITS) rec.stage = 'resident';
      } else if (arrived(rec.dueDay, rec, day)) {
        rec.dueDay = rec.earnDay; // an early check-up after a slip: fine again, back to plan
      }
    } else if (grade === 'helped' && wasMet) {
      rec.waiting = true;
      rec.dueDay = day + 1;
    }
  }

  // ---------------------------------------------------------------- order of a round

  const longestRun = (plan) => plan.reduce((m, t, i) => {
    const run = i && plan[i - 1] === t ? m.run + 1 : 1;
    return { run, best: Math.max(m.best, run) };
  }, { run: 0, best: 0 }).best;
  const isMixed = (types) => types.some((t) => t !== types[0]);

  /** Which places of the round need a 1 (true) and which do not. */
  function makePlan(first, rng) {
    const places = first ? FIRST_CARRY_PLACES : CARRY_PLACES;
    const orders = [];
    for (let bits = 0; bits < 1 << ROUND_LENGTH; bits++) {
      const plan = [];
      for (let i = 0; i < ROUND_LENGTH; i++) plan.push(!!((bits >> i) & 1));
      if (plan.filter(Boolean).length !== places || longestRun(plan) > LONGEST_RUN) continue;
      if (first && (plan[0] || plan[1])) continue;
      orders.push(plan);
    }
    return pickFrom(orders, rng);
  }

  /** With exactly 4 and 2 every time, whoever counts knows the last one before reading it. So sometimes it switches. */
  function twistLast(round, rng) {
    const last = round.total - 1;
    if (round.first || round.log[last - 2].grade === 'helped' || rng() >= LAST_TWIST) return;
    const twisted = round.plan.map((t, k) => (k === last ? !t : t));
    if (longestRun(twisted) <= LONGEST_RUN) round.plan = twisted;
  }

  /**
   * The exercise at place `i` needed help: let the same type return two places later. Either that place simply
   * changes, or it trades with another one; whatever keeps the round mixed.
   */
  function planFollowUp(round, i, rng) {
    const plan = round.plan;
    const type = plan[i];
    const spot = i + 2;
    if (spot >= plan.length || plan[spot] === type) return;
    const promised = i > 0 && round.log[i - 1].grade === 'helped' ? i + 1 : -1; // itself a follow-up: leave it
    const options = [plan.map((t, k) => (k === spot ? type : t))];
    for (let k = i + 1; k < plan.length; k++) {
      if (k === spot || k === promised || plan[k] !== type) continue;
      options.push(plan.map((t, n) => (n === spot ? type : n === k ? !type : t)));
    }
    const good = options.filter((p) => longestRun(p) <= LONGEST_RUN && isMixed(p.slice(i + 1)) && !(round.first && p[1]));
    if (good.length) round.plan = pickFrom(good, rng);
  }

  function startRound(state, opts) {
    const o = opts || {};
    const rng = rngFor(state, null, o);
    const met = CATS.filter((c) => isMet(peek(state, c.id))).length;
    const first = state.roundsPlayed === 0 && met < ROUND_LENGTH;
    const plan = makePlan(first, rng);
    return {
      day: isInt(o.day) ? o.day : 0,
      total: ROUND_LENGTH,
      first, // the very first one is gentler
      asked: 0, // exercises already solved
      plan: state.carries === false ? plan.map(() => false) : plan,
      current: null, // the open exercise
      open: null, // what happened in it so far: {tries, reminded, slip}
      shown: [], // the exercises so far, as listed in EXERCISES
      log: [], // {catId, grade, isNew}
      met: [],
      settled: [],
      oranges: 0,
      summary: null,
    };
  }

  function isUnlocked(state, cat) {
    const met = (kind) => CATS.filter((c) => c.kind === kind && isMet(peek(state, c.id))).length;
    if (cat.kind === 'short' && !cat.carry) return met('plain') >= PLAIN_BEFORE_SHORT;
    if (cat.kind === 'zero' || cat.kind === 'short') return met('carry') >= CARRY_BEFORE_REST;
    return true;
  }

  /** Waiting cats first, then the most overdue relative to the gap they were meant to survive. */
  function urgency(rec, day) {
    const late = rec.dueDay === null || rec.dueDay > day ? 0 : day - rec.dueDay;
    return (rec.waiting ? 1000 : 0) + Math.min(900, late / gapOf(rec));
  }

  function chooseCat(state, round, carry, day) {
    const all = CATS.filter((c) => c.carry === carry)
      .map((cat) => ({ cat, rec: peek(state, cat.id), used: round.log.filter((e) => e.catId === cat.id).length }));
    const free = all.filter((x) => !x.used);
    const oldest = (x, y) => x.rec.turn - y.rec.turn;

    const calling = free.filter((x) => isMet(x.rec) && (x.rec.waiting || isDue(x.rec, day)))
      .sort((x, y) => urgency(y.rec, day) - urgency(x.rec, day) || oldest(x, y));
    // A resident who only comes for a check-up lets a cat that is still hiding go first.
    const pressing = calling.filter((x) => x.rec.waiting || x.rec.stage !== 'resident');
    if (pressing.length) return pressing[0];

    const hidden = free.filter((x) => !isMet(x.rec) && isUnlocked(state, x.cat)); // in table order
    const newToday = CATS.filter((c) => peek(state, c.id).metDay === day).length;
    if (hidden.length && newToday < NEW_CATS_A_DAY && round.log.filter((e) => e.isNew).length < (round.first ? NEW_CATS_FIRST : NEW_CATS)) return hidden[0];
    if (calling.length) return calling[0];

    const met = free.filter((x) => isMet(x.rec));
    if (met.length) return met.sort((x, y) => x.rec.credits - y.rec.credits || oldest(x, y))[0];

    // Only when there is nobody else: one more new cat, and then a second visit, but not twice in a row.
    if (hidden.length) return hidden[0];
    const prev = round.log.length ? round.log[round.log.length - 1].catId : null;
    return all.filter((x) => x.cat.id !== prev && x.used).sort((x, y) => x.used - y.used || oldest(x, y))[0] || all[0];
  }

  const copyQuestion = (q) => Object.assign({}, q, { top: q.top.slice(), bottom: q.bottom.slice(), result: q.result.slice() });

  function nextQuestion(state, round, opts) {
    if (!round || round.summary || round.asked >= round.total) return null;
    if (round.current) return copyQuestion(round.current); // still open: same exercise again
    const o = opts || {};
    const day = isInt(o.day) ? o.day : round.day;
    const rng = rngFor(state, round, o);

    const i = round.asked;
    const teachCarry = state.carries !== false;
    if (teachCarry && i > 0 && round.log[i - 1].grade === 'helped') planFollowUp(round, i - 1, rng);
    if (teachCarry && i > 1 && i === round.total - 1) twistLast(round, rng);
    const chosen = chooseCat(state, round, teachCarry && round.plan[i], day);
    const x = drawNumbers(chosen.cat, round, chosen.rec.last, rng);
    round.shown.push(Object.assign({}, x));
    round.open = { tries: 0, reminded: false, slip: null };
    round.current = {
      catId: chosen.cat.id,
      a: x.a,
      b: x.b,
      sum: x.a + x.b,
      top: digitsOf(x.a),
      bottom: digitsOf(x.b),
      result: digitsOf(x.a + x.b),
      carry: chosen.cat.carry,
      index: i,
      total: round.total,
      stage: chosen.rec.stage,
    };
    return copyQuestion(round.current);
  }

  // ---------------------------------------------------------------- checking

  /** An empty cell is not a 0: null, undefined and '' never match any digit. */
  const digit = (d) => (typeof d === 'number' ? d : typeof d === 'string' && /^\d$/.test(d) ? Number(d) : NaN);

  function columnOf(q, i) {
    const x = q.top[i] || 0;
    const y = q.bottom[i] || 0;
    return { x, y, sum: x + y };
  }

  /** The likeliest reason for wrong digits. First match wins, so the order matters. */
  function nameSlip(q, typed) {
    const s = columnOf(q, 0).sum;
    const t = columnOf(q, 1).sum; // without the 1
    if (q.carry && typed[0] === q.result[0] && typed[1] === t) return 'forgot'; // 12 + 9 = 11 looks like `both`, but the ones are right
    if (s >= 10 && typed[0] === 1 && typed[1] === s % 10) return 'both';
    if (typed[0] === q.result[1] && typed[1] === q.result[0]) return 'mirrored';
    if (s >= 10 && typed[0] === 1 && s % 10 !== 1) return 'swapped';
    if (typed[0] !== q.result[0]) return 'ones';
    if (!q.carry && typed[1] === t + 1) return 'extra';
    return 'tens';
  }

  function check(state, round, input) {
    const q = round && round.current;
    if (!q) return null; // double tap, or no open exercise
    const o = input || {};
    const typed = [0, 1].map((i) => digit(Array.isArray(o.digits) ? o.digits[i] : null));
    const wroteOne = !!o.carry;
    const open = round.open;

    if (typed[0] !== q.result[0] || typed[1] !== q.result[1]) {
      const slip = nameSlip(q, typed);
      open.tries++;
      if (!open.slip) open.slip = slip;
      const wrong = typed[0] !== q.result[0] ? ['ones', 'tens'] : ['tens'];
      if (slip === 'extra' && wroteOne) wrong.push('carry');
      return { status: 'wrong', slip, wrong, tries: open.tries, ones: columnOf(q, 0), tens: columnOf(q, 1), show: open.tries >= SHOW_AFTER };
    }
    if (q.carry && !wroteOne) {
      open.reminded = true;
      return { status: 'needsOne' };
    }
    return solve(state, round, wroteOne && !q.carry, isInt(o.day) ? o.day : round.day);
  }

  function solve(state, round, extraOne, day) {
    const q = round.current;
    const open = round.open;
    const id = q.catId;
    const grade = open.tries ? 'helped' : open.reminded || extraOne ? 'reminded' : 'solo';
    const oranges = ORANGES[grade];

    const rec = has(state.cats, id) ? state.cats[id] : (state.cats[id] = newRecord());
    const stageBefore = rec.stage;
    record(rec, grade, day);
    rec.turn = 1 + CATS.reduce((m, c) => Math.max(m, peek(state, c.id).turn), 0);
    rec.last = { a: q.a, b: q.b, sum: q.sum };
    const met = stageBefore === 'hidden';
    const settled = stageBefore !== 'resident' && rec.stage === 'resident';

    state.oranges += oranges;
    state.recent = state.recent.concat({ day, catId: id, grade, slip: open.slip }).slice(-RECENT_KEPT);
    let today = state.history.find((h) => h.day === day);
    if (!today) {
      today = { day, asked: 0, solo: 0 };
      state.history.push(today);
      trimHistory(state);
    }
    today.asked++;
    if (grade === 'solo') today.solo++;

    round.oranges += oranges;
    round.log.push({ catId: id, grade, isNew: met });
    if (met) round.met.push(id);
    if (settled) round.settled.push(id);
    round.asked++;
    round.current = null;
    round.open = null;

    return { status: 'solved', grade, oranges, extraOne, catId: id, stageBefore, stageAfter: rec.stage, met, settled, credits: rec.credits };
  }

  function finishRound(state, round) {
    if (round.summary) return round.summary; // calling twice never pays twice
    const complete = round.asked >= round.total;
    const bonus = complete ? FINISH_BONUS : 0;
    state.oranges += bonus;
    if (complete) state.roundsPlayed++;
    round.current = null;
    round.open = null;
    round.summary = {
      total: round.asked,
      solo: round.log.filter((e) => e.grade === 'solo').length,
      oranges: round.oranges,
      bonus,
      met: round.met.slice(),
      settled: round.settled.slice(),
    };
    return round.summary;
  }

  // ---------------------------------------------------------------- views for the screens

  function catView(state, catId, day) {
    const cat = CAT[catId];
    if (!cat) return null;
    const rec = peek(state, catId);
    return {
      id: cat.id,
      kind: cat.kind,
      carry: cat.carry,
      variant: cat.variant,
      stage: rec.stage,
      credits: rec.credits,
      waiting: rec.waiting,
      due: isDue(rec, day),
      seen: rec.seen,
      last: rec.last ? Object.assign({}, rec.last) : null,
    };
  }

  function progress(state, day) {
    const views = CATS.map((c) => catView(state, c.id, day));
    const number = (test) => views.filter(test).length;
    const steps = (v) => (v.stage === 'hidden' ? 0 : v.stage === 'resident' ? 4 : 1 + Math.min(2, v.credits));
    return {
      hidden: number((v) => v.stage === 'hidden'),
      shy: number((v) => v.stage === 'shy'),
      residents: number((v) => v.stage === 'resident'),
      waiting: number((v) => v.waiting),
      percent: Math.round((100 * views.reduce((sum, v) => sum + steps(v), 0)) / (4 * views.length)),
    };
  }

  /** For the parent screen: how the last exercises went. */
  function insight(state) {
    const list = state.recent.filter((e) => CAT[e.catId]).slice(-RECENT_READ);
    const over10 = list.filter((e) => CAT[e.catId].carry);
    const number = (from, test) => from.filter(test).length;
    const graded = (from, grade) => number(from, (e) => e.grade === grade);
    return {
      asked: list.length,
      solo: graded(list, 'solo'),
      kinds: KINDS.map((key) => {
        const of = list.filter((e) => CAT[e.catId].kind === key);
        return { key, asked: of.length, solo: graded(of, 'solo'), reminded: graded(of, 'reminded'), helped: graded(of, 'helped') };
      }),
      slips: SLIPS.map((slip) => ({ slip, count: number(list, (e) => e.slip === slip) }))
        .filter((s) => s.count)
        .sort((x, y) => y.count - x.count),
      // Is adding up to 20 fluent? Only exercises whose ones reach 10 can tell; the others would water it down.
      // Digits in the wrong places (`both`, `swapped`, `mirrored`) come from a right sum, so they are not misses.
      ones: { asked: over10.length, missed: number(over10, (e) => e.slip === 'ones') },
    };
  }

  // ---------------------------------------------------------------- shop

  function buy(state, itemId) {
    const item = SHOP.find((s) => s.id === itemId);
    if (!item) return { ok: false, reason: 'unknown' };
    if (state.owned.indexOf(itemId) >= 0) return { ok: false, reason: 'owned' };
    if (state.oranges < item.price) return { ok: false, reason: 'poor' };
    state.oranges -= item.price;
    state.owned.push(itemId);
    return { ok: true };
  }

  function dress(state, catId, itemId) {
    if (!CAT[catId] || !isMet(peek(state, catId))) return false; // only cats that were met
    if (itemId === null) {
      delete state.wear[catId];
      return true;
    }
    const item = SHOP.find((s) => s.id === itemId);
    if (!item || item.kind !== 'wear' || state.owned.indexOf(itemId) < 0) return false;
    state.wear[catId] = itemId;
    return true;
  }

  // ---------------------------------------------------------------- reading a finger-written 1
  // A 1 is one main line, near enough to upright, that spans the whole mark. Whatever ink is left over must be
  // a flag at its top or a foot at its bottom. Everything is measured against the mark's own height, so size
  // does not matter, and only positions are used, so direction, order and number of strokes do not matter.

  const READ = {
    tapHeight: 0.22, // of the cell
    tapPath: 0.35,
    blip: 0.12, // a stroke smaller than this beside a real one is a stray touch
    jitter: 0.045, // finger tremble, of the cell
    lean: 47, // degrees from upright. Asked for 40; the rest is for shaky hands
    thick: 0.13, // how far from the main line ink still belongs to it, of the mark's height
    span: 0.8, // how much of the height the main line must cover
    rough: 0.055, // how far, on average, its ink strays from it. A line pieced together from a 2 or a 4 strays more
    flagEnds: 0.62, // lowest point of a flag, from the top
    footStarts: 0.76,
    flagInk: 0.85, // of the height
    barWidth: 0.5, // a level line this long on top makes it a 7
    barDrop: 0.36, // level: falls less than this per unit of width (20 degrees)
    footWidth: 0.95,
    outside: 0.35, // of a cell
  };

  const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const pathOf = (stroke) => stroke.reduce((sum, p, i) => sum + (i ? distance(stroke[i - 1], p) : 0), 0);

  function boundsOf(points) {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const x = Math.min.apply(null, xs);
    const y = Math.min.apply(null, ys);
    return { x, y, w: Math.max.apply(null, xs) - x, h: Math.max.apply(null, ys) - y };
  }

  /** Drop broken points and finger tremble: a new point counts once it has moved `step` away. */
  function steady(stroke, step) {
    const points = (Array.isArray(stroke) ? stroke : []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    const kept = [];
    points.forEach((p, i) => {
      if (!kept.length || distance(kept[kept.length - 1], p) >= step) kept.push({ x: p.x, y: p.y });
      else if (i === points.length - 1 && kept.length > 1) kept[kept.length - 1] = { x: p.x, y: p.y };
    });
    return kept;
  }

  /** Evenly spaced points along a stroke, however unevenly the screen reported them. */
  function resample(stroke, step) {
    const out = [stroke[0]];
    let left = step;
    for (let i = 1; i < stroke.length; i++) {
      let from = stroke[i - 1];
      let d = distance(from, stroke[i]);
      while (d >= left) {
        const k = left / d;
        from = { x: from.x + (stroke[i].x - from.x) * k, y: from.y + (stroke[i].y - from.y) * k };
        out.push(from);
        d -= left;
        left = step;
      }
      left -= d;
    }
    return out;
  }

  /** The longest, cleanest line hidden in the ink that is upright enough: {x, y, dx, dy, span, rough}, or null. */
  function findStem(points, box) {
    const BINS = 20;
    const tol = READ.thick * box.h;
    const steep = Math.tan((READ.lean * Math.PI) / 180);
    let best = null;
    for (let i = 0; i < points.length; i++) {
      for (let j = 0; j < points.length; j++) {
        const p = points[i];
        const q = points[j];
        const dy = q.y - p.y;
        if (dy < 0.55 * box.h || Math.abs(q.x - p.x) > steep * dy) continue;
        const len = distance(p, q);
        const line = { x: p.x, y: p.y, dx: (q.x - p.x) / len, dy: dy / len };
        const seen = [];
        let covered = 0;
        let off = 0;
        let inside = 0;
        points.forEach((r) => {
          const v = Math.abs(offset(line, r));
          if (v > tol) return;
          inside++;
          off += v;
          const bin = Math.min(BINS - 1, Math.floor(((r.y - box.y) / box.h) * BINS));
          if (!seen[bin]) { seen[bin] = true; covered++; }
        });
        line.span = covered / BINS;
        line.rough = off / inside / box.h;
        line.score = line.span - 3 * line.rough;
        if (!best || line.score > best.score) best = line;
      }
    }
    return best;
  }

  /** Signed distance from a line, positive to its right. */
  const offset = (line, p) => (p.x - line.x) * line.dy - (p.y - line.y) * line.dx;

  function looksLikeOne(strokes) {
    const box = boundsOf([].concat.apply([], strokes));
    const long = Math.max(box.w, box.h);
    if (box.h <= 0 || strokes.reduce((sum, s) => sum + pathOf(s), 0) > 4.5 * long) return false;
    const step = long / 32;
    const points = [].concat.apply([], strokes.map((s) => resample(s, step)));
    const stem = findStem(points, box);
    if (!stem || stem.span < READ.span || stem.rough > READ.rough) return false;

    const ink = points.map((p) => ({ x: p.x / box.h, v: offset(stem, p) / box.h, r: (p.y - box.y) / box.h }));
    const loose = ink.filter((p) => Math.abs(p.v) > READ.thick);
    const lengthOf = (list) => (list.length * step) / box.h;
    const width = (list, key) => (list.length ? Math.max.apply(null, list.map((p) => p[key])) - Math.min.apply(null, list.map((p) => p[key])) : 0);

    // Beside the lower half of the line there is nothing: no belly, no crossbar, no second line.
    if (lengthOf(loose.filter((p) => p.r > READ.flagEnds && p.r < READ.footStarts)) > 0.06) return false;
    // Two sides close together are a narrow 0, not one line.
    const waist = [0.35, 0.45, 0.55, 0.65].filter((r) => width(ink.filter((p) => p.r >= r && p.r < r + 0.1 && Math.abs(p.v) <= READ.thick), 'v') > 0.15);
    if (waist.length >= 3) return false;

    const foot = loose.filter((p) => p.r >= READ.footStarts);
    if (width(foot.concat(ink.filter((p) => p.r >= READ.footStarts && Math.abs(p.v) <= READ.thick)), 'x') > READ.footWidth) return false;

    const flag = loose.filter((p) => p.r <= READ.flagEnds);
    if (!flag.length) return true;
    if (lengthOf(flag) > READ.flagInk) return false;
    // A flag ends away from the line. The loop of a 9 and the corner of a 4 come back to it.
    const far = Math.max.apply(null, flag.map((p) => Math.abs(p.v)));
    const lowest = Math.max.apply(null, flag.map((p) => p.r));
    const end = Math.min.apply(null, flag.filter((p) => p.r > lowest - 0.05).map((p) => Math.abs(p.v)));
    if (far > 0.22 && lowest > 0.25 && end < 0.5 * far) return false;

    // A long level line on top is a 7. A short or a falling one is a flag.
    const top = ink.filter((p) => p.r <= READ.flagEnds && (Math.abs(p.v) > READ.thick || p.r < 0.12));
    const across = width(top, 'x');
    if (across >= READ.barWidth && width(flag, 'r') < READ.barDrop * across) return false;
    // A 2 or a Z: leaning line, flag to one side, foot to the other.
    if (across > 0.3 && foot.length && Math.abs(stem.dx) > 0.35) {
      const side = (list) => list.reduce((sum, p) => sum + Math.sign(p.v), 0) / list.length;
      if (Math.abs(side(foot)) > 0.9 && side(foot) * side(flag) < 0) return false;
    }
    return true;
  }

  function readStroke(strokes, box) {
    const cell = isObject(box) && box.w > 0 && box.h > 0 && Number.isFinite(box.x + box.y + box.w + box.h) ? box : null;
    if (!Array.isArray(strokes) || !cell) return 'none';
    const size = (cell.w + cell.h) / 2;
    let marks = strokes.map((s) => steady(s, READ.jitter * size)).filter((s) => s.length);
    const isBlip = (s) => { const b = boundsOf(s); return Math.max(b.w, b.h) < READ.blip * size; };
    marks = marks.filter((s) => !isBlip(s));
    if (!marks.length) return 'none';
    const mark = boundsOf([].concat.apply([], marks));
    if (mark.h < READ.tapHeight * cell.h && marks.reduce((sum, s) => sum + pathOf(s), 0) < READ.tapPath * size) return 'none';
    if (!looksLikeOne(marks)) return 'other';

    const outside = (from, length, at) => Math.max(from - at, at - from - length, 0) / length;
    const away = Math.max(outside(cell.x, cell.w, mark.x + mark.w / 2), outside(cell.y, cell.h, mark.y + mark.h / 2));
    return away > READ.outside ? 'misplaced' : 'one';
  }

  return {
    ROUND_LENGTH,
    CATS,
    SHOP,
    createState,
    migrate,
    startRound,
    nextQuestion,
    check,
    finishRound,
    catView,
    progress,
    insight,
    buy,
    dress,
    readStroke,
  };
});
