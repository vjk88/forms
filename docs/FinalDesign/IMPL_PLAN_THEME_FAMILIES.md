# IMPL PLAN: theme families in the theme picker

Status: **build plan for owner approval. No code until approved.** Written 2026-10-25; step 1 measured against `main` 814f204.
Mock: https://claude.ai/artifact/W64mggPL9A5WmmB8htP7JK (10 draft families over all 32 themes, with variant dots).
Evidence: `docs/FinalDesign/qa/theme-similarity-2026-10-18/REVIEW.md`.

## Step 1 result: re-measure (2026-10-25, `main` 814f204) — LIST AGREED (owner 2026-10-25, with two additions)

**Rule (owner 2026-10-25, "by look"):** a variant earns a dot only when it is visibly different from its family head at a glance:
- light vs dark;
- a different photo;
- a different header (none, solid, gradient or photo);
- page colour or card colour at least ΔE 10 apart (CIEDE2000, the standard measure of how different two colours look; 10 is "clearly different at a glance");
- text colour at least ΔE 15 apart;
- a different font.

Accent, corners, shadow and border width don't count: a form changes those in one click.

**Why not "a form can't set it".** The first draft's rule was built on an incomplete list of what Advanced design can set. A form can also set its page and card colours, text and header colours, glass, glow layers and its own page photo. Taken literally, that rule would have dropped almost every variant.

**Old recipes audited.** All 32 were checked attribute by attribute (each removed in turn, the engine's output compared):
- no unknown or broken attributes;
- about 35 kinds of setting do nothing, all of them the engine default or the value it derives anyway, so they are harmless and left as they are;
- all 11 photos exist;
- the old `layout` labels (`classic`, `stepped`, `split`) are read by nothing.

**Rendered** with the same form on the Studio preview (all 32), the public site (all 32) and Lightning (the 15 photo and gradient themes). Every page and header photo loads on all three hosts. Comparison sheets are in the session scratchpad (`forced/fam/sheets`).

### The family list (measured)

| Family | Head | Kept variants (why) | Dropped (only accent, corners, shadow, faint tint) |
|---|---|---|---|
| Clean | Nordic | Lavender Mist (lavender page ΔE 10.9, purple text ΔE 16.4); **Warm Terracotta** (cream page ΔE 3.7, terracotta accent, sharper corners; kept by owner) | Steel Slate (1.5), Steel Side-Nav (1.5), Tech Startup Nav (1.3), Forest Moss (2.6), Nordic Snow Stepper (1.5) |
| Editorial | Editorial Ivory | Sandstone & Copper (copper text ΔE 17.7, system font vs serif); Vintage Paper (paper photo) | — |
| Dark | Dracula | **Tokyo Midnight** (navy-black card ΔE 7.6, page 5.0, cyan accent; kept by owner) | Neo-Mint Stepper (4.1, 3.9) |
| Photo header | Marble Split-Hero (hidden today) | Terracotta Split-Hero, Botanical Split-Hero, Cyber Midnight (dark), Marble Luxury (page photo too) | — |
| Scenic | Ocean Breeze | Desert Oasis, Sunset Dunes, Forest Mist, Silk Luxury (each a different page photo, card and text colour) | — |
| Dark glass | Carbon Matrix (hidden today) | Cosmic Vortex, Northern Lights (different photos), Bioluminescent Split (no photo, gradient header) | — |
| Terminal | Retro Terminal | Amber Terminal Stepper (amber vs green text, ΔE 52.9) | — |
| Neon Nights | Neon Nights | — | — |
| Neo-Brutalism | Neo-Brutalism | — | — |

**Totals:** 9 families, 26 themes (9 heads and 17 variants); 6 themes stay hidden: Steel Slate, Steel Side-Nav, Tech Startup Nav, Forest Moss, Nordic Snow Stepper, Neo-Mint Stepper.

**Owner ruling (2026-10-25):** keep Warm Terracotta and Tokyo Midnight. They fell under the measured line (page ΔE 3.7 and 5.0), but their cream page and navy-black card read as different side by side. The other six differ only in accent, a barely visible tint, and sometimes corners or shadow.

### Owner decisions after the step 1 review (2026-10-25)

A review of the step 1 list found three real issues, each checked in code or measured.

1. **The preview card can't show photo headers or gradients.** The banner and Split Hero pane paint `--c-header-bg` only ([finalThemeCard.css:67, :291](force-app/main/default/lwc/finalThemeCard/finalThemeCard.css)), and the banner shows only when a header colour is set ([finalThemeCard.js:114](force-app/main/default/lwc/finalThemeCard/finalThemeCard.js)). **Decision: fix the preview in this build** (step 4) and test the family previews themselves.
2. **Restored themes have unreadable button and selected-answer text.** None of them use the automatic readable-ink setting (`inkMode: 'contrast'`).

   | Theme | Pair | Contrast |
   |---|---|---|
   | Sunset Dunes | white on #f97316 | 2.80 |
   | Amber Terminal | white on #f97316 | 2.80 |
   | Carbon Matrix | white on #22c55e | 2.28 |
   | Tokyo Midnight | white on #06b6d4 | 2.43 |
   | Marble Split-Hero | white on #d97706 | 3.19 |
   | Cyber Midnight | white on #ec4899 | 3.53 |
   | Cosmic Vortex | white on #a855f7 | 3.96 |

   **Decision: turn `inkMode: 'contrast'` on for the 17 restored themes in this build** (step 3). Only the two ink tokens may change.

   **Checked:** that setting fixes six of the seven. With near-black ink: Sunset Dunes and Amber Terminal 6.33, Carbon Matrix 7.79, Tokyo 7.31, Marble Split-Hero 5.57, Cyber Midnight 5.03. **Cosmic Vortex** can't be fixed by ink alone: its purple `#a855f7` reaches 4.48 with near-black and 3.96 with white. The smallest fix is that purple 2% lighter, **`#aa58f7`**, which reaches 4.60 with near-black and looks the same. So Cosmic Vortex's accent (and its Submit colour, which uses it) changes to `#aa58f7`.
3. **Replacing photo files would change already-published forms.** They store the portable photo address, and the viewer always points it at the current file. **Decision: rename the themes to fit their photos; no photo files change.**

**Separate follow-up (its own small plan, not in this build):** muted text and accent-coloured text below 4.5:1. These already affect live gallery themes, so fixing them changes forms in use today:

| Theme | Pair | Contrast |
|---|---|---|
| Dracula | muted text | 3.03 |
| Ocean Breeze | accent as text | 2.06 |
| Desert Oasis | accent as text | 3.09 |
| Neo-Brutalism | accent as text | 3.46 |
| Terminal | muted text | 4.19 |
| Tokyo Midnight (restored) | muted text | 3.56 |
| Amber Terminal (restored) | muted text | 3.66 |
| Sunset Dunes (restored) | accent as text | 2.42 |
| Forest Mist (restored) | accent as text | 4.44 |
| Rose & Leaf (restored) | accent as text | 4.41 |

`inkMode` doesn't fix these. They need their own measured pass.

### Photo and name fixes (DECIDED: rename)

**What each photo actually shows** (every file in `formThemeAssets` viewed, 2026-10-25):

| File | Shows | Used by | Matches the name? |
|---|---|---|---|
| ocean.jpg | beach at sunset | Ocean Breeze | yes |
| paper.jpg | crumpled paper | Vintage Paper | yes |
| forest.jpg | sunlit forest | Forest Mist; Botanical Split-Hero (header) | yes |
| sunset.jpg | abstract purple, orange and cyan waves | Sunset Dunes | loosely |
| tech.jpg, nebula.jpg | code on a screen; stars | Cyber Midnight, Carbon Matrix; Cosmic Vortex | yes |
| **desert.jpg** | misty pine forest | Desert Oasis; Terracotta Split-Hero (header) | **no** |
| **marble.jpg** | white room with a clock and lamp | Marble Split-Hero (header); Marble Luxury (page) | **no** |
| **silk.jpg** | dark green leaves | Silk Luxury | **no** |
| **aurora.jpg** | pink sunset with palm trees | Northern Lights | **no** |
| **wood.jpg** | modern house at dusk | Marble Luxury (header) | **no** |

**Two ways to fix each mismatch** (rename chosen):
- **Rename (R):** the theme gets a name that fits its photo. No new files; done inside the build PR.
- **New photo (P), not chosen:** it needs licensed photos, and replacing a file in place changes already-published forms. If real scenes are wanted later, that's its own change, using **new file names** referenced only by the updated recipes.

| Theme | Photo shows | R: new name | P: new photo | Decided |
|---|---|---|---|---|
| Desert Oasis (gallery today) | misty pines, seen as pale fog | Misty Pines | sand dunes | **R: Misty Pines** (forms using it see the new name; their look doesn't change) |
| Terracotta Split-Hero (header) | the same misty pines | Pine Header | follows Desert Oasis's new file automatically | **R: Pine Header** |
| Silk Luxury | green leaves under a pink header | Rose & Leaf | pink silk | **R: Rose & Leaf** |
| Northern Lights | pink palm sunset under teal accents | Palm Dusk | an aurora | **R: Palm Dusk** |
| Marble Split-Hero (header) | calm white room | Quiet Studio | marble texture | **R: Quiet Studio** |
| Marble Luxury | the white room (page) and a modern house (header) | Modern Home | marble page, wood header | **R: Modern Home** |

**Names that promise a layout** (kept themes only; the six hidden ones keep their names):

| Today | Proposed |
|---|---|
| Amber Terminal Stepper | Amber Terminal |
| Cyber Midnight Split-Hero | Cyber Midnight |
| Botanical Split-Hero | Botanical |
| Bioluminescent Split | Bioluminescent |
| Terracotta Split-Hero | Pine Header (no longer shares "Terracotta" with Warm Terracotta in Clean) |
| Marble Split-Hero | Quiet Studio (with R) |

**All display-name changes in this build (10):**

| Key (unchanged) | Today | New name |
|---|---|---|
| desertOasis | Desert Oasis | Misty Pines |
| auroraBorealis | Northern Lights | Palm Dusk |
| silkLuxury | Silk Luxury | Rose & Leaf |
| marbleSplit | Marble Split-Hero | Quiet Studio |
| marbleLuxury | Marble Luxury | Modern Home |
| claySplit | Terracotta Split-Hero | Pine Header |
| retroStepper | Amber Terminal Stepper | Amber Terminal |
| cyberSplit | Cyber Midnight Split-Hero | Cyber Midnight |
| botanicalSplit | Botanical Split-Hero | Botanical |
| auraSplit | Bioluminescent Split | Bioluminescent |

Only **display names** change. Theme keys (`marbleSplit`, `retroStepper` and so on) are what forms save, and they stay exactly as they are, so every existing form keeps working and the token snapshots don't move.

**Two families have no gallery theme today** (Photo header, Dark glass): their heads come from hidden themes (F5, owner default "include").

## What a person would see

- **Today:** Design → Theme → "Change…" shows "Create from your brand", 9 theme cards, then "Your custom themes".
- **After:** each card is a *family*. Under its name is a row of colour dots, one per variant. Clicking a dot repaints that card's preview with that variant, and "Showing Ocean Breeze" names it. Clicking the preview picks it.
- The creation gallery uses the same component (`c/finalThemeGallery`), so it changes the same way.

## Read this before approving: an honest note (history; superseded by the step 1 result)

The catalog cut (PR 393, 2026-10-19) hid 23 themes because "32 themes = 6 looks". It also added **15 accent presets**, so any theme can be recoloured per form. Since then a form has had three ways to get a colour:

- the 9 looks;
- the accent presets;
- **Create from your brand** (with the optional second colour).

Themes differ in more than colour: border weight, corner rounding, shadow, glass, photos and fonts. But Advanced design already lets a form change **Accent, Corner rounding, Shadow, Border, Fonts and Density** on any theme.

So a family dot whose only differences are those settings gives a form nothing it can't already get. A dot earns its place only where the variant differs in something those controls can't reach: the page colour or tint, a photo, light versus dark, glass, or the header treatment. That is why the plan has an Option A.

**Correction (2026-10-25):** the first draft called the dropped themes "accent-only". The recipes show that is true for only three of them:

| Dropped theme | Differs from its family head in |
|---|---|
| Steel Slate | accent, text ink, border colour, page 1 shade cooler |
| Steel Side-Nav | accent, text ink, border colour, page 1 shade cooler |
| Neo-Mint Stepper (vs Dracula) | accent, ink, page and card a shade bluer |
| Tech Startup Nav | accent, **12px corners, medium shadow** |
| Forest Moss | accent, **12px corners** |
| Nordic Snow Stepper | accent, **16px corners** |

All six keep Nordic's (or Dracula's) hairline border, system font and comfortable density. Every difference is something a form can set itself.

## Owner decisions (defaults marked)

| # | Decision | Options | Default |
|---|---|---|---|
| F1 | **Which themes come back as variants** | **DECIDED (owner 2026-10-25): "by look"** (step 1), plus Warm Terracotta and Tokyo Midnight. Earlier options were A (a form can't set it, retired), B (all 32) and C (don't build) | measured list above |
| F2 | **Where** | the "Change…" picker only, or the picker plus the creation gallery (same component) | **Both**: one component, one look |
| F3 | **What the card shows first** | the family's current gallery theme (Nordic for Clean, and so on), or the form's current variant when it is in that family | **The form's current variant if it's in that family, otherwise the gallery theme** |
| F4 | **Brand and custom themes** | in their own section as today, or mixed into families | **Own section as today** ("Create from your brand" on top, "Your custom themes" below) |
| F5 | **Families with no gallery theme today** (Photo header, Dark glass): they bring back looks the cut hid | include them, or leave them out | **Include**, but only after the re-measure (step 1) shows them rendering correctly on all three hosts. Two of their header bugs were fixed in PR 396, and the photo addresses in PR 395 |

## Draft families (history; superseded by the measured list above)

| Family | Variants (gallery theme first) | Dropped: differences a form can already set (stay hidden) |
|---|---|---|
| Clean | Nordic · Lavender Mist (lavender page) · Warm Terracotta (cream page) | Steel Slate, Steel Side-Nav, Tech Startup Nav, Forest Moss, Nordic Snow Stepper |
| Editorial | Editorial Ivory · Sandstone & Copper · Vintage Paper (paper photo) | |
| Dark | Dracula · Tokyo Midnight (navy page) | Neo-Mint Stepper |
| Photo header | Marble Split · Terracotta Split · Botanical Split · Cyber Midnight · Marble Luxury | |
| Scenic | Ocean Breeze · Desert Oasis · Sunset Dunes · Forest Mist · Silk Luxury | |
| Dark glass | Carbon Matrix · Cosmic Vortex · Northern Lights · Bioluminescent | |
| Terminal | Retro Terminal · Amber Terminal | |
| Neon Nights | Neon Nights | |
| Neo-Brutalism | Neo-Brutalism | |

That makes 9 family cards and 26 themes. With Option B it would be the mock's 10 families and all 32.

## Steps

1. **Re-measure (no code): DONE 2026-10-25.** The list is agreed with the owner, along with the decisions above.
2. **Catalog data** (`c/finalThemeCatalog`):
   - a frozen `THEME_FAMILIES` list `{ key, name, description, members[] }` in this order, with the head first:

     | Family key | Name | Members |
     |---|---|---|
     | clean | Clean | nordic, lavender, terracotta |
     | editorial | Editorial | editorialIvory, sandstone, vintagePaper |
     | dark | Dark | dracula, tokyo |
     | photoHeader | Photo header | marbleSplit, claySplit, botanicalSplit, cyberSplit, marbleLuxury |
     | scenic | Scenic | oceanBreeze, desertOasis, sunsetDunes, forestMist, silkLuxury |
     | darkGlass | Dark glass | carbonMatrix, cosmicVortex, auroraBorealis, auraSplit |
     | terminal | Terminal | terminal, retroStepper |
     | neonNights | Neon Nights | neonNights |
     | neoBrutalism | Neo-Brutalism | neoBrutalism |

   - `listThemeFamilies()` for the pickers;
   - `HIDDEN_THEMES` shrinks to the six dropped themes (slate, execNav, startupNav, forest, snowStepper, mintStepper). `listGalleryThemes()` returns the 26 family members;
   - the 10 display names above. Keys don't change.
3. **Readable ink for the 17 restored themes** (lavender, terracotta, vintagePaper, tokyo, marbleSplit, claySplit, botanicalSplit, cyberSplit, marbleLuxury, sunsetDunes, forestMist, silkLuxury, carbonMatrix, cosmicVortex, auroraBorealis, auraSplit, retroStepper):
   - add `palette.inkMode: 'contrast'`, the same setting the 9 gallery themes already have. The engine then keeps a recipe's own button and selected-answer ink when it reads at 4.5:1, and picks the better of near-black and white when it doesn't;
   - **plus Cosmic Vortex's purple** `#a855f7` → `#aa58f7` (2% lighter). Ink alone can't reach 4.5 there: 4.48 with near-black;
   - these are the only recipe changes in the build. Cosmic Vortex's purple sits in one recipe key (`palette.accent`).
   - **The one token allowlist** (used by step 3 and the step 7 snapshot test; measured by applying exactly these edits):

     | Theme | Tokens allowed to change |
     |---|---|
     | any of the 17 restored themes | `--c-on-accent`, `--c-submit-text` (only Tokyo, Marble Split-Hero, Cyber Midnight, Sunset Dunes, Carbon Matrix and Amber Terminal actually change) |
     | Cosmic Vortex, in addition | `--c-accent`, `--c-submit-bg`, and the focus tokens derived from the accent: `--c-field-focus`, `--c-focus-base`, `--c-focus-ring`, `--c-focus-shadow`, `--c-focus-ring-inset`, `--c-input-shadow-focus` |
     | every other theme, and every other token | nothing |
4. **Preview card draws what the theme draws** (`c/finalThemeCard`), in **every** layout the card can preview:
   - **The header surface** is drawn the way the form header stacks it: the header colour, then the gradient (`--c-header-bg-gradient`), then the photo (`--c-header-bg-image`, which already includes the veil), positioned by `--c-header-bg-position`. It shows when the theme has any of the three.
   - **Classic (scroll):** the existing banner branch gains the photo and gradient.
   - **Split Hero, both pane flows:** the pane (`.tc-rail`) gains the photo and gradient.
   - **Stepper, Tabs, Accordion, Rail:** today these draw a plain title (`.tc-head`) with no banner branch ([finalThemeCard.html:84-200](force-app/main/default/lwc/finalThemeCard/finalThemeCard.html)). They get the same banner branch as Classic: a banner when the theme has a header surface, otherwise today's plain title.
   - **One at a time:** the preview is a floating question with no header today. The real open page shows the header flush above the progress strip (`headerFlush`), so the preview gets a thin header strip across the top of the floating card when the theme has a header surface, and nothing changes when it doesn't.
   - This also fixes the existing preview of every photo or gradient theme in today's gallery.
5. **Family card** (`c/finalThemeGallery`, used by both the "Change…" picker and the creation gallery):
   - one card per family;
   - the dots are a `role="radiogroup"` (arrow keys move between them, and the checked dot is the one tab stop). Each dot shows its variant's page colour and accent, or a small photo for photo themes;
   - the preview is the step 4 card drawn with the chosen variant;
   - "Showing <variant>" is announced in a polite live region;
   - the card shows the form's current variant first when it's in that family, otherwise the head;
   - **two different actions:**
     - **choosing a dot** (a click, or the arrow keys inside the dot group) changes **only the preview**: no `themeselect` event, so the creation gallery does not advance a step ([finalCreationGallery.js:426](force-app/main/default/lwc/finalCreationGallery/finalCreationGallery.js) advances on that event) and the Design panel does not change the form;
     - **activating the preview** (a click, or Enter/Space on the card) emits `themeselect` with the shown variant's key, exactly as a card does today, so no new wiring is needed;
   - **existing exits keep their behaviour:** the picker's Close button and clicking outside it (`close`), and the creation gallery's Back. There is no Keep/Clear/Cancel today; nothing new is added;
   - single-theme families (Neon Nights, Neo-Brutalism) show no dots.
6. **Design panel theme row:** shows "Scenic · Misty Pines". A form on one of the six still-hidden themes keeps "· no longer in the gallery".
7. **Tests:**
   - **catalog:** the gallery is the 26 family members, 6 themes stay hidden, every member resolves, and no theme is in two families;
   - **snapshots:** every token of every theme is pinned, except exactly the **step 3 allowlist** (one list in the test file, the same table as step 3);
   - **readability:** on all 26 themes, Submit text and selected-answer text reach 4.5:1;
   - **previews, every layout:** for each photo or gradient theme, in Classic, both Split Hero flows, Stepper, Tabs, Accordion, Rail and One at a time, the card's header surface carries the photo or gradient. A theme without one draws today's plain title;
   - **"Preview in" switching:** with a Photo header variant showing on its family card, switch "Preview in" through every layout. The variant stays shown, and its photo stays drawn in each;
   - **family card:**
     - choosing a dot (click and arrow keys) changes the preview and emits **no** `themeselect`. In the creation gallery the step does **not** advance, and in the Design panel the form doesn't change;
     - activating the preview (click, Enter, Space) emits `themeselect` with the shown variant's key once;
     - Close, clicking outside and Back behave as today;
     - the card opens on the form's variant;
   - **names:** forms saved with any of the 10 renamed keys still load and show the new name; a form on a still-hidden theme keeps its label.
8. **Real-host check:**
   - **Studio "Change…":** screenshot every family card in every "Preview in" layout and step through its dots. The Photo header family shows its photos everywhere, and Bioluminescent shows its gradient. Choosing a dot doesn't change the form; activating the preview does;
   - **Pick each kind of variant** and confirm the form repaints;
   - **Repeat in the creation gallery**;
   - **Phone width** with no horizontal scroll;
   - **Readability:** measure Submit and selected-answer text on a restored theme on the public site, after a site publish;
   - **Deliverables:** annotated screenshots and a click-by-click test sheet.

## Delivery

- **One PR** for steps 2–8. Reviewer gate before merge.
- **Follow-up plan** (separate): muted text and accent-as-text below 4.5:1, on the gallery and restored themes listed above.
- **Size:** medium. Catalog data, the preview card, the family card and tests. The only recipe changes are `inkMode` on 17 themes and Cosmic Vortex's purple; no engine change, no photo files.

## Out of scope

- New themes.
- New or replaced photo files.
- Renaming theme KEYS (only the 10 display names change).
- Any recipe change other than `inkMode` on the 17 restored themes and Cosmic Vortex's purple.
- Muted text and accent-as-text contrast (the separate follow-up).
- Merging brand or custom themes into families.
