# Forms accessibility repairs — implementation plan

> For agentic workers, use the superpowers:executing-plans or superpowers:subagent-driven-development skill when implementation is authorized. Track each step with its checkbox.

**Status** — Started December 23, 2026 (owner go-ahead). Slice 0 is built. The next section says what is true on today's main; where it disagrees with the text below, it wins. Evidence: [ACCESSIBILITY_REPAIRS.md](../qa/ACCESSIBILITY_REPAIRS.md).

## Where each finding stands on main `71bc0390` (December 23, 2026)

Measured with the slice 0 checker on the guest site, the Lightning tab and the Studio, not read off the code.

| Finding | Today | What changes in the plan |
| --- | --- | --- |
| R1 Next and Back | **Half built, switched off for normal forms.** PR 563 added `focusDestination()` to every layout and `_queueViewMove()` to the viewer, but the viewer skips it unless the form is an auto-sized website embed (`contentSized`). Elsewhere focus still stays on Next. **Split Hero fails too**; the audit missed it. | Slice 1 opens that existing path to every host. Drop the proposed `focusCurrentPage` API and destination key: `_viewSequence` already cancels stale moves. The visible-ring work stands, for all layouts. |
| R1 blocked Next | Works on Stepper, Tabs, Rail and Split Hero (PRs 566 to 568). One at a time deliberately leaves focus on the button when the red question is already in view, and announces it. | Keep. The checker guards both. |
| R2 Matrix | Broken. Rows are fine; the question isn't a group. | None. |
| R3 Instructions, consent | Broken on both hosts. | None. |
| R4 Choices, uploads | Broken. The upload-right-away path already has a named group; only its required cue is missing. | Slightly smaller. |
| R5 Move | Broken. Only sibling moves by keyboard. | None. Mock first. |
| R6 Pictures | Broken in both places. The new section icon picker (PR 589) has no file control and is keyboard-ready. | None. |
| R7a Language | **Half done.** PR 587 replaced the English toast with "Taking you to the next page…", translatable per form. | Drop the toast task and `Final_Run_RedirectingTo`. Only `lang` on the form is left. |
| R8 Progress bar | Broken. | None. |
| R9 Theme cards | **Fixed** (slice 6, part 1). Was 15 in the gallery and 1 in the small picture. | Done. |

**Order.** The theme-card half of slice 6 and the slice 5 mock ([sketch](../mocks/accessibility-move-mock.html), waiting for the owner's pick) go first. Slices 1 to 5, the picture half of slice 6 and 7a wait for the three "Answers inside text" PRs (DEFERRED #80), which edit the same files.

**Goal** — Address the nine repair groups from the December 13 Terra audit in two stages. Deliver slices 0–7a first. Keep the mixed-language portion of R7 open for a separately scheduled slice 7b. A respondent can follow the next page, understand and correct each answer and finish the form. An author can reorganize and illustrate a form with keyboard or clicks alone.

**Architecture** — The viewer decides when focus should change. The component that owns a control provides its name, description, state and focus target. Studio sends every move through the existing mutation and undo path.

**Tech stack** — Salesforce LWC, Lightning base components, custom labels, Apex label allowlist, LWC Jest, Playwright and axe-core as a development dependency.

**Spec and baseline** — The table below carries the audit findings and scope into the repository. Apply [PRODUCT.md](../../../PRODUCT.md), [Design System §9](../DESIGN_SYSTEM.md), [runtime rules](../RUNTIME_NOTES.md) and [form schema](../FORM_SPEC_SCHEMA.md). The December 13 browser evidence is for [3d83e761](https://github.com/vjk88/forms/tree/3d83e761). This plan was checked against [main at 3e4113a0](https://github.com/vjk88/forms/tree/3e4113a014966f4539ce30ee1d094176211d4f6b) on December 14, including calculated answers. Start from current main, record the exact SHA and compare the deployed build. The documentation checkout differs from that code.

## Global constraints

- Keep the same renderer for Studio preview, Lightning and the public site. Existing published snapshots must benefit without editing, republishing individual forms or migrating answers. Verify that the updated site bundle has actually reached guests.
- Preserve the schema, field and option IDs, stored types, rules, translations, upload protocol, record writes, selection and undo. No new permissions. Keep scanner code out of the package.
- Follow the project's 4.5:1 text and 3:1 large-text, control-edge and focus targets. Use visible focus, 44 px coarse-pointer targets for custom actions, reduced motion, labels that survive 200% zoom and a non-color cue for state.
- Test the rendered Salesforce control. [Salesforce's ARIA guidance](https://developer.salesforce.com/docs/platform/lwc/guide/create-components-accessibility-attributes.html) explains why native shadow roots cannot share ID references. Use local relationships or pass text through public properties. Never reach into a base component's private DOM.
- Track engineering, accessibility verification and procurement readiness separately. Broader [WCAG 2.1](https://www.w3.org/TR/WCAG21/#conformance-reqs) and [2.2](https://www.w3.org/TR/WCAG22/#conformance-reqs) evaluation, the ACR, independent assessment and a new publish checker remain separate.

## Review focus

1. A pricing formula hides an earlier step just as the respondent presses Next. Focus follows the actual destination or the invalid field, never the old index.
2. Two repeat entries contain the same question and identical row names. No label, error or description points into the other entry.
3. A responder switches to French Canadian while an upload is pending. The file stays attached and the frame language updates in 7a. In 7b, untranslated passages retain their source language.
4. A builder moves a field to an empty page or an incompatible repeater. Successful moves keep their ID and undo once. Rejected moves leave everything unchanged.
5. At a list boundary the move menu closes. Focus returns to the moved option’s menu trigger so the user can immediately reverse the move.

## Delivery order and effort

**12–16 hours best case** for agent-led engineering through 7a, from start through merge. This includes the harness, mock review, implementation, automated regression checks, deploy, site publication and browser checks. It assumes the first description approach scales and the QA environments are available. Budget additional time separately for slice 3 surprises, newly discovered issues and any resulting retests. Track actual hours after slice 0 and the 45-minute experiment. Human verification, 7b and procurement work have separate schedules.

| Slice | Audit evidence and deliverable |
| --- | --- |
| 0. Browser harness | Reproduce the existing findings and distinguish missing coverage from passing checks. |
| 1. Navigation | R1 · Next skipped the new questions in Stepper, Tabs and Rail. Preserve blocked-Next focus and align keyboard rings across five layouts. |
| 2. Survey controls | R2, R8 and the single-choice portion of R4 · Name the matrix and progress bar. Share radio behavior across Yes/No, chips, cards and pictures. |
| 3. Instructions and consent | R3 · Captions were separate from the textbox description. Match the visible checkbox label to its accessible name. |
| 4. Required choices and files | R4 · Required chips lacked a cue. Check required semantics in both selection modes and both upload paths. |
| 5. Structure and options | R5 · Keyboard moves only work among siblings. Mock the Move button and option menu before implementation. |
| 6. Studio images and themes | R6, R9 · Two hidden file inputs lack keyboard activation. The Studio scan detected a nested button. |
| 7a. Form language | R7, first part · Set the frame language and localize the redirect toast. |
| 7b. Untranslated passages | R7, remaining work · Estimate and schedule separately after 7a. Excluded from the engineering estimate. |

## File map and test cycle

Paths below use `L = force-app/main/default/lwc`. A bundle name such as `finalNavTabs` means `L/finalNavTabs/finalNavTabs.{html,js}`. CSS changes are called out separately. Named suites live in the matching bundle's `__tests__/<name>.test.js`. New APIs and tests below are proposals.

In each repair slice, after any specified mock or experiment, write the named assertions, run them against the unchanged code and capture the expected failure. Preserve the passing controls. After the change rerun the same suites and browser cases. Keep each slice independently reviewable and commit only its scoped files when authorized.

```powershell
# From the implementation checkout. Pass the bundle names listed in each slice.
function Test-FormsBundles([string[]]$Bundles) {
    $tests = foreach ($bundle in $Bundles) {
        Get-ChildItem -LiteralPath "force-app/main/default/lwc/$bundle/__tests__" -Filter '*.test.js' -File
    }
    if (!$tests) { throw 'No suites selected' }
    & .\node_modules\.bin\sfdx-lwc-jest.cmd -- --runInBand --runTestsByPath $tests.FullName
    if ($LASTEXITCODE -ne 0) { throw 'Bundle tests failed' }
}
Test-FormsBundles -Bundles finalFormViewer,finalNavStepper,finalNavTabs,finalNavRail
```

### 0. Build and validate the browser harness independently

**Files** — `scripts/qa/phone-check.cjs`, new `scripts/qa/form-fixture.cjs`, `scripts/qa/accessibility.cjs` and `scripts/qa/accessibility.md`, plus `package.json` and `package-lock.json`. No application changes in this slice.

- [x] Extract the shared synthetic form data from the phone check. Preserve the existing phone CLI, its ten negative self-tests and all 18 viewport runs. Include explicit validation rules, repeat entries, single and multiple choices, Other, a translated page and a calculated answer in the accessibility fixtures.
- [x] Pin `axe-core` as a development dependency and reuse Playwright. Support `--host guest|lightning|studio`. Replace the public QA spec only in memory. Use the existing sign-in process for signed-in Lightning, the library and Studio. Never store login URLs, cookies or real respondent data.
- [x] Use `PHONE_CHECK_SITE` and `PHONE_CHECK_FORM_ID` for guest tests, plus a designated QA org alias and existing QA form for signed-in tests. Implement `--case` for R1–R9 or `all`, with R7a and R7b individually selectable. For `all`, list 7b as deferred outside the 0–7a scope until scheduled. If 7b is explicitly requested while unavailable, return exit 2. Compare identity and affected nodes as well as counts. Exit 0 only when all requested cases ran and passed, 1 for failed assertions, 2 for missing setup or incomplete execution. Keep no-write probes separate from disposable end-to-end tests.
- [x] Prove the harness on unchanged code. Reproduce successful Next skipping the page, the unnamed progress bar and the nested theme control or document why the pinned build differs. Confirm invalid Next still focuses the first field. A known defect should produce exit 1 and an unavailable host exit 2. Preserve the original results as the baseline. Rerun the affected cases with each repair.

### 1. Land on the new page after successful navigation · R1 · 2.4.3

**Files and interface** — `finalFormViewer.js` owns a one-use destination key. Add `@api focusCurrentPage(expectedKey): boolean` to `finalNavStepper`, `finalNavTabs` and `finalNavRail` only, plus their CSS. Use the existing `lwc:ref="navigation"`. Test in viewer `gating`, `blockedMessage`, `calculatedAnswers.viewer` and the three navigation bundles. Include the CSS and focus tests for `finalNavOneAtATime` and `finalNavSplitHero`.

- [ ] Reproduce with **About you → Scales** on each affected layout. Add a test for Back and one with three real validation entries such as `{type:'required',message:'Email is required.'}`. A required star alone does not exercise this path. Assert both successful and blocked behavior.

```js
await next.focus();
await page.keyboard.press('Enter');
await expect(scalesPanel).toBeFocused();
await page.keyboard.press('Tab');
await expect(firstEnabledRating).toBeFocused();
// On a separate run with invalid input
await expect(firstInvalidInput).toBeFocused();
await expect(scalesPanel).not.toBeVisible();
```

- [ ] In `handleNext` preserve `_releaseCalc()`, validity, reveal and `_requestFocus()`. Only after a successful Next or Back index change record the new visible page's `revealKey`. Consume and clear once in the existing viewer `renderedCallback`, retaining submission locking and formula preview work. Check the current key again. Discard on reset, replaced spec, explicit page selection, validation jump, completion or an inert surface. Never drive focus from every index change.
- [ ] On matching keys focus the visible panel with `tabindex="-1"`. Use the existing named tabpanel for Tabs. For Stepper and Rail use the current `.page-panel` as a named group with page name or localized `Final_Run_StepN`. Scroll the destination clear of sticky headers. No extra tab stop, duplicate heading or simultaneous alert. Preserve roving tab activation, direct rail selection, Scroll and Accordion.
- [ ] Give the landed panel a ring via `:focus-visible` only. Apply the same rule to One at a time and Split Hero `.screen-panel`, overriding their current `outline: none` for keyboard focus. Preserve both layouts’ own advancement and focus scheduling. Use existing focus tokens and an inset ring if the viewport clips it. Verify a visible indicator after keyboard Next and Back, no persistent page box after pointer activation, and no ring on an unfocused panel. Capture both input modes at desktop and narrow widths.
- [ ] Check a formula-driven visibility change, one-question-per-screen virtual pages without names, a static page with no inputs, repeated Next, an invalid hidden-step link and focus after failed submission. A static panel must allow the next Tab to reach its actions. Confirm the first new interactive item is visible and reachable at 320 px and desktop.

### 2. Matrix, progress bar and single-choice controls · R2, R8, R4 · 1.3.1, 4.1.2, 2.1.1 review

**Files and interface** — `finalElementRenderer` and CSS, `finalNavStepper`. No viewer changes in this slice. Extend `a11yGroups`, `choiceLook`, `finalElementRendererHydration`, `surveyPolish25`, `finalElementRendererAdvanceKey` and `finalNavStepper`. Use the shared label files below for the new progress name.

**Shared label files for slices 2, 3 and 7a** — In each slice keep `force-app/main/default/labels/CustomLabels.labels-meta.xml`, `L/finalTranslate/defaults.js`, `L/finalTranslate/finalTranslate.js` imports and registry, and the `force-app/main/default/classes/FinalGuestController.cls` allowlist synchronized. Run `labelsSync`, `rendererTextGuard` and `FinalGuestControllerTest` with each new key.

- [ ] Add two matrices named **Teaching** and **Facilities**, both with **Clarity** rows, in two repeat entries. Verify each matrix exposes a distinct outer group, each row a named required radiogroup, and one Tab stop per row. Verify collapsed and wide layouts. Use localized `Final_Run_Untitled` for a blank name. Keep raw IDs out of row and cell names.
- [ ] Place `role="group"` and the localized question as `aria-label` on the existing `.mx-table`, keeping the visible label and existing row and cell semantics. Avoid adding the question to every cell. Apply [W3C grouping guidance](https://www.w3.org/WAI/tutorials/forms/grouping/) without disrupting stacked rows or sticky headings.
- [ ] Keep `navLabel` for the navigation landmark. Give the progressbar its own localized `progressLabel` using new `Final_Run_FormProgress` (**Form progress**). Add an unconditional `progressValueText` getter using `t('Final_Run_StepOf', currentPageIndex + 1, pages.length)` for the visible steps. Bind it to `aria-valuetext`. Let `stepCountText` return that getter only when `opts.showStepCount` is true. Keep numeric min, max and percentage. Avoid announcing an invalid count when no pages apply.
- [ ] Assert the only exposed progressbar has name **Form progress**, `aria-valuenow="33"` and `aria-valuetext="Step 1 of 3"` with the visual count both hidden and shown. Cover translated labels, changes to visible pages, the last step and narrow bar mode.
- [ ] Use `choiceIsMulti` to separate modes. For single-choice chips, cards and picture tiles use a named `radiogroup` with `role="radio"`, `aria-checked` and no `aria-pressed`. Keep multiple-choice toggle buttons, independent pressed states, array payloads and selection limits unchanged. Preserve visible captions, tile names and single-value types.
- [ ] Add **one** `handleSingleChoiceKey(event)` in `finalElementRenderer.js` for Yes/No and all three single-choice presentations. Follow the [APG radio example](https://github.com/w3c/aria-practices/blob/main/content/patterns/radio/examples/js/radio.js). Set one tab stop on the checked radio or first enabled radio. Right/Down and Left/Up wrap among enabled radios, select and move focus, and prevent default scrolling. Route click, keyboard activation and arrows through one selection path. Space on a checked radio leaves it checked. Prevent duplicate dispatch and accidental page advancement. Preserve Yes/No boolean values and option strings.
- [ ] For single-choice **Other**, show the input immediately after the radiogroup, outside it. Arrowing onto Other keeps focus on its radio. Tab enters the textbox, Shift+Tab returns to Other. Restrict the existing automatic textbox focus to direct activation. Re-selecting the checked radio never toggles it off.
- [ ] Preserve **Other** text while the question stays on screen. Arrows now select, and picking a regular option currently wipes the text (`finalElementRenderer.js`, the single-choice branch of `handleChipChoice`), so stop clearing it there. Arrowing or clicking away and back to Other restores the typed text. Keep the draft in the renderer instance only: no viewer state, no browser storage, nothing keyed outside the component. Ordinary answer echoes must not wipe it. It is deliberately not kept after Next, Back or any other remount; on return only the saved answer is restored through `_hydrateChoice()`, and an authoritative replacement replaces the draft. Only send the trimmed custom text when Other is selected. Otherwise send the selected option value. A blank Other must not satisfy a required rule.
- [ ] Assert `expect(events).toEqual([false, true])` after Right twice from unselected Yes. Cover all directions, Tab exit, restored false and Space on a checked radio. Type **Evening** under Other, arrow away, inspect the regular option payload, return and verify **Evening** survives. Verify two repeat entries keep separate drafts. With a regular option selected, Next then Back drops the draft and restores only the saved option. With Other selected, Next then Back restores **Evening** from the saved answer. Rerun scale, ranking and matrix cases.

### 3. Put instructions and consent within reach · R3 · 1.3.1, 2.5.3, 3.3.2

**Files and interface** — `finalElementRenderer`, `finalLookup`, `finalAddressSearch`. Add renderer suite `questionDescriptions`. Extend `addressQuestion`, `finalElementRendererScale`, `invalidIndicator` and lookup `focus`. Introduce `descriptionIds(...ids): string | null` in `finalElementRenderer/descriptionIds.js` and an optional `@api instructions` string on owned child inputs.

**Consent files** — Include `finalElementRenderer.css`, the shared label files, and `FinalPublishWarnings.cls`, `FinalSpecController.cls` and their matching test classes under `force-app/main/default/classes`. Keep the existing authoring fields.

- [ ] **Timebox the first text-field experiment to 45 minutes.** Begin with a single text field and compare the public site, Lightning and Studio preview. With a visible caption **Include code 123**, use `await expect(textbox).toHaveAccessibleName('Text field')` and `await expect(textbox).toHaveAccessibleDescription(/Include code 123/)`. Inspect the focused input again after an error appears and clears. An attribute on a Lightning host alone fails the test.
- [ ] At 45 minutes, or sooner if conclusive, record the working pattern and host evidence. If the same approach reaches the actual input across hosts, extend it to the control matrix below. Otherwise stop expanding it, identify the host or component limitation, record unverified cases, and estimate the adapter work separately. Continue consent and other independent tasks.
- [ ] For same-template native elements, point to local caption, existing hint or endpoint, and visible error in that order. Join only unique, rendered IDs. Preserve help-bubble behavior for `descriptionDisplay='help'`. For owned children, pass text and render the description beside the actual input in its own template. Preserve lookup listbox relationships.
- [ ] For Lightning controls, verify public description forwarding per type. Where that fails, use a locally described group around the control and test entry with assistive technology. If group entry misses the instruction, try the supported assistive label with visible label first and concise instruction appended, preserving the visible caption and native errors. Record any name change as a tested exception to the exact-name assertion above. If neither works, leave that control open for an adapter decision. No private DOM patch or blanket renderer rewrite.
- [ ] Record the result for text, number, date, textarea, dropdown, radio and checkbox groups, record lookup, custom lookup, address, slider, scale, ranking and matrix. Verify two identical repeat entries, hidden labels and switching between caption and help without stale or duplicate text. Keep the calculated answer's existing polite output independent.
- [ ] Show the **authored consent label** visibly beside the checkbox and use the same localized text as its accessible name. Preserve **Consent** exactly when that is the authored label. Do not replace it with “I agree” or infer an agreement from the terms. Render rich terms below as an associated description. Keep links outside the label so following one never checks or unchecks consent.
- [ ] For missing, empty or whitespace-only labels allow draft saves, then surface **Enter a checkbox label for this consent question** at publish with a link to the field. Reuse one check in `FinalPublishWarnings` and the `FinalSpecController.publishSpec` gate so direct publish behaves consistently. For existing published snapshots with no usable label, display and expose localized `Final_Run_Consent` (**Consent**) without mutating the snapshot. Prefer the original authored label over a blank translation.
- [ ] Test **Consent**, **I agree to the privacy policy**, an empty draft, direct publish, legacy blank labels and translated labels. Verify the rendered name contains the visible words, a speech command using those words activates the checkbox, the terms are discoverable as a description, links work independently and the unchecked required rule still blocks progress.

### 4. Expose required choices and identify each upload · R4 · 1.3.1, 3.3.2, 4.1.2

**Files and interface** — `finalElementRenderer`, `finalFileUpload`. Pass `@api required = false` and `@api instructions` to the staged uploader. Reuse slice 3's ID policy locally. Extend `a11yGroups`, `finalElementRendererFile`, `finalFileUpload`, viewer `stagedUploads` and `fileUploadSession`.

- [ ] Use slice 2’s selection modes. For a required single-choice **Campus** assert a named `radiogroup` with `aria-required="true"`. For the multiple-choice version assert a named `group` with the localized `Final_Run_Required` description and no unsupported `aria-required` on the group or its pressed buttons. Do not announce the same requirement twice. Optional controls must lose required cues.
- [ ] Cover chips, cards and pictures in both modes, including label-only, description-only and combined picture tiles. Preserve existing selection, native required semantics and names while adding requirements. Verify error correction and the empty Other case.

- [ ] On the non-staged path, name the operative button from the visible prompt plus the question, for example **Add a file — Transcript**. Keep `fileHintId`, size, accepted types and validation messages as descriptions. Ensure the visible label does not point exclusively at an inaccessible input. Preserve chooser and drop behavior.
- [ ] On the staged path, name the local uploader group and describe required state, guidance and any error inside that template. Check `lightning-file-upload` in the rendered tree. If control navigation cannot distinguish the questions, use its supported label and suppress duplicate visible labels. Check the preview input too. When no uploader is rendered, retain file-list context without an empty focus target.
- [ ] Test **Transcript** and **Proof of address** together, including pending, retry, remove and max-count states. Simulate lifecycle events locally. Use disposable test data for real upload verification in an authorized QA org. Verify one response per action and unchanged staged versus submit-time payloads.

### 5. Move structure and choices without dragging · R5 · 2.1.1, 2.5.7

**Files and interface** — `finalBuilderCanvas` and CSS, `finalBuilderCanvas/movement.js`, `finalPropertyPanel` and CSS. Reuse `finalStudioDialog` and `finalFormStudio.js` handlers. Add `movement.test.js` in the canvas tests. Extend `finalBuilderCanvas`, `finalFormStudio` and `finalPropertyPanel` suites. Add pure `moveDestinations(pages, kind, id)` returning ordered targets with stable IDs and `moveIntent(pages, source, destination)` returning an existing event name and detail, or null for stale, illegal or unchanged moves.

- [ ] **Mock first.** Before changing Studio components, create `docs/FinalDesign/mocks/accessibility-move-mock.html`. Show the selected Structure item’s **Move…** button, destination dialog and option menu in a narrow property panel and at desktop width. Include long labels, first, middle, last and only options, touch and keyboard focus.
- [ ] Compare two option-row variants. A keeps the option × visible beside a compact **Move** menu with **Move up** and **Move down**. B uses an **Option actions** menu with those moves and a separated **Remove option** action. Record the chosen variant and why before coding. Keep **structure-level × Remove always visible** for pages, sections, standalone blocks and questions in both variants. Preserve one-click removal and undo there.
- [ ] In the same PR as the Studio change, add the chosen pattern, interaction states, focus return and narrow-width behavior to `docs/FinalDesign/DESIGN_SYSTEM.md`. Link the mock and document the distinction between option and Structure actions.
- [ ] Test a keyboard-only move of **Email** from **Contact** to **Follow-up → Notifications**, immediately before **Phone**. Assert `expect(detail).toEqual({id:'email',sectionId:'notifications',beforeId:'phone'})`. Repeat by taps alone. Sibling Alt+arrows cannot replace a [single-pointer alternative](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).
- [ ] Add one visible **Move…** button beside the selected page, section, block or question, outside its selection button. Use a label beginning with Move and including the selected name. Open the existing Studio dialog with only the relevant Page, Section and Position selectors. Default to the current position. Offer **Before [item]** or **At end**, disambiguate duplicate labels with ordinals, exclude the moving item and update dependent choices on destination changes. Give one direct explanation when no destination is eligible.
- [ ] Represent the source as `{kind,id}` and each destination as `{pageId,sectionId,beforeId,label}`, with null for unused parents and end positions. Map the section insertion ID to `beforeSectionId` only at dispatch. Resolve a preview-selected block child to its section before computing choices. The current `selectedItem` getter intentionally returns null for this child.
- [ ] Derive targets with `findItem` and `canMoveElement`. Match repeat child-object context. Exclude block interiors and reject file or formula targets inside repeaters. Move standalone blocks as whole sections even when selected through preview. An ordinary field sent to a page without an eligible section may use the existing page-only path to create one. Never create an implicit destination for a repeat child.
- [ ] Revalidate on confirm against the latest spec. For a stale target, keep the dialog open, report the change and make no mutation. On a valid move, use exactly one of the following existing events. Compute insertion after excluding the source. For unchanged position, cancel or Escape, leave history untouched.

| Intent | Detail | Studio owner |
| --- | --- | --- |
| `movepage` | `{id,beforeId}` | `handleMovePage` preserves active page identity |
| `movesection` | `{id,pageId,beforeSectionId}` | `handleMoveSection` selects the moved section |
| `moveelement` | `{id,sectionId,beforeId}` or `{id,pageId}` for the empty destination | `handleMoveElement` selects the moved field |

- [ ] Reuse `_queueAction` and verify the actual destination and position after the spec changes before focusing the moved row and announcing its new location once. Clear stale pending actions. Test dialog Tab containment, cancellation returning to the opener, one-step undo/redo, no lost rule or formula references and no edits in read-only mode.
- [ ] Use the chosen option menu for every draggable option list. Include the option name or ordinal in the trigger's accessible name. Disable unavailable moves at the ends and both moves for a single item. If Remove shares the menu, keep that action available where removal is already allowed. Preserve its existing handler and safeguards.
- [ ] Reuse `_moveOption(from,to)`, preserving option data and the existing status message. Extend `_restoreFocus()` so a menu move closes the menu and focuses the moved option’s trigger in its new position. Reopening it must offer the enabled reverse action. Escape returns to the trigger without edits. Keep grip keyboard and drag paths. Verify immediate reversal at both ends, one-item behavior and selection after removal. The [APG listbox source](https://github.com/w3c/aria-practices/blob/main/content/patterns/listbox/examples/js/listbox.js) informs shared move actions and shortcuts. Studio retains hierarchical editing.

### 6. Make image selection operable and previews inert · R6, R9 · 2.1.1, 4.1.2

**Files and interface** — `finalPropertyPanel.html` and CSS, `finalThemeCard.html` and CSS. Maintain `handleImageUpload`, `handleOptionImageUpload` and the card's root selection API. Extend the matching component suites and renderer `phoneControls` for related regressions.

- [ ] In both property-panel paths prove the chooser opens with Enter and Space. Use `const chooser = page.waitForEvent('filechooser')` before the key, then `await (await chooser).setFiles([])` for the no-write case. Check the second picture option separately. A synthetic change event alone cannot demonstrate keyboard reachability.
- [ ] Retain each native file input inside its label, replacing `display:none` on `.pp-upload input[type='file']` and `.pp-file-hidden` with a focusable visually hidden treatment. Outline the visible label on focus-within. Include the option's name or number in its accessible label. Preserve type restrictions, busy/disabled guards and index routing. Verify cancel, success, failure, retry and focus return.
- [x] Convert every illustrative `.tc-btn` inside the theme preview to a styled span. Remove button-only attributes, hide purely visual mock content from the accessibility tree and keep real selection semantics on the root. Check button and picture modes, all preview variants, selected state, Enter/Space firing once, and unchanged appearance. Assert `expect(card.querySelectorAll('.tc-preview button')).toHaveLength(0)` and zero `nested-interactive` findings.

### 7a. Set the form language and translate the toast · R7, part 1 · 3.1.2

**Files and interface** — `finalFormViewer`, `finalAfterSubmit.js` and the shared label files from slice 2. Extend `finalTranslate`, `labelsSync`, `rendererTextGuard`, viewer `languageMenu` and `translations`, and `finalAfterSubmit`. Keep per-string language tracking out of this slice.

- [ ] Add `htmlLanguage(code): string | null` beside `normalizeLanguage`. Assert `expect(htmlLanguage('fr_CA')).toBe('fr-CA')`. Invalid or missing input returns null. Keep stored language codes, translation keys, URL precedence and submission metadata unchanged.
- [ ] Set `lang` on the viewer's form frame including the header and completion, only after the current language load wins the existing sequence check. Use the resolved form language, then configured default. Omit the attribute when neither exists so inheritance works. Never change the Salesforce document language. Test a link override, menu switch, Studio preview, two rapid switches, a form without language settings and two forms on one host.
- [ ] Replace the hard-coded toast with `t('Final_Run_RedirectingTo', this.redirectDest)`, English **Redirecting to {0}…**. Keep the label XML, imports, registry, English defaults and guest allowlist in sync. Verify missing translation fallback and actual language of built-in copy separately. No timer change in this slice.
- [ ] Switch languages during an in-progress upload, repeat entry and calculated answer. Preserve answers, IDs, selected step, file and calculation state. Verify no extra focus jump or duplicate live announcement. Record the pronunciation check in the human stage.

### 7b. Identify untranslated passages · R7, part 2 · separately scheduled

**Scope decision** — Estimate and schedule 7b separately after 7a. Record affected string types and host limitations before committing to the implementation below. Keep R7 partially open until mixed-language behavior is verified. Shipping 7a does not depend on 7b.

**Files and interface** — `finalTranslate/finalTranslate.js`, `finalFormViewer`, `finalFormHeader`, `finalSectionRenderer`, `finalElementRenderer` and `finalAfterSubmit`. Extend `finalTranslate`, viewer `translations`, `languageMenu` and rendered fallback cases.

- [ ] Have `localizeSpec(spec, lang, onTextLanguage?)` optionally report `(path, sourceCode)` per author string using the same exact, base and default lookup. Preserve the current two-argument result and the no-copy path. Keep provenance in a per-viewer map, outside saved specs and answer data. Handle the no-table fallback too. During model assembly, attach language hints to the matching display properties before filtering, splitting or repeating pages. Apply language locally to fallback passages in the header, section heading, question, caption, option, rich content and completion. Verify a French question with English instructions. Record any host control that cannot expose the correct language as unresolved.
- [ ] Verify exact-language, base-language, absent-table and empty-translation cases, including repeat rows and linked terms. Inspect language on the actual rendered passage. Have the human tester confirm pronunciation changes and returns to the form language. Retest after switching languages twice. Confirm no language hints leak into saved specs or answers.

## Verification and release decision

### Milestones and owners

| Milestone | Owner | Evidence required |
| --- | --- | --- |
| Engineering complete | Implementer and code reviewer | Slices 0–7a merged, deployed to the designated QA org and site, with automated checks, browser journeys and screenshot evidence recorded. Document any remaining R7b scope explicitly. |
| Accessibility verified | Human accessibility test lead | Named testers complete the assistive-technology stage below, issues are resolved and retested, and R1–R9 including 7b have evidence for the agreed scope. |
| Procurement ready | Product owner and accessibility reviewer | Complete the formal assessment for the version and market, document exceptions and prepare the Accessibility Conformance Report (ACR) using the appropriate VPAT edition. Verify any buyer-specific review requirements. |

### Browser and regression work across the slices

- [ ] For each slice run the named Jest bundles and the corresponding browser case on an authorized test build. Record before/after results, host, package or source SHA, site publication, keyboard sequence, accessible name, description, role, state and focus target. Add evidence under `docs/FinalDesign/qa/ACCESSIBILITY_REPAIRS.md`. Include a short comparison to the APG radio and movement examples above and explain deliberate differences.
- [ ] **Before/after screenshots for every visible change.** Store paired captures under `docs/FinalDesign/qa/accessibility-repairs/<slice>/` and link them from the evidence log. Match fixture, theme, host, viewport and state. Cover desktop and narrow layouts, including 320 CSS px for respondents and the narrow Studio pane. Include visible keyboard focus, pointer comparison for page changes, the open Move menu and dialog, consent, required and error states, image uploads, preview cards and translated copy wherever affected. For purely semantic changes record the accessibility tree and keyboard sequence instead. Use synthetic data.
- [ ] Run the full checks below at integration. In the authorized QA org, run `FinalGuestControllerTest` for labels and `FinalPublishWarningsTest` and `FinalSpecControllerTest` for consent, followed by the normal release Apex suite. Confirm the guest label is available after site publication. Record any pre-existing failures separately.

```powershell
npm.cmd run test:unit -- --runInBand
npm.cmd run lint
git diff --check
node scripts/qa/phone-check.cjs --self-test
node scripts/qa/phone-check.cjs
# Proposed commands after the harness is implemented
node scripts/qa/accessibility.cjs --host guest --case all
node scripts/qa/accessibility.cjs --host lightning --case all
node scripts/qa/accessibility.cjs --host studio --case all
```

**Expected results.** All applicable cases pass. Each host reports explicit coverage and the reason for any inapplicable case. The self-test catches all ten bad samples. Repeat the 18 phone cases across seven layouts and both densities where covered. Run axe on all seven guest initial screens, changed steps, validation, Studio dialogs and completion. Check the previous unnamed progressbar and nested-interactive violations are absent. Review every new violation and incomplete result. An empty root, missing navigation component or skipped host fails the run.

### End-to-end acceptance

- [ ] **Author.** In a disposable copy, create a scholarship application, add a picture and two options, reorder and undo, move a question to an empty page, set up a repeat and formula, select a theme, preview and publish. Repeat critical moves with clicks alone. Confirm the already-fixed New form dialog still enters, contains and returns focus on Escape. Check back-to-back dialogs, long translated labels, keyboard-only mapping, conditions and opening results.
- [ ] **Respondent.** Exercise standard Form, Survey and Freeform examples on the public site and signed-in Lightning, including record-page placement. Verify a successful step, blocked step, correction, hidden-step link, lookup, repeat, two upload questions, language switch, consent, submit and confirmation. Check persisted values and file associations in the disposable data. Confirm a pre-existing published version gains the fixes.

### Human accessibility verification — NVDA and iPhone VoiceOver

**Owner** — The product owner assigns a human accessibility test lead. Before testing, record the actual tester’s name for each environment in `docs/FinalDesign/qa/ACCESSIBILITY_REPAIRS.md`. The same person may cover both. Browser automation cannot sign off this stage.

- [ ] **Windows · NVDA with Chrome.** Complete the keyboard-only author and respondent journeys. Record spoken matrix and progress context, inputs and consent, radio selection and Other, required uploads, the Move controls and return focus after navigation, correction and dialog close.
- [ ] **iPhone · VoiceOver with Safari.** Use a physical device for the public respondent journey. Swipe through the new page after Next, explore single and multiple choices, enter Other text, follow the terms link, recover from errors and verify confirmation. Check translated speech with the required voices available.
- [ ] Log build, environment versions, date, named tester, observed speech, pass or failure and retest evidence for each path. Check 200% text, 400% zoom, 320 CSS px reflow, sticky focus, forced colors and both high- and low-contrast themes. Capture what was spoken, including the first invalid control on revisit. Keep unavailable combinations marked unverified. Extend to JAWS, desktop VoiceOver, TalkBack and broader theme and host coverage in the full evaluation.
- [ ] **Decide three open items from the original audit.** Three simultaneous error alerts require speech testing before consolidation. If confusing, announce one summary and associate each visible error locally. For the 16 px Salesforce calendar icon, retest the larger equivalent input by touch and locale before accepting any [2.5.8 exception](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). For the 1.5-second toast and default five-second automatic redirect, test whether information or actions disappear and whether users can control the timing. Log confirmed barriers with severity, owner and new estimate. Do not silently change redirect behavior.
- [ ] **Close each finding individually.** Keep R7a and R7b separate in the evidence log. Mark R1–R9 verified only with the required source, component, rendered and human evidence. A blocked check stays open. Hold a release that strands a user or changes answers, authorization, data or undo behavior. Roll back the affected component slice with its dependencies and verify both hosts again. Keep the remediation status separate from the later criterion-by-criterion ACR.
