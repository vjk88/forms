# Retire `Form_Version__c.Is_Active__c`: one status, one meaning

Owner question 2026-12-06: "versions carry both Status and Is Active, why both?" Answer: history. `Is_Active__c`
came first; `Status__c` (Draft / Published / Archived) was added in PR 511 and a trigger keeps the two in
lockstep. This plan makes `Status__c` the only thing our code reads or writes.

**Owner rulings 2026-12-06 (buttons):**

1. **New forms start with version 1 = Draft.** Clone and import too. First Publish promotes it.
2. **The field is NOT deleted.** The six old non-final Apex classes and two old LWCs that still name it stay as
   they are. We relabel the field "not in use" and stop touching it from `Final*` code.
3. **Form-ID loads use the Published version.** Studio Preview can render a new draft before first Publish.
   **Tabled (review #1):** whether to change the respondent viewer's optional version-ID input. Both PRs
   retain the current viewer API, page configuration and URL handling.
4. **Personal links require a Published version** (review #2). Apply this to new tracked and untracked
   links created in Studio Settings, Autofill or Flow. Details in §6.
5. **Skip the backfill** (review #3 and #6). Existing versions keep their states. The rollout does not
   invalidate or reissue customer links.
6. **Preserve the current draft logic** (review #4). Keep version numbering, working-copy selection
   and picker behavior as they are today. Publishing archives the previously Published version.
   Discard may delete any Draft, including the only one (#5).

Approved December 6, 2026. [PR 532](https://github.com/vjk88/forms/pull/532) moved the version reads and writes to Status. The follow-up change introduces Draft v1 and requires publication before creating personal links. The org counts below record the pre-deployment baseline on `revclouddev`.

## 1. The two statuses mean different things (target model)

| | Question it answers | Values | Who changes it |
|---|---|---|---|
| **Form `Form__c.Status__c`** | Is this form open for business? | **Draft** = never published, or restored from the archive and not re-published. **Published** = open (guests still also need `Is_Public__c`). **Archived** = shelved. | Publish, Archive, Restore (unchanged) |
| **Version `Form_Version__c.Status__c`** | Where is this copy of the content in its life? | **Draft** = an unpublished working copy. **Published** = the current live copy (at most one per form). **Archived** = a replaced copy kept as history. | Create / autosave / Publish (promote) |

The table follows a form created after PR 2. The 29 existing Draft forms with a Published v1 keep that
version when PR 2 deploys (§2 and §6).

| Moment | Form status | Versions |
|---|---|---|
| Just created | Draft | v1 **Draft** (today: v1 Published, the confusion) |
| Typing in Studio | Draft | v1 Draft (edited in place; today the first keystroke spawns v2) |
| First Publish | Published | v1 Published |
| Edit a published form | Published | v1 Published + v2 Draft |
| Publish again | Published | v1 Archived, v2 Published |
| Archive the form | Archived | unchanged |
| Restore | Draft | unchanged (a Published version may exist under a Draft form until re-publish; same as today) |

`Is_Active__c` has no row in this table on purpose: it is just "Status = Published" written a second way.

**This state already exists in the org.** 27 of 109 forms are "Draft form, only Draft versions, nothing live" today
(older create paths), and Studio, the library and the guest gate already handle them. We are making the common
case match the rare one, not inventing a state.

## 2. What the org looks like today (measured 2026-12-06, `revclouddev`)

- 235 versions, 109 forms. By (Status, Is Active): Archived/false 87, Draft/false 66, Published/true 82.
  **Zero mismatches, zero blank Status.** The lockstep holds, so swapping readers is behaviour-neutral on this data.
- At the time of the audit, no form had two Published versions, two Draft versions, or a Draft numbered below
  the live version.
- Of 56 Draft forms, 27 had only Draft versions. The other 29 had a Published v1. Of those, 8 had v1
  alone and 21 also had a v2 Draft. These counts are for reference only (§6).
- All six old classes (`FormCreateController`, `FormDesignerController`, `FormPlayerController`,
  `FormStudioController`, `FormViewerController`, `FormViewerGuest`) are deployed in the org.

## 3. Every reader and writer (base `c496c495`)

### 3a. Writers (the create paths the owner asked about)

| File | Line | Today | Becomes |
|---|---|---|---|
| `FinalFormCreateController.cls` `createForm` | 142 | v1 `Is_Active__c = true` | `Status__c = DRAFT` |
| same, `createSurveyFromTemplate` | 438 | same | same |
| same, `createFreeformFromTemplate` | 522 | same | same |
| `FinalFormActionsService.cls` import | 95 | same | same |
| same, clone | 192 | same | same |
| `FinalSpecController.cls` `publishSpec` | 256 | sets `Status__c` AND `Is_Active__c = true` | `Status__c` only |
| `FinalStudioController.cls` `writeDraft` | 317 | `Status__c = DRAFT, Is_Active__c = false` | `Status__c` only |
| `TestDataFactory.cls` | 38, 69 | `Is_Active__c = isActive` | `Status__c = isActive ? PUBLISHED : DRAFT` (helper signatures unchanged, 14 callers untouched) |
| `scripts/apex/seedFinalP0.apex` (2), `seedSurveyS1.apex`, `smoke-spec-patch.apex`, `repro-key-clone.apex` | | `Is_Active__c = true` | `Status__c = 'Published'` |

### 3b. Readers in `Final*` production Apex (15 classes)

"Published only" = guest / respondent / submit / lookup paths. "Working copy" = Studio-side paths that want the
draft first. The last column describes a newly created form with only a Draft version. Older forms can still
have a Published version under a Draft parent (§2).

| File : line | What it reads | New rule | Never-published form |
|---|---|---|---|
| `FinalAddressController.cls:91` | live spec for non-editors | `Status__c = 'Published'` | no row, existing "not allowed" path |
| `FinalAutofillController.cls:371` (`getLinkContext`) | live spec when a signed-in user opens a personal link | Published | if called with no Published version, throws `UNAVAILABLE` |
| `FinalAutofillController.cls:545-547` | version by id, must be live | Published (drop `Is_Active__c` from the SELECT) | already refuses: form must be Published |
| `FinalAutofillService.cls:326` | live spec for Studio record links | Published | refuse minting for every form type before creating a token or invitation (§6) |
| `FinalGuestController.cls:546` | "is this still the live version" COUNT | Published | form gate refuses first |
| `FinalGuestController.cls:844` `activeVersion` | live spec for guests | Published | gate refuses first (form must be Published) |
| `FinalLookupController.cls:407` | version must be live and form Published | Published | already refuses |
| `FinalPublishWarnings.cls:1018` `liveSpec` | what is live, to diff against the draft | Published | returns null, "nothing live": first publish correctly shows no "changes to live" warnings (**improvement**: today it diffs v2 against a v1 that was never live) |
| `FinalSpecController.cls:54` (`getSpecEnvelope` by form id) | live spec for the viewer | Published | "No published specification found" (owner ruling 3) |
| `FinalSpecController.cls:201/213` (`publishSpec`) | find live row | `liveOf(versions)` helper | `active = null`, draft promoted |
| `FinalStudioController.cls:114-126` `loadStudio` | live row + `draftOf` | `liveOf` + new `draftOf` | opens the draft (already works for the 27 draft-only forms) |
| `FinalStudioController.cls:191-212` `listVersions` | picker rows | derive `isPublished` from Status; keep `isDraft` tied to the working copy chosen by `draftOf` and retain the existing labels | picker shows "v1 · Draft" |
| `FinalStudioController.cls:281-289` `writeDraft` | live row + `draftOf` | same | edits v1 in place instead of creating v2 |
| `FinalStudioController.cls:726-728` `discardDraft` | delete by version ID | delete the identified Draft, including a sole Draft | discarding v1 removes that version |
| `FinalStudioController.cls:1041-1091` `listForms` | live number + `hasDraft` | read the live number from the Published row; preserve the library's existing version-number calculation for `hasDraft` | library already labels draft-only as "Draft" |
| `FinalStudioController.cls:1130` `draftOf` | Studio's default working copy | filter on Draft status and retain the existing number floor and descending order | finds v1 |
| `FinalSubmitController.cls:160` `requirePublishedVersion` | version live + form Published | Published | already refuses |
| `FinalSubmitController.cls:190` `loadVersion` | live spec by form id | Published | refuses |
| `FinalSurveyLinkInvocable.cls:107` | live spec per form in a Flow batch | Published | return a per-request refusal before minting; line 302 only controls public URL construction |
| `FinalSurveyObjectController.cls:94` | live spec by form id | Published | "Survey version not found" |
| `FinalThemeDeleteGuard.cls:85-110` | working version per form | follow Studio's working-copy selection, then fall back to Published | counts the Draft v1 |
| `FinalUploadStore.cls:68/84` | attempt's version must be live | `Status__c != 'Published'` | already refuses |

Comment-only: `FinalStudioController.cls:5`, `FormVersionTriggerHandler.cls` header, and the field help text on
`Form_Version__c.Status__c` ("keeps it in step with Is_Active__c") are reworded.

New tiny helper `FinalStudioController.liveOf(List<Form_Version__c>)` next to `draftOf`, replacing the same
"loop to find the active row" copy-pasted 4 times (`loadStudio`, `listVersions`, `writeDraft`, `publishSpec`).

### 3c. LWC

Only **one** live LWC reads it, and only through an Apex DTO: `finalFormStudio.js` reads `v.isActive` from
`listVersions` (lines ~469, 529, 593; comment at 115). It becomes `isPublished`; its Jest fixtures
(`finalFormStudio.test.js:181-182`) follow. (The other JS hits in the earlier search were the old
`formDesigner` / `formStudio` / `zFormDesigner`, not live.) `finalFormsLibrary` needs no change: it reads
`activeVersion` / `hasDraft`, which keep their meaning.

### 3d. Left alone on purpose

- The six old non-final classes and `formDesigner` / `formStudio` LWCs (owner ruling 2). They keep working
  because of 3e.
- `Form_Template__c.Is_Active__c` (a different object, used by `FormTemplateController`) and every `Z_*`
  field (`Z_Is_Active__c`): unrelated.
- Permission sets: `Final_Form_Respondent` (read) and `Form_Builder_Admin` (edit) keep their `Is_Active__c`
  entries. `Status__c` read/edit entries already exist in both, so the swapped queries need no new permission.

### 3e. `FormVersionTriggerHandler`: kept as the compatibility layer

Today it is two-way ("whichever a writer sets, the trigger fills in the other"). We **keep that behaviour
unchanged**, because the old classes still write `Is_Active__c` and the trigger is what turns it into a status.
Changes: header comment only (says "Status is the truth; the `Is_Active__c` half exists for the old screens
only"), plus one test labelled as the legacy-compat test. No logic edits means no new bug surface in the
archive-the-previous-live-version logic. If the old classes are ever deleted, the `Is_Active__c` branches come
out in one small PR (and, if that happens before the first managed release, the field can still be deleted).

## 4. The change, in two PRs

**PR 1: move existing version reads and writes to Status.** §3b readers and §3a publish/draft writers swap to
`Status__c`, `liveOf` helper, new `draftOf`, DTO rename, comments, field relabel (§5), test fixtures (§7).
New forms still start with a Published v1 in this PR. Apply the new link-creation refusals in PR 2.

**PR 2: new forms start as Draft and personal links require a Published version.** Update the five create
paths in §3a, implement the Studio and Flow minting checks in §6, and update the tests and docs in §§7–8.

Deploy each PR to `revclouddev` with the exact Apex classes, Lightning component bundles and custom fields
changed in that PR. Deploy the Studio bundle with its Apex DTO. Verify Studio in a freshly loaded tab.

## 5. Field handling: keep, relabel, never delete

`Form_Version__c.Is_Active__c` (`objects/Form_Version__c/fields/Is_Active__c.field-meta.xml`):

- Label **"Is Active (not used)"** (was "Is Active").
- Description: "Retired 2026-12. A copy of Status = Published, kept only so the old non-final screens keep
  working. Use Status. Do not report or filter on it."
- Inline help: "Not used. See Status."
- Nothing else about the field changes (stays a checkbox, default false).

The legacy screens and trigger still depend on this field. Keep it in the package for compatibility.

**Deleted items: none.** No metadata is removed from repo or org by this plan. Names that change but are not
deletions: DTO property `VersionEntry.isActive` becomes `isPublished` (Apex + `finalFormStudio.js` +
its Jest test).

## 6. New personal links and existing forms

Creating a personal link requires a `Form_Version__c` row for that form with `Status__c = 'Published'`.
Use the version status for this check. Public URL construction and guest access retain their existing
form-status and public-access checks.

- **Studio Settings and Autofill.** When link tools would otherwise be available and there is no
  Published version, show “Publish this form before creating a personal link.” Disable creation for both
  tracked and untracked links. Pass the published-version availability from `finalFormStudio` to the
  Settings invitation panel as well as the Autofill panel. Refresh it after Publish.
- **Studio Apex.** Enforce the same check in the minting path shared by `mintRecordLink` and
  `mintTrackedLink`. The connected-Survey fallback in `FinalAutofillService.resolveLinkSource` currently
  accepts a missing version. Refuse before token creation, invitation insertion or a minted event. A
  published Survey without an Autofill rule keeps its existing connected-object behavior.
- **Flow.** In `FinalSurveyLinkInvocable`, use the bulk Published-version query to give affected requests
  the same message before invitations or tokens are created. Other eligible requests in the batch proceed.
- **Existing forms and links.** Skip the dev-org backfill. The 29 Draft parents in §2 keep their existing
  Published v1, which remains available for disclosure comparison on their next ordinary Publish. The
  rollout does not change link cutoffs or resend invitations. Normal publish-time invalidation still applies
  when guest-visible disclosures change.

## 7. Tests

Principle: no new test hits the old field except the one legacy-compat test.

- **Fixtures (mechanical, 34 test classes + `TestDataFactory`)**: `Is_Active__c = true` -> `Status__c =
  'Published'`; `false` -> `'Draft'` (or `'Archived'` where the test means history). Helper signatures with an
  `isActive` Boolean stay, mapped inside. Classes: `FinalAddressControllerTest, FinalAnswerValidatorTest,
  FinalAutofillControllerTest, FinalFormActionsControllerTest, FinalFormCreateControllerTest,
  FinalFreeformGuestTest, FinalFreeformSubmitTest, FinalFreeformTemplatesTest, FinalGuestAddressTest,
  FinalGuestControllerTest, FinalGuestLinkTest, FinalGuestTicketTest, FinalLinkPrefillTest,
  FinalLinkTrackingTest, FinalLookupServiceTest, FinalMappingLinkTest, FinalMappingTestData,
  FinalPublishWarningsTest, FinalRelatedList{Delete,MainRecord,Save,Service}Test, FinalRepeatGroupsTest,
  FinalSpecControllerTest, FinalSpecStoreTest, FinalStudioControllerTest, FinalSubmissionAccessTest,
  FinalSubmissionControllerTest, FinalSubmitControllerTest, FinalSurveyObjectTest, FinalSurveySubmitTest,
  FinalSurveyTemplatesTest, FinalThemeDeleteGuardTest, FinalUploadTestData`.
- **Guard.** Search Final production classes and LWCs for references to the version checkbox. Review
  test hits separately and retain explicit coverage for the legacy checkbox writer.
- **Working-copy regression (PR 1).** With Draft v1 below Published v2, Studio still opens v2 by default.
  With an eligible Draft above v2, Studio opens the newest eligible Draft. Keep the lower Draft in the
  fixture so the test exercises the selection rule.
- **New / changed assertions (PR 2):**
  - `FinalFormCreateControllerTest:394` ("draft is active") -> v1 `Draft`, form `Draft`, for all three kinds.
  - `FinalFormActionsControllerTest`: clone and import produce v1 `Draft`.
  - `FinalStudioControllerTest`: first autosave on a new form updates v1 in place (still one version); first
    autosave on a published form still creates v2 Draft; `listForms` row for a Draft-only form: `activeVersion
    null`, `hasDraft true`; `discardDraft` deletes a sole Draft and leaves Published and Archived rows intact.
  - `FinalSpecControllerTest`: first Publish promotes v1 (Status Published, form Published, `Published_Date__c`
    set, `Name = 'v1'`); second Publish archives v1; `getSpecEnvelope(formId)` on a Draft-only form gives the
    clean "No published specification" error.
  - Gate tests (`FinalGuestLinkTest`, `FinalSubmitControllerTest`, `FinalUploadGuestTest`, `FinalLookupServiceTest`):
    one case each that a never-published form is refused (the form-status half already exists; this pins the
    new no-row half).
  - `FinalPublishWarningsTest`: first publish of a Draft-only form returns no "compared to live" warnings.
  - `FinalThemeDeleteGuardTest`: a theme used only by a Draft v1 still blocks deletion.
  - `FinalGuestLinkTest` (Studio minting): for a connected Survey with only a Draft version, both
    `mintRecordLink` and `mintTrackedLink` refuse with the §6 message before issuing a token or creating
    an invitation. Publish and verify both succeed. Include a Draft parent with a Published version.
  - `FinalAutofillControllerTest` (Flow minting): pass a mixed batch to `FinalSurveyLinkInvocable.createLinks`.
    For both tracked and untracked requests, verify the Draft-only Survey returns the §6 error and no token
    or invitation, while the eligible request succeeds.
  - Trigger compat test (`FinalStudioControllerTest.goingLiveArchivesThePreviousVersion...`) stays and is
    renamed `legacyWriterOnlySettingIsActiveStillWorks`.
- **Jest:** `finalFormStudio.test.js` fixtures `isActive` -> `isPublished` (lines ~181-182) plus a case that the
  picker labels a lone Draft v1 "v1 · Draft". Cover the before/after-Publish states in both Studio link
  panels and verify that a blocked action never calls Apex.
- **Run:** the specified Apex tests and the Jest suites for Studio, the library, and the affected Settings,
  invitation and Autofill panels.

## 8. Docs touched

`DATA_MODEL_DELTA.md` (lines 29, 38, 99: version state is Status; Is Active retired), the `Status__c` field
description, `FormVersionTriggerHandler` header, memory `project-version-status`, and
`specs/AI_MCP_ACTIONS_SPEC.md` §5 Create (after this lands, the spec can say: Create returns a form with
status Draft and v1 Draft; edits on that newly created form change v1 in place; the "first edit of a
published form creates its draft" rule is unchanged). That spec is untracked in the main checkout, so its
edit rides whoever commits it, not this branch.

## 9. Risk to guest / viewer / lookup paths

| Risk | Why it is low | How we check |
|---|---|---|
| A guest or respondent query returns a different row | `Status__c = 'Published'` selects exactly the rows `Is_Active__c = TRUE` did; org audit: 82 vs 82, zero mismatches, max one per form | rerun the §2 audit before and after PR 1; compare counts |
| `USER_MODE` query fails on missing field access | `Status__c` read already on `Final_Form_Respondent` and `Form_Builder_Admin`; guest controller reads in system mode | click test as a respondent-permset user + as a guest |
| New Draft-only form requested by form ID | A form-ID viewer load needs a Published version. Explicit viewer version-ID access is tabled (#1). | Form-ID and guest gate cases in §7 |
| Two live versions after the swap | The trigger is unchanged, the publish lock is unchanged | existing trigger tests stay green |
| Submit against a stale version | `requirePublishedVersion` checks current version and form status under the form lock before a fresh submission saves | Existing submit gate tests |
| Studio shows wrong chip / edits wrong row | Keep the existing working-copy number comparison when switching `draftOf` to Status | §7 working-copy regression and Studio picker tests |

## 10. Click-by-click test sheet (dev org, after each PR deploys)

PR 1 (nothing should look different):
1. Open an existing published form in Studio: chip "v# · Published"; edit one label; chip becomes "v# · Draft";
   Publish; chip back to Published; the old version shows "Archived" in the picker.
2. Open the live guest link of a published public form; submit a test response. Works.
3. A published form's lookup question searches. Works.

PR 2 (the visible change):
4. Create a new Form, a Survey from a template and a Freeform. Each: library says "Draft"; Studio chip "v1 ·
   Draft"; type something; picker still lists only v1.
5. Clone a form; import a package. Both: v1 Draft, form Draft.
6. Preview works on each. The viewer by form id says "not available" until Publish.
7. Publish one: chip "v1 · Published", form Published; open the guest link (public form): works.
8. Edit it: v2 Draft appears; Publish: v1 Archived, v2 Published.
9. On a new connected Survey with a link rule enabled, open Settings and Autofill before Publish.
   Both show the §6 message. Publish and verify personal link creation is available in both places.
10. Run a mixed Flow batch for a Draft-only Survey and a Survey with a Published version. Verify the
    refusal and successful link respectively, for both tracked and untracked requests.

## 11. Rollout order

Deploy and verify PR 1 before PR 2. Each PR uses its own branch and the relevant steps in §10 before merge.
If PR 2 needs to be reverted, redeploy the PR 1 components. Forms created under PR 2 keep their Draft v1,
which PR 1 Studio can open and edit.
