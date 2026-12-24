# Accessibility check

`accessibility.cjs` opens a real form in a real browser, uses it with the keyboard, and reads what Chrome tells a screen reader (its accessibility tree). It covers the findings in [IMPL_PLAN_ACCESSIBILITY.md](../../docs/FinalDesign/specs/IMPL_PLAN_ACCESSIBILITY.md).

It saves nothing. The form's questions are swapped **in memory** for the ones in `form-fixture.cjs`, and only server calls on a short "these only read" list get through. Everything else is stopped in the browser, including any new method nobody has listed yet. `Send` gets a pretend answer so the page after it can be checked.

It never ships: `scripts/` is outside `force-app`, and `axe-core` (the scanner) is a development dependency only.

## Run it

```powershell
$env:PHONE_CHECK_SITE = 'https://<your-site>.my.site.com'
$env:PHONE_CHECK_FORM_ID = '<Id of a published, public QA form>'
$env:ACCESSIBILITY_ORG = '<sf alias of the QA org>'
node scripts/qa/accessibility.cjs --host guest --case all
node scripts/qa/accessibility.cjs --host lightning --case all
node scripts/qa/accessibility.cjs --host studio --case all
```

Each host takes about half a minute. Run Lightning and Studio **one after the other**: a second sign-in ends the first. The guest site can run beside either.

Options: `--case R1,R8`, `--width 320` (default 1280), `--studio-in tab` (the Studio inside Lightning instead of on its own page), `--out <folder>` (screenshots and one JSON per host; default a temp folder), `--site`, `--form-id`, `--org`.

| Exit code | Meaning |
| --- | --- |
| 0 | Every requested case ran and passed |
| 1 | A check failed |
| 2 | Something could not run. **Never a pass**, even when the rest passed |

Guest results need a deploy **and** a site publish first.

## The cases

| Case | What it proves | Hosts |
| --- | --- | --- |
| R1 | Next and Back put focus on the new page, visibly; a blocked Next still goes to the question to fix | guest, lightning, studio (the Design preview) |
| R2 | Matrix rows sit in a group named after their question, in every repeat entry | guest, lightning |
| R3 | Instructions and errors are read with the answer; consent shows the author's label, and a blank one stops Publish | guest, lightning, studio |
| R4 | Required choices are announced; one-answer looks act as radio buttons; uploads say which question they are | guest, lightning |
| R5 | A question goes to another page by keyboard, a section by clicks alone with one Undo, and an answer option by its Move menu | studio |
| R6 | Pictures can be chosen with the keyboard | studio |
| R7a | The form declares its language and follows the menu, also after a quick change of mind. The redirect line is translated (guest only) | guest, lightning |
| INSERT | The Insert answer menu and its field dialog work by keyboard, are named, and give focus back | studio |
| R7b | Untranslated passages. Deferred: `all` lists it, asking for it by name exits 2 | none yet |
| R8 | The progress bar is called "Form progress" and says "Step 1 of 3" | guest, lightning |
| R9 | Theme cards hold no button inside a button | studio |
| SCAN | The axe scanner finds nothing in our components, first screen of all seven layouts | guest, lightning |

A pass here is **not** a sign-off for people using a screen reader. NVDA and iPhone VoiceOver need a person.

## Prove the check can fail

```powershell
node scripts/qa/accessibility.cjs --self-test
```

No browser or org needed. It checks the pass/fail/could-not-run verdicts and that known write calls are stopped.
