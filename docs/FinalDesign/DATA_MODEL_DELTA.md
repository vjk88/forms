# Data Model Delta — kept · changed · added · retired

> **Status: approved design for the rebuild.** The data model is the KEPT layer (L1) — this doc is
> the small delta the rebuild needs, verified against the actual objects in `force-app/main/default/objects/`
> (not assumed). Companions: [FORM_SPEC_SCHEMA.md](./FORM_SPEC_SCHEMA.md) (what the blobs contain) ·
> [RUNTIME_NOTES.md](./RUNTIME_NOTES.md) (guest access rules). Authored 2026-07-03.

## 1 · Kept as-is (the solid core)

| Object                                                 | Role                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Form__c`                                              | Form root (see field delta §2)                                                                                                                                                                                                                                                                                                     |
| `Form_Page__c` / `Form_Section__c` / `Form_Element__c` | The structure tree the builder edits. **`Form_Section__c` already carries the repeater fields** — `Is_Repeatable__c`, `Min/Max_Repetitions__c`, `Parent_SObject_API__c`, `Relationship_Name__c` — load-bearing for spec §4.1, kept ✓. A repeater's elements are ordinary `Form_Element__c` rows bound to the CHILD object's fields |
| `Form_Version__c`                                      | Published snapshot home (see field delta §2)                                                                                                                                                                                                                                                                                       |
| `Form_Response__c`                                     | Response header — record links (Contact/Case/Lead/…), session, status, `Language__c` (language seen; also on `Form_Submission__c`) ✓ already built                                                                                                                                                                                                                                              |
| `Form_Response_Answer__c`                              | Answer store — **`Element_Key__c` already matches the spec's element-id keying** ✓; typed value columns ✓                                                                                                                                                                                                                          |
| `Form_Template__c`                                     | Gallery templates (§7 creation)                                                                                                                                                                                                                                                                                                    |
| `Element_Lookup_Mapping__c`                            | Lookup config support                                                                                                                                                                                                                                                                                                              |

## 2 · Changed (field-level delta)

### `Form_Version__c` — becomes the compile-on-publish artifact

| Change                                                                                             | Why                                                                                                                            |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Add `Spec_JSON__c`** (LongTextArea 131,072)                                                      | THE published spec blob (FORM_SPEC_SCHEMA) incl. the `resolved` token snapshot. One blob = one-query guest load                |
| **Add `Engine_Version__c`** (Number)                                                               | Pins which themeEngine produced `resolved` (spec §5)                                                                           |
| Deprecate `Schema_Snapshot__c` / `Layout_Spec__c` / `Layout_Config__c` / `Layout_Mode__c`          | Three-way spec split was the old build; the new spec is ONE document. Deprecate = stop writing, keep until legacy cutover (§5) |
| Read and write `Status__c` for version state | Draft, Published or Archived. The legacy checkbox `Is_Active__c` mirrors Published for the old screens. |
| Keep `Version_Number__c`, `Published_By__c`/`Published_Date__c`, `Change_Notes__c` | Version numbering and publication history |

> **131k overflow rule (built 2026-11-19, DEFERRED #9):** the spec splits across `Spec_JSON__c`,
> `Spec_JSON_2__c` and `Spec_JSON_3__c` (up to 393,216 characters). Read and write only through
> `FinalSpecStore`. (The earlier ContentVersion idea was dropped by the owner.)

### `Form__c` — draft-side config consolidates

> **SUPERSEDED — owner ruling 2026-07-08 (P3 slice 1): the draft is SPEC-FIRST.**
> New, cloned and imported forms start with v1 Draft. Studio autosaves the complete working spec
> on that version. First Publish promotes v1 in place. Editing a published version creates a Draft
> if there is no eligible working copy. Studio chooses the highest-numbered Draft above the
> Published version, or the highest-numbered Draft when none is Published. Publishing that copy
> archives the previous Published version. Existing version rows keep their rollout-time states.
> Archived versions remain available as history. `Design_Config_JSON__c` is **not
> created**; the child structure objects (`Form_Page__c`/`Form_Section__c`/`Form_Element__c`) are
> legacy-only (P7 deletion candidates); `Form_Response_Answer__c` joins by `Element_Key__c` (the
> element lookup stays empty for rebuild forms). Undo/redo = in-memory JSON snapshots, matching the
> locked P3 historyManager design.

| Change                                                                    | Why                                                                                                                       |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| ~~Add `Design_Config_JSON__c`~~                                           | Superseded by the spec-first ruling above — never created                                                                 |
| Deprecate `Global_Styles_JSON__c` / `Layout_Config__c` / `Layout_Mode__c` | Superseded by the spec blob                                                                                               |
| **Retire `Submission_Storage__c`**                                        | The storage axis was removed from the model ([[project-form-vs-survey-model]]) — `Form_Type__c` (kept ✓) is the only axis |

> **Picklist-default gotcha (found 2026-07-05):** "stop writing" isn't enough — `Layout_Mode__c`
> (both objects) and `Submission_Storage__c` had `<default>true</default>` picklist values, so
> _Salesforce itself_ stamped stale old-world values onto every final-created record (a splitHero
> form displayed "Single Page"). Defaults removed; `FinalFormCreateControllerTest` now asserts the
> deprecated fields stay null on created records.
>
> **`Form__c.Is_Public__c` (Checkbox, default false, added 2026-11-21).** The public switch: anyone with the
> public link can open and submit the form (guest users). Read by the guest gate, Studio Public toggle,
> asset links, Autofill / mapping / publish checks; duplicate, archive and restore set it false. Replaces the
> `Public_Guest` value of `Allowed_Adapters__c` (one-time backfill: `scripts/apex/backfillIsPublic.apex`).
> Spec: [IMPL_PLAN_FLOW_AND_PUBLIC.md](./IMPL_PLAN_FLOW_AND_PUBLIC.md) Part 2.
>
> **`Allowed_Adapters__c`: legacy only; final\* no longer reads it; delete with the legacy purge
> ([DEFERRED.md](./DEFERRED.md) #52).** (Earlier verdict 2026-07-05 "KEEP as hosting-surface matrix" is superseded;
> see [HOSTING_ADAPTERS_SPEC.md](./specs/HOSTING_ADAPTERS_SPEC.md), kept for history.)

### `Form_Section__c` — one addition

| Change                                  | Why                                                                                                                                                                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Add `Config_JSON__c`** (LongTextArea) | Section presentation without dedicated fields: style preset + explicit surface values (spec §4 `surface`) and repeat presentation (style / add-remove labels / entry label template). The repeat _binding_ stays in the existing dedicated fields above |

### `Form_Response_Answer__c` — two additions

| Change                                 | Why                                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Add `Label_Snapshot__c`** (Text 255) | Question text at submit time (spec §8) — analytics stay honest after questions are reworded                                                                               |
| **Add `Entry_Index__c`** (Number)      | Which repeat entry a survey answer belongs to (spec §4.1/§8) — without it, two entries' answers to the same question are indistinguishable. Null for non-repeated answers |

## 3 · Added (the two genuinely new objects)

### `Theme_Definition__c` — custom themes (ARCH §4.2: user-created can't hide)

| Field                | Type         | Notes                                                       |
| -------------------- | ------------ | ----------------------------------------------------------- |
| `Name`               | standard     | Theme name shown in `themeGallery`                          |
| `Properties_JSON__c` | LongTextArea | Exact ARCH §4.1 property shape — same pipeline as built-ins |
| `Base_Theme__c`      | Text         | Built-in key it was forked from ("Start From")              |
| `Tags__c`            | Text         | Gallery filter chips                                        |
| `Is_Active__c`       | Checkbox     | Soft delete — forms may still reference it                  |

Sharing: org-wide **ReadWrite for internal** (themes are meant to be shared across builders).
**Guests: zero access** — published forms carry resolved tokens in the snapshot, so the runtime
never reads this object.
**Deletion posture (v1):** `Is_Active__c` soft-delete is the sanctioned removal path; published
forms are immune regardless (snapshot). Hard-delete blocking when a draft's
`Design_Config_JSON__c` references the theme = v2 hardening ([DEFERRED.md](./DEFERRED.md) #3).

### `Form_Draft__c` — save & resume — **DEFERRED to v2: do NOT create in v1** ([DEFERRED.md](./DEFERRED.md) #2)

| Field                  | Type                             | Notes                                                                                                                                                                     |
| ---------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Form_Version__c`      | Lookup                           | The published version being answered                                                                                                                                      |
| `Resume_Token_Hash__c` | Text(64), **unique External Id** | **SHA-256 of the token — the raw token is NEVER stored** (a DB/report leak must not leak resume URLs). Apex hashes the presented token and does an indexed equality query |
| `Payload_JSON__c`      | LongTextArea                     | Spec §8 draft payload (id-keyed answers)                                                                                                                                  |
| `Respondent_Email__c`  | Email                            | Only if collected in-form (RUNTIME_NOTES email rules)                                                                                                                     |
| `Expires_On__c`        | Date                             | Purge date — scheduled cleanup is MANDATORY (PII)                                                                                                                         |
| `Last_Saved__c`        | DateTime                         |                                                                                                                                                                           |

Access: **guest profile gets zero object CRUD.** Create/read exclusively through the guarded
`without sharing` Apex path, token-gated to exactly one row (RUNTIME_NOTES).

## Submission retry fingerprints

`Form_Submission__c.Payload_Hash__c` and `Form_Upload__c.Payload_Hash__c` are optional
Text(64) fields for the server-side comparison described in [Submission retries](RUNTIME_NOTES.md#submission-retries).
They are written with the original submission or consumed upload and require no guest field access.
Historical rows remain blank. There is no additional row per Freeform or native upload.

## Native upload additions

Native uploads add one **private `Form_Upload__c` per attempt**, with `Files_JSON__c` holding all
file entries. Binaries remain Salesforce Files. The attempt stores form/version, actor, hashed
capability, expiry/cleanup timestamps, status and the saved submission receipt.
`ContentVersion.Form_Upload_Key__c` is a nonsecret correlation key; the existing native
`Final_Upload_fileupload__c` marker is cleared after validation.

`Final_Settings__c` adds the upload switch and administrator-editable guest defaults.
`Final_Upload_Policy__mdt` enrolls site guest identities; its shipped Disabled record enrolls no
real user. No guest object permissions, usage records, per-file custom records or shared storage
counters are added. See `specs/IMPL_PLAN_GUEST_FILE_UPLOAD.md`.

## 4 · Retired

| Object                                                     | Disposition                                                                                                                                                                |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Z_Form__c` / `Z_Form_Version__c` / `Z_Form_Submission__c` | Legacy z-prefix — delete at cutover (never referenced by the rebuild; [[feedback-no-z-components]])                                                                        |
| `Spec_History__c`                                          | Old builder history persistence. The rebuild's `historyManager` is an **in-memory, Build-mode stack** (catalog §5) — evaluate for delete at cutover; nothing new writes it |

## 5 · Migration & cutover posture

- **Parallel build, no in-place migration.** New components read/write the new fields; deprecated
  fields stop being written but aren't dropped until the legacy builder/player are deleted.
- Existing published forms keep rendering through legacy until their form is re-published through
  the new pipeline (re-publish = compile to `Spec_JSON__c`).
- Field/object deletes happen in ONE cleanup pass at the end (BUILD_PHASES final phase), never
  mid-build.

## 6 · Access-control summary (per the Salesforce skill: 2GP/AppExchange posture)

| Actor               | Path                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Builder (internal)  | CRUD on structure + config objects via `USER_MODE` Apex — FLS/sharing enforced                                                                                         |
| Internal respondent | Read published `Spec_JSON__c`; submit via `USER_MODE` where possible                                                                                                   |
| Guest respondent    | **Zero direct object access.** Named `without sharing` Apex: fetch spec by published version, submit, draft-by-token, file insert — each with RUNTIME_NOTES guardrails |
