# IMPL_PLAN: Theme catalog cut (32 → 9) + accent presets

> **Status:** draft v3 for owner review. No code until approved.
> **Why:** the 2026-10-19 theme × layout audit ([report](https://claude.ai/artifact/8wmVukNH63v9JipKut2gh1))
> found the 32 built-in themes are 6 real looks. 16 are the same white card on a pale page (12 of
> them differ on under 0.7% of pixels), and 8 are the same dark card in different tints.
> **Owner rulings (2026-10-19):** hide dropped themes (no migration) · accent presets as swatches on
> the Accent control · keep the 9 below · fix the title on the 2 kept themes that hide it.
> **v2 (2026-10-19):** an outside review found 4 errors in v1. All 4 were re-checked against the
> code and with computed contrast, and all 4 were real. Corrected here: P4 (wrong comparison colour,
> wrong button token, single undo step), P5 (the gradients failed 4.5:1), P6 (the fix wouldn't have
> changed anything). Its 5 recommendations are adopted (filters dropped, 3 light presets added,
> disabled reasons on focus and touch, all 23 hidden themes tested, explicit `--target-org`).
> **v3 (2026-10-19):** a second review found 2 behaviour gaps and 3 wording errors; all re-checked
> and real. P4 now covers text on accent-filled controls (active steps, tabs, rail, selected
> choices), not just buttons, with one rule; Reset on Accent now restores the starting look
> exactly; the deploy command lists its components.

---

## 1 · What the person sees when this ships

- **Theme gallery** (Studio → Design → Theme "Change…", and the creation flow's theme step): **9 cards**
  and no category filter chips. The "preview in layout" chips stay.
- **Accent colour** (Design → Theme → Palette → Accent): a row of **15 named swatches** above the colour
  picker. One click sets the brand colour, and button labels stay readable. A swatch that would be
  too faint on the current theme is shown dimmed and explains why on hover, keyboard focus and tap.
- **Existing forms on a dropped theme look exactly the same**, including after a republish. Their
  theme card in Design says "Warm Terracotta · no longer in the gallery". They can switch to a
  gallery theme, but can't switch back.
- **Ocean Breeze and Desert Oasis show their form title and description.**
- **Kept themes get readable text on their coloured controls.** Submit/Next labels on Retro Terminal,
  Ocean Breeze, Neo-Brutalism and Desert Oasis, and active-step / tab / selected-choice labels on
  Ocean Breeze, Desert Oasis, Neon Nights and Neo-Brutalism, switch to dark text at 4.5:1 or better
  (lowest: Desert Oasis 4.98).

---

## 2 · The keep list (9)

| Theme | Key | Look | Why it stays |
| --- | --- | --- | --- |
| Nordic Minimalist | `nordic` | White card | The clean light default |
| Editorial Ivory | `editorialIvory` | White card | The only serif theme; 19 existing forms use it |
| Sandstone & Copper | `sandstone` | White card, warm page | The one tinted-page light theme |
| Dracula Dark | `dracula` | Dark card | Stands for all 8 dark tints |
| Ocean Breeze | `oceanBreeze` | Coloured page + frosted card | Cool coloured page (after P5) |
| Desert Oasis | `desertOasis` | Coloured page + frosted card | Warm coloured page (after P5) |
| Retro Terminal | `terminal` | Mono terminal | Stands for green + amber |
| Neon Nights | `neonNights` | Animated gradient | Unique |
| Neo-Brutalism | `neoBrutalism` | Hard borders, yellow page | Unique |

**Hidden (23), recipes unchanged, not listed:** `terracotta`, `forest`, `slate`, `tokyo`,
`lavender`, `execNav`, `startupNav`, `mintStepper`, `retroStepper`, `snowStepper`, `marbleSplit`,
`cyberSplit`, `claySplit`, `botanicalSplit`, `auraSplit`, `sunsetDunes`, `forestMist`, `marbleLuxury`,
`carbonMatrix`, `cosmicVortex`, `vintagePaper`, `auroraBorealis`, `silkLuxury`.

Usage today (active versions in the dev org, audit forms excluded): 19 `editorialIvory`, 2
`neoBrutalism`, 1 each `dracula`, `terminal`, `desertOasis` (all kept), and 1 each `sunsetDunes`,
`carbonMatrix`, `silkLuxury`, `terracotta` (hidden; they keep working as they are).

**Compatibility promise:** a hidden theme resolves to exactly the same tokens before and after this
change, so drafts, published snapshots and republishes are unchanged. Kept themes **do** change where
this plan says so (P5, P6). The 4 existing forms on Neo-Brutalism, Retro Terminal and Desert Oasis
pick that up on their next republish.

---

## 3 · Changes, step by step

### P1 · Hide, don't delete (`finalThemeCatalog`)

1. Add `hidden: true` to the 23 hidden recipes. Nothing else in those recipes changes, and
   `getBuiltinTheme()` / `resolveSpecForPublish()` are untouched.
2. `listBuiltinThemes()` adds `hidden` to each row (still returns all 32), so lookups by key keep
   working in `finalDesignPanel` (current theme name) and `finalCreationGallery` (chosen theme label).
3. Add `listGalleryThemes()` = `listBuiltinThemes().filter((t) => !t.hidden)`. The two **pickers**
   switch to it: `finalThemeGallery.cards` (Design + creation theme step) and
   `finalThemeEditor.startOptions` ("start from" list for custom themes).
4. `finalDesignPanel`: when the form's theme is hidden, its theme card reads
   "<name> · no longer in the gallery" (plain copy, no warning colour).

### P2 · Drop the theme filter chips (`finalThemeGallery`)

Nine cards fit on one screen, and two of the current chips (Stepper, Split) would match nothing.
Remove the `FILTERS` row and `handleFilter`. **Keep** the separate "preview in layout" chips
(`finalThemeGallery.js:30`).

### P3 · Layout card sample tints (one shared list)

`finalCreationGallery.js:28` and `finalGalleryPicker.js:~22` each hold their own copy of the 8 layout
cards, and 7 of the sample tints are hidden themes. Move the list to **one shared module**
(`c/finalLayoutCards`, imported by both, per the reuse rule) and re-tint with kept themes:

| Card | Today | New tint |
| --- | --- | --- |
| Scroll | terracotta | `editorialIvory` |
| Stepper | mintStepper | `dracula` |
| Split Hero | marbleSplit | `desertOasis` |
| Split Hero · Conversational | auraSplit | `neonNights` |
| Side Nav | execNav | `nordic` |
| One at a Time | lavender | `sandstone` |
| Tabbed | nordic | `oceanBreeze` |
| Accordion | sandstone | `neoBrutalism` |

Tints only colour the card mockups. They never set a new form's theme (`chosenThemeKey` starts
empty, `finalCreationGallery.js:137`).

### P4 · Readable ink on coloured controls (engine, opt-in)

Two tokens put text on a coloured fill:

| Token | Fill | Painted on | Today |
| --- | --- | --- | --- |
| `--c-submit-text` | `--c-submit-bg` | Submit / Next buttons | `submitText`, else `onColor()` |
| `--c-on-accent` | `--c-accent` | Active step numbers, tab and rail highlights, selected choices (`finalNavStepper`, `finalNavTabs`, `finalNavRail`, `finalElementRenderer`, `finalFormHighlight`) | `onAccent`, else `onColor()` |

`onColor()` (`finalThemeEngine.js:441`) is a brightness guess (YIQ cut-off at 150) that picks white for
mid-tone fills, and several recipes hard-code white on fills where white fails. Changing `onColor()`
for everyone would change the 23 hidden themes on republish, so the fix is **opt-in** behind one flag.

1. **New palette flag `inkMode: 'contrast'`.** When it's on, each of the two inks is chosen like this:
   - **Set by the user** (the value is in the form's overrides, which
     `resolveTokens(themeProps, formOverrides)` receives separately, `finalThemeEngine.js:553`): used
     as is, always.
   - **Set by the theme recipe**: kept when it reaches 4.5:1 against its fill; otherwise replaced.
   - **Replaced or unset**: whichever of `#111827` or `#ffffff` has the higher `contrastRatio()`
     against the fill.

   Gradient buttons are judged against their solid fill, as today. Flag off = today's output exactly.
2. **All 9 kept recipes get the flag.** Computed effect (everything else stays identical):

| Theme | Submit/Next label | Text on accent |
| --- | --- | --- |
| Retro Terminal | white 2.28 → dark 7.79 | unchanged (black, 9.22) |
| Ocean Breeze | white 2.43 → dark 7.31 | white 2.43 → dark 7.31 |
| Neo-Brutalism | white 3.46 → dark 5.13 | white 3.46 → dark 5.13 |
| Desert Oasis | white 3.56 → dark 4.98 | white 3.56 → dark 4.98 |
| Neon Nights | unchanged (its own `#0a0612`, 11.92) | white 3.46 → dark 5.12 |
| Nordic, Editorial Ivory, Sandstone | unchanged (white, 5.47–10.36) | unchanged (white) |
| Dracula Dark | unchanged (`#111827`, 7.44) | unchanged (`#1e1f29`, 6.86) |

3. **Hidden recipes don't get the flag**, so their tokens stay byte-identical, unless a user picks a
   preset (P5); Reset on Accent undoes that exactly.

### P5 · Accent presets (`finalDesignRegistry`, `finalColorControl`, `finalDesignPanel`)

1. **The list** (`presets` on the `accent` control, `finalDesignRegistry.js:52`), 15 swatches:

| Name | Hex | From | | Name | Hex | From |
| --- | --- | --- | --- | --- | --- | --- |
| Navy | `#1e3a8a` | Nordic Minimalist | | Emerald | `#10b981` | Neo-Mint Stepper |
| Blue | `#3b82f6` | Nordic Snow Stepper | | Forest | `#14532d` | Forest Moss |
| Indigo | `#4f46e5` | Tech Startup Nav | | Terracotta | `#c2410c` | Warm Terracotta |
| Purple | `#7e22ce` | Lavender Mist | | Orange | `#ea580c` | Desert Oasis |
| Pink | `#db2777` | Silk Luxury | | Graphite | `#18181b` | Marble Luxury |
| Teal | `#0f766e` | Editorial Ivory | | Lilac | `#c4b5fd` | new, for dark themes |
| Cyan | `#06b6d4` | Tokyo / Ocean | | Mint | `#6ee7b7` | new, for dark themes |
| | | | | Gold | `#fbbf24` | new, for dark themes |

2. **Which swatches are usable.** A swatch is usable when the accent reaches **3:1 against the form's
   effective card colour**. That's a new input, not the control's existing `contrastWith` (which
   carries `--c-on-accent`, the text-on-accent colour, `finalDesignPanel.js:493`).
   `finalDesignPanel` computes it from the current resolved tokens: `--c-content-bg` composited over
   `--c-page-bg` (frosted cards like Ocean Breeze and Desert Oasis are `rgba`), and passes it as
   `presetBackground`. Because a preset turns on `inkMode` (below), every preset also gets a readable
   label on buttons and on accent-filled controls. The computed lowest are Pink 4.60 and Blue 4.82;
   for example, Nordic + Blue moves active-step text from white 3.68 to dark 4.82.
3. **Rendering** (`finalColorControl`): a `role="radiogroup"` row of round swatches above the picker,
   each a `role="radio"` with its name as the accessible label, a 44px tap area, arrow-key navigation
   and a visible focus ring. The current value is checked when it matches a preset. Unusable swatches
   use `aria-disabled="true"` (still focusable) with the reason "Too faint on this theme (2.1:1)" in an
   `aria-describedby` note that shows on hover, on keyboard focus and on tap. They can't be applied.
4. **One change, one undo.** `finalColorControl` emits `presetpick { value }`. `finalDesignPanel`
   applies it as **one mutation** (one `specchange`, so one undo step) that sets the override
   `palette.accent` and, only when the theme recipe doesn't already turn it on, the override
   `palette.inkMode: 'contrast'`. It never writes `onAccent`, `submitText`, `submitBg` or
   `submitBgGradient`, so inks and button colours the user set themselves keep winning (P4 rule 1).
   Wired in all three places the Accent control renders: Simple (`finalDesignPanel.html:550`),
   Advanced (`:189`) and the toolbar quick control, if it shows Accent.
5. **Reset restores the starting look.** Choosing a custom colour in the picker works as today (one
   `palette.accent` change; an `inkMode` override a preset added stays, so labels stay readable).
   "Reset" on Accent is one mutation that removes the `palette.accent` override **and** the
   `palette.inkMode` override, if there is one. Only presets ever write that override (the 9 kept
   themes carry the flag in their recipe instead), so removing it brings back the exact starting
   appearance on every theme. Example: Neo-Mint Stepper → Mint → Reset: the original accent and the
   white button labels are back. "Reset all" (`handleResetAll`) already clears every override.

### P6 · Title fix for the 2 kept themes (`finalThemeCatalog`)

Their `palette.headerBg` holds a CSS gradient string, which the header paints as a background
*colour* (`finalFormHeader.css:14`), so the browser drops it and the white title sits on a cream card
(about 1.2:1). Move each gradient into `palette.headerBgGradient` (shape `{ type, angle, start, end }`,
`finalThemeEngine.js:325`), with `headerBg` as the solid fallback. v1's colours don't pass (white on
`#0891b2` is 3.68, `#0d9488` 3.74, `#ea580c` 3.56), so the gradients get darker, and the 80%-white
description text (2.8–3.0:1 today) becomes a solid near-white tint:

| Theme | `headerBg` | `headerBgGradient` | `headerTextWeak` | White title | Description |
| --- | --- | --- | --- | --- | --- |
| Ocean Breeze | `#0e7490` | linear 135°, `#0e7490` → `#0f766e` | `#ecfeff` | 5.36 / 5.47 | 5.15 / 5.26 |
| Desert Oasis | `#c2410c` | linear 90°, `#c2410c` → `#9a3412` | `#fff7ed` | 5.18 / 7.31 | 4.88 / 6.88 |

(Contrast against the start / end stop, computed with the engine's own `contrastRatio()`. Every
preset's button label was computed the same way: the lowest are Pink 4.60 and Blue 4.82.)

Rule the test enforces: title and description each reach **4.5:1 against every gradient stop and the
fallback**. The 5 hidden themes with the same bug, and the 2 missing photos (`wood.jpg`, `tech.jpg`),
stay out of this plan.

---

## 4 · Tests

- **Hidden themes unchanged:** for **all 23** hidden keys, `resolveTokens(getBuiltinTheme(key))` equals
  a snapshot taken before the change (generated once on `main`, committed with the PR).
- **Gallery:** `listGalleryThemes()` returns exactly the 9 keys; `finalThemeGallery` shows 9 cards and
  no filter chips; the preview-in-layout chips still work; a hidden key still resolves and publishes.
- **P4:** for all 9 kept themes, rendered `--c-submit-text` **and** `--c-on-accent` match the P4
  table exactly (changed ones ≥ 4.5:1, the rest identical to before); without the flag, output is
  unchanged; a user-set `submitText` / `onAccent` override wins even when it fails; a theme-set ink
  that passes is kept (Neon Nights' `#0a0612`, Retro Terminal's black).
- **P5:** usable/unusable per theme against the composited card colour; for every preset on every
  kept theme, rendered `--c-submit-text` and `--c-on-accent` reach 4.5:1; keyboard (arrows,
  Space/Enter), `aria-disabled` reason on focus; **preset → custom colour → reset → undo → redo →
  save → reload**, each step checked, including a form where the user had set their own
  `submitText`, `onAccent` and `submitBg` (all survive every step); one preset click = exactly one
  undo step; on a hidden theme, preset → Reset leaves the resolved tokens byte-identical to the
  starting snapshot (Neo-Mint Stepper case).
- **P6:** title and description ≥ 4.5:1 against both stops and the fallback, for both themes.
- **P3:** both galleries render from the one shared card list.
- **Existing tests:** update any that count 32 themes or expect a hidden key in a picker. Apex: no
  change expected (keys are strings and still exist).

## 5 · Verify (Studio host first, then public)

```bash
sf project deploy start --target-org revclouddev --source-dir force-app/main/default/lwc/finalThemeCatalog --source-dir force-app/main/default/lwc/finalThemeEngine --source-dir force-app/main/default/lwc/finalThemeGallery --source-dir force-app/main/default/lwc/finalThemeEditor --source-dir force-app/main/default/lwc/finalDesignPanel --source-dir force-app/main/default/lwc/finalDesignRegistry --source-dir force-app/main/default/lwc/finalColorControl --source-dir force-app/main/default/lwc/finalCreationGallery --source-dir force-app/main/default/lwc/finalGalleryPicker --source-dir force-app/main/default/lwc/finalLayoutCards
```

```bash
sf community publish --name TestSite --target-org revclouddev
```

Then check on `/apex/FinalStudio` first, then the public site. (If the build touches another
component, add its `--source-dir` and say so in the PR.)

1. Open any form → **Design** → Theme **Change…**: 9 cards, no category chips, layout preview chips
   still there.
2. **Design** → Palette → **Accent**: 15 swatches. On Dracula Dark, the dark swatches are dimmed;
   Tab onto one and the reason shows. Click **Mint**: buttons, slider and focus glow turn mint, and the
   button label switches to dark. Undo once: back to the previous accent.
3. Open the dev-org form on **Silk Luxury** (hidden): identical to the audit screenshot, and its theme
   card says "Silk Luxury · no longer in the gallery". Republish: still identical.
4. **Retro Terminal** and **Ocean Breeze**: Submit/Next labels are dark and readable. On **Neon
   Nights** (Stepper layout), the active step number is dark on pink.
5. **Hidden-theme reset:** a form on Neo-Mint Stepper → Accent **Mint** → **Reset**: the original
   green accent and white button labels are back.
6. **Ocean Breeze** and **Desert Oasis** on Scroll, Stepper and Split Hero, Studio and public, desktop
   and phone: title and description visible.
7. **+ New form** → layout step: the 8 cards show the new tints; picking one does not pre-set a theme.

## 6 · Out of scope

The 5 hidden themes' title bug and the missing photos · Split Hero on phones (title and progress) ·
input-outline contrast · Tabbed/Accordion · deleting the 23 recipes (possible later, with a migration).

## 7 · Delivery

One branch `feat/theme-catalog-cut` off `main`; one PR covering P1–P6; uiux-flow-reviewer before
merge; deploy with `--target-org revclouddev` and only the changed components; site publish; then the
click-sheet above with an annotated screenshot.
