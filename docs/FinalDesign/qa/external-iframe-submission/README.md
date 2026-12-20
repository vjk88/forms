# Release 3 submission feedback and publish warning

TestSite on `revclouddev`, December 19, 2026 (Central time). The branch is `codex/final-recent-activity`, based on `e9a9c5f0`. The warning is in `ca0d87a3` and the submission fixes are in `f4d6f5b7`. Keep automatic resizing on TestSite. Use the [setup guide](../../GUEST_SITE_SETUP.md) for fixed frames and the updated pilot listener.

## What respondents see

On the last step of the ten-step form, disconnect the network and press Submit. The error comes into view, the last step stays open and the respondent can retry. On a scrolling form, the enabled Submit button regains focus. A locked submission focuses its message instead. Only a refusal that identifies a question gets a link. When the response includes an actionable field, it takes precedence over the general message.

[Published form while offline](chromium-actualstep-auto.png) · [Long refusal after a delayed resize](chromium-site-long-auto-320-320-unmapped.png) · [Fixed WebKit confirmation using a controlled callback](webkit-displayed-fixed.png)

## What authors see

Studio's existing publish check reads a timestamp for the version about to be replaced. If it is less than 15 minutes old, the author can choose **Keep as draft** or **Publish anyway**. The general interruption notice remains when there is no recent signal. A first publication has no prior respondents. Actual publish blockers still take precedence.

- An eligible form load, lookup, address or upload request updates the marker in that same Apex call. Typing alone cannot refresh it. Closing a tab and submitting do not clear another person's signal. The warning gives no count of active sessions.
- No poll, per-respondent record, submitted value or visitor ID is needed. The new `FinalActivity` partition uses 1 MB of org cache on this org. If the partition is unavailable, a marker is evicted or no qualifying call reaches Apex, the specific warning may be absent. Check available org cache before installing elsewhere.
- A changed form still requires a reload. Publishing does not keep older sessions valid. A warning can help an author choose to wait, but it cannot guarantee that everyone has finished.

The live check used separate signed-out browsers and authenticated calls to `FinalPublishWarnings.forPublish`. All four forms began clear. After opening Guest Live Proof and the ten-step form, only those two flagged. Opening the long form added its flag. The closed form stayed clear. Apex tests used a controlled clock to check 899,999 ms and 900,000 ms, replacement versions, Studio preview and cache failure. Jest exercised the dialog and decisions. No live form definitions were changed.

## Browser results

[Measurements for each case](results.csv) include the destination, visibility, focus, confirmation and number of scroll requests. The three engines were Chromium 149.0.7827.55, Firefox 151.0 and WebKit 26.5 on Windows. The test website used the guide snippets on a locally intercepted HTTPS page with a 64 px sticky header. TestSite served the actual guest pages at `/form` and `/embed`. Tests included direct links, fixed frames, automatic frames, widths from 320 to 1280 px and automatic resize delays of 0, 90 and 320 ms. A confirmation callback exercises the display only.

| Environment | Exercise | Passed |
| --- | --- | ---: |
| Published TestSite | Disconnect before real keyboard Submit, including repeat attempts, a long form and the final step | 33/33 |
| Published TestSite | Controlled refusal callbacks including closure, republication, uploads, locked state and errors without a field | 198/198 |
| Published TestSite | Controlled confirmation displayed and focused | 9/9 |
| Published TestSite | Already closed, no viewer and no scroll request | 9/9 |
| Locally compiled components | Message visible, answer retained, correct button state and no false success | 207/207 |
| Locally compiled components | Retry shows one confirmation and reuses the submission key | 45/45 |
| Locally compiled components | Field takes focus and is fully visible before an upload refusal | 26/27 |
| Locally compiled components | WebKit short-screen adjustment, three layouts covering fields, pending uploads, retries and confirmations | 12/12 |

The unadjusted 800 px fixed frame left the top of the first invalid input 9 px above the website viewport in WebKit at 390 × 650. The field had focus and the following upload error was visible. For this website, allowing 64 px for its header, 16 px clearance and 80 px for the footer with `max-height:calc(100svh - 160px)` resolved the field case. Reserving only 80 px still let the heading cover the step message. Measure each website's chrome before choosing the cap. [Original](webkit-fixture-bar-pending-fixed-mapped.png) · [Adjusted](webkit-capped-bar-pending-fixed-mapped.png)

## Salesforce and limits

All 6,153 Jest tests across 264 suites passed on the final run. One earlier run exceeded Jest's five-second default in the existing record-edit lifecycle test. The full rerun used a 30-second per-test timeout. ESLint, source formatting, the iframe harness self-test and the whitespace check passed.

Check-only `0Afhk000002zaILCAY` passed 451 tests in 23 Apex suites. The same validated 18 components deployed through quick deploy `0Afhk000002zaNBCAY`. TestSite publication `08Phk0000098gBbEAI` completed. The retrieved component source matched the local source. Coverage of changed production classes ranged from 85.2% to 96.6%. Salesforce Code Analyzer reported 94 moderate and 272 low findings across the 11 scoped Apex files, with none at higher severities.

The test run did not create persistent submissions, a Contact or an attachment. Automatic approval review rejected that step. The Apex receipt and submission tests cover duplicate protection in test transactions. Real persisted rows after a live retry, actual phones, a customer CMS and an independent external staging website remain unverified. These checks do not establish general availability.

## Implementation references and rollback

The [GOV.UK error summary](https://github.com/alphagov/govuk-frontend/blob/main/packages/govuk-frontend/src/govuk/components/error-summary/error-summary.mjs) illustrates focus and links to actionable controls. Here the first actionable field wins, and a message without a field stays plain text. [LWC Recipes](https://github.com/trailheadapps/lwc-recipes/blob/main/force-app/main/default/lwc/ldsUtils/ldsUtils.js) demonstrates extracting platform messages. This implementation additionally replaces known network diagnostics with the existing translated retry message. It preserves server guidance such as a required reload.

If positioning regresses, restore the prior viewer, guest host, submit bar and website snippet together. The older listener still reads the position and ignores the optional height of a long message. For a website fallback use the ordinary public page in a fixed frame. To remove the activity advisory, restore the prior Studio, publish dialog and Apex callers before retiring the cache partition. No submission data migration is involved.
