# Nosy help on every form: build plan

**Draft v5, December 20, 2026. Planned, not yet implemented.**

References, both in `docs/FinalDesign/mocks/`:

- [nosy-studio-help.html](./mocks/nosy-studio-help.html): Nosy's panel, the Logic tool and the preview toolbar.
- [nosy-build-notes-mock.html](./mocks/nosy-build-notes-mock.html): notes on the Build cards and a clean preview.

Where the mocks and this plan differ, follow this plan.

Nosy helps an admin answer three questions inside Studio:

- **Why did this happen?**
- **What changes if I try another answer?**
- **Where do I edit it?**

The selected question, its Build card and the live preview provide the context. Guides use authored text and the existing rule engine. No AI service is needed.

## Decisions already made by the owner

- **Help comes first.** The separate “Build a smarter repair form” walkthrough comes next. It will create a **real draft** named “Repair request” and show a Home card to **everyone** until they finish or close it.
- **Nosy** is the guide's name. The app rename waits on the legal check in [BRAND_STRATEGY_NOSY.md](./BRAND_STRATEGY_NOSY.md).
- **Build notes live on the Structure cards.** Each card explains where the answer goes, when the question appears and what checks apply. Mapping details stay out of the preview.
- **Logic covers the whole form.** Visibility and Answer checks start collapsed. Expand either count to find a rule on any page.
- **Explain hidden questions** starts off. The switch controls only the explanations for hidden questions. Remember the switch and whether the panel is open for this browser tab only.
- **Nosy sets one preview answer.** All dependent rules and calculations run normally. Nosy highlights only the question being explained and leaves **Explain hidden questions** as the admin set it.
- **Nosy and the Tools column stay separate.** Nothing collapses on its own. When the preview gets tight, the admin uses the existing **« Collapse tools**.
- Help is available in Studio on new and existing Forms, Surveys and Freeforms. People filling in a published form never see it.

## What the admin experiences

An admin selects **Callback number** on an existing repair form. In this example, *Reply by* also controls *Email address* and *Preferred callback time*.

The Build card for *Callback number* includes **Saved to Case · Web Phone** and **Shows when Reply by = Phone**. Opening Nosy explains the selected question and scrolls its card into view.

> **Why is Callback number hidden?**
>
> This question appears when Reply by equals Phone.
>
> Current answer — Email
>
> **[Email] [Phone]**  ·  Hidden
>
> [Edit this rule]

Here's what happens next:

1. **Choose Phone.** Nosy sets *Reply by* to Phone. The preview hides *Email address* and shows both *Callback number* and *Preferred callback time*. Nosy says **Visible**, scrolls to *Callback number* and briefly highlights just that question.
2. **Enter a number, then choose Email.** Both phone questions disappear and *Email address* returns. Nosy says **Hidden**. If **Explain hidden questions** is already on, slim lines explain the hidden questions. If it's off, the preview stays clean.
3. **Choose Phone again.** The preview remembers the number, but a hidden number is never sent on submit.
4. **Edit this rule** opens the rule for *Callback number*.

Clicking the **Saved to Case · Web Phone** note on the card opens that exact field in Mapping. Only an explicit edit, applied in the relevant editor, changes the draft. Trying answers never creates records, never marks the draft as changed and never adds undo steps.

## What exists today

| Piece | Current behavior | How we'll use it |
| --- | --- | --- |
| Preview session | `finalPreviewStage` and `finalFormViewer` use `previewState` to restore a session. The viewer reconciles answers against the previous and current specs. | Keep restoration intact. Add methods to update a preview that's already running. |
| Question rendering | `finalFormViewer.visiblePages` filters pages, sections and questions. `finalSectionRenderer` filters individual repeat entries. The viewer uses visibility to keep hidden answers out of what's sent. | Draw explanations separately from the questions that take part in navigation, checks and submission. |
| Rule evaluation | `finalExpressionEngine` has `evaluateVisibility` and `validateElement`. The viewer supplies the real context, including hidden inputs, calculated values and repeat entries. | Base all help on the same results. Use `describeCondition` in `finalConditionsSummary` for rule text. |
| Mapping | `finalMappingSummary` counts steps. `answerIndex(spec)` in `finalMappingModel` identifies values, search filters and record links. | For Surveys and Freeforms, use the indexed step and field to check whether each mapping can update a match. Read field bindings for direct Forms. Keep the existing step summary. |
| Structure | `finalBuilderCanvas` cards show label and type, plus “Calculated” and “Not shown on the form” tags. | The cards grow into the richer cards with notes (Slice 1b). |
| Logic tool | `finalFormStudio.logicIndex` supplies one form-wide rule list to `finalFieldPalette`. A jump selects the owner and opens its properties. | Group the same index under two expandable counts and take each jump to the relevant editor (Slice 2). |
| Dialog help | `finalHowItWorks` appears in Autofill and Mapping. | Keep those icons. Put interactive examples in Nosy's **On this form** card. |

## Slice 1a — Fill sample answers and hidden-question explanations

### Preview controls

Add a second toolbar row underneath Desktop / Tablet / Mobile. Put **Fill sample answers** on the left and **Explain hidden questions** on the right.

- Show the controls in the editable Build preview.
- Keep the same answers when changing devices or moving between Build and Design.
- Leave the Design, Translate and read-only previews working as they do today.

How it works:

- **New viewer methods.** Add `fillSampleAnswers()` and `setPreviewAnswer(questionId, value)` on the viewer, reached through the stage.
- **Strict switch.** Both methods and the new `explainRules` input work only when `authoring` is on **and** Studio Build has opted in. A saved form setting or a URL can never turn them on.
- **Answers change the normal way.** Send the chosen input through the viewer's existing answer-change path. Let the viewer recompute all dependent visibility, checks, calculations and page position. Bulk fill only touches eligible blanks. Never remount the viewer or write into `previewState.answers` to fill a running session.
- **Believable values.** A pure `finalSampleAnswers` module (code with no screen of its own) makes plausible values: Alex Morgan, alex@example.com, 202-555-0137, a date in range, a valid choice, or a sentence. It respects each input's value shape.
- **What fill keeps.** It keeps typed values (including zero and false), starting values and Autofill results.
- **What fill leaves alone.** Autofill targets, hidden and read-only inputs, calculations, uploads, lookups and consent. It skips unsupported inputs and repeat entries where it can't tell which one is meant.
- **Say what happened.** Show “✓ Sample answers filled” or “No empty questions to fill”, and allow another fill once a new question appears.
- **Restart preview** returns to the form's normal starting state. Sample answers are never saved in tab preferences.
- **Check messages show straight away** when an edited or sample answer fails in Build. Untouched required questions stay quiet until the normal check point. The explanation switch doesn't change validation timing.

### Explain hidden questions

- **In a visible section**, put a slim line where the hidden question would be, for example “Callback number is hidden · Show when Reply by equals Phone”.
- **For a hidden page, section or skipped one-question screen**, explain the responsible rule in a preview summary that sits outside the page-to-page flow.
- **For repeats**, name the affected entry.
- **Keep explanations out of the working parts.** They stay separate from `visiblePages`, from answerable questions, from progress, from where focus goes on a failed check, and from what's sent on submit. Never create a blank page, check a hidden question or send a hidden answer.
- **Turning the switch off** removes the explanations and keeps all preview answers intact.

**Components:** new `finalSampleAnswers`, `finalFormStudio`, `finalPreviewStage`, `finalFormViewer`, `finalSectionRenderer`, `finalElementRenderer`.

**Acceptance checks:**

- Fill twice on a partly completed form. Existing answers, Autofill results and the current page survive.
- Try the callback example, a hidden page, a one-question Survey and a repeat entry.
- Compare navigation, checks and what's sent with **Explain hidden questions** on and off. Neither setting shows mapping destinations in the preview.
- Jest proves every new viewer input and method does nothing outside the opted-in authoring preview, including on guest and signed-in forms.

## Slice 1b — Notes on the Build cards

Each Structure card becomes a light version of the question, as in the build-notes mock:

- the label as people see it, with * if required
- the type on the right
- a faint, non-interactive hint of the input
- up to three notes underneath

| Note | When | What clicking it opens |
| --- | --- | --- |
| Saved to Case · Subject | An Always create step or a direct Form field binding | The exact field row in Mapping or the bound field's properties |
| Used to find Contact | The answer is a search condition | That step's search conditions |
| Saved to new Contact · First Name | Find or create writes this field only when it creates a Contact | The field row in that step |
| Saved to Contact · First Name | Find or create also writes this field when it updates a matching Contact | The field row with its update setting |
| Linked to Case · Contact | The answer feeds a record link | The relationship field in the Case step |
| Shows when Reply by = Phone | The question has a visibility rule | That question's Visibility dialog |
| Check: at least 5 characters | The question has extra checks | Its Checks editor in properties |
| Submission only / Response only | Nothing saves it to a field | Explains that the Freeform submission or Survey response keeps the answer, and offers Mapping where the form type has it |
| No field selected | A direct Form question with no field chosen | The question's field setting |

Rules for the notes:

- **One answer, several uses.** Email can be both “Used to find Contact” and “Saved to new Contact · Email”. Show each use separately. A search condition alone doesn't count as a field write.
- **Check the field as well as the step.** For Find or create, a match gets a field value only when `match.onMatch === 'update'` and that field has `writeOnMatch === true`. Reusing a match or leaving the field unchecked means “Saved to new…”. Apply the same distinction to relationship fields. If the admin hasn't chosen what to do on a match, point them to the unfinished setting.
- **Notes describe the configuration.** Refresh them when the admin applies a mapping change. Previewing an answer never reports that a record was created or updated.
- **More than three notes:** show three, then “+N”. The remaining notes stay readable to screen readers.
- **Sections and pages** with visibility rules get a “Shows when…” or “Hides when…” note on their headers. Their rules also appear in the form-wide Visibility group.
- **The notes replace the planned “Mapped / Check / Visible if…” tags.** The existing “Calculated” and “Not shown on the form” tags stay.
- **Opening Mapping at a field.** The current mapping focus request targets only a step or heading, so it gets a field identifier. Opening any destination keeps the preview answers and the dialog's normal Apply / Cancel.
- **Opening Nosy** scrolls the selected question's card into view.

**Components:** `finalBuilderCanvas`, `finalFormStudio`, `finalMappingEditor`, `finalMappingAction`, `finalPropertyPanel`. Reuses `finalMappingModel`, `finalConditionsSummary` and `finalFormTypes`.

**Acceptance checks:**

- A direct Case field.
- An answer used in two mapping steps, as both a search condition and a field write.
- Find a Contact by Email. Test reusing a match, updating a match with First Name unchecked, then checking First Name. The first two show “Saved to new Contact · First Name”. The third shows “Saved to Contact · First Name”. The Email search note stays in place.
- A section with a visibility rule.
- A question with four notes.
- Each note opens the right place, and Cancel leaves the draft unchanged.

## Slice 2 — Expandable Logic groups

Structure shows the current page. Logic gives the admin a way to find a rule anywhere on the form.

- **Visibility (n)** and **Answer checks (n)** start collapsed. Each heading and count form one keyboard-accessible button with `aria-expanded`. Toggle either group independently. Keep **Add visibility rule**, **Add a check** and **Test your rules** available when the lists are closed.
- Count each visibility configuration once, including pages, sections, groups, blocks and questions. Count each question with extra checks once, however many checks it has. Required stays in Behavior.
- Expand a group to list its entries in form order, with page and owner labels such as **Page 3 · Callback number**. Selecting an entry switches to that page, scrolls the corresponding card or header into view and opens its Visibility dialog or Checks editor. Keep the group expanded when the admin returns.
- Build the counts and entries from the same `logicIndex`. Preserve `kind` for the owner type and add a rule category so a question can appear in both groups with different destinations.
- **Test your rules** fills eligible blanks, enables **Explain hidden questions** and brings Preview into view. Slice 3 also opens the testing guide. Trying an individual answer in Nosy leaves the switch alone.

### Adding and editing rules

- **Which question?** **Add visibility rule** and **Add a check** ask “Which question?” and list only eligible questions. The current question is picked when possible.
- **No eligible question:** offer the right add-question action instead.
- **One path for Logic entries, Build notes, Add and Show me.** Select the owner's page, reveal the editor and wait for its controls to draw.
  - Visibility opens the existing conditions dialog through `finalPropertyPanel` and `finalConditionsSummary`.
  - Checks scrolls to Checks and focuses the editor.
- **Focus returns** to the control you started from on close.

**Components:** `finalFieldPalette`, `finalFormStudio`, `finalPropertyPanel`, `finalConditionsSummary`.

**Acceptance checks:**

- Start on page 1 with both groups closed. Give one question on page 2 a visibility rule and two checks. Each group counts that question once. Open each entry and verify that the right page, card and editor come into view.
- Verify a page rule and a section rule can be found from another page. Use the keyboard to expand each group, open a rule and return with focus and the expanded group preserved.
- Add a rule to a new question, then Cancel: the draft is unchanged.
- The empty state works, and so does keyboard navigation.

## Slice 3 — Nosy's panel

### Where it opens

- **The Nosy button** sits beside Publish.
- **On wide screens**, the panel docks on the right as its own column and the preview narrows; it never covers it. Nosy and Tools stay separate, and nothing collapses on its own.
- **When the workspace is too narrow**, add **Nosy** as a third tab to Studio's existing **Editor / Preview** tabs (`finalFormStudio`, DEFERRED 49). Base this on the Studio width actually available, including inside the Lightning tab. Switching tabs keeps the selected question, the answers and the guide.

Narrow-screen behavior:

- **Applying an answer to the preview** switches to Preview and shows the result.
- **Typing in a try-it box** keeps Nosy open.
- **Show me** takes the admin to the editor or dialog.
- **Test your rules** opens the guide beside Preview on wide screens. On narrow screens it shows Preview, with the guide ready on the Nosy tab.
- **Throughout:** keep keyboard focus in the active view, announce the result, and respect reduced motion when highlighting a question.

### Guide me and All guides

- **Guide me** follows the current tool and selection. Each guide has 3–4 short steps, **Show me**, **On this form**, and three related guides where available.
- **No step counter**, and the close X stands on its own.
- **All guides** searches the eight topics by title and by the words people actually type. “Visibility”, “hide”, “conditional” and “skip” all find the first guide.
- **Step text refers only to controls on the card.** Use “Try both answers below” for a two-choice rule. Adapt the instruction for other inputs and for rules the card can only explain.

| Guide | What Show me opens |
| --- | --- |
| Show or hide a question | Visibility for the selected target |
| Add a check to an answer | The selected question's Checks editor |
| Save answers into Salesforce | A specific mapping step or the mapping setup. For direct Forms, explains where fields are saved and opens the bound field's properties. |
| Fill answers from a record | Autofill and its relevant source or setup |
| Work out an answer | The calculated question, or the control to add one |
| Test your rules | The preview testing controls |
| Publish and share | The Publish dialog for review. The admin decides whether to publish. |
| Translate your form | Translate and its language selector |
| Choose a look (2026-12-24) | Design, with the theme picker open. Opening Nosy from Design starts here. |
| Let people attach files (2026-12-24) | The first file question's properties, or File Upload in the tools when there is none. |

Adapt wording, related guides and actions to what each form type can do. Leaving for another screen keeps unsaved dialog changes and the existing “Discard your changes?” question.

### On this form

- **Prefer the selected question.** If it has no rule yet, offer to add one there.
- **With no relevant selection**, use the first example in form order and name the question.
- **With no example**, explain what's missing and offer the next action.
- **Opening help never quietly changes** the selection or an answer.

| Situation | How the admin can try it |
| --- | --- |
| A simple choice controls visibility | Show the actual choices and current answer. Set the controlling answer in Preview and let every dependent rule run. Update Hidden / Visible for the selected question and highlight only that target when visible. |
| A single text, number or date input controls visibility | A matching input and an explicit **Try in preview** button. |
| An answer has a check | A try-it box. Shows “Passes”, the exact message, or why the check doesn't apply yet. The typed value stays in the box until **Try in preview**. |
| Several conditions, calculated inputs, record or user context, or an unclear repeat entry | Show each condition's result and the combined rule in words. Explain missing context, for example “This condition needs a record. No record is available in this preview.” Offer the rule editor. Never invent record values or guess a repeat entry. |
| Mapping | Summarize the configured steps and count connected fields, for example “Contact → Case · 6 fields connected to answers”. Count each distinct step-and-field pair fed by an answer or a record link once. Leave out fixed values and search-only uses. |
| Test your rules | The same counts as Logic, for example “1 visibility rule · 2 questions with checks”. |

Keeping the card in sync:

- **The card stays in sync** when the admin edits the preview directly, changes a rule, or restarts.
- **A hidden target stays hidden.** If **Explain hidden questions** is on, bring the target's explanation into view. Otherwise report Hidden in Nosy and leave the preview free of explanation lines. On narrow screens, announce the result when switching to Preview.
- **The viewer needs a new feed.** It currently sends `previewvalues` only when the form has a calculated answer, so Nosy needs live results even on forms without one.
- **Reuse the viewer's rule context**, and expose the rule engine's existing per-condition results where needed.
- **Keep “false” and “not available” apart**, including for custom logic.
- **A hidden parent wins.** A section or page that's hidden hides the question inside it even when the question's own condition passes.

Guide copy, search words, form types and tool links live in `finalNosyGuides`. The interactive controls live in `finalNosyPanel`. The separate try-it boxes inside dialogs and the standalone Mapping summary card are out of scope.

**Components:** new `finalNosyPanel` and `finalNosyGuides`, plus `finalStudioIcon`, `finalFormStudio`, `finalPreviewStage`, `finalFormViewer`, and the shared `finalExpressionEngine` helper if needed.

**Acceptance checks:**

- On a form with no calculated answers, select the second of two questions that have visibility rules. Change the answer from both the card and the preview, then restart. The selected rule, the status and the highlight agree.
- Try Phone on a form where *Reply by* controls three questions. Compare with choosing Phone directly in Preview. The same fields appear and disappear, and only *Callback number* gets the Nosy highlight. Switch back to Email and verify the entered number is retained for the next Phone selection and omitted while hidden.
- Repeat with **Explain hidden questions** off and on. Trying an answer preserves the switch in both cases. **Test your rules** explicitly enables it.
- Repeat with a hidden parent section and with missing record context.
- Check guide search, try-it boxes, focus return, card scroll-into-view, and the narrow tab flow on all three form types.

## Order, estimates and shipping

These AI-assisted estimates cover implementation, testing, deployment and org checks. They exclude waiting for reviews or approvals, the separate walkthrough and resizable columns.

| Order | Slice | Estimated hours |
| --- | --- | ---: |
| 1a | Fill sample answers and hidden-question explanations | 3–4 |
| 1b | Notes on the Build cards | 2–3 |
| 2 | Expandable Logic groups | 1–1.5 |
| 3 | Nosy's panel and help for the form you're on | 3–5 |
| | **Total** | **9–13.5** |

Shipping:

- Ship each slice in order on its own branch and PR.
- Merge it, deploy only the affected components to `revclouddev`, and finish the slice's checks before starting the next.
- No Apex changes, new fields or new objects are planned.

For each slice:

- Run the relevant Jest and design-system tests.
- Check `/apex/FinalStudio` and the Lightning Experience tab at desktop and phone widths.
- Switch respondent themes to confirm Studio styling stays separate.
- Confirm a published signed-in form and a guest form still show ordinary respondent controls, with no help, sample answers or build notes.

## Design

Follow [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md). Document each new pattern in its slice's PR:

- the preview toolbar row
- hidden-question explanations
- the richer Build cards with notes
- the expandable Logic groups and cross-page navigation
- the docked panel
- the Nosy tab
- the On this form card

Use the existing Studio icon conventions, and draw the header icon from the [Nosy mascot](./mocks/nosy-website/nosy-mascot.svg). Keep Studio CSS out of the respondent renderer.

## Deferred workspace improvement

**Resizable columns** will be scoped and estimated separately. Later, consider draggable dividers between Tools, Structure, Preview and Nosy, minimum widths, remembered widths and a reset to defaults. This release keeps the existing **« Collapse tools** control and the narrow-screen tabs. Compact cards remain parked.

## Left for the walkthrough plan

- Home card, creating the real “Repair request” draft, the six walkthrough steps, and “Resume walkthrough”.
- Per-person storage for finished and closed. This plan adds only browser-tab preferences.
