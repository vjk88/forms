# Sealed responses: an optional unchangeable copy of each submission (design v2, 2026-12-22, not built)

## Why
Today a response can be changed quietly and nobody can prove what was originally sent:
- **Regular Form:** answers go straight onto the customer's record (Case, Lead…). Anyone with edit
  access changes them, and we keep no copy of what was submitted. `Form_Submit_Receipt__c` holds
  only a duplicate-check fingerprint, which can't be turned back into answers.
- **Survey / Freeform:** answers live on `Form_Response_Answer__c` / `Form_Submission_Answer__c`.
  Nothing blocks editing or deleting them (the response triggers only start mapping jobs).

Buyers in intake, compliance, consent and applications need "this is exactly what the person
submitted, and it hasn't been touched."

## Owner rulings
- **Optional, per form** (2026-12-22). For companies that want an unchangeable response. Off by
  default.
- **Not linked to emails** (2026-12-22). Emails work with sealing off, and the reverse.
- **One record per submission** with every question and answer as readable text, not one row per
  answer.
- **No edits ever.** Deletion only through our logged **privacy erase**, never a plain delete.

## Goals
- On a form with sealing on, every new submission (Form, Survey, Freeform; guest and signed-in)
  writes one sealed record at submit, in the same transaction as the save.
- **All or nothing:** with sealing on, a sealed copy that can't be written rolls back the whole
  submission, so no response exists without its promised copy. With sealing off, none of this runs.
- Nobody can edit or delete it, admins included, except through privacy erase.
- Anyone who can see the form's responses can read it and check that it hasn't changed.
- Share one Q&A text builder with [form emails](IMPL_PLAN_FORM_EMAILS.md). It turns the published
  questions and server-checked answers, already in memory at submit, into readable text. Whichever
  feature ships first builds it. When both are on, the text is built once and reused.

## Non-goals
- Backfilling submissions made before sealing was turned on (we can't prove what they originally
  said). Turning sealing off later keeps existing sealed records protected.
- Sealing the uploaded files themselves (name, size and fingerprint only).
- Protecting the customer's own Case/Lead from edits. That record is theirs. We only make changes
  visible ("compare with live").
- Shield Field Audit Trail / Event Monitoring integration.

## Anti-goals
- Any cost or new way to fail for a form with sealing off.
- A noticeably slower submit on a form with sealing on.
- Any path, admin UI or API, that edits the sealed text.
- An undeletable record that blocks a lawful erasure request.

## Data model
**`Form_Sealed_Response__c`**: one per submission on a form with sealing on. All fields read-only after insert.

| Field | Holds |
|---|---|
| Form__c, Form_Version__c | Which form and version |
| Form_Type__c | Form / Survey / Freeform |
| Related_Record_Id__c | Text(18): the Case/Lead/… (Form), Form_Response__c (Survey), Form_Submission__c (Freeform) |
| Submitted_Date__c | Server time of the save |
| Submitted_By__c | User, blank for guests |
| Is_Guest__c, Language__c, Link_Record_Id__c | Context |
| Sealed_Text__c | Long text (131,072): the readable copy (below) |
| Overflow__c | Checkbox: the rest continues in an attached ContentVersion text file |
| Fingerprint__c | SHA-256 of the full sealed text (field + overflow file), hex |
| Erased_Date__c, Erased_By__c, Erase_Reason__c | Set only by privacy erase |

**Sealed text format:** a sealed header, then the shared Q&A text (form order; labels as they read at
submit time; hidden-by-rule and blank questions left out; repeating sections listed entry by entry).
Sealing adds size and sha256 to each upload's name:
```
Sealed response · Contract Intake · v3
Submitted 2026-12-21 10:42 UTC · Guest · English

Full name: Priya Shah
Work email: priya@acme.com
Contract value: $48,000
Attachments: msa.pdf (212 KB, 3a7c…)
```
Line endings and encoding are fixed (LF, UTF-8) so the fingerprint is reproducible.

## Protection
- A **managed before-update / before-delete trigger** on Form_Sealed_Response__c refuses every change
  (`addError`) unless the privacy-erase service has set its one-transaction flag. Subscribers can't
  deactivate or edit managed triggers.
- Overflow ContentVersion: same rule through the existing ContentVersion/ContentDocument trigger path
  (block new versions and deletes of files linked to a sealed record).
- Object permissions: Read only in shipped permission sets. No Edit/Delete granted anywhere.
- Insert happens in system mode inside `FinalSubmitService.run`, after the answers are written and
  before the submit completes, so a failure rolls everything back. Guests never get direct access.

## Privacy erase
- Run from the sealed record ("Erase response…", with a required reason) or from Apex for bulk
  requests.
- Allowed only for users with the custom permission **Erase form responses** (shipped in its own
  permission set, assigned by the admin).
- Erases: Sealed_Text__c and overflow file, plus the linked Survey/Freeform answer records and their
  response/submission row. **Does not touch** the customer's own Case/Lead (theirs to handle).
- Leaves a shell: form, dates, Erased By/Date/Reason, original fingerprint (proves a record existed
  without revealing content).

## Studio / record page
- **Form settings:** a switch, **"Keep an unchangeable copy of each response"**, off by default. It
  is saved and published with the form, and the server reads it from the published version. Help
  text says it covers submissions from now on.
- **"View as submitted"** on the Survey response, Freeform submission, and (via a small related list
  or quick action component) the customer's record for regular Forms.
- **"Check it hasn't changed"**: recomputes the fingerprint (sealed text intact?) and compares the
  sealed answers with the live record/answer rows, listing differences ("Contract value: submitted
  $48,000, now $52,000").
- Read access follows whoever can already see that form's responses.

## Step 0 (before building)
1. A managed trigger blocks update/delete for a System Administrator in a subscriber-like context
   (verify in a scratch org with the package installed, not just the dev org).
2. Sealed insert inside a guest submit stays within CPU/heap on the largest test form (repeats +
   uploads).
3. Overflow file path works for a >131k response.

## Done means
- Dev org, sealing on: a guest and a signed-in submission for each form type each create one sealed
  record with the expected text and fingerprint. Sealing off: no sealed record and an unchanged
  submit.
- A forced sealing failure leaves no response, no sealed record and no email behind.
- With emails also on, the email and the sealed copy show the same answers. Each also works alone.
- Edit and delete attempts by a System Administrator (UI and API) fail with a clear message.
- Changing a Case field after submit → "Check it hasn't changed" lists the difference.
- Privacy erase by a permitted user blanks the content, deletes the answer rows, leaves the shell;
  an unpermitted user can't.
- Apex tests for all of the above; jest for the View/Check components.

## Left to the builder
Exact label of the record-page component, date/number formatting in the text (respondent's locale vs
UTC: pick one and keep it fixed for the fingerprint), bulk-erase batch size.

## Estimate
~1 hour of my time, mostly deploys, tests and the managed-package trigger check.
