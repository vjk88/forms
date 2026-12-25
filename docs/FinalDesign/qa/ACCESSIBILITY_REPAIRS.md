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

## Slice 2: matrix, progress bar and one-answer choices (R2, R8, part of R4), 2026-12-24

- **Matrix:** the question names a group around its rows. A row without a statement reads "(untitled)", never an id.
- **Progress bar:** called "Form progress" and reads "Step 1 of 3", also when the author hides the count.
- **Yes/No, one-answer chips, cards and pictures** are radio buttons sharing one key handler: one Tab stop, arrows move, pick and wrap. Several-answer questions stay on/off buttons.
- **Other:** arrowing onto it stays on the button; clicking, Space or Enter goes to its text box. Typed words survive a detour to another option, and are sent only while Other is picked. Clicking a picked Other no longer unpicks it.

| | Before | After |
| --- | --- | --- |
| R2 Matrix | 3 of 5 | 5 of 5 |
| R8 Progress bar | 1 of 3 | 3 of 3 |
| R4 Choices | 4 of 22 | 21 of 24 (two Other checks could run at last; the 3 left are slice 4) |
| SCAN | 6 of 7 layouts | 7 of 7 |
| Look, 1280 x 900 | | Matrix, progress bar and stepper: not one pixel differs. [Other after arrowing](accessibility-repairs/2-choices/after-other.png) |

**Corrects slice 1.** In the Side rail layout the questions scroll in a column of their own. That column cut the ring down to [one line](accessibility-repairs/2-choices/before-side-rail-ring.png), and a long next page opened near its end. Both are fixed ([after](accessibility-repairs/2-choices/after-side-rail-ring.png)). The checker had passed them because it only asked whether a ring existed; it now also checks that no scroll box cuts it off, and runs long pages on Side rail and Split Hero.

Checked on the public site and the Lightning tab at 1280 and 320, and Next and Back in the Studio preview. APG radio pattern followed, with one difference: arrows with Alt, Ctrl or Cmd are left to the browser.

## Slice 3: instructions and consent (R3), 2026-12-24

- **Instructions and errors** are read with the control they belong to, in that order, on all 22 kinds of question the checker draws. Text behind the help bubble stays there.
- **How:** Salesforce's text boxes, date, dropdown and toggle pass `aria-describedby` on to the real control, so no workaround was needed. Its radio and checkbox groups drop it (seen on both hosts), so their hidden group label carries the same words instead.
- **Consent** shows the author's label beside the box, with the terms under it. Clicking the label ticks the box; a link in the terms never does. No label (an older form): it says "Consent" (`Final_Run_Consent`, translatable).
- **Also fixed:** a consent that starts ticked, or was ticked before Back, now shows its tick. Only the answer remembered it before.
- **Publish** refuses a consent without a label: "Enter a checkbox label for this consent question." The dialog and the server share one check. Drafts still save.

| | Before | After |
| --- | --- | --- |
| R3 Text question | 1 of 4 | 4 of 4 |
| R3 Every kind of question | new check | 22 of 22 |
| R3 Consent | 2 of 5 | 6 of 6 |
| R3 Publish (Studio) | new check | 3 of 3 |
| SCAN | 7 of 7 | 7 of 7, now with every kind of question on the page |
| Look | [before](accessibility-repairs/3-instructions/before-consent.png) | [after](accessibility-repairs/3-instructions/after-consent.png), [phone](accessibility-repairs/3-instructions/after-consent-phone.png), [Publish](accessibility-repairs/3-instructions/after-publish-blocked.png) |

Checked on the public site at 1280 and 320, the Lightning tab, and the Studio preview.

## Slice 4: required cues and uploads (rest of R4), 2026-12-24

- **Several-answer chips, cards and pictures** say "required" after their instructions. `aria-required` isn't allowed on a group of on/off buttons, so it is part of the description. Salesforce's own checkbox group already said it.
- **Upload sent with the form:** the button is called "Add a file — Transcript". Its file types, "required" and any error are its description.
- **Upload right away:** the question's group says instructions, "required" and the error. The plan had two new settings on `finalFileUpload` for this; the group around it already had the words, so none were needed. The uploader's own group is now named by what it accepts, so the question isn't said twice.
- **One scanner exception:** axe wants the size and type hint in the upload button's name because it is drawn inside the button. WCAG 2.5.3 doesn't count format hints as the label, and the hint is read as the description. The checker lets this one button pass that one rule, only while its name starts with its own words.
- **Corrects slice 3:** a refused file and a missing answer shown together shared one id.

| | Before | After |
| --- | --- | --- |
| R4 Choices | 22 of 25 | 25 of 25 |
| R4 Upload with the form | 0 of 4 | 4 of 4 |
| R4 Upload right away | 2 of 3 | 3 of 3 |
| SCAN | 7 of 7 | 7 of 7, now with uploads on the page |
| Look | | Not one pixel differs (public site, three screens) |

Checked on the public site at 1280 and 320 and on the Lightning tab.

## Slice 6, part 2: picture uploads (R6), 2026-12-24

- **Both upload controls in Build** (a picture option, an image block) are reached with Tab and open the file window with Enter or Space. They were taken off the page before, so only a mouse could use them.
- Each option's control says which picture it is for: "Upload a picture for North", or "for option 2" without a name.
- The label around the control shows the focus ring.
- During an upload the image block's control is marked busy instead of switched off, so the keyboard keeps its place.

| | Before | After |
| --- | --- | --- |
| R6 Picture option | 1 of 5 | 5 of 5 |
| R6 Image block | 1 of 4 | 4 of 4 |
| Look | | Only the ring is new: [option](accessibility-repairs/6-pictures/after-option.png), [image block](accessibility-repairs/6-pictures/after-image-block.png) |

Checked on the Studio's own page and inside Lightning, opening and closing the file window. A finished, a failed and a repeated upload are covered by component tests, not by a real upload.

## Slice 7a: the form's language (R7, first part), 2026-12-24

- A form with language settings tells screen readers its language (`lang` on the form itself, such as `fr-CA`), from the link, the menu or its default. It changes with the menu. The page around it keeps its own.
- A form without language settings gets no tag. Nobody told us what language its words are in, so guessing could make a screen reader pronounce it wrong.
- Two codes Salesforce still uses are written the way the web writes them now: Hebrew `iw` as `he`, Indonesian `in` as `id`.
- **Also fixed:** picking another language and going straight back, before the first had loaded, left the form in the wrong one. The menu ignored the second pick. Built-in words arriving late could also overwrite the right ones. Seen on both hosts before the fix.
- Words nobody translated are still read in the form's language. That is slice 7b, planned separately.

| | Before | After |
| --- | --- | --- |
| R7a Public site | 2 of 3 | 5 of 5 |
| R7a Lightning | new check | 4 of 4 |

The "Taking you to the next page…" line is only checked on the public site. The checker never sends a form, and only the site gets a pretend reply.

## Insert answer menu and its field dialog, 2026-12-24

Added to the Studio by PRs 593 to 595, so checked here too, in the Studio page and inside Lightning.

- The keyboard already worked: Enter opens the menu, arrows reach every line, Enter puts the answer in the text and typing goes on there. The field dialog takes focus, names its controls, reads their explanations, and Escape goes back to the menu button.
- **Fixed:** the button was read out as "Insert answer Insert answer". It now says which text it belongs to, such as "Insert answer in Text". Nothing on screen changed.
- Not tried by the checker: finishing the dialog with **Insert**. It has component tests.

| | Before | After |
| --- | --- | --- |
| INSERT Studio page | 11 of 12 | 12 of 12 |
| INSERT inside Lightning | 11 of 12 | 12 of 12 |

## Links in consent terms, 2026-12-24

The owner approved this one because it changes how published forms look. Links in the terms were marked by colour only; they are now underlined, on forms already published too. Only consent terms change.

| | Before | After |
| --- | --- | --- |
| R3 consent, public site and Lightning | 6 of 7 | 7 of 7 |
| SCAN with the consent page in it | left out | all seven layouts pass |

## Slice 5: move without dragging (R5), 2026-12-24

The owner picked variant A: a Move button on each answer option, and the × stays.

- **Structure:** the selected page, section, block or question has a **Move…** button. It asks for the page, section and position, and offers only places the item may go.
- **Answer options:** each has a small ⇅ menu with **Move up** and **Move down**.
- Focus follows the thing that moved, and a screen reader hears where it went. One Undo puts it back.
- Dragging, Alt + arrows and the × work as before.
- Salesforce's own dropdown was cut off at the dialog's edge, so the dialog uses the browser's.
- In a section of several columns, the selected card now puts Move… under the question's name. The other cards still squeeze long names into a narrow strip. That was there before and isn't part of this.

| | Before | After |
| --- | --- | --- |
| R5 question to another page, keyboard only | 0 of 1 | 9 of 9 |
| R5 section, clicks only, then Undo | new check | 2 of 2 |
| R5 answer option | new check | 6 of 6 |

The same on the Studio page and inside Lightning. Photos: `accessibility-repairs/5-move`.

## Final run, 2026-12-24

Everything merged and live, all cases:

| Where | Result |
| --- | --- |
| Public site, 1280 px | All pass |
| Public site, 320 px | All pass |
| Lightning tab, 1280 px | All pass |
| Studio | All pass. R5 was built after this run and passes too (slice 5 above) |
| `phone-check.cjs` | All pass |

## Found on the way, not part of this plan

- **Side rail in a very short window:** its height is the window minus everything above it. In Lightning at 1280 x 420 (about a laptop at 150% zoom) nothing is left and the questions disappear. It was like this before these repairs. **Fixed 2026-12-25:** with less than 360px between the page list's top and the window's bottom, the whole page scrolls instead (`cramped` in `finalNavRail`). Taller windows are unchanged.

## NVDA run by Claude, 2026-12-24

NVDA 2026.3.3 (a portable copy, nothing installed) on Windows 11 with Playwright's Chrome for Testing. Claude pressed real keys and read NVDA's own log of every word it would speak. Speech was off, so **nobody listened**. This covers what is said and in what order, not how pleasant it is. Nothing was saved to the org.

| Step below | What NVDA said | Result |
| --- | --- | --- |
| 1 First question | "Text field, edit, required", then the instructions | Pass |
| 2 Next with a required question empty | Lands on the question: "Text field is required." | Pass |
| 3 Next | "Choices, grouping", then the whole page (see below); next Tab: "Studied here before, required, Yes, radio button, 1 of 2" | Pass, wordy |
| 4 Progress | "Form progress, progress bar, Step 1 of 6" | Pass |
| 5 Chips and cards, one answer | "South, radio button, checked, 2 of 4" | Pass |
| 6 Matrix | The question once, then each row's name | Pass |
| 7 Consent | "I agree to the privacy policy, check box, required", then the terms | Pass, one remark below |
| 8 Upload | "Add a file — Transcript, button", its file types and "required" | Pass |
| 9 Other language | The words are marked as French Canadian. No French voice was set up, so the accent wasn't checked | Pass |
| 10 Send | "Thank you! Your response has been recorded." | Pass |
| Every kind of question (one page) | All speak their name and instructions on Tab | Pass |
| Studio: Move… | "Move… Email, button", "Move “Email”, dialog", then "Email moved to Finish, Anything else, at the end." | Pass |
| Studio: answer option | "Move up, unavailable", "Move down", then "North, position 2 of 3" | Pass |

**Found and fixed.** Chips, cards and pictures that allow several answers, and uploads that send right away, never said "required", their instructions or their error on Tab. They were in the group's description, and NVDA skips that when Tab lands on a button. They are now in the group's name: "Visit chips. required. Visit chips is required."

**Found, not changed:**
- After **Next**, NVDA reads the new page's name and then keeps reading the whole page until a key is pressed. That's how it treats focus on a container. *Changed the same day, see "Next says only the page's name".*
- With the down arrow, the instructions of a text question come just before its name. On Tab the order is right.
- A required consent says "invalid entry" before it is touched. Chrome reports every empty required tick box that way, and Salesforce's box has no setting for it.

## Next says only the page's name, 2026-12-24

After Next or Back, focus goes to a hidden page name at the top of the new page instead of the box around its questions. A screen reader reads out all of whatever takes focus, so it should now say "Finish" and stop. The next Tab still reaches the first question, and the ring still goes around the questions.

- **Before:** 9 new or changed tests failed. **After:** all pass, and so does the full run (3566 and 3015).
- **Live (R1, 8 of 8 in all eight layouts):** public site at 1280 and 320 wide, Lightning tab, Studio preview. The check now reads the focused element: its text must be the page's name and nothing else.
- **Rest of the checker on the public site:** all pass.
- **Look:** compared with the slice 1 photos, no difference.
- **NVDA, run again the same day** (2026.3.3, voice off, log read, public site, real keys): Next says "Choices" and stops, the next Tab says "Studied here before, grouping, required, Yes, radio button, 1 of 2", and Back says "About you" and stops. Same in Stepper, Tabs, Side rail, Split Hero, One at a time and Split Hero one at a time. One at a time says the section title instead ("One answer").

**Also heard: several mistakes at once** (an open item from the original audit). Next with the whole page empty lands on the first question and reads its error, then reads four more: "alert, Visit chips is required", "alert, Visit cards is required", "alert, Visit boxes is required", "alert, Visit pictures is required". Each of those errors is read again when Tab reaches its question. Only Stepper was heard. Fixed below.

## One error read aloud per blocked click, 2026-12-24 (DEFERRED 47)

After a blocked Next or Submit, a screen reader is given one error to read out: the question you land on. An answer you change yourself afterwards can still speak up. Every other question keeps its red message and says it when reached. Nothing looks different.

- **Before:** 10 new tests failed because the messages were alerts or the click number was missing. **After:** all pass, and so does the full run.
- **Live (new case ERRORS, 3 of 3 in Stepper and in Scroll):** public site at 1280 and 320 wide, Lightning tab, Studio preview. At least six messages show, one is marked to be read out, and a chip switched on and off again brings its own back.
- **Rest of the checker on the public site:** all pass. R3 also passes in Lightning.
- **Left as is:** the parts of an address question use Salesforce's own messages, which decide for themselves when to speak.
- **Not done:** NVDA has not been run on this change.

## No countdown on the thank-you page, 2026-12-24

The owner chose to remove the countdown instead of adding a way to stop it. A thank-you page stays until **Continue** is pressed. **Toast & go** opens the next page at once instead of after 1.5 seconds.

- **Before:** 7 tests failed. **After:** they pass, and so does the full run.
- **Live (new case ENDING):** public site at 1280 and 320 wide, and the Studio preview. The page is still there after 7 seconds and never says it will leave; Continue works from the keyboard; the axe scanner finds nothing.
- **Real sends:** a public form stayed on its thank-you page for 8 seconds, then Continue opened its address. Toast & go asked for the next page 14 ms after the save on the public site, and was on the new contact's page within 30 ms in Lightning.
- **Forms converted in the dev org:** the five that had a countdown now use Continue: Autofill Test: Support Request (Personalized Link), testtest, QA Guest Confirmation button and redirect, QA Outcomes Freeform. Anywhere else, an old countdown setting is ignored.
- **Rest of the checker on the public site:** all pass.

## Checks that need a person

Not done. Nobody has been named yet. The NVDA run above makes the Windows part short: listen, and judge.

| Environment | Tester | Date | Result |
| --- | --- | --- | --- |
| Windows, NVDA with Chrome | | | |
| iPhone, VoiceOver with Safari | | | |

Use a published form with at least two pages and: a question with instructions, a required chips or cards question, a matrix, a consent, an upload, and two languages. Use made-up answers.

**Windows, NVDA with Chrome**

1. Start NVDA, open the public link, press Tab to the first question. Expect its name, "required" if it is, and its instructions.
2. Leave a required question empty and press **Next**. Expect to land on that question and hear the error.
3. Fill it in and press **Next**. Expect the new page's name, then its first question on the next Tab.
4. Tab to the progress bar's page or press the down arrow through it. Expect "Form progress", "Step 2 of 3" or similar.
5. On a one-answer chips or cards question, use the arrow keys. Expect "radio button" and "1 of 3" or similar.
6. In the matrix, Tab from row to row. Expect the matrix question once, then each row's name.
7. On the consent, expect its label, then its terms.
8. On the upload, expect "Add a file" and the question's name.
9. Pick the other language in the menu. Expect the voice to change to it (NVDA needs a voice for that language).
10. Send the form. Expect the thank-you message to be read.

**iPhone, VoiceOver with Safari**

1. Turn on VoiceOver, open the same link, and swipe right through page one. Expect the same names, "required" and instructions as above.
2. Double-tap **Next** with a required question empty, then again with it filled in. Expect to land on the question, then on the new page.
3. Repeat steps 5 to 10 above with swipes and double-taps.
