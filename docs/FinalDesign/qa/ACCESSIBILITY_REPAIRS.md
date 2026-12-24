# Accessibility repairs: evidence log

Plan: [IMPL_PLAN_ACCESSIBILITY.md](../specs/IMPL_PLAN_ACCESSIBILITY.md). Checker: [accessibility.md](../../../scripts/qa/accessibility.md).

## Baseline, 2026-12-23

Main at `71bc0390`, the same build on `revclouddev` and on the published site. Width 1280. Nothing repaired yet. Guest and Lightning gave the same answers on every shared check.

| Case | Checks passing | What fails |
| --- | --- | --- |
| R1 Stepper, Tabs, Rail, **Split Hero** | 2 of 7 each | After Next, focus stays on the Next button; the next Tab falls to the top of the document. Back is the same. |
| R1 One at a time, Split Hero one at a time | 6 of 7 each | Focus lands on the new screen but nothing shows it. |
| R2 Matrix | 3 of 5 | Rows are named and required; no group carries the question. |
| R3 Instructions | 1 of 4 | Caption and error are never read with the box. |
| R3 Consent | 2 of 5 | Author's label is only in the code, terms aren't its description, a blank label leaves the box unnamed. |
| R4 Choices | 4 of 22 | One-answer chips, cards and pictures are on/off buttons; none of the six looks says it's required; Yes/No ignores arrow keys. |
| R4 Upload with the form | 0 of 4 | Every button is just "Add a file". |
| R4 Upload right away | 2 of 3 | Named, but not announced as required. |
| R5 Move | 0 of 1 | No Move button. |
| R6 Option pictures / image block | 1 of 4 / 1 of 3 | The keyboard can't reach the file control. |
| R7a Language | 2 of 3 | The form doesn't declare its language. The redirect line is translated (PR 587). |
| R8 Progress bar | 1 of 3 | No name and no "Step 1 of 3". |
| R9 Theme cards | 0 of 3 | 15 buttons inside theme cards in the gallery, 1 in the small theme picture. |
| SCAN | 6 of 7 layouts clean | Stepper: the unnamed progress bar (R8). |

The phone-width check still passes all 18 pages and its ten self-tests after sharing its test form.

## Slice 6, part 1: theme cards (R9), 2026-12-23

The button drawn in each theme preview was a real button inside the clickable card. It's now only drawn, and screen readers skip the preview and read the card's name.

| | Before | After |
| --- | --- | --- |
| Buttons inside gallery cards | 15 | 0 |
| Buttons in the small theme picture (Design) | 1 | 0 |
| axe `nested-interactive` | 15 cards | 0 |
| Look, 1280 x 900 | [before](accessibility-repairs/6-theme-cards/before.png) | [after](accessibility-repairs/6-theme-cards/after.png): 12 pixels differ, by at most 2 of 255 |

Checked on the Studio page, in the Studio's Lightning tab and at 690px wide. Jest covers all eight preview shapes, both card modes, and one pick each for Enter, Space and a click. Respondents never load this component, so no site publish.

Still open in slice 6: the two picture uploads (R6), which live in `finalPropertyPanel`.

## Slice 1: Next and Back land on the page (R1), 2026-12-24

After Next or Back, keyboard focus now goes to the new page, the page scrolls into view, a screen reader hears its name, and keyboard users see a ring around it. A mouse click or a tap shows no ring. Picking a step, tab or page name leaves focus on what was picked.

Baseline rerun first on main at `1b13ea07`: same results as above.

| | Before | After |
| --- | --- | --- |
| Stepper, Tabs, Rail, Split Hero | 2 of 7 checks | 8 of 8 (one check added: the page says its name) |
| One at a time, Split Hero one at a time | 6 of 7 | 8 of 8 |
| Look with the keyboard | [before](accessibility-repairs/1-next-and-back/before-stepper.png) | [after](accessibility-repairs/1-next-and-back/after-stepper.png), [on a phone](accessibility-repairs/1-next-and-back/after-split-hero-phone.png) |

Checked on the public site and the Lightning tab at 1280 and 320 wide, in a window only 420px high so that Next starts below the fold, and in the Studio's Design preview. The checker no longer counts a transparent outline as a visible ring.

A name is the page name (One at a time: the section title first), or "Step 2" when the author left it empty.

## Checks that need a person

Not done. Nobody has been named yet.

| Environment | Tester | Date | Result |
| --- | --- | --- | --- |
| Windows, NVDA with Chrome | | | |
| iPhone, VoiceOver with Safari | | | |
