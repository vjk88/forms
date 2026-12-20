# Release 3 submission feedback and publish warning

TestSite on `revclouddev`, December 19, 2026 (Central time). The branch is `codex/final-recent-activity`, based on `e9a9c5f0`. The warning is in `ca0d87a3` and the submission fixes are in `f4d6f5b7`. Keep automatic resizing on TestSite. Use the [setup guide](../../GUEST_SITE_SETUP.md) for fixed frames and the updated pilot listener.

## What respondents see

On the last step of the ten-step form, disconnect the network and press Submit. The error comes into view, the last step stays open and the respondent can retry. On a scrolling form, the enabled Submit button regains focus. A locked submission focuses its message instead. Only a refusal that identifies a question gets a link. When the response includes an actionable field, it takes precedence over the general message.

[Published form while offline](chromium-actualstep-auto.png) · [Long refusal after a delayed resize](chromium-site-long-auto-320-320-unmapped.png) · [Fixed WebKit confirmation using a controlled callback](webkit-displayed-fixed.png)

## What authors see

Studio's existing publish check reads a timestamp for the version about to be replaced. If it is less than 15 minutes old, the author can choose **Publish later** or **Publish anyway**. Publish later closes the dialog. It does not schedule a publish or force a save. If an autosave failed, the save error and retry action stay visible. The general interruption notice remains when there is no recent signal. A first publication has no prior respondents. Actual publish blockers still take precedence.

- An eligible form load, lookup, address or upload request updates the marker in that same Apex call. Typing alone cannot refresh it. Closing a tab and submitting do not clear another person's signal. The warning gives no count of active sessions.
- Guest and signed-in address requests carry the version the viewer opened. Only a match with the published version refreshes the timestamp. An older page or a request without a version can still search if the existing access rules allow it. These calls cannot mark the replacement version active.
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

The original release passed 6,153 Jest tests across 264 suites. One earlier run exceeded Jest's five-second default in the existing record-edit lifecycle test. The full rerun used a 30-second per-test timeout. ESLint, source formatting, the iframe harness self-test and the whitespace check passed.

Check-only `0Afhk000002zaILCAY` passed 451 tests in 23 Apex suites. The same validated 18 components deployed through quick deploy `0Afhk000002zaNBCAY`. TestSite publication `08Phk0000098gBbEAI` completed. The retrieved component source matched the local source. Coverage of changed production classes ranged from 85.2% to 96.6%. Salesforce Code Analyzer reported 94 moderate and 272 low findings across the 11 scoped Apex files, with none at higher severities.

### Follow-up with six authorized TestSite saves

On December 19, the signed-out browser run against `ccfcd06f` created exactly six guest submissions. Each showed one visible, focused confirmation inside its frame. Salesforce queries checked the records separately.

| Form | Live result |
| --- | --- |
| Survey | Four completed responses, one answer and one receipt each. The count rose from 14 to 18. Chromium, Firefox and WebKit disconnected before Submit, retained the answer and succeeded on retry. Chromium also submitted once in the fixed frame. |
| Ticket freeform | One additional submission, five parsed answers and a stored submission key. Changing the quantity from two to one hid the group note. Changing it back restored the input. Salesforce saved two VIP tickets, the note, the $120 unit price and the $264 total. |
| Contact with file | One new Contact with one linked TXT file. Its 68 bytes matched the test input. A separate unused upload from an earlier dialog timeout had no business record link and was left for scheduled cleanup. The internal upload status field was unavailable to the CLI user. |

The first five synthetic notes included a literal `undefined` prefix from the temporary QA script. Salesforce stored the supplied text unchanged. Offline retries tested disconnects before sending. Lost replies after a successful save are covered separately by the Apex receipt tests. Physical devices, a customer CMS and an independent external staging website remain unverified.

### Review decisions

The review follow-up passed 6,155 Jest tests across 264 suites. The tests include an autosave failure followed by **Publish later**, older guest pages without a version, and address search in ordinary and repeated sections. Check-only `0Afhk000002zcGvCAI` passed all 453 Apex tests. Changed production class coverage was 92.4%–95.4%. Code Analyzer found 94 moderate and 274 low findings across the same 11 Apex files, with none at higher severities.

Another org deployment invalidated quick deploy. A fresh retrieval confirmed that all 31 scoped files were unchanged. Standard deployment `0Afhk000002zXXOCA2` passed all 453 tests again and deployed nine components. TestSite publication `08Phk0000098gf1EAA` completed. All 31 retrieved files matched the updated source after normalizing line endings and XML. Chromium, Firefox and WebKit passed 18 offline submissions and nine closed-page checks across direct, fixed and automatic modes. These follow-up browser tests saved no records.

On the existing QA survey, calling the activity helper with archived version 1 or no version left published version 2 clear. Matching version 2 triggered the warning. A fresh transaction confirmed only version 2 had activity. The Apex controller tests used a simulated address provider. The live comparison used the deployed helper and publish check without contacting an address provider.

Admins are responsible for testing conditional visibility against Salesforce validation rules before publishing. Include a path with the question hidden and a path where it becomes hidden after an edit. A mapped refusal may point to an inaccessible hidden question. Correct the form or validation rule before going live. This release leaves that behavior unchanged.

Verify package-owned cache partitions before managed packaging under [packaging groundwork 51](../../DEFERRED.md).

## Retry visibility and error announcements, December 20

The submit bar and the step banner put general refusals directly in their existing live text. Only questions with a destination appear as links. With a mixed response, the general refusal stays after the respondent edits the named question. The five-item limit still applies. The [GOV.UK summary template](https://github.com/alphagov/govuk-frontend/blob/main/packages/govuk-frontend/src/govuk/components/error-summary/template.njk) likewise separates text from links. Here the live text carries the reason and the links stay outside it. Browser checks inspected live regions, focus and keyboard interaction. Speech output on physical devices was not tested.

For the same five-line simulated refusal on the published 390 × 650 TestSite form, Submit kept focus throughout. Measurements are CSS pixels from the top of the screen. The screenshots show the result without manual scrolling.

| Page | Submit before | Submit after | Movement |
| --- | --- | --- | --- |
| [Direct form](testsite-retry-direct.png) | 650–694 | 590–634 | 60 px in the form |
| [Automatic embed](testsite-retry-auto.png) | 620–664 | 590–634 | 30 px on the website |

The bar is measured with the enabled Submit button. A locked response still uses the message. The local scroll follows the nearest-edge behavior illustrated by [compute-scroll-into-view](https://github.com/scroll-into-view/compute-scroll-into-view/blob/main/src/index.ts), using the browser directly. The [pilot snippet](../../GUEST_SITE_SETUP.md) handles a measured status after resizing and allows 16 px of clearance when space permits. Refresh the snippet on the pilot website to pick up that change. When the message alone exceeds the available space, its beginning takes priority and reaching Submit requires scrolling.

The earlier viewer deployment for general messages was `0Afhk000002zeIjCAI`. Final check-only `0Afhk0000030D5BCAU` and deployment `0Afhk0000030DA1CAM` covered `finalSubmitBar`, `finalSubmitFeedback` and `finalGuestHost`. Publication `08Phk000009AoD5EAK` completed. All 19 retrieved files across the four bundles matched local source. No Apex changed.

All 6,163 Jest tests passed across 264 suites. The four focused suites also passed 165 tests with open-handle detection. The iframe harness, formatting, ESLint and 39 local browser checks passed. Published checks covered direct, fixed and automatic modes in Chromium, Firefox and WebKit. The 36 base cases included one Firefox fixed-frame offline check with no message at the two-second sample. Five fresh Firefox checks waiting for the message passed, including three fixed-frame attempts. Two additional Chromium checks verified the top of an oversized refusal. No submissions were saved. The tests disconnected the browser before pressing Submit or simulating an error on the published page.

## Implementation references and rollback

The [GOV.UK error summary](https://github.com/alphagov/govuk-frontend/blob/main/packages/govuk-frontend/src/govuk/components/error-summary/error-summary.mjs) illustrates focus and links to actionable controls. Here the first actionable field wins, and a message without a field stays plain text. [LWC Recipes](https://github.com/trailheadapps/lwc-recipes/blob/main/force-app/main/default/lwc/ldsUtils/ldsUtils.js) demonstrates extracting platform messages. This implementation additionally replaces known network diagnostics with the existing translated retry message. It preserves server guidance such as a required reload.

If positioning regresses, restore the prior viewer, guest host, submit bar and website snippet together. The older listener still reads the position and ignores the optional height of a long message. For a website fallback use the ordinary public page in a fixed frame. To remove the activity advisory, restore the prior Studio, publish dialog and Apex callers before retiring the cache partition. No submission data migration is involved.
