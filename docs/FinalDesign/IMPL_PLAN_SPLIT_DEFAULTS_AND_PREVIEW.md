# IMPL PLAN — Split defaults + previews that show what you'll get (v1)

Status: PLAN ONLY, no code. Rulings recorded in §4; waiting on approval to start PR A.
Owner asks (2026-10-25):
- new Split forms, and switching a form to Split in Studio, start **Wide with full-bleed off**, matching the picker preview;
- existing forms are left alone;
- the theme and layout previews follow the form's real full-bleed and width settings: the Studio picker reads the form, and the new-form gallery reads the new defaults.

## 1. Why the preview and the form disagree today (traced)

| What | Where | What it does |
|---|---|---|
| Theme preview | `finalThemeCard` | A hand-drawn CSS mini form. Its only inputs are `layout` + `paneFlow`. The Split mock (`.tc-split`) is always a carded split that fills the thumbnail, which reads as "Wide, full-bleed off". |
| Layout preview | `finalLayoutCard` | Same idea, its own mock (`.lt-split`), also carded and full-width. |
| Real full-bleed | `finalDesignRegistry` `layout.options.fullBleed`, `fallback: true`; viewer `options.fullBleed !== false` | Unset = **ON**. Split hero and One at a time are the two bleed-capable layouts. |
| Real width, new form | `FinalFormCreateController.buildSpec` (and `freeformSpec`) | Always writes `maxWidth: 'medium'`. On a full-bleed Split, that's the 560px floating card (`BLEED_MAX_WIDTHS.medium` in `finalPageFrame`). |
| Real width, new-form live preview (step 3) | `finalSampleSpec.buildSampleSpec` | Writes **no** maxWidth, so it shows the layout default. That differs from what Apex then creates (medium), so the step-3 preview is slightly wrong too. |
| Studio layout switch | `finalDesignPanel._switchLayout` | Rebuilds options; keeps `fullBleed` only on a Split→Split variant switch; carries `maxWidth` over from the old layout. |

Both mocks and the full-bleed default landed on 2026-07-05 (commits 35f156d and 88da80d), and the mocks were never taught about full-bleed or width. The preview isn't broken; it's ignorant. It draws one fixed picture per layout name.

## 2. New defaults (new forms and switches only)

- **Create a Split form** (both "Split Hero" and "Split Hero · Conversational"):
  - Apex `buildSpec` writes `options.fullBleed = false` and `maxWidth = 'wide'`.
  - `freeformSpec` does the same when its layout is Split.
  - Surveys are always One at a time, so they're untouched.
- **New-form live preview:** `buildSampleSpec` writes exactly what Apex writes for every layout, including `maxWidth: 'medium'` for the others, so step 3 equals the created form. A contract table is pinned by BOTH a jest test and an Apex test, so the two can't drift.
- **Switch to Split in Studio** (from any other layout): `fullBleed = false`, `maxWidth = 'wide'`.
- **Split ↔ Conversational switch:** keeps the form's own full-bleed and width, as today.
- **Existing forms:** no data change. The `fullBleed` fallback stays `true`, so every saved and published form looks exactly as it does now.

Real width this gives: a carded Split at Wide = `MAX_WIDTHS.wide` = 1040px.

## 3. Previews that follow the settings

**Inputs:** `finalThemeCard` and `finalLayoutCard` get two new `@api` props, `fullBleed` (true/false) and `maxWidth` ('' | narrow | medium | wide | full). `finalThemeGallery` and `finalGalleryPicker` pass them through.

**Where the values come from:**
- **Studio "Change…" picker:**
  - The form's own layout: its saved `layout.options.fullBleed` and `layout.maxWidth`.
  - Any other "Preview in" layout: exactly what a switch to that layout would produce. One shared helper, `layoutAfterSwitch(spec, type, paneFlow)`, is used by BOTH `_switchLayout` and the picker, so "what the preview shows" and "what clicking gives you" can't drift.
- **New-form gallery:** the §2 defaults table, the same one Apex and `buildSampleSpec` use.

**What the mock draws:**
- **Full-bleed on** (Split, One at a time): no page border. On Split, the photo/brand pane and the form half run edge to edge with a floating card in the form half. On One at a time, the open page is drawn as today.
- **Full-bleed off:** page colour around a card, with the card's width as a share of the thumbnail. The thumbnail stands for a 1280px desktop, and the share comes from the real `finalPageFrame` tables, which get exported and reused, not copied:
  - narrow 560 → 44%
  - medium 760 → 59%
  - wide 1040 → 81%
  - full → 100%
- **Bleed widths** (the floating card on a full-bleed Split or One at a time) use `BLEED_MAX_WIDTHS` the same way, inside the form half.
- **One at a time** gets the same honesty: a form with full-bleed off previews as a carded page.

## 4. Rulings (owner, 2026-10-25) and calls I own

**Owner:**
- **Previews show real width for EVERY layout.** A Medium Scroll form previews as a 59% card with page colour around it.
- **Leaving Split keeps the width.** A Split→Scroll switch stays Wide (1040px) until changed in Design, as today.
- **Switching INTO Split always sets Wide + full-bleed off** (from the owner's ask: "start Wide").

**Engineering calls (no owner input needed):**
- Conversational Split counts as a Split form and gets the same defaults.
- One at a time defaults are unchanged (the ask was Split only); only its preview becomes honest.
- Two PRs. A = defaults, B = honest previews. Each on its own branch, with the reviewer before merge.

## 5. Steps

1. **PR A.** Defaults table + `layoutAfterSwitch` helper.
   - Apex `buildSpec`/`freeformSpec` + Apex tests.
   - `buildSampleSpec` + jest tests pinning the same table.
   - `_switchLayout` uses the helper.
   - Tests for switch-in, switch-out (width carries over) and the variant switch.
2. **PR B.**
   - Export the width tables from `finalPageFrame`.
   - Card props + bleed/carded mock variants in `finalThemeCard` and `finalLayoutCard`.
   - Plumbing through `finalThemeGallery`, `finalGalleryPicker` and `finalCreationGallery`.
3. **Tests:**
   - Every layout × full-bleed on/off × each width draws the matching mock class and width share (unit).
   - The picker's "Preview in" equals `layoutAfterSwitch`.
   - Existing saved specs render byte-identically (no fallback change).
   - One unmodified e2e test is kept.
4. **Real hosts:**
   - Studio picker on an existing full-bleed Split form: the preview now shows full-bleed.
   - A **new** Split form from the gallery (needs your go to create one test form in revclouddev): preview, step-3 live preview and the created form compared side by side at 1280 and 390.
   - Screenshots for you.
5. uiux-flow-reviewer, then merge, deploy and publish the site.

## 6. Not in this plan

- Changing any existing form's look (owner: leave existing forms alone).
- Making the thumbnails real live forms. Twenty-six live renders in one dialog is too heavy; mocks fed the real numbers are the trade.
- The text contrast work (IMPL_PLAN_TEXT_CONTRAST.md).
