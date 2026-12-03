# DEFERRED #25: survey question polish, what's left

Owner rulings 2026-12-02 (chat buttons): drag by the grip · arrows at the answer height ·
optional picture description, warn only on nameless tiles · keep bold, reserve its width.
Points (3) panel names and (4) NPS end labels were done 2026-11-19 and are not touched.

One PR, branch `feat/survey-polish-25`. Everything lives in the respondent renderer
(`finalElementRenderer`, `--c-*` tokens only) except the picture-description field (Studio
inspector) and the publish warning (Apex).

## 1. Ranking

| What | Today | After |
| --- | --- | --- |
| Drag | HTML5 `draggable` on the whole row: desktop mouse only, nothing on touch | Pointer events on the **grip** (`⠿`), so finger, mouse and pen all work. The grip gets `touch-action: none`; the rest of the row does not, so a phone swipe over the list still scrolls the page. Pointer capture on the grip; Escape or a cancelled pointer puts the item back |
| Where it lands | Nothing shown | A 2px line in `--c-accent-mark` between rows at the drop point; the dragged row dims. The order only changes on release |
| Screen readers | Nothing said when an item moves | One polite live region per ranking question: “Beach moved to 2 of 5”, for drags **and** arrow moves. New label `Final_Run_RankMoved` = `{0} moved to {1} of {2}` (added in all four places: XML, `defaults.js`, imports, `FinalGuestController` list) |
| Grip and keyboard focus | Grip is hidden from screen readers. After an arrow move, the handler refocuses the same arrow only if it is enabled | Keep the grip `aria-hidden`. After the rows render, focus the same-direction arrow on the moved item. When the item reaches first place, focus its Down arrow. When it reaches last place, focus its Up arrow. |
| Arrows | 34px, 44px only under 540px | `min-width` and `height` = `var(--c-control-h, 44px)` on every screen: 44px on Comfortable, the density's own height on Compact, and the page frame already lifts it to 44px on phones. The 540px `.rank-btn` override goes |
| Row cursor | `grab` on the whole row | `grab` only on the grip |

## 2. Picture choice alt text

- **Inspector:** each picture option row gets an optional **Describe the picture** text box
  (`lightning-input`, label hidden, placeholder “Describe the picture”). Stored as
  `config.options[i].alt`.
- **Respondent.** Set the image’s `alt` to the translated description or the empty string.
  Give the tile button an explicit accessible name using the translated, trimmed strings.
  Use the label alone for a label-only tile, the description alone for a description-only
  tile, and the label followed by a space and the description when both exist. Show the
  authored label when present. Reserve the existing localized “Untitled” fallback for tiles
  where both strings are blank.
- **Translations:** new `TEXT_KEYS.elementLists` row `{ prefix: 'optalt', list: 'config.options',
  text: 'alt', by: 'value', kind: 'Picture description' }`, so it shows up on the Translate
  screen next to option labels.
- **Publish warning** (`FinalPublishWarnings.forPublish`, a warning, not a blocker): a picture
  option with a picture but **no label and no description** →
  “A picture in “{question}” has no label or description, so screen readers can't tell what it
  is.” One warning per question, with the question attached so the Studio can jump to it.

## 3. Bold on select without the shift

The chip's text moves into `<span class="chip-text" data-text="…">`. Its `::after` holds the
same text in bold at zero height, with `visibility: hidden` on the pseudo-element.
This reserves the bold width and keeps the measurement copy out of the accessible name.
Picking changes the weight; nothing moves. Applies to `.choice-chip` (incl. “Other” and Likert),
`.scale-chip` (numbers and words; emoji faces skip it), `.yn-btn`, and the stacked phone `.mx-dot`
label. Card choices and picture tiles don't bold, so they're untouched.

## 4. Matrix header stays in view

`.mx-head` becomes `position: sticky; top: 0` with the surface it sits on
(`--c-section-bg`, else `--c-content-bg`), so it covers the rows scrolling under it. Glass and
photo looks have see-through surfaces; if rows show through the header there, the header gets
a solid version of the same colour (checked on one glass and one photo look). The stacked
phone view keeps its existing layout. In the wide grid, all three hosts must keep the
column headings visible while matrix rows scroll beneath them. The header scrolls away
with the end of its matrix. A host that clips or scrolls the header away early fails verification.

## 5. Tests

- **Jest, renderer:** grip pointer drag reorders and dispatches once on release; Escape
  restores; a touch on the row (not the grip) does nothing; the live region reads the moved
  text for drags and arrows. Move the second item to first and the penultimate item to last.
  In each case assert focus on the moved item’s enabled opposite arrow and activate it to
  restore the previous order. Also assert same-direction focus after an interior move.
- **Jest, phone sizing.** Update both ranking assertions in `phoneControls.test.js`.
  Replace the wide 34px expectation with base `.rank-btn` assertions for `min-width` and
  `height` using `var(--c-control-h, 44px)`. Replace the literal narrow button override
  expectation with coverage of the page frame’s 44px phone token and its inheritance by
  the arrows at Compact density.
- **Jest, picture tiles and chips.** Assert the image alt and the button name for label-only,
  description-only and combined tiles. For example, expect “Coast”, “Sandy beach” and
  “Coast Sandy beach” respectively. Check the measurement copy’s `data-text` on each
  bolding chip type and the `visibility: hidden` rule on its pseudo-element.
- **Jest, property panel:** the description box writes `options[i].alt`.
- **Jest, translate:** `optalt` keys appear for picture options; the guard and fingerprint
  tests are updated for the new key.
- **Labels sync test** passes with `Final_Run_RankMoved`.
- **Apex, `FinalPublishWarnings`:** nameless picture → warning; labelled or described → none.

## 6. Verify (deployed, before claiming done)

Check the `/apex/FinalStudio` preview, the LEX tab and the republished public site as a guest,
using a light and a dark theme on each host.

- Drag by the grip with a mouse and with emulated touch. Check the insertion line, the
  move announcement and the submitted order. With the keyboard, move an item to each end
  and immediately reverse the move without tabbing.
- Measure the arrows on a wide form at Comfortable and Compact. Each follows the answer
  control height (44px on Comfortable). On a phone-width form at Compact, verify each
  arrow is at least 44px wide and 44px tall.
- Inspect the computed accessible names of the three picture tiles from §5. For chips
  named by their text, check that the name contains the label exactly once before and
  after selection. Measure chip widths and neighboring chip positions in both states.
- On each host, scroll a long, wide matrix until its first rows leave view. Check that
  the headings remain visible and readable over later rows, then leave with the matrix.
- In Studio, publish-check a question containing two nameless pictures. Expect one warning
  that takes the author to that question.

Include before/after screenshots in the PR.

## Not in this PR

- Ranking is still a list of buttons, not a full ARIA drag-and-drop pattern (arrows are the
  accessible path, which is the common practice).
- The stale publish warning that says guests can't upload files (#53 made them work) is a
  separate fix.

## As built (2026-12-02)

- Matrix headings use `position: var(--c-nav-sticky, sticky)`: they stick on the public site, scroll
  with the page in LEX (the page frame's existing LEX ruling, owner 2026-07-11), and cannot stick in
  the Studio preview yet because its box clips them (DEFERRED #74; owner: ship, fix later).
- A described picture with no label keeps an empty caption line, so the picture sits at the top
  and the chosen ✓ still shows.
- The localized fallback name is "(untitled)".
