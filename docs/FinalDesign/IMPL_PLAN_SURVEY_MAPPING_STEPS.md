# IMPL PLAN: Surveys write through mapping steps; "Map to field" retires (DEFERRED 50)

Status: APPROVED 2026-12-04. PR A (slices 1, 2, 3, 5) = PR #520, deployed and org-checked. PR B (slice 4, status + Retry) built on `feat/mapping-status-retry`: `c/finalMappingStatus` on both record pages (new `Form_Response_Record_Page` is the response View page), `FinalMappingRetryController`, Retry granted by Form Builder Admin and Freeform Submission Admin.

## Why

Surveys have their own per-question "Map to field" (prefill + write-back onto the connected
record). Freeform has mapping steps (create / find-or-create / update, several objects) and
Autofill has prefill rules. Two systems write answers onto records; one is enough. Retiring Map to
field also removes DEFERRED 50 (text questions had no Map to field; empty lists gave no reason):
a step picks the target field first and takes any answer as its source.

## Owner rulings (2026-12-04, chat)

| # | Question | Ruling |
|---|---|---|
| R1 | Who the write runs as | **Same as freeform**: steps run as the app (system mode), the author decides. A guest on a personal record link can update that record when a step says so |
| R2 | Record-page prefill | **One source, "the record this survey is about"**: filled from the personal link OR the record page, whichever opened the survey. Used by Autofill and by steps |
| R3 | Failed record update | **Answers always save** (freeform D46). A failed step shows as a status on the response, with Retry |
| R4 | Existing mappings | **No migration code.** Org check 2026-12-04: only 3 QA surveys use it (below); rebuilt by hand |

Surveys using Map to field in the dev org (all QA fixtures):
- QA SO-4 Links: Name → `Applicant_Name__c` (guest prefill), Salary → `Desired_Salary__c`
- QA SO-4 Tier2: Name → `Applicant_Name__c` (guest prefill)
- QA Guest Alias Check (Claude): Name → `Applicant_Name__c` (guest prefill), Salary → `Desired_Salary__c`

## How it works after the change

**Builder.** The survey keeps its connected object ("the record this survey is about"); record
rules keep using it. No Map to field on any question. Prefill = an Autofill rule whose source is the
survey's record (each mapping keeps its own "allow for guests"). Write = a step on the Mapping tab,
e.g. "Update the record this survey is about: Rating → `CSAT__c`". Old Direction choices become:
Prefill + write = rule + step; Prefill only = rule; Write only = step.

**Respondent.** Prefill looks the same. Submit saves the answers first, always; the steps run in
the background like freeform.

**Server.** The mapping engine runs off survey responses (`Form_Response__c`) as well as freeform
submissions (`Form_Submission__c`). Survey answers and analytics are untouched.

## Where "the survey's record" comes from (and why it is trusted)

Steps run in system mode, so the record they update must never be a value the browser can
choose freely.
- **Personal link:** the server-verified `c__rt` token, as freeform's `$link.Id` today.
- **Record page:** the page's `recordId` reaches submit in `meta.recordId` (browser-supplied).
  The server accepts it only after the same row-level gate prefill uses today
  (`FinalSurveyObjectController.load`: the runner must be able to see the record) — see the
  open question O1. The same applies to the other two ways that setting is filled: a fixed Id
  typed in App Builder and the `c__surveyContextRecordId` URL parameter
  (finalFormViewer.js-meta.xml:40, finalFormViewer.js:882).
- **Guests** only ever get the token path.

The record is stored on the response in the existing `Related_Record_Id__c` /
`Related_Record_Type__c` (today only FinalLinkService.cls:377 sets them).

## Delivery (owner, 2026-12-04)
- **PR A = slices 1, 2, 3 and 5** in one pull request (they depend on each other).
- **PR B = slice 4** (status + Retry) on both the Freeform submission page and the new survey
  response page, after PR A.
- Retry rights: the existing custom permission `Freeform_Retry_Mapping` is also granted by
  **Form Builder Admin** (no new permission set).

## Slices

### PR 1: the engine runs on survey responses (Apex + metadata)
- `Form_Response__c` gains `Mapping_Status__c`, `Mapping_Message__c`, `Mapping_Attempts__c`,
  `Mapping_Run_At__c`, `Created_Records__c` (same definitions as on `Form_Submission__c`);
  permission sets updated.
- New `FinalFormResponseTrigger` (before insert / after insert / after update), the same three
  calls as `FinalFormSubmissionTrigger`; `FinalMappingTriggerHandler` works on either object
  (status, queueing, capacity, Ready for Retry).
- `FinalMappingService.run` loads either a submission or a response: answers from
  `Form_Response_Answer__c`, the link record from `Related_Record_Id__c`.
- `FinalSubmitService.runSurvey` takes the verified link record (the 5-arg path freeform already
  uses) and the gated record-page id; writes them to `Related_Record_Id__c`.
- **Removed:** `applyMappedWriteback` and its USER_MODE update inside the survey savepoint.
- `FinalMappingValidator` (Publish) accepts surveys; for a survey, `$link.Id` means the survey's
  record and its object is the connected object.
- Tests: the freeform mapping suites re-run against a survey response; the survey writeback tests
  are replaced by step-based ones.

### PR 2: Autofill reads the survey's record (viewer + Apex)
- For surveys, the Autofill link source is labelled "The record this survey is about" and fills
  from the token OR the record page (signed-in only; read via LDS under the user's own access, as
  authenticated Autofill does now).
- **Removed:** the prefill half of `getRecordContext` / `getPrefill` (rule verdicts stay),
  `guestPrefillFields` and its callers in `FinalAutofillService` and `FinalGuestContextService`,
  `mappedFields`.

### PR 3: Studio
- The Mapping tab, rail summary and Publish "Go there" open for surveys (today gated by
  `isFreeform`, finalFormStudio.js:1201, 3845; finalFieldPalette.js:252, 272, 392).
- **Removed:** the Map to field block, Direction and "Prefill in guest links" from
  `finalPropertyPanel`; the studio's `mappingchange` / `mappingmodechange` /
  `guestprefillchange` handlers; `compatInputTypes` and `mappedElements` from
  `c/finalSurveyMapping` (`pruneRecordRules` stays). The describe roster stays for record rules.
- Changing the connected object: the warning lists steps and Autofill rules that point at the old
  object instead of mapped questions.
- The 3 QA surveys rebuilt as rules + steps.

### PR 4: status + Retry on the response (owner add, 2026-12-04)
Today nothing shows an operator why a mapping failed, and the Retry button promised by
FREEFORM_F2_MAPPING_SPEC 8.1 (D42) was never built: the custom permission
`Freeform_Retry_Mapping` exists, but there is no `FinalMappingRetryController` and
`finalSubmissionReader` shows no status. The only retry today is hand-editing `Mapping_Status__c`
to Ready for Retry.
- New shared `c/finalMappingStatus` (record page): status, `Mapping_Message__c`, last run time,
  records created (links), and **Retry mapping** when the status is Failed or Ready for Retry.
- New `FinalMappingRetryController.retry(recordId)` per spec 8.1: server checks the custom
  permission, that the caller can see the row (user mode), and the status; then runs
  `FinalMappingService.run` now, under the same row lock as the queued path.
- Placed on the Freeform submission record page and on a new survey response record page
  (`Form_Response__c` View override).
- Verified in the org: a validation rule rejects a step → the response shows Failed and the
  rule's message → the cause is fixed → Retry mapping → Done, record updated.

### PR 5: docs
- SURVEY_OBJECT_SPEC: the Map to field / Direction / guest-prefill sections marked superseded by
  this plan. DEFERRED 50 closed with the PR numbers.

## Verification
Jest + Apex per PR; org checks on the **Studio host** (`/apex/FinalStudio`), a **record page**
(prefill from the page's record, step updates it), a **guest personal link** after
`sf community publish` (prefill with guest-allowed mappings only; step updates the link's
record), and a validation-rule rejection (response saved, status Failed, Retry works).

## Open questions
- **O1. Resolved 2026-12-04 (owner): survey mapping writes ALWAYS run in system mode.** No edit-rights
  check on the person. A browser-supplied record Id (the viewer's `surveyContextRecordId`
  setting: `{!recordId}` on a record page, a fixed Id typed in App Builder, or the
  `c__surveyContextRecordId` URL parameter) is accepted only when the person can **see** that
  record (owner, same day): the check prefill already uses, so a hand-edited URL cannot point a
  step at any record in the org. A refused Id = no survey record (steps that need it skip).

No open questions left.
