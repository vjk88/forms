# Studio preview: things that should stay put, stay put (DEFERRED #74; plan 2026-12-02, built 2026-12-03)

## What the author saw

In the Studio preview (`/apex/FinalStudio`), the step strip, the tab strip and (since #25) a matrix's column names scrolled away with the form. On the public site they stay at the top of the screen.

## Why

`position: sticky` holds an element still against the nearest **scroll box**, meaning the nearest ancestor whose overflow is not `visible` or `clip`. In the preview, two boxes sat between the strip and the area that really scrolls (`.st-scroll` in `finalFormStudio`):

- `.ps-surface` had `overflow: hidden`.
- `.ps-viewport` had `overflow-x: auto; overflow-y: hidden`, there for sideways scrolling at 100%.

Neither box ever scrolled up and down, so the strip was held against a box that never moved, which means it never stuck. Measured 2026-12-02 on the Studio host, stepper layout, matrix form swapped in memory:

```
div.ps-surface   overflow hidden/hidden  scrollHeight 1640 = clientHeight 1640
div.ps-viewport  overflow auto/hidden    scrollHeight 1640 = clientHeight 1640
div.st-scroll    overflow auto/auto      scrollHeight 1728 > clientHeight 782   <- the real scroller
```

## The fix: the preview box scrolls itself

`.ps-viewport` is now the preview's **one** scroll box, in both directions, filling the pane under the preview toolbar. Its top edge is the toolbar's bottom edge, so every strip that sticks at `top: 0` lands right under the toolbar.

`finalPreviewStage.css`
- `:host` is a flex column with `height: 100%`. The toolbar keeps its size (`flex: none`); the viewport takes the rest (`flex: 1 1 auto; min-height: 0`).
- `.ps-viewport`: `overflow: auto` and `scrollbar-gutter: stable`. The gutter is the strip a scrollbar takes, kept even when there's none, so Fit doesn't change size when the form grows tall enough to scroll (and can't flicker between two sizes).
- `.ps-viewport` `max-height: calc(100dvh - var(--st-sticky-top, 0px) - var(--ps-bar-h, 0px))`. Where the Studio scrolls the whole page (Build under 960px, and the narrow Editor / Preview tabs), the stage has no fixed height, so the box would otherwise grow as tall as the form. This caps it at one screen under the toolbar. In wide windows the pane is shorter, so the cap does nothing.
- `.ps-surface`: `overflow: clip` instead of `hidden`. It still cuts off the canvas's unzoomed box, but `clip` never makes a scroll box.

`finalPreviewStage.js`
- `_apply()` writes `--ps-bar-h`, the toolbar's measured height. It changes when the toolbar wraps and when Mobile adds the phone-width row; the existing ResizeObservers and the device handler already re-run `_apply()`.
- The viewport's spoken name now says it scrolls on its own (it used to say "scroll horizontally at 100% zoom").

`finalFormStudio.css` (found while measuring)
- Where the page scrolls, `.st-scroll` had 16px of bottom padding under the stage. That let the page scroll 16px further than the box, sliding the box's top (and the pinned strip) under the sticky toolbar. The padding is now 0 in that mode, so the box is the last thing on the page.

`finalStuck.js` (found while measuring, after PR 516 merged)
- PR 516 pins the matrix column names under a pinned step or tab strip: `observePinTop` hands the strip's height down as `--c-pin-top`. It measured the height with `getBoundingClientRect()`, which is in screen px after zoom, and the `top` it feeds is zoomed again. At Fit (75%) a 44px strip handed down 34px, drawn as 25.6px, so the names slid 7.5px under the strip. It now divides by the strip's `currentCSSZoom` (1 everywhere except the Studio preview).

## What it does not touch

- **LEX respondent pages:** `finalPageFrame` still sets `--c-nav-sticky: static` inside LEX embeds (owner 2026-07-11). The stage forces `embedded` on its viewer, so that rule never ran in the preview and still doesn't.
- **Public site:** no CSS change; `observePinTop` computes the same number when nothing is zoomed.
- **Popups:** Fit stays CSS `zoom` (PR 488). `overflow` never captures `position: fixed` popups (only transforms and filters do). Our lookup list is clipped by the preview as before.
- **Stuck paint** (`finalStuck.observeStuck`): it watches when the strip's marker leaves the screen. The marker is now cut off at the box's top edge, which is exactly where the strip pins, so the strip paints at the right moment.

## Measured (deployed to revclouddev, Studio host, spec swapped in memory, every save blocked: 0 writes)

Step strip top vs. the toolbar's bottom edge after scrolling the preview 600px, with the page itself scrolled as far as it goes:

| Studio | Desktop Fit | Desktop 100% | Tablet Fit / 100% | Mobile Fit / 100% |
|---|---|---|---|---|
| VF, 1440 wide, Design | 121 = 121, painted | 121 = 121; scrolls sideways (1280 in 963) | 121 = 121 | 121 = 121 |
| VF, 850 wide, Build (page scrolls) | 56 = 56 | 56 = 56; scrolls sideways | 56 = 56 | 89 = 89 (taller toolbar) |
| VF, 650 wide, Preview tab | 133 = 133 | 133 = 133 | not run | 166 = 166 (100%) |
| VF, 1440, Expand preview | 121 = 121 | 121 = 121 | not run | not run |
| VF, 1440, wide Build | 154 = 154 | not run | not run | not run |
| LEX tab, 1440, Design | 174 = 174 | 174 = 174 | 174 = 174 | 174 = 174 |

- Matrix names under the strip (VF, Desktop): stepper Fit gap 0.0 (was −7.5), 100% gap 0.0; tabs Fit 0.3, 100% 0.0. At tablet and phone widths the matrix stacks, so there is no header row to pin.
- Date picker (VF and LEX, top and bottom of the form, Fit and 100%): the calendar opens at its field, below it or flipped above it, and lines up with the field's right edge when there is no room on the left.
- Narrow Studio: Editor → Preview keeps the box's scroll (400 → 400).
- Hatched margin bands still draw.
- In LEX, with the page scrolled to its end, the preview toolbar sits behind Salesforce's fixed header (as before this change, since it sticks at the page top); the step strip pins just under that header.

Not measured: Translate's preview (it shows only after a language is saved), the lookup list, a phone-sized Studio at Tablet. The public site was not republished or re-measured (no CSS change; the pin-height maths is unchanged without zoom).

## Screenshots

`docs/FinalDesign/qa/preview-sticky-74/`: before (today) and after, Studio host, stepper form with a long matrix.
