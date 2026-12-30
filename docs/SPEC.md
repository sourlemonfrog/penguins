# פינגווינים: shared build spec (v1)

A Hebrew (RTL) touch game for an 8-year-old on an **Android tablet**, played in Chrome. It trains
**recall of isolated multiplication facts**. The player can already skip-count (8, 16, 24, 32...) but
cannot answer "8×6" without counting up from 8×1. Everything below serves fixing exactly that.

## Hard rules
- Vanilla HTML/CSS/JS. **Classic `<script>` files, no ES modules, no bundler, no dependencies, no network
  requests** (no CDN, no web fonts). It must work by double-clicking `index.html` (`file://`) and offline.
- All UI text in Hebrew: short, warm, readable by an 8-year-old. Address the child in ways that do not
  depend on gender where natural (the game will be shared with other families). No em-dashes in UI text.
- Every maths expression renders LTR (`<bdi dir="ltr">6 × 8</bdi>`), never flipped by RTL.
- No personal details anywhere in the code, the art, the address or the project history. The hero has **no built-in
  name**: the child may type one, and it stays on that device.
- All characters and art are original. Do not resemble Tux, Pingu, Club Penguin, or any known character.
- No visible timer, no lives, no losing. Nothing earned is ever taken away.
- Touch targets at least 64px on tablet. No hover-only behaviour. No long-press for the child.
- Respect `prefers-reduced-motion`. Animate only `transform` and `opacity`.

## Files and owners (only touch files you own)
| File | Owner |
|---|---|
| `js/engine.js`, `tests/engine.test.js` | Engine agent |
| `js/art.js`, `css/art.css`, `tools/gallery.html` | Art agent |
| `index.html`, `css/style.css`, `js/app.js`, `js/audio.js` | Screens agent |
| `docs/SPEC.md`, `tools/serve.js`, everything else | Lead |

Script order in `index.html`: `engine.js`, `art.js`, `audio.js`, `app.js`. CSS: `art.css`, `style.css`.

---

## 1. Learning model (`window.PenguinEngine`, also `module.exports` in Node)
Pure logic: no DOM, no storage, no `Date.now()`/`Math.random()` inside. Time and randomness are passed in.

**Facts.** 36 facts, `a×b` with `2 <= a <= b <= 9`, id `"6x8"` (smaller first). 6×8 and 8×6 are the same
fact, shown in random orientation. An "island" (table) `t` holds the 8 facts containing `t`.

**An answer is classified** as:
- `fluent`: correct, `firstKeyMs <= fluentMs` and `totalMs - firstKeyMs <= 4000`
- `slow`: correct but not fluent (he is probably counting)
- `wrong`
- If `interrupted` (app was hidden mid-question), a correct answer is `slow` but never counts against him.

`fluentMs` comes from `settings.pace`: `relaxed` 6000, `regular` 4000 (default), `quick` 3000.

**Penguin stage per fact** (never goes backwards):
- `egg`: never asked
- `cracked`: asked, not yet recalled reliably
- `chick`: 2 fluent answers in a row in the same day with other questions between them (reachable on day 1)
- `adult`: fluent credit on 3 different days; joins the colony

**Spacing across days.** `day` = integer local-calendar day. First credit = the day it reaches `chick`.
Later credits need `day >= dueDay` and the **first** answer of that day to be fluent. Next `dueDay` after
credit 1,2,3,4,5+ = +1,+3,+7,+14,+30 days. If the first answer of a due day is slow: no credit, due
tomorrow. If wrong: credits drop by one (min 0), due tomorrow, `hungry = true`. `hungry` clears on 2 fluent
answers in a row. Stage shown never regresses.

**Within a round** (`ROUND_LENGTH = 14`):
- Pool = facts of the selected tables, plus up to 2 "visitors": due/hungry facts from other tables
  that were already started.
- At most 3 facts at a time that are being actively learned (`cracked`). Introduce a new `egg` only when there is
  room. Introduction order by partner: 2, 5, 3, 4, 9, 6, 7, 8.
- Re-ask after wrong: 2 questions later, then ~5. After slow: ~3 later, then ~6. After fluent while still
  `cracked`: ~4 later.
- Priority: scheduled re-asks that have come up, then hungry/due, then new facts, then known facts as filler.
  Aim for a mostly successful round, roughly 60-70% already-known once enough facts are known.
- Never the same fact twice in a row. **Never let the order look like the series**: when any alternative exists,
  don't follow `t×n` with `t×(n+1)` or `t×(n-1)`.
- Must behave with a single table and zero history (pool of 8, all eggs): fall back sensibly, never hang.

**Another way to the answer** ("איך עוד מגיעים ל־48?"). Not a shortcut: it shows how multiplication is built, by
deriving from a nearby anchor instead of counting from ×1. It opens by itself only after a mistake, and only when
`hintReady` says the anchor facts are already recalled. Otherwise the child opens it with the bulb button, which always
shows the last answered exercise. It is also on the penguin's card in the colony. Parents can switch it all off
(`settings.hints === false`). A right answer, fast or slow, is never interrupted. Choose by the first rule
that matches a factor, in the order 2, 5, 9, 4, 3, 6, 7, 8 (`n` = the other factor):
2: `n+n` | 5: `10×n`, then half | 9: `10×n`, minus n | 4: `2×n`, doubled | 3: `2×n`, plus n |
6: `5×n`, plus n | 7: `5×n` plus `2×n` | 8 (8×8): `4×8`, doubled.

### API
```js
PenguinEngine.ROUND_LENGTH            // 14
PenguinEngine.FACTS                   // [{id:'2x2', a:2, b:2, product:4}, ...] 36 items
PenguinEngine.createState()           // fresh serialisable state (plain JSON)
PenguinEngine.migrate(raw)            // raw parsed JSON or null -> valid state; bad data -> fresh state, never throws
PenguinEngine.dayOf(date)             // Date -> integer local calendar day (DST-safe)

PenguinEngine.startRound(state, {tables:[8], day, rng})  // -> round (plain object)
PenguinEngine.nextQuestion(state, round, {day, rng})
   // -> {factId, left, right, answer, index /*0-based*/, total, kind:'new'|'learning'|'review'|'known', visitor:bool}
   //    or null when the round is over
PenguinEngine.submit(state, round, {answer, firstKeyMs, totalMs, interrupted, day, now})
   // mutates state+round. -> {correct, grade:'fluent'|'slow'|'wrong', answer, factId, berries,
   //    stageBefore, stageAfter, hatched:bool, joined:bool, hint, showHint:bool}
   // showHint: true on wrong, when the anchors are known and settings.hints is not false
PenguinEngine.finishRound(state, round, {day, now})
   // -> {correct, fluent, total, berries, bonus, hatched:[factId], joined:[factId], tablesCompleted:[t]}

PenguinEngine.hintReady(state, left, right) // -> bool, are the facts this explanation leans on already recalled
PenguinEngine.keepUnknown(state, raw) // copies sections this version does not know from a stored save; call before saving
PenguinEngine.hint(left, right)       // -> {steps:[{expr:'5 × 8', result:40},{expr:'40 + 8', result:48}], text:'...'}
PenguinEngine.factView(state, factId, day) // -> {id,a,b,product,stage,hungry,due,credits,seen,avgMs}
PenguinEngine.tableProgress(state, t, day) // -> {table, eggs, cracked, chicks, adults, hungry, percent}
PenguinEngine.recommend(state, day)   // -> {tables:[...], reason:'start'|'continue'|'add'|'review', add:t|null}
   // table order 2,5,3,4,9,6,8,7. Suggest 'add' once >=75% of the last-played tables are chick or better.
PenguinEngine.SHOP                    // [{id, kind:'wear'|'decor', price, name /*Hebrew*/}]
PenguinEngine.buy(state, itemId)      // -> {ok, reason?:'poor'|'owned'|'unknown'}
PenguinEngine.dress(state, factId, itemId|null)  // one wearable per penguin, must be owned -> bool
```
**Berries:** fluent 3, slow 2, wrong 0, plus 5 for finishing a round. After a wrong answer the UI has him type the
shown answer once; that copy step is UI only and is NOT submitted to the engine.

**State fields the UI reads:** `state.berries`, `state.owned` (array of ids), `state.wear` (`{factId:itemId}`),
`state.settings` (`{pace, sound, }`), `state.lastTables`, `state.history`
(per day: `[{day, asked, correct, fluent}]`, last 60 kept), `state.roundsPlayed`.

**Shop ids.** wear: `hat-red` 20, `scarf-blue` 40, `bow` 70, `earmuffs` 120, `glasses` 180, `crown` 700.
decor: `bush` 30, `snowman` 90, `lights` 150, `sled` 240, `igloo` 350, `slide` 500.
(A steady player earns about 45 berries a round, so the shop lasts about three weeks.)

---

## 2. Art (`window.PenguinArt`)
Every function returns an SVG **string**. Gradient/clip ids must be unique per call (many are inlined together).
Flat, chunky, storybook shapes with soft shading; thick friendly silhouettes that read at 80px.

**Palette:** night-teal sky `#123a52` to `#1f6f86`, aurora raspberry `#e0486f` and mint `#7fe0c3` at low opacity, snow
`#f4f7ff` with lilac shadow `#cfd6f2`, blueberry `#3f51b5`, raspberry `#e0315f`, gold `#ffc23d`, ink `#1c2b45`.

**The hero:** friendly 8-ish kid, messy **blond** hair fully visible (blueberry-blue earmuffs, no hat), rosy cheeks,
raspberry-red puffer jacket, mittens, a woven basket of berries.
**Penguins:** egg-shaped, short, big-eyed, 6+ clearly different variants (body colour, belly shape, tuft, brows,
cheeks) spread deterministically over `variant` 0-35. Chicks are fluffy and grey-lilac.

```js
PenguinArt.hero({pose:'idle'|'cheer'|'think'|'sled'})        // viewBox 0 0 200 260 ('sled': 0 0 320 260, faces LEFT)
PenguinArt.penguin({stage:'egg'|'cracked'|'chick'|'adult', variant, mood:'idle'|'happy'|'hungry', wear:itemId|null})
                                                            // viewBox 0 0 160 200, feet on y=192
PenguinArt.fruit(kind)   // 'blue'|'straw'|'rasp'|'gold'  viewBox 0 0 64 64
PenguinArt.island({table, selected, percent})  // viewBox 0 0 240 200, each table visually distinct; the big digit is drawn
PenguinArt.scene(layer)  // 'sky' 0 0 1600 900; 'far','near','ground' 0 0 1600 400, tile seamlessly in x
PenguinArt.item(id)      // any shop id, viewBox 0 0 120 120
PenguinArt.icon(name)    // 'home','sound','mute','shop','colony','parent','back','erase','check','lock' 0 0 48 48, currentColor
```
`css/art.css` holds idle animations keyed on classes inside the SVGs (blink, bob, flipper wave, egg wobble), prefix `ba-`.

---

## 3. Screens (`js/app.js`)
Travel direction is right-to-left, matching Hebrew: the hero rides a sled heading left.

1. **Home:** title "פינגווינים", or "<name> והפינגווינים" once a name was typed, the hero, a big "משחקים!" button, colony button, sound toggle, small parent button.
2. **Map:** 8 islands. Tapping toggles an island; several can be on. The recommended one glows. Short line of text
   explains the recommendation. Big "יוצאים לדרך!" button (disabled with nothing selected). Preselect the recommendation.
3. **Round (the heart):** the hero slides on the sled past parallax scenery and stops at an egg/penguin with a big speech
   bubble holding the exercise. The child types on an in-game keypad (0-9, erase, check). Right answer: berries fly to the
   penguin, it dances and joins a **parade that grows behind the sled**; next stop. Fluent earns a golden fruit. Hatching
   gets its own short celebration. Slow: same warm success, plus the shortcut once. Wrong: calm "כמעט!", the
   answer and shortcut appear, he types the answer once, and moves on. Progress shown as a trail of 14 berries.
   Start timing when the question is fully visible and input is enabled. Use `visibilitychange` to set `interrupted`.
   Feedback on a fluent answer must be quick (about 1.2s to the next question) to keep the flow.
4. **Round end:** the parade, berries earned, who hatched/joined, "עוד סיבוב" and "למושבה".
5. **Colony:** adults and chicks live in a decorated snow scene (up to 36). Eggs wait in a nest row. Tapping one shows
   its card with the fact (`6 × 8 = 48`) and lets him dress it. Bought decor appears in the scene.
6. **Shop:** wear and decor for berries.
7. **Parent screen:** opened by holding the parent button 2 seconds. 8×8 grid of facts coloured by: not started / counting
   or learning / recalls today / remembers across days, with a legend in words; what to work on next; last days' practice; pace
   setting; reset with confirmation.

Layout: landscape puts scene beside keypad; portrait puts scene above keypad. No page scrolling during a round. Test at 1280×800,
800×1280, 1024×600 and 360×740. Physical keyboard digits, Backspace and Enter also work.

Storage: `localStorage['penguins-v1']`, wrapped in try/catch (must still play if storage is blocked). Save after every
answer. Leaving mid-round keeps what was learned.

**Audio (`window.PenguinAudio`):** synthesised with WebAudio, no files. `unlock()`, `setEnabled(bool)`,
`play('tap'|'correct'|'golden'|'oops'|'hatch'|'join'|'buy'|'finish'|'slide')`. Soft and pleasant; `oops` must not feel like a buzzer.

**Debug hook:** `window.__game = {state, setState(s), go(screen)}` for testing.

---

## 4. Growing the game
The game will follow what the children learn at school. The second land, the cats' orchard (column addition), is specified in
`docs/ORCHARD.md`; its progress is the `orchard` section of the save. What comes after it is not decided.
- A new topic is a new **land**: its own animal, fruit, facts and progress, reached from a world map. The snow land stays.
- Its progress goes in a **new top-level section** of the save, never inside `facts`. Older copies of the game keep sections
  and shop items they don't know (`migrate`, `keepUnknown`), so nothing is lost if one is still open on a device.
- Never rename or reuse existing fact ids, shop ids or save fields. Existing progress must survive every update.
- Reusable as is: grading fluent/slow/wrong, re-asking, spacing over days, parent screen, hero, offline updates.
  Per topic: the facts, the order they are introduced, the explanations and the art.
