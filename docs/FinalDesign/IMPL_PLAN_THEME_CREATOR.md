# IMPL PLAN: One theme creator (merge the theme editor + "Create from your brand")

Status: **plan, not built. Mock approved by owner 2026-10-31**
([mocks/theme-creator-mock.html](mocks/theme-creator-mock.html)). Companion to [IMPL_PLAN_DESIGN_RAIL.md](IMPL_PLAN_DESIGN_RAIL.md);
it shares `finalDesignPanel` and `finalFormStudio` files with that plan (see Sequencing).

## Why

Two dialogs make the same thing, an org-wide custom theme (`Theme_Definition__c`), and
ask for different things:

| | Theme editor (`finalThemeEditor`, "Edit theme…") | Brand dialog (`finalBrandDialog`, gallery card "Create from your brand") |
|---|---|---|
| Starting point | A built-in theme | Your logo (colors pulled from it) or a picked main/second color |
| Colors | 10, set by hand | 1–2 picked; **18 palette/state values calculated** |
| Readability | Badges on Accent, Text and Muted text only; never blocks | Every text, mark and focus pair checked on every surface (`brandContrastReport`) |
| Shape & feel | Rounding, border, density, shadow, texture, mesh, glass | 3 styles only (Clean / Bold header / Dark) |
| Fonts | Font picker | Font picker |
| Logo | — | Can also become the form's logo |
| Preview | — | Live `c-final-theme-card` + "what each color paints" |

What a person actually runs into:
- **Brand themes set 8 colors the editor never shows:** Button fill/text, Labels, Border,
  Input border, Input fill, Header title, Header subtitle. Open a brand theme in the
  editor, change Accent, and the Submit button stays the old brand color. Nothing on
  screen explains why.
- **Editing a theme opens with a blank name.** `name` starts as `''` and nothing loads
  it, so Save stays disabled until you retype the name.

## Rulings (owner, 2026-10-31)

1. **Merge them into one dialog.**
2. **One screen.** At the top, "Start from" is either a theme or your brand; the brand
   inputs (logo, main and second color, style) appear when "your brand" is picked.
   Below that, every property. On the right, a live preview.
3. **Hand edits stick.** A property you change by hand is pinned. Changing the
   starting point (another theme, a new main color, another style) recalculates only
   the untouched properties. Each pinned property shows **"Changed by you · Use
   calculated"**.
4. **Readability: warn + "Fix for me"; Save still allowed.** Failing pairs are listed
   in plain words. One button nudges just the failing colors until they pass, where
   that is possible. Anything it can't fix, and anything it can't measure (photos,
   mesh), stays listed by name. (Clarified after review, 2026-10-31.)
5. **Show all 18 colors, grouped.** Nothing the theme sets stays hidden.

## Engineering calls (mine, flag any you disagree with)

### Which component survives
- **`finalThemeEditor` becomes the merged dialog.** It already owns "Edit theme…",
  Save / Save as new / Create theme, and the editing model. Its own overlay is
  replaced by `c-final-studio-dialog size="large"`, the shell the brand dialog already
  uses. That brings over the brand dialog's unsaved-changes guard (`dirty` +
  `discard-text`) and its `busy` lock while saving, and gives one modal look.
- **New `finalBrandInputs`** is the brand half of `finalBrandDialog`, extracted
  unchanged: logo pick/remove, color suggestions, the swatch tap rules (first tap =
  Main, next = Second, tap again to unpick, unpicking Main promotes Second), hex typing
  rules, Swap, style cards and the "also use as this form's logo" checkbox.
  - `@api` inputs: `color`, `second`, `style`, `currentLogoUrl`, `headerArrangement`,
    `recipes` (the 3 style cards' previews, computed by the parent).
  - Emits `brandchange { color, second, style }` and `logochange { dataUrl, fileName, useAsLogo }`.
  - It never uploads: upload stays in the parent at Save (it needs `formId` and the
    retry/discard rules).
- **`finalBrandDialog` is deleted** once its pieces have moved (see Deletions).

### The editing model (pins)
- The working theme stays one object (`_props`). Two more pieces sit beside it:
  - `_base`: the calculated theme from the current starting point, from
    `getBuiltinTheme(key)` or `buildBrandTheme({ color, secondColor, style, fonts })`.
  - `_pinned`: the set of property paths changed by hand. That covers colors, the
    shape selects, glass, and `fonts` (font picker changes pin `fonts`/`typography`/`customFont`).
- **Rebuild** (start changed): `_props = clone(_base)`, then every pinned path is
  copied back from the old `_props`. Nothing pinned is ever lost silently.
- **"Use calculated"** removes that pin and copies the `_base` value back.
- **The pins are saved with the theme**, so they survive reopening. They live in a
  new top-level recipe key, `authoring: { start: 'theme', from: '<key>' } | { start: 'brand' }`
  plus `pinned: [paths]`. The brand inputs keep living where they already do
  (`recipe.brand = { color, secondColor?, style }`). `saveCustomTheme` accepts any JSON
  object; the engine reads only the keys it knows. *Check during build:* grep
  `finalThemeEngine` for anything that walks every recipe key, and prove `authoring` is
  ignored with a token-equality test (same recipe with and without `authoring` → identical tokens).
- **`recipe.brand` is written only when the start is "your brand".** It is not just a
  label: the engine turns on its readable-ink logic when `p.brand` is present
  (`finalThemeEngine.js:1688`). A theme-started theme must never gain it by accident.
- **Older themes saved before this change have no `authoring` record:**
  - A brand theme (`recipe.brand` present) opens with "Your brand" selected and its
    stored main color, second color and style. There are no pins yet.
  - Any other theme opens with Start from = **"Current theme (as saved)"**, which does
    no rebuild. Picking a real starting point then rebuilds everything, with one
    inline line first: "This recalculates every color and setting from <start>.
    Settings you change after this are kept."

### The 18 colors (paths are the recipe's)
| Group | Colors |
|---|---|
| Brand | Accent `palette.accent` · Text on accent `palette.onAccent` · Button fill `palette.submitBg` · Button text `palette.submitText` |
| Text | Text `palette.text` · Muted text `palette.textWeak` · Labels `palette.labelColor` |
| Surfaces | Page fill `palette.pageBg` · Panel fill `palette.contentBg` · Border `palette.borderColor` |
| Header | Header fill `palette.headerBg` · Header title `palette.headerText` · Header subtitle `palette.headerTextWeak` |
| Fields | Input fill `palette.fieldBg` · Input border `palette.fieldBorderColor` |
| States | Focus `fieldStates.focus` · Error `fieldStates.error` · Required marker `fieldStates.required` |

- A built-in start often leaves some of these unset, for example `submitBg`, which the
  engine then derives from the accent. Those rows show the **resolved** color from
  `resolveTokens(_props)` with an "Automatic" note. Nothing is written until a person
  changes the color, and that change pins it.
- Each row keeps `c-final-color-control` and its contrast badge.

### Readability (ruling 4)

*Revised 2026-10-31 after review. Two P1 findings, both confirmed in code:*
- *the checker can't back an "every background" promise*
- *Fix for me can claim a fix that didn't happen*

**The gaps in today's checker (`brandContrastReport`)**, which the old version of this
section missed:
- **Gradients and images escape it.** The engine paints gradients and images from
  **separate** tokens: `--c-page-bg-gradient`, `--c-page-bg-image`,
  `--c-content-bg-gradient`, `--c-header-bg-gradient`, `--c-header-bg-image`,
  `--c-submit-bg-gradient`, `--c-header-title-gradient`, `--c-card-backing-image` and
  the mesh tokens. The report reads only the solid ones (`--c-page-bg`,
  `--c-content-bg`…), which stay plain hex. So a gradient is judged by the solid fill
  under it and **passes**. It never even reaches the report's "(unmeasurable)" path.
  My earlier line here ("a gradient reads *Can't be checked*") was wrong.
- **The Required marker is never checked**, though the engine paints it from its own
  token (`--c-field-required`) and the dialog lets you edit it.
- **Header text goes unchecked on a see-through header.** The header checks run only
  when the header has a fill. Without one, the title and subtitle sit on the page or
  card, and nothing checks them even if they were hand-set.

**New report, `themeReadability(recipe)`, in `c/finalBrandTheme`.** It is a superset
of `brandContrastReport`, which stays as is: `buildBrandTheme`'s tests prove
generated themes with it. It returns:
- `checks`: today's rows, each tagged with the one path it judges (see Fix for me).
- `unchecked`: surfaces it can't measure, each named, e.g. `{ surface: 'page image' }`.
- `pass`: every non-advisory check passes.
- `complete`: nothing is unchecked.

Coverage it adds:
- **Gradients are measured, not skipped.** For the page, panel, header and button
  gradients, each text/mark check runs against the gradient's stops, using the same
  box-of-stops judgment the engine already uses for card text (`gradientOver`). That
  helper moves from `finalThemeEngine` into `c/finalReadableText`, so there is one
  gradient reader, not two; the engine imports it back, with token-equality tests
  proving no change. The header title gradient is checked stop by stop against the
  header.
- **Images and mesh are named, never guessed.** A page image, header photo, card
  backing image or mesh produces an `unchecked` row: "page image", "header photo",
  "card backing image", "background mesh". Text over a photo can't be honestly
  measured from a recipe.
- **Required marker:** checked against the card, page and section tints at 4.5 : 1.
  It is a one-character text mark that carries meaning, so it gets the text bar, the
  same as Error text.
- **Header with no fill:** the header title and subtitle are checked against the page
  and the card (the header sits on one or the other depending on layout, so both are
  checked).

**The Readability box shows exactly what was measured:**
- **Green**, "All text, buttons and focus outlines stay readable on every background",
  **only when `pass && complete`**.
- **Passing but incomplete:** a neutral box: "Everything we could check is readable.
  **Not checked:** page image, background mesh. Check text over these in the preview."
  Never green.
- **Failing:** "N colours need attention", then one line per color with its worst
  pair: "Muted text is hard to read on the page: 3.1 : 1, needs 4.5 : 1". Borders and
  focus outlines are "hard to **see**". Any "Not checked" line still follows.
- Advisory rows (button fill on card or page) remain the soft note "the Submit button
  may not stand out…". They never count as failures.

**Fix for me: rounds, measured success, honest leftovers.**
- **Each check names one path:**
  - text → `palette.text`
  - muted text → `palette.textWeak`
  - labels → `palette.labelColor`
  - error text → `fieldStates.error`
  - required marker → `fieldStates.required`
  - accent → `palette.accent`
  - on-accent → `palette.onAccent`
  - button text → `palette.submitText`
  - header title → `palette.headerText`
  - header subtitle → `palette.headerTextWeak`
  - focus ring → `fieldStates.focus`
  - input border → `palette.fieldBorderColor`
- **Success is measured, never assumed: the full stepped search, `adjustSteps()`.**
  - It walks all 51 two-percent steps and returns the first that passes, as
    `{ color, steps, ok }`.
  - Fix never uses `adjust()`, which returns its end color even when that color still
    fails.
  - Fix also never uses `readable()`, which is not interchangeable here (review
    2026-10-31, confirmed in `finalReadableText.js`):
    - it returns as soon as the black or white **endpoint** fails
    - its halving search assumes the passing colors start at one end of the line
  - On mixed backgrounds (a dark page and a white card) the passing colors are a
    **middle gray**, so `readable()` reports a failure that a stepped search finds.
    The engine keeps using `readable()` for its own one-direction jobs; only Fix
    needs the full walk.
- **Both lines are walked** (toward black and toward white). Among passing results,
  fewest steps wins. A mixed theme has no single "ink side".
- **When neither line passes**, Fix keeps the step with the **highest worst-case
  ratio** across both lines, for the message only (the color itself is reverted, see
  below). The message says **"best found"**, never "best possible": this is a
  2%-step search along two lines, not a proof that nothing passes. The text window
  between pure black and white, for example, is roughly `#757575`–`#777777`, narrower
  than one step from most starting colors.
- **Ink pairs** (on-accent, button text) use `inkFor()`. Pure black or white always
  reaches 4.58 : 1 on a solid fill, and the result is still measured.
- **Rounds until settled.** After each round the **whole** report is recomputed,
  because fixes interact:
  - moving Text moves the section tints (mixed from it), which can break Muted text
    or Labels
  - moving Accent moves the accent tints behind body text

  Rounds repeat while the set of failing checks keeps shrinking, up to 5 rounds. A
  round that fixes nothing stops it.
- **Leftovers stay visible.** A path whose best result still fails (`ok: false`) is put
  back to its value before the fix, so we never pin a pointless change. It stays listed
  as **"Couldn't fix automatically: Muted text on the page (best found 3.9 : 1).
  Try a lighter page fill or a darker panel."** The hint names the surface it failed
  on. A check that only fails over an unchecked image stays in "Not checked".
- **Only colors that actually changed and pass are pinned** ("Changed by you").
  Untouched and reverted paths are not.
- `ratio`, `readable`, `adjustSteps`, `inkFor` and the aims are already exported (and
  pure) from `c/finalReadableText`, the module `finalBrandTheme` and the engine share.
  The only move is `gradientOver` (above).

- Save is never blocked by readability (ruling 4). Save is blocked only by what blocks
  it today: an empty name, a bad hex, or Brand start without a main color.

### Smaller calls
- **Name on edit:** the panel's `themeedit` event gains `themeName` (the panel already
  has every custom theme's name from `listCustomThemes`), and the editor shows it.
  No Apex change.
- **Logo:** with Brand start, "Also use as this form's logo" behaves exactly as today:
  upload once, a retry reuses the file, and Cancel deletes a file that was never saved.
  The dialog's `save` event carries `{ id, name, logo? }`, and Studio's one save handler
  applies the theme plus the logo (today that's two handlers).
- **Style cards:** Clean / Bold header / Dark stay as the brand "style" choice, still
  drawn from real recipes. A style only sets what its recipe sets: shadow, header and
  dark surfaces. Under pins, changing style keeps hand-set rounding etc.
- **Base theme recorded on the record (`Base_Theme__c`):** the theme key for a theme
  start; for a brand start, the same `BASE_FOR_STYLE` mapping as today.
- **Where it opens:**
  - "Edit theme…" on a custom theme → edit it.
  - "Edit theme…" on a built-in → new theme, Start from = that theme.
  - The gallery's "Create from your brand" card → new theme, Start from = your brand.

  Cancel goes back where you came from (the gallery reopens when you came from it,
  as today). The editor's "Start from your brand…" link goes away: it's now the
  "Your brand" choice on the same screen.

## Screen, top to bottom (left column scrolls, preview column is sticky)

1. **Name.**
2. **Start from:** two buttons side by side, "A theme" | "Your brand", plus
   "Current theme (as saved)" for older themes only.
   - A theme → the theme select (gallery themes, as today).
   - Your brand → `c-final-brand-inputs`.
3. **Colors:** the six groups above. Pinned rows show "Changed by you · Use calculated".
4. **Shape & type:** font picker, Corner rounding, Border weight, Density, Shadow,
   Texture, Mesh, Glass blur (the editor's rows, unchanged), with pins.
5. **Readability** box + Fix for me.
6. Preview (right): `c-final-theme-card` with the working theme, in the form's layout,
   plus "What each color paints" (the brand dialog's roles list, shown for both starts).
7. Footer:
   - New theme: Cancel · **Create theme**
   - Editing: Cancel · Save as new · **Save**

A clickable mock comes before code (same as the rail plan); see Slices.

## Deletions (named, per house rule)

| What | Kind | Where |
|---|---|---|
| `finalBrandDialog` (html, js, css, js-meta.xml, `__tests__/finalBrandDialog.test.js`) | LWC bundle | git **and** org. Every behavior moves first: inputs → `finalBrandInputs`, upload/save/retry/discard → `finalThemeEditor`. The org removal is a destructive deploy after merge, **only on your explicit go** at that point. |
| `finalThemeEditor`'s `.te-overlay` / `.te-dialog` shell + CSS | markup/CSS | replaced by `c-final-studio-dialog` |
| `finalThemeEditor.handleStartFromBrand` + `brandstart` event | handler/event | the link is replaced by the Start-from choice |
| Studio: `brandOpen`, `handleBrandStart`, `handleBrandSaved` (folded into `handleThemeSaved`), the `<c-final-brand-dialog>` block | members/markup | `finalFormStudio` |

## Slices (one branch + PR each)

0. **Mock: done, approved 2026-10-31.** It settled these details:
   - Failures are worded "hard to read" for text and "hard to see" for borders and
     focus outlines.
   - The box heading reads "N colours need attention".
   - Labels keep their own calculated color when Text is hand-set (today's brand
     behavior, unchanged).
1. **PR 1, `fix/theme-editor-name`:** the blank-name bug alone (the `themeName` on
   `themeedit`). Tiny and shippable now.
2. **PR 2, `feat/theme-creator`:**
   - `finalBrandInputs` extracted
   - `finalThemeEditor` merged (pins, 18 colors, readability, preview, studio-dialog shell)
   - Studio wiring simplified
3. **After PR 2 merges:** delete `finalBrandDialog` from the org (I'll ask first, naming it again).

**Sequencing with the rail plan** (corrected after review 2026-10-31; the earlier "no
other files overlap" was wrong). Files both plans change:

| File | Rail plan (PR B) | This plan |
|---|---|---|
| `finalDesignPanel.js` | rail layout, Colors tab, search; deletes the toolbar bridge | PR 1: `themeName` in `handleEditTheme`'s event |
| `finalDesignPanel.html` / its tests | rewritten layout; most tests reshaped | PR 1: a name assertion on "Edit theme…" |
| `finalFormStudio.js` | deletes `designToolbarState`, `showDesignToolbar`, the toolbar handlers | PR 1: passes `themeName` to the editor. PR 2: deletes `brandOpen`, `handleBrandStart`, `handleBrandSaved` (folded into `handleThemeSaved`), reworks `handleBrandCancel` |
| `finalFormStudio.html` | deletes the `<c-final-design-toolbar>` block | PR 2: deletes `<c-final-brand-dialog>`; new attributes on `<c-final-theme-editor>` |
| `finalFormStudio.test.js` | rewrites the toolbar test (line 550) | PR 2: brand/editor open, cancel and save tests |
| `finalFormStudio.css` | deletes `.st-workspace-container--toolbar` | none |

- The edits sit in different regions of each file, so a rebase should be mechanical.
  Still, **whichever PR lands second** resolves against the first and re-runs the
  checks below.
- **A contract that crosses the plans:** Studio's brand Cancel calls the panel's
  `@api openThemeGallery()` to reopen the gallery. The rail rewrite must keep that
  method and the gallery mount. The rail plan now says so too.

Integration checks for the second-landing PR:
- Jest: all of `finalFormStudio`, `finalDesignPanel`, `finalThemeEditor`,
  `finalBrandInputs` green **together** on the merged branch, not just each PR's own
  bundles.
- On `/apex/FinalStudio`, with both merged:
  - Theme tab → **Edit theme…** opens the merged dialog with the theme's name filled in
  - Theme tab → **Change…** → gallery → **Create from your brand** opens it with Brand
    start
  - Cancel reopens the gallery (the `openThemeGallery` contract)
  - Save applies the theme (+ logo) and the Theme tab shows the new name
  - the Colors tab and pane search still work after a theme switch
  - no `c-final-design-toolbar` and no `c-final-brand-dialog` anywhere in the DOM

## Tests

- **`finalBrandInputs`:** the brand dialog's input tests move here unchanged in
  meaning. That covers the swatch tap rules, hex typing (6-digit live, 3-digit on
  leave, errors), Swap, logo type/size errors and the suggestion behavior.
- **`finalThemeEditor`:**
  - edit opens with the theme's name; Save enabled
  - Start from a theme → props = that built-in; switching theme keeps pinned paths,
    replaces the rest
  - Start from brand → props = `buildBrandTheme`; changing Main keeps a hand-set Text
    and recalculates Accent
  - "Use calculated" restores the `_base` value and unpins
  - pins round-trip: saved `authoring.pinned` → reopen → same pins
  - `recipe.brand` written only for brand start
  - all 18 color rows render; an unset `submitBg` shows the resolved color as Automatic
    and writes nothing until changed
  - Readability box: a failing muted text lists one plain line; advisory rows never
    count as failures; Save is allowed while failing
  - **Green only when complete:** a passing theme with a page image shows the neutral
    "Not checked: page image" box, never the green one
  - Fix for me (all three rows below must pass for the feature to count as done):
    - **fixable:** Editorial-Ivory-like muted text → one click → the report passes,
      and only `palette.textWeak` (+ anything else that actually moved) is pinned
    - **unfixable:** page `#595959` + card `#ffffff`. No text color reaches 4.5 : 1 on
      both, so Fix leaves Text at its pre-fix value, unpinned, and lists "Couldn't fix
      automatically" with its best ratio. The box never turns green.
    - **interacting:** a theme where moving Text to pass makes Muted text fail on a
      section tint. The second round catches it; the final report has no failure that
      the first round didn't already list as unfixable
  - **middle gray (mixed backgrounds):** page `#000000`, card `#ffffff`, Input border
    starting at `#111111` (fails 3 : 1 on the page). Both endpoints fail: white on the
    card, black on the page. Fix finds a gray that passes 3 : 1 on both. A
    companion assertion shows `readable()` returns `ok: false` for the same input,
    proving the stepped search is what found it. (This uses the 3 : 1 mark bar on
    purpose: its passing band, about `#595959`–`#959595`, is wide enough to be
    deterministic.)
  - **"best found" wording:** when nothing passes, the message reports the best
    worst-case ratio from the walk and says "best found"
- **`finalBrandTheme` (`themeReadability`):**
  - a page gradient whose dark stop fails text is reported failing, not passing on the
    solid fill under it
  - a header-title gradient is checked per stop
  - Required marker: `#f2c4c4` on white fails; no other check covers it
  - a header with no fill and a hand-set pale header title fails against the card
  - page image / header photo / backing image / mesh each produce an `unchecked` row,
    and `complete` is false
  - every check carries exactly one path from the Fix-for-me map
  - `brandContrastReport` results are unchanged for every built-in and brand recipe
    (snapshot)
  - logo flow: upload on save, retry reuses, Cancel after upload discards (the brand
    dialog's save/upload tests move here)
  - older theme without `authoring` → "Current theme (as saved)", and the rebuild line
    shows before the first rebuild
- **`finalThemeEngine`:**
  - a recipe with and without `authoring` gives identical tokens
  - after `gradientOver` moves to `c/finalReadableText`, every built-in theme resolves
    to identical tokens (before/after snapshot)
- **`finalFormStudio`:**
  - gallery "Create from your brand" opens the editor with Brand start
  - Cancel reopens the gallery
  - save with a logo sets theme + logo in the spec

## Verification (before calling it done)

- Jest green; lint clean on touched bundles.
- Deploy; drive it on **`/apex/FinalStudio`** and the LEX Studio tab:
  - create from brand
  - change Main after a hand-set Text (Text stays)
  - Fix for me turns a fixable theme's box green
  - on a form theme with a page image, the box says "Not checked: page image"
  - an unfixable pair stays listed after Fix
  - save, then reopen: name, start, pins and colors are all back
  - edit a built-in-based theme
  - the 18 rows and the preview match the saved form's look
- **This run writes test data:**
  - themes named `QA Theme … (Claude)`
  - one logo file on the demo form

  After the run I'll list each record by Id and name, and delete them **only on
  your go**.
- Contrast numbers in the PR body come from the report itself, not screenshots.

## Not in this plan

- Per-form colors (Advanced design / the Colors rail tab): those are overrides on one
  form and stay as they are. This plan is the org-wide theme only.
- How many forms use a theme ("affected forms" count): still deferred (the editor's
  existing P3 note).
- A Fonts consolidation (rail plan, ruling 4).
