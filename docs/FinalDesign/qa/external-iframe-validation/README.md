# Release 2 validation and focus checks

**19 December 2026 · revclouddev · TestSite**

The Studio tip and correction behavior are deployed. Automatic embedding stays on TestSite.

## What a respondent sees

In the published One at a Time form, leave First name blank, scroll to Continue and tap it on a 390 × 650 screen. The numbers below are the top of the input in CSS pixels relative to the browser window. The two website fixtures have a sticky 64 px header. The field was below that header, focused and showing the required message after the tap in all nine cases.

| Page | Before tapping | Chromium | Firefox | WebKit |
| --- | ---: | ---: | ---: | ---: |
| Direct | −160 | 307 | 307 | 307 |
| Fixed iframe | −259 | 307 | 307 | 112 |
| Automatic iframe | −190 | 309 | 309 | 105 |

[WebKit on TestSite in the fixed frame](site-fixed.png) · [WebKit on TestSite in the automatic frame](site-auto.png)

**Short fixed frames.** A shorter local fixture with mock Lightning inputs exposed a limit of the script-free option. With an 800 px frame on a 650 px screen, WebKit focused the answer but left the input at −9 px behind the website header. The form had scrolled to its own top. The host page controls the outer viewport. Adding `max-height:calc(100svh - 80px)` to this fixed iframe left 570 px for it and brought the input to 271 px in WebKit and 286 px in Chromium and Firefox. The [setup guide](../../GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe) describes this option. Existing website snippets are unchanged.

[Local fixed control](fixture-fixed.png) · [Same fixture with the optional height cap](fixture-capped.png)

## Scope and evidence

- The Studio recommendation appears at four answerable questions in One at a Time and the matching Split Hero flow. Authors can keep all their questions. Jest covers the threshold, layout changes, content blocks, repeats and survey splitting. A three-question fixture with a short viewport still needed correction. When the direct page already displayed the error, focus stayed in place.
- The [browser measurements](measurements.csv) cover published guest forms and local component fixtures across Chromium, Firefox and WebKit. Repeated runs retain the latest observation per case. The release was tested in stages. After the last focus adjustment we reran the expanding Accordion fixtures, the published short screen, the long fixed form, delayed website updates, touch, mapped errors, date and combobox controls, plus the Chromium guide matrix. One WebKit long-form check timed out during parallel testing and passed on the final rerun.
- Signed-out TestSite pages were loaded, then taken offline before potentially submitting. Simulated mapped refusals used the viewer's public failure handler. Typing into the selected control cleared each of the five simulated refusals in all three engines. No test submission was saved and no files were uploaded.
- Local fixtures used compiled components, simulated Salesforce services and stand-in Lightning controls. They exercised the seven layouts, both Split Hero flows, Studio preview, blocked Next and Submit, and repeated entries. In a closed Accordion the initial error and a later link both reached Cases → entry 2 → Subject, including the wide table. The minimum picked an eligible question, Add, or the visible heading. A hidden title falls back to the minimum message.
- The original repeat link briefly scrolled the inner frame by 306 px. After waiting for the resize it stayed at zero and the website received one position. Rapid advance followed by a blocked action was exercised at 0, 90 and 320 ms delays. The required staged upload focused the labelled question and Tab reached the upload control. A lookup showed one matching alert and a separate search status.
- The CSV records target coordinates, the active control, the next Tab where exercised and the observed scroll events. A position request can leave an already visible field in place. Browser scroll events can also reflect focusing, clamping or clicking. A Tab row tracks the previous target after moving away. The multi-link stress sequence uses cumulative event counts. Blank measurements were unavailable or inapplicable. The inline error flag detects the generic field message only. A lookup or repeat minimum owns its own message.

## Verification and remaining work

- Final Jest run passed 6,133 tests in 263 suites. Three timeouts under concurrent browser load on the first run cleared on rerun. The final run used three workers and a 30 s per-test timeout.
- The [repository checks](../../../../scripts/qa/iframe-check.md) passed the negative controls, the Chromium parent-only checks and 17 Chromium TestSite cases. The updated blocked-action check requires one position for an automatic iframe, a focused First name input and the full question with its error inside the visible area.
- Check-only `0Afhk000002zMSHCA2` and deployment `0Afhk000002zIdCCAU` succeeded for 14 Lightning component bundles. TestSite publication `08Phk0000097bMjEAI` completed. Retrieval `09Shk000004PbV7EAK` matched all 60 source files after normalizing line endings and outer whitespace. No Apex, schema, permissions, stored answer, submission key or published form changes.
- Still to check before expanding the pilot are physical phones, speech on a real screen reader, a configured guest lookup and required staged upload, and a manual signed-in Studio pass covering narrow panes, dragging, saving and publishing. Emulated touch and accessibility snapshots cover only part of that work. General submit failures without a corrective field belong to Release 3.
- For rollback use the fixed snippet for new visits. For a shared issue restore the affected bundles from `41dbed03`, republish TestSite and repeat the checks. Preserve existing forms and in-progress responses.

## Reference implementations

[Typeform's widget](https://github.com/Typeform/embed/blob/main/packages/embed/src/factories/create-widget/create-widget.ts) separates height changes from question navigation. The Final Forms listener also separates those signals and receives only a numeric position for a correction. [React Hook Form](https://github.com/react-hook-form/react-hook-form/blob/master/src/logic/createFormControl.ts) focuses an invalid input on submission. Here the form also has to preserve the chosen repeat key and wait for a panel or table to finish opening.
