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

## Checks that need a person

Not done. Nobody has been named yet.

| Environment | Tester | Date | Result |
| --- | --- | --- | --- |
| Windows, NVDA with Chrome | | | |
| iPhone, VoiceOver with Safari | | | |
