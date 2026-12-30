# The cats' orchard ("פרדס החתולים"): build spec

The second land of the game. Three-digit exercises: see `docs/ORCHARD-BIG.md`. It trains **column addition** ("חיבור ארוך"). Read `docs/SPEC.md` first: its hard rules
(classic scripts, no dependencies, no network, Hebrew RTL, maths always LTR, no personal details, original
characters, no visible timer, nothing earned is taken away, big touch targets, reduced motion) all apply here.

## What the parent decided. These are not open
1. **The penguins are finished and loved.** Nothing in the snow land may look or behave differently, except the entry
   points listed in section 4. No existing save may lose anything.
2. **The game does not teach a method.** No crates, ten-frames, number lines or "another way". The child sees a plain column
   exercise, as in a school notebook. How it is done belongs to the teacher.
3. **Writing is the point**, above all writing the small 1 on top. The 1 is written by finger; the other digits are typed.
4. **The game never gives away whether a 1 is needed.** The place above the tens looks the same in every exercise. A cat always brings the same
   type of exercise, so during a round nothing may tell which cat is in the tree until the exercise is solved. Who comes down is a surprise.
   Rounds always mix exercises with and without carrying.
5. **Every solved exercise gives something.** There is no speed measure at all: only accuracy.

## The story
The sled reaches a warm orange orchard. The cats who live there pick oranges all day and log them in a notebook,
but they have paws and cannot hold a pencil. They need someone who can write. Behind the leaves of each tree a
shy cat is hiding; when the exercise is solved it gets an orange, climbs down and joins the parade. On a mistake
a cat's paw wipes the wrong digit away. Each round ends at sunset at the juice stand. A cat that was solved
unaided on three different days is not shy any more and moves into the orchard.

## Files and owners (touch only files you own)
| File | Owner |
|---|---|
| `js/orchard-engine.js`, `tests/orchard.test.js` | Engine agent |
| `js/orchard-art.js`, `css/orchard-art.css`, `tools/orchard-gallery.html`, and in `js/art.js` only the additions of section 2 | Art agent |
| `js/orchard-app.js`, `css/orchard.css`, `js/app.js`, `css/style.css`, `js/audio.js`, `index.html` | Screens agent |
| `docs/`, `sw.js`, `tools/release.js`, `manifest.webmanifest`, everything else | Lead |

Script order: `engine.js`, `orchard-engine.js`, `art.js`, `orchard-art.js`, `audio.js`, `orchard-app.js`, `app.js`.
CSS order: `art.css`, `orchard-art.css`, `style.css`, `orchard.css`.
`js/engine.js` and `tests/engine.test.js` do not change. Nobody commits, pushes, or switches branch.

---

## 1. Learning model (`window.OrchardEngine`, also `module.exports`)
Pure logic, same style as `js/engine.js`: no DOM, storage, clock or `Math.random`. `day` and `rng` are passed in.

**Exercises.** Two addends, two columns, sum at most 99. Digits are stored **ones first**. The code should work on arrays of
columns so three digits can be added later, but only two columns are built now.

**Cats.** 20 cats, ids `c01`..`c20`, in this order. Each has a fixed `kind` and `carry`:
| ids | kind | carry | example |
|---|---|---|---|
| c01-c04 | `plain` two digits + two digits | no | 23 + 45 |
| c05-c13 | `carry` two digits + two digits, ones add up to 11-18 | yes | 47 + 38 |
| c14-c16 | `zero` two digits + two digits, ones add up to exactly 10 | yes | 46 + 34 |
| c17-c18 | `short` one addend has one digit | no | 52 + 6 |
| c19-c20 | `short` | yes | 58 + 7 |

Numbers are new every time. Rules: no addend has a 0 digit; two-digit addends are at least 12; `a !== b`; in no-carry exercises the ones
add up to at most 9; tens (with the carry) add up to at most 9; the larger may be on top or below, except in `short`, where the one-digit addend is on top
about a third of the time; the same pair never repeats within a round.

**Cat stage** (never goes backwards): `hidden` never met; `shy` was solved at least once, any way at all; `resident` was solved unaided on 3
different days. Credits: the first unaided solve gives credit 1; the next credit needs `day >= earnDay`. After credit 1, 2, 3, 4, 5+ the
next is due in +1, +2, +5, +10, +20 days. A solve that needed help on a met cat sets `waiting = true` and `dueDay = day + 1`,
without removing credits. `waiting` clears on the next unaided solve. Clock changes must not lock a cat out (see `arrived` in `engine.js`).

**Grade of an exercise**, decided when it is finally solved:
- `solo`: all digits right at the first check, and the 1 present exactly when needed.
- `reminded`: all digits right at the first check, but the 1 was missing (added after being asked) or was written when not needed.
- `helped`: some digit was wrong at some check.

Oranges: `solo` 3, `reminded` 2, `helped` 1, and 5 for finishing a round. Only `solo` earns credits.

**Slips.** When digits are wrong, name the likeliest reason, first match wins (`s` = sum of the ones, `t` = sum of the tens without the 1):
1. `forgot`: ones right, 1 needed, tens equal to `t`
2. `both`: s >= 10 and the child typed 1 then the ones digit of `s` into ones and tens (typed "15" straight through)
3. `mirrored`: the two digits are the right answer swapped
4. `swapped`: s >= 10, ones digit is 1, and `s % 10 !== 1` (wrote the 1 below)
5. `ones`: ones digit wrong
6. `extra`: ones right, 1 not needed, tens equal to `t + 1`
7. `tens`: ones right, tens wrong otherwise

`wrong` lists the cells to wipe: ones wrong means `['ones','tens']`; otherwise `['tens']`; for `extra` with a written 1 also `'carry'`.

**A round** has `ROUND_LENGTH = 6` exercises, each with a different cat.
- About 4 with carrying and 2 without (the last place sometimes switches type, so counting does not help), in a varied order, never 4 in a row of the same type. In the very first round ever: 3 and 3, opening
  with two without carrying.
- With `state.carries === false` (the parent says it was not taught yet) only no-carry cats are used. If fewer than 6 exist, cats may repeat, never twice in a row.
- For each place choose, in order: cats that are waiting, and shy cats that are due; then hidden cats in table order (at most 4 new ones a round, 6 in the first,
  8 a day); then residents due for a check-up; then the met cats with the fewest credits, longest not seen. `zero` and carrying `short` appear only after 3 `carry` cats were met; no-carry `short` after 2 `plain` cats.
- After a `helped` exercise, the place two ahead (if there is one) becomes an exercise of the same type with a cat not used yet, but never
  so that the rest of the round is all one type.

**Reading the finger.** `readStroke(strokes, box)`: `strokes` is a list of strokes, each a list of `{x, y}`; `box` is `{x, y, w, h}` of the carry cell
above the tens, same units. Returns `'one' | 'other' | 'misplaced' | 'none'`.
- `none`: a tap or a tiny scribble (height under 0.22 of the cell and path under 0.35).
- `one`: a child's 1 in any honest form: a straight or slanted line (up to about 40 degrees), drawn up or down, with a flag, with a foot, wobbly, 1 to 3 strokes.
- `other`: clearly something else (0, 2, 3, 5, 7, a horizontal line, a closed loop, a scribble).
- `misplaced`: would be a 1, but its middle is outside the carry cell by more than 0.35 of a cell.
A mark added to a 1 that is already on the page belongs to it (a late flag or foot). When only the 1 is missing, the third mark that cannot be read is accepted, so there is no dead end.
Be generous: a refused real 1 is much worse than an accepted sloppy one. Test with many synthetic strokes, with noise, at cell sizes from 40 to 120px.

### API
```js
OrchardEngine.ROUND_LENGTH          // 6
OrchardEngine.CATS                  // [{id:'c01', kind:'plain', carry:false, variant:0}, ...] 20 items
OrchardEngine.createState()         // {version:1, oranges:0, owned:[], wear:{}, cats:{}, carries:true, introSeen:false,
                                    //  history:[], recent:[], roundsPlayed:0}
OrchardEngine.migrate(raw)          // anything -> valid state, never throws. Unknown fields, unknown cat ids and unknown owned
                                    //  ids are kept untouched, so a newer save survives an older copy of the game
OrchardEngine.startRound(state, {day, rng})                 // -> round, plain object
OrchardEngine.nextQuestion(state, round, {day, rng})
   // -> {catId, a, b, sum, top:[ones,tens|null], bottom:[ones,tens|null], result:[ones,tens], carry:bool,
   //     index, total, stage /* of the cat, before */} or null when the round is over
OrchardEngine.check(state, round, {digits:[ones,tens], carry:bool, day})
   // digits are numbers. Never mutates state unless status is 'solved'.
   // -> {status:'wrong', slip, wrong:[...], tries, ones:{x,y,sum}, tens:{x,y,sum}, show:bool /* from the 3rd miss: show the 1 and the ones digit faintly, never the tens */}
   // -> {status:'needsOne'}                 digits right, 1 needed and missing. Ask for it, then call check again
   // -> {status:'solved', grade, oranges, extraOne:bool, catId, stageBefore, stageAfter, met:bool, settled:bool, credits}
OrchardEngine.finishRound(state, round, {day}) // -> {total, solo, oranges, bonus, met:[catId], settled:[catId]}
OrchardEngine.catView(state, catId, day)  // -> {id, kind, carry, variant, stage, credits, waiting, due, seen, last:{a,b,sum}|null}
OrchardEngine.progress(state, day)        // -> {hidden, shy, residents, waiting, percent}
OrchardEngine.insight(state)
   // parent screen, from the last 40 exercises (`recent`):
   // {asked, solo, kinds:[{key:'plain'|'carry'|'zero'|'short', asked, solo, reminded, helped}], slips:[{slip, count}] sorted, ones:{asked, missed}}
   // ones counts only exercises whose ones reach 10; ones.missed those where the ones digit itself was wrong: a sign that adding up to 20 is not fluent yet
OrchardEngine.SHOP, buy(state, id), dress(state, catId, itemId|null)   // like engine.js; only met cats can be dressed
OrchardEngine.readStroke(strokes, box)
```
`history`: `[{day, asked, solo}]`, last 60. `recent`: last 60 `{day, catId, grade, slip /* first slip or null */}`.

**Shop.** wear: `straw-hat` כובע קש 15, `shades` משקפי שמש 30, `flower` פרח 45, `bandana` בנדנה 70, `leaf-crown` כתר עלים 120.
decor: `lanterns` שרשרת אורות 40, `hammock` ערסל 70, `swing` נדנדה 100, `fountain` מזרקה 160, `treehouse` בית עץ 300.

---

## 2. Art (`window.OrchardArt`)
Same house style as `js/art.js` (its header explains it): SVG strings, unique ids, light from the upper left, flat chunky storybook
shapes, no outlines, thick silhouettes readable at 80px, the same eyes, cheeks and warmth. The two lands must look drawn by one hand.

`js/art.js` additions, without changing any existing output: export its drawing helpers as `PenguinArt._` for `orchard-art.js`, and give `hero()` an
`outfit: 'summer'` option (default stays the winter outfit): raspberry-red T-shirt, shorts, sandals, no earmuffs, a small straw hat
hanging on the back, a basket of oranges, all hair colours and both hair styles. Poses `idle`, `cheer`, `think`, and `cart`: the same sled, now on four
wooden wheels, viewBox `0 0 320 260`, facing LEFT, the match of `sled`.

**Palette:** late golden afternoon. Sky from teal `#1f7f96` at the top (white headings sit there and must stay readable) through `#7cc4b8` to peach `#ffdca6` at the
horizon; hills `#5fa37a`, `#3f8a63`; grass `#8cc466` with shade `#6aa84f`; trunks `#8a5a3b`; leaves `#3e9a5c`, `#2c7a4b`, light `#74c475`; orange `#ff9a2e`
with shade `#e06f12`; lemon `#ffd94a`; blossom `#fff6ee`; ink `#1c2b45`.

**Cats:** short, round, big-eyed, 20 clearly different ones by `variant` 0-19: coat (tabby, tuxedo, calico, patches, solid, points, socks), colours, ear and tail
shapes, fluffy or smooth, brows, eye colour. Kittens are smaller with a bigger head. Do not resemble Garfield, Hello Kitty, Pusheen, Felix, Tom, or any other known cat.

```js
OrchardArt.cat({variant, size:'kitten'|'grown', mood:'idle'|'happy'|'miss', wear:itemId|null, drink:bool})
      // viewBox 0 0 160 200, feet on y=192, same box and scale as PenguinArt.penguin. wear also accepts 'scarf' (not in the shop). drink: holds a juice glass
OrchardArt.tree({variant, state:'hidden'|'peek'|'empty', mood})   // the grove
OrchardArt.tree({look: 0-5, state:'secret'|'empty'})             // the stops of a round: two curious eyes that are the same for every cat;
      // `look` only varies the leaves and oranges, and 'empty' with the same `look` is the same tree with its leaves open
      // viewBox 0 0 260 320, trunk foot on y=312. variant is the cat's. hidden: only eyes, an ear or tail tip between the leaves, in the cat's
      // colours; peek: face and paws out; empty: the leaves still open, nobody inside. A few oranges in every tree
OrchardArt.fruit(kind)     // 'orange'|'gold'|'lemon'|'blossom'  viewBox 0 0 64 64
OrchardArt.scene(layer)    // 'sky','dusk' 0 0 1600 900; 'far','near','ground' 0 0 1600 400: same geometry as the snow scene (ground surface at
                           // the same height), tiles seamlessly in x
OrchardArt.land(name)      // 'snow'|'orchard', viewBox 0 0 480 360: a picture of each land for the world map, a pair
OrchardArt.stand()         // the juice stand, viewBox 0 0 320 260
OrchardArt.wiper(variant)  // a cat's foreleg with a soft paw, reaching in from below to wipe, viewBox 0 0 120 260, paw centre at 60,46
OrchardArt.paw(colour)     // a paw print, viewBox 0 0 64 64
OrchardArt.item(id)        // every orchard shop id, viewBox 0 0 120 120
OrchardArt.icon(name)      // 'orchard','world','pencil' 0 0 48 48, currentColor
```
`css/orchard-art.css`: idle life, prefix `oa-`, only transform and opacity, honours `.ba-calm`, `.ba-still` and reduced motion.

---

## 3. Screens (`js/orchard-app.js`)
`orchard-app.js` defines `window.OrchardScreens = function (kit) { ... }`, called by `app.js` before the first `go()`. `kit` hands over the existing tools (`el`, `$`, `$$`, `anim`, `fly`,
`burst`, `modal`, `btn`, `iconBtn`, `go`, `screens`, `World`, `Snd`, `sleep`, `frame`, `size`, `calm`, ...) and getters for anything reassigned, such as `state`.
Reuse them; do not copy them. The look must be the game's own: same buttons, keys, top bar, modals, motion.

**Saving. Mind the trap:** `save()` calls `E.keepUnknown(state, stored)`, and `orchard` is unknown to `engine.js`, so the *old* stored orchard would
overwrite the new one. Hold the orchard in its own variable (`OrchardEngine.migrate(state.orchard)` on load) and assign `state.orchard = orchard` after `keepUnknown`, before writing.
The save stays one object under `penguins-v1`. Save after every solved exercise. Handle `setState` and the parent's wipe too.

1. **World** (`world`): "לאן נוסעים?" Two big pictures: "ארץ השלג" with "לוח הכפל" below, and "פרדס החתולים" with "חיבור ארוך" below, each with a small, friendly
   progress line; a "חדש!" badge on the orchard until it was visited. Snow goes to the existing `map`, the orchard to `tale` the first time and then to `grove`.
2. **Tale** (`tale`): four picture pages, built and turned like the existing help screen. Opened again by "?" in the grove.
   - "הגענו לפרדס!" / "המזחלת יצאה מהשלג והגיעה לארץ חמה, לפרדס מלא תפוזים. המון חתולים גרים כאן."
   - "יש רק בעיה אחת" / "החתולים קוטפים תפוזים כל היום ורושמים הכול במחברת. אבל קשה מאוד לכתוב עם כפות!"
   - "צריך כאן מישהו שיודע לכתוב" / "פותרים כמו במחברת, ספרה בכל משבצת. אם צריך 1 קטן למעלה, כותבים אותו עם האצבע."
   - "החתולים יורדים מהעץ" / "על כל תרגיל שפותרים, חתול מקבל תפוז ומצטרף לתהלוכה. אם פותרים איתו לבד בשלושה ימים שונים, הוא עובר לגור בפרדס!"
3. **Grove** (`grove`), the land's home: residents live in the scene with the bought decor; shy cats peek from trees; hidden ones are eyes between leaves in a row of
   trees, captioned "עוד 12 חתולים מסתתרים בין העלים". Big button "יוצאים לקטוף!", shop button, orange purse, "?". Tapping a cat opens its card: picture, the last exercise solved with it,
   a line about it, three paw prints for the three days, and dressing up (met cats only).
4. **Harvest** (`harvest`), the round. The hero rides the cart from tree to tree, the parade walks behind, as in the penguins' round.
   - **The notebook page is the star.** A real sheet of squared paper: carry row, first addend, second addend with + on its left, a line, result cells. Digits are
     large and line up exactly by column. Everything LTR. Faint paw prints on the margins. On 1280x800 a square is about 90px or more; on small phones as large as fits.
   - Result cells: the **ones cell is active first**, then tens after a digit is typed. Tapping a cell makes it active and typing replaces its digit. Erase clears the active cell, or the last
     one filled when the active one is empty. The check key works only when both are filled (otherwise the empty cell shakes).
   - **The carry place** shows no box, tint or placeholder at any time before a mistake. The finger may write anywhere in that row and a little beyond it; ink follows the finger with no lag
     (pointer events with coalesced points, pen-like width, `touch-action: none`). Up to 3 strokes, read about 450ms after the last one lifts. A recognised 1 **stays in the child's own
     handwriting**, eased gently to fit the place. Tapping it selects it, and erase removes it. It can be written before or after the digits. A keyboard and switch path: ArrowUp puts a plain 1 there, again removes it;
     the place is a focusable button labelled "מקום ל־1 קטן, מעל העשרות".
   - The tree at a stop is `tree({look: q.index, state:'secret'})`: nothing in the picture, the sounds, the spoken text or the order of events hints at the cat or its stage.
   - **Solved:** ones and tens turn green, an orange flies from the basket to the tree, the leaves open, the cat climbs down, eats, dances, hops into the parade.
     `solo` gets a golden orange as well. A quick, happy beat (about 2s), then the next tree. First settling as a resident gets a short celebration like the penguins' `party`.
   - **Wrong:** a soft sound, the message, and a paw reaches in and wipes the cells in `wrong`. The digits that are right stay. From the third miss (`show`) the small 1
     and the ones digit appear faintly, to write over, and the message names the digits to add in the tens. The tens digit is never revealed (the parent's decision).
   - Messages have a fixed place that never moves the page: beside it in landscape, below it in portrait. They are spoken by a small cat sitting by the notebook.
   - Progress: six small oranges. Exit asks as in the penguins' round.
5. **Harvest end** (`feast`): sunset (`dusk`), the juice stand, the hero and the whole parade drinking, oranges earned, who came down from the tree and who moved in. "עוד סיבוב", "לפרדס", home.
6. **Orchard shop** (`stall`): like the existing shop, for oranges.

**Texts of the round** (keep all of them in one `TEXT` object at the top of the file: the class word for the small 1 may change):
| When | Text |
|---|---|
| first exercise of a round | כותבים ספרה בכל משבצת, ובסוף ✓ |
| solved solo, by turns | נכון! תפוז לחתול! / בדיוק ככה! / הכול במקום! / איזו כתיבה! |
| solved with help | נכון! תפוז לחתול! |
| needsOne | נכון! חסר רק ה־1 הקטן למעלה. |
| after it was written | עכשיו הכול במקום! |
| extraOne | נכון! הפעם לא היה צריך 1 למעלה. |
| stroke `other` | כאן כותבים רק 1 קטן: קו אחד מלמעלה למטה. |
| stroke `misplaced` | למעלה כותבים רק מעל העשרות. |
| `forgot`, no 1 written | כמעט! 7 ועוד 8 הם 15. ה־5 כבר במקום, ואת ה־1 כותבים למעלה. |
| `forgot`, 1 written | כמעט! מוסיפים לעשרות גם את ה־1 הקטן שלמעלה. |
| `both` | כמעט! בכל משבצת כותבים ספרה אחת. 7 ועוד 8 הם 15: את ה־5 כותבים למטה, ואת ה־1 למעלה. |
| `swapped` | כמעט! 7 ועוד 8 הם 15. את ה־5 כותבים למטה, ואת ה־1 למעלה. |
| `mirrored` | כמעט! הספרות התחלפו: היחידות בצד ימין, והעשרות בצד שמאל. |
| `ones`, first miss | כמעט! בודקים שוב את היחידות. כמה זה 7 ועוד 8? |
| `ones`, second miss | 7 ועוד 8 הם 15. (when s >= 10 add: את ה־5 כותבים למטה, ואת ה־1 למעלה.) |
| `extra`, 1 written | כמעט! 3 ועוד 4 הם 7, אז לא צריך 1 למעלה. |
| `extra`, not written; `tens` | כמעט! היחידות נכונות. מחברים שוב את העשרות. |
| third miss, ones wrong | as `ones`, second miss |
| third miss, only tens wrong | היחידות כבר במקום. עכשיו מחברים את העשרות: 1 ועוד 4 ועוד 3. |
| the same, with a single digit in the tens | היחידות כבר במקום. בעשרות יש רק ספרה אחת, אז אין מה להוסיף לה. |

When `forgot`, `both` or `swapped` say that a 1 goes on top and it is not there yet, the place may glow softly until it is written. That is the only time it is marked.

## 4. The only changes to the snow land
- Home: "משחקים!" opens `world`. One of the three friends on the home screen is a met cat, once there is one. "המושבה" stays; when the orchard was visited a matching "הפרדס" button joins it.
- `World` can switch scenery by land; snow is the default and looks exactly as now. In the orchard the snowflakes are drifting blossom petals and there is no sea.
- `map` back button returns to `world`.
- Colony: on every third day (`day % 3 === 1`), if a cat was met, a kitten in a scarf stands among the penguins; tapping it says "באתי לבקר! איזה קור נעים." In the grove on `day % 3 === 2`, if a penguin hatched, it visits with
  `wear:'glasses'` and says "באתי לבקר! איזה חם ונעים." Decoration only.
- Parent screen: a switch at the top, "לוח הכפל" and "חיבור ארוך". The first shows today's screen unchanged. The second, in the same card style: what goes well alone and what still needs help, by kind of exercise with an
  example of each; the commonest slip in plain words with an example; if `ones.missed` is at least a quarter of 12 or more exercises, a gentle note that practising addition up to 20 by heart would help; the last two weeks;
  how it works; and a switch "תרגילים עם 1 קטן למעלה": מופיעים / עוד לא למדו בכיתה (`carries`). The shared cards (character, start over) stay reachable from both, and the start-over text says it erases both lands.

## 5. Layout and quality bar
Test at 1280x800, 800x1280, 1024x600 and 360x740. No page scrolling in a round. Keypad exactly as in the penguins' round. Text on the bright scenery must stay readable: use the game's dark pills or its paper cards.
Hebrew texts are short, warm, gender neutral towards the child, without em-dashes.
