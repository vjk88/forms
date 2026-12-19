# Studio follow-up UX review — 2026-09-29

Reviewed after the Studio UX simplification work, at repository HEAD `8bbb601`.

The light structure panel, compact rich-text controls, preview expansion, and smaller respondent header improve the app. The next work should address task completion and clarity, especially creation, availability, responsive editing, and the library.

## Scope and evidence

- Signed in successfully to the dev org and inspected the live VF Studio and Lightning Forms library.
- Reference form: `a05hk000001RX8zAAG`, Satisfaction Survey, v5 Draft. Reviewed Build, Design, field properties, conditional preview behavior, and Availability. Inspected creation through the details step, without creating a form.
- Browser sizes: default 1280 × 720; dedicated Studio checks at 768 × 1024 and 390 × 844.
- Entered only a disposable preview answer, then restarted the preview. Closed the unsaved creation flow. No form configuration, access, published version, or submission was changed.
- Cross-checked current source and the implementation team's captured screens and results. Existing working-tree changes were left alone. This review adds this document only.
- **Live** below means observed in the browser. **Source** means a traced code path, not a reproduced production failure. Priority 1 is a task blocker or a consequential misunderstanding; priority 2 is a substantial usability problem.
- No new unit tests were run: the findings below concern observed interaction behavior and source contracts. The previous handoff reports 108 suites / 1,317 passing tests; that is the implementation team's result, not a new test run by this review.

## 1. P1 — Creating a Form does not work properly with a keyboard

**Evidence: live and source.**

Two separate failures exist in the same journey:

1. Click **+ New form**, then press Tab. Focus remains outside the dialog and moves to the first library row's **Open in Studio** button. The underlying library remains keyboard reachable.
2. Choose **Form → Scroll → Editorial Ivory**. Enter a form name and type `Contact` into **Primary object**. Press Down, Enter, and Tab. No object is selected and **Create form** remains disabled. The results are plain `div` elements handled only through `onmousedown`; typing an exact object name does not commit a selection.

Source:

- `finalFormsLibrary.html:127`: custom dialog shell has no modal/focus handling.
- `finalFormsLibrary.js:20`: opening the gallery only changes a boolean.
- `finalCreationGallery.html:344`: object picker input and mouse-only result rows. The survey object picker repeats the pattern around line 526.
- `finalCreationGallery.js:460`: creating a Form requires a committed `chosenObject`.

**Recommended change:** give the creation overlay initial focus, focus containment, Escape behavior, and focus restoration. Use the project's accessible dialog pattern. Replace both object pickers with the same accessible searchable combobox, including a visible active option and Arrow/Enter/Escape support. Announce loading, no results, and load failure separately.

**Acceptance:** complete creation up to the final Create action without a pointer; opening the dialog focuses its content; Tab and Shift+Tab stay inside; closing returns focus to New form; `Contact` can be selected using the keyboard. Do not submit a real form merely to verify these focus checks.

## 2. P1 — “Accept responses” can imply the live form has closed when only the draft changed

**Evidence: live wording plus source trace; the live setting was not changed.**

The Availability drawer says **Accept responses**, **Open/Closed**, and **All changes saved**. It provides no nearby explanation that these are draft settings requiring publication. The settings menu also derives “Closed” from the draft. In the adjacent Access section, public-access changes use a different, immediate save path. Authors have to infer which controls affect respondents now.

The implementation path is explicit:

- `finalStudioSettingsPanel.html:29–79`: current labels and generic saved cue.
- `finalFormStudio.js:558–571`: availability and its summary read the editable spec.
- `finalFormStudio.js:954`: settings changes go through `_mutate` and draft autosave.
- `FinalStudioController.cls:155`: autosave writes the draft version.
- `FinalGuestController.cls:29` and `:349`: guest availability is evaluated from the active published version.

**Impact:** an author can turn off Accept responses, see “Closed” and “All changes saved,” leave, and reasonably believe respondents have been stopped. The active version can still accept responses.

**Recommended first change:** preserve the current publication contract, but label the section **Draft availability**, say **Publish to apply these settings to the live form**, and show the live status separately. Distinguish **Draft saved** from **Live access updated**. If an immediate “Close live form” action is wanted, design it separately instead of silently changing this toggle's persistence behavior.

**Acceptance:** a closed draft over an open published version clearly displays both states; saving alone never claims the live form is closed; publishing updates the live status. Verify on a disposable form.

## 3. P2 — Responsive authoring is incomplete, especially Design

**Evidence: live and source.**

- At **768 × 1024**, Design's Desktop Fit preview is **22%**. It is too small to inspect text while changing controls.
- At **390 × 844**, Design produces a **466px document width** and clips controls off the right edge. The fixed 430px settings pane consumes the available space.
- At **768 × 1024**, Build stacks correctly, but the preview stage begins around **y = 818px**. An author repeatedly scrolls between tools, structure, and the result. Multiple nested scroll areas make this worse.
- At the ordinary 1280 × 720 desktop size, Build still starts at approximately **46%**. Expand/collapse helps, but reading the preview requires an additional action.

Source: `finalFormStudio.css:333` fixes the Design pane at 430px; the container query at `:571` handles Build only. Build's stacked tools and structure have fixed heights of 320px and 360px.

**Recommended change:** define one narrow-workspace interaction model for both modes. Prefer a full-width active editor with an immediately reachable Preview switch and a clear return path that preserves selection and answers. Keep a readable preview available without requiring a long scroll. Make the top controls usable at narrow widths. Avoid another set of arbitrary smaller font sizes.

**Acceptance:** at 390px and 768px, no page-level horizontal overflow; every action is reachable; switching between editing and preview takes one action; preview answers and editor selection survive. At desktop widths, retain the existing expanded preview behavior.

## 4. P2 — The library is difficult to search and has a silent capacity limit

**Evidence: live UI and source.**

The library is a long table with Current/Archived and Refresh. It has no form search, type filter, sort control, or pagination. Repeated names such as CSAT Pulse and F2 Mapping QA are difficult to distinguish. The form name itself is plain text; opening requires the repeated action at the far right.

`FinalStudioController.listForms` orders by the parent form's modification date and returns only **200 records per lifecycle filter** (`FinalStudioController.cls:824–895`). The UI provides no way to request older records. This limit is a source-confirmed scalability defect; this review did not create 201 forms to reproduce it.

Also, **Last modified** uses `Form__c.LastModifiedDate`, while normal draft editing updates `Form_Version__c`. The reference survey appears as September 19 in the live library even though the saved baseline records its draft modification on September 23. Recent editing is not represented reliably by that column/order.

**Recommended change:** add server-backed name search and pagination, then type/status filters and useful sorting. Show a modification date representing form content, or label the current date precisely. Make names openable, and provide a useful way to distinguish duplicate names. Searching only the first 200 results is insufficient.

**Acceptance:** a matching form older than the first page can be found; pagination has a clear result count; draft editing affects the displayed content-modified date; identical names remain distinguishable.

## 5. P2 — Conditional fields disappear without an explanation in the authoring view

**Evidence: live and source.**

The structure panel lists **What could we do better?**, but the initial preview does not show it. Selecting the field reveals three visibility conditions deep in its properties. Entering a disposable email in preview, while leaving the name blank, makes the question appear. This is correct rule behavior, **not a label mismatch or lost question**.

The structure row looks like an unconditional field. There is no nearby indication that a condition affects its visibility. This initially looked like a rendering defect during this review.

Source: `finalBuilderCanvas.js:394–423` and its row template expose label, required state, and selection, but no conditional marker. `finalFormViewer.js:1903–1960` correctly filters by visibility rules.

**Recommended change:** show a small **Conditional** indicator for elements, sections, and pages with rules, linked to their conditions. If adding a “Hidden in this preview” reason, derive it from the same rule evaluation used by the viewer; do not create a second rule engine. Keep the respondent preview faithful to the rules.

**Acceptance:** an author can identify conditional content without opening each inspector; changing preview answers shows/hides the question correctly; the explanation names the relevant condition or ancestor rule.

## 6. P2 — Creation exposes a dead-end Form templates tab

**Evidence: live and source.**

In the Form creation path, the enabled **Form templates** tab opens a shelf containing only “coming next — for now, start from a layout.” It invites a choice that cannot complete a task.

Source: `finalCreationGallery.html:121–179`.

**Recommended change:** remove the tab until templates exist, or present the future feature as clearly unavailable without navigating to an empty shelf. Remove “form templates arrive next” from the main task description. Keep the working Survey templates flow.

**Acceptance:** every enabled creation entry leads to a usable next step; no selectable tab ends at a placeholder announcement.

## 7. P2 — Publishing can fail without explaining what the author can fix

**Evidence: source; failure was not forced against a real form.**

`_publishCheck()` returns empty findings when the warning/check request fails, logging the failure only to the console (`finalFormStudio.js:3000`). The confirmation then resembles a successful check. If publication subsequently fails, `handlePublish()` discards the cause and displays **Publishing failed. Your form is still open for editing.** (`:3134`). The server still enforces publishing checks; this finding is about missing feedback, not bypassed validation.

**Recommended change:** represent a failed preflight as **Checks unavailable**, offer Retry, and preserve actionable, user-safe server validation messages when publishing fails. Distinguish a validation problem from a connection or unexpected server failure. Keep diagnostics out of normal product copy.

**Acceptance:** check failure is distinguishable from zero findings; a known validation error identifies its fix; an unexpected failure supplies retry guidance without exposing internal details.

## 8. P2 — Legacy editor routes still make the product look fragmented

**Evidence: live; already known from the previous review.**

The current app navigation still includes **Form Builder**, **form Desginer**, **Form Studio**, and **ZFromDesigner**, alongside the Final interfaces. The typo and competing names remain visible. The prior diagnosis established that these editors use different storage formats; users cannot safely assume they are interchangeable.

**Recommended change:** choose one customer-facing Forms entry and one Studio route. Move the legacy tools into a clearly labeled administrative/reference area, or retire their navigation entries after checking dependencies. Do not solve this by silently migrating form data.

**Acceptance:** normal users can identify the supported editor; legacy tools are unmistakably marked; existing supported links continue to resolve.

## Additional gaps to verify next

- **Browser refresh/close with an unsaved draft:** the new Back to forms control drains saves, and `disconnectedCallback()` attempts to flush dirty edits, but there is no browser-unload guard. A normal async Apex request is not a reliable guarantee during full page teardown. Test rapid refresh, tab close, and save failure on a disposable form before claiming all navigation is save-safe. This was not reproduced by risking the reference form.
- **Actual guest deployment:** mobile renderer changes were not checked on a real guest-hosted form in the implementation handoff. Studio preview is useful evidence, but it does not establish the deployed guest-host result. Site publication was not performed in this review.
- **Wide-header wrapping:** the implementation report already records long unbroken words overflowing above 540px. Keep this as a known follow-up, not a newly discovered regression.
- **Terminology:** unbound Freeform fields use the subtitle “survey answer (no object)” in `finalPropertyPanel.js:884`. Use form-type-aware language and replace “Default (from schema)” with a meaningful default label where possible. This is source-confirmed copy debt, not a new live test.

## Suggested implementation order

1. Creation dialog focus and object-picker keyboard access.
2. Draft/live Availability wording and separate status display.
3. Design responsiveness, followed by the narrow Build editing/preview flow.
4. Library search, pagination, and content modification date.
5. Conditional markers and removal of the empty template entry.
6. Actionable publish failures and navigation consolidation.

Implement these as separate small changes. Preserve the successful preview-session and save-queue behavior from the completed UX work. Recheck the specific acceptance steps above rather than treating a passing unit suite as proof of keyboard navigation, readability, or guest deployment.
