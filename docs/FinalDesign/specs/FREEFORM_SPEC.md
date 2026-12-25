# Freeform — the third form type

> **Status: F1 is BUILT and merged** (2026-09-19, PRs #292-#299 = slices S1-S7), then corrected by
> **review round 2** (2026-09-20, PRs #300-#302 = 8 findings, all real). This document describes F1 as
> it now stands, not as it was planned — where the two differ, the shipped behaviour and its ruling
> (D21-D25) are what count. Two things remain unproven in a browser; §10 names them.
>
> **F2 (mapping) has not started** — and F2 is the reason Freeform exists (§1). Its contracts are
> locked here so F1 cannot box them in; its screens get their own spec. Build plan:
> [IMPL_PLAN_FREEFORM_F1.md](./IMPL_PLAN_FREEFORM_F1.md). Companions:
> [DATA_MODEL_DELTA.md](../DATA_MODEL_DELTA.md) · [FORM_SPEC_SCHEMA.md](../FORM_SPEC_SCHEMA.md) ·
> [SURVEY_OBJECT_SPEC.md](./SURVEY_OBJECT_SPEC.md) · [DEFERRED.md](../DEFERRED.md).

## 1. Why Freeform exists

**One submission can feed several Salesforce objects.** That is the whole point (owner, 2026-09-19).
Everything in F1 is scaffolding for the mapping engine in F2.

| Type                | You start with                  | Answers end up in                                                                        |
| ------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| **Salesforce Form** | An object, then its fields      | One configured Salesforce record                                                         |
| **Survey**          | Questions, or a survey template | Survey responses + answers, with survey analytics                                        |
| **Freeform**        | Any questions, or a template    | Its own submission store, **plus optional mappings to any number of Salesforce objects** |

Positioning: Form = "I know which Salesforce data I need." Survey = "I want feedback and analysis."
Freeform = "I know what I want to ask; I'll decide where it goes."

### 1.1 Rules that define the type

- No object selection to start, and no form-level primary object, ever.
- Mapping is optional. A Freeform can publish and collect submissions with no mapping at all.
- Mixed mapping is supported: some questions write to Salesforce fields, the rest stay with the
  submission.
- Adding mappings never disturbs the questions (labels, choices, rules, layout survive).
- Mappings are validated before publishing.
- **Every answer is retained with the submission whether it is mapped or not.**

## 2. Decision ledger (owner rulings)

| #   | Ruling                                                                                                                                                                                                                                                                                                                                                                                             | When       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| D1  | Freeform is a third type. Do **not** merge it into Survey; Survey responses keep their own object for analytics                                                                                                                                                                                                                                                                                    | 2026-09-13 |
| D2  | Storage: **new objects, shared code** — `Form_Submission__c` + `Form_Submission_Answer__c`, with the answer-writing code shared with surveys, not copied                                                                                                                                                                                                                                           | 2026-09-19 |
| D3  | Reading answers: native record page, list view and report type, **plus a small reader component** that shows the Q&A in form order                                                                                                                                                                                                                                                                 | 2026-09-19 |
| D4  | Palette: every Survey widget **plus** general inputs (email, phone, date, URL, dropdown, single choice, multiple choice), and **no analytics** (no Topics). Survey's own palette is untouched                                                                                                                                                                                                      | 2026-09-19 |
| D5  | Creation: **template → layout → theme → name**, any layout, no object step                                                                                                                                                                                                                                                                                                                         | 2026-09-19 |
| D6  | F1 ships no connected object, no record links, no Autofill                                                                                                                                                                                                                                                                                                                                         | 2026-09-19 |
| D7  | Autofill **is** a Freeform feature; it ships in **F2**, when a rule can name its own source object                                                                                                                                                                                                                                                                                                 | 2026-09-19 |
| D8  | The Connected object card is not reused; **Mapping sections** may replace it in F2 (TBD)                                                                                                                                                                                                                                                                                                           | 2026-09-19 |
| D9  | Spec scope: F1 in full detail **+ F2 contracts locked**; F2 screens get their own spec                                                                                                                                                                                                                                                                                                             | 2026-09-19 |
| D10 | Invitations (a unique revocable link per person, no Autofill dependency) return as **F2.5**, for all three types                                                                                                                                                                                                                                                                                   | 2026-09-19 |
| D11 | Guests **may update** records the server identifies: the record their link names, records created earlier in the same submission, and **records they picked in a lookup question**. This reopens DEFERRED #28 for Freeform. Refined by D18                                                                                                                                                         | 2026-09-19 |
| D12 | Publish **warns** when a question that already has answers changes type or is deleted, and lets the author continue                                                                                                                                                                                                                                                                                | 2026-09-19 |
| D13 | Review round 1 accepted in full: mapping cannot rely on a savepoint (D17), guest updates need an explicit authorization policy (D18), the reader must render from the submission's own version (D19), mapping is action-owned (F2 contract 1), answer typing is deterministic (D14), and duplicate submissions + the response-limit race are F1 work (D15, D16)                                    | 2026-09-19 |
| D14 | **`Answer_Type__c`**: a restricted picklist written at submit from the published question, naming **what the answer is**, with a documented type→column map. Ten values: Text, Email, Phone, URL, Choice, Options, Number, Boolean, Date, Date/Time. A value that cannot be converted is stored as text and flagged with `Value_Unparsed__c`                                                       | 2026-09-19 |
| D15 | Duplicate submissions are prevented by an **idempotency key** with a unique index; a repeat returns the existing submission                                                                                                                                                                                                                                                                        | 2026-09-19 |
| D16 | The response-limit race (count-then-insert) is fixed in the **shared engine, for Survey as well as Freeform**                                                                                                                                                                                                                                                                                      | 2026-09-19 |
| D17 | Mapping runs in a **second transaction**, never a savepoint inside the submit transaction. All-or-nothing per submission; retry is explicit and serialized                                                                                                                                                                                                                                         | 2026-09-19 |
| D18 | Guest updates require **both** re-validated eligibility **and** an explicit author grant (per action, per field, filter required). A client-supplied record id is never trusted on its own                                                                                                                                                                                                         | 2026-09-19 |
| D19 | The reader renders from the **submission's own published version** — wording, choices, types, sections and order. Current wording, if shown, is secondary                                                                                                                                                                                                                                          | 2026-09-19 |
| D20 | **File Upload stays in the Freeform palette.** Guest uploads are built later; publish warns when a public form contains file questions                                                                                                                                                                                                                                                             | 2026-09-19 |
| D21 | **Review round 2 (of F1 as shipped) accepted in full** — 8 findings, all 8 real, fixed in PRs #300-#302. Three of them reported _success_ while doing the wrong thing, which is why the F1 walkthrough missed them. The rulings they produced are D22-D25                                                                                                                                          | 2026-09-20 |
| D22 | **Version validation is unconditional.** When the client names the version it rendered, the server compares it on every guest submit. It used to run only when Autofill was enabled, so on a Freeform it never ran at all                                                                                                                                                                          | 2026-09-20 |
| D23 | **The idempotency key lives exactly as long as the answers it identifies** — cleared by the same code that clears them. The server matches it **scoped to the form**, so a stale key fails loudly instead of returning a stranger's submission                                                                                                                                                     | 2026-09-20 |
| D24 | **A known replay is answered before availability is judged.** A retry of the submission that took the last slot must not be told the form is full by its own earlier self                                                                                                                                                                                                                          | 2026-09-20 |
| D25 | **The read-only permission set really is restricted** — plain Read, inert until sharing opens a submission. A separate `Freeform_Submission_Admin` carries View All                                                                                                                                                                                                                                | 2026-09-20 |
| D26 | **Publish warning 1 (type change) is LATENT and stays that way for now.** No Studio control changes a question type, so no author can reach it. Keep the code - correct, tested, ~25 lines - and record it as waiting on a change-type control rather than pretending it ships as a safeguard                                                                                                      | 2026-09-20 |
| D27 | **Every publish asks through the publish dialog**, warnings or not. Publish is the only confirmation whose content varies, so it is the only one that needs a list; switching dialogs by warning count would move the buttons under an author between two publishes of the same form. Fixed-sentence confirmations stay on LightningConfirm                                                        | 2026-09-20 |
| D28 | **The fenced insert enforces its fence.** It was named "fenced", its comment named three objects, and it inserted whatever it was handed — in the ONE method where the permission check is skipped. Nothing was exposed (every caller builds fixed types, the published spec is the real allow-list) but a name must not promise a guarantee it does not provide. Five objects, checked per record | 2026-09-20 |

## 3. Phase map

| Phase    | Ships                                                                                                                                                                              | Depends on |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **F1**   | The type, both objects, creation, Studio, submit, reader, reports                                                                                                                  | —          |
| **F2**   | Salesforce Mapping page: record actions, question→field mappings, fixed values, links between created records, publish validation, failure handling + retry. Multi-object Autofill | F1         |
| **F2.5** | Invitations redesign for all three types                                                                                                                                           | F2         |
| **F3**   | **Built 2026-12-24 (§6.1).** Starters with mapping suggestions resolved against the customer's org                                                                                       | F2         |
| **F4**   | Catalog: curated templates, reusable sections, save as an org template                                                                                                             | F3         |

---

# F1 — Freeform without mapping

Deliverable: **New → Freeform → add questions → configure visibility → preview → publish → submit →
view answers.** Publishable and useful on its own.

## 4. Type plumbing

### 4.1 Capabilities, not type checks

Today the code asks "is this a survey?" in ~40 places, and every one of them is a two-way switch
whose `else` means Form. A third type does not crash those lines; it is **quietly misfiled**. So the
list of types lives in exactly one module per language:

- `c/finalFormTypes` (LWC)
- `FinalFormTypes` (Apex)

Each answers capability questions. Callers ask the capability, never the type name.

| Capability                                                             | Form | Survey              | Freeform                                               |
| ---------------------------------------------------------------------- | ---- | ------------------- | ------------------------------------------------------ |
| `needsObject` — must have a target object                              | yes  | no                  | **no**                                                 |
| `usesAnswerStore` — answers stored as rows                             | no   | yes                 | **yes**                                                |
| `usesQuestions` — palette serves questions, not describe-driven fields | no   | yes                 | **yes**                                                |
| `usesAnalytics` — Topics, normalized scores, sentiment                 | no   | yes                 | **no**                                                 |
| `usesContextRecord` — connected object, record links                   | no   | yes                 | **no (F1); F2 replaces the idea with mapping actions** |
| `usesAutofill`                                                         | yes  | yes                 | **yes, from F2 (D7)**                                  |
| `layoutLocked`                                                         | no   | yes (one-at-a-time) | **no**                                                 |

**An unrecognized type throws.** No path may fall back to Form.

### 4.2 Values

- `Form__c.Form_Type__c` gains the value `Freeform`; the field's help text ("Form or Survey") is
  rewritten for three types.
- Spec: `form.type: "freeform"`, and **no** `form.targetObject`.
- `Form__c.Primary_Context_Object__c` stays **blank**. Object-less surveys are created with a fake
  `'Contact'` to satisfy a validation rule (`FinalFormCreateController.cls:383`); Freeform does not
  copy that trick, because F2's mapping page will read this area and a fake value would lie to it.
- `Form__c.Submission_Storage__c` (legacy) stays blank; nothing in the final stack writes it.

### 4.3 Existing code that must stop assuming two types

| Where                                                                                                                                                     | Today                                              | Needed                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `FinalSubmitService.cls:210`                                                                                                                              | `type == 'survey'` → survey path, else object path | Three-way dispatch; unknown type throws                                                |
| `FinalFormActionsService.cls:22,152`                                                                                                                      | `Form_Type__c == 'Survey' ? 'survey' : 'form'`     | Kind lookup — otherwise a cloned Freeform is treated as a Form                         |
| `FinalFormActionsService.cls:84`                                                                                                                          | Import maps any non-survey to `'Form'`             | Kind lookup                                                                            |
| `FinalFormPackageService.cls:111`                                                                                                                         | Rejects types other than form/survey               | Accept `freeform`                                                                      |
| `FinalSpecTransferValidator.cls:105-127`                                                                                                                  | `FORM_TYPES` pair; object required unless survey   | Accept `freeform`; no object required                                                  |
| `FinalSpecDescribeValidator.cls:21`                                                                                                                       | `Boolean surveyContext`                            | Three-way: object required / optional / **absent**                                     |
| `FinalFormActionsSelector.cls:151`                                                                                                                        | Counts only `Form_Response__c`                     | Also count submissions — otherwise a Freeform with data reports as safe to hard-delete |
| `VR_Primary_Object_Required`                                                                                                                              | Skips only Survey                                  | Also skip Freeform                                                                     |
| `FinalAutofillService`, `FinalLinkService`, `FinalSurveyLinkInvocable`, `FinalStudioController` (`setContextObject`, `mintRecordLink`, `invalidateLinks`) | "not survey" means object-bound                    | Explicitly survey-only in F1; revisited in F2/F2.5                                     |
| `finalFormStudio.js:1796` `isSurvey`, `finalPropertyPanel`, `finalStudioSettingsPanel`, `finalAutofillPanel`, `finalDesignRegistry` `appliesTo.formTypes` | Boolean survey checks                              | Capability getters from `c/finalFormTypes`                                             |
| `finalFormsLibrary.js:52`                                                                                                                                 | `formType \|\| 'Form'`                             | Third label                                                                            |

Survey must come out of this with **unchanged observable behavior**, guarded by the existing Apex and
jest suites, which run untouched. (The shared-engine extraction changes the code, so "byte-for-byte
identical code" is not the bar; identical behavior is. The one deliberate exception is D16, the
response-limit race, which Survey also gets fixed.)

## 5. Data model

### 5.1 `Form_Submission__c` — label **Freeform Submission**

One record per submitted Freeform. Name: auto-number `FS-{00000000}`. Sharing: **Private**
(people see only records shared with them), matching `Form_Response__c`.

| Field                        | Type                                                      | Meaning                                                                                                                               |
| ---------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `Form__c`                    | Lookup → `Form__c`, delete **Restrict**                   | Which form. New compared to surveys: gives a Submissions related list on the Form and simple report filters                           |
| `Form_Version__c`            | Lookup → `Form_Version__c`, required, delete **Restrict** | The exact published version that was filled in. The reader renders from this version (D19)                                            |
| `Submission_Key__c`          | Text(64), External ID, **Unique**                         | Idempotency key minted by the browser per submit attempt (D15). A repeat returns the existing submission instead of creating a second |
| `Submitted_Date__c`          | Date/Time                                                 | When                                                                                                                                  |
| `Submitted_By__c`            | Lookup → User                                             | Signed-in submitter; blank for guests                                                                                                 |
| `Completion_Time_Seconds__c` | Number                                                    | Time to complete                                                                                                                      |
| `Session_Id__c`              | Text(255)                                                 | Browser session marker. **Not** an idempotency guard — it survives across submissions                                                 |

**Restrict** means the database refuses to delete a form or version that still has submissions — a
second lock behind the safe-delete fix in §4.3.

Deliberately **not** copied from `Form_Response__c`: `Status__c` (always Completed; no drafts),
`IP_Address__c` (nothing writes it), `Related_Record_Id__c` / `Related_Record_Type__c` (no linked
record in F1; F2 decides).

F2 will add mapping outcome fields (status, message, created record ids, records touched). **Not in
F1.**

### 5.2 `Form_Submission_Answer__c` — label **Freeform Answer**

One row per answered question. Name: auto-number `FSA-{00000000}`. Master-detail to the submission
(it belongs to the submission, inherits its sharing, and is deleted with it).

| Field                      | Type                          | Meaning                                                               |
| -------------------------- | ----------------------------- | --------------------------------------------------------------------- |
| `Form_Submission__c`       | Master-Detail                 | Parent                                                                |
| `Element_Key__c`           | Text(255)                     | The question's permanent id from the spec (see §5.3)                  |
| `Label_Snapshot__c`        | Text(255)                     | The question text at the moment of submitting                         |
| `Answer_Type__c`           | Restricted picklist, required | **What the answer is** (D14). See §5.2.1                              |
| `Value_Unparsed__c`        | Checkbox                      | The answer did not convert to its declared type and is stored as text |
| `Entry_Index__c`           | Number                        | Row number inside a repeating section; blank otherwise                |
| `Text_Value__c`            | Long Text(32768)              |                                                                       |
| `Numeric_Value__c`         | Number                        |                                                                       |
| `Boolean_Value__c`         | Checkbox                      |                                                                       |
| `Date_Value__c`            | Date                          |                                                                       |
| `DateTime_Value__c`        | Date/Time                     |                                                                       |
| `Selected_Options_JSON__c` | Long Text(32768)              | Multi-value answers                                                   |

**Not copied:** `Normalized_Score__c`, `Topic_Snapshot__c`, `Sentiment_*` (survey analytics) and
`Form_Element__c` (nothing writes it).

The value columns use **exactly the same API names as `Form_Response_Answer__c`**, so one shared
writer fills both objects (§7.2). `Answer_Type__c` and `Value_Unparsed__c` exist only on the Freeform
answer; Survey's object is untouched.

#### 5.2.1 `Answer_Type__c` — the storage contract (D14)

The type is decided by the **published question**, never by the shape of the JSON that arrived. The
same question therefore always stores the same way, whether the payload carried `42` or `"42"`.

| Question                                                                    | `Answer_Type__c`                                           | Value column               |
| --------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------- |
| Short Text, Long Text                                                       | Text                                                       | `Text_Value__c`            |
| Email                                                                       | Email                                                      | `Text_Value__c`            |
| Phone                                                                       | Phone                                                      | `Text_Value__c`            |
| URL                                                                         | URL                                                        | `Text_Value__c`            |
| Dropdown, Single choice, Image Choice (single), Yes/No rendered as a choice | Choice                                                     | `Text_Value__c`            |
| Multiple choice, Ranking, Image Choice (multi)                              | Options                                                    | `Selected_Options_JSON__c` |
| Number, NPS, Rating, Opinion Scale, Emoji Scale, Likert, Slider             | Number                                                     | `Numeric_Value__c`         |
| Yes/No, Consent, checkbox                                                   | Boolean                                                    | `Boolean_Value__c`         |
| Date                                                                        | Date                                                       | `Date_Value__c`            |
| Date/Time                                                                   | Date/Time                                                  | `DateTime_Value__c`        |
| Matrix                                                                      | one row per statement, typed by that statement's own value | per row                    |
| File Upload                                                                 | — no answer row; files attach to the submission (§5.4)     | —                          |

**Accepted conversions:** a numeric string converts to Number; an ISO-8601 string converts to Date or
Date/Time; `true`/`false`, `"true"`/`"false"` convert to Boolean; a single value offered to an
Options question becomes a one-item list.

**Invalid values are kept, never dropped:** the raw value goes to `Text_Value__c`,
`Value_Unparsed__c` is set, and `Answer_Type__c` still names the **declared** type. So a row saying
`Number` with an empty `Numeric_Value__c` and `Value_Unparsed__c = true` is self-describing: we
expected a number, we received something else, and here is exactly what the person typed.

**Blank answers store no row at all**, with one exception that is not blank: Boolean `false`. Because
`Answer_Type__c` names the type, `Boolean` on a row means `Boolean_Value__c` is the answer; on any
other row that column is an unused default and carries no meaning.

### 5.3 Question identity (owner question, 2026-09-19)

A question's identity is a **random id minted when the question is created** —
`mintId('el')` → `el_k3f9d2ab`, 8 crypto-random characters (`finalFormStudio.js:1488`). It is stored
in the spec and never changes. `Element_Key__c` holds it. The label is stored separately, so an
answer row remains readable even if its version is somehow unavailable.

| Author action                               | Effect on existing answers                                                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rename the label                            | None. Same id, so reporting still groups them. Each submission is read under the wording **its own version** carried (D19), so a renamed question never re-labels an old answer |
| Move the question (position, section, page) | None. Order comes from the submission's own version                                                                                                                             |
| Change type (Short Text → Number)           | Same id; new answers store under the new type. Old rows keep their own `Answer_Type__c`, so reporting can tell them apart → **publish warning** (D12)                           |
| Delete, then re-add the same question       | New id. Reports treat it as a different question → **publish warning on deletion** (D12)                                                                                        |

### 5.4 Around the objects

- **Files** attach to the submission record (`ContentVersion.FirstPublishLocationId`), as survey
  uploads attach to the response. File questions create no answer row.
- **Report type:** _Freeform Submissions with Answers_.
- **Tab + list view:** _Freeform Submissions_, with an "All" list view.
- **Permissions:**
  - `Form_Builder_Admin` gets create/read/edit/delete + View All on both objects, as for survey
    responses.
  - **No respondent needs permission on these two objects** — signed-in and guest submits both write
    the submission and its answers through the fenced server-side insert
    (`FinalSubmitService.cls:1026`), which can only create app-owned records ("you don't need a key
    to the post office to mail a letter"). The fence list grows from 3 objects to 5, and as of
    2026-09-20 that list is **enforced** rather than described: `insertFenced` checks every
    record's type against `FinalSubmitService.FENCE` and throws on anything else (D28). The one thing a
    signed-in respondent writes under their **own** permissions is an attached file, which uses
    Salesforce's standard content permissions (§7.3).
  - **Two** read-only permission sets ship, and the difference between them is the point (D25).
    `Form_Submission__c` is org-wide **Private**, so sharing decides who sees what:
    - `Freeform_Submission_Reader` — plain Read. **On its own it shows nothing** until a sharing
      rule, a manual share or ownership brings a submission into view. This is what "the reader
      (§8) runs under the reader's own permissions" has to mean to be true.
    - `Freeform_Submission_Admin` — the same, plus View All, for people whose job is every
      submission.
  - Both sets, and `Form_Builder_Admin`, must grant **Apex class access** to
    `FinalSubmissionController` (and `FinalPublishWarnings` for the builder). A missing grant is
    invisible: nothing fails a build, the reader simply refuses to load and publish warnings go
    silent — which reads as "nothing to warn about".

## 6. Creation and Studio

### 6.1 Creation (`finalCreationGallery`)

A third card joins Form and Survey on the kind screen:

> **Freeform** — I know what I want to ask; I'll decide where the answers go later.
> _Pick a template, layout & theme →_

Path: **template → layout → theme → name**. No object step anywhere. The shelf (2026-12-24):

| Starter | Opens with these Salesforce steps |
| --- | --- |
| Blank freeform, Contact Request, Event Registration, Job Application | none |
| Support Request | find or create a Contact by email, then create a Case for it |
| Demo Request | create a Lead |
| Partner Application | create an Account, then a Contact on it |
| Employee Request, Incident Report | create a Case |
| Volunteer Application | find or create a Contact by email |

Starter rules:

- Questions and suggested steps live in `FinalFreeformStarters`; the shelf's names and blurbs in
  `finalCreationGallery`. Starter keys and element ids are permanent.
- `FinalStarterMapping.fit` runs on create. It drops a step whose object this org doesn't have or the
  author can't create, and a row whose field is missing, isn't writable, is the wrong type, or is a
  picklist without every value the starter can send. Publish still checks everything.
- A find-or-create step opens **without** `onMatch`: reuse or update stays the author's call (F2 spec
  D32), and Publish refuses until it is answered.
- Steps are ordinary mapping steps. This is a one-time exception to "nothing is added to the create
  list automatically" (F2 spec D60), approved by the owner 2026-12-24.
- A question that can be hidden is never required. Nothing depends on custom objects or survey topics.
- A typed answer that fills a short field carries a Text length check that fits it. One answer too
  long would otherwise stop every record on that submission.
- Employee Request and Incident Report write the Case subject from a hidden calculated answer
  (“Facilities: Broken chair”, “Injury at Warehouse 2, 2026-12-24: Fell off a ladder”), so a list of
  Cases says who should act.
- Not here: reusable sections and save-as-template (F4).

On create: `Form_Type__c = 'Freeform'`, `Primary_Context_Object__c` blank, spec `form.type =
'freeform'` with no `targetObject`, chosen layout + theme, then land in Build (same as today).

Apex: `FinalFormCreateController.createFreeformFromTemplate` creates the draft and its initial
spec. Survey creation remains a separate entry point with unchanged behavior.

### 6.2 Studio surfaces

| Surface               | Freeform                                                                                                                                                                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Palette → Questions   | The 12 survey widgets **plus** Email, Phone, Date, URL, Dropdown, Single choice, Multiple choice. Two headings so 19 items do not read as one wall. The renderer already supports these input types for unbound questions; only palette entries + mint defaults are new. Survey's roster is untouched (D4) |
| Palette → Blocks      | Unchanged, **including File Upload** (D20). A public Freeform with file questions publishes with a warning (§6.3) until guest uploads are built                                                                                                                                                            |
| Palette → Logic       | Unchanged. Visibility rules and validation already work on questions                                                                                                                                                                                                                                       |
| Palette → Autofill    | **Hidden in F1** (D6); returns in F2 (D7)                                                                                                                                                                                                                                                                  |
| Repeating Group       | **Disabled with the reason shown**, exactly as for object-less surveys: a repeat creates related Salesforce records, which needs an object. The submit engine already stores `Entry_Index__c`, so F2 can enable it without schema change                                                                   |
| Connected object card | Hidden. Surveys only; F2 may replace the idea with Mapping sections (D8)                                                                                                                                                                                                                                   |
| Question settings     | Same inspectors as Survey **minus Topics (chart tags)** and **minus Map to field**. New general inputs use the standard field inspector (label, required, help text, placeholder, choices, Display as)                                                                                                     |
| Settings drawer       | Close at, Closed message, **Response limit** (counts submissions), Public guest access. Record-links/invitations panel hidden — it is record-scoped and needs F2.5                                                                                                                                         |
| Design panel          | Same controls a Form gets. The survey-only paging section stays survey-only in F1                                                                                                                                                                                                                          |
| Preview / publish     | No change; publish is already type-agnostic (`FinalSpecController.publishSpec`)                                                                                                                                                                                                                            |
| Library               | Type column shows _Freeform_; filters and empty-state copy learn the third word                                                                                                                                                                                                                            |

### 6.3 Publish warnings

Warnings name the affected questions and never block. Comparison is against the last published
version.

1. **Type change with answers collected** (D12) — _"Answers already collected for 'Your email' are
   stored as text. New answers will be stored as numbers, so reports will show this question in two
   places."_
   **LATENT — no author can trigger this today** (found 2026-09-20, D26). Nothing in the Studio
   writes a question's `inputType` or its root `type`: a question's type is fixed when it is
   dragged from the palette, and delete-then-re-add is a _different_ question with a new id, which
   is warning 2. Import does not reach it either — `importForm` always creates a new Draft form,
   which has no answers to warn about. The code is correct and tested; it guards a door that has
   no handle until a change-type control exists.
2. **Deleting a question that has answers** (D12) — re-adding it later creates a different question
   for reporting.
3. **Public access + file questions** (D20) — _"'Attach your CV' can't accept files from people who
   aren't logged in. They'll see an error when they submit."_ Guest uploads are their own project
   (`IMPL_PLAN_GUEST_FILE_UPLOAD.md`).

Computing the warnings must never block a publish — but a **failure** to compute them must not look
like "nothing to warn about". The client logs it, because those two outcomes are otherwise identical
on screen and the reassuring one is the wrong one.

**How they are shown.** Every publish asks through `c/finalPublishDialog`, warnings or not (D27).
Publish is the one confirmation in the app whose CONTENT varies — the others ("Reset all
customizations?", "Make this form public?") are fixed sentences and stay on `LightningConfirm`,
which is the right size for a sentence. A plain string cannot hold a list: several warnings ran
together into one paragraph, the bullet characters read as stray dots mid-sentence, and the
standing "the live form updates immediately" note landed where it looked like part of the last
warning.

The dialog counts the consequences in its heading, gives each one its own row, keeps the standing
note outside the list, and names the act on its button ("Publish anyway") rather than saying OK.
It handles the empty case itself rather than letting the Studio pick a dialog by warning count:
an author publishing the same form twice should not find the buttons moved and the wording
changed because a warning appeared.

## 7. Submitting

### 7.1 Dispatch

`FinalSubmitService.run` becomes a three-way switch on the kind: Form → object path, Survey →
`runSurvey`, Freeform → `runFreeform`, unknown → error.

### 7.2 One engine, two answer stores

`runSurvey`'s shared behavior (walk the spec, one typed row per answer, one row per matrix statement,
repeat entries with `Entry_Index__c`, files, everything inside one savepoint) moves into a shared
routine taking a small descriptor:

- the parent object to create (`Form_Response__c` vs `Form_Submission__c`) and how to stamp it;
- the answer object + its parent field;
- whether `Answer_Type__c` / `Value_Unparsed__c` are written (Freeform yes, Survey no);
- whether analytics apply (Survey yes, Freeform no);
- **F2:** what to hand to the mapping transaction once the submission has committed (§7.6).

Survey passes today's descriptor and must behave identically, D16 excepted.

### 7.3 Postures

The answer store is **not** the object-bound Form path, and it does not inherit that path's posture.
Writing a submission is fenced for **both** audiences; the running person's own permissions govern
what is _read_ and what is written **outside** the app's own objects.

| Step                                   | Signed in                                                                                                                                                          | Guest                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Submission + answer rows               | **Fenced system-mode create** (`FinalSubmitService.cls:1026`)                                                                                                      | **Fenced system-mode create** — identical                                                                                     |
| What may be written at all             | The published spec is the allow-list: the walk only collects questions the spec declares, so a crafted payload can never name an object or a field                 | Identical                                                                                                                     |
| Lookup answers re-checked at submit    | The submitter's own permissions (`USER_MODE`, `FinalLookupService.cls:119`)                                                                                        | The guest user's own permissions, same query                                                                                  |
| Version the answers are stored against | The version the client rendered, named in `meta.specVersionId`; a mismatch with the live version is **refused** (D22)                                              | Identical — and this is the audience that meets it, since a guest can be typing while an author publishes                     |
| `Submitted_By__c`                      | Stamped with the running user                                                                                                                                      | Left blank                                                                                                                    |
| File attachments                       | **The respondent's own permissions** (`insert as user`, `FinalSubmitService.cls:1490`) — Salesforce's standard content permissions, not permissions on our objects | **Refused** today (`FinalSubmitService.cls:1332`) and still refused in F1; §6.3 warns at publish instead of failing at submit |
| Reading a submission afterwards        | The reader's own permissions (§8)                                                                                                                                  | Guests never read submissions                                                                                                 |

So neither audience needs any permission on `Form_Submission__c` or `Form_Submission_Answer__c` to
submit ("you don't need a key to the post office to mail a letter"), and F1 writes nothing outside the
submission, its answers, and — for signed-in respondents only — the files they attach.

### 7.4 Duplicate submissions (D15)

The browser mints an **idempotency key** for a submit attempt and resends the same key if it retries.
The server stores it in `Submission_Key__c`, which is unique, so:

- a retry after a lost response returns the **existing** submission and its id;
- a double-click cannot create two submissions;
- a genuinely new submission carries a new key.

A duplicate key is a normal outcome, not an error: catch the duplicate-value failure, re-query, and
return the original submission.

**The key's lifetime is the answers' lifetime** (D23). The viewer clears it on the same line that
clears the answers, so the two can never drift apart: a key that outlives its answers makes the
server answer a NEW form's submit with the PREVIOUS form's submission — success reported, nothing
stored, nobody told. Guest mode decides where that line goes: there the viewer is handed a spec and
never learns a form or version id, so the reset must hang off applying a spec, not off an id.

The server's lookup is **scoped to the form** as well as the key. Scoping cannot fix a stale key on
its own — the unique index is global — but it converts a silent wrong answer into a loud failure,
and a reload mints a fresh key.

### 7.5 Availability and the response limit (D16)

Close date and closed message are shared and unchanged. The Response limit counts **submissions for
the form across all versions** (surveys count responses), which is what the setting's help text
already promises.

Counting and then inserting is not atomic: two submissions arriving at the last free slot can both
pass the count. When — and only when — a limit is configured, acceptance is **serialized** by locking
the form row for the duration of the count and insert. **This fix applies to Survey too** (D16), the
one deliberate behavior change in the shared extraction.

**A known replay is answered before availability is judged** (D24). Otherwise the submission that
took the last slot is told the form is full by its own earlier self — and a guest gets no error
detail and no second chance to notice their answers were already safe. Waiting on the row lock also
takes time, so the replay is re-checked **after** acquiring it, for the twin that commits meanwhile.

### 7.6 Where F2's mapping attaches (D17)

Mapping does **not** run inside this transaction. Apex cannot commit part-way, so a savepoint would
not protect the answers from an uncatchable failure such as a governor limit. The submission and its
answers commit; mapping runs afterwards in **its own transaction** (a queued job, or a platform
event — the invitations code already publishes one from guest context, best-effort). F1 simply leaves
the seam: the submit routine returns the committed submission id, and nothing else in F1 depends on
what happens next.

**To verify when F2 is specified, not assumed:** whether a site guest user can queue asynchronous
Apex in this org's configuration. If not, the platform-event route is the fallback.

## 8. Reading answers (D19)

New `c/finalSubmissionReader` on the `Form_Submission__c` record page (Lightning record page +
standard fields + the reader), backed by one USER_MODE Apex read.

- **Everything comes from the submission's own published version**: question wording, choices, types,
  section headings and order. A later rename, reorder or deletion cannot change what a historical
  submission appears to say.
- Questions that did not exist in that version are **not** shown as "No answer" — they were never
  asked.
- Questions that existed but were skipped render as "No answer", so a deliberate skip stays visible.
- Values are formatted from `Answer_Type__c`: Options as a list, Boolean as Yes/No, Date and Date/Time
  localized, Email/Phone/URL as their natural links, matrix grouped by statement, files as links.
- An answer flagged `Value_Unparsed__c` shows the raw text with a quiet note that it did not match the
  expected type.

**The version is also the dictionary, not just the order.** A choice is stored as its option
**value** — an internal key like `vip`, never the wording the respondent read — so rendering it needs
that version's own option list. Single choice and multiple choice are the same thing at different
cardinalities and must resolve through **one** routine; keeping them apart is how single choice came
to print `vip` where multi-select printed "Priority customer". When the option has since been
deleted there is no wording left: fall back to the stored key with **no** marker, because the
"questions no longer on this form" section renders with no question attached at all, so every answer
there is unmatched and a marker would fire on all of them.

**A matrix is walked from the version's statement list, never from the stored answers.** Walking the
answers takes whatever order the query returned and drops any statement the respondent skipped —
making matrix the one question type where a deliberate skip is invisible, which is the exact
distinction this component exists to draw.

- If the current version words a question differently, the current wording may be shown as secondary
  text; the submitted wording always leads.

A Studio "Responses" area is **not** in F1 (D3).

## 9. Out of scope for F1

Mapping of any kind · Autofill · connected object · record links · invitations · repeating sections ·
Studio responses area · templates beyond Blank · survey analytics · guest file uploads · converting an
existing Form or Survey into a Freeform.

## 10. Acceptance tests

**Apex**

1. Signed-in submit stores one submission + one row per answered question, each with the right
   `Answer_Type__c` and value column.
2. Guest submit stores the same and stamps no user.
3. Matrix question stores one row per statement, typed per statement.
4. Unanswered questions store no row; Boolean `false` **is** stored and reads back as false.
5. A numeric question receiving `"42"` and `42` stores identically; receiving `"abc"` stores text with
   `Value_Unparsed__c` and `Answer_Type__c = Number`.
6. Re-submitting the same idempotency key returns the first submission and creates no second row.
7. Two simultaneous submissions at the last free slot: exactly one is accepted (Survey and Freeform).
8. Response limit closes the form at the configured count across versions.
9. Safe delete refuses a Freeform that has submissions; Restrict blocks the DML even if the check is
   bypassed.
10. Clone, export and import keep the type `freeform` (today's code would silently make it a Form).
11. Publish succeeds with no object, and the describe validator never asks for one.
12. An unknown form type throws instead of taking the object path.
13. Survey and Form submit paths keep their observable behavior; existing suites pass untouched.

**Jest**

14. Creation gallery offers three form types; the Freeform path never asks for an object.
15. Palette shows the grouped 19 items for Freeform, 12 for Survey.
16. Question settings hide Topics and Map to field for Freeform.
17. Settings drawer hides the record-link panel and shows the response limit.
18. Publish warnings fire for a type change, a deletion with answers, and public access with file
    questions.
19. Reader renders from the submission's version: a renamed question shows its **original** wording, a
    question added later does not appear, a removed question still appears, renamed choices read as
    submitted, and a question whose type changed renders both old and new rows correctly.

**Added by review round 2** (D21). Each of 20-23 fails on the pre-review code; they are the
regression net, not decoration:

20. A guest submit naming a version that is no longer live is **refused**, and stores nothing (D22).
21. An idempotency key minted for one form does not answer another form's submit (D23); and the
    viewer mints a new key when a different form, version or record loads, while a retry of the same
    one keeps it.
22. A retry of the submission that filled the last slot returns that submission; a **different**
    respondent still meets the closed form (D24).
23. A user holding only `Freeform_Submission_Reader` is refused an unshared submission, reads it once
    it is shared, and a `Freeform_Submission_Admin` holder reads it either way (D25). A permission
    set is metadata — nothing else in the build notices when it is wrong.
24. (Autofill is separate: it matches choice **values only, never labels**; owner 2026-09-27, see IMPL_PLAN_F2_AUTOFILL 6.4.) Reader: a single choice reads by label; a numeric option value matches its stored string; a
    deleted option falls back to its key; matrix statements hold the version's order against a
    shuffled query result and a skipped statement reads "No answer"; email, phone, URL and files
    render as links.

**Org verification** (deployed and clicked through, not just green tests): create → build with a mix
of widgets and general inputs → visibility rule → preview → publish → submit signed-in → submit as a
guest → read both submissions on the record page → rename a question, publish, and confirm the old
submission still reads as submitted → run the report type.

**Still outstanding as of 2026-09-20**: the **guest submit on a published site** and the **publish
warning dialog** have never been exercised in a browser. Both are covered by tests and neither is
proven. Review round 2 changed the guest submit path in three places, so this is now the least
verified part of F1 rather than the most — and a deploy alone never reaches guests, the LWR site
needs a publish.

---

# F2 contracts — locked now (D9)

F1 must not contradict these. F2's screens and flows get their own spec.

### 1. Mapping is action-owned and lives at the top of the spec

`spec.mapping.actions`, never inside question definitions. It publishes with the version, so a
submission is mapped by the configuration that existed when it was filled in. Each action owns its
field assignments, and each assignment names its own source:

```jsonc
{
  "id": "createContact",
  "object": "Contact",
  "operation": "create",
  "fields": [
    {
      "field": "Email",
      "source": { "kind": "answer", "elementId": "el_email" }
    },
    { "field": "LeadSource", "source": { "kind": "literal", "value": "Web" } },
    {
      "field": "AccountId",
      "source": { "kind": "recordRef", "actionId": "createAccount" }
    }
  ]
}
```

`kind` is one of `answer` | `literal` | `recordRef`. Two actions may read the same answer. Questions
carry no mapping of their own, so deleting a question surfaces as a validation error on the action
rather than a silent break, and the Studio's "this question maps to…" display is a derived index.

### 2. Every answer is stored, mapped or not

Mapping never decides what is kept.

### 3. The submission commits before mapping runs (D17)

Apex has no mid-transaction commit, so "keep the answers whatever happens to mapping" requires two
transactions, not a savepoint. Transaction 1 stores the submission and answers. Transaction 2 runs
the mapping actions.

### 4. Mapping is all-or-nothing per submission, and retry is serialized (D17)

Within transaction 2, all actions share one savepoint: a failed Contact action leaves no orphan
Account behind. The submission records the outcome (status + message) and the ids of records created.
Those ids are an audit trail, **not** the duplicate guard: retry is allowed only from a failed state,
under a lock on the submission row, so two retries cannot run at once.

### 5. Guest writes need eligibility **and** an author grant (D18)

Create is allowed. Update is allowed only for records the server identifies:

- the record a personalized link names (holding the signed link is the authority);
- records created earlier in the same submission;
- records the guest picked in a lookup question.

For the lookup case, and for any guest update, **the record id from the browser is never trusted on
its own**. The server re-compiles the author's filter, re-checks that the chosen record still
qualifies, and requires an **explicit author grant**: opt-in per action and per field, a filter is
required ("any record of this object" is refused at publish), no reaching through relationships, and
the author sees a plain warning that this is a public write surface. Publish records the disclosure;
the submission records which records were touched.

Note: an anonymous guest has no identity to verify, so "verified authority to update this record"
cannot exist for them — the author's grant is the only honest mechanism. Eligibility to _see_ a
record in a lookup is not authority to change it.

### 6. Autofill rules name their own source object

There is no form-level primary object.

### 7. "Map later" means future submissions

Applying new mappings to already-collected submissions is a separate, explicit action, never a side
effect.

### 8. Mappings are validated at publish

Field types, picklist values, required destination fields, and the author's own permissions.
`Answer_Type__c` gives the type check a reliable input: an Email answer mapped to a numeric field is a
publish error, not a runtime surprise.

## Open for the F2 spec — ANSWERED

Every question below was settled in the design session of 2026-09-20 and now lives in
[FREEFORM_F2_MAPPING_SPEC.md](./FREEFORM_F2_MAPPING_SPEC.md), whose ledger continues this one
at D29.

| Was open                                                                                | Answer                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Mapping page's screens; do Mapping sections replace the Connected object card (D8)? | A third Studio mode — Build \| Data \| Design (D29). The Connected object card stays exactly where it is                                                                                                        |
| Record matching / de-duplication                                                        | In F2, not deferred (D31). No default on a match — the author is asked when the action is added (D32). More than one match fails the mapping (D33)                                                              |
| Whether a site guest user can queue asynchronous Apex                                   | Expected to work; a short proof in the org before any runtime code (F2 spec §11). Platform events are not used — background jobs only (D41)                                                                     |
| What the respondent sees while mapping is pending                                       | Nothing. The thank-you screen, immediately, and never a word about a match — that silence is a security property (D34)                                                                                          |
| Where a failed mapping is retried from, and who may retry it                            | A Retry button on the submission, plus a Ready for Retry status for bulk retries within the save's remaining background-job capacity; only Failed and Ready for Retry are retried (D35, revised by D42 and D46) |
| How F2.5 invitations supply the record a personalized link carries                      | Out of scope for F2; the shape is reserved as `recordRef` → `link`                                                                                                                                              |

**D30 corrects D7.** D7 put Freeform Autofill in F2. It now ships in a separate slice _after_ F2,
when Autofill moves out of the left rail into Data mode for all three form types.

## Glossary

- **Answer store** — answers kept as rows in our own table, one row per question, instead of columns
  on a Salesforce record.
- **`__c`** — Salesforce's marker for something custom, made by us rather than shipped by Salesforce.
  `Text_Value__c` is our field; `Email` on a Contact is Salesforce's.
- **Savepoint** — a marker in a database transaction you can roll back to. It only helps for failures
  the code catches, which is why mapping gets its own transaction.
- **Idempotency key** — a one-per-attempt marker that lets the server recognise a repeat of the same
  submission instead of storing it twice.
- **Master-detail** — a strict parent-child link: the child inherits the parent's sharing and is
  deleted with it.
- **Restrict (delete constraint)** — the database refuses to delete a record that still has children
  pointing at it.
- **USER_MODE / `as user`** — the database call runs under the running person's own permissions, not
  the app's.
- **Fenced system-mode insert** — server code that may create only a fixed list of app-owned records,
  enforced by checking each record against that list ("system mode" = the permission check is
  skipped, which is the point: a guest owns nothing and can create nothing, yet must be able to
  leave a submission),
  used so a public guest can submit without being given object permissions.
- **Allow-list** — the published spec is the only source of truth for what may be written; anything
  the browser sends that the spec did not declare is ignored.
