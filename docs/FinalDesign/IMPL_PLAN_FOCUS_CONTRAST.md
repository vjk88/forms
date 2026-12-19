# IMPL PLAN: focus outlines you can actually see (DEFERRED 41), v5

Status: **v5, draft for owner approval. No code until approved.** Written 2026-10-25 against `main` 4c32fe9.

v1's engine change is parked, uncommitted, on branch `feat/focus-contrast`. It will be reworked to this plan; nothing from it ships as is.

**How v3 was written.** v1 and v2 were planned from the engine outward ("change the token, the colours are fixed"), and the reviews kept finding readers I hadn't traced. v3 started from §1: every place a focus token is **written** and every place one is **read**, checked in code. Every standards claim was checked against its W3C source. §9 maps each review point to where it is handled.

**What changed in v4** (the v3 review):
- underline fields get their own two-colour fallback (§4, §7);
- the sampled photo and glow measurements are replaced by a **guaranteed** black-to-white bound, which removes the offline measuring script (§5);
- 2.4.11 gets an obstruction test with sticky headers and footers, separate from the clipping check (§11).

**What changed in v5** (the v4 review):
- **Layer order:** the glow and texture layers (`.fx`) paint **above** the page's fade and dark overlays, so those overlays narrow the range only for layers underneath them (§5).
- **Obstruction test:** it judges the **topmost** element, walking down through each shadow root, and a deliberately covered control proves the test can fail. The overlay is the Autofill-pending one (§11).
- **Forms with no theme** are included through a small engine helper, **not** the page frame's CSS defaults (§6b explains why the defaults would break the old-forms gate).
- **Lookup spinner and active row** stay on the original colour through `--c-focus-base` (§1, §3).

## 0. Target and scope

| Criterion | Level | Plan |
|---|---|---|
| 2.4.7 Focus Visible | AA | **met**, including Windows High Contrast (Part A) |
| 1.4.11 Non-text Contrast | AA | **met on every background the engine can compute or bound** (§5). Elsewhere a fallback, **verified in the browser**, not assumed |
| 2.4.11 Focus Not Obscured (Minimum) | AA | an **obstruction test** with sticky headers and footers in place, plus a separate ring-clipping check (§11) |
| 2.4.13 Focus Appearance | **AAA** | **not targeted.** The underline field style (a 2px bottom line) fails its area rule and is kept as designed |

**Out of scope:**
- **Already-published versions keep their frozen tokens** (owner, 2026-10-25). They must **not get worse**, though: shared CSS changes are gated on the new tokens (§3).
- **Legacy `shell*` / `form*` components and `formThemes.js`** read and write `--c-focus-ring`, but they aren't the live stack.
- **Studio-only screens.**

## 1. The trace: who writes and who reads the focus tokens

**Writers**

| Where | What | Sees the fix? |
|---|---|---|
| `finalThemeEngine.resolveTokens` | `--c-field-focus` (= `fs.focus` or accent), `--c-focus-ring` (55% glow), `--c-input-shadow-focus` (per field style: outline and filled = glow, underline = inset 2px line) | yes; this is where the fix goes |
| Published `resolved.tokens` ([finalFormViewer.js:756](force-app/main/default/lwc/finalFormViewer/finalFormViewer.js)) | the same tokens, frozen at publish | **no**, until republished (out of scope) |
| `finalPageFrame` ([finalPageFrame.js:178](force-app/main/default/lwc/finalPageFrame/finalPageFrame.js)) | sets the token bag on the frame host; every component below inherits it | is the carrier |
| `finalSectionRenderer` ([:80](force-app/main/default/lwc/finalSectionRenderer/finalSectionRenderer.js)) | paints a section's own `surface.bg` inline; **no focus tokens today** | new local treatment (§6) |

**Readers (live `final*` stack)**

| Reader | Token | Draws |
|---|---|---|
| Text input and textarea SLDS hooks ([finalElementRenderer.css:32-38](force-app/main/default/lwc/finalElementRenderer/finalElementRenderer.css)), lookup input ([finalLookup.css:54](force-app/main/default/lwc/finalLookup/finalLookup.css)) | `--c-input-shadow-focus`, **then** `--c-focus-ring` | a shadow |
| 18 rules (§2 table) | `--c-focus-ring` after `outline: none` | a shadow only |
| File frame (two rules), file remove, slider thumb (two rules), section fold | `--c-field-focus` | `outline: 2px solid` |
| Lookup spinner ([finalLookup.css:75](force-app/main/default/lwc/finalLookup/finalLookup.css)), lookup active row ([:125](force-app/main/default/lwc/finalLookup/finalLookup.css)) | `--c-field-focus` today | a colour, not focus. **Would change** with the adjusted colour, so both move to `var(--c-focus-base, var(--c-field-focus, <current literal fallback>))` and keep the original colour (§3) |
| `finalPageFrame` `:host` defaults ([finalPageFrame.css:22-56](force-app/main/default/lwc/finalPageFrame/finalPageFrame.css)) | what a form with **no theme** gets: `--c-field-focus: #4b5563`, `--c-focus-ring: 0 0 0 3px rgba(75, 85, 99, 0.28)` (about 1.56:1 on white) | the unthemed look. Fixed via §6b, **not** by editing these defaults |
| `finalBrandTheme.brandContrastReport` ([:397](force-app/main/default/lwc/finalBrandTheme/finalBrandTheme.js)) | `--c-field-focus`, modelled as the 55% glow (`FOCUS_ALPHA`) | a contrast report row |
| Theme and layout gallery cards | the whole token bag | mock previews; no focusable controls |

## 2. Part A: Windows High Contrast (its own PR; applies to old and new forms)

**Fix.** In each of the 18 rules below, replace `outline: none` with `outline: 2px solid transparent`, the pattern already in [finalLookup.css:53](force-app/main/default/lwc/finalLookup/finalLookup.css).

- **Normally:** invisible, so no visual change, old forms included.
- **In High Contrast:** shadows are dropped, and the browser repaints the outline in a system colour, so it appears.

| File | Rules |
|---|---|
| finalAfterSubmit.css | `.continue` |
| finalElementRenderer.css | `.scale-chip` / `.scale-icon`, `.yn-btn` / `.ic-tile`, `.rank-btn`, `.mx-dot` (two rules), `.choice-other` |
| finalNavAccordion.css | `.trigger` |
| finalNavOneAtATime.css | `.back-link`, `.primary-btn` |
| finalNavRail.css | `.drawer-toggle`, `.rail-link` |
| finalNavSplitHero.css | `.back-link`, `.advance-btn` |
| finalNavStepper.css | `.step-btn` |
| finalNavTabs.css | `.tab` |
| finalSubmitBar.css | `.btn`, `.back-link` |

**Probe, don't assume:**
- **The slider** sets `outline: none` and outlines its thumb.
- **SLDS text inputs** have only a shadow hook. If High Contrast shows nothing on them, that's reported with a screenshot as a platform limit, not papered over.

**Tests:**
- **Static check:** extend `focusRingUsage.test.js` so that no `:focus` / `:focus-visible` rule in a respondent `final*` stylesheet pairs `outline: none` with a shadow-only ring.
- **Browser:** emulate forced colours (`emulateMedia({ forcedColors: 'active' })`) and tab through every control type. Check each has a visible outline on the Studio preview, the public site and Lightning.

## 3. Part B, the gate: new tokens, so old published forms don't change

Part B adds tokens that **only the new engine writes**. Shared CSS uses them with a fallback to today's value, so a frozen snapshot (which has none of them) renders exactly as now.

| New token | New engine writes | An old snapshot falls back to |
|---|---|---|
| `--c-focus-outline` | `transparent` | `var(--c-field-focus, var(--c-accent))`, today's solid outline |
| `--c-focus-shadow` | the two-colour ring (§4) | `none` (or today's own shadow, e.g. the slider thumb's drop shadow) |
| `--c-focus-partner` | the partner colour (§4) | not read without the others |
| `--c-focus-base` | the unadjusted focus colour (for §6, and the lookup spinner and active row) | absent: the section renderer does nothing, and the lookup falls back to `--c-field-focus` as today |
| `--c-input-focus-style` | `ring` or `underline` (for §6) | absent |

**Solid-outline controls** (file frame ×2, file remove, slider thumb ×2, section fold) become `outline: 2px solid var(--c-focus-outline, var(--c-field-focus, var(--c-accent)))` plus `box-shadow: var(--c-focus-shadow, <that rule's current shadow or none>)`:
- **Old snapshot:** the same solid outline as today.
- **New engine:** a transparent outline (High Contrast still works) plus the two-colour ring.
- **Slider thumb:** keeps its `0 1px 4px` drop shadow in the fallback, and in the new ring as an extra layer.

**The 18 shadow-ring rules and the input hooks** need no gate. They read `--c-focus-ring` / `--c-input-shadow-focus`, which an old snapshot keeps (today's glow) and the new engine rewrites.

**The gate tokens must never get a CSS default.** If `finalPageFrame`'s `:host` block (or any stylesheet) defined `--c-focus-outline`, `--c-focus-shadow`, `--c-focus-partner`, `--c-focus-base` or `--c-input-focus-style`, every old published themed form would inherit it, because its frozen token set lacks them, and the gate would silently switch on. A static test pins this: none of the five names appears as a declaration in any `final*` stylesheet.

**Test:** load a **real published version's** `resolved.tokens` from the dev org as a fixture. In the browser, its file frame, slider and section fold still draw today's solid outline, and its ring controls today's glow.

## 4. Part B, the indicator: two rings, judged as a whole

`--c-focus-ring` = `--c-focus-shadow` = `0 0 0 2px <partner>, 0 0 0 4px <focus>`.

- **Outer ring, the focus colour.** It touches the background around the control. It must reach **3:1 on every background where an indicator appears**, measured or bounded (§5).
  - The engine first moves it toward the text colour. If that isn't enough, it moves on toward `#111827` (light backgrounds) or white (dark ones), so the hue survives as long as it can.
  - If even those can't pass, the engine switches to the fallback (§7). It never returns a colour that fails.
  - A colour that already passes stays byte-identical (Nordic's navy).
- **Inner ring, the partner colour.** It is white or `#111827`, whichever contrasts more with the focus colour; across the 32 themes the weakest pair is 4.48:1 (Cosmic Vortex). It touches the control's own fill: the accent-filled Submit button, selected tiles, the field.
- **`--c-input-shadow-focus`:** the outline and filled field styles get the same two rings. The **underline** style keeps its shape:
  - **Themed:** `inset 0 -2px 0 0 <focus>`, in the adjusted colour. An underline field has no fill of its own by default (`pal.fieldBg || 'transparent'`), so the background it is judged against is whatever shows through: the card, the section, or the page.
  - **Fallback:** a **two-colour underline**, `inset 0 -2px 0 0 #111827, inset 0 -4px 0 0 #ffffff`. That paints a 2px dark line along the bottom with a 2px white line directly above it, so one of the two always reads, and the shape stays an underline.
  - That's AA, not AAA (§0).

**Passing check (applied to the whole indicator, in tests and in the browser):** for each background touching it (the control's fill inside, the surface outside), at least one of the two rings reaches 3:1 against it.

**Inner side, the button fill.** The Submit button can be a gradient (`--c-submit-bg-gradient`, [finalSubmitBar.css:93-95](force-app/main/default/lwc/finalSubmitBar/finalSubmitBar.css)). The engine checks the partner against both gradient stops. Because a gradient isn't bounded by its stops, the browser check samples the painted button.

## 5. Where indicators actually sit, and how each background is bounded

| Layout or place | The indicator's outer ring sits on | Background rule |
|---|---|---|
| Classic, Stepped, Tabs, Accordion, Rail, the Split Hero form pane, One at a time **without** the open page | the card (inside a section: the section's tint or its own background) | see the card rules below |
| Stepper header and tab bar ([finalNavStepper.css:32](force-app/main/default/lwc/finalNavStepper/finalNavStepper.css), [finalNavTabs.css:25](force-app/main/default/lwc/finalNavTabs/finalNavTabs.css)) | `--c-content-bg` | the same as the card |
| The active rail link ([finalNavRail.css:147](force-app/main/default/lwc/finalNavRail/finalNavRail.css)) | the section colour, or a 7% text tint | measured (tints are computable) |
| One at a time **open page** ([finalNavOneAtATime.css:56-58](force-app/main/default/lwc/finalNavOneAtATime/finalNavOneAtATime.css): "sits straight on the page background") | **the page** | see the page rules below |
| The Split Hero hero pane | no focusable controls expected | **verify in the browser.** If any are found, they get the page rules with the header background |
| After-submit Continue | the card, possibly with `--c-content-bg-gradient` | the card rules; a card gradient means fallback |

**One rule for anything the engine can't see: assume it could be any colour from black to white.**

Unknown things include:
- a photo (the theme's or the form's own);
- the glow layers, with any custom colours, strength, blur or blend mode;
- a page gradient;
- the host's own background showing through a page fill under 100% opacity (Lightning, the public site and the Studio each paint their own).

A translucent layer painted over an unknown one can only land between "that layer over black" and "that layer over white". Compositing is a weighted average, and blur only averages within the range. So:
- the **range** of an indicator's background is that layer over pure black and over pure white;
- every translucent layer **known** to sit above all the unknown ones narrows it further, applied the same way to both ends;
- layers whose order or blending the engine can't compute count as unknown.

The focus colour must sit **entirely outside** the range (all darker, or all lighter) and reach 3:1 against its nearer end. Then it reaches 3:1 against **every** possible background, not just sampled ones. No photo or animation frame is measured and nothing is stored, so author changes to glow layers, photos and blur can't invalidate it. **Where the range is too wide for any colour, the fallback is used.**

**Card rules**
1. **Opaque card:** measured exactly, with each section look's tint over it, the theme's own section colour and opacity, and the field fills.
2. **Translucent card over an opaque, solid page fill** (nothing unknown underneath): composited and measured exactly.
3. **Translucent card over anything unknown** (photo, glow layers, gradient, a page fill under 100% opacity): the black-to-white range above.
4. **A card gradient** (`--c-content-bg-gradient`): the fallback.

**Page rules (open page)**
1. **Opaque, solid page fill:** measured exactly.
2. **A photo or a gradient, with the veil and scrim above them, and nothing above those:** the range is the veil (the page colour at the image-fade strength) and the scrim (black at its strength) applied over pure black and pure white.
   - **Paint order, checked in code:** the page's own background is one stack, scrim then veil then image then gradient ([finalPageFrame.css:102-103](force-app/main/default/lwc/finalPageFrame/finalPageFrame.css)). The glow and texture layers (`.fx`, [:175](force-app/main/default/lwc/finalPageFrame/finalPageFrame.css)) paint **above** that whole stack, and the card paints after `.fx` (:238).
   - **So with glow or texture layers present, the veil and scrim narrow nothing.** The range stays black to white until a known card or section fill sits on top, which means the fallback on the open page.
   - Usually too wide even without them, so usually the fallback.
3. **A page fill under 100% opacity:** the host shows through, so it's the range, usually the fallback.

Unlike v2, an opaque card does **not** make a photo irrelevant here, because these controls sit on the page.

**What this means for the catalog** (checked 2026-10-25, cards only):

| Theme | Card | Range | Result |
|---|---|---|---|
| Ocean Breeze | white at 72% | #b8b8b8 → #ffffff | can pass with a darker focus colour (best possible 10.6:1) |
| Desert Oasis | cream at 85% | #d7d5d2 → #fdfcf8 | can pass (14.3:1) |
| Sunset Dunes, Forest Mist, Silk Luxury | white at 78–85% | | can pass (12.4–14.9:1) |
| Cosmic Vortex, Carbon Matrix, Northern Lights | dark at 80–88% | | can pass with a lighter focus colour (10.8–12.6:1) |
| **Neon Nights** (gallery), Bioluminescent Split | white at **8%** | #141414 → #ffffff | **no colour can: fallback** |

**Visible consequence:** on Neon Nights the focus ring becomes black and white instead of neon. That is the honest result of an 8% glass card over animated glow layers. The other way to keep a neon ring is a design change to that theme (a more opaque card), which is out of scope.

## 6. A section's own background (local treatment)

A section's own `surface.bg` is painted inline by the section renderer, outside the engine.

- **Gate:** the renderer reads the inherited `--c-focus-base` and `--c-input-focus-style` from its host (`getComputedStyle`). If they're absent (an old snapshot), it does nothing.
- **Solid or translucent colour:** it calls the same pure function the engine uses (exported from `c/finalThemeEngine`) with the section background composited over **what the section sits on**: the card, or the page on the open page. When that underlying background is itself a range (§5), the section colour is applied over both ends, giving a narrower range. It then sets **all four** of `--c-field-focus`, `--c-focus-partner`, `--c-focus-ring` / `--c-focus-shadow` and **`--c-input-shadow-focus`** on the section element, so text inputs inside get the local treatment too.
- **Field style:** `--c-input-shadow-focus` follows `--c-input-focus-style`, so an underline form keeps the underline shape inside the section.
- **Why all four:** custom properties are inherited as computed values, so overriding only the colour would not change the ring tokens composed above the section.
- **Gradient, image or anything unparseable:** the fallback, set the same way.

## 6b. Forms with no theme

**Today:** `resolveTokens(null, null)` returns `{}` ([finalThemeEngine.js:865](force-app/main/default/lwc/finalThemeEngine/finalThemeEngine.js)), so the page frame's `:host` defaults paint the form. Their ring is about 1.56:1 on white.

**Why not just fix the defaults in CSS.** The new gate tokens (§3) can't get CSS defaults. Changing only the default `--c-focus-ring` would fix the ring controls on unthemed forms, but not the gated outline controls. Worse, it would change already-published unthemed forms through shared CSS. That would only make them better, but it still breaks the rule that frozen forms don't change.

**Fix:**
- A new pure export, `neutralFocusTokens()`, in `c/finalThemeEngine`. It returns the full new focus token set (`--c-field-focus`, `--c-focus-partner`, `--c-focus-ring`, `--c-focus-shadow`, `--c-focus-outline`, `--c-focus-base`, `--c-input-shadow-focus`, `--c-input-focus-style`), computed by the same §4 function against the page frame's neutral colours: page `#f4f7f5`, card and field `#ffffff`, base `#4b5563`. `#4b5563` already passes (7.0:1 on the page, 7.56:1 on white), so it stays as it is, with a white partner.
- It is merged in only when the engine's result is the empty `{}` (no theme **and** no overrides; with overrides the engine already resolves defaults, focus tokens included). That happens at the **two** places a token bag is made: the viewer's draft path ([finalFormViewer.js:756-757](force-app/main/default/lwc/finalFormViewer/finalFormViewer.js)) and `resolveSpecForPublish` ([finalThemeCatalog.js:1223](force-app/main/default/lwc/finalThemeCatalog/finalThemeCatalog.js)).
- **`resolveTokens(null, null)` keeps returning `{}`.** Its documented contract (engine header, line 11) and its other callers (Design panel, theme and layout cards, brand report) are unchanged.

**Result:**
- new and draft unthemed forms get the fixed indicator, and newly published ones freeze it;
- already-published unthemed forms (frozen `{}`) keep today's look, consistent with §0;
- a form with no theme but with section backgrounds of its own gets §6 too, because `--c-focus-base` and `--c-input-focus-style` are now present.

## 7. The fallback, described honestly

**Ring:** an inner white ring and an outer `#111827` ring, which are 17.7:1 apart.
**Underline fields:** the two-colour underline from §4, a 2px `#111827` line with a 2px white line above it.

**What W3C C40 actually guarantees:**
- **The guarantee:** with two colours at least 9:1 apart, one of them reaches 3:1, but **only when the whole indicator sits outside the control, over one solid background colour.**
- **Its limit:** over photos, gradients, or where the indicator overlaps another control, it has to be **checked pixel by pixel.**

So the fallback is a robust default, not automatic proof. Every place it's used on a non-solid background is in the browser check list (§8).

**When it's used:**
1. No single focus colour can pass every measured background. Example: white, black and `#777777` together (the best grey reaches 2.16:1). The engine never quietly returns a failing colour.
2. Wherever a black-to-white range (§5) is too wide for any colour: Neon Nights, Bioluminescent Split, most open-page photo or glow forms, and page fills under 100% opacity.
3. Card gradients (card rule 4), and §6 gradient or image section backgrounds.

## 8. Other readers to update

**`brandContrastReport`.** Its focus row models the 55% glow; it will judge the §4 indicator instead.
- **The generator** (`buildBrandTheme`) is **unchanged** (V5), and the B3 fixture stays byte-identical.
- **Brand focus colours** were chosen to pass at 55%, so they pass at full strength too. The report row just stops describing a glow that no longer exists.

## 9. Review points: where each one is handled

| Round | Point | Where |
|---|---|---|
| v1 | Published forms frozen | §0: out of scope (owner), but they must not regress (§3) |
| v1 | High Contrast drops shadows | §2 (Part A) |
| v1 | One colour can't pass everywhere | §4 check on the whole indicator, §7 fallback |
| v1 | Missed surfaces (section `surface.bg`, opacity, gradients, photos, page) | §5, §6 |
| v1 | AA vs AAA | §0 |
| v2 | Section override must set `--c-input-shadow-focus`, keep underline | §6 |
| v2 | Old published versions lose solid outlines | §3 gate and fallback tokens, plus a real-snapshot test |
| v2 | C40 "any background" too broad | §7 |
| v2 | Mesh and open-page bounds | §5 (complete composited background, layout-aware) |
| v3 trace | Submit and card gradients; brand report models the glow | §4, §5, §8 |
| v3 | Underline fallback was a single colour | §4, §7: a two-colour inset underline |
| v3 | Sampled extremes aren't bounds; custom glow layers and blur break stored values | §5: the black-to-white range, nothing sampled or stored |
| v3 | 2.4.11 needs an obstruction check, not just clipping | §0, §11 |
| v4 | Veil and scrim applied above the glow layers (wrong paint order) | §5 page rule 2 |
| v4 | `elementsFromPoint` finds covered controls; wrong overlay trigger | §11: topmost hit through shadow roots, negative control, Autofill-pending |
| v4 | Unthemed forms not covered | §6b (and the gate-default trap it would cause, §3) |
| v4 | Lookup spinner and active row would change colour | §1, §3: kept on `--c-focus-base` |

## 10. Owner decisions (defaults marked)

| # | Decision | Default |
|---|---|---|
| V1 | Ring colour: themed focus colour plus partner, with the fallback where it can't be guaranteed; **or** black-and-white everywhere | **Themed, with fallback** |
| V2 | A section's own background: local recompute (§6), or always the fallback inside such sections | **Local recompute** |
| V3 | An author's own focus colour is adjusted too | **Yes** |
| V4 | Hidden-theme snapshot | The changed focus tokens and the new ones (§3) may differ; **every other token is pinned**, and a test proves it |
| V5 | Brand generator | **Unchanged**; only its report row (§8) |
| V6 | Delivery | **Two PRs:** A (§2), then B (§3–§8) |

## 11. Tests (Part B)

- **Matrix:** every theme × accent preset × field style × section look × layout placement (§5). On every measured background the §4 check passes, or the engine has switched to the fallback (never a silent failing colour).
- **Unchanged colours:** a focus colour that already passes is byte-identical.
- **Impossible case:** white, black and `#777777` give the fallback.
- **Ranges (§5):**
  - each translucent-card theme's range and result match the §5 table;
  - Neon Nights and Bioluminescent Split give the fallback;
  - a form with custom glow colours, blur or blend, or its own photo, gets the same range (nothing depends on the image);
  - a focus colour inside a range is rejected even when it passes both ends.
- **Gate:** a real published snapshot renders today's outlines and glow (§3). A new resolve renders the new ring with a transparent outline.
- **Section:** a solid section background sets all four tokens; an underline form keeps the underline inside it; a gradient section background gets the fallback (the two-colour underline for underline forms); an old snapshot leaves sections untouched.
- **No theme (§6b):**
  - `neutralFocusTokens()` passes the §4 check on the neutral page, card and field;
  - the viewer's draft path and `resolveSpecForPublish` include it when there's no theme;
  - `resolveTokens(null, null)` still returns `{}`;
  - a frozen `{}` snapshot renders today's look.
- **Gate defaults:** a static test proves none of the five gate tokens is declared in any `final*` stylesheet (§3).
- **Lookup:** the spinner and active row keep the unadjusted colour on a theme whose focus colour is adjusted (Ocean Breeze), and today's colour on an old snapshot.
- **Snapshot (V4)** and **brand fixture (V5).**
- **Browser, three hosts** (the Studio preview, the public site after a site publish, Lightning):
  - tab to a text input, a choice tile, a scale chip, Submit (solid and gradient), a nav button, the slider, the file frame and the section fold;
  - on Ocean Breeze, Desert Oasis, Neon Nights, Nordic, Dracula and Neo-Brutalism;
  - plus an open-page form on a photo theme, a form with a solid section background, one with a gradient section background, and one with an uploaded page photo;
  - **underline forms:** themed and fallback, including the fallback on a gradient section;
  - **pixel check:** sample the indicator **as actually painted** (ring or underline) and the pixels just outside and just inside it, and require the §4 check on every sample.
- **Obstruction (2.4.11), as its own test:**
  - with keyboard only, Tab through a long form in every layout with a sticky nav bar: Stepper, Tabs, Rail and Split Hero all use `position: var(--c-nav-sticky, sticky)`. The page frame sets it to `static` inside Lightning embeds, so the bars stick on the Studio preview and the public site but not in Lightning, and all three hosts are still run. Test at phone and desktop widths;
  - after each Tab, sample a grid of points across the focused control's box and take the **topmost** element at each point:
    - `document.elementFromPoint` stops at the outermost component in shadow DOM (the same trap as "`document.*` does not pierce", reference-browser-testing), so the check walks down: `el.shadowRoot.elementFromPoint` at the same point, repeatedly, until there is no deeper shadow root;
    - `elementsFromPoint` is **not** used as the pass test, because it also lists elements **underneath** a covering bar ([CSSOM View](https://www.w3.org/TR/cssom-view/#dom-document-elementsfrompoint));
    - **pass** = at least one sample's topmost element is the focused control or inside it, so it is never **entirely** hidden by a sticky header, footer or overlay;
  - **negative control:** a test page with a control deliberately covered by a fixed bar must **fail** the check, proving it can catch obstruction;
  - **overlays:** an open lookup list, and the viewer's busy overlay, which shows while **Autofill is pending** (`isAutofillPending`, [finalFormViewer.html:61-64](force-app/main/default/lwc/finalFormViewer/finalFormViewer.html)). The test triggers that state with a form that has an Autofill rule;
  - if it fails, the fix is `scroll-padding` and `scroll-margin` sized to the sticky bars, decided then.
- **Ring clipping, separately:** every control type at phone and desktop width; the 4px ring is not cut off by a parent with `overflow: hidden`.

## 12. Size

- **PR A:** small. 18 CSS rules, one static test and a forced-colours pass.
- **PR B:** medium to large. Engine work and new tokens, the gate in about 6 rules, the section renderer, the report row, the matrix, pixel and obstruction tests, and the three-host check. The offline measuring script and its data from v3 are gone.
