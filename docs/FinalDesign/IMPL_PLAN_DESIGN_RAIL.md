# IMPL PLAN: Design pane gets Build's icon rail

Status: **plan, not built**, 2026-10-31. Mock: [mocks/design-rail-mock.html](mocks/design-rail-mock.html).

## Why

The owner's verdict on the Design pane (2026-10-31): "it looks like shit". Build has a
clean left icon rail (Fields · Blocks · Logic · Autofill · Mapping). Design has a
Simple/Advanced switch, then five stacked accordions with more collapsible groups
inside them, plus a separate toolbar strip above the preview. The goal is for Design
to look and work the way Build already does: pick an area on the rail, see only that
area.

This partly reverses PR #239, which removed the old 9-area rail in favor of
"5 sections, no rail". The owner's new ruling below supersedes it.

## Rulings (owner, 2026-10-31)

1. **Advanced gets 6 rail tabs:** Theme · Brand · Page · Fields · Buttons · Finish.
   Theme + Layout get their own tab. The five existing Advanced sections get one tab each.
2. **The Simple / Advanced switch stays.**
3. **Toolbar = option C** (picked from the 3-option mock). The strip above the preview
   goes, but its features don't:
   - **Search** moves to the top of the pane.
   - **Colors** becomes a **7th rail tab**, Advanced only, below a divider. It shows
     every color setting in the form in one list, the job of today's Colors menu.
     It stays open and covers nothing. Each color also stays in its own tab: two ways
     in, one setting.
   - **The Font pairing shortcut is dropped.** The full font picker stays in
     Brand › Typography, with the same choices.
4. **Colors only, no Fonts tab now.** If a Fonts tab ever comes, it must consolidate
   fonts the way Colors does (families, types *and* sizes), not just pairings.
   Not in this plan.
5. **What Simple contains will be redesigned later.** This plan keeps Simple's current
   content and only re-homes it onto the rail.

## Engineering calls (mine, flag any you disagree with)

- **Simple = 3 tabs carrying today's 3 sections unchanged:**
  Theme ← "Appearance" (theme, layout, accent) · Brand ← "Content & branding"
  (logo, title, description) · Buttons ← "Buttons & confirmation" (button labels,
  confirmation title/message, the Toast note).
  *Correction to the mock:* the mock showed Simple's third tab as "Fields". That was
  wrong. Today Simple has no field settings; its third section is buttons and
  confirmation. The mock will be fixed to match.
  This keeps the Simple redesign (ruling 5) to one place: the Simple tab bodies.
- **One shared rail component, `c-final-studio-rail`**, used by both Build
  (`finalFieldPalette`) and Design. Build's look is the reference: 58px tabs, icon
  plus a 9.5px label, teal background when selected. A shared component means the
  two can never drift apart again. It also fixes something Build is missing today:
  the selected tab will be announced (`aria-pressed`).
- **Accent stays in Brand › Colors in Advanced.** It is not copied into the Theme tab,
  because every control lives in exactly one group (the "bijection" test,
  `finalDesignPanel.test.js:255`). In Simple, accent stays in the Theme tab, as it is
  today.
- **The Theme tab (Advanced)** holds the Theme row (Change… / Edit theme…) and the
  Layout row (Change…). It has no registry controls, so `DESIGN_SECTIONS` is untouched
  apart from two new display fields per section (`railLabel`, `icon`).
- **Every group in the open tab starts expanded.** Today only the first group opens.
  A group the author collapses stays collapsed (the existing `expandedGroups` memory).
  Rich-text disclosures keep their current closed-with-summary behavior.
- **Per-group Reset stays as it is**, plus "Reset all" in the pane header. There is no
  new whole-tab Reset: the mock implied one, but it would be new behavior and isn't
  needed for the restyle.
- **A dot on a rail tab = something in that tab is customized.** It reuses the
  existing per-group `edited` flag. The Theme tab never shows a dot.
- **Search shows in both lenses.** Picking a result calls the existing
  `revealControl(key)`, which already switches to Advanced, opens the right tab and
  group, and focuses the control. Searching from Simple therefore lands you in
  Advanced, on purpose: that's where every setting lives.
- **The one-line mode description under the switch (`lensDesc`) is removed.** The rail
  labels now do that job, and the line costs a row of height.
- **The tab you're on survives a lens switch where possible:** theme↔theme,
  brand↔brand, Simple buttons ↔ Advanced navigation. Anything else (Colors included)
  falls back to Theme. The default tab is **Theme**.
- **The Colors tab is a view, not a registry section.** It is built from the same
  `colorGroups` list the toolbar uses today: every `color`, `gradientSurface` and
  `meshColors` control, grouped as "Section › Group", with gated-out controls left
  out. `DESIGN_SECTIONS` stays the single home of every control, so the bijection
  test is untouched. Only one tab is in the DOM at a time, so the same control never
  renders twice. Edits go through the panel's existing handlers (`handleColor`,
  `handlePresetPick`, `handleGradientSurface`, `handleMeshColor`), so a color changed
  in Colors and in its own tab is the same write.
- **Colors keeps the toolbar menu's "Reset to theme" link on each edited color.**
  Its logic moves out of `applyToolbarChange`'s reset branch into a panel handler,
  `handleColorReset`, unchanged (including the mesh rule: resetting blob colors
  restores the theme's mesh too).
- **The Colors tab dot** shows when any color in it is customized.
- **Search results always open a control in its own tab, never in Colors.**

### Rail icons (all already used by `final*` components, so they render in this org)

| Tab | Section key | Icon |
|---|---|---|
| Theme | (panel-level) | `utility:layers` |
| Brand | `brand` | `utility:text_color` |
| Page | `page` | `utility:layout` |
| Fields | `fields` | `utility:textbox` (Build already uses `utility:list` for Fields) |
| Buttons | `navigation` | `utility:forward` |
| Finish | `completion` | `utility:success` |
| *(divider)* Colors | (panel-level view) | `utility:brush` |

The section keys do not change. That keeps search paths, `revealControl`, the stored
`expandedGroups` keys and the tests stable. The full section labels
("Navigation & buttons", "After submit"…) stay as each tab's heading and in search
result paths.

## What changes, file by file

**New: `lwc/finalStudioRail/`** (html/js/css/meta + `__tests__`)
- `@api tabs` = `[{ key, label, icon, dot, divider }]`, `@api value`, `@api label`
  (the nav's aria-label). `divider: true` draws a 1px rule above that tab (Colors).
- Renders `<nav aria-label>` → buttons with `data-tab`, `title`, `aria-pressed`,
  `lightning-icon size="x-small"`, label span, and an optional dot (with assistive text "customized").
- Dispatches `select` with `{ key }`. CSS moved from `.fp-rail` / `.fp-tab`, unchanged.

**`finalFieldPalette`**: swap the inline `<nav class="fp-rail">` for `<c-final-studio-rail>`
and delete the `.fp-rail` / `.fp-tab` CSS. `get tabs()` drops `cls`. Build must look
pixel-identical to today. Three tests that query `.fp-tab`
(`finalFieldPalette.test.js:315,338`, `freeformPalette.test.js:33`) switch to reading
the rail's `tabs` property.

**New: `lwc/finalDesignSearch/`**: the search half of `finalDesignToolbar`, moved as is:
ALIASES, scoring, the 12-result cap, the summary line, keyboard handling, Escape, the
focus-out rule, and the reasons shown for unavailable results. `@api entries`, emits
`settingselect { key }`. Its tests are the three search tests from
`finalDesignToolbar.test.js` (lines 119, 138, 156) plus the "disabled" case.

**`finalDesignRegistry`**: add `railLabel` and `icon` to each of the five `DESIGN_SECTIONS`.

**`finalDesignPanel`**
- Layout: `.panel-root` becomes a row with `c-final-studio-rail` on the left and a
  column on the right holding:
  - the header: Simple/Advanced switch, the customizations chip / Reset all,
    `c-final-design-search`
  - the scroll area: one tab body at a time
- Advanced: the `advancedSections` loop renders **only** the section whose key is
  `activeAreaKey`, with a heading (`section.label` + summary) in place of the
  `section-toggle` button. The Theme tab renders the existing two `.entry` rows.
- Simple: the three `<details class="simple-section">` become the three tab bodies.
  The markup inside each one does not change. The "advanced customizations" chip and
  the "open Advanced design" note stay.
- `activeAreaKey` becomes non-nullable (default `'theme'`), and `handleSectionToggle`
  is replaced by `handleRailSelect`. `revealControl` keeps working (it already sets
  `activeAreaKey` and `advanced`).
- Colors tab (Advanced only): the toolbar's color grid markup moves here as a single
  column, with group headings "Section › Group", the same color, gradient and mesh
  controls, and a "Reset to theme" link per edited color. Inputs carry the same
  `data-key`/`data-idx` that the panel handlers already read.
- `toolbarState` is split into two getters: `searchEntries` (unchanged index) and
  `colorGroups` (unchanged grouping, now feeding the Colors tab). The font half is
  deleted. The `toolbarstate` event, the `renderedCallback` signature bridge and
  `@api applyToolbarChange` are **deleted**: the toolbar was their only caller, and
  the panel now calls its own handlers.
- `.lens-desc` and the section-toggle / chevron CSS go away. The rail tab CSS lives
  in the shared component.

**`finalFormStudio`**: delete the `<c-final-design-toolbar>` block, `designToolbarState`,
`showDesignToolbar`, `workspaceClass`'s `--toolbar` branch,
`handleDesignToolbarState/Change`, `handleDesignSettingSelect`, and the
`.st-workspace-container--toolbar` CSS. The Design `.st-left` stays 430px: the rail
takes 71px of it (58px tab + 12px padding + 1px border), leaving about 359px for
controls. That's 39px more than Build's whole tools column at its widest (320px).

## Deletions (named, per house rule)

| What | Kind | Where |
|---|---|---|
| `finalDesignToolbar` (html, js, css, js-meta.xml, `__tests__/finalDesignToolbar.test.js`, `__tests__/presets.test.js`) | LWC bundle | git **and** org. Every feature in it moves first: search → `finalDesignSearch`, Colors menu → the Colors tab, font shortcut → dropped (picker stays in Brand). The org removal needs a destructive deploy, done only after the PR merges and **only on your explicit go** at that point. |
| `FinalDesignPanel.applyToolbarChange` | `@api` method | `finalDesignPanel.js` |
| `toolbarstate` event + `renderedCallback` bridge | event | `finalDesignPanel.js` |
| `designToolbarState`, `showDesignToolbar`, `handleDesignToolbarState`, `handleDesignToolbarChange`, `handleDesignSettingSelect` | Studio members | `finalFormStudio.js` |
| `.st-workspace-container--toolbar` rules | CSS | `finalFormStudio.css` |
| `.fp-rail`, `.fp-tab*` rules | CSS (moved, not lost) | `finalFieldPalette.css` → `finalStudioRail.css` |
| `.lens-desc`, `.section-heading/-toggle/-chevron` rules | CSS | `finalDesignPanel.css` |

`presets.test.js` was checked. It tests the Colors menu forwarding accent presets.
That menu now lives in the Colors tab, so its cases move to
`finalDesignPanel/__tests__/accentPresets.test.js`, re-aimed at the Colors tab.
They are not dropped.

## Slices (one branch + PR each)

1. **PR A: `feat/studio-rail`**. Add `finalStudioRail`; Build switches to it. There is
   no visible change, which is the point: it proves the extraction is safe on its own.
   Verify with Build screenshots before/after at the same size: same tab size, color
   and spacing (an asserting check of each tab's box size + selected background, not
   eyeballing).
2. **PR B: `feat/design-rail`** (stacked on A). Add `finalDesignSearch`, rail-ify
   `finalDesignPanel`, strip the toolbar out of Studio, add `railLabel`/`icon` to the
   registry. (The mock's Simple tabs were already corrected along with this plan.)
3. **After B merges:** delete `finalDesignToolbar` from the org (destructive deploy).
   I'll ask first, naming the bundle again.

**Shared files with [IMPL_PLAN_THEME_CREATOR.md](IMPL_PLAN_THEME_CREATOR.md):**
`finalDesignPanel.js/.html` and their tests, plus `finalFormStudio.js`, `.html` and
`finalFormStudio.test.js`. The full table and the integration checks for whichever PR
lands second are in that plan's Sequencing section.
**Contract this plan must keep:** `@api openThemeGallery()` and the gallery
mount on the panel. Studio calls it to reopen the gallery when the theme dialog is
cancelled.

## Tests

Rewritten in `finalDesignPanel.test.js`:
- `starts in Simple: no rail` → **Simple shows 3 tabs: Theme, Brand, Buttons; Theme
  selected; the Appearance content renders**.
- `Advanced exposes five task sections without a rail` → **Advanced shows 7 tabs in
  order (Colors last, after the divider); only the active tab's body is in the DOM**.
- `Simple has three sections and only Appearance starts expanded` → **each Simple tab
  shows exactly its old section's controls** (same assertions, now per tab).
- `Advanced toolbar bridge` describe → **Colors tab + search**:
  - search entries index every control with the same availability as the panel
    (the first test, rewritten)
  - the gradient/mesh bridge tests now drive the same edits from inside the Colors tab
  - `resetting mesh colors…` now clicks the Colors tab's "Reset to theme"
  - the font bridge test is deleted with the shortcut; `font picker…` still covers
    the picker itself
- `reveals and focuses a collapsed group` stays, now asserting that the rail switches
  to the right tab.

New tests:
- A rail dot appears when a group in that tab is edited; it clears on group reset;
  the Theme tab never has one.
- Lens switch keeps the tab per the mapping above.
- All groups start open; a collapsed group stays collapsed across tab switches.
- The bijection test stays, untouched.
- The Colors tab lists exactly the available color/gradient/mesh controls. Gated-out
  ones are absent.
- Changing a color in Colors writes the same override, and shows the same edited dot,
  as changing it in its own tab.
- Colors is absent in Simple, and switching lens from Colors lands on Theme.

`finalFormStudio.test.js:550` ("Advanced toolbar edits…") → **Design has no toolbar;
picking a search result in the pane opens that control**.

## Verification (before calling it done)

- Jest green; `npm run lint` clean on touched bundles.
- Deploy to `revclouddev`. Check on **`/apex/FinalStudio`** (the owner's host) and on
  the LEX Studio tab, with an asserting probe:
  - Design rail tabs measure the same as Build's (width, height, selected background
    `#e8f5f2`, text `#115e59`)
  - seven tabs in Advanced, three in Simple
  - an accent changed from the Colors tab recolors the preview, and the Brand tab
    shows the same value
  - only one tab body is in the DOM
  - no `c-final-design-toolbar` anywhere
  - search → result → the control is focused on the right tab
- The probe aborts writes. Afterwards, query `Form_Version__c` on the demo form to
  prove nothing was saved.
- Narrow check: a 960px-wide workspace. Design's 430px column + preview must not
  scroll sideways.
- Side-by-side screenshots of Build and Design, same form, same size, in the PR body,
  plus the click-by-click test sheet.
- No site publish is needed: Design is Studio-only and guests never see it.

## Not in this plan

- What Simple should contain (ruling 5): a separate pass later.
- A Fonts tab (ruling 4).
- Any change to the controls themselves, their order inside groups, or the registry
  gates.
- Collapsing the Design column to a strip the way Build's tools can. Possible later,
  since the shared rail makes it cheap.
