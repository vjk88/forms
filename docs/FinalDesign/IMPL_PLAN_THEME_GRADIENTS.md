# IMPL PLAN: Gradients in the theme dialog

Status: **plan, not built**, 2026-11-01. Follow-up to
[IMPL_PLAN_THEME_CREATOR.md](IMPL_PLAN_THEME_CREATOR.md) (PR vjk88/forms#426). Owner: "go ahead"
on adding gradients and keeping the other hidden settings hidden (2026-11-01).

Revised twice the same day after review, every finding confirmed in code first:
- **Round 1:** the preview card, two readability holes, see-through fills.
- **Round 2:**
  - the panel gradient is a fallback, not a layer
  - a saved gradient wins over "None"
  - two test cases expected the wrong result
  - sampling is described as sampling

## Why

The merged theme dialog shows fills as solid colors only. Built-in themes use gradients
(9 use a header gradient), and the dialog keeps them on save but can't show or edit them.
Start from one of those themes and the **Header fill** row shows a solid color while the
preview shows a blend. That's confusing, and you can't make your own gradient theme.

The pieces already exist:
- `c-final-gradient-control`, the Solid / Gradient switch the Design pane uses on its fills
- the engine, which paints `palette.pageBgGradient`, `contentBgGradient` and `headerBgGradient`
- `themeReadability`, which checks text against gradients (today only at their two ends;
  see Readability)

## Scope

**In:** the three fills the Design pane already offers as gradients:

| Row in the dialog | Solid path | Gradient path |
|---|---|---|
| Surfaces › **Page fill** | `palette.pageBg` | `palette.pageBgGradient` |
| Surfaces › **Panel fill** | `palette.contentBg` | `palette.contentBgGradient` |
| Header › **Header fill** | `palette.headerBg` | `palette.headerBgGradient` |

**Out (my call, say if you disagree):**
- **Button gradient and glow** (`submitBgGradient`, `submitGlow`): 1 built-in theme, and no
  per-form control in the Design pane. Adding it only here would make the two screens disagree.
- **Title gradient** (`headerTitleGradient`): it's text, not a fill. A different control would
  be needed, and it's 1 theme.
- **Fill opacity** (`contentBgOpacity`, `headerBgOpacity`): left as the theme sets it. It's a
  per-form slider in the Design pane.
- Photos (header photo, page image): a separate plan, because org-wide theme images need a
  shared, public home.

## How it works

- Those three rows render `c-final-gradient-control` instead of `c-final-color-control`,
  with the same `label`:
  - `solid` = the row's value (or the engine's value when Automatic), **when it is a real
    hex color** (see "See-through fills" below)
  - `gradient` = the recipe's gradient, if any
- **A change writes both halves** (the same rule as the Design pane's `handleGradientSurface`):
  - the solid goes to its path
  - a gradient goes to its gradient path
  - switching back to Solid writes `null`, so a gradient from the starting theme is really
    turned off, not silently restored on the next rebuild
- **Pins:** one edit pins **both** paths, so a rebuild never mixes your solid with the base
  theme's gradient. **Use calculated** restores both from the starting point. The row shows
  one "Changed by you" badge.
- **Automatic:** unchanged. The solid half shows the engine's value. A theme without a
  gradient opens on Solid.
- **Fix for me** moves only text and mark colors, never a fill or a gradient.

### See-through fills (review finding 3)

18 built-in themes have `headerBg: 'transparent'`, and glass themes use translucent
`rgba(...)` panel fills. The gradient control's color boxes only take hex, and clicking
**Gradient** copies the current solid into the first color (`finalGradientControl.js:128`). So
"transparent" must never reach the control.

- **Which editor a row shows, in this order** (review round 2: a saved gradient must never be
  hidden behind "None"):
  1. **The recipe has a valid gradient** (`start` and `end` set): the **Gradient** editor,
     whatever the solid value is. A theme can carry `headerBg: 'transparent'` **and** a header
     gradient; it opens on Gradient.
  2. **Otherwise, the fill isn't a hex color** (`transparent`, `none`, or `rgba(...)` with any
     transparency): **None (see-through)** or **Translucent**, with two buttons, **Add a solid
     fill** and **Add a gradient**. No color swatch pretends to show it.
  3. **Otherwise:** the gradient control on Solid, with the hex.
- **The saved value and the picker's color are two different things.** The row keeps the
  recipe's solid exactly as saved (it may stay `transparent` under a gradient). The picker gets
  a separate *display hex*: the solid when it is hex, else the seed below.
  - Editing only the gradient never rewrites the saved solid.
  - Only an explicit solid edit, or **Add a solid fill**, writes a hex there.
- **Seeding:**
  - **Add a solid fill** starts from the panel fill as an opaque hex (`--c-content-bg`
    resolved; white if that is see-through too).
  - **Add a gradient** starts from that same hex plus the control's usual second color
    (`PRESETS[0][1]`), linear at 135°, exactly what the control does from a solid.
- **Back to see-through:** a **Make see-through** link writes the original value (or
  `transparent`) and `null` for the gradient, and pins both. **Use calculated** restores
  whatever the starting point had, see-through included.
- **Translucent stays translucent unless edited.** Editing replaces it with an opaque color,
  and the row says so first: "Editing makes this fill solid."
- The control itself is not changed (the Design pane shares it). The None state is the
  dialog's own wrapper.

### Readability (review finding 2): fixed in vjk88/forms#426 first

There are two holes in `themeReadability`, which ships in #426. Both get fixed there, before
this PR, because #426 is the PR that claims gradients are measured:
- **A header gradient over a see-through header is skipped.** "Filled" is decided from the
  solid alone (`finalBrandTheme.js:486`). Fix: a header counts as filled when it has a solid
  fill **or** a gradient; the gradient is judged over the page, as the engine paints it.
- **Only the two ends of a gradient are checked.** Gray text such as `#767676` passes on black
  and on white (about 4.6 and 4.5 : 1), but disappears where a black-to-white gradient passes
  through the same gray. Fix: judge text against **11 evenly spaced points** along each
  gradient (every 10%), each composited at the fill's opacity over what it sits on. The row
  names the worst point, e.g. "on the page gradient (50%)".
- **This is a sampled check, not a proof** (review round 2). Eleven points catch the common
  failure (a gradient passing through the text's own tone), but a narrow failing spot between
  two points can still slip through. The wording says so:
  - The box's green state for a theme with any gradient reads **"Readable at every point we
    sampled"**, not "readable on every background".
  - **"Readable everywhere"** stays only for themes with no gradients, photos or mesh (solid
    fills, measured exactly).
  - The code comment and the PR say "sampled" too.
- **Fix for me** walks with the same sample points. A color that can't pass at any of them is
  listed as "Couldn't fix automatically … best found", not moved.
- **Regression tests (in #426)**, with colors that really fail (review round 2: pale text on
  a *dark* gradient is readable, so it proved nothing):
  - **see-through header + gradient:** `headerBg: 'transparent'` with a `#ffffff` → `#1e3a8a`
    header gradient and **white** title text (`#ffffff`). It fails "on the header gradient (0%)",
    white on white. Before the fix the header was skipped, so this pins the bug.
  - **the middle of a gradient:** a `#000000` → `#ffffff` page gradient with `#767676` text
    fails at about 50%, though both ends pass.
  - the existing endpoint tests keep passing.

### Preview (review finding 1)

`finalThemeCard.css` draws the header gradient (line 73), but its page uses only the page
image (lines 37–40) and its panel only the solid fill or backing (line 54). Switching Page
fill or Panel fill to a gradient would not show in the preview.
- **Fix:** the card copies the real form's background rules **exactly** from
  `finalPageFrame.css`, including which ones are fallbacks:
  - **page** (lines 102–104), stacked layers: scrim, veil, image, then the page gradient.
  - **panel** (lines 246–250): the gradient is a **fallback, not a layer** (review round 2):
    ```css
    background-color: var(--c-card-backing, var(--c-content-bg));
    background-image: var(--c-card-backing-image, var(--c-content-bg-gradient, none));
    ```
    When the readability backing switches on (text over a photo or glow), the engine sets
    `--c-card-backing-image: none` on purpose, which hides the panel gradient. Stacking the
    two would bring the gradient back exactly there, and the preview would disagree with the
    form.
  - **header:** no change, it already matches.
- **Side effect checked:** the theme gallery, layout picker and brand style cards use the same
  card. No built-in theme sets a page or panel gradient today (catalog census, 2026-11-01), so
  no gallery card changes. Only custom themes with those gradients start showing them, which
  is the point.
- **Saved recipe:** gradient paths are ordinary recipe keys. They round-trip through
  `authoring.pinned` like any other path.

## Files

- `finalThemeEditor.js`:
  - the three rows get `gradientPath`
  - the row view gets `isGradientSurface`, `gradient` and the paired pin state
  - a new `handleGradient(event)` writes both halves and pins both
  - `handleUseCalculated` already accepts comma-separated paths, so it is reused with
    `"solid,gradient"`
- `finalThemeEditor.html`: those rows render the gradient control, or the None / Translucent
  state with its buttons.
- `finalThemeCard.css`: the page gradient layer, and the panel gradient as the backing's
  fallback (finding 1).
- `finalBrandTheme.js` (in #426, before this PR): a header gradient counts as a fill; the
  11-point sampled gradient check (finding 2).
- `finalThemeEditor.js` (in #426): the green-state wording for sampled gradients.
- `finalThemeEditor/__tests__`, `finalThemeCard/__tests__`, `finalBrandTheme/__tests__`: new
  tests (below).
- No changes to the engine, the Design pane, `finalGradientControl` or Apex.

## Tests

- The three rows render the gradient control; the other 15 stay color controls.
- Starting from a built-in with `headerBgGradient`, **Header fill** opens on Gradient with
  that theme's stops.
- Turning a gradient on writes both paths and pins both; the preview card's props carry the gradient.
- Switching to Solid writes `null` for the gradient path; after a rebuild from another theme
  that has a gradient, it stays off (the pin holds).
- **Use calculated** brings both halves back from the starting point and unpins both.
- With a `#ffffff` → `#1e3a8a` page gradient, white muted text (`#ffffff`) is flagged
  "on the page gradient (0%)". The ink color matches the gradient's white end, so the check
  must fail.
- **Saved gradient wins over "None"** (review round 2):
  - a recipe with `headerBg: 'transparent'` **and** a header gradient opens **Header fill** on
    the Gradient editor, with its stops
  - save, reopen: the solid is still `transparent`, the gradient is unchanged, the editor is
    still Gradient
- **See-through sequence** (finding 3), on a theme with a transparent header and no gradient:
  - the row shows **None (see-through)**, with no swatch
  - **Add a gradient**: the first color is the panel fill hex, never "transparent"
  - **Solid**: a hex solid, with the gradient off
  - **Use calculated**: back to see-through and unpinned
  - a translucent panel fill shows **Translucent**, and editing warns first
- **Preview card** (finding 1):
  - with a page gradient, the card's page has `--c-page-bg-gradient` in its background
  - with a panel gradient and no backing, its panel paints `--c-content-bg-gradient`
  - **with the readability backing on**, the panel shows the backing, not the gradient, the
    same as the form
  - every built-in still renders the same (snapshot of `previewStyle` for all built-ins,
    before and after)
- **Wording:** a theme with a gradient that passes says "Readable at every point we sampled";
  a solid-only theme that passes says "Readable everywhere".
- Save, reopen: the gradient and both pins come back.

## Verification

- Jest green; lint clean on the bundle.
- Deploy; on `/apex/FinalStudio`, open **Edit theme…** on a form using a gradient built-in:
  - **Header fill** shows Gradient with the theme's stops
  - switching to Solid and back updates the preview
  - all other writes are aborted by the probe
- **Look at all three fills in the preview** (finding 1), not just at the data:
  - screenshot the card with a page gradient, a panel gradient and a header gradient in turn
  - in each, sample the page, panel and header pixels at both ends and confirm the color changes
- With a panel gradient on a photo theme, check the preview and the real form side by side:
  where the form shows the backing, the preview shows the backing too.
- On a theme with a see-through header: run the see-through sequence and screenshot each step.
- The theme gallery still looks the same: screenshot it before and after deploy.
- To test saving, re-save the existing test theme `a0Dhk000005E1kXEAS`
  "QA Theme Rail (Claude)" instead of creating a new record.

## Slicing

1. **In vjk88/forms#426:** the readability fixes (finding 2), with their regression tests.
   Deployed and re-checked there.
2. **PR `feat/theme-gradients`**, stacked on #426: the gradient rows, the see-through rule
   (finding 3) and the preview card layers (finding 1).

## As built (2026-11-01): two deviations, both found while building

- **Page layers:** the card got the page gradient *under its image*, not the form's full
  four-slot stack. Copying the scrim and veil too would have changed the gallery cards of the
  10 built-in photo themes, which breaks the "gallery unchanged" promise. The card never drew
  the scrim or veil before, and the gallery was checked by eye before and after deploy:
  identical.
- **Panel gradient start (found in the org):** the gradient control starts a new gradient with
  a dark second color (`#064e3b`). On a panel, text over that end can't read, so the engine
  backs the panel with a solid card and the gradient never shows; the form does the same. A
  new panel gradient now ends on the panel color with a 15% touch of the accent. If a panel
  gradient is hidden anyway, the row says "Hidden behind a solid backing so text stays
  readable. Try lighter colors."
