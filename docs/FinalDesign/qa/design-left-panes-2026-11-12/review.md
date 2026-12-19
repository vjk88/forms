# Design left-pane review — November 12, 2026

Reviewed the existing Brave tab at `/apex/FinalStudio?c__formId=a05hk000001RX8zAAG`: **Autofill Test: Satisfaction Survey (Personalized Link)**, v7 Draft. After the user refreshed the page, repeated the disputed checks against the refreshed UI and continued with color, theme, search, zoom and interaction checks. Authority: `docs/FinalDesign/DESIGN_SYSTEM.md`, v2.14 (November 12), plus the newer rail decisions where the September organization spec is superseded.

## Findings confirmed after refresh

### 1. P2 — Rail navigation reuses another pane's scroll offset

Reproduction: open Brand, scroll down about 550px, then select Page. Page opens midway through its content with the heading and first settings above the viewport. This makes settings appear missing on first entry.

`finalDesignPanel.js:1046` only changes `activeAreaKey`; the tab bodies share the `.scroll` container. Start a newly visited pane at the top, or restore an explicitly saved offset for that specific pane. Do not inherit the previous pane's offset. This is a usability defect observed live and consistent with current source.

### 2. P2 — Finish choices lack a non-color selected marker and selected semantics

Finish → Confirmation displays “Completion screen” and “Toast & go” as cards. The chosen card has a teal edge/fill but no check badge. The accessibility tree exposes both as ordinary buttons without selected/pressed state. Brand → Header appearance → Text fade uses the same tile renderer.

This conflicts with §2 / §5.11 / §9: selection should have a check or bar and must not depend on color alone. Current local `finalDesignPanel.html:426` renders these buttons with class, data attributes and click handler, but no `aria-pressed` / `aria-checked` or check marker. Add explicit selected semantics and the shared selection mark while preserving the choices and behavior.

### 3. P3 — Button arrangement help names the wrong advance action

On this One at a Time form, Buttons correctly offers “Continue button label”, but Arrangement says “How Back / Next / Submit line up.” This contradicts the controls and respondent preview. The same static hint remains at `finalDesignRegistry.js:1225`.

Use the effective layout's advance action, or neutral wording such as “How the navigation and submit buttons line up.” This was already recorded in the September organization spec and remains visible after refresh.

## Verified behavior and refreshed observations

- The refreshed UI now uses the inline Reset all confirmation in the pane (“Reset 8 changes to the theme?”). Cancel closed it and retained all eight customizations. The pre-refresh Salesforce modal finding is withdrawn.
- The refreshed UI has labels above full-width settings controls in the checked Brand, Page, Fields and Finish areas. The pre-refresh narrow side-by-side/centered-label finding is withdrawn.
- The refreshed theme gallery uses sentence-case “Preview in”; the earlier uppercase wording finding is withdrawn.
- Searching `corner` returns two matches and, when selected, opens the matching Advanced Page setting. Escape did not clear or dismiss the search suggestions; the explicit Clear search control did.
- Changed the Accent preset from Orange to Blue (`#3b82f6`), verified the same value in Colors and Brand, and confirmed the displayed contrast result was 4.8:1 with button labels passing. Undo restored Blue after temporarily selecting Gold. Redo remained disabled after Undo; this is recorded as an unresolved candidate because an autosave/rebuild may reset history and it was not isolated as a reproducible defect.
- Switched from Dracula Dark to Nordic Minimalist using “Keep my customizations.” The preview changed to a light theme, Blue accent and the eight existing customizations remained. The state showed “All changes saved.”
- At increased browser zoom the editor viewport became extremely narrow and the preview shrank substantially; zoom was restored to 100%. This was a coarse zoom stress check (the key sequence overshot 200% to 300%), not a device-width responsive test.
- The current draft remains Nordic Minimalist, One at a Time, Blue accent, eight customizations, all saved. No publish, response submission or Reset all action was performed.

## Limits

This was a visual and accessibility-tree review of one form in the VF host. Keyboard checks were limited to search and Escape; the zoom check was not a complete responsive test. Local source was inspected to corroborate findings; no application source was changed and no unit tests were run.

![Refreshed final Nordic Minimalist Theme pane](final-state.png)
