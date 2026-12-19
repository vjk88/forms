# IMPL PLAN: Real fonts + "Start from my brand"

Status: **v5, 2026-10-24.** A1–A3 and B1 merged, B2 in review (PR 402). §B.4 (an optional second brand colour, PR B3) is **new and awaiting owner approval; no code yet**.
- v2 added the first external review (six points).
- v3 added the owner's 46-font list (licences and sizes verified), the second
  review (legacy font precedence, contrast on every surface), and split the
  work into 5 PRs.
- v4 adds the third review: bundled fonts get private family names, and
  single-side edits keep the other side. See §10.
- v5 adds §B.4: an optional second brand colour (owner request).

## 1 · Why

The theme audit showed 32 themes collapse into about 10 families, and most of
those families differ only in colour. More colour themes would mostly add more
twins. Two things would make the choice feel bigger:

1. **Fonts that actually look different**, on every computer.
2. **A theme built from the customer's own brand**, instead of hoping one of
   ours is close enough.

## 2 · What already exists (don't rebuild it)

| Piece | Where | What it does today |
|---|---|---|
| Font "pairings" | `finalThemeEngine.js` `FONT_STACKS` | 5 options (`system`, `editorial`, `mono`, `geometric`, `humanist`). All of them are fonts **already installed on the viewer's computer**, so they look different per device. On Windows, Humanist falls back to Segoe UI, the same font System uses. |
| Uploaded brand fonts | `Form_Font__mdt`, `FinalFontController`, `c/finalFontLoader`, `CUSTOM_FONTS.md` | Works, including for guests. But one font covers headings **and** body, and an admin must upload a static resource and add a Setup record. The loader only builds `/resource/<name>` addresses and only declares `normal` and `bold` faces. A published form loads the font only from the **form's** `overrides.customFont`, because published forms never fetch the theme recipe (`finalFormViewer` `_apply`). A font stored inside an org theme would never load. |
| Font precedence | `mergeProps(DEFAULT_PROPS, theme, overrides)`, then `customFont` beats `typography` | Measured on `main`: a theme with uploaded "Brand X" and a form override `typography: 'mono'` renders **Brand X**. An explicit form `customFont: null` clears the inherited font, so then **mono** renders. |
| Heading weights | 7 CSS rules using `--c-font-display` | Weight 600–900 is hard-coded. A font that only has a regular weight would get a fake (browser-thickened) bold. |
| Ink on coloured fills | `inkMode: 'contrast'` (PR 393) | `bestInk` picks between `#111827` and `#ffffff`. For mid-tones neither reaches 4.5:1: `#808080` gets 4.49 and `#777777` gets 4.48 (measured). |
| Accent use | 11 CSS files | `--c-accent` is used directly as **text** (stepper, accordion, section titles), as **selected borders**, and as a fallback outline colour. The focus ring is the focus colour at 55% opacity. |
| Surfaces | `SECTION_LOOKS`, field and page tokens | Sections paint up to 7% of the text colour over the card (`card` 4%, `boxed` 7%, `subtle` 3%), plus a section opacity and custom section colours. Fields have their own background, and some layouts draw navigation on the page or the header. |
| Font picker | Design → Type → "Font pairing" and the toolbar dropdown (PR 392) | Both are **native `<select>`** elements, so option groups (`<optgroup>`) work. They list the 5 stacks plus any `Form_Font__mdt` entries. |
| Org custom themes | `Theme_Definition__c`, `FinalThemeController`, `c/finalThemeEditor` | Save a theme recipe once, and every form in the org can pick it. |
| Logo upload | `c/finalImageUploader` → `FinalAssetController.uploadImage` | The browser reads the file first (as a data URL), so its colours can be read before upload. PNG, JPG, GIF and WebP only. |

## 3 · Decisions

Owner, 2026-10-24:

- **D1, font source: bundle real fonts in the package.** No calls to Google at
  runtime and no Setup work, and guests get them too.
- **D2, picker: named pairings plus "Customize".** Curated heading + body
  pairs. A "Customize" link shows separate Heading and Body pickers.
- **D3, brand theme: saved as an org theme**, such as "Acme brand", for every
  form in the org.
- **D4, brand input: logo plus colour.** Then a style and a font pairing.
- **D5, the font list: 46 families in 7 groups** (owner's list, §A.1).

My defaults (say if you disagree):

- **M1. Existing forms and saved combinations do not change.** That covers
  the 5 old font keys, all 32 theme recipes, **and every legacy combination**
  of theme and form font settings (§A.3b). A fixture captured before the
  first PR pins this.
- **M2. Old pairings are hidden, not deleted.** A form already on `geometric`
  or `humanist` keeps it and sees "· older option".
- **M3. Entry points.** A **"Create from your brand"** card at the front of
  the theme picker, and a **"Start from brand"** button in the theme editor.
- **M4. Pickers stay native.** A grouped `<select>` cannot reliably draw each
  option in its own font, so a **sample line** under the picker ("Aa Heading /
  The quick brown fox…") shows the current pick in its real fonts. This keeps
  the picker native and only ever downloads the fonts actually chosen.
- **M5. Display-only fonts stay out of the Body list.** Condensed, all-caps
  and script faces are unreadable as paragraph text (§A.1). They appear only
  under Heading font.

## 4 · Part A: Real fonts

### A.1 The fonts (owner's list, verified 2026-10-24)

**Licences:** checked against Google Fonts' own repository, where every
family sits in a folder named after its licence. **45 are in `ofl/`** (SIL
Open Font License 1.1) and **Satisfy is in `apache/`** (Apache License 2.0).
Both allow bundling inside a commercial managed package, as long as each
family's licence file (with its copyright line) ships with it. Apache also
needs any NOTICE file. No family uses the restricted Ubuntu Font Licence.

**Sizes:** measured from the real files, Latin characters only, regular +
bold:
- **All 46 together: about 1.5 MB.** That is the package resource, not what a
  form downloads.
- **One family: 8–95 KB**, typically 20–50 KB. A form downloads only its one
  or two families.
- **Largest:** Merriweather (95 KB) and Caveat (73 KB). **Smallest:** Bebas
  Neue (13 KB) and IBM Plex Mono (15 KB).

| Group | Families | Body text? |
|---|---|---|
| Everyday / business | Inter, Roboto, Open Sans, Lato, Source Sans 3, Noto Sans, Public Sans | yes |
| Modern / geometric | Poppins, Montserrat, DM Sans, Manrope, Plus Jakarta Sans, Outfit, Figtree, Space Grotesk | yes |
| Friendly / rounded | Nunito, Nunito Sans, Quicksand, Rubik, Comfortaa | yes |
| Editorial / elegant | Lora, Merriweather, Libre Baskerville, Source Serif 4, Noto Serif, EB Garamond, Fraunces | yes |
| | Playfair Display, Cormorant Garamond | **headings only**: fine hairlines and a small body size at 16px |
| Bold / condensed | Oswald, Barlow Condensed, Roboto Condensed, Archivo Black, Anton, Bebas Neue | **headings only** (Bebas Neue is capitals only) |
| Technical / monospace | JetBrains Mono, IBM Plex Mono, Roboto Mono, Source Code Pro, Space Mono, Fira Code | yes |
| Handwritten / expressive | Caveat, Dancing Script, Pacifico, Patrick Hand, Satisfy | **headings only** |

So 33 families can be body text and all 46 can be headings.

Notes:
- **Near-twins are fine here.** Inter, Roboto, Open Sans, Noto Sans and Public
  Sans look alike. Unlike themes, people pick fonts **by name** from their
  brand guidelines ("we use Open Sans"), so the names matter more than the
  differences.
- **File shapes differ:**
  - most families are one **variable** file (one file covering every weight,
    declared as a weight range);
  - Lato, Poppins, Barlow Condensed, IBM Plex Mono and Space Mono come as
    separate regular and bold files;
  - Archivo Black, Anton, Bebas Neue, Pacifico, Patrick Hand and Satisfy have
    **one weight only**.
- **Fonts without a bold:** the engine emits a new `--c-font-display-weight`
  set to the family's heaviest real weight (400 for the single-weight
  families), so headings use the real face, not a fake bold. The 8 heading
  CSS rules (A1 found the thank-you title as the 8th) read `var(--c-font-display-weight, <their current
  weight>)`, so nothing changes when the token is absent.
- Each stack ends with a fallback of the same kind (sans, serif, mono,
  cursive), so a failed download still looks close.

### A.2 The pairings (the first thing the picker shows)

| Pairing | Headings | Body |
|---|---|---|
| Device default | system | system (no download; today's `system`) |
| Modern | Inter | Inter |
| Geometric | Poppins | Inter |
| Startup | Plus Jakarta Sans | Plus Jakarta Sans |
| Friendly | Nunito | Nunito |
| Classic | Fraunces | Source Sans 3 |
| Editorial | Playfair Display | Lora |
| Bold | Oswald | Source Sans 3 |
| Poster | Bebas Neue | Inter |
| Tech | Space Grotesk | Inter |
| Code | JetBrains Mono | JetBrains Mono |
| Handwritten | Caveat | Nunito |

That's 12 pairings, covering every group. Their **saved keys** (A2) are
`system, modern, geometricSans, startup, friendly, classic, editorialSerif,
bold, poster, tech, code, handwritten`. `geometric` and `editorial` were
avoided because those are legacy `typography` values meaning the old
installed-font stacks; A3 must label the two apart (for example a form still
on legacy "Geometric · older option" next to the new "Geometric" pairing).
Labels can change freely; keys cannot.

**Customize** shows **Heading font** (all 46 + Device default + the org's
uploaded fonts) and **Body font** (the 33 body-safe families + Device default
+ uploaded fonts). Both are grouped by the 7 groups. An uploaded brand font can
now be used for headings only.

### A.3 How it works

1. **Static resource `formFonts`** (zip, Public cache so guests can load it).
   It holds 51 woff2 files for the 46 families (five families have separate
   regular and bold files), each family's licence file, and a
   `fonts.json` listing family, group, files, weights, body-safe flag, size,
   licence and source.
2. **A build script, `scripts/fonts/build-font-bundle.mjs`**, run by a
   developer (never at runtime). It downloads the Latin woff2 files and the
   licence files from Google Fonts, then writes the resource and `fonts.json`.
   Variable families are requested as a weight range, so one file covers
   400–700. The script prints the size table above, so a re-run shows any
   change.
3. **New `c/finalFontBundle`**: reads the family map. It imports
   `@salesforce/resourceUrl/formFonts`, so the address is correct in a
   subscriber org and on the public site (the same reason as
   `c/finalThemeAssets`). `font-display: swap` shows text at once in the
   fallback font, then swaps in the real one when it arrives.
   **Private family names.** Every bundled font is registered under an alias
   that no real font uses, `FormsBundled<Name>` (for example
   `FormsBundledRoboto`), never under its ordinary name. Why:
   - today's `system` stack lists `Roboto` as a fallback (and `Segoe UI`,
     `Helvetica`, `Georgia`… appear in the other stacks), so a face registered
     as plain "Roboto" would quietly replace that fallback for every legacy
     form on the page;
   - a customer's uploaded `Form_Font__mdt` font could share a name with a
     bundled one.

   The stacks the engine writes use the alias first, then same-kind
   fallbacks: `'FormsBundledRoboto', -apple-system, 'Segoe UI', sans-serif`.
4. **Loader contract change.** `ensureFont` today builds `/resource/<name>`
   and declares only `normal` and `bold`. It gains an optional list of faces,
   `{ url, weight }`, where `url` is already resolved and `weight` is a single
   weight or a range (`'400 700'`, needed for variable files). The existing
   uploaded-font call shape (`resource`, `regularPath`, `boldPath`) keeps
   working unchanged, with a test.
5. **Engine:** new pairing keys, the new `fonts` setting (§A.3b), the weight
   token, and stacks with same-kind fallbacks.
6. **Font manifest at publish.** `resolveSpecForPublish` adds
   `spec.resolved.fonts`, every face the two resolved stacks need:
   - bundled fonts by **key** (turned into this org's address at paint time,
     so namespace-safe);
   - uploaded fonts with `resource`, paths and weights.

   This is needed because a published form never sees the theme recipe.
   **Fonts load only from explicit identities:** manifest entries in a
   published snapshot, or the resolved font references in a draft. The
   viewer never guesses a bundled font from a family name in the tokens.
   Snapshots from before the manifest keep today's behaviour exactly (the
   form's `overrides.customFont`). They cannot name a bundled font, because
   bundled fonts did not exist when they were published.
7. **Painting.** Only the faces a form needs are downloaded, one
   `@font-face` rule per required face (a variable family is one face; a
   regular + bold family is two). An uploaded font set inside an org theme
   needs a republish to reach guests, because the old snapshot never held
   its file information.
8. **Studio.** The sample line loads only the picked fonts. Theme cards load
   a family only when the card is about to show.

### A.3b Which font wins (precedence, with legacy kept exactly)

The new pickers and the brand builder write **one new setting**,
`fonts: { pairing?, display?, body? }`, at the form level (overrides) or
the theme level (recipe). The old settings, `typography` and `customFont`,
are **legacy**.

`display` and `body` each hold a **font reference** that carries everything
needed to load it, so it never depends on a lookup that might be missing at
paint time:
- `{ source: 'bundled', key: 'roboto' }`
- `{ source: 'uploaded', key, family, fallback, resource, regularPath, boldPath }`
  (the `Form_Font__mdt` data, copied as `customFont` is today)
- `{ source: 'stack', key: 'geometric' }`, one of the 5 legacy installed-font
  stacks, so a legacy choice can be carried over unchanged

Two regimes:

**1 · Legacy regime: no `fonts` anywhere (every form and theme today).**
Today's code runs unchanged, byte for byte:
- a theme `customFont` still beats a form `typography`;
- an explicit form `customFont: null` still clears an inherited theme font.

**2 · New regime: `fonts` exists at either level.** Each side (headings,
body) takes the first of these that is set:

| Order | Level | Setting |
|---|---|---|
| 1 | Form | `fonts.display` / `fonts.body` (Customize) |
| 2 | Form | `fonts.pairing` |
| 3 | Form | legacy `customFont`, else legacy `typography` |
| 4 | Theme | `fonts.display` / `fonts.body` |
| 5 | Theme | `fonts.pairing` |
| 6 | Theme | legacy `customFont`, else legacy `typography` |
| 7 | Engine | `system` |

- **Form beats theme** in the new regime. That can only happen once a
  `fonts` setting exists, which no saved data has today, so nothing existing
  moves.
- **An explicit form `customFont: null`** suppresses an inherited theme
  `customFont` in both regimes, as today. In the new regime that is the
  *only* thing that hides it; the legacy merge also hid it behind `''` or a
  family-less object, and still does.
- **A `fonts` setting counts only when it resolves.** `fonts: {}`, an unknown
  pairing or a broken reference leave the legacy rules in charge, so a reset
  that leaves an empty object behind changes nothing (PR 398 review).
- **Display-only faces never set the body**, even when imported or generated
  data asks for it.
- **A pick in the new picker is the opt-in.** It writes form `fonts` and
  removes that form's legacy `typography` / `customFont` in the same edit, so
  a form level never holds both. This is a deliberate action by the person,
  shown at once in the preview.
- **A one-side edit keeps the other side.** If the form's own legacy settings
  were deciding the side the person did *not* touch, that side's effective
  font is copied into `fonts` (with its file information) **before** the
  legacy settings are removed. Examples:
  - The form uses uploaded Brand X for both sides through `customFont`, and
    the person picks Playfair Display for headings. Result:
    `fonts.display = bundled playfair`, `fonts.body = uploaded Brand X` (full
    reference). The body stays Brand X.
  - The form has `typography: 'geometric'`, and the person picks a body font
    only. Result: `fonts.display = stack geometric`, plus the new body.
  - If the untouched side came from the **theme** (the form had no font
    settings of its own), nothing is copied. That side keeps following the
    theme, including any later change to it.
- **Heading-only data** (a form level with only `fonts.display`, for example
  written by the brand builder at theme level) gets its body from the next
  rows down.
- **Reset fonts** (group or toolbar reset) removes all three form keys
  (`fonts`, `typography`, `customFont`), which is what reset does to the
  legacy keys today. The theme's fonts come back, and the picker shows
  **"From theme: <name>"**.
- **Compatibility test:** every legacy combination is resolved by today's
  engine into a fixture before A1, and must match after.
  - Theme: nothing, `typography`, `customFont`, or both.
  - Form: nothing, `typography`, `customFont`, `customFont: null`, or
    `typography` + `customFont: null`.
  - Then the new-regime table: every row against every lower row, plus
    reset.
  - **One-side edits, both directions:** heading-only and body-only edits,
    starting from a form `customFont`, a form `typography`, a form
    `customFont: null`, and theme-only fonts. The untouched side must render
    exactly as before the edit.

### A.4 Picker UI

- Design → Type → **Font pairing**: a native grouped `<select>` of the 12
  pairings, with a **sample line** under it in the picked fonts.
- A **Customize** link shows **Heading font** and **Body font**: native
  `<select>`s grouped by the 7 groups (`<optgroup>`). Picking a pairing again
  clears the custom split.
- The toolbar font dropdown (PR 392) lists the 12 pairings.
- The theme editor's "Font pairing" row gets the same control.

## 5 · Part B: "Start from my brand"

### B.1 The flow

One dialog with a live preview on the right; everything on the left is one
screen, not a wizard.

1. **Logo.** PNG, JPG, GIF or WebP, the same types `finalImageUploader` and
   `FinalAssetController` accept. **No SVG in v1**: both reject it, so colours
   could be extracted and then "use as logo" would fail. We suggest up to **5
   colours** from it (ignoring near-white, near-black and grey, ranked by how
   much of the logo they cover), or the person types a hex code. If nothing
   usable is found, it says so and offers the hex box. **"Also use as this
   form's logo"** uploads through the existing `uploadImage`.
2. **Style:**
   - **Clean**: white card, light brand-tinted page, brand buttons.
   - **Bold header**: header filled with the brand colour.
   - **Dark**: dark page, brand glow and buttons.
3. **Fonts.** The Part A pairing picker.
4. **Name** (default "<Org name> brand") and **Save**. This creates a
   `Theme_Definition__c` via `saveCustomTheme` and applies it to this form.
   It can be edited later in the existing theme editor.

### B.2 The generator: `c/finalBrandTheme`

`buildBrandTheme({ color, style, fonts })` is a pure function that returns an
ordinary theme recipe. It has no DOM and no Apex, so it is fully
unit-testable.

**Explicit inks.** `inkMode: 'contrast'` (PR 393) leaves mid-tones just under
4.5:1 (`#808080` gets 4.49). Pure black or pure white always reaches at least
4.58:1 on any colour (the worst case is a fill at about 18% luminance). So the
generator writes every ink explicitly: `#111827` / `#ffffff` when it passes,
otherwise `#000000` / `#ffffff`.

**Every surface, not just the card.** A colour that barely passes on the card
can fail inside a tinted section. So each colour is derived against **the
full set of surfaces it can appear on in the recipe the generator writes**:
- the card;
- every section look composited over the card: `plain`, `card` 4%, `boxed`
  7%, `outline`, `subtle` 3%;
- the field background;
- and, where the B1 audit finds accent drawn there, the page and the header.

The **minimum** contrast across that set must pass.

| Role | Recipe slot | Rule (all styles, Dark included) |
|---|---|---|
| **Brand fill** (submit button) | `submitBg` + `submitText` | Exactly the brand colour. Ink as above, at least 4.5:1. |
| **Accent as text and selected marks** (stepper labels, section titles, accordion headings, selected borders, progress) | `accent` + `onAccent` | The brand **hue**, darkened (light styles) or lightened (Dark) until it reaches **4.5:1 against every surface in the set**. Borders then clear 3:1 automatically. `onAccent` uses the explicit ink rule. |
| **Focus** | `fieldStates.focus` | The **painted** ring (focus colour at 55% opacity, composited) reaches **3:1** against every surface a focusable control sits on: field background for inputs, section and card for chips and the drop zone. |

- **Body text never takes the brand colour.** It stays neutral and reaches
  4.5:1 on every surface in the set.
- **B1 starts with the accent-use audit.** It lists every `var(--c-accent)`
  use (11 CSS files today), assigns each one a role, and records the surface
  it is painted on. That list **is** the surface set above. An unexpected use
  (for example accent behind normal text) is a stop-and-ask.
- **Clean:** page is white mixed with about 4% brand; card white.
- **Bold header:** header fill = brand; header text picked by contrast.
- **Dark:** near-black page tinted toward the brand hue, card a step lighter.
  Accent is lightened until it reaches **4.5:1 against every surface in the
  set** (the same rule as the table).
- **Later edits:** if the person changes section colours or other surfaces
  after generating, the guarantee is no longer the generator's. The Design
  panel's contrast badges still apply, and DEFERRED 41 covers an engine-level
  focus contrast pass.

**B1 outcome (built 2026-10-24).** The accent-use audit found 90 uses in 13 components and no stop-and-ask case: every text on an accent fill uses `--c-on-accent`. Roles:
- **Fill with ink:** selected chips and Yes/No, rank numbers, matrix dots, highlight badge and banner, active rail and step markers, pill tabs.
- **Accent as text:** slider value, open accordion heading, "Add another", done step number, image-tile check.
- **Marks:** borders, underline tab, progress, slider, section bar, dots, icons.
- **Light tints behind text:** the emoji chip at 12%, the thank-you check at 14%. Both are now in the text surface set.
- **Not respondent pages:** the theme and layout gallery cards (Studio previews).

The generator aims for 4.6:1 and 3.1:1 so browser rounding can't tip a pair under. After the PR 401 review:
- the surface set also has **sections drawn over the page** (One at a time, full-bleed);
- the Dark field stays the engine's see-through wash;
- **input borders reach 3:1** (WCAG 1.4.11);
- a button that blends into the card is an **advisory** row for B2 to act on;
- the test pins the audited surface list by hand.

Browser check, 9 runs including One at a time and Split hero: lowest painted text 5.32:1; focus rings on focused inputs 3.11–3.95:1. The only remaining platform gap is the single checkbox's own asterisk on dark (DEFERRED 43, which has hooks to try).

### B.3 Colour extraction: `c/finalBrandColors`

- **Glue:** draws the local file into an off-screen canvas (at most 128 px
  wide) and reads its pixels. It is the same-origin file the person just
  chose, so the canvas can be read.
- **Core:** `suggestColors(pixels)`, a pure function. It skips transparent,
  near-white, near-black and grey pixels, groups by hue, and returns up to 5
  colours by coverage. Unit tests use fixed pixel arrays.

### B.4 An optional second brand colour (follow-up PR B3, after B2)

Added 2026-10-24 at the owner's request. **Plan only; no code until the owner
approves.**

**Why two, and not more.** This follows common practice:
- **60-30-10:** about 60% neutral, 30% secondary, 10% accent for the main
  action.
- **Material Design:** primary, secondary and tertiary roles, all generated
  from one or two seed colours.
- **Google Forms:** one primary colour, with the accents derived from it.

The fine-grained, per-element control Typeform offers already exists in our
Advanced design colour settings, so the brand step stays quick. A third
brand colour has nowhere meaningful to go.

**The two roles.** Each one maps onto the colour roles the B1 audit found:

| Colour | Used for | Recipe slots | Rule |
|---|---|---|---|
| **Main** (required) | Submit button; the header in Bold header; the page tint (Clean, Bold header) and the Dark page's hue | `submitBg`, `submitText`, `headerBg`, `headerText`, `pageBg` | Button and header exactly the Main colour, explicit inks (as B1) |
| **Second** (optional) | Selected answers, progress bars, step numbers, accordion headings, slider value, highlight banner, selected borders | `accent`, `onAccent` | The Second colour's hue, moved until it reads as text (4.6:1) on every surface (as B1 does for the accent today) |
| (none chosen) | — | — | The accent is derived from Main, **exactly as today** |

- **Focus outline (my default):** follows the **Second** colour, derived as
  today (the painted 55% ring reaches 3:1). The ring then matches the
  selected states it sits next to.
- **Body text and surfaces** stay neutral, as now.

**Compatibility.** `buildBrandTheme({ color, style, fonts })` without a
second colour must return **exactly** what it returns today (a fixture test
pins this). Existing saved brand themes are untouched. The recipe records
`brand: { color, secondColor, style }`.

**The dialog.**
- **Logo swatches:**
  - the first tap makes a swatch **Main** and a second tap on another makes
    it **Second**; each chosen swatch shows a small text label ("Main" /
    "Second"), not colour alone;
  - tapping a chosen swatch again unpicks it, and if Main is unpicked,
    Second becomes Main;
  - when a logo loads, only Main is auto-picked (the biggest colour). A hint
    says "Tap another colour to add it as your second colour". **My
    default: Second is never auto-picked,** because it is optional and
    guessing it would add colour nobody chose.
- **Colour fields:** "Main colour" and "Second colour (optional)", each with
  a picker and a hex field (the same typing rules as B2), plus "Clear" on the
  second and a **Swap** link when both are set.
- **Style cards and preview** show both colours.
- **Accessibility:** the swatches stay `aria-pressed` buttons, with the
  label giving the role ("#e11d48, main colour").

**Warnings.**
- The existing "button may not stand out" advisory stays on Main.
- **No colour-clash judgement:** whether red + green looks good is taste.
  The preview shows it, and readability is what we check.

**Tests.**
- **Generator matrix:** 51 Main colours × a 12-colour Second set × 3 styles.
  Every text pair 4.5:1 and every mark 3:1 on every surface. The button is
  exactly Main; the accent comes from Second's hue.
- **No-second fixture:** byte-identical to today's output.
- **Dialog:**
  - tap order and unpick/promote;
  - Swap and Clear;
  - a logo auto-picks only Main;
  - the save payload carries both colours.
- **Real Studio (with a two-colour logo):** tap red then navy and check the
  preview: Submit red; selected answers, progress and step numbers navy.

**Size:** small to medium, one PR (B3), reviewer gate before merge.

## 6 · Delivery: 6 PRs, each with the reviewer gate before merge

| PR | Contents | Size |
|---|---|---|
| **A1 engine** | Legacy fixture captured first. Loader contract (resolved URLs, weight ranges), `fonts` setting with the two regimes, weight token + the 8 heading rules, publish-time font manifest, viewer loading. Proven with 2 test fonts; no picker change. | medium |
| **A2 bundle** | Build script, `formFonts` (46 fonts + licences + `fonts.json`), `c/finalFontBundle`, the 12 pairings. | medium |
| **A3 picker** | Pairings + sample line, Customize with grouped Heading/Body lists, "From theme" state and reset, toolbar and theme editor. | medium |
| **B1 generator** | Accent-use audit, `c/finalBrandTheme` with explicit inks, the three roles and the every-surface rule, contrast test matrix. No UI. | medium |
| **B2 builder** | Brand dialog, `c/finalBrandColors`, save as org theme, theme-picker card. | largest |
| **B3 second colour** | §B.4: optional Second colour (accent role), tap-two swatches, Swap/Clear, generator + matrix + no-second fixture. | small–medium |

A1 and B1 can run in parallel. A2 needs A1; A3 needs A2; B2 needs A3; B3 needs B2.

## 7 · Tests

- **Nothing existing moves:**
  - all 32 themes and the 5 old font keys resolve as in the pre-A1 fixture;
  - every legacy theme × form font combination does too, including
    `customFont: null` (§A.3b).
- **Fonts:** each pairing gives the right stacks; the new-regime table holds;
  the weight token appears only for single-weight display fonts; the loader
  declares weight ranges for variable files and adds one rule per **required
  face**; addresses come from the resource import; every bundled face is
  registered under its `FormsBundled<Name>` alias and never under a plain
  family name; no font loads from a family name in the tokens alone.
- **Bundle:** `fonts.json` matches the files in the resource; every family
  has its licence file; the body list excludes the 13 headings-only families.
- **Generator:** about 50 brand colours (including yellow, lime, white-ish,
  black-ish, navy, pure grey and the mid-tone band `#707070`–`#8a8a8a`) × 3
  styles. Every text pair reaches 4.5:1 and every mark 3:1 against **every
  surface in the set**, computed on composited colours.
- **Font manifest:** publishing an org theme that uses two uploaded fonts
  writes both into `resolved.fonts`, and the guest viewer registers both with
  no Apex call. Old snapshots still load the form's `customFont`.
- **Colour suggestions:** one colour, two colours, mostly white, black-only,
  transparent.
- **Real browser, all three hosts** (Studio preview, Lightning page, public
  guest site; the site is republished first):
  - **Fonts.** `document.fonts.check()` is **not** proof: it returns true
    when no registered face matches at all. For each family in use:
    1. a `FontFace` for its alias exists in `document.fonts`;
    2. for **each weight the family really provides** (from `fonts.json`:
       400 and 700, or 400 only for the six single-weight families),
       `await document.fonts.load('<weight> 16px "<Alias>"')` returns a face
       with `status === 'loaded'` **whose declared `weight` covers that
       weight**. A loaded face returned for a 700 request does not prove a
       real bold exists; the browser may hand back the regular face and
       thicken it;
    3. the title and a label have the expected computed `font-family`;
    4. screenshots.
  - **Isolation.** One page holds a legacy System form and a new
    Roboto-based form. The legacy form's computed font and its rendered text
    width are identical with and without the new form, and `document.fonts`
    has no face named plain `Roboto`.
  - **Brand contrast.** For each style × 3 sample colours, render a form
    using every section look and the layouts where accent appears (stepper,
    accordion, tabs, rail). For each accent-text and focus element, read its
    computed colour and walk up to the first painted background, compositing
    any see-through layers. Assert 4.5:1 for text and 3:1 for focus.

## 8 · Risks and how I'll check them early

- **Lightning Web Security vs `document.head`.** The loader writes a style tag
  into the page head. It works on the public site; whether it works inside
  Lightning pages is the **first thing A1 checks**.
- **Package size:** the 1.5 MB resource is well under the 5 MB limit for one
  static resource. A form downloads only one or two fonts.
- **Logos that suggest nothing useful:** the hex box is always there.
- **AppExchange Security Review:** no runtime calls outside Salesforce, every
  licence file included, and the resource stays Public. `formFonts` carries a
  generated `THIRD-PARTY-NOTICES.txt` (copyright + licence + source per
  family). Eleven OFL families declare Reserved Font Names (Comfortaa,
  Dancing Script, IBM Plex Mono, Lato, Libre Baskerville, Lora, Merriweather,
  Playfair Display, Quicksand, Source Code Pro, Source Sans 3): we ship
  Google's Latin subsets unmodified under their original names, as Google
  Fonts itself does. Worth one line in the review notes.
- **Latin only.** Bundled files cover the Latin subset. Letters outside it
  (ř, ł, ş, Vietnamese…) typed by a respondent fall back to the system font
  letter by letter. Adding latin-ext for the 33 body-safe families is about
  +30–50% per family; owner's call, otherwise say so in the A3 picker help.

## 9 · Not in this plan

- Google Fonts or any outside font service at runtime.
- Fonts per element (for example one question in a different font).
- Changing the fonts of the 32 built-in themes. Worth doing **with** the
  family grouping, so variants in a family can differ by font as well as
  colour, but it changes existing forms, so it needs its own decision.
- A third brand colour or a full "brand kit" (logos, fonts and colours
  managed as one org asset). Two colours are in §B.4.
- A custom font picker that draws every option in its own font (M4 keeps it
  native).

## 10 · Reviews, each point checked on `origin/main`

**Review 1 (v1 → v2).** The reviewer's checkout predated PRs 393–396, but the
substance of all six points held:

| # | Point | Verdict | Change |
|---|---|---|---|
| 1 | Published forms need font asset data, not just names | **Real.** The viewer skips the theme recipe for published specs. | §A.3 step 6, manifest |
| 2 | Contrast guarantee needs more scope | **Premise stale** (`inkMode` is on `main`), **substance real**: `#808080` gets 4.49 and accent is used as text and borders. | §B.2 |
| 3 | Loader contract | **Real.** It builds `/resource/<name>` and declares only normal and bold. | §A.3 step 4 |
| 4 | SVG | **Real.** Uploader and Apex reject SVG. | §B.1 |
| 5 | Font precedence and reset | **Real.** | §A.3b |
| 6 | `document.fonts.check()` | **Real.** | §7 |

**Review 2 (v2 → v3) plus the owner's font list.**

| # | Point | Verdict | Change |
|---|---|---|---|
| 7 | v2 precedence changes existing saved combinations | **Real, reproduced on `main`:** theme Brand X + form `typography: 'mono'` renders Brand X today; v2 would have rendered mono. | §A.3b: legacy regime kept byte for byte; new rules apply only once a `fonts` setting exists (opt-in on a new pick); legacy combination fixture |
| 8 | Contrast against the card only; sections can tint | **Real:** section looks paint up to 7% text colour over the card, and fields have their own background. | §B.2: derived against every surface in the set; browser check walks to the painted background |
| 9 | Dark rule said 3:1 while the table said 4.5:1 | **Real contradiction.** | §B.2: 4.5:1 for accent text on every style |
| 10 | Owner's 46 fonts: 45 OFL 1.1, Satisfy Apache 2.0 | **Confirmed** against Google Fonts' licence folders. Sizes measured: 1.5 MB total, 8–95 KB each. | §A.1, M5 (headings-only list), single-weight token, build script, PR split |

**Review 3 (v3 → v4).**

| # | Point | Verdict | Change |
|---|---|---|---|
| 11 | Bundled fonts under ordinary names can change legacy forms | **Real:** the `system` stack lists `Roboto` as a fallback, and v3 loaded fonts recognised by name in old tokens. | §A.3 step 3: private `FormsBundled<Name>` aliases; step 6: fonts load only from explicit identities, no name-guessing (old snapshots can't name a bundled font anyway); §7 isolation test |
| 12 | A heading-only edit could drop a form-level body font | **Real:** v3 removed `customFont` on any new pick, so a form-level Brand X body fell through to the theme. | §A.3b: font references carry file info; a one-side edit copies the untouched side's form-level font first; tests in both directions |
| 13 | Small corrections | **Real:** 7 groups, not 8; 51 files for 46 families; one rule per required face; browser checks per real weight. | §3, §A.3, §A.4, §7 |
