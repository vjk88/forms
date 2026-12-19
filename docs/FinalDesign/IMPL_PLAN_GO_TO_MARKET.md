# Go-to-market implementation plan

**December 5, 2026 · Proposed launch scope: short Salesforce intake forms and feedback surveys, for employees and public respondents.**

The owner confirmed that builder and employee access, retry-safe submissions, and retired-form checks are complete. Their implementation is in commits `2dce9de9` and `bc7ca619`. The requested release work is the public link, per-form results buttons, and one starter Salesforce report with a chart. [Implementation and live QA](qa/FINAL_COMPONENT_JOURNEY_REVIEW_2026-12-04.md)

## 2. Give every published public form a usable URL

**Owner:** Settings, Studio and invitation flows. 

1. Add a **Public form page** setting to the existing org settings. Store the HTTPS address of the deployed guest-host page, including any site path prefix. Use the existing manage-settings permission for edits. Provide an **Open test form** action and a link to the existing site setup instructions. The live check is a signed-out browser opening a known public form. [Settings controller](../../force-app/main/default/classes/FinalSettingsController.cls) · [Guest host setup](GUEST_SITE_SETUP.md)
2. Use one URL builder for generic and personalized links. Keep existing Flow outputs for the token and query string, and add a full URL output. Update both the record invitation and Autofill link panels so **Copy link** copies an address the recipient can open. A missing host should leave existing invitation integrations usable and tell a Studio author where to finish setup. [Flow invitation contract](../../force-app/main/default/classes/FinalSurveyLinkInvocable.cls) · [Record link panel](../../force-app/main/default/lwc/finalRecordLinkPanel/finalRecordLinkPanel.html) · [Autofill panel](../../force-app/main/default/lwc/finalAutofillPanel/finalAutofillPanel.js)
3. Show **Open live form** and **Copy public link** after publishing a public form and when reopening it in Studio. Make private, archived and unconfigured states explicit. Preserve custom site paths and encode parameters once. Show a copy fallback if clipboard access fails.

**Done when** a second builder publishes a second form, copies its link without editing the URL, and a signed-out phone user submits it. Verify a generic link, a personalized link to the intended record, an expired or revoked tracked invitation, and a private form. Confirm existing Flow consumers still receive the original query-string output.

## 3. Take the form owner from submission to result

**Owner:** Forms library and reporting.  Deliver in two independently testable changes.

**3a. Results from the library.** Add an action to each form row. **Survey responses** should open the responses for that form across versions. **Freeform submissions** should open its submissions and link to the existing reader. Classic Forms write directly to business objects, so label their action **Open Cases**, **Open Contacts**, or the configured object label, and explain that it opens the object's records. A form-specific classic history would need additional provenance. Respect Salesforce sharing in list queries, counts and record links. Include empty results and archived forms. [Forms library](../../force-app/main/default/lwc/finalFormsLibrary/finalFormsLibrary.html)

**3b. One starter report with one chart.** Build the report in Salesforce Report Builder using the Survey Responses with Answers report type. Use a simple grouping with an accurately labelled measure, add the chart to the report, save it in Survey Analytics, and retrieve that report's metadata into source.

**Done when** a builder can open the selected survey's responses or a freeform's submissions across versions, view individual records, and run the saved starter report with its chart. Verify a form with zero results and a user with restricted record access.

## 4. Resolve the remaining launch criteria

| Work | Delivery and exit evidence |
| --- | --- |
| Classic response cap · existing must-ship item 20 | Keep this on the launch list unless the owner explicitly narrows the criterion. If retained, expose the limit for classic creates and count successful submissions across versions under the existing form lock. Define the starting point when enabling the cap on a previously published form. Count a successful new submission once. Exclude edits, previews, failed saves and replays. With one place left and two distinct simultaneous submissions, exactly one should succeed. [Availability ledger](DEFERRED.md) |
| Respondent accessibility | Use the corrected contrast and focus work as the starting point. Remeasure the affected supplied themes and exercise a keyboard-only and screen-reader journey at mobile and desktop widths. In a form with several errors, announce a useful summary, move focus to the first actionable question and avoid repeating every error aloud. Include matrix controls and the error link on a hidden step. Record measurements and assistive-technology observations against the product's stated target. [Product brief](../../PRODUCT.md) · [Journey QA](qa/FINAL_COMPONENT_JOURNEY_REVIEW_2026-12-04.md) |

## 5. Sequence the features that depend on the buyer

| Trigger | Next implementation |
| --- | --- |
| Intake teams need confirmation by email | Start with one working record-triggered Flow example for an owner alert and a respondent receipt. Use an opted-in respondent email field and a known submission source. Verify retries and unrelated record edits send no extra mail. Add per-form Studio configuration if pilot admins repeatedly need help setting this up. |
| Conditional evidence or consent is part of the sale | Complete server-side visibility, conditional required rules and custom comparisons using shared test fixtures with the viewer. Include parent page/section visibility and repeat rows. Test both rejected missing evidence and a legitimately hidden question. [Validation plan](IMPL_PLAN_SERVER_VALIDATION.md) |
| Customers need to leave and return to long applications | Deliver opt-in Save & Resume with a draft bound to its form version, expiring resume access, and explicit handling of staged uploads. Test resume from a second browser, expiration, republish, and final submission exactly once. [Ledger item 2](DEFERRED.md) |
| Customers manage hundreds of forms | Add stable cursor pagination to the library's current and archived filters. Verify that forms older than the first 200 remain reachable, including rows with equal modification times. [Library query](../../force-app/main/default/classes/FinalStudioController.cls) |
| A deal requires payment, signed documents, or an embedded Flow screen | Scope that workflow separately. Reuse the existing milestone plans for submission PDFs, payments and document generation. Pair signatures with consent and a signed-record audit trail. For Flow screens, use the existing hosting plan and prove the saved-record and submitted outputs. [Documents and payments](PLAN_DOCUMENTS_AND_PAYMENTS.md) · [Flow hosting](IMPL_PLAN_FLOW_AND_PUBLIC.md) · [Signatures, item 54](DEFERRED.md) |

## Self-service launch decision

Have an admin unfamiliar with the app publish a Case intake form and a short feedback survey. An employee submits the Case. A guest follows a copied link on a phone. The admin finds the Case, reads the response, shows the correct topic score, and identifies a failed mapping. QA repeats a lost-confirmation save and an open-tab save after archive, and records the resulting Salesforce counts. Launch when this walkthrough passes on the intended release revision and the classic-cap criterion has either passed or received an explicit scope decision.
