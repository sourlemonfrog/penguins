# Three-digit additions in the cats' orchard: build spec

Extends `docs/ORCHARD.md`; everything there still holds, above all "What the parent decided". Where the two differ, this file wins.
The two-digit orchard is **live and children have progress in it**. Nothing about it may change, except what is said here.

## Decisions
1. Sums up to 999, so no thousands. The page gets one more column.
2. The small 1 may be needed above the tens, above the hundreds, above both, or nowhere. The game never tells which, before a mistake.
3. They join gradually, once two-digit exercises with a 1 go well unaided. The parent can bring this forward or put it off.
4. After mistakes the cat explains and names the digits to add, but **neither the tens digit nor the hundreds digit of the answer is ever revealed**, in any message or picture.
5. New cats bring them, so there is somebody to wait for after the first 20.

## Files and owners: as in `docs/ORCHARD.md`. Nobody commits, pushes or switches branch.

---

## 1. Engine (`js/orchard-engine.js`, `tests/orchard.test.js`)

**Everything becomes a list by column, ones first.** `mark 0` is the small 1 above the tens, `mark 1` the one above the hundreds.

**New cats** `c21`..`c32`, variants 20-31, `size: 3` (the first 20 have `size: 2`):
| ids | kind | marks needed | example |
|---|---|---|---|
| c21-c22 | `bigPlain` | none | 243 + 325 |
| c23-c25 | `bigTens` | above the tens | 247 + 325 |
| c26-c28 | `bigHundreds` | above the hundreds | 263 + 375 |
| c29-c30 | `bigBoth` | both, and the tens reach 10 even without the first 1 | 247 + 385 |
| c31-c32 | `bigChain` | both, and the tens reach 10 **only because of** the first 1 (they add up to 9) | 247 + 358 |

Rules for numbers: no addend has a 0 digit; `a !== b`; sum at most 999; no digit repeated three times in an addend. In about a quarter of the exercises of `bigTens`, `bigHundreds`
and `bigBoth` one addend has two digits (on top in a third of those). `bigChain` and `bigPlain` always have two three-digit addends.

**Opening.** `state.big`: `'auto'` (default) | `'on'` | `'off'`. `bigIsOpen(state)`:
- `carries === false` or `'off'`: closed. `'on'`: open.
- `'auto'`: open once all 20 two-digit cats were met and, among the last 12 two-digit exercises that needed a 1, at least 9 were `solo`, on at least 2 different days. Then `state.bigOpened = true` and it stays open.
- `state.bigNews` is true from the first opening until the screens have told the child (they set it to false).
While closed, the new cats do not exist for the child: not counted, not listed, not chosen. Cats already met stay visible even if the parent switches back to `'off'`.

**Rounds** keep 6 exercises. Once open: 2 big ones in each of the first two rounds, then 3, and 4 once 8 big cats were met; back to 2 when all big cats are residents and some two-digit ones are not. Never fewer than 2 two-digit ones. Both sizes are mixed in a varied order. The two-digit places
keep about the same share with a 1 as today. Among the big ones the four patterns of marks must be varied, so that knowing about the first 1, or about earlier exercises, says little about the second: measure it.
Unlocking inside the big group: `bigPlain`, `bigTens` first; `bigHundreds` after 2 `bigTens` cats were met; `bigBoth` after 2 `bigHundreds`; `bigChain` after 1 `bigBoth`. New cats a round and a day: as today, over both groups.
After a `helped` exercise the follow-up two places later has the same size and, when possible, the same marks.

**Oranges** for big ones: `solo` 4, `reminded` 3, `helped` 2.

**Checking.** Column totals include the 1 that comes in. Find the first wrong column `k` from the right; wipe it and every digit to its left, as today.
Slips, first match wins; `place` is the column it happened in (0 ones, 1 tens, 2 hundreds):
1. `forgot`: a 1 should have come into column `k` and the digit is exactly what comes without it
2. `both`: the total of column `k` is 10 or more and the child typed 1 there and then the total's ones digit in the next column
3. `mirrored`: all digits right but in reversed order
4. `swapped`: the total is 10 or more, 1 was typed, and that is not the total's ones digit
5. `ones`: `k` is 0
6. `extra`: no 1 comes into column `k` and the digit is one too many
7. `tens` or `hundreds`: otherwise
Two-digit results must stay exactly as they are now for every exercise and every answer: prove it against the version in git tag/commit `841010b`.

### API changes
```js
CATS items: {id, kind, size:2|3, marks:[bool]|[bool,bool], carry:bool /* any */, variant}
nextQuestion -> as today, with lists of 2 or 3, plus {size, marks:[...]}          // `carry` stays: is any mark needed
check(state, round, {digits:[...], marks:[...], day})                             // still accepts {carry} for two digits
   // wrong    -> {status, slip, place, wrongCells:[column...], wrongMarks:[mark...], tries, show, columns:[{x, y, one /*0|1 comes in*/, sum}...]}
   //             (keep the old fields `wrong`, `ones`, `tens` for two digits until the screens stop using them)
   // needsOne -> {status, missing:[mark...]}
   // solved   -> as today, plus {extraMarks:[mark...]}
bigIsOpen(state), activeCats(state)   // the cats that exist for this child now
progress(state, day)                  // counts only activeCats; plus {total}
insight(state, 2|3)                   // default 2: exactly today's result. 3: kinds bigPlain, bigTens, bigHundreds, bigBoth, bigChain; `ones` as today
readMarks(strokes, boxes)
   // boxes: one per mark, neighbours touching. Splits the strokes by the column they belong to, so that two 1s written quickly one after the other are read as two.
   // -> [{kind:'one', mark, strokes:[index...]} | {kind:'other'|'misplaced'|'none', mark|null, strokes:[...]}...]
```
`recent` keeps 120 entries. Migration: all new fields optional, defaults as above; saves of the live version load without any loss; a save of this version opened by the live version (`841010b`) and saved there comes back
unharmed, except that live keeps only the last 60 `recent` entries, which feed the parent page (test it with the real old file: `git show 841010b:js/orchard-engine.js`).

---

## 2. Art (`js/orchard-art.js`, `tools/orchard-gallery.html`)
12 more cats, variants 20-31, in all states, moods, sizes, wearables and trees. As lovable as the first 20 and clearly different from them and from each other: this is a new group of visitors from the far side of the orchard, so be bolder with
colour, coat, ears, tail and fluff, while staying soft storybook cats from the same hand. Look closely at the pairs that are already similar (7 and 19) and do not add more of those. The first 20 stay exactly as they are (prove it).
Nothing else is needed.

---

## 3. Screens (`js/orchard-app.js`, `css/orchard.css`)
- **The page** gets a hundreds column for big exercises; the digits still line up exactly and the squares stay as large as fits: at 1280x800 at least 84px, and wherever possible no smaller than for two digits.
  The message, the cat by the page and the keypad stay where they are. A two-digit exercise looks exactly as it does now, also in a mixed round.
- **Two places for the 1**, above the tens and above the hundreds, unmarked. The child may write them in any order, before or after the digits, and one right after the other without waiting. Each keeps the child's own handwriting,
  can be tapped, erased and rewritten on its own, and a late flag or foot joins the right one. Above the ones is `misplaced`.
  ArrowUp works above the active column (above the tens when the ones are active). Two focusable places: "מקום ל־1 קטן, מעל העשרות", "מקום ל־1 קטן, מעל המאות".
- Typing runs ones, tens, hundreds.
- **From the third miss** (`show`): the ones digit faintly, as today; the 1 above the tens faintly if needed, as today; the 1 above the hundreds faintly only when it is needed **and the tens are already right**.
- **When they open** (`bigNews`): the next time the child comes to the grove, or taps "עוד סיבוב" at the feast, a short friendly announcement with two of the new cats: title "הגיעו חתולים חדשים!", text "הם באו מהצד הרחוק של הפרדס, ומביאים איתם תרגילים גדולים יותר: עם מאות!", button "איזה כיף!".
- **Grove** with up to 32 cats, at all four sizes, still pretty and tappable. Counts use `progress().total`.
- **Parent tab:** a card "תרגילים עם מאות" with three choices, in the style of the existing pace setting: "כשמוכנים" (מומלץ. נפתח לבד אחרי שפוגשים את 20 החתולים הראשונים, כשתרגילים עם 1 למעלה הולכים טוב לבד), "כבר עכשיו", "עוד לא". Say whether they are open now.
  Once open, a second group of rows in "מה הולך טוב לבד" for the five kinds, with examples and plain names, and the common slip of the big ones. When `carries` is off, this card explains that it waits for that.
  Update "איך זה עובד" where it speaks of two digits only.
- Feast, card, tale and shop must cope with longer exercises such as `247 + 385 = 632`.

**Texts for big exercises** (two-digit texts stay word for word). `{p}` is העשרות or המאות, whichever the 1 belongs above:
| When | Text |
|---|---|
| needsOne, one missing | נכון! חסר רק ה־1 הקטן מעל {p}. |
| needsOne, two missing | נכון! חסרים רק שני ה־1 הקטנים למעלה. |
| extraOne | נכון! הפעם לא היה צריך 1 מעל {p}. (both: נכון! הפעם לא היה צריך 1 למעלה.) |
| stroke misplaced | למעלה כותבים רק מעל העשרות ומעל המאות. |
| `forgot`, tens, no 1 written | כמעט! 7 ועוד 5 הם 12. ה־2 כבר במקום, ואת ה־1 כותבים מעל העשרות. |
| `forgot`, hundreds, no 1 written | כמעט! 1 ועוד 4 ועוד 8 הם 13. ה־3 כבר במקום, ואת ה־1 כותבים מעל המאות. |
| `forgot`, 1 written | כמעט! מוסיפים ל{עשרות / מאות} גם את ה־1 הקטן שלמעלה. |
| `both` / `swapped` in the ones | as for two digits, ending in: ואת ה־1 מעל העשרות. |
| `both` / `swapped` in the tens | כמעט! כשבעשרות יוצא 10 או יותר, כותבים למטה את הספרה הימנית, ואת ה־1 מעל המאות. |
| `mirrored` | כמעט! הספרות התחלפו: היחידות בצד ימין, אחר כך העשרות, והמאות בצד שמאל. |
| `ones` | as for two digits (second miss with a 1: ...ואת ה־1 מעל העשרות.) |
| `extra` in the tens, 1 written | as for two digits, ending in: אז לא צריך 1 מעל העשרות. |
| `extra` in the hundreds, 1 written | כמעט! העשרות לא הגיעו ל־10, אז לא צריך 1 מעל המאות. |
| `tens`; `extra` in the tens without a 1 | כמעט! היחידות נכונות. מחברים שוב את העשרות. |
| `hundreds`; `extra` in the hundreds without a 1 | כמעט! היחידות והעשרות נכונות. מחברים שוב את המאות. |
| third miss, tens | היחידות כבר במקום. עכשיו מחברים את העשרות: 1 ועוד 4 ועוד 8. |
| third miss, hundreds | היחידות והעשרות כבר במקום. עכשיו מחברים את המאות: 1 ועוד 2 ועוד 3. |
| the same, one digit only | היחידות והעשרות כבר במקום. מסתכלים על המאות: באיזה מספר יש מאות? |

Leave the 1 out of a list when none comes in. The place may glow, as today, when a message says that a 1 goes there and it is missing.
