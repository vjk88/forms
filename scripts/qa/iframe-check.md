# External iframe checks

Release 1A uses a signed-out browser to compare the original height listener with a direct page and the 800 px fallback. These checks reproduce the [original TestSite findings](../../docs/FinalDesign/qa/external-iframe-2026-12-14/README.md). They never select a file or submit a form. Use public QA forms with synthetic data only. Screenshots record the visible page.

## Local checks

From the repository root, run these commands with Node.js and the project's Playwright dependency. The browser checks need a matching installed Playwright browser.

```powershell
node scripts/qa/iframe-check.cjs --self-test
node scripts/qa/iframe-check.cjs --parent-only
```

The first command verifies a healthy example and independently detects a clipped control, a 1 px collapse, a frame that fails to shrink and an offscreen question. The second loads two local stand-ins from the same child origin in a loopback page and an intercepted HTTPS page. It checks the initial height, reveals a hidden fixed frame, then confirms that resizing the first frame leaves the fixed one at 800 px.

The [parent fixture](fixtures/iframe-parent.html) freezes both guide snippets at `7d17abc6`. Keep them intact as legacy controls. The original listener is for reproduction only. The external site never reads the guest DOM. Playwright observes the documents separately. Following the distinction between [height and screen events in Typeform](https://github.com/Typeform/embed/blob/main/packages/embed/src/utils/create-iframe/get-form-event-handler.ts), capture resize and navigation independently. This fixture traces the existing numeric messages and the position of each window without adding an SDK or changing the application.

## Published baseline

Point both arguments at the ordinary route to reproduce the pre-change behavior. Reserve the automatic pilot for TestSite.

```powershell
$direct = 'https://rev-5e-dev-ed.develop.my.site.com/form'
node scripts/qa/iframe-check.cjs --direct $direct --embed $direct --browsers chromium --out scratch/iframe-before
$LASTEXITCODE
```

- Exit **0** means the selected checks passed.
- Exit **1** means a measured expectation failed. This is the expected baseline result on the original automatic snippet.
- Exit **2** means a prerequisite was missing or a case could not be measured. Check the `blocked` reason before interpreting the run. Unavailable content, failed requests and missing height messages give no evidence of a layout defect.

Choose a new or empty output folder on each run. Omit `--out` for a timestamped folder in `scratch`. The default browser is Chromium. Use `--browsers chromium,firefox,webkit` when all three are installed. The HTTPS parent at `riverside.example` is supplied directly by Playwright. The HTTP parent binds only to loopback.

`--direct` selects the direct and fixed page. `--embed` selects the page under the old automatic listener. Supply complete HTTPS page URLs. The runner sets only `formId` and retains the configured path prefix and other parameters. For an independent QA org supply `--fixtures path/to/fixtures.json` with an object mapping `step`, `tabs`, `survey` and `closed` to equivalent published form IDs. Only TestSite receives built-in IDs. Fixtures must match the original English field names, page order and closed status.

## Reading the results

Each browser runs nine cases. At 390 × 844 the stepper runs directly, in a fixed frame and in an automatic frame. The survey and closed message run in both frame types. The tabbed form exercises growth and shrinkage in automatic mode. At 1280 × 900 the stepper repeats in automatic mode.

Each case writes one JSON report plus screenshots of the relevant states. Compare the `next` screenshot to the direct and fixed controls. For the tabbed form the final screenshot covers the full page to show unused space below the form. The reports include the following measurements.

- `inner` and `outer` show viewport height, available scroll range, vertical position, focus type and timestamped events. Events accumulate through the current snapshot. Align scroll events with action markers to inspect intermediate jumps.
- `height` events describe reported sizes. Inner `viewport` events measure actual resize observations. The collapse check uses the latter.
- Button, first control, open list, closed text and root rectangles use guest viewport coordinates. `destination` adds the frame top to the first control's top after Next. Compare it to the sticky header inset and website viewport.
- `retained` indicates whether the first answer survived Back. The report omits answer values.

These checks establish the initial baseline. The isolated page, opt-in sizing, new listener, wider device matrix and write-enabled checks have separate gates in the [release plan](../../docs/FinalDesign/IMPL_PLAN_EXTERNAL_IFRAME.md).

## Baseline at 7d17abc6

Chromium ran all nine cases on the ordinary TestSite route on 19 December 2026. All four direct and fixed comparisons passed. All five automatic cases failed a measured expectation. No case was blocked. The stepper and tabs retained the typed answer.

| Observation | Result |
| --- | --- |
| Loading | Four automatic cases reached 1 px. The closed case reached 2 px. |
| Clipping | About 26 of 44 px of the survey button and 5 of 24 px of the closed message fit inside the automatic frame. |
| Growth | The tabbed form started at 1,459 px, grew to 2,314 px and remained there on return. |
| Navigation | After a blocked Next, correction and successful Next, the first control was 271 px above the website viewport on the phone and 170 px above it on desktop. |

These measurements describe the legacy page. Never compensate for this site's spacing with a hard-coded pixel adjustment.
