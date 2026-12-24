# IMPL PLAN — Readable text on every surface (v7)

Status: **APPROVED by the owner 2026-10-26 (v7 as written; D1 = A, D2 = A).** No code yet. PR A starts only on the owner's explicit go.
Follows: PR 406 (theme families). Branches when approved: `feat/text-contrast-a`, then `feat/text-contrast-b`.

## PR A build: owner rulings from the PR 408 review (2026-10-26)

The reviewer found that "readable" alone was not enough where colour was the only cue between two states. The owner ruled:

| Finding | Ruling | Built |
|---|---|---|
| Lifting idle stars to 3:1 made them look picked (Cosmic Vortex idle vs filled 1.01). A faded rule (opacity raised only as needed) still left ~10 looks at 1.01–1.05, because idle and filled must both clear 3:1 on the same card. | **Outline idle stars.** An unpicked star or heart is an outline (1.5px stroke) in a colour that reaches 3:1; a picked one stays solid with the glow. Thumb emoji go grey (`grayscale(1) opacity(0.55)`, like the emoji faces). | `--c-mark-idle-fill: transparent`, `--c-mark-idle-stroke`, `--c-mark-idle-filter`; `.emoji-glyph` class on thumbs. Old forms: no stroke, 40% faded (fallbacks). |
| A readable muted placeholder passes for a typed answer (Cosmic and Amber 1.38 apart). Italic can't reach platform-input placeholders: the hooks only take colour (plus weight and opacity on the public site). | **Placeholders keep the theme's own muted colour**, as today. | Placeholder hooks and the lookup placeholder read `--c-text-weak-src` first. |
| The untouched slider value looks like an answer. | **Italic** where the readable muted colour sits under 1.6:1 from the main text (Cosmic Vortex, Palm Dusk, Amber Terminal). | `--c-idle-value-style: italic`, read by `.slider-val.idle`. |
| The Design panel showed the theme's original muted colour with a wrong "darken" warning. | Show what the form paints. | The Muted text control shows `--c-text-weak` when the engine adjusted it, with a note; an author's own pick shows as picked. |
| The thank-you ✓ still used the raw accent. | Mark colour. | `.check svg { fill: var(--c-accent-mark, var(--c-accent)) }`. |

## 0. What changed from v1

| v1 hole (review 2026-10-25) | v2 fix | Section |
|---|---|---|
| The fallback "use the main text colour, it always passes" was false. Main text is 6.4–7.7 on four looks, and **fails outright** on photo pages. Over an unknown background, no colour passes. | The engine reports **unresolved** instead of pretending. What happens then is the owner's decision, D1. | §4.4, §6 |
| Only card, page and explicit section backgrounds were counted. Inputs, the default boxed tint and placeholders were missing. Split full-bleed was treated as page-backed. | Each scope checks every surface its text can sit on (reusing `brandSurfaces`). Split full-bleed text is in the **card** scope. | §4.1, §4.2 |
| "No CSS changes for muted text" ignored the 40% faded idle stars and the stepper dots that are background fills. | A swept list of painted states, each with a gated CSS change whose fallback equals today's look. | §3.2, §4.3 |
| It reused the focus gate, so forms published after PR 405 would quietly change, and recalculation couldn't see the author's own colours. | A new `--c-text-treatment` marker. Original colours travel as tokens, and the author's muted colour is never recalculated. | §4.5 |
| "Large/bold" earns 3 : 1. | Large means **≥ 24px regular or ≥ 18.67px bold (700+)**. Everything else is 4.5. Marks (stars, ✓, dots) are 3 : 1 under WCAG 1.4.11. | §2 |

### What changed from v2 (owner, 2026-10-26)

| v2 hole | v3 fix | Section |
|---|---|---|
| "Raise the glass card's opacity" can't fix Neon Nights. Its card is **white** glass and its text is near-white, so a more solid card gets worse (1.12 at 100%). | The backing uses the **card colour when that can pass at some opacity, else the look's page colour** (Neon: #08060f). Its opacity is the smallest that works, raised a little when that keeps muted and accent text distinct. | §4.4 |
| A panel behind the One at a time question column misses `.counter`, which sits in `.top-chrome` above the column. | The top strip gets **its own matching backing** (same colour and opacity), and the counter is measured against it. | §4.4 |
| The surface list took `brandSurfaces`' `fieldBg`. The renderer actually paints `--c-input-bg` (the outline / underline / filled shells), and sections can be filled by `palette.sectionBg`, a section look and its opacity. | The scope is built from the **fills the form actually paints**: the resolved input shell, and the effective global and per-section section fill. | §4.1, §4.2 |
| Eligibility needed `inkMode: 'contrast'`, but `buildBrandTheme()` writes no inkMode. Brand themes couldn't "change only by the marker", and their idle stars would stay faded. | Brand recipes (`recipe.brand` present) are **eligible explicitly**. Their already-readable text colours are kept; the mark and opacity tokens apply. | §4.5 |
| `.slider-val.idle` was graded 3 : 1, but it's weight 600 at 20px, so not large. | **4.5 : 1**, enforced by its own test. | §2, §3.2, §7 |

### What changed from v3 (owner, 2026-10-26)

| v3 hole | v4 fix | Section |
|---|---|---|
| The tables came from my own quick 5% sweep, not the helper the code will use. Ocean Breeze was also mis-copied (98% backing with a 95% accent move, which is 4.497, a fail). | **Every table is regenerated** with `finalBrandTheme`'s `adjust` (2% steps toward main text; 4.6 / 3.1 aims) over the full scope, including the 12/14% accent tints that helper already checks. The tests reproduce the tables exactly. | §3.1, §3.1b |
| One `--c-text-backing` token. The engine doesn't know the layout, so a page backing would also land on cards that already pass (Cosmic Vortex's card passes; its open page needs 89%). | **Separate card and page backing tokens, each with its own flag.** The page ones are swapped in by the viewer **together with** the page text colours. A both-layout test covers Cosmic (page only), Neon Nights and Ocean Breeze (both). | §4.4, §4.5, §7 |

### What changed from v4 (owner, 2026-10-26)

| v4 hole | v5 fix | Section |
|---|---|---|
| Marks were checked on containers and tints but not on input fills. The ✓ on a picked image sits on `.ic-tile`'s `--c-input-bg`, so Cosmic Vortex's ✓ (#bc7bf9) was 2.63 : 1 on an input in a boxed section. | Marks are checked on input fills too, and the tables are regenerated. Cosmic's card-scope accent mark becomes #c68ffa (38%). Idle stars move a little further on Dracula, Tokyo, Amber and Cosmic. **No backing opacity changes.** | §3.1, §3.1b |
| Only the page frame's `.panel` read `--c-card-backing`. Split full-bleed paints its own `.form-card`, and seven other places paint the card colour: sticky stepper/tabs/rail bars, the rail drawer, the Enclosed active tab, the thank-you card and the loading text. | **All nine painters consume the card backing** (gradient dropped when backed), plus a guard test that fails on any new unlisted painter. Neon, Ocean and Cosmic are tested in immersive Split and with the bars stuck. | §4.4, §7 |

### What changed from v5 (owner, 2026-10-26)

| v5 hole | v6 fix | Section |
|---|---|---|
| "Muted small" and "Caps" labels copy the theme's muted colour into `--c-label-color` (engine 922/933), so fixing `--c-text-weak` never reaches them. Dracula's Muted small labels stayed at 3.03. | Derived label colours follow the adjusted muted colour in every scope (card, page, section). An author's own `palette.labelColor` is never recalculated. | §4.6 |
| On One at a time the viewer swaps page colours onto the whole frame, and the thank-you card (`.wrap--card`, drawn in bleed) inherits them. Cosmic with content opacity 94% gave page-muted 4.10 on that card. | Under the marker, the page swap applies **only while the questions show**. Completion (and the loading pill) use card scope. Tested through a real submit. | §4.7 |
| "Toast & go" paints `background: var(--c-text); color: var(--c-content-bg)`, so the card colour is its **ink**. Neon 1.01, **Bioluminescent 1.00**, Ocean 3.58. | A gated `--c-toast-ink`: the card colour when it reads ≥ 4.6 on the toast, else #111827/#fff. Toast completion is tested separately. | §4.8 |
| The 50% cap compared an accumulated decimal (25 × 0.02 = 0.5000000000000002), so moves of exactly 50% failed. Misty/Sunset/Cosmic came out 1% high. | The generator and the helper **count whole steps** (cap = 25 steps). The table is regenerated: Misty 90%, Sunset 92%, Cosmic 88%. The share is still built by adding 0.02 as today, so brand output stays byte-identical. | §3.1b, §4.4 |
| Root cause: each round swept only for the pattern a reviewer named. | **§T is a complete trace.** Two new guard tests fail on any future unclassified reader (CSS) or copy (engine) of these colours. | §T, §7 |

### What changed from v6 (owner, 2026-10-26)

| v6 hole | v7 fix | Section |
|---|---|---|
| The marker left out `muted` when the author set their own muted colour, but still listed `label` for Muted small/Caps without a `labelColor`. The section recalculation would then rebuild those labels from the original theme colour, so labels that inherited the author's muted colour would change. | **`label` is listed only when `muted` is.** With an author muted colour, Muted small/Caps labels keep inheriting it, unchanged, in every scope. A test combines author `textWeak` + Muted small/Caps + no `labelColor`. | §4.5, §4.6 |
| The toast fallback chose only #111827 or white. On a custom mid-grey main colour (#777777) those give 3.96 and 4.48, both fails; pure black gives 4.69. | The toast reuses **`inkFor` exactly**: the soft pair (#111827/#fff) when it reaches 4.5, else pure black/white. Pure black or white always reaches at least 4.58 on any colour, so the toast always passes 4.5. A test covers #777777. | §4.8 |
| D2 was open. | **Owner, 2026-10-26: D2 = A.** Selected-state indicators get their own plan and are tracked as DEFERRED 44. | §6, §8 |

## T. Complete trace (2026-10-26): every reader and copier of the changed colours

**Tokens covered:**
- **changed:** `--c-text-weak` (adjusted in place) and the card colour `--c-content-bg` (replaced by the card backing where one is needed);
- **new:** `--c-accent-text`, `--c-accent-mark`, `--c-mark-idle` (+ opacity), the backings, the label and toast tokens;
- **referenced but unchanged:** `--c-text` (the colour others move toward; also painted as surfaces) and `--c-accent` (fills stay as they are).

### T1. Engine (`finalThemeEngine`, all 36 reads of `pal.text` / `pal.textWeak` / `pal.accent` / `pal.contentBg`)

| Line(s) | Feeds | Kind | Plan |
|---|---|---|---|
| 729–733 | `isDarkSurface` → field shell and icon ink choices | decision input | unchanged; the scope reads its resolved output (`--c-input-bg`) |
| 823, 1135, 1141 | field border, card border (text mixed into the card colour) | edges | unchanged. The backing changes what they sit on, so step 7 re-measures field-border 3 : 1 on Neon and Ocean |
| 840–869 | input shell fills and swatch | fills | unchanged; read as the resolved `--c-input-bg` |
| 904, 913 | label looks Default/Bold → `--c-label-color` = main text | copy of main text | unchanged (main text isn't adjusted) |
| **922, 933** | label looks **Muted small** and **Caps** → `--c-label-color` = `pal.textWeak` | **copy of muted** | **follows the adjusted muted colour per scope (§4.6)** |
| 956 | submit fill falls back to the accent | fill | unchanged |
| 997, 1058, 1060 | focus ring | focus program | unchanged (own gate) |
| 1021, 1031 | card and section ranges | range inputs | used as they are |
| 1129 | `--c-content-bg` | card colour | painters → card backing (§4.4); toast ink (§4.8) |
| 1184–1192 | `--c-section-bg-swatch` | Studio swatch | unchanged |
| 1243–1246 | base tokens, `--c-on-accent` | base | muted adjusted; on-accent ink unchanged |
| 1286 | `--c-header-text` | header | out of scope |
| **1287** | `--c-header-text-weak` = `headerTextWeak` \|\| **`pal.textWeak`** | copy of muted | **kept on the original muted colour, on purpose.** It reads the palette, not the adjusted token. Header contrast is its own follow-up (§8), and a test pins this |

### T2. Other JavaScript reading these tokens

| Module | Reads | Plan |
|---|---|---|
| finalBrandTheme 331–358 | the brand dialog's report rows (text, muted text, labels) against the card | reports the adjusted card-scope values, which is what renders, against the **effective** card (`--c-card-backing` when set) |
| finalDesignPanel 1389 | accent-preset dimming against the card colour | judged against the effective card |
| finalDesignRegistry 82–116, 989, 1064, 1119 | colour controls: "current colour" (`fallbackToken`) and the contrast hint (`contrastToken`) | the current colour shows **what renders** (the adjusted card-scope value), and the hint checks against the effective card. If the author picks that colour, it becomes their own and wins (owner ruling) |
| finalFocusTreatment 342/346 | the section focus style reads text and accent | unchanged |
| finalThemeGallery 50 | the picker's dots | Studio only, unchanged |

### T3. CSS (every final* stylesheet, 209 declarations; full list in `qa/text-contrast-css-trace-2026-10-26.tsv`, table generator in `qa/text-contrast-table-generator.test.js.txt`)

| Token | Text colour | Background | Border/outline | Shadow | Hook variable |
|---|---|---|---|---|---|
| `--c-text-weak` | 42 | 2 (Studio previews) | 7 | – | 2 |
| `--c-accent` | 9 | 36 | 25 | 5 | 2 |
| `--c-content-bg` | **1 (toast)** | 11 | – | – | – |
| `--c-label-color` | 1 | – | – | – | – |
| `--c-text` | 40 | 14 | 5 | – | 7 |

How each group is handled:
- **Muted as text (42):** the §3.2 words and marks. Adjusted in place.
- **Muted as borders (7):** dashed empty-state borders, the file frame and item (after `--c-field-border`), the divider, the Back hover. They only get stronger; no action.
- **Muted hook variables (2):** the accordion `.chevron` and section `.sec-fold` icons. Icons are marks; adjusted muted (≥ 4.6) clears 3.1. No change.
- **Accent hook variables (2): `.chevron.open` (accordion), `.sec-icon` (section icon).** These are icons painted in the accent, i.e. marks, so they **swap to `--c-accent-mark`** (§4.3, new in v6).
- **Accent as text (9):** §3.2. Words → `--c-accent-text`; marks → `--c-accent-mark`.
- **Accent fills (36) and borders (25):** buttons, selected chips/cards/yes-no, matrix dot, rank number, pill tab, progress fills, stepper markers, the tab underline, focus outlines (focus program) and Studio previews.
  - Text on accent fills uses `--c-on-accent` (inkMode, already ≥ 4.5).
  - Stepper dots are already in §4.3.
  - **The remaining selected-state indicators are decision D2 (§6).**
- **Accent tints behind text:** `.check` 14%, the emoji chip 12%. These are the `ACCENT_TINTS` in every scope.
- **Card colour as a fill (11):** the 9 painters (§4.4) plus 2 Studio previews (ThemeCard, LayoutCard).
- **Card colour as text (1): `.toast`** → §4.8.
- **Main text as a fill (14):**
  - section looks 4% and 7%, and the rail's active link (the section fill, else 7%). Both are in scope through the effective section fill;
  - progress tracks, the hairline and connectors at 14–18%. No text sits on them;
  - idle stepper dots at 22% → D2;
  - **the toast background** → §4.8.
- **Main text hook variables (7):** SLDS label and neutral colours = main text, unchanged.
- **Label colour (1):** the label itself → §4.6.
- **Fixed-colour islands, not affected:** the lookup's dropdown list (`#fff` with `#181818` ink).
- **Added after this audit:** `.consent-label` (2026-12-24) is a question label on the field's own surface, like `.field-label`. `.field-calc-value` (calculated answer, #78, 2026-12-18) is main text as text on the field's own surface, like `.consent-text`. It's covered as is.

### T4. Scope swaps in the viewer

| Swap | Where | What renders inside | Plan |
|---|---|---|---|
| `openPageTokens` (focus, PR 405) | finalFormViewer, when `ownsAdvance && bleed && fullBleed !== false`. Applied to `this.tokens`, which feeds `c-final-page-frame` | the header (its tokens aren't swapped), the question nav, **the completion screen (`finalAfterSubmit` draws `.wrap--card` in bleed)**, and the loading pill `.viewer-busy-text` (a card painter) | the text swap rides the same place, **only while the questions show**. Completion and the loading pill use card scope (§4.7) |
| `sectionFocusStyle` per section | viewer `withFocus` | the section's content | the per-section text style is added there, including the label colour (§4.2, §4.6) |
| Split full-bleed | no swap | `.form-card` | card scope ✓ |

## 1. The problem, as a person sees it

On many looks the grey secondary text is hard to read. That includes help text under a question, choice descriptions, "Step 2 of 5", tabs you're not on, placeholders inside a box, and file sizes. So are a few words in the accent colour ("+ Add another", an open accordion title). Idle rating stars are faint everywhere. And on the **One at a time open page over a photo**, even the question text itself has no guaranteed contrast. It's only readable where the photo happens to be calm behind it.

## 2. Targets (WCAG 2.2 AA)

- **Text: 4.5 : 1.** Large text is 3 : 1, but only at **≥ 24px regular, or ≥ 18.67px at weight 700+**.
  - The answered slider readout (`.slider-val`) qualifies: its smallest size is `--c-fs-readout-min: 1.25rem` (20px) at weight 800. Step 7 checks the real size on each host, because LEX and VF may not use a 16px root.
  - The **untouched** readout (`.slider-val.idle`) drops to weight 600, so at 20px it is **not** large. It gets **4.5**, unless its size or weight changes.
  - The open accordion title is 4.5 unless measured large.
- **Marks: 3 : 1** against what's next to them (WCAG 1.4.11). That covers stars (idle and filled), the ✓ on a picked image, the stepper's done/active dots, and the drag grip.
- **Disabled controls are exempt.** WCAG doesn't require contrast on inactive components, so `.btn:disabled`, `.step-btn:disabled`, `.rail-link:disabled` and similar stay as they are.
- The engine aims a little above the line (4.6 / 3.1, as the brand theme does), so rounding can't fail us.

## 3. Measured and traced

### 3.1 Every surface, all 26 looks (shared helper, regenerated for v5 2026-10-26)

**Method.** Everything here comes from the algorithm the code will use (the tests reproduce these tables exactly):
- **Move rule:** `finalBrandTheme`'s `adjust`, which moves the colour toward the look's **main text** in **2%** steps until it passes. It uses `mix`/`toHex` rounding exactly as in finalBrandTheme.
- **Aims:** 4.6 for text, 3.1 for marks.
- **Ranges:** a see-through layer counts as a range of possible colours (`over`/`passes` from `c/finalFocusTreatment`). The page and card ranges are today's `--c-focus-page-under` / `--c-focus-under`.
- **Surfaces per scope:**
  - the container;
  - the section tints a section can show (`SECTION_TINTS` 0/3/4/7% text) over it;
  - the resolved input fill (`--c-input-bg`) over each of those;
  - for main and muted text, also the light accent tints (`ACCENT_TINTS` 12/14%: the emoji chip and the thank-you check). This is exactly as `buildBrandTheme` does it.
- **Marks** (stars, ✓, dots, grip, ×) are checked on the containers, the tints **and the input fills**. The ✓ on a picked image sits on `.ic-tile`'s `--c-input-bg`; the drag grip sits on `.rank-row`; the remove × sits on `.file-item`. (v4 left inputs out, so Cosmic Vortex's ✓ was #bc7bf9 at 2.63 : 1 on an input in a boxed section. Now it's #c68ffa, 38%, worst 3.12.)
- **Cells:**
  - "ok" means no move is needed; a % is the move required;
  - the main column is main text's worst contrast in the scope;
  - "unresolved" means main text itself can't pass, so D1 applies (§3.1b).

| Look | Card: main | muted | accent words | accent marks | idle stars | Page: main | muted | accent words | accent marks | idle stars |
|---|---|---|---|---|---|---|---|---|---|---|
| Nordic Minimalist | 11.44 | 20% | ok | ok | ok | 10.49 | 26% | ok | ok | ok |
| Lavender Mist | 11.87 | ok | ok | ok | ok | 10.18 | ok | ok | ok | ok |
| Warm Terracotta | 12.10 | 16% | 2% | ok | ok | 11.46 | 20% | 8% | ok | ok |
| Editorial Ivory | 13.14 | 6% | ok | ok | ok | 12.21 | 12% | 6% | ok | ok |
| Sandstone & Copper | 12.49 | 12% | ok | ok | ok | 10.10 | 30% | ok | ok | ok |
| Vintage Paper | 12.52 | ok | ok | ok | ok | **1.12 unresolved** | — | — | — | — |
| Dracula Dark | 9.06 | 50% | 18% | ok | 24% | 10.44 | 40% | ok | ok | 16% |
| Tokyo Midnight | 9.68 | 40% | ok | ok | 14% | 11.25 | 30% | ok | ok | 4% |
| Quiet Studio | 15.07 | 10% | 32% | 8% | ok | 14.50 | 12% | 34% | 12% | ok |
| Pine Header | 12.32 | 16% | 2% | ok | ok | 12.01 | 18% | 6% | ok | ok |
| Botanical | 12.08 | 16% | 6% | ok | ok | 11.26 | 22% | 12% | ok | ok |
| Cyber Midnight | 11.71 | ok | 26% | ok | ok | 14.10 | ok | 10% | ok | ok |
| Modern Home | 13.29 | 18% | ok | ok | ok | **1.16 unresolved** | — | — | — | — |
| Ocean Breeze | **2.52 unresolved** | — | — | — | — | **3.38 unresolved** | — | — | — | — |
| Misty Pines | 7.99 | 34% | 58% | 28% | ok | **1.40 unresolved** | — | — | — | — |
| Sunset Dunes | 7.84 | 18% | 68% | 46% | ok | **1.23 unresolved** | — | — | — | — |
| Forest Mist | 8.85 | 2% | 34% | ok | ok | **1.31 unresolved** | — | — | — | — |
| Rose & Leaf | 9.20 | 28% | 40% | 8% | ok | **1.23 unresolved** | — | — | — | — |
| Carbon Matrix | 8.21 | 32% | 28% | ok | ok | **1.05 unresolved** | — | — | — | — |
| Cosmic Vortex | 6.38 | 58% | 72% | 38% | 10% | **1.00 unresolved** | — | — | — | — |
| Palm Dusk | 7.02 | 48% | 18% | ok | ok | **1.03 unresolved** | — | — | — | — |
| Bioluminescent | 10.66 | 6% | ok | ok | ok | 13.40 | ok | ok | ok | ok |
| Retro Terminal | 7.67 | 34% | ok | ok | ok | 7.67 | 34% | ok | ok | ok |
| Amber Terminal | 6.44 | 60% | ok | ok | 12% | 7.08 | 48% | ok | ok | 2% |
| Neon Nights | **1.05 unresolved** | — | — | — | — | **1.05 unresolved** | — | — | — | — |
| Neo-Brutalism | 17.69 | ok | 24% | 4% | ok | 15.30 | ok | 30% | 12% | ok |

What the table says:
- **15 looks pass in both scopes by moving colours alone**, with one colour per scope. No look needed a separate field-only colour.
- **Big moves** bring muted or accent text close to the main text: Cosmic muted 58% / accent 72% on its card; Amber muted 60%; Sunset accent 68%; Misty accent 58%. The difference between them then rests on size and weight. The 50% cap (§4.4) only applies where we add a backing; it isn't applied to a card that passes on its own. Step 7's screenshots will show these.
- **Unresolved = main text can't pass**, because the background behind the text could be any brightness:
  - **11 looks on the open page**: every photo look plus Neon Nights;
  - **2 cards in every layout**: Neon Nights (8% white glass over its colour effect) and Ocean Breeze (72% white glass over a photo).
- **Gradients and normal-blend effects are bounded by their colours** (§4.1), but no gallery look's result depends on that. Every unresolved page is a photo, except Neon Nights, whose effect uses the `screen` blend plus grain, so it stays unknown. The tables hold with or without that bound.

**Real photos don't help** (measured 2026-10-25, every pixel of every file in `formThemeAssets`):
- Ten of the 11 photos run from near-black (≤ 0.03 brightness) to near-white (≥ 0.78). The exception is `paper.jpg`.
- Readable dark text needs a background no darker than 0.175; readable light text needs one no brighter than 0.183. No photo except `paper.jpg` qualifies, and even it only allows dark text.
- So "measure the photo" can't rescue these looks. (It also wouldn't cover photos that authors upload.)

### 3.1b The backing each unresolved scope gets (D1 = A, rule in §4.4; shared helper, 2026-10-26)

Card and page are listed separately because they get **separate tokens** (§4.4). In these tables they only differ where a look needs no card backing, e.g. Cosmic Vortex's card passes on its own (§3.1) and gets none.

The opacity search goes in 1% steps, from the look's own card opacity up to 100%:
- "Smallest that passes" is where main text first passes everywhere in the scope rebuilt on the backing.
- "Chosen" applies the 50% cap: the smallest opacity at or above that where muted and accent words each move ≤ 50%. If none does, it's the smallest that passes.

| Look | Scope | Backing colour | Own opacity | Smallest that passes | Chosen | Muted | Accent words | Accent marks | Idle stars |
|---|---|---|---|---|---|---|---|---|---|
| Vintage Paper | page | card #fffdf7 | 95% | 95% | **95%** | ok | ok | ok | ok |
| Modern Home | page | card #ffffff | 100% | 100% | **100%** | 18% | ok | ok | ok |
| Ocean Breeze | card | card #ffffff | 72% | 100% | **100%** | ok | 94% | 48% | ok |
| Ocean Breeze | page | card #ffffff | 72% | 100% | **100%** | ok | 94% | 48% | ok |
| Misty Pines | page | card #fdfbf7 | 85% | 85% | **90%** | 22% | 50% | 20% | ok |
| Sunset Dunes | page | card #ffffff | 78% | 78% | **92%** | ok | 50% | 26% | ok |
| Forest Mist | page | card #ffffff | 85% | 85% | **85%** | 2% | 34% | ok | ok |
| Rose & Leaf | page | card #ffffff | 85% | 85% | **85%** | 28% | 40% | 8% | ok |
| Carbon Matrix | page | card #0f172a | 88% | 88% | **88%** | 32% | 28% | ok | ok |
| Cosmic Vortex | page | card #0f0a1e | 80% | 80% | **88%** | 26% | 50% | 18% | ok |
| Palm Dusk | page | card #0f1719 | 85% | 85% | **85%** | 48% | 18% | ok | ok |
| Neon Nights | card | page #08060f | 8% | 67% | **87%** | ok | 48% | 10% | ok |
| Neon Nights | page | page #08060f | 8% | 67% | **87%** | ok | 48% | 10% | ok |

What it means for each look:
- **Five backings are just the look's own card at its own opacity**, so the look hardly changes: Vintage Paper (95%), Forest Mist (85%), Rose & Leaf (85%), Carbon Matrix (88%) and Palm Dusk (85%).
- **Raised by the cap:**
  - Misty Pines 85 → 90%;
  - Sunset Dunes 78 → 92%;
  - Cosmic Vortex 80 → 88% (page only; its card is untouched);
  - Neon Nights 67 → 87%.

  At the minimum, their muted or accent text would have moved more than 50%.
- **Modern Home and Ocean Breeze need a fully solid white backing.**
  - Ocean Breeze's main text is itself a mid teal (#0e7490), and it must also read on the 12–14% accent tints, so nothing below 100% passes.
  - **Ocean's card becomes solid white in every layout.** Its accent words move 94%, to almost the main teal. This is the biggest visible change in the plan.
- **Neon Nights uses its page colour** (#08060f at 87%), because white glass can't pass at any opacity.

### 3.2 Where muted, accent and faded colours are painted (CSS sweep)

These are plain `color:` uses of `--c-text-weak` and `--c-accent`, as in v1 §3.

| Component | Selector | Kind | Target |
|---|---|---|---|
| finalElementRenderer | `.field-caption`, `.choice-desc`, `.label-muted`, `.mx-head`, `.scale-endlabels`, `.file-item-size`, `.block-image-empty`, `.block-consent-empty`, `.block-file-frame`, `.unsupported` | words | 4.5 |
| | `.fl-input::placeholder` (finalLookup) + `--slds-c-input-placeholder-color`, `--slds-c-textarea-placeholder-color` | words **inside an input** | 4.5 |
| | `.slider-val.idle` | words (weight 600 at 20px, **not** large) | 4.5 |
| | `.slider-val` | large words, accent | 3.0 |
| | `.rank-grip`, `.file-item-x` | marks | 3.0 |
| | `.scale-icon.filled`, `.scale-row:hover .scale-icon` | marks, accent | 3.0 |
| | `.ic-tile.selected .ic-label::after` (✓) | mark, accent | 3.0 |
| finalSectionRenderer | `.sec-desc`, `.rep-entry-label`, `.rep-remove`, `.sec-convo .sec-title` | words | 4.5 |
| | `.rep-add` | words, accent | 4.5 |
| finalNavAccordion | `.trigger.open` | words, accent | 4.5 |
| finalNavTabs | `.tab` | words | 4.5 |
| finalNavStepper | `.step-label`, `.step-count`, `.step-marker` | words | 4.5 |
| | `.step-btn.done .step-marker` | mark, accent | 3.0 |
| finalNavRail | `.rail-link`, `.progress-text` | words | 4.5 |
| finalNavOneAtATime | `.progress-text`, `.counter`, `.back-link`, `.key-helper` | words, **page scope** | 4.5 |
| finalNavSplitHero | `.back-link`, `.key-helper`, `.lockup-desc` | words, card scope (they sit in `.form`) | 4.5 |
| finalSubmitBar | `.back-link` | words | 4.5 |
| finalAfterSubmit | `.pill`, `.redirect-line` | words | 4.5 |

**Painted states that a colour token alone can't fix.** Each one needs a gated CSS change (§4.3):

| Where | What paints it | Why the token isn't enough |
|---|---|---|
| finalElementRenderer `.scale-icon` (idle star) | `color: --c-text-weak` **at `opacity: 0.4`** | Even black at 40% on white is 2.85. |
| `.scale-row .scale-icon:hover ~ .scale-icon` | the same 40% fade | The same problem. |
| finalNavStepper `.mode-dots .step-btn.{active,done} .step-marker` | `background: var(--c-accent)` | It's a filled dot, so `color` changes nothing. |
| `.fit-collapse.narrow-dots …`, `@container (max-width:540px) .narrow-dots …` | `background: var(--c-accent)` | The same, on narrow screens. |
| finalNavSplitHero `.progress-text` (opacity 0.8), `.pane-subtitle` (0.85) | header pane | **Out of scope** (header text); listed so nobody re-finds it. |

Step 1 finishes this sweep. It covers:
- `color-mix(…)` uses of these tokens;
- `opacity`/`filter` on text-bearing selectors (the `.ic-ph` placeholder at 0.35 is decorative and gets confirmed);
- `@container` and `@media` variants;
- SLDS hooks fed from these tokens.

Anything new joins this table before code starts.

## 4. The fix

### 4.1 One rule, two scopes

- **Rule:** reuse the brand theme's `adjust` + `worst` and the `brandSurfaces` surface model, moving them from `finalBrandTheme` into a shared module, `c/finalReadableText`, so there's one copy. Move a colour toward the look's main text in small steps until it passes on **every** surface in its scope. Accent fills (`--c-accent`) are never touched.
- **Surfaces come from what the form actually paints, not from `brandSurfaces`' `fieldBg` alone.** `brandSurfaces` gains a `sectionFill` input and its field input becomes the resolved input fill. The brand dialog passes the same values it uses today, so its output stays byte-identical.
  - **Input fill** = the resolved `--c-input-bg` for the form's field style:
    - outline: `outlineBg`;
    - underline: `fieldBg`, else transparent, which means the container itself;
    - filled: `fieldBg`, else the 8% white or 6% text "sunken" fill.
  - **Section fill** = the effective `--c-section-bg`. That's `palette.sectionBg`, else the global section look (card 4%, boxed 7%, plain/outline transparent), each with `sectionBgOpacity`. When no global style is set, each section's default look is used. All of it goes over the container as a range.
- **Card scope:** the card, the effective section fill on the card, the input fill on each of those, and (when the global look is unset) the default section looks a section can still pick (`SECTION_TINTS` 0/3/4/7%). Main and muted text are also checked on the light accent tints behind text (`ACCENT_TINTS` 12/14%: the emoji chip and the thank-you check), exactly as `buildBrandTheme` already does. This covers every layout except the One at a time open page. That includes **Split full-bleed**: there the form floats as a card, so its text is in the card scope. The brand pane is header text, out of scope.
- **Open-page scope:** the same list built on the page surface. Used only where the viewer already swaps in page focus tokens: `ownsAdvance && bleed && fullBleed !== false`, i.e. One at a time with Immersive on.
- Surfaces come from the engine's existing layer stack (`stackRange`: page fill, gradient, photo, veil, scrim, card fill and opacity), so a see-through layer counts as a range.
- **Gradients and the page colour effect** are bounded by their own colours, so they don't count as "unknown". In sRGB, a blend between colours stays between their per-channel minimum and maximum. This applies only with the normal blend mode; any other mode stays unknown. Photos stay unknown (§3.1).
- **Local field tokens:** if one colour can't serve a whole scope, the rule emits a field-only token (`--c-text-weak-field`) for placeholders and file names. The measurements show no look needs it today, but the rule must not silently pick the card value.

### 4.2 Sections with their own background

The viewer already computes a per-section focus style (`sectionFocusStyle`). It will also compute a per-section text style. The section's **effective** fill goes over the scope's container: its own `surface.bg` if set, else the global section fill from §4.1. Then the same scope list is rebuilt on top of it, with the resolved input fill. The inputs it needs come from §4.5, never from the already-adjusted tokens.

### 4.3 Gated CSS changes (old snapshots unchanged)

The pattern is the one the focus program already uses (`opacity: var(--c-focus-idle-opacity, 0.4)`): **a new token with a fallback equal to today's value**. An old snapshot doesn't carry the token, so it renders exactly as now. Only the engine writes the token, and only under the marker (§4.5).
- **Idle stars:** `color: var(--c-mark-idle, var(--c-text-weak)); opacity: var(--c-mark-idle-opacity, 0.4)`. The engine writes opacity `1` and a colour that reaches 3 : 1 on the card, the boxed tint and the page in scope. The "hovered past" stars get the same treatment.
- **Stepper dots** (3 rules): `background: var(--c-accent-mark, var(--c-accent))`.
- **Accent words:** `color: var(--c-accent-text, var(--c-accent))` on `.rep-add` and `.trigger.open`.
- **Accent marks:** `color: var(--c-accent-mark, var(--c-accent))` on filled stars, the ✓, the done marker and the slider readout.
- **Accent icons (new in v6, from §T3):** the accordion's `.chevron.open` (`--sds-c-icon-color-foreground-default`) and the section `.sec-icon` (`--slds-c-icon-color-foreground-default`) read `var(--c-accent-mark, var(--c-accent, var(--c-text)))`. The fallback is today's chain.
- **Muted text** keeps reading `--c-text-weak`. The engine writes the adjusted value there, so those ~30 selectors don't change. Their snapshots are frozen tokens, so old forms keep their old value automatically.
- This isn't the focus gate-token rule ("never a CSS default"). That rule exists because a default there would *switch the treatment on*. Here the default *is* the old look, and switching on only happens through tokens the engine writes.

### 4.4 When no colour can pass ("unresolved")

The engine never returns a colour and calls it a pass. For each scope it emits `--c-text-unresolved` naming the failing roles (`main muted accent`), and then applies the owner's D1 policy (§6).

Tests (§7) list every unresolved look × scope × role exactly. A new one fails the build until someone decides about it.

**The D1 = A backing (owner 2026-10-26; colour rule amended 2026-10-26):**
1. **Per scope.** The card scope and the page scope are solved **separately**: each gets its own backing, or none (§3.1b).
2. **Colour.** Try the look's **card colour** (its `contentBg`, without the alpha) first. If main text can't pass on it at any opacity, use the look's **page colour** (`palette.pageBg`). If neither can pass, the scope stays **unresolved** and its test fails (no look today).
3. **Opacity.** Search in **1%** steps. Start at the look's own card opacity (never lower) and find the smallest opacity where main text passes on every surface in the scope (§4.1, rebuilt on the backing). Then, if muted or accent text would move more than **50%** toward the main text, **counted as whole 2% steps (more than 25 steps)**, keep raising the opacity, up to 100%, while doing so brings them back under 50%. If no opacity does, stay at the smallest one that works. This 50% cap is my call: it stops muted text from turning into a copy of the main text.
4. **Where it's drawn:**
   - **One at a time open page:** a panel behind the question column, plus **a matching backing for `.top-chrome`** (the progress hairline + `.counter`), which sits above the column, outside it. Both get the same colour and opacity, and the counter is measured against its own backing. Corner radius and padding follow the theme's card.
   - **A glass card that can't pass** (Neon Nights, Ocean Breeze): the card's own fill is replaced by the backing colour and opacity, in every layout.
5. **Tokens: two separate sets, written only under the marker.** The engine doesn't know the layout; only the viewer does.

   | Token | Scope | Read by |
   |---|---|---|
   | `--c-card-backing` | card | **every place that paints the card colour** (list below) |
   | `--c-card-backing-on` | card | flag (`1` when the card scope needed a backing). Present only for Neon Nights and Ocean Breeze today. |
   | `--c-page-backing` | open page | the One at a time question-column panel and the `.top-chrome` backing: `background: var(--c-page-backing, transparent)` |
   | `--c-page-backing-on` | open page | flag (`1` when the open-page scope needed a backing) |

   **Every card-colour painter consumes `--c-card-backing`.** The sweep was `background: … var(--c-content-bg)` across the final* CSS, 2026-10-26. Text in each of these is card-scope text, so each must draw the surface that text was computed for:

   | Component | Selector | What it is |
   |---|---|---|
   | finalPageFrame | `.panel` | the normal card (also drops `--c-content-bg-gradient` when backed) |
   | finalNavSplitHero | `.mode-bleed .form-card` | Split full-bleed's own floating card (the frame's panel is removed in bleed) |
   | finalNavStepper | `.steps.is-stuck` | the stepper bar once it sticks to the top |
   | finalNavTabs | `.tab-strip.is-stuck` | the tab bar once it sticks |
   | finalNavTabs | `.style-enclosed .tab.active` | the active tab in the Enclosed tab style |
   | finalNavRail | `.narrow-topbar.sticky-rail .rail.is-stuck` | the rail bar once it sticks, on narrow screens |
   | finalNavRail | `.narrow-drawer .rail.drawer-open` | the open phone drawer |
   | finalAfterSubmit | `.wrap--card` | the thank-you card (also drops its gradient when backed) |
   | finalFormViewer | `.viewer-busy-text` | the loading text |

   - Each reads `background-color: var(--c-card-backing, var(--c-content-bg))`.
   - The two that layer a gradient read `background-image: var(--c-card-backing-image, var(--c-content-bg-gradient, none))`. The engine writes `--c-card-backing-image: none` together with the backing, so a backed card is the solid backing only. (Neon Nights and Ocean Breeze have no card gradient today; the rule is for any future look that does.)
   - **Guard test:** a test greps the final* CSS for `background…var(--c-content-bg` and fails if a painter isn't on this list and doesn't read the backing token. A new painter can't slip past.
   - Theme-picker previews (`finalThemeCard`, `finalLayoutCard`) are mock cards in Studio, not respondent surfaces, so they're out of scope and listed in the guard test's exclusions.

   - **The viewer's page swap** (the same place, gated by the text marker, where `--c-text-weak-page` etc. replace the card values) swaps the page backing in **together with** the page text colours, so a colour and the surface it was computed for always arrive together.
   - **The card tokens are never overwritten by the page ones.** On the open page there is no card. A non-open-page layout never reads `--c-page-backing`, so a look whose card passes on its own (Cosmic Vortex) keeps its card exactly as today in Scroll, Stepper, Split and the rest, even though its open page is backed at 88%.
   - **Old snapshots** carry none of these tokens, so both fallbacks are today's paint: the card keeps its fill, and the open page draws no panel.
6. **The backing becomes its scope's container.** Muted, accent, idle-star and placeholder colours are then computed against it, not the photo.

The colours and opacities this produces for today's looks are in §3.1b.

### 4.5 Marker and override contract

- **Marker:** `--c-text-treatment`, written by the engine only for **eligible** themes:
  - recipes with `palette.inkMode: 'contrast'` (the 26 gallery looks), **or**
  - brand recipes, recognised by `recipe.brand` (written by `buildBrandTheme()` since B1, so saved brand themes qualify without re-saving). This needs no `inkMode` on brand themes.
  - The viewer's page swap and section recalculation for text are **no-ops without it**. Forms published before *and after* PR 405 lack it, so they don't change.
  - The focus tokens keep their own gate. The two gates are independent.
- **The marker's value lists the roles to adjust**, so the author's choices travel with it:
  - `muted` is left out when the author set their own muted colour;
  - `label` is included only when **`muted` is included**, the label look takes the muted colour (Muted small, Caps), and the author set no `labelColor`. If the author set their own muted colour, a Muted small/Caps label keeps inheriting **that** colour in every scope, exactly as today, and is never rebuilt from the theme's original;
  - `accent` is always included.

  For example, `--c-text-treatment: muted accent label`. A role that isn't listed is never recalculated: not on the page, not in a section. This is the owner's ruling.
- **Originals travel with it:** `--c-text-weak-src` (the theme's muted colour before adjustment) and `--c-text-src` (main text, the colour to move toward). The viewer always recalculates from these, never from an already-adjusted value. That way a section can't compound the page's adjustment.
- **Precomputed in the engine:** the open-page values (`--c-text-weak-page`, `--c-accent-text-page`, `--c-accent-mark-page`, `--c-mark-idle-page`, plus `--c-page-backing` / `--c-page-backing-on`) are computed where the page stack is known, mirroring `--c-focus-page-*`. Only per-section values are computed in the viewer, through the same `c/finalReadableText` helper.
- **Brand themes** already pass their text colours at build time, but against `brandSurfaces`' older surface list. Under the marker:
  - their **text colours are kept** (`--c-text`, `--c-text-weak`, accent). The rule re-checks them against the §4.1 scope and adjusts only one that fails there, such as on a filled input. A test pins which ones;
  - the **mark and state tokens apply**: `--c-mark-idle` and its opacity (no more 40% faded stars), `--c-accent-mark`, `--c-accent-text`.
  - Test: a brand theme's tokens differ from today's **only** by the marker, the mark/state tokens, the originals, and any colour the re-check had to fix. Each difference is listed in the test.
- **The 6 hidden themes** have no inkMode and no `brand`, so no marker and byte-identical tokens. The existing snapshot test covers this.

### 4.6 Derived label colours (v6, finding 1)

- **Engine:** when the marker lists `label`, `--c-label-color` equals the adjusted muted colour for the card scope. The page set gets `--c-label-color-page`, swapped with the others. The per-section style recomputes it from `--c-text-weak-src`, like muted.
- **Untouched:**
  - labels from Default/Bold (main text);
  - any author `labelColor`;
  - **Muted small/Caps labels when the author set their own muted colour.** They keep inheriting the author's colour in card, page and section, because `label` is only listed when `muted` is (§4.5).
- **Tests:**
  - Dracula + Muted small reaches ≥ 4.6 on card, page and a boxed section (today 3.03 on its card);
  - Neon Nights + Caps passes on its backing;
  - an author `labelColor` comes out byte-identical in all three scopes;
  - **author `textWeak` + Muted small (and again with Caps) + no `labelColor`:** the label equals the author's muted colour in card, page and a section with its own background, byte-identical to today, and the marker lists neither `muted` nor `label`.

### 4.7 Completion uses card scope (v6, finding 2)

- **Viewer:** under the marker, the page swap (text, focus and backing) applies only while the question nav renders. When `completed` turns true, the frame gets the card-scope tokens again, so the thank-you card (`.wrap--card`) and its Continue button read colours computed for a card.
- `.viewer-busy-text` (the loading pill, a card painter) always reads card scope.
- **Old snapshots** (no marker) keep today's behaviour exactly, focus swap included.
- **Tests:**
  - a viewer test runs a real One at a time submit on Cosmic Vortex with content opacity 94: before submit the frame carries the page set; after submit it carries the card set, and the thank-you text passes ≥ 4.6 on `.wrap--card`. (Today page-muted would be 4.10 there);
  - the same on Neon Nights;
  - on the public site, a real submit at 390 wide is screenshotted (step 7).

### 4.8 "Toast & go" ink (v6, finding 3)

The toast is an inverted bar: `background: var(--c-text)`, with the card colour as its text. On see-through cards that ink is near-invisible.
- **CSS:** `.toast { color: var(--c-toast-ink, var(--c-content-bg)); }`. The fallback is today's paint.
- **Engine (under the marker):** `--c-toast-ink` = the card colour (solid) when it reads ≥ 4.6 on the main text colour. Otherwise it's **`inkFor(main text)` exactly**, moved into `c/finalReadableText` with the other shared helpers:
  - the softer pair first: `#111827` or `#ffffff`, whichever reads better, if it reaches 4.5;
  - else pure `#000000` or `#ffffff`, whichever reads better.
- **Guarantee:** pure black or white reads at least 4.58 on any colour (the worst case is a colour whose brightness sits exactly between them), so the toast always passes WCAG 4.5. It can't always reach the 4.6 aim; the test asserts ≥ 4.5 and reports the actual ratio.
- **Today vs proposed (shared helper, 2026-10-26):**

| Look | Toast today (card colour as ink) | Proposed ink | Contrast |
|---|---|---|---|
| Nordic Minimalist | 14.68 | card colour #ffffff | 14.68 |
| Lavender Mist | 15.00 | card colour #ffffff | 15.00 |
| Warm Terracotta | 14.89 | card colour #ffffff | 14.89 |
| Editorial Ivory | 15.99 | card colour #fffdf8 | 15.99 |
| Sandstone & Copper | 15.87 | card colour #fffdfa | 15.87 |
| Vintage Paper | 15.62 | card colour #fffdf7 | 17.19 |
| Dracula Dark | 13.36 | card colour #282a36 | 13.36 |
| Tokyo Midnight | 13.75 | card colour #161b33 | 13.75 |
| Quiet Studio | 17.49 | card colour #ffffff | 17.49 |
| Pine Header | 15.17 | card colour #ffffff | 15.17 |
| Botanical | 14.63 | card colour #ffffff | 14.63 |
| Cyber Midnight | 16.97 | card colour #18181b | 16.97 |
| Modern Home | 17.72 | card colour #ffffff | 17.72 |
| Ocean Breeze | 3.58 | card colour #ffffff | 5.36 |
| Misty Pines | 9.79 | card colour #fdfbf7 | 12.94 |
| Sunset Dunes | 9.57 | card colour #ffffff | 14.89 |
| Forest Mist | 10.96 | card colour #ffffff | 14.63 |
| Rose & Leaf | 11.45 | card colour #ffffff | 15.64 |
| Carbon Matrix | 12.24 | card colour #0f172a | 17.06 |
| Cosmic Vortex | 9.74 | card colour #0f0a1e | 16.44 |
| Palm Dusk | 10.67 | card colour #0f1719 | 16.11 |
| Bioluminescent | 1.00 | #111827 | 16.96 |
| Retro Terminal | 9.22 | card colour #000000 | 9.22 |
| Amber Terminal | 8.37 | card colour #1a0e05 | 8.37 |
| Neon Nights | 1.01 | #111827 | 15.81 |
| Neo-Brutalism | 21.00 | card colour #ffffff | 21.00 |

  It fails today on **Bioluminescent (1.00), Neon Nights (1.01) and Ocean Breeze (3.58)**. Every look clears 4.6 with the proposed ink.
- **Tests:**
  - computed toast colours for those three and for one look that already passes (unchanged ink);
  - **a custom mid-grey main colour (`#777777`):** the ink is `#000000` at 4.69. #111827 (3.96) and white (4.48) are both rejected;
  - toast completion is tested apart from the card completion.

## 5. Rulings already made (owner, 2026-10-25)

- A muted colour the author set themselves wins; only theme colours are fixed. A custom **accent** is still adjusted where it's used as words or marks, because the author picked it as a fill.
- Engineering calls (no owner input needed):
  - the fix lives in the engine;
  - only eligible themes are affected (`inkMode: 'contrast'` or a brand recipe, §4.5);
  - published forms keep their frozen look until republished, with no migration.

## 6. Decision for the owner

> **Ruling (owner, 2026-10-26): D1 = A.** Put a backing surface behind open-page text on unknown backgrounds. Raise the Neon Nights and Ocean Breeze glass cards only as far as they need to pass.
> **Amended (owner, 2026-10-26):**
> - the backing uses the card colour when that can pass, else the look's page colour (Neon Nights' white glass can't pass at any opacity);
> - the One at a time counter gets its own matching backing.
>
> Mechanics are in §4.4; results are in §3.1b.

**D1 — What happens where no colour can pass** (the One at a time open page on 11 looks: the 10 photo looks plus Neon Nights; the Neon Nights and Ocean Breeze cards everywhere). Today these show text directly on a photo or a faint glass with no guarantee. Main text is affected too, not just muted.

- **A. A backing surface (my recommendation).**
  - Where text would sit on an unknown background, the engine puts a known surface under it.
  - On the open page, the question column gets a panel in the look's own card colour. The panel uses the look's glass opacity, raised just enough for every role to pass.
  - A glass card that can't pass (Neon Nights, Ocean Breeze) gets its opacity raised to the same minimum.
  - Photos stay full-strength around the panel, solid-page looks don't change, and it works for photos authors upload too.
  - Cost: One at a time on those 11 looks gains a translucent panel, so it's no longer a pure open page there. The Neon and Ocean cards become more solid.
- **B. Wash the photo.** Add the smallest black scrim (or white veil) over the page photo that makes text pass. This keeps the open page with no panel. Cost: the photo dims by about half (maths: about a 53% black scrim for light text, or a 52% white veil for dark text). That's a big change to the looks people pick these themes for.
- **C. Warn only.** Keep today's look. Studio's Design panel shows "Some text may be hard to read on this background", with a one-click fix that applies A for that form. Cost: respondents keep hard-to-read text until each author acts, and published forms never change.

**Why A:** it's the only option that guarantees the text and keeps the photos as they are. It also uses parts the looks already have (the card colour and glass), and it covers uploaded photos without asking the author anything. B wrecks the photos. C leaves the problem with respondents.

> **Ruling (owner, 2026-10-26): D2 = A.** Selected-state indicators are tracked separately, as DEFERRED 44 (added to `DEFERRED.md` with PR A, since main's copy is ahead of this checkout). This plan's scope stays text and small marks.

**D2 — Selected-state indicators painted in the accent (new in v6, from §T3).** These show that something is chosen or active:
- the border and fill of a selected chip, card or yes/no button (`.choice-chip.selected`, `.choice-card.selected`, `.yn-btn.selected`, `.ic-tile.selected` border);
- the selected matrix dot (`.mx-dot.selected::before`);
- the rank number badge (`.rank-num`);
- the active Pills tab (`.style-pills .tab.active`) and the Underline tab's bar;
- the rail's active number;
- the stepper's active marker in full mode;
- the idle stepper dots (22% main text).

WCAG 1.4.11 asks 3 : 1 for state indicators, and on low-accent looks these fall short (accent on card: Ocean 1.14, Sunset 1.48, Misty 2.16). Changing them changes how *selected answers look* on those looks, so it's a design change, not a text fix.
- **A. Defer to its own plan (my recommendation).** This plan stays about text and small marks. A "selected states" plan measures every indicator and proposes per-look changes with screenshots. It's recorded in DEFERRED and memory.
- **B. Include now** as `--c-accent-mark` swaps. That widens PR A, and the low-accent looks' selected chips change colour without their own review.

## 7. Steps (two PRs)

**PR A: card scope + gated CSS** (covers the looks that can be fixed by moving colours alone. Neon Nights' and Ocean Breeze's cards stay on the unresolved list until PR B)
1. Finish the §3.2 sweep (color-mix, opacity/filter, @container/@media, SLDS hooks).
2. Create `c/finalReadableText`:
   - move `adjust`/`worst`/`brandSurfaces` out of `finalBrandTheme`;
   - add the `sectionFill` input and the resolved-input-fill input (§4.1);
   - add range-aware checks (`passes` from `c/finalFocusTreatment`) and the gradient/effect bounds.

   finalBrandTheme imports it, and the brand dialog's output stays byte-identical, which is tested.
3. Engine:
   - eligibility (§4.5: inkMode or `recipe.brand`);
   - under the marker, write the card-scope `--c-text-weak`, `--c-accent-text`, `--c-accent-mark`, `--c-mark-idle` (+ opacity), the originals and `--c-text-unresolved`;
   - the scope is built from the resolved input shell and the effective section fill.
4. CSS: the §4.3 swaps, every one with a today's-value fallback.
5. Tests:
   - every look × card scope × §3.2 role meets its target, or appears on the exact unresolved list (Neon Nights and Ocean Breeze cards only). The card-scope numbers match §3.1 exactly;
   - **the scope follows the paint:** the same look is checked under each field style (outline, underline, filled) and each global section look (plain, card, boxed, outline, plus a `sectionBg` with opacity 60);
   - **`.slider-val.idle` is checked at 4.5** (weight 600 at its 20px minimum), separately from the answered readout's 3.0;
   - the 6 hidden themes are byte-identical;
   - **brand themes:** text colours are kept except the listed re-check fixes; the mark/state tokens apply; idle stars aren't faded; every other token is byte-identical. Tested on a stored brand recipe with and without a second colour;
   - **two old snapshots** render with identical computed styles: `publishedBeforePartB.json` (before PR 405) and a new fixture captured now (after PR 405, before this change);
   - an author-set muted colour survives every scope;
   - **§4.6 label tests**, and the header's muted colour is pinned to the original (`--c-header-text-weak` unchanged);
   - **§4.8 toast tests**;
   - **the accent icons** (`.chevron.open`, `.sec-icon`) read `--c-accent-mark`;
   - **the whole-step cap:** a move of exactly 25 steps is accepted. The §3.1b numbers (Misty 90, Sunset 92, Cosmic 88) reproduce from the shared helper;
   - **CSS reader guard:** the generated §T3 inventory (file, selector, property, token) is checked in. The test re-parses every final* stylesheet and fails on any declaration reading `--c-text-weak`, `--c-accent`, `--c-content-bg`, `--c-label-color` or `--c-text` that isn't in the inventory, so a new reader has to be classified first;
   - **engine copy guard:** for every eligible look whose muted colour gets adjusted, no emitted token still holds the ORIGINAL muted value, except `--c-text-weak-src` and `--c-header-text-weak` (allowlisted with reasons). A new copy like the label one fails this;
   - one unmodified e2e test is kept.

**PR B: open page + sections + D1 backing**

6. The page-scope tokens, the viewer's page swap and per-section text style (both gated by the marker), and the D1 backing (§4.4):
   - colour choice (card colour, then page colour) and opacity with the 50% cap;
   - the question-column panel **and the matching `.top-chrome` backing**;
   - the card backing tokens (Neon Nights / Ocean Breeze card fill) and the page backing tokens, swapped by the viewer with the page text colours.

   Tests:
   - §3.1 and §3.1b reproduce exactly, from the shared helper;
   - **both layouts, per look**, with computed styles:

     | Look | Scroll (card scope) | One at a time (open page) |
     |---|---|---|
     | Cosmic Vortex | card fill **unchanged** (no `--c-card-backing`), text colours = card-scope values | panel = #0f0a1e at 88%, text colours = page-scope values |
     | Neon Nights | card = #08060f at 87% | panel = #08060f at 87% |
     | Ocean Breeze | card = solid #ffffff | panel = solid #ffffff |

   - on the open page, every text colour in use comes from the same scope as the backing behind it (no card colour over a page backing, or the reverse);
   - **immersive Split and the other card painters**, with computed styles, for Neon Nights, Ocean Breeze and Cosmic Vortex:

     | Look | Split full-bleed `.form-card` | Stepper bar stuck (`.steps.is-stuck`) | Tabs bar stuck + Enclosed active tab | Rail drawer open (phone) | Thank-you card |
     |---|---|---|---|---|---|
     | Neon Nights | #08060f at 87% | same | same | same | same |
     | Ocean Breeze | solid #ffffff | same | same | same | same |
     | Cosmic Vortex | **unchanged** (today's card fill) | unchanged | unchanged | unchanged | unchanged |

   - the card-painter guard test (§4.4);
   - **§4.7 completion tests** (a real submit on Cosmic at content opacity 94, and on Neon).
   - `.counter` passes against its own backing;
   - nothing in the unresolved list remains;
   - a solid-page look draws no backing;
   - old snapshots draw no backing.
7. Real hosts after a deploy and site publish: Studio (`/apex/FinalStudio`), LEX and the public site, at 1280 and 390 wide.
   - Pixel-measure muted, accent, main and star contrast in Scroll, Stepper (including narrow dots), Accordion and One at a time.
   - Measure the slider readout's real px size per host.
   - Before/after screenshots of the big-move looks (Dracula, Amber, Cosmic) and every D1 look, including the counter strip on a phone, where the backing must not cover the progress hairline's ends.
   - Check that every field style and section look renders the colour the engine computed for it.
8. uiux-flow-reviewer before each merge.

## 8. Not in this plan

- Header and brand-pane text (`--c-header-text-weak`, which keeps the original muted colour by design (§T1 line 1287); Split's `.pane-subtitle`, `.progress-text`; the header's highlight badge/banner `.hl-badge`/`.hl-banner`).
- **Selected-state indicators (D2 = A, owner 2026-10-26) → DEFERRED 44:** the selected chip/card/yes-no border and fill, the matrix selected dot, the rank badge, the active Pills tab and Underline bar, the rail's active number, the stepper's full-mode active marker, and the idle stepper dots. Measured starting points: accent on card is Ocean 1.14, Sunset 1.48, Misty 2.16.
- Field-border 3 : 1 is not changed by this plan. It is re-measured on the backed looks in step 7, and any failure is reported, not silently fixed.
- The Split preview mismatch (separate decision).
- SLDS platform controls the owner ruled stay as drawn.
- Disabled controls (exempt).
