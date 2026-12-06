# Whole-app review, 2026-12-01

Read-only review of the live stack (`final*` LWC, `Final*` Apex). Nine Sonnet reviewers, one per
area, at most four at once. Every finding was then opened and checked by hand against the code,
the spec docs and [DEFERRED.md](../../DEFERRED.md). Nothing was fixed, deployed or committed.

## Status as of 2026-12-06 (checked against `main` at #531)

Every row below now carries its status after the arrow in the Verdict column.

The `revclouddev` check-only run `0Afhk000002cno9CAA` reproduced 4-1 and verified the site guest’s access for 1-8. #529 then widened the 4-1 fix from Date fields to every typed field (number and date/time answers failed the same way) and hardened 1-8.

#530 (2-5, 2-6, 6-5) was deployed to `revclouddev` together with the parts of #527 that had only been check-validated: 727 Apex tests across 46 test classes and the full jest suite (5116) pass. #530 also added #529's `.viewer-empty` to the text-contrast inventory, which had left one jest test red.

| Status | Count | Items |
|---|---:|---|
| ✅ Fixed | 40 | 36 through #529, 2-5, 2-6 and 6-5 in #530, and 3-3 in #531 |
| ➖ Moot | 2 | 2-4, 9-2: survey Map to field was retired (#520), so the code they pointed at no longer runs |
| Not reproducible in `revclouddev` | 1 | 4-5, a raw error from a current-user lookup filter |
| Closed | 1 | 5-6, unsupported legacy match source absent from saved versions |
| Not a defect | 12 | Unchanged |

### Fixed

| Item | What was wrong | PR |
|---|---|---|
| 1-1 | Guests saw survey "Map to field" field names | #504, guest leak round 2 #505–#508 |
| 1-2 | Guests saw `record:Field__c` paths in show/hide rules | #504 (opaque `rN` aliases) |
| 1-3 | Guests saw the lookup config (object, fields, filters) | #504; guest search #477, #515 |
| 2-1 | Emptying a field on a record page didn't clear it | #500 |
| 2-2 | A retried Form/Survey submit could save twice | #522 (`FinalSubmitReceipt`) |
| 2-3 | A signed-in user could submit against a draft version | #522 (`requirePublishedVersion`) |
| 5-2 | No screen to see or retry a failed mapping run | #521 (Record updates panel + Retry) |
| 5-3 | A run stuck on Queued couldn't be retried | #522 (`Mapping_Job_Id__c`, stop + retry) |
| 6-1 | Record page: a "will be deleted" row from record A broke saves on record B | #503 |
| 6-3 | "Show when Consent = false" ignored an untouched checkbox | #513 |
| 6-4 | Fast language switch could show French but save German | #522 |
| 6-2 | A question hidden by a rule still drove other rules (a follow-up to a question you can't see) | #525 (owner ruling: a hidden answer drives nothing) |
| 7-1 | Two Publishes in the same second gave two active versions | #511 |
| 7-2 | Two authors' autosaves silently overwrote each other | #512 (stale tab + Reload) |
| 7-3 | Big forms couldn't be cloned, exported or imported | #502 |
| 7-4 | Clone/import lost every translation | #502 |
| 7-5 | An archived form could still autosave and publish | #509 |
| 7-6 | Publish passed with a deleted bound field; answers dropped at submit | #510 |
| 9-1 | Flow minting 200 tracked links died at ~75 | #501 |
| 9-4 | Guests could post thousands of fake matrix rows | #514 |
| 7-8 | Opening another form by URL within ~1 s lost the last edit | #526 (saves the form you leave first; toast if that fails; live-checked) |
| 1-6 | A malformed address-details call used up a guest pick | #527 (validated before the spend) |
| 1-7 | 7 guest refusal tests passed on any refusal | #527 (exact public message asserted) |
| 4-3 | Late lookup replies refilled old results | #527 |
| 4-4 | A lookup stayed red after its filter answer was changed back | #527 (also across page moves) |
| 4-6 | Blanket "required lookup on a public form" Autofill publish block | #527 (removed; per-question guest warning stays) |
| 5-1 | Row-mode search on an unfilterable/unreadable field passed publish | #527 (same user-mode `LIMIT 0` probe as typed) |
| 5-4 | No guest test for the mapping job | #527 (real site-guest submit, two linked Contacts) |
| 6-6 | "equals 10" never matched "10.0" | #527 (number questions only; text stays exact) |
| 6-7 | Rules hiding every page left a blank form with Submit | #527 ("No questions apply", no Submit) |
| 7-9 | Old forms with no `form.type` couldn't be cloned/exported | #527 |
| 8-1 | Design panel judged contrast on old theme colours after a re-save | #527 |
| 4-2 | A link to a deleted record opened as "applied" with a blank form | #528 (shows unavailable; submit re-checks and saves WITHOUT the record, invitation still marked used) |
| 9-3 | A damaged import package showed a null-pointer error | #528 (names the bad page/section/element) |
| 4-1 | A respondent's date (or number, or date/time) answer in a lookup filter emptied search and refused submit | #529 (answers bind as the field's type) |
| 1-8 | The signed-in address endpoint relied on the guest profile not reading forms | #529 (guests refused outright; they use the capped guest endpoint) |
| 2-5 | Imported Freeforms with repeat groups could exceed the answer-row budget | #530: counts the answer rows across the submission, including matrix rows |
| 2-6 | An unbound answer could satisfy a classic repeat minimum while saving zero children | #530: requires a new entry to contain a savable child-field answer to count toward the minimum |
| 6-5 | An Autofill replacement left the old choice selected, and Back hid a saved “Other” answer | #530: reconciles choices with the current answer and restores “Other” on remount |
| 3-3 | Two files of one pick arriving at once could both try to create the upload record; one was refused | #531 (on the duplicate, the file joins the record the other file created) |

### Still to fix

**Real minors:** none left.

**Nothing left open.** 3-3 was never seen live; #531 makes the race harmless (the losing file joins the record the other file created).

**Before Security Review:** 3-1 is "not a defect" by owner ruling, but the old base64 upload path
still refuses executables while the new one doesn't. Worth one look.

## Original review summary

| # | Area | Findings | Real | Not a defect | Unsure | Already known | Sonnet tokens |
|---|------|---------:|-----:|-------------:|-------:|--------------:|--------------:|
| 1 | Guest / public site | 8 | 5 | 2 | 1 | 0 | 199,674 |
| 2 | Submit + answer store | 6 | 2 | 0 | 3 | 1 | 168,206 |
| 3 | Uploads | 5 | 0 | 4 | 1 | 0 | 128,077 |
| 4 | Lookups + Autofill + link prefill | 7 (+2 repeats of area 1) | 4 | 1 | 2 | 0 | 269,284 |
| 5 | Freeform mapping | 7 | 2 | 2 | 1 | 2 | 170,729 |
| 6 | Viewer runtime | 7 | 4 | 0 | 3 | 0 | 231,166 * |
| 7 | Studio + publish / versions / import-export | 10 | 8 | 2 | 0 | 0 | 177,849 * |
| 8 | Themes / design engine | 2 | 1 | 1 | 0 | 0 | 117,986 * |
| 9 | Surveys, translations, links | 4 (+1 repeat of area 6) | 4 | 0 | 0 | 0 | 239,828 |
|   | **Total** | **56 unique** | **30** | **12** | **11** | **3** | **≈1.70M** |

\* These three reviewers hit the 5-hour usage limit partway through and were resumed. The token
figure is what the completion notice reported. It may leave out the first leg, so read the total
as a floor. The themes pass is **partial**: it never traced the Design panel's write paths or the
whole token build.

**No blockers.** By severity, the 30 real items are **13 should fix** and **17 minor**.
Three findings were raised twice, by two reviewers each:
- The guest lookup config leak was found by areas 1 and 4.
- The survey mapping leak was found by areas 1 and 4.
- The language-switch race was found by areas 6 and 9.

Each is counted once.

**False-positive rate this round: 12 of 56 (about 21%)** were not defects. Most of these were
already decided by an owner ruling or a plan:
- No executable blocklist on uploads.
- Fixed address-search caps.
- Strict picklist values in mapping.

**DEFERRED gap found:** the Freeform mapping Retry button and reader (milestone M7) were deferred
by the owner ([IMPL_PLAN_FREEFORM_F2.md:8759](../../specs/IMPL_PLAN_FREEFORM_F2.md)), but the item
is not on DEFERRED.md. See 5-2.

**What was not covered:**
- No Apex tests ran. Some reviewers ran jest suites: areas 1 and 2 report 104 and 46 passing tests.
- Nothing was checked in the org.
- Partly read:
  - Property panel wrong-element writes.
  - `finalRuleEditor` output vs the runtime.
  - `FinalFormCreateController`.
  - Most of the Design panel.
  - Several smaller viewer layouts.

Verdict key:
- **Real:** I opened the cited code and it does what the finding says.
- **Not a defect:** the reason is given.
- **Unsure:** the row says what would settle it.
- **Known:** already listed somewhere.

---

## 1. Guest / public site

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 1-1 | should fix | **Real** → ✅ Fixed #504 (+#505–#508) | `classes/FinalGuestController.cls:885-899` (`projectForGuest` element loop) | Anyone opening a public **survey** can read, in the page's data, the object and field API name behind every "Map to field" question (`el.mapping.object/field`). This breaks "guests never see field API names". The viewer only reads `el.mapping` for signed-in record context. Guest writeback is tabled (DEFERRED 28), so removing it is safe. | Delete `el.mapping` in the guest projection. Add a survey fixture to `FinalGuestControllerTest`. |
| 1-2 | should fix | **Real** → ✅ Fixed #504 | same method, which never touches `visibility` / `validation[].when` | Every guest gets each show/hide rule that reads the linked record, as `source: 'record:Applicant_Name__c'` (or `record:Account.Type`). With a personal link, the `ruleFacts` keys carry the same path (pinned by `FinalGuestLinkTest.cls:188`). | Swap each `record:` source for an opaque alias (`record:r1`) in the projection. Build the fact keys from the same alias map in `FinalGuestContextService`. |
| 1-3 | should fix | **Real** (also found by area 4) → ✅ Fixed #504 (+#477, #515) | same method, never touches `el.lookupConfig` | A public form with a lookup question exposes the searched object, its display and search fields, and the filter column paths. | Send guests a stub: `allowGuest` plus the `$field.` filter values the viewer needs (`finalFormViewer.js:311`) and the target object only if the widget needs it (`finalElementRenderer.js:561`). The server already re-reads the real config from the published spec. |
| 1-4 | minor | Not a defect | `FinalGuestController.cls:314-330` | A script can mint fresh tickets to dodge the per-ticket address-search caps. | Accepted design. The org-wide 3,000/hour ceiling is the planned backstop ([IMPL_PLAN_ADDRESS_INPUT.md:110-113](../../IMPL_PLAN_ADDRESS_INPUT.md)). |
| 1-5 | minor | Not a defect | `FinalAddressGuestGuard.cls:21-22` | A form with more than 5 address picks per visit loses search after the 5th pick. | The caps are fixed by the plan. It fails closed, so people type the address instead. |
| 1-6 | minor | **Real** → ✅ Fixed #527 | `FinalGuestController.cls:397` | A malformed address-details call uses up one of the caller's own 5 picks before it is refused. | Validate the input, then spend. |
| 1-7 | minor | **Real** → ✅ Fixed #527 | `FinalGuestControllerTest.cls:251, 289, 311, 325` (+482) | The guest refusal tests catch any error and `assert true`, so they would still pass if the refusal broke for an unrelated reason. | Assert the exact message for each case. |
| 1-8 | minor | Not reproducible in `revclouddev` → ✅ Hardened #529 | `FinalAddressController.checkQuestion`, `Final_Address_Search` | The active `TestSite Profile` guest had no grant to the signed-in controller and no read grants on `Form__c` or `Form_Version__c`. | A check under the actual guest confirmed it could see no records of either type. This verdict applies to the tested org configuration. |

## 2. Submit + answer store

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 2-1 | should fix | **Real** → ✅ Fixed #500 | `FinalSubmitService.cls:3160` (`buildRecord` skips nulls), with `coerce('')` → null at `:3173` | On a record page in edit mode, someone empties Phone and saves. "Saved", but the old phone number stays. Related-list rows clear correctly (`:1097`); the main record never does. | On the update branch, write null for a bound field that was sent empty. FLS stripping still applies. Add a test. |
| 2-2 | should fix | Known → ✅ Fixed #522 | `FinalSubmitService.cls:1490` (only Freeform reads `submissionKey`); `finalFormViewer.js:4833` comment | A Form or Survey submit that saves but loses its reply, then gets retried, stores a second record. | Already noted in DEFERRED 53: "zero-file survey/classic retries are not replay-safe (separate item)". It has no number of its own. The viewer comment promises more than the server does. |
| 2-3 | minor | **Real** → ✅ Fixed #522 | `FinalSubmitController.cls:130-137` | A signed-in user who passes an explicit `versionId` can submit against a draft or an old version (drafts load by `c__versionId`; see DEFERRED 71). Writes stay in user mode, so this is a data-integrity issue, not extra access. | Require `Is_Active__c = TRUE` when a `versionId` is given. |
| 2-4 | minor | Unsure → ➖ Moot (#520 retired survey writeback) | `FinalSubmitService.cls:1904` (`s.abbreviate(max)`) | Survey writeback to a very short text field (fewer than 4 characters) may throw, and a long value gets "..." stamped into the field. | **Settle:** anonymous Apex `'CA'.abbreviate(2)`. If it throws, use `left(max)`. |
| 2-5 | minor | Confirmed → ✅ Fixed #530 | `FinalSubmitService.runFreeform`, `buildAnswerRows` | Import accepts Freeform repeat groups. Every answered question can add a stored row, even when each group stays under its entry limit. None of the 41 populated Freeform versions checked in `revclouddev` had repeats. | Count the actual answer rows across the submission and return the existing “too many entries” message when the budget is exceeded. |
| 2-6 | minor | Reproduced in `revclouddev` → ✅ Fixed #530 | `FinalSubmitService` classic repeat counting and child writes | In an imported classic group with Min 1, answering only an unbound Note saved the parent with zero Cases. Answering the bound Case Subject saved one Case. | For new classic entries, apply the minimum to rows that can create a child. |

## 3. Uploads

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 3-1 | should fix (as raised) | Not a defect | `FinalUploadValidation.cls:30` | With no "Allowed file types", a guest can upload `.exe` / `.html`, which then gets AllUsers sharing. | Owner ruling 2026-11-23: "nothing is blocked by the app" ([IMPL_PLAN_GUEST_FILE_UPLOAD.md:117](../../specs/IMPL_PLAN_GUEST_FILE_UPLOAD.md)). **Worth one more look before Security Review:** the old base64 path still refuses executables (`FinalSubmitService.cls:2910`), so the two paths disagree. |
| 3-2 | minor | Not a defect | `FinalUploadService.cls:52-75` | A file picked after "cancel" lingers. | The hourly cleanup removes it. |
| 3-3 | minor | Never seen live → ✅ Fixed #531 | `FinalUploadGuard.resolve`, `FinalUploadStore.insertAttempts` | Two first-file transactions could both try to create the upload record. The live guest multi-pick saved every selected file on one record. | Keep open pending a native multi-pick failure tied to a duplicate first insert. See [DEFERRED item 53](../../DEFERRED.md). |
| 3-4 | minor | Not a defect | `FinalUploadPolicy.cls:14-40` | Signed-in respondents have no default size or count limits. | A documented decision. |
| 3-5 | minor | Not a defect | `FinalUploadCleanupScheduler.cls:4` | Batch scope 1 is "slow". | The plan asks for small scopes. One hourly run drains the whole query (no LIMIT), so a backlog does not pile up. |

## 4. Lookups + Autofill + link prefill

(Its findings on `lookupConfig` and survey `mapping` leaks are 1-3 and 1-1.)

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 4-1 | should fix | Confirmed in `revclouddev` → ✅ Fixed #529 | `FinalLookupService.compile` | A date cutoff worked as a fixed value. The same cutoff supplied by a respondent returned zero search results and submit refused a qualifying selection. | Bind the respondent’s answer as a Salesforce Date when the filter targets a Date field. The regression covers records before, on, and after the cutoff and verifies submit accepts the boundary date. |
| 4-2 | minor | **Real** → ✅ Fixed #528 | `FinalGuestContextService.cls:186` (returns the `empty` map built at `:58`, which has no `recordFound`), `FinalLinkService.cls:97` | A personal link to a **deleted** record opens as "applied" with a blank form. A survey response is then stamped with a record that no longer exists. | Add `'recordFound' => false` to that early return. Add a test. |
| 4-3 | minor | **Real** → ✅ Fixed #527 | `finalLookup.js:274-279` (short-term branch), `:353` (`handleClear`), `:442` (`_choose`) | Type "ab", then backspace to "a". The late reply for "ab" refills the list. After a pick, a late reply reopens stale rows on the next focus. | Bump `_generation` in those three places. |
| 4-4 | minor | **Real** → ✅ Fixed #527 | `finalLookup.js:66-75` | Change a controlling answer and the chosen record goes red ("no longer fits"), which blocks Submit. Change the answer back and it stays red until Clear. | Clear the stale mark when the filter key returns to the key at pick time, or when the value is cleared. |
| 4-5 | minor | Not reproducible in `revclouddev` | `FinalLookupService.verify`, `loadUserValues` | Minimum Access resolved `$User.Alias` and returned an empty result for `$User.Profile.Name`. Standard User and System Administrator resolved both. The TestSite guest was blocked before a User query. | All four profile checks completed without a raw error in check-only run `0Afhk000002cpwPCAQ`. |
| 4-6 | minor | **Real** → ✅ Fixed #527 | `FinalAutofillValidator.cls:76` (early return) vs `:141-158` | A public form with a required lookup publishes fine until the author adds *any* Autofill rule; then publish is refused. | Owner call: this check may be obsolete since guest lookups (`allowGuest`) shipped. Either remove it or move it before the early return. |
| 4-7 | minor | Not a defect | `autofillEngine.js:76, 102` | A dead fallback (`initialDefaults = {}` is always truthy). | No behaviour difference: the viewer copies `staticDefaults` back itself (`finalFormViewer.js:1498`). |

## 5. Freeform mapping

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 5-1 | minor (raised as should fix) | **Real** → ✅ Fixed #527 | `FinalMappingValidator.cls:638-686` vs typed mode `:893-950` | A row-mode search condition on a field that can't be filtered (long text) or that the author can't read passes publish. Then every submission fails, or it matches in system mode against a value the author never saw. Downgraded because the Studio picker offers only filterable fields (`finalFieldPicker.js:13`). This is reachable by import, a hand-edited spec, or a field changed after publish. | Run the same `LIMIT 0` user-mode test query the typed mode uses, or check `isFilterable()` / `isAccessible()` per row. |
| 5-2 | should fix (doc) | Known, **but not on DEFERRED** → ✅ Fixed #521 | `FinalMappingService.cls:5-6` names a `FinalMappingRetryController` that doesn't exist; the `Freeform_Retry_Mapping` permission is unused | An admin has no screen to see or retry a failed mapping run, only a hand-edit of `Mapping_Status__c`. The owner deferred M7 ([IMPL_PLAN_FREEFORM_F2.md:8759](../../specs/IMPL_PLAN_FREEFORM_F2.md)). | Add M7 to DEFERRED.md and fix the stale class comment. |
| 5-3 | minor | Known → ✅ Fixed #522 | `FinalMappingRules.cls:23-32` | A run stuck on Queued after a limit error can't be retried from any screen. | Spec D43 accepts it; it rides on 5-2. |
| 5-4 | minor | **Real** → ✅ Fixed #527 | `FinalMappingServiceTest`, `FinalMappingTriggerTest`, `FinalMappingLinkTest.cls:325` | In production the mapping job runs as the site guest, but no test runs it as one. A guest-only regression would pass every test. | One `System.runAs(guest)` test that submits and asserts Done plus the records. |
| 5-5 | minor | Not a defect | `FinalMappingService.cls:34-45` | Two tabs submitting at the same moment can each create a Contact. | Two tabs are two real submissions; same-tab repeats share the D15 key. Duplicate rules are the platform's answer. |
| 5-6 | minor | Closed | `finalMappingModel.foldMatch` | The historical editor produced only answer sources, and publish required one. Unsupported hand-authored JSON can still lose a legacy source on edit. | Checked all 235 visible versions in `revclouddev`, including drafts and archives. Of 205 populated specs, three matches had a legacy answer source and one draft had a field with no source. Zero had a non-answer source. |
| 5-7 | minor | Not a defect | `FinalMappingRules.cls:209-215` | An unrestricted picklist still rejects values that aren't listed. | Strict on purpose: it is a publish blocker in the spec ([FREEFORM_F2_MAPPING_SPEC.md:477](../../specs/FREEFORM_F2_MAPPING_SPEC.md)). |

## 6. Viewer runtime

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 6-1 | should fix | **Real** → ✅ Fixed #503 | `finalFormViewer.js:831` (`_listDeletes`, never reset); `_prepareEditMode` `:2228-2300`; payload `:4864-4873` | On a record page, mark a related row "Will be deleted" on record A, then move to record B (same component reused). Save on B fails with "no longer exists" for a row that isn't on screen, and keeps failing until reload. | In `_prepareEditMode`'s switching branch, reset `_listDeletes`, `_sentKeys`, `_repeatKeys`, `_lookupStale`, `_lookupLabels` and `_serverFieldErrors`. |
| 6-2 | should fix | Unsure (owner call) → ✅ Fixed #525 (owner ruled: hidden drives nothing) | `finalFormViewer.js:2856` (`_ruleCtx.getValue` reads the stored answer) | Q1 is hidden by a rule but keeps its answer (PR 269). Q2 "shown when Q1 = Yes" stays visible: a follow-up to a question the person can't see. The server gets Q2 without Q1. | **Settle:** an owner ruling on whether hidden questions should drive other rules. If not, return "no answer" for a hidden source (with cycle protection). |
| 6-3 | should fix | **Real** → ✅ Fixed #513 | `finalExpressionEngine.js:129`; no checkbox seeding in `autofillEngine.js:204-236`; `finalRuleEditor.js:77-80` | "Show X when *Consent* equals false" doesn't fire until someone ticks and then unticks the box. An untouched checkbox is "no answer", not false, yet the editor offers only equals / not-equals because "a checkbox is never null". | Treat a blank checkbox as false in `ruleMatches` for checkbox sources (not yes/no, where blank really means unanswered). |
| 6-4 | minor | **Real** (also found by area 9) → ✅ Fixed #522 | `finalFormViewer.js:1152-1162` | Switch language to French and quickly to German. The screen can show French while the response is saved as German (`meta.lang`). | Take the sequence number before `await loadLanguage`, and bail out after it if it is stale. |
| 6-5 | minor | Reproduced in Jest → ✅ Fixed #530 | `finalElementRenderer.js` | An Autofill rule set to always replace could update the answer while the old choice stayed selected. Returning to a page hid the saved “Other” text. Late link prefill already protects a manual edit. | Update the selection when the parent supplies a new answer and restore the “Other” input from its saved value on remount. |
| 6-6 | minor | **Real** → ✅ Fixed #527 | `finalExpressionEngine.js:125-147` | Rule matching is inconsistent: "equals" is case-sensitive but "contains" isn't, and "equals 10" on a number never matches "10.0". | Compare numerically for number sources; pick one case rule. |
| 6-7 | minor | Unsure → ✅ Fixed #527 | `finalFormViewer.js:2965-2996` | If rules hide every page there is no Submit button. | **Settle:** whether any real spec can do this. Showing Submit when no page is visible is a one-liner. |

## 7. Studio + publish / versions / import-export

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 7-1 | should fix | **Real** → ✅ Fixed #511 | `FinalSpecController.cls:179-234` (no lock); `Version_Number__c` not unique | Two authors press Publish within the same second. Two versions are both active with the same number, and which one respondents get is arbitrary. | Start `publishSpec` with `SELECT Id FROM Form__c WHERE Id = :formId FOR UPDATE`, as submit already does (`FinalSubmitService.cls:1705`). |
| 7-2 | should fix | **Real** → ✅ Fixed #512 | `FinalStudioController.cls:159-205`; `finalFormStudio.js:3638` | Two authors open the same form; each autosave replaces the whole draft, and one person's edits vanish without a word. The owner's "last write wins" ruling (IMPL_PLAN_RECORD_PAGE_EDIT D1) covers record edits, not Studio drafts. | Send the loaded draft's stamp with `saveDraft`, refuse when it has moved, and offer reload or overwrite. |
| 7-3 | should fix | **Real** → ✅ Fixed #502 | `FinalSpecTransferService.cls:6, 52, 121` (131,072) vs `FinalSpecStore.cls:9` (393,216) | A large form (131k–393k characters) saves and publishes, but Clone, Export and Import fail with "exceeds 131,072 characters". | Use `FinalSpecStore.MAX`. |
| 7-4 | should fix | **Real** → ✅ Fixed #502 | `FinalSpecTransferService.cls:129-213` (`rewriteStructure`); keys `el:<id>` / `page:<id>` in `finalTranslate.js:484-509` | Clone or import a translated form: the copy has **no translations**, because every element gets a new id and the translation keys still point at the old ones. | Remap the `el:` / `page:` / `sec:` key prefixes through `freshIdByOld` in `translations` and `translationSources`. |
| 7-5 | should fix | **Real** → ✅ Fixed #509 | `FinalSpecController.cls:240-248`, `FinalStudioController.cls:159` (only `loadStudio:37` checks) | Archive a form while its Studio is open in another tab. That tab keeps autosaving, and Publish flips it back to Published without the restore flow. | Refuse publish and save-draft when `Status__c = 'Archived'`. |
| 7-6 | should fix | **Real** → ✅ Fixed #510 | `FinalSpecController.cls:92-175` (no describe check); `FinalSubmitService.cls:3153` | A bound field is deleted after the form is built. Publish still succeeds, and at submit that answer is **silently dropped** ("spec drift — never a crash"). | Run `FinalSpecDescribeValidator.validateObject` / `validateBinding` at publish (author mode). |
| 7-7 | minor | Not a defect | `FinalStudioController.cls:590-604` | `discardDraft` can delete any inactive version id. | User-mode delete: anyone who can call it can already delete that row through the standard API. |
| 7-8 | minor | **Real** → ✅ Fixed #526 | `finalFormStudio.js:257-290` | Edit form A, then within about a second jump to form B by URL (browser Back, a link). A's last edit is never saved. "Back to forms" does flush. | Flush a dirty draft in `_load` before swapping the session. |
| 7-9 | minor | **Real** → ✅ Fixed #527 | `FinalSpecTransferValidator.cls:105` | An old form with no `form.type` publishes and runs, but Clone and Export say "The form type is required." | Default the type with `FinalFormTypes.fromSpecOrDefault`. |
| 7-10 | minor | Not a defect | `FinalSpecController.cls:106` | A string `specVersion` gives a raw error. | Publish is refused either way; the Studio always sends a number. |

## 8. Themes / design engine (partial pass)

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 8-1 | minor | **Real** → ✅ Fixed #527 | `finalDesignPanel.js:286-289` (cache by id); `finalFormStudio.js:3953-3969` | Edit and re-save an existing org theme. The Design panel keeps judging contrast badges and override defaults against the **old** colours until reload, while the preview shows the new ones. | Clear `_customPropsId` / `_customProps` after a theme save. |
| 8-2 | minor | Not a defect (today) | `finalThemeEngine.js:609-614, 833, 1347, 1369` | A saved null or blank opacity would make a surface fully transparent. | No writer stores null or blank today; this is hardening only. |

Traced clean by this reviewer: CSS injection (values go through `style.setProperty`), the font
loader's escaping, theme delete guard, asset MIME allow-list and contrast maths.

## 9. Surveys, translations, links

(Its language-switch race is 6-4.)

| # | Severity | Verdict | Where | What a user would see | Proposed fix |
|---|---|---|---|---|---|
| 9-1 | should fix | **Real** → ✅ Fixed #501 | `FinalSurveyLinkInvocable.cls:171-233` → `FinalSurveyInvitationService.cls:33` (`insert`), `:45` (`EventBus.publish`) | A Flow that mints tracked links for a list of 200 records fails **entirely** at about 75: one insert plus one event per record hits the 150-statement limit, which can't be caught. A missing create permission or a huge TTL also fails the whole batch, despite the header's "never a thrown batch failure". | Build the invitations first, then one `Database.insert(list, false, USER_MODE)` and one `EventBus.publish(list)`, mapping each result back to its row. Cap the TTL. Add a 200-row test. |
| 9-2 | minor | **Real** → ➖ Moot (#520: `el.mapping` ignored everywhere) | `FinalSurveyImportNormalizer.cls:91-108`; test `FinalFormPackageServiceTest.cls:233-300` | Importing a survey into an org without its object warns that "mappings will be removed", but every `el.mapping` stays. Reconnecting an object of the same name quietly revives them. The test uses `binding`, a shape surveys never use. | Drop `el.mapping` when disconnecting or when the field no longer resolves. Fix the test fixture. |
| 9-3 | minor | **Real** → ✅ Fixed #528 | `FinalSurveyImportNormalizer.cls:60-91` | A malformed package (a null page, section or element) shows "Attempt to de-reference a null object" instead of a clean refusal. | Skip null maps, or rethrow as `PackageException`. |
| 9-4 | minor | **Real** → ✅ Fixed #514 | `FinalSubmitService.cls:1939-1972` (`matrixAnswerRows`) | A guest who passes the bot check can post thousands of made-up matrix row keys. Each becomes a `Form_Response_Answer__c` row, up to the platform row limit. Matrix values aren't checked against the scale either. | Keep only keys present in `config.rows`, and abbreviate the text value. |

Traced clean by this reviewer:
- Token forgery and a form-A token used on form B.
- Expiry, revocation and the kill switch.
- When a single-use link is burned, and that it is not burned on a failed submit.
- The response-cap race.
- Empty, false and 0 answers.
- That guests never write back.
