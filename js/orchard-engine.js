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
 *   5. a child's own handwritten 1 is accepted in any honest form (see `readStroke`, `readMarks`).
 *
 * Digits and columns are always listed ones first: 47 is [7, 4]. So are the small 1s, the "marks": mark 0 is the
 * one above the tens, mark 1 the one above the hundreds. Mark m is made in column m and goes into column m + 1.
 *
 * Exercises come in two sizes. Size 2 is two digits. Size 3, "big", joins once size 2 goes well (see `bigIsOpen`).
 * As long as the big ones are closed, everything about size 2 is as it was before they existed, down to the order
 * in which random numbers are drawn (tests/orchard-live.test.js compares the two versions).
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

  const READY_OF = 12; // the big ones open when all two-digit cats were met, and of the last 12 two-digit exercises with a 1,
  const READY_SOLO = 9; // at least 9 were unaided,
  const READY_DAYS = 2; // on at least 2 different days
  const BIG_START = 2; // big exercises in a round, until BIG_START_DONE of them were solved
  const BIG_START_DONE = 4;
  const BIG_PLACES = 3; // from then on
  const BIG_MOST = 4; // and once BIG_MOST_MET big cats were met. The rest always stays two-digit.
  // Only BIG_START again when all big cats are residents and some two-digit ones are not: those are waited for now.
  const BIG_MOST_MET = 8;
  const SHORTER = 1 / 4; // how often a big exercise has a two-digit addend
  const CARRY_SHARE = 2 / 3; // two-digit exercises with a 1, in a round of both sizes

  const CREDIT_GAPS = [1, 1, 2, 5, 10, 20]; // days until the next credit, indexed by credits (5+ = 20)
  const RESIDENT_CREDITS = 3;
  const ORANGES = { solo: 3, reminded: 2, helped: 1 };
  const BIG_EXTRA = 1; // one more orange for a big one
  const FINISH_BONUS = 5;
  const HISTORY_DAYS = 60;
  const RECENT_KEPT = 120;
  const RECENT_READ = 40;

  const KINDS = { 2: ['plain', 'carry', 'zero', 'short'], 3: ['bigPlain', 'bigTens', 'bigHundreds', 'bigBoth', 'bigChain'] };
  const SLIPS = ['forgot', 'both', 'mirrored', 'swapped', 'ones', 'extra', 'tens', 'hundreds'];

  const CATS = [];
  [
    ['plain', [false], 4], ['carry', [true], 9], ['zero', [true], 3], ['short', [false], 2], ['short', [true], 2],
    ['bigPlain', [false, false], 2], ['bigTens', [true, false], 3], ['bigHundreds', [false, true], 3],
    ['bigBoth', [true, true], 2], ['bigChain', [true, true], 2],
  ].forEach((group) => {
    for (let i = 0; i < group[2]; i++) {
      const n = CATS.length;
      const marks = Object.freeze(group[1].slice());
      CATS.push(Object.freeze({
        id: 'c' + (n < 9 ? '0' : '') + (n + 1), kind: group[0], size: marks.length + 1, marks, carry: marks.some(Boolean), variant: n,
      }));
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
    return fallbackRng(state.roundsPlayed * 101 + Math.min(60, state.recent.length) * 7 + (round ? round.asked : 0) + 1);
  }

  // ---------------------------------------------------------------- the exercises

  /** Ones first, null where the number has no digit: digitsOf(52, 3) is [2, 5, null]. */
  function digitsOf(n, size) {
    const digits = [];
    for (let left = n, i = 0; i < size; i++, left = Math.floor(left / 10)) digits.push(left > 0 ? left % 10 : null);
    return digits;
  }

  const unordered = (x, y) => Math.min(x, y) + '+' + Math.max(x, y);

  /** Every two-digit exercise the game may ever show, {a: upper, b: lower}, by the sort of cat that brings it. */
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

  /** All pairs of digits, upper and lower, whose sum passes the test. */
  function pairsFor(test) {
    const list = [];
    for (let x = 1; x <= 9; x++) for (let y = 1; y <= 9; y++) if (test(x + y)) list.push([x, y]);
    return list;
  }
  /** For each big kind the pairs that may stand in its ones, tens and hundreds, so that it needs exactly its 1s. */
  const BIG_COLUMNS = {};
  CATS.filter((c) => c.size === 3).forEach((c) => {
    const one = c.marks[0] ? 1 : 0;
    const two = c.marks[1] ? 1 : 0;
    BIG_COLUMNS[c.kind] = [
      pairsFor((s) => (one ? s >= 10 : s <= 9)),
      pairsFor((s) => (c.kind === 'bigChain' ? s === 9 : two ? s >= 10 : s + one <= 9)),
      pairsFor((s) => s + two <= 9),
    ];
  });

  /**
   * New three-digit numbers for a cat. There are far too many to list, but every number below `size` stands for one
   * exercise, so walking on from a random one reaches a good one soon, and can never hang.
   */
  function drawBig(cat, round, last, rng) {
    const columns = BIG_COLUMNS[cat.kind].slice();
    if (cat.kind !== 'bigPlain' && cat.kind !== 'bigChain' && rng() < SHORTER) {
      const onTop = rng() < SMALL_ON_TOP;
      columns[2] = [];
      for (let d = 1; d + (cat.marks[1] ? 1 : 0) <= 9; d++) columns[2].push(onTop ? [0, d] : [d, 0]);
    }
    const size = columns.reduce((n, list) => n * list.length, 1);
    const from = Math.min(size - 1, Math.floor(rng() * size));
    const before = last ? unordered(last.a, last.b) : '';
    const dull = (n) => n === 11 || n % 111 === 0;
    let legal = null;
    for (let k = 0; k < size; k++) {
      let left = (from + k * 7919) % size; // a prime, so every exercise has its turn
      const [ones, tens, hundreds] = columns.map((list) => {
        const pair = list[left % list.length];
        left = Math.floor(left / list.length);
        return pair;
      });
      const a = ones[0] + 10 * tens[0] + 100 * hundreds[0];
      const b = ones[1] + 10 * tens[1] + 100 * hundreds[1];
      if (a === b || dull(a) || dull(b)) continue;
      const x = { a, b, pair: unordered(a, b), ones: unordered(ones[0], ones[1]) };
      if (round.shown.some((y) => y.pair === x.pair)) continue;
      if (x.pair !== before && round.shown.every((y) => y.ones !== x.ones)) return x;
      if (!legal) legal = x;
      if (k > 500) break; // good enough
    }
    return legal;
  }

  /** New numbers for a cat. Choosing from a complete list, so a tight rule can never make it hang. */
  function drawNumbers(cat, round, last, rng) {
    if (cat.size === 3) return drawBig(cat, round, last, rng);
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
      big: 'auto', // three-digit exercises: 'auto' when ready, 'on', 'off'
      bigOpened: false, // 'auto' has opened them, for good
      bigNews: null, // null: never opened yet, true: the child was not told yet, false: told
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

  function migrateRecord(raw, size) {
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
    if (isObject(l) && isInt(l.a) && isInt(l.b) && l.a > 0 && l.b > 0 && l.sum === l.a + l.b && l.sum < Math.pow(10, size)) {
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
          const rec = CAT[id] ? migrateRecord(raw.cats[id], CAT[id].size) : isObject(raw.cats[id]) ? raw.cats[id] : null;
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
      if (raw.big === 'on' || raw.big === 'off') state.big = raw.big;
      state.bigOpened = raw.bigOpened === true;
      if (typeof raw.bigNews === 'boolean') state.bigNews = raw.bigNews;
      bigIsOpen(state); // a child who was ready before this version existed finds them open
      return carryOver(state, raw);
    } catch (e) {
      return createState();
    }
  }

  function trimHistory(state) {
    state.history.sort((x, y) => x.day - y.day);
    state.history = state.history.slice(-HISTORY_DAYS);
  }

  // ---------------------------------------------------------------- the big ones

  function isReadyForBig(state) {
    if (CATS.some((c) => c.size === 2 && !isMet(peek(state, c.id)))) return false; // first the ones who are here
    const last = state.recent.filter((e) => CAT[e.catId] && CAT[e.catId].size === 2 && CAT[e.catId].carry).slice(-READY_OF);
    const days = last.map((e) => e.day);
    return last.filter((e) => e.grade === 'solo').length >= READY_SOLO && days.filter((d, i) => days.indexOf(d) === i).length >= READY_DAYS;
  }

  /**
   * Do three-digit exercises exist for this child now? The first time the answer is yes, that is written down too:
   * the parent's switch is a plain field, so nobody else would notice.
   */
  function bigIsOpen(state) {
    let open = false;
    if (state.carries !== false && state.big !== 'off') {
      if (state.big !== 'on' && !state.bigOpened) state.bigOpened = isReadyForBig(state);
      open = state.big === 'on' || state.bigOpened;
    }
    if (open && state.bigNews !== false) state.bigNews = true;
    if (!open && state.bigNews) state.bigNews = null; // closed again before the child heard of it
    return open;
  }

  /** The cats that exist for this child now. Whoever was met stays, even if the big ones are closed again. */
  function activeCats(state) {
    const open = bigIsOpen(state);
    return CATS.filter((c) => open || c.size === 2 || isMet(peek(state, c.id)));
  }

  /** How many places of the next round go to big exercises. */
  function bigPlaces(state) {
    const recs = CATS.filter((c) => c.size === 3).map((c) => peek(state, c.id));
    const settling = (size) => CATS.some((c) => c.size === size && peek(state, c.id).stage !== 'resident');
    if (!settling(3) && settling(2)) return BIG_START;
    if (recs.filter(isMet).length >= BIG_MOST_MET) return BIG_MOST;
    return recs.reduce((n, rec) => n + rec.seen, 0) < BIG_START_DONE ? BIG_START : BIG_PLACES;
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

  /** All orders of a round with `places` times true in it, without long runs. */
  function ordersOf(places) {
    const orders = [];
    for (let bits = 0; bits < 1 << ROUND_LENGTH; bits++) {
      const plan = [];
      for (let i = 0; i < ROUND_LENGTH; i++) plan.push(!!((bits >> i) & 1));
      if (plan.filter(Boolean).length === places && longestRun(plan) <= LONGEST_RUN) orders.push(plan);
    }
    return orders;
  }

  /** A round of two digits: which places need a 1 (true) and which do not. */
  function makePlan(first, rng) {
    if (first) return pickFrom(ordersOf(FIRST_CARRY_PLACES).filter((plan) => !plan[0] && !plan[1]), rng);
    return pickFrom(ordersOf(CARRY_PLACES), rng);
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
   * changes, or it trades with another one; whatever keeps the round mixed. In a round of two digits the type is
   * with or without a 1, in a round of both sizes it is the size (and `pickMarks` sees to the 1s).
   */
  function planFollowUp(round, i, rng) {
    const plan = round.mixed ? round.sizes : round.plan;
    const type = plan[i];
    const spot = i + 2;
    if (spot >= plan.length || plan[spot] === type) return;
    const promised = i > 0 && round.log[i - 1].grade === 'helped' ? i + 1 : -1; // itself a follow-up: leave it
    const options = [plan.map((t, k) => (k === spot ? type : t))];
    for (let k = i + 1; k < plan.length; k++) {
      if (k === spot || k === promised || plan[k] !== type) continue;
      options.push(plan.map((t, n) => (n === spot ? type : n === k ? !type : t)));
    }
    if (round.mixed) {
      const bigOnes = (p) => p.filter(Boolean).length;
      const fine = options.filter((p) => longestRun(p) <= LONGEST_RUN && bigOnes(p) <= BIG_MOST && bigOnes(p) >= BIG_START);
      const trades = fine.filter((p) => bigOnes(p) === bigOnes(plan)); // how many there are should stay
      if (fine.length) round.sizes = pickFrom(trades.length ? trades : fine, rng);
      return;
    }
    const good = options.filter((p) => longestRun(p) <= LONGEST_RUN && isMixed(p.slice(i + 1)) && !(round.first && p[1]));
    if (good.length) round.plan = pickFrom(good, rng);
  }

  const sameMarks = (x, y) => x.length === y.length && x.every((m, i) => m === y[i]);

  /** The possible 1s of an exercise, and how often each comes: as many shares as it has cats, so all cats get their turn. */
  const PATTERNS = {
    2: [{ marks: [true], share: CARRY_SHARE }, { marks: [false], share: 1 - CARRY_SHARE }],
    3: [[false, false], [true, false], [false, true], [true, true]]
      .map((marks) => ({ marks, share: CATS.filter((c) => sameMarks(c.marks, marks)).length })),
  };

  /**
   * In a round of both sizes: which 1s does the next exercise need? Drawn anew each time, so that what came before
   * and the 1 above the tens say next to nothing about the 1 above the hundreds.
   */
  function pickMarks(state, round, size, day, rng) {
    const before = round.log.map((e) => CAT[e.catId]);
    const i = before.length;
    const free = CATS.filter((c) => c.size === size && !before.some((x) => x.id === c.id));
    const known = free.filter((c) => isMet(peek(state, c.id)));
    const hidden = free.filter((c) => !isMet(peek(state, c.id)) && isUnlocked(state, c));
    // A round always has both, exercises with a 1 and without any. The last place makes up for what is missing.
    const carries = before.map((c) => c.carry);
    const fits = (p) => i < round.total - 1 || isMixed(carries.concat(p.marks.some(Boolean)));
    const servedBy = (cats) => PATTERNS[size].filter((p) => fits(p) && cats.some((c) => sameMarks(c.marks, p.marks)));
    let list = servedBy(mayMeetNew(state, round, day) ? known.concat(hidden) : known);
    if (!list.length) list = servedBy(hidden);

    const missed = i > 1 && round.log[i - 2].grade === 'helped' && before[i - 2].size === size ? before[i - 2].marks : null;
    if (missed && list.some((p) => sameMarks(p.marks, missed))) return missed;

    const lately = before.slice(-LONGEST_RUN).map((c) => c.marks[0]);
    const varied = list.filter((p) => lately.length < LONGEST_RUN || isMixed(lately.concat(p.marks[0])));
    if (varied.length) list = varied;

    let x = rng() * list.reduce((sum, p) => sum + p.share, 0);
    return (list.find((p) => (x -= p.share) < 0) || list[list.length - 1]).marks;
  }

  function startRound(state, opts) {
    const o = opts || {};
    const rng = rngFor(state, null, o);
    const met = CATS.filter((c) => isMet(peek(state, c.id))).length;
    const first = state.roundsPlayed === 0 && met < ROUND_LENGTH;
    const mixed = !first && bigIsOpen(state);
    const plan = mixed ? [] : makePlan(first, rng);
    return {
      day: isInt(o.day) ? o.day : 0,
      total: ROUND_LENGTH,
      first, // the very first one is gentler
      asked: 0, // exercises already solved
      plan: state.carries === false ? plan.map(() => false) : plan,
      mixed, // both sizes in it
      sizes: mixed ? pickFrom(ordersOf(bigPlaces(state)), rng) : [], // true: a big one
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
    if (cat.kind === 'bigHundreds') return met('bigTens') >= 2;
    if (cat.kind === 'bigBoth') return met('bigHundreds') >= 2;
    if (cat.kind === 'bigChain') return met('bigBoth') >= 1;
    return true;
  }

  /** Is there still room for a new cat in this round, and today? */
  function mayMeetNew(state, round, day) {
    return CATS.filter((c) => peek(state, c.id).metDay === day).length < NEW_CATS_A_DAY &&
      round.log.filter((e) => e.isNew).length < (round.first ? NEW_CATS_FIRST : NEW_CATS);
  }

  /** Waiting cats first, then the most overdue relative to the gap they were meant to survive. */
  function urgency(rec, day) {
    const late = rec.dueDay === null || rec.dueDay > day ? 0 : day - rec.dueDay;
    return (rec.waiting ? 1000 : 0) + Math.min(900, late / gapOf(rec));
  }

  function chooseCat(state, round, marks, day) {
    const all = CATS.filter((c) => sameMarks(c.marks, marks))
      .map((cat) => ({ cat, rec: peek(state, cat.id), used: round.log.filter((e) => e.catId === cat.id).length }));
    const free = all.filter((x) => !x.used);
    const oldest = (x, y) => x.rec.turn - y.rec.turn;

    const calling = free.filter((x) => isMet(x.rec) && (x.rec.waiting || isDue(x.rec, day)))
      .sort((x, y) => urgency(y.rec, day) - urgency(x.rec, day) || oldest(x, y));
    // A resident who only comes for a check-up lets a cat that is still hiding go first.
    const pressing = calling.filter((x) => x.rec.waiting || x.rec.stage !== 'resident');
    if (pressing.length) return pressing[0];

    const hidden = free.filter((x) => !isMet(x.rec) && isUnlocked(state, x.cat)); // in table order
    if (hidden.length && mayMeetNew(state, round, day)) return hidden[0];
    if (calling.length) return calling[0];

    const met = free.filter((x) => isMet(x.rec));
    if (met.length) return met.sort((x, y) => x.rec.credits - y.rec.credits || oldest(x, y))[0];

    // Only when there is nobody else: one more new cat, and then a second visit, but not twice in a row.
    if (hidden.length) return hidden[0];
    const prev = round.log.length ? round.log[round.log.length - 1].catId : null;
    return all.filter((x) => x.cat.id !== prev && x.used).sort((x, y) => x.used - y.used || oldest(x, y))[0] || all[0];
  }

  const copyQuestion = (q) => Object.assign({}, q, { top: q.top.slice(), bottom: q.bottom.slice(), result: q.result.slice(), marks: q.marks.slice() });

  function nextQuestion(state, round, opts) {
    if (!round || round.summary || round.asked >= round.total) return null;
    if (round.current) return copyQuestion(round.current); // still open: same exercise again
    const o = opts || {};
    const day = isInt(o.day) ? o.day : round.day;
    const rng = rngFor(state, round, o);

    const i = round.asked;
    const teachCarry = state.carries !== false;
    if (teachCarry && i > 0 && round.log[i - 1].grade === 'helped') planFollowUp(round, i - 1, rng);
    if (teachCarry && !round.mixed && i > 1 && i === round.total - 1) twistLast(round, rng);
    let marks = [teachCarry && !!round.plan[i]];
    // The parent may switch the big ones off, or all 1s, in the middle of a round.
    if (round.mixed && teachCarry) marks = pickMarks(state, round, round.sizes[i] && bigIsOpen(state) ? 3 : 2, day, rng);
    const chosen = chooseCat(state, round, marks, day);
    const x = drawNumbers(chosen.cat, round, chosen.rec.last, rng);
    round.shown.push(Object.assign({}, x));
    round.open = { tries: 0, reminded: false, slip: null };
    round.current = {
      catId: chosen.cat.id,
      a: x.a,
      b: x.b,
      sum: x.a + x.b,
      top: digitsOf(x.a, chosen.cat.size),
      bottom: digitsOf(x.b, chosen.cat.size),
      result: digitsOf(x.a + x.b, chosen.cat.size),
      size: chosen.cat.size,
      marks: chosen.cat.marks.slice(),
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

  /** The two digits of a column and what they add up to, without a 1 that comes in. */
  function columnOf(q, i) {
    const x = q.top[i] || 0;
    const y = q.bottom[i] || 0;
    return { x, y, sum: x + y };
  }

  /** The same with that 1. */
  function totalOf(q, i) {
    const c = columnOf(q, i);
    const one = i > 0 && q.marks[i - 1] ? 1 : 0;
    return { x: c.x, y: c.y, one, sum: c.sum + one };
  }

  /**
   * The likeliest reason for wrong digits, and the column it happened in. `k` is the first wrong column.
   * First match wins, so the order matters.
   */
  function nameSlip(q, typed, k) {
    const top = q.size - 1;
    const c = totalOf(q, k);
    const written = (n) => (k < top ? n % 10 : n); // what a total leaves in its own column
    // A total like 15 typed straight through: a 1 here and its 5 in the next column.
    const straight = (i) => i >= 0 && i < top && totalOf(q, i).sum >= 10 && typed[i] === 1 && typed[i + 1] === totalOf(q, i).sum % 10;

    if (c.one && typed[k] === written(c.sum - 1)) return { slip: 'forgot', place: k }; // 12 + 9 = 11 looks like `both`, but the ones are right
    if (straight(k)) return { slip: 'both', place: k };
    if (straight(k - 1)) return { slip: 'both', place: k - 1 }; // with 11 the first digit happens to be right
    if (typed.every((d, i) => d === q.result[top - i])) return { slip: 'mirrored', place: k };
    if (c.sum >= 10 && typed[k] === 1) return { slip: 'swapped', place: k };
    if (k === 0) return { slip: 'ones', place: k };
    if (!c.one && typed[k] === written(c.sum + 1)) return { slip: 'extra', place: k };
    return { slip: k === 1 ? 'tens' : 'hundreds', place: k };
  }

  function check(state, round, input) {
    const q = round && round.current;
    if (!q) return null; // double tap, or no open exercise
    const o = input || {};
    const typed = q.result.map((_, i) => digit(Array.isArray(o.digits) ? o.digits[i] : null));
    const wrote = q.marks.map((_, m) => !!(Array.isArray(o.marks) ? o.marks[m] : m === 0 && o.carry));
    const open = round.open;

    const k = typed.findIndex((d, i) => d !== q.result[i]);
    if (k >= 0) {
      const found = nameSlip(q, typed, k);
      const slip = found.slip;
      open.tries++;
      if (!open.slip) open.slip = slip;
      const res = {
        status: 'wrong',
        slip,
        place: found.place,
        wrongCells: q.result.map((_, i) => i).slice(k), // the first wrong digit and all that was built on it
        wrongMarks: slip === 'extra' && wrote[k - 1] ? [k - 1] : [],
        tries: open.tries,
        show: open.tries >= SHOW_AFTER,
        columns: q.result.map((_, i) => totalOf(q, i)),
      };
      if (q.size === 2) { // the names from before there were three digits
        res.wrong = res.wrongCells.map((i) => ['ones', 'tens'][i]).concat(res.wrongMarks.map(() => 'carry'));
        res.ones = columnOf(q, 0);
        res.tens = columnOf(q, 1);
      }
      return res;
    }
    const marks = q.marks.map((_, m) => m);
    const missing = marks.filter((m) => q.marks[m] && !wrote[m]);
    if (missing.length) {
      open.reminded = true;
      return { status: 'needsOne', missing };
    }
    return solve(state, round, marks.filter((m) => wrote[m] && !q.marks[m]), isInt(o.day) ? o.day : round.day);
  }

  function solve(state, round, extraMarks, day) {
    const q = round.current;
    const open = round.open;
    const id = q.catId;
    const extraOne = extraMarks.length > 0;
    const grade = open.tries ? 'helped' : open.reminded || extraOne ? 'reminded' : 'solo';
    const oranges = ORANGES[grade] + (q.size === 3 ? BIG_EXTRA : 0);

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
    bigIsOpen(state); // perhaps that was the one that opened them

    round.oranges += oranges;
    round.log.push({ catId: id, grade, isNew: met });
    if (met) round.met.push(id);
    if (settled) round.settled.push(id);
    round.asked++;
    round.current = null;
    round.open = null;

    return { status: 'solved', grade, oranges, extraOne, extraMarks, catId: id, stageBefore, stageAfter: rec.stage, met, settled, credits: rec.credits };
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
      size: cat.size,
      marks: cat.marks.slice(),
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
    const views = activeCats(state).map((c) => catView(state, c.id, day));
    const number = (test) => views.filter(test).length;
    const steps = (v) => (v.stage === 'hidden' ? 0 : v.stage === 'resident' ? 4 : 1 + Math.min(2, v.credits));
    return {
      total: views.length,
      hidden: number((v) => v.stage === 'hidden'),
      shy: number((v) => v.stage === 'shy'),
      residents: number((v) => v.stage === 'resident'),
      waiting: number((v) => v.waiting),
      percent: Math.round((100 * views.reduce((sum, v) => sum + steps(v), 0)) / (4 * views.length)),
    };
  }

  /** For the parent screen: how the last exercises of one size went. */
  function insight(state, size) {
    const wanted = size === 3 ? 3 : 2;
    const list = state.recent.filter((e) => CAT[e.catId] && CAT[e.catId].size === wanted).slice(-RECENT_READ);
    const over10 = list.filter((e) => CAT[e.catId].marks[0]);
    const number = (from, test) => from.filter(test).length;
    const graded = (from, grade) => number(from, (e) => e.grade === grade);
    return {
      asked: list.length,
      solo: graded(list, 'solo'),
      kinds: KINDS[wanted].map((key) => {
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
    const bins = points.map((r) => Math.min(BINS - 1, Math.floor(((r.y - box.y) / box.h) * BINS)));
    let best = null;
    for (let i = 0; i < points.length; i++) {
      for (let j = 0; j < points.length; j++) {
        const p = points[i];
        const q = points[j];
        const dy = q.y - p.y;
        if (dy < 0.55 * box.h || Math.abs(q.x - p.x) > steep * dy) continue;
        const len = distance(p, q);
        const line = { x: p.x, y: p.y, dx: (q.x - p.x) / len, dy: dy / len };
        let seen = 0; // one bit for every bin
        let off = 0;
        let inside = 0;
        for (let n = 0; n < points.length; n++) { // the innermost of three loops, so kept plain
          const v = Math.abs(offset(line, points[n]));
          if (v > tol) continue;
          inside++;
          off += v;
          seen |= 1 << bins[n];
        }
        let covered = 0;
        for (; seen; seen &= seen - 1) covered++;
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

  const isCell = (box) => isObject(box) && box.w > 0 && box.h > 0 && Number.isFinite(box.x + box.y + box.w + box.h);
  const sizeOf = (cell) => (cell.w + cell.h) / 2;
  const isBlip = (s, cell) => { const b = boundsOf(s); return Math.max(b.w, b.h) < READ.blip * sizeOf(cell); };

  /** What do these steady strokes, stray touches left out, show? -> 'one' | 'other' | 'none' */
  function readShape(marks, cell) {
    if (!marks.length) return 'none';
    const mark = boundsOf([].concat.apply([], marks));
    if (mark.h < READ.tapHeight * cell.h && marks.reduce((sum, s) => sum + pathOf(s), 0) < READ.tapPath * sizeOf(cell)) return 'none';
    return looksLikeOne(marks) ? 'one' : 'other';
  }

  /** How far outside a cell is the middle of the ink, in cells? */
  function awayFrom(marks, cell) {
    const mark = boundsOf([].concat.apply([], marks));
    const outside = (from, length, at) => Math.max(from - at, at - from - length, 0) / length;
    return Math.max(outside(cell.x, cell.w, mark.x + mark.w / 2), outside(cell.y, cell.h, mark.y + mark.h / 2));
  }

  function readStroke(strokes, box) {
    if (!Array.isArray(strokes) || !isCell(box)) return 'none';
    const marks = strokes.map((s) => steady(s, READ.jitter * sizeOf(box))).filter((s) => s.length && !isBlip(s, box));
    const shape = readShape(marks, box);
    return shape === 'one' && awayFrom(marks, box) > READ.outside ? 'misplaced' : shape;
  }

  // Two 1s written one right after the other arrive as one heap of strokes. Sorted from right to left, the strokes
  // of one mark are neighbours, so it is enough to try every way of cutting that row into groups.

  const SPLIT = {
    most: 12, // strokes. More than that is a drawing
    apart: 0.5, // of a cell, between the middles of two marks. A flag or a foot is never that far from its own line
    touching: 0.08, // strokes closer than this belong together, unless both are clearly a 1
    lean: 0.25, // how far a 1 may stand in the neighbour's cell when that one has a 1 of its own
    worth: { one: 10, misplaced: 5, other: 0 },
    cut: 3, // what every further group must be worth
  };

  function readMarks(strokes, boxes) {
    if (!Array.isArray(strokes) || !Array.isArray(boxes) || !boxes.length || !boxes.every(isCell)) return [];
    const cell = boxes[0];
    const all = strokes.map((s, i) => ({ i, ink: steady(s, READ.jitter * sizeOf(cell)) })).filter((s) => s.ink.length);
    all.forEach((s) => {
      const b = boundsOf(s.ink);
      s.x = b.x + b.w / 2;
    });
    const inkOf = (group) => group.map((s) => s.ink);
    const middle = (group) => { const b = boundsOf([].concat.apply([], inkOf(group))); return b.x + b.w / 2; };
    const nearest = (group) => {
      const away = boxes.map((box) => awayFrom(inkOf(group), box));
      const m = away.indexOf(Math.min.apply(null, away));
      return away[m] > READ.outside ? null : m;
    };
    const entry = (kind, mark, group) => ({ kind, mark, strokes: group.map((s) => s.i).sort((x, y) => x - y) });

    const real = all.filter((s) => !isBlip(s.ink, cell)).sort((x, y) => y.x - x.x);
    if (!real.length) { // only taps: one answer for each place that was touched
      const places = all.map((s) => nearest([s]));
      return places.filter((m, i) => places.indexOf(m) === i).map((m) => entry('none', m, all.filter((s, i) => places[i] === m)));
    }

    const read = {};
    const shapeOf = (from, to) => read[from + '-' + to] || (read[from + '-' + to] = readShape(inkOf(real.slice(from, to)), cell));
    let best = null;
    const consider = (cuts) => {
      const groups = cuts.map((from, n) => {
        const to = n + 1 < cuts.length ? cuts[n + 1] : real.length;
        const ink = real.slice(from, to);
        return { ink, x: middle(ink), kind: shapeOf(from, to), mark: nearest(ink) };
      });
      for (let n = 1; n < groups.length; n++) {
        const right = groups[n - 1];
        const left = groups[n];
        if (right.x - left.x < SPLIT.apart * cell.w) return;
        if ((right.kind !== 'one' || left.kind !== 'one') && gapBetween(inkOf(right.ink), inkOf(left.ink)) < SPLIT.touching * sizeOf(cell)) return;
        if (right.mark === null || right.mark !== left.mark) continue;
        // Both lean into one cell: two 1s side by side still are two, if one of them nearly reached its own.
        const m = right.mark;
        const into = (x, box) => Math.max(box.x - x, x - box.x - box.w, 0) / box.w;
        if (boxes[m + 1] && into(left.x, boxes[m + 1]) <= SPLIT.lean) left.mark = m + 1;
        else if (m > 0 && n === 1 && into(right.x, boxes[m - 1]) <= SPLIT.lean) right.mark = m - 1;
        else return;
      }
      let worth = 0;
      groups.forEach((g) => {
        if (g.kind === 'one' && g.mark === null) g.kind = 'misplaced';
        const b = boundsOf([].concat.apply([], inkOf(g.ink)));
        worth += (SPLIT.worth[g.kind] || 0) - SPLIT.cut - b.w / cell.w;
      });
      if (!best || worth > best.worth) best = { worth, groups };
    };

    consider([0]);
    if (boxes.length > 1 && real.length <= SPLIT.most) {
      for (let i = 1; i < real.length; i++) {
        consider([0, i]);
        for (let j = i + 1; j < real.length; j++) consider([0, i, j]);
      }
    }
    // A stray touch goes with whatever it is nearest to.
    all.filter((s) => real.indexOf(s) < 0).forEach((s) => {
      best.groups.slice().sort((g, h) => Math.abs(g.x - s.x) - Math.abs(h.x - s.x))[0].ink.push(s);
    });
    return best.groups.map((g) => entry(g.kind, g.kind === 'misplaced' ? null : g.mark, g.ink));
  }

  /** The smallest distance between the ink of two groups. */
  function gapBetween(one, other) {
    const step = 0.04 * Math.max.apply(null, one.concat(other).map((s) => { const b = boundsOf(s); return Math.max(b.w, b.h); }));
    const dots = (group) => [].concat.apply([], group.map((s) => (step > 0 ? resample(s, step) : s)));
    const others = dots(other);
    return Math.min.apply(null, dots(one).map((p) => Math.min.apply(null, others.map((q) => distance(p, q)))));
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
    bigIsOpen,
    activeCats,
    catView,
    progress,
    insight,
    buy,
    dress,
    readStroke,
    readMarks,
  };
});
