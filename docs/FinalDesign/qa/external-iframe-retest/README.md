# Release 1 iframe pilot · TestSite

**Keep the draft open.** The automatic snippet is for TestSite only. The team still needs to verify live guest search and decide how to handle the older Chromium result below. Customers can continue using the ordinary form link or the fixed-height embed. Release 2 covers offscreen errors.

## What a visitor sees

The visitor can scroll to Next, advance, and see the weekend question with focus on the new panel. Back restores the original answers. In the 390 px touch case below, the height dropped from 1,044 to 560 px. The website received one navigation request on Next and another on Back.

| Before tapping Next | After tapping Next |
| --- | --- |
| ![Example answers entered on the first step](2026-12-19/before-tap.png) | ![Weekend question and Back button visible on step two](2026-12-19/next.png) |

## Verified on 19 December 2026

Branch `codex/iframe-sizing-navigation`, baseline `3d5dfe79`, first 1C implementation `45d066fe` plus the focused-panel and centered-tab fixes in this report's commit. The nine deployed bundles matched all 39 source files retrieved from `revclouddev`. Salesforce validated and deployed the first set in `0Afhk000002ymv3CAA` and `0Afhk000002ylisCAA`, and the two corrections in `0Afhk000002ynCnCAI` and `0Afhk000002ynEPCAY`. TestSite publish job `08Phk0000096hMOEAY` completed.

- The [read-only browser checks](../../../../scripts/qa/iframe-check.md) used signed-out sessions on `https://rev-5e-dev-ed.develop.my.site.com/form` and `https://rev-5e-dev-ed.develop.my.site.com/embed` with test form parameters. The parent pages ran on loopback HTTP and a simulated HTTPS website. Mobile widths were emulated.
- [Measurements](2026-12-19/measurements.csv) cover 17 cases per engine across Chromium headless shell 149, Firefox 151 and WebKit 26.5. All 51 cases passed. The trace counts successful requests separately from changes to frame size. The long fixed frame was offline for the keyboard attempt on an empty form. Firefox initially measured a 240 px loading placeholder. The corrected check waits for the actual Next control, including in a new slow-loading fixture.
- The copyable blocks in [guest setup](../../GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe) ran against local fixtures. These included two forms on the same site, a missing script, a 480 px cap, offsets after 0, 90 and 320 ms delays, and cleanup after frame replacement. The compiled tab component kept the focused tab visible at 320 and 600 px. In the compiled confirmation fixture Tab moved from the status to Continue.
- The [Typeform widget implementation](https://github.com/Typeform/embed/blob/main/packages/embed/src/factories/create-widget/create-widget.ts) separates height and question events. Our listener uses the measured destination within the form, checks the actual frame height and skips scrolling when the destination is already in the upper third. A resize alone never requests navigation.

## Additional comparison and limits

We revisited the 38 automatic, 12 fixed and six direct setups from the [December 14 matrix](../external-iframe-2026-12-14/README.md) without repeating any writes. Full Chromium 149 missed the first tap at 320 and 390 px. Its touch events reached Next but no click followed. A separate long cross-origin HTML frame without Salesforce also dropped a click under this engine. This is evidence of browser-specific behavior. It does not establish the cause on physical devices.

Both original tap cases passed in installed Chrome 159.0.8154.110 and Edge 159.0.4402.55. The empty Split Hero step also requested a destination in both after the fix. The older full Chromium result remains open. We did not synthesize extra clicks, which could double-advance a form.

Search lists used simulated results in local browsers. Published guest lookup examples required sign-in. No physical phone, customer CMS, private invitation, file upload or saved submission was tested in this pass. Confirmations were tested locally. The six write checks belong to separately authorized final QA.

## Rollback

Leave active attempts in place. For new visits use the fixed block with the ordinary URL. If necessary turn off **Auto-height website embed** on TestSite's isolated page and publish the site. Preserve the ordinary page, the saved forms and all answers.
