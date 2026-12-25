# External iframe checks

Use a fresh signed-out browser to test the [guest setup guide](../../docs/FinalDesign/GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe). The live runner never selects a file or sends a response. It takes the fixed long form offline before testing blocked Submit. Use only synthetic data and public QA fixtures.

## Local checks

From the repository root, run these commands with Node.js and the project's Playwright dependency. The browser checks need a matching installed Playwright browser.

```powershell
node scripts/qa/iframe-check.cjs --self-test
node scripts/qa/iframe-check.cjs --parent-only
```

The first command verifies a healthy example and independently detects a clipped control, a 1 px collapse, a frame that fails to shrink and an offscreen question. It exits 0 only when all four are caught; disabling any one detector makes it exit 1. The second loads two local stand-ins from the same child origin in a loopback page and an intercepted HTTPS page. It checks the initial height, reveals a hidden fixed frame, then confirms that resizing the first frame leaves the fixed one at 800 px.

The [parent fixture](fixtures/iframe-parent.html) keeps the original listener as a legacy control. `--parent-only` also extracts both marked HTML blocks from the current guide. It tests stripping the script, opening the fallback link, two independent forms, delayed updates at 0, 90 and 320 ms, height caps, removal, hidden frames, sticky headers and invalid messages. The live matrix uses the current guide. The 64 px sticky header is configured on the fixture’s `main` element. It also compiles the real tab strip and confirmation locally with simulated content to check Home, End, both arrows and Tab to Continue. A delayed fixture keeps the loading placeholder visible for one second before mounting Next.

## Published pilot

Reserve automatic embedding for TestSite. Choose a new output directory for each run.

```powershell
$direct = 'https://rev-5e-dev-ed.develop.my.site.com/form'
node scripts/qa/iframe-check.cjs --direct $direct --embed https://rev-5e-dev-ed.develop.my.site.com/embed --browsers chromium,firefox,webkit --out scratch/iframe-release-1
$LASTEXITCODE
```

- Exit **0** means the selected checks passed.
- Exit **1** means a measured expectation failed. This is the expected baseline result on the original automatic snippet.
- Exit **2** means a prerequisite was missing or a case could not be measured. Check the `blocked` reason before interpreting the run. Unavailable content, failed requests and missing height messages give no evidence of a layout defect.

Choose a new or empty output folder on each run. Omit `--out` for a timestamped folder in `scratch`. The default browser is Chromium. Use `--browsers chromium,firefox,webkit` when all three are installed. The HTTPS parent at `riverside.example` is supplied directly by Playwright. The HTTP parent binds only to loopback.

`--direct` selects the direct and fixed page. `--embed` selects the isolated page for automatic sizing. Supply complete HTTPS page URLs. The runner sets only `formId` and retains the configured path prefix and other parameters. For an independent QA org supply `--fixtures path/to/fixtures.json` with an object mapping `step`, `tabs`, `survey` and `closed` to equivalent published form IDs. Optionally supply `long` for the fixed keyboard check. It needs an empty required field and enough content to scroll to Submit. Only TestSite receives built-in IDs. Fixtures must match the original English field names, page order and closed status.

## Reading the results

Each browser runs seventeen TestSite cases. At 390 × 844 the stepper runs directly, in a fixed frame and in an automatic frame. The survey and closed message run in both frame types. The tabbed form exercises growth and shrinkage in automatic mode. The automatic stepper repeats at 1280 × 900 and at 320 × 844 with touch input. Two additional first-try cases use touch at 320 and 390 px without a prior rejection. The fixed stepper uses keyboard Next and Back. The fixed long form checks a blocked Submit from a nonzero inner scroll position while offline. Check the number of scroll requests after every action. A blocked automatic Next requests one field target. Check that First name has focus and its full question and inline error fit below the website header. A direct page or fixed frame sends no target. On a successful move verify that focus lands on the new panel or active tab. A shorter page can appear to pass by clamping browser scroll without ever sending a navigation request.

The last four are **geometry** cases. They load `--embed` inside the fixed block over HTTPS for measurement only. These controls use the tabbed form in the 800 px frame, the stepper in a 320 px frame, and the closed form in 800 px and 160 px frames. The harness shortens the frame itself; the guide stays unchanged. Each case passes only when the guest root starts at document Y = 0 ±1 px and, whenever the root or the document is taller than the frame, the root ends at the document end ±1 px after scrolling to the bottom. Reports name these `<engine>-<form>-geometry-https-<frame height>` and keep `top` and `end` measurements plus `-top` and `-end` screenshots.

Each case writes one JSON report plus screenshots of the relevant states. Compare the `next` screenshot to the direct and fixed controls. For the tabbed form the final screenshot covers the full page to show unused space below the form. The reports include the following measurements.

- `inner` and `outer` show viewport height, available scroll range, vertical position, focus type and timestamped events. Events accumulate through the current snapshot. Align scroll events with action markers to inspect intermediate jumps.
- `height` events describe reported sizes. Inner `viewport` events measure actual resize observations. The collapse check uses the latter.
- Button, first control, open list, closed text and root rectangles use guest viewport coordinates. `destination` adds the frame top to the first control's top after Next. Compare it to the sticky header inset and website viewport.
- `retained` indicates whether the first answer survived Back. The report omits answer values.

The geometry cases also check the actual target. For the English closed fixture a visible notice must say “closed”. An unrelated error blocks the measurement. Both long fixtures must overflow and expose the entire Next button after scrolling only the document. The report's `control` entry records the full and visible dimensions in the guest viewport. A clipped control fails even if the root edges line up.

`--parent-only` exercises the same checks with four local pages. A valid closure and a scrollable long form must pass. A generic unavailable message and a Next button trapped inside a clipped container must fail their respective checks.

These checks establish the baseline and the embed page geometry. Opt-in sizing, the new listener, the wider device matrix and write-enabled checks have separate gates in the [release plan](../../docs/FinalDesign/IMPL_PLAN_EXTERNAL_IFRAME.md).

## Baseline at 7d17abc6

Chromium ran all nine cases on the ordinary TestSite route on 19 December 2026. All four direct and fixed comparisons passed. All five automatic cases failed a measured expectation. No case was blocked. The stepper and tabs retained the typed answer.

| Observation | Result |
| --- | --- |
| Loading | Four automatic cases reached 1 px. The closed case reached 2 px. |
| Clipping | About 26 of 44 px of the survey button and 5 of 24 px of the closed message fit inside the automatic frame. |
| Growth | The tabbed form started at 1,459 px, grew to 2,314 px and remained there on return. |
| Navigation | After a blocked Next, correction and successful Next, the first control was 271 px above the website viewport on the phone and 170 px above it on desktop. |

These measurements describe the legacy page. Never compensate for this site's spacing with a hard-coded pixel adjustment.

On the ordinary route the four geometry cases fail too: the root starts 51 px down and ends 51 px before the document end. (That was `/form` until its spacing was removed on 25 December 2026, see [GUEST_SITE_SETUP.md](../../docs/FinalDesign/GUEST_SITE_SETUP.md) 4b. The measurements in the next section are from before then too.)

## Embed page setup (verified 19 December 2026)

TestSite (`site/TestSite1`, Build Lightning Out (LWR) template) serves the dedicated page at `https://rev-5e-dev-ed.develop.my.site.com/embed`. `/form` is unchanged.

Builder spacing survives on `/form`, so the page uses two bare layout bundles instead. Measured on `/form` at 390 px: 24 px comes from the site-wide **Inner** theme layout's header section, 12 px from section padding (the branding set's mobile vertical row padding, which every page shares) and 15 px from the host's own margin and padding. The first two cannot be removed for one page without changing `/form`.

| Piece | Setup |
| --- | --- |
| Theme layout | `finalEmbedTheme`: one default slot, no header, footer or spacing. Added to the theme as layout type **FinalEmbed** (theme layout `finalEmbed`). |
| Page layout | `finalEmbedLayout`: one `content` region, no sections. |
| Route and page | Route `embed__c` (URL `embed`, access inherited from the site). Page `embed` uses layout type **FinalEmbed** and page layout `finalEmbedLayout`. |
| Content | A single **Final Guest Form Host** with a blank Form Id and no style margin or padding. Nothing else apart from the hidden SEO component. |

Deploy the two bundles with `--metadata LightningComponentBundle:finalEmbedTheme LightningComponentBundle:finalEmbedLayout`, add the theme layout, route and page to the site bundle, then publish TestSite and wait about 90 seconds. Frame permissions were not changed.

## Embed page results (19 December 2026)

`node scripts/qa/iframe-check.cjs --direct https://rev-5e-dev-ed.develop.my.site.com/form --embed https://rev-5e-dev-ed.develop.my.site.com/embed --browsers chromium --out scratch/iframe-1a-embed-2` exited 1 as expected before Releases 1B and 1C.

| Case | Result |
| --- | --- |
| Geometry, tabs, 800 px frame | Root 0 to 1,439.8 px. Document 1,440 px. Pass. |
| Geometry, stepper, 320 px frame | Root 0 to 1,043.0 px. Document 1,043 px. Pass. |
| Geometry, closed, 800 px and 160 px frames | Root starts at 0. No overflow. Pass. |
| Old automatic listener on `/embed` | Clipping and inner overflow are gone. The 1 px loading collapse, the stale tall frame and the step above the viewport remain, as expected until 1B and 1C. The closed form's collapse is intermittent. |

## Release 1B on TestSite

In `revclouddev`, enable **Auto-height website embed** on the single guest host in the `/embed` view only. Publish TestSite and wait for the publish job to complete. Keep `/form` unchanged. An unframed visit to `/embed` also keeps the ordinary layout.

The signed-out run passed all 13 cases per engine in Chromium, Firefox and WebKit. It used the existing parent listener. This does not establish that the Release 1C navigation protocol works. No forms were submitted.

| Check | Observed result |
| --- | --- |
| First height message | Tabs 1,440 px, phone stepper 1,044 px, wide stepper 1,017 px, survey 353 px and closed notice 88 px. No intermediate 1 px or 240 px frame. |
| Changing tabs on a phone | The frame grew from 1,440 to 2,108 px and returned to 1,440 px with the entered name intact. |
| Additional browser checks at 390 and 1,280 px | Selecting VIP and changing the quantity from two to one and back resized the form from 572 to 497 to 572 px on narrow screens and 699 to 624 to 699 px on wide screens. The Lightning calendar fit inside the desktop frame. The narrow layout used a native date input and retained the entered date. |
| Separate local fixtures | Lookup, address, adjacent fields and both Split Hero variants used simulated results. Live guest searches remain unverified. |

Check the sequence of `height` events in the last snapshot of each automatic case. The 1 px detector alone misses a viewer spinner posted after the guest request resolves. The guest host Jest suite delays the layout import and checks that no height is sent until content renders, even when the final height equals the spinner's height.
