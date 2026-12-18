# Submission retry verification

December 17, 2026 · `revclouddev` Developer Edition · [Runtime contract](../RUNTIME_NOTES.md#submission-retries)

**Close #69 for the tested release.** The deployed application kept one response for
each repeated attempt and accepted identical answers from two independent guest visits.
The [follow-up verification](#republished-form-warning) also confirmed the corrected guest warning.

## Deployment and automated checks

| Step | Salesforce job | Observed result |
| --- | --- | --- |
| Check-only validation | `0Afhk000002unCzCAI` | 467 tests passed, zero component errors |
| Quick deployment of the validated changes | `0Afhk000002v3XvCAI` | 19 of 19 components deployed |
| Public site publication | `08Phk000008wgfVEAQ` | TestSite completed the publish |
| Separate Apex run after deployment | `707hk00000UmGHc` | 468 passed, none failed or skipped |

The 26-class run reported 67% test-run coverage and 49% org-wide coverage.
Coverage of the six deployed production Apex classes ranged from 85% to 97%,
including 96% for `FinalSubmitReceipt` and 88% for `FinalSubmitService`.
This targeted run does not establish coverage for a managed package.

Before deployment, 606 focused viewer and guest tests passed. These included reconnects
where a replacement upload session succeeded or failed, and the initial upload failure
that must stop submission. The deployed Apex tests also exercised changed calculated
question IDs, edited answers, retries after republishing and confirmation-only misses.

## Live checks

| Scenario | Observation |
| --- | --- |
| Public Freeform with native uploads enabled | In a signed-out browser, submit once, reload, then submit the same text again with the optional file empty. Both visits showed confirmation. Two distinct responses had a Guest creator and the expected answer. |
| Unsent guest answer after publishing version 2 | Open version 1, enter text, publish version 2 and try twice from the old page. Both sends kept the answer and displayed an error. Neither created a response. Reload displayed the version 2 label. |
| Private Survey with a removed file | Using the deployed signed-in controller, upload and remove a synthetic text file, then submit. Submit again in a new transaction with a new upload session and the original key. Both calls and a subsequent confirmation-only lookup returned the same response ID. One answer remained and the removed file was gone. |
| Concurrent signed-in Freeform submissions | In three independent trials, send two, four and three requests respectively. Each request opened its own upload session. Each trial reused one key and had one stored answer. The first pair ran sequentially on Salesforce. Two retries overlapped in the second trial. In the last trial, the first two calls started 1 ms apart and overlapped for 246 ms. All three returned the same ID. |

These checks exercise correctness at low concurrency. They do not measure throughput.
The signed-in test simulated a lost reply by resending an accepted payload. The public
browser ran normal sends and stale-version refusals without interrupting the network.
Anonymous Apex cannot surface the edited retry's Aura exception directly. The deployed
controller tests verified that refusal and its message.

The temporary Freeform, Survey, three versions, five Freeform submissions, one Survey
response and upload row were removed after verifying their IDs and answers. The active
record checks returned zero. Test records had no customer mappings or notifications.

## Republished form warning

**Fixed and verified on December 17, 2026.** A guest could see “Files could not be
verified. Try again or reload the form.” even with no file selected. The viewer can
open a session for an optional attachment on Submit. Both [opening a session](../../../force-app/main/default/classes/FinalUploadStore.cls)
and [checking an existing session](../../../force-app/main/default/classes/FinalUploadFinalizeService.cls)
could reject the old version before the guest controller reported the version change.
Both now use the same reload warning. A verified retry of a saved response still
returns its original confirmation.

| Follow-up check | Salesforce job | Result |
| --- | --- | --- |
| Regression tests against the previous deployment | `0Afhk000002vDXFCA2` | Reproduced the file error when opening a session, submitting an empty session and submitting a valid staged file |
| Check-only validation with the fix | `0Afhk000002vDsDCAU` | All 470 tests passed |
| Quick deployment | `0Afhk000002vEJdCAM` | Four Apex classes and two test classes deployed |
| Guest, upload and receipt suites after deployment | `707hk00000UmRYO` | 96 passed, none failed or skipped |

In a signed-out browser, a guest typed an answer on version 1 and left the optional
attachment empty. After version 2 went live, both clicks on Submit showed “This form
changed. Reload it before submitting.” The original answer stayed visible until reload.
The new version opened with a blank field. Entering a fresh answer and submitting it
showed confirmation. Salesforce held exactly one guest response with the version 2
answer. Cleanup left zero active test forms, versions or submissions for this check.

All 574 viewer and guest host Jest tests passed. The additional upload and translation
suites passed 129 of 130 tests. The existing renderer text guard flags `calculated`,
`resultType` and `decimals` on base revision `3e4113a0` as well. The guard and the
properties read in each of its 25 scanned files were unchanged.

## Required questions on TestSite

The retry deployment included the older `finalTranslate` bundle to change one error
message. The deployed renderers already used `questionText()` from [#553](https://github.com/vjk88/forms/pull/553).
Rendering a required marker failed while validation still ran against the published
spec. That is why Next asked for a first name the respondent could not enter.

I restored the translation bundle from `15dea62a` with the retry message retained.
Check-only validation `0Afhk000002vjDlCAI` and the single-bundle deployment
`0Afhk000002vjNRCAY` succeeded. TestSite publication `08Phk000008xtryEAA` completed.
I compared the deployed helper, question defaults, English defaults, element renderer
and viewer with the combined source.

| Signed-out check | Observed result after publication |
| --- | --- |
| Five-step survey | Empty Next identified visible required questions. Correcting the answers unlocked step two. Back preserved the answers. Submitting all five steps saved one completed response with 26 answers. |
| Long Contact form | All seven required inputs appeared. Empty Submit identified them, and correcting them saved one Contact. |
| Contact with supporting files | Missing Last name blocked Send test. Two independent submissions succeeded, one without a file and one with a 69-byte text file. Only the latter Contact had the uploaded file. Its SHA-256 digest matched the local fixture. |

Salesforce stored a separate receipt with a populated payload hash for each of
the three submissions without a file. The native upload created an upload record.
The browser checks used normal sends. Automated checks simulated lost replies.
After checking the saved data, I removed the three test Contacts, the response
and its answers, the file, three receipts and the upload record. The active
record count for those fixtures returned to zero.

- Apex run `707hk00000UphhG` passed all 471 tests in 26 classes on `revclouddev`.
  These covered repeat attempts, edited answers, fresh keys, republishing,
  confirmation-only requests, and reconnects with selected or removed files.
- All 1,235 Jest tests in 90 focused suites passed. The renderer text guard now
  classifies the three calculation settings as non-text. The new guest viewer
  regression uses the actual required marker, blocks an empty send, preserves
  the answer and submission key on failure, and waits for success to show confirmation.

Before deploying a change to a shared LWC bundle, compare its exports with the
imports used by the target org's renderers. Deploy the compatible bundle from
the combined branch. After publishing, open the guest stepper and upload form,
trigger required errors, and verify the corresponding inputs can be completed.
