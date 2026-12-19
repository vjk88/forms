# External iframe QA · December 14, 2026

**Guest submissions worked. Hold the auto-height embed.** A visitor can lose the bottom of the Submit button, see a blank box for a closed form, or land below the next question. Use the documented fixed-height iframe with internal scrolling for now. For a long mobile form, a direct link avoids having to scroll both the website and the iframe.

[Compare the phone screenshots](compare.html) · [Measurements for all 56 runs](measurements.csv) · [Embed instructions tested](../../GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe)

## What a visitor sees

| Finding | Reproduction and evidence |
| --- | --- |
| Next opens the second step out of view | On the five-step survey, press Next with the required fields empty, then correct them and advance. In Chromium at 390 px the website stayed scrolled down 624 px. The first question was above the screen and almost all of the visible area was blank. Compare [auto](screens/wizard-next.png), [fixed](screens/fixedwizard-next.png) and [direct](screens/directwizard-next.png). [Desktop](screens/deskwizard-next.png) also lost the first question. Without a validation error, a touch on the visible part of Next at 320 and 390 px still skipped the first question visually. [Before](screens/touch-before-tap.png) · [after](screens/touch-next.png) |
| Submit, Next and the closed message are clipped | At 390 px, 26 of 44 px of the survey's Submit and the stepper's Next were visible inside the auto-height iframe. Only 5 of 24 px of the closed message's line box were visible. It [looked blank](screens/unavailable-open.png) until [the iframe scrolled](screens/unavailable-scrolled.png). All three engines reproduced this. The 800 px fallback showed [the whole button](screens/fallback-send-open.png) and [the message](screens/fixedclosed-open.png). |
| The frame collapses on load and keeps the tallest page | All 38 auto-height runs briefly reported 1 px while loading. After settling, the guest document was 102 px taller than the iframe on this site in all 38. On the tabbed mobile form, About you started at 1,459 px, Ratings grew to 2,314 px and returning to About you kept 2,314 px. The first-name answer survived. On the ticket form, selecting two VIP tickets [showed a new field](screens/calc-send-expanded.png). Changing to one [hid the field](screens/calc-send-contracted.png), but the frame stayed at 725 px through [confirmation](screens/calc-send-confirmation.png). |

The stepper displayed [inline validation](screens/wizard-invalid.png), accepted corrections and retained answers on Back. Switching tabs, calculating totals and scrolling to the end of the long freeform and Contact form worked. The 135 captured states had no document-level horizontal overflow. These checks cover selected interactions on each example. Only the six submissions below were sent with completed answers.

One separate issue also occurred on a direct link. Submitting the older **Guest Live Proof** example with a blank last name returned a generic save error and HTTP 400 in both modes. The retired job application showed placeholder consent text in both modes. It was navigated without submitting.

## Verified writes in revclouddev

Each row represents one signed-out submission with an in-frame confirmation. The parent stayed on its own page. Salesforce queries matched the generated QA markers and guest creator. These synthetic records were left in the development org for verification.

| Guest run | Salesforce result |
| --- | --- |
| Chromium · phone · auto | Completed survey `a07hk00000U0EyMAAV` with matching answer. [Confirmation](screens/phone-send-confirmation.png) |
| Chromium · phone · fixed | Completed survey `a07hk00000U00pKAAR` with matching answer |
| Firefox · phone width · auto | Completed survey `a07hk00000U05pJAAR` with matching answer |
| WebKit · phone · auto | Completed survey `a07hk00000U0SmFAAV` with matching answer |
| Chromium · desktop · auto | Freeform submission `a0Qhk000002YGdtEAG` with five answers, including quantity 2, VIP, unit price $120, total $264 and the conditional QA note |
| Chromium · phone · auto | Contact `003hk000005ZVsYAAW` with one linked 84-byte text file `069hk000002DLqHAAW`. [Attachment](screens/upload-send-attached.png) · [confirmation](screens/upload-send-confirmation.png). The CLI user could see the document link and size. Its object description omitted the staging status field, so the internal upload status was unverified. |

## Test setup and limits

- Live, published Experience Cloud TestSite in `revclouddev`. The page was `https://rev-5e-dev-ed.develop.my.site.com/form?formId=<id>`. No Salesforce responses, form definitions or guest scripts were substituted. The page returned `frame-ancestors *` during the test. This does not establish that a different customer's site will permit framing.
- 50 signed-out, cross-site iframe runs covered 11 public examples. 17 used an independent loopback HTTP server and 33 used a test HTTPS parent page supplied by Playwright at `riverside.example`. Six additional top-level visits provided controls. No customer website was changed or published.
- The parent placed each guide snippet between a header and footer with 16 px side gutters and a 960 px maximum content width. A separate observer recorded the height messages. The guide's fixed snippet stayed at 800 px and ignored those messages.
- Playwright on Windows ran Chromium 149, Firefox 151 and WebKit 26.5. Viewports were 1280 × 900, 390 × 844 and a targeted 320 × 844 touch check. Firefox used a narrow desktop viewport. These were browser engines and emulated sizes, with no physical handset or customer CMS test. Chromium's third-party cookie restriction was requested before navigation for all four Chromium submissions. Individual cookie decisions were not inspected.
- [Measurements](measurements.csv) contain one row per captured state. Count distinct runs, not rows. Height messages are cumulative. Visible pixels describe intersection with the iframe viewport before clipping by the outside page. Empty control measurements mean that control was not measured. The CSV omits typed answers and authentication data.

## Why the sizing fails

The [guest host](../../../../force-app/main/default/lwc/finalGuestHost/finalGuestHost.js) posts the height of its own root. On TestSite that root began 51 px below the top, with another 51 px below it. The [loading state](../../../../force-app/main/default/lwc/finalGuestHost/finalGuestHost.css) uses 40% of the viewport, so applying each new height produced 600 → 240 → 96 → 39 → 16 → 7 → 3 → 2 → 1 px. Once rendered, the [full-page minimum](../../../../force-app/main/default/lwc/finalPageFrame/finalPageFrame.css) makes the current iframe height the floor. The parent listener only resizes the iframe. It does not bring a new step into view.

Keep the standalone full-page behavior. For a future embed fix, use a content-sized guest page with known outer spacing, keep a stable loading height, and bring the first question into view on a step change. Retest growth and shrinkage, validation, Back, confirmation and the closed state. A hard-coded 102 px adjustment would depend on this particular site's spacing.

## Repeat the checks

Use the two snippets in the [guest setup guide](../../GUEST_SITE_SETUP.md) on a separate origin with one form per page. Use a fresh signed-out browser for each run. For the stepper, enter Example, Email and 4 for the required first-page answers. Compare the next screen with the direct URL. For a read-only replay, stop before submitting or choosing a file.

| CSV key | Published QA form ID | Exercise |
| --- | --- | --- |
| `step` | `a05hk00000295qXAAQ` | Validation, Next, Back, retained answers |
| `survey` | `a05hk000003Ql4oAAC` | Short survey and confirmation |
| `closed` | `a05hk000000ktPhAAI` | Closed message |
| `tickets` | `a05hk000003jbBPAAY` | VIP quantity 2 → 1 → 2, conditional answer and total |
| `upload` | `a05hk0000035nETAAY` | Contact with one text file |
| `tabs` | `a05hk00000295U0AAI` | About you → Ratings → Preferences → About you |
| `long` | `a05hk0000029AmzAAE` | Long scrolling freeform |
| `object` | `a05hk00000295grAAA` | Long Contact form |
| `application` | `a05hk00000293iHAAQ` | Three-step split layout |
| `single` | `a05hk000002932LAAQ` | One at a time, Continue and Back |
| `proof` | `a05hk000000kqLNAAY` | Blank required field comparison |
