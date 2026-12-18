---
name: recurring-respondent-a11y-gaps
description: Recurring gaps to check first when reviewing new respondent (final*) buttons/groups and Studio inspector validation
metadata:
  type: feedback
---

Check these first in any respondent/inspector review (found in the related-records review 2026-11-13):
- New respondent buttons often miss the two-colour focus ring that `.sec-fold:focus-visible` uses (`--c-focus-outline` + `--c-focus-shadow`, focus-contrast program). Flag any new button without it.
- Repeated blocks (repeating-group entries) need `role="group"` + accessible name, else screen readers hear identical "Subject" labels.
- Icon-only buttons (the × remove) tend to be ~20px; ask for >=24px (2.5.8), 44px on coarse pointers.
- Paired inspector inputs (Min/Max) with cross-validation leave a stale custom-validity error on the sibling after the other is fixed.
- Studio copy mixes "rows" and "entries" for the same concept; respondent copy says "entries".

- New-tab links (target=_blank) ship with no "(opens in a new tab)" text/icon, and an `aria-label` that overrides it.
- A button that removes itself on click (Retry, Add) leaves focus on body; ask where focus lands.
- New inspector toggles use bare `lightning-input type=toggle` instead of the `.pp-rule` switch row (5.4/5.8).
- Reusing the shared conditions editor in a new context keeps lookup copy ("Search records where", "No conditions").
- Table cells with `labelPosition:'hidden'` keep only the bare question name ("Priority" x N rows) and drop the required `*`; ask for row context in the name + `*` on the `th`.
- Server entry errors built with `fields = []` can't map to a cell and fall to the top banner (viewer `unmapped.push`); check where row-level errors land.
- Silent disappearance of Add (Max reached / truncated list) with no line saying why. Recurred 2026-11-13 in finalRepeatFill (Add disabled when no fillable fields left).
- Inspector copy built from object API names (`formObjectApi`, `repeat.childObject`) shows `Foo__c` to admins on custom objects; ask for labels. Recurred 2026-11-13 in finalRuleEditor "This <Object>" compare option.
- New "Compare with" kinds in finalRuleEditor: check the summary phrasing matches siblings ("Current user › X"), and that a saved value whose option is no longer offered gets a problems message (as `user` does).
- Focus after a LightningModal Apply returns to the opener; if the opener just became disabled, focus drops to body.
- "Marked/pending" states (finalRowDelete, 2026-11-13): visible status text not tied to the focused control (no aria-describedby/live region); `opacity` dimming stacked on read-only field styling sinks text below 4.5:1; card-only classes (`.rl-row-gone`) forgotten on the Table `<tr>`; controls inside a Table `th scope=row` bloat every cell's row-header name.
- Inline confirm rows (Delete/Cancel) wrap one button alone; wrap the buttons in a nowrap group.
- Hiding an inspector setting "because Table doesn't use it" (2026-11-14: Entry title) forgets the Table falls back to CARDS under a measured width, where that setting still draws. Check fallback views before hiding.
- `finalSectionRenderer.entriesNameLabel` returns `repeatCfg.childObject` (API name); any new a11y name built from it leaks `Foo__c`. Loaded rows carry `ex.noun` (childLabel).
- `.rl-tag` chip (text-weak on an 8% text tint) is ~4.1:1 on the default #6b7280 theme; every new tag reusing it fails 1.4.3.
- One-question-per-screen surveys (`splitOnePerScreen`) rename sections to `secId~elKey`; any jump/lookup keyed on the spec's section id (e.g. server-error targets from `_editSpec`) silently misses. Match by elementId instead. Found 2026-11-21 in the blocked-list jump.
- Narrow finalRuleEditor Value column truncates combobox labels ("Contract (no longer…"); a row message must NAME the value and say the fix, since the control can't show it. Pill lists that unmount on last removal drop focus (2026-11-21, PR 478); `_focusNext` is the editor's focus hook.
- `role="alert"` wrappers that later gain interactive children (bullets/buttons) announce everything; keep alert on the text line only.
- Admin screens (finalSettings, 2026-11-21): server-refused input (bad Apex class) shown as a bottom notice instead of a 5.19 field error under the input; blank input gets the "invalid" message. Group titles built as `<span>` (no heading for SR nav). A LEX App Page (`defaultAppHomeTemplate`) already draws the tab label as a header, so an in-component page title doubles it. Setup instructions for Salesforce Setup/Google Cloud need direct links + the known traps (key restrictions, billing, exact case of names).
- Test/Save pairs: a Test that runs against UNSAVED screen values must say "Save to turn it on" on success, or admins think it's live.
- Composite questions with several native inputs (Address, 2026-11-22): the wrapper rule `.has-errors lightning-input` paints EVERY sub-input red (optional ones too); `setCustomValidity('')` without `reportValidity()` leaves the old help text showing; platform blur text "Complete this field." differs from the engine's "City is required." (use `message-when-value-missing`); engine naming only the FIRST missing part = whack-a-mole; part message + group `.field-errors` = same text twice.
- Inspector hints that interpolate a provider/label mid-sentence ("using Your own provider") read wrong for custom values.
- Studio layout modes (narrow Editor/Preview, 2026-11-22): Build's narrow/stacked body uses PAGE scroll (height auto) while Design uses a fixed `calc(100vh - 118px)` body, so any new switch/bar scrolls away in Build only; 118 is a magic top-bar height that's wrong once the bar wraps (49px wide, 115-136px narrow). The preview stage's `.ps-bar` is `position: sticky; top: 0`, so a new sticky bar above it must offset it. Nested nav rows (modes, Editor|Preview, horizontal rail, Simple|Advanced) end up with the CHILD rail visually heavier than the parent tabs. Preview clicks select silently when the inspector is hidden (expanded or narrow).
- Native `lightning-file-upload` (finalFileUpload, 2026-11-26 always-shown uploader): shown `disabled` for ~2-3.4 s on guests with no 'Preparing' cue; it has NO documented `focus()` so `uploader.focus()` after a remove may no-op (focus drops to body); the CSS focus ring covers lightning-button/-icon but not the uploader (platform focus hooks default white). Re-gate same day: all three fixed and live-verified (author says focus() does land on the inner input). New gap: client-made placeholder rows (`checking-*` keys) kept an enabled × that the server always refuses (key not found) -- check that every row control works for client-only/pending rows.
- Inspector child components (finalStartingValue, 2026-12-01): finalPropertyPanel REUSES the child instance across selections in the same branch (no key), so transient fields (`_draft*`, error text, picked mode, "Copied") leak to the next question; ask for a `node` setter that resets them on id change. Errors as a sibling `<p role=alert>` instead of `setCustomValidity` on the lightning-input = not associated, no red edge. Settings rows with an action button between control and error push the error away from its field.

**Why:** these slipped through a change that was otherwise verified live.
**How to apply:** grep the changed CSS for `:focus-visible` and the template for `role="group"` before deeper review.
