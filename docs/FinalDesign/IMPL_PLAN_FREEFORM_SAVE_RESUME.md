# Freeform Save & Resume · Deferred #2

**Implementation proposal · December 14, 2026 · No runtime change.** [#2](DEFERRED.md) remains deferred. The scope here is published Freeforms in Lightning and on the guest site. Surveys, record-bound Forms and Studio authoring drafts are separate.

## 1. Product contract

**Agreed guest experience.** Email is mandatory. Save immediately without a verification code. Email the private link, ask the respondent to check their inbox before leaving, and offer **Change email** and **Resend email** right there. A correction keeps the same answers and files and revokes the earlier link. Every return through a link requires passing a new code sent to the saved address. The respondent presses **Send code** and does not retype the email (owner, 2026-12-14). No copy-link option, anonymous recovery, or setting that turns off verification.

**Proposed defaults.** One draft represents one in-progress response. Keep it for 30 days from first save, display the actual expiry in the respondent's locale, and never silently extend it. Signed-in respondents use their Salesforce identity. Guests opt in by saving once. Subsequent saves update that draft without sending another email. Submit remains possible without ever saving. No mappings, response counts, completion emails or submission records until final submit.

### First save and correction

Alex reaches Work history on page 3 of 5 on a phone. A required reference is missing and a résumé has finished uploading. **Save & finish later** works on any page without validating the rest of the application.

1. Show **Where should we send your resume link?** Prefill from the configured, visible email answer if available. Otherwise collect a required resume address in this dialog as part of the draft. Validate format. Explain that a code will be needed on return. **Save and send link** or **Cancel**.
2. Commit the partial answers, page, files and address together. Show this confirmation once Salesforce accepts the send request.

> **Progress saved**
>
> We sent a link to **alex@exampel.com**. **Change email**
>
> Check your inbox before leaving. Your draft expires January 13, 2027.
>
> **Resend email** · **Continue editing** · **Done**

3. Alex spots the typo, selects **Change email**, enters alex@example.com and selects **Send new link**. Replace the address on the same draft, invalidate the prior link, pending codes and any other editing grants, and send a replacement. Show the updated address and expiry. Cancel leaves the original unchanged. A delivery failure after a committed correction must never reactivate the old address.
4. Keep the resume address independent of submitted answers. If it differs from the source answer, say “Your form still lists alex@exampel.com” and offer **Update form answer too** when editable. Changing an ordinary form answer never silently changes where access emails go.
5. Allow correction only from the original save confirmation. Give it a separate correction grant that survives a writer change but can only rotate the destination for the original draft. Close that privilege on Continue, Done, expiry, submission or loss of the session. Continue returns to the same page. Done clears the form and local editing state and shows a neutral exit screen. Never show a submission receipt for a draft.

**Accepted tradeoff.** If a mistyped address belongs to someone else, its owner could receive both the link and a code and access the draft before correction. Later revocation cannot undo disclosure. Show the address prominently and keep answers and filenames out of email. Tell admins about this risk before enabling guest saves. Verifying on first save would address it but adds a step the owner declined. Do not present resume verification as proof of the original author's identity.

### Returning

- On another device Alex opens the emailed link in the existing viewer. Show **Continue your form**, the line “We'll send a code to the email address you saved with”, and one **Send code** button. Do not preload draft answers, filenames, progress, prefill context or even a masked address. Opening a link alone never sends mail or consumes it.
- The code goes only to the address stored on the draft. The page never accepts or shows an address. After sending, show the code field and **Resend code**, and explain that only the latest code works. An unknown, replaced, expired or submitted link shows one message: **This link no longer works.**
- After verification restore the last saved visible page, language, repeat entries and retained uploads. Show **Saved [time] · Page 3 of 5**. If the form was republished since the save, open the live version and add **This form changed. Please check your answers.** Leave the missing reference editable. Further edits save for as long as the page stays open. Refreshing or closing it loses unsaved edits. The next visit still requires the link and a fresh code.
- On a regular guest form URL start blank. No public draft search or recovery by address. If the link is lost after departure, start over. For expired, revoked or unavailable access, offer the ordinary form only if it is still open.
- For signed-in users, check current access and respondent identity on every request. On return offer **Resume** with last save and page, or **Start new**. Keep older drafts accessible through a private list if several exist. Start new never deletes or overwrites one. A guest link always follows the guest verification flow, even in a signed-in browser.

## 2. Studio and compatibility

Under **Form settings → Save & Resume**, expose Enable (off), Retention (proposed 7, 14 or 30 days), Autosave (on after first explicit save), and optional Guest email question (one non-repeating email input by stable ID). Display the mandatory guest verification flow inline. No email question is required. The dialog address is draft-only data, never a mapping source.

- Extend [settings.draft](FORM_SPEC_SCHEMA.md) with autosave and optional emailElementId. Use enabled, expiryDays, storage=record and delivery=email for enabled Freeforms. Missing or disabled settings keep current behavior and send no requests. Existing disabled delivery=link defaults must never enable link-only access. Validate on publish, import, clone and guest-access changes. Remap the selected question on clone and flag deleted or incompatible selections.
- Guest saves require a canonical public viewer route and verified org-wide sender configured in the org. Offer an admin test send to the current admin. Check setup before enabling guest saves. Enabling saves for signed-in users needs none of this. A later outage leaves ordinary completion available. Studio preview simulates the dialogs with sample data and never stores drafts or sends mail.
- Add the action beside navigation in finalSubmitBar and layouts rendering their own controls. Include single-page, split, sticky, phone and translated variants. Separate Save from Next and Submit validation. Use [design system](DESIGN_SYSTEM.md) dialogs, keyboard focus return, live save status and one pasteable code field. Keep in-page errors and retry actions visible.
- Update [catalog](COMPONENT_CATALOG.md), [guest rules](RUNTIME_NOTES.md), [data model](DATA_MODEL_DELTA.md), schema §8 and [site setup](GUEST_SITE_SETUP.md) with implementation. Explicitly replace the old copy/local options, permit the draft-only dialog email, and remove raw resume keys from stored payloads. Preserve the rule against persisting upload capabilities.

## 3. Storage and authority

Create a private Form_Draft__c. Use one row per response, storing the form/version, actor kind, respondent User lookup for signed-in saves, guest email, unique resume-token hash, expiry, last save, revision, state and unique submission key. Keep Salesforce ownership separate from respondent identity. Never use the site's shared guest User ID to identify a person. Restrict answer and email access to the service and designated admins. No guest object CRUD or generic record endpoint.

- Store a versioned JSON envelope with stable element IDs, repeat row IDs and ordering, raw supported answers including explicit clears, page ID, language and necessary timing metadata. Validate permitted types, structure, limits and form membership even for incomplete responses. Do not save compiled rules, calculated results, trusted context supplied by the browser, file bytes or access secrets. Reject unsupported sizes before replacing the last good save. Measure maximum supported payload against Long Text Area and Apex heap limits before committing to storage. Never truncate.
- Keep verification and editing state server-side, scoped to draft, purpose and revision of the email/link. Verification codes are short-lived. Proposed one active challenge per draft and one active writer. Store only hashes of link and edit keys. An edit key has no time limit of its own and no inactivity timer (owner, 2026-12-14). The browser holds it in page memory only, so a refresh or closed tab ends it. The server refuses it once the draft expires or is submitted, a newer verified writer takes over, or the address is corrected. Protect short codes with a keyed digest and a separately protected server secret. Persist attempt counts, cooldowns and expiry across requests. No codes, raw links, answers or addresses in telemetry, query diagnostics or error text.
- Use a dedicated opaque link key with at least 128 bits of strength. Resolve exactly one draft by its indexed SHA-256 hash. Prefer a URL fragment consumed by finalGuestHost and removed from the address bar before rendering. Prove routing and email client behavior on the actual site. Do not reuse personalized prefill links. No browser persistent storage of answers or credentials.
- Suggested initial limits are a six-digit random code valid for ten minutes, five attempts per challenge and sixty seconds between sends. Resend replaces the prior code. Rate-limit across challenges, draft creation, address changes, destinations, form and org. Cap emails per form per day (proposed 500, changed by an admin in Settings). At the cap, saving and submitting still work and the respondent is told the email can't be sent today. Apply public-form bot controls before creating records or sending mail. Never let the browser supply message text, sender, destination URL or an arbitrary recipient on resume. See [OWASP guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
- Guest requests enter through FinalGuestController and its public availability gate. Signed-in calls use a separate access-checked controller. Share a narrow draft service. Recheck form, live version, actor, expiry, feature status and operation rights on every read, save, file operation and submit. Only return respondent-safe data after authorization. Never accept a draft ID as proof. A new verified writer retires the previous writer. Reject stale revisions without silently merging answers.

### Proposed operation boundaries

| Operation | Server behavior |
| --- | --- |
| Start | Require an idempotent first-save request. Bind actor, form, current answers and eligible files. Record the version saved on. Return revision, expiry, save time, editing authority and delivery status. Retry must not create another draft. |
| Save | Lock draft, compare revision, validate and replace snapshot atomically, increment revision. No mail. Return the committed revision. |
| Correct address / resend link | Original confirmation only. Lock, check current authority, rotate link and retire outstanding challenges. Keep payload, files and expiry. Rate-limit and report send failure separately. |
| Request code / verify | Match the link, send to the stored address, then verify the latest challenge once under lock. Commit failed attempt counts even on rejection. Only success issues an edit key, valid while that page stays open. |
| Restore | Load the live version and the saved snapshot, recheck access, keep only answers that still fit, issue fresh upload authority, and return safe display metadata. |
| Submit | Use the existing Freeform pipeline and durable retry identity. Retire draft access in the successful transaction. |
| Expire | Deny access by time immediately. Purge payload, grants, unclaimed files and draft records on schedule. |

### Email delivery

**Send through Salesforce email alerts, called from Apex** (owner suggestion, 2026-12-14). Alerts have their own daily allowance, so they don't use up the customer's Apex email quota. The dev org's live limits on 2026-12-15 list them separately: DailyWorkflowEmails 1,845 and SingleEmail 500. Salesforce's action docs also say [alerts have their own daily limit](https://developer.salesforce.com/docs/atlas.en-us.api_action.meta/api_action/actions_obj_email_alert.htm). That allowance is still finite and is shared with the customer's other alerts, so the per-form cap stays, mainly to stop abuse.

- Use two alerts on Form_Draft__c, one for the link and one for the code, each sending to the draft's email field with a fixed, localized template. Call the alert action from Apex after all checks pass. Never fire it from a record change.
- An alert template can only read what is on the record or what its own Apex computes. Never store the raw link or code on the draft to feed it. Derive both with a keyed digest (HMAC) over the draft, a random value stored for that send, and the purpose, using a protected server key. The template computes them while rendering. Rotating the stored value invalidates the old link or code.
- An alert reports less back than an Apex send. Check the remaining allowance first through OrgLimits, treat an action error as a failed send, and never claim the email arrived.
- The sender is a [verified organization-wide address](https://help.salesforce.com/s/articleView?id=000395326&language=en_US&type=1).

Step B0 must prove four things on the real guest site: a guest request can trigger the alert, the template can compute the link and code, sending lowers DailyWorkflowEmails and not SingleEmail, and a customer can choose their own sender address on a packaged alert. If any fails, use Apex sends with the same templates and cap, and budget against the smaller [Apex email limit](https://developer.salesforce.com/docs/platform/apex-dev/references/apex-dev/apex-gov-limits.html).

One save and one return use two sends before retries. Separate save success, mail accepted and actual receipt. Keep a durable pending/failed delivery state. If sending after commit, check that the link or code is still current and skip superseded jobs. Never put plaintext secrets in queued parameters.

On failed delivery show **Progress saved, but we couldn't send your link. Keep this page open.** Offer Retry and Change email. Never claim delivery on a failed or pending request. A failed code send must leave the draft intact. Test quota failures, duplicate clicks, delayed messages and a correction racing an earlier send.

## 4. Integration decisions

### Viewer and autosave

Use a draft manager in [finalFormViewer](../../force-app/main/default/lwc/finalFormViewer/finalFormViewer.js) with explicit new, saving, saved, dirty, offline, conflict and submitted states. Start autosave after the first explicit save for both audiences. Debounce edits, flush on page changes and explicit Save, serialize writes, and queue only the latest unsaved snapshot. Never mark newer edits saved when an earlier response arrives. Preserve edits on connection failure, show last successful save and retry, and warn before leaving with unsaved changes. Do not rely on unload or require connectivity to keep typing. On conflict offer reload with a clear warning before discarding local edits.

Restore after the live version loads and before applying defaults. Saved answers and explicit clears win over defaults and delayed prefill. Recheck current lookup visibility and refresh server-controlled values. At save, the server stores each chosen lookup record's displayed name with the draft, taken from its own lookup search rules and never from the browser. On return, show that name only if the record still passes the live question's access and filter rules. Otherwise clear the answer and ask them to choose again. This is needed because guests cannot ask the server for a record's name by ID today. Recompute [#78 calculated answers](specs/CALCULATED_ANSWERS_SPEC.md), branching and page visibility before rendering. If the saved page disappeared, choose the nearest preceding visible page or the first visible page. Final validation takes the respondent to the first invalid answer. This follows the revalidation and failed-step pattern in [Django formtools WizardView](https://github.com/jazzband/django-formtools/blob/master/formtools/wizard/views.py). Its session storage alone would not provide our cross-device resume.

### Version changes and personalized forms

[FinalGuestController](../../force-app/main/default/classes/FinalGuestController.cls) rejects stale versions and [FinalSubmitController](../../force-app/main/default/classes/FinalSubmitController.cls) checks active publication. Keep those checks for every request, drafts included. Never load an old version just because a browser names it.

**Decided (owner, 2026-12-14): a draft always reopens on the live version.** The draft belongs to the form and records the version it was last saved on. Old versions are never served to a draft, so the live-version checks on lookup search, uploads and submit stay as they are. There is no per-version eligibility setting, revocation or old-version protection to build.

When the live version differs from the saved one, match answers by stable element ID:

| Question on the live version | Saved answer |
| --- | --- |
| Same question, type unchanged (wording, look or position may differ) | Restored |
| Choices changed | Restored only for choice values that still exist. Never match by label |
| Type changed | Restored only if the value is valid for the new type |
| Deleted | Dropped |
| New | Starts with its normal default or blank |

Apply the same rules inside repeat entries. [fitValue](../../force-app/main/default/lwc/finalAutofillFit/finalAutofillFit.js) already covers text, numbers, dates and single choices. Multi-select, yes/no, address, repeat entries and files need their own handling. Show **This form changed. Please check your answers.** whenever the version differs. Leave the stored snapshot untouched until the next successful save, which records the live version.

A republish while the respondent has the page open keeps today's behavior: the server refuses the old version. Saving must also refuse it without altering the last good save, and ask the respondent to reopen the draft. If the form is closed, unpublished, no longer available to this person, or has Save & Resume turned off, fail closed with an explanation. Preserve the draft only until its original expiry.

**Decided (owner, 2026-12-14): no saving on personalized links in v1.** A visit through a personalized link (`c__rt`) never shows the save action, for guests or signed-in users, and the server refuses a save that carries one. Explain this in Studio beside the Enable setting. Submitting through these links is unchanged.

### Files

[FinalUploadService](../../force-app/main/default/classes/FinalUploadService.cls) currently grants 24-hour attempts. [FinalUploadCleanupBatch](../../force-app/main/default/classes/FinalUploadCleanupBatch.cls) expires open attempts. **A draft keeps one upload session for its whole life**, because submit accepts files from only one session.

1. Wait for in-flight uploads or offer to return to editing. Never silently omit a file. On Save verify current actor, attempt, form, version, question, repeat row, size and file state. Link the upload session to the draft and move its record expiry and cleanup date to the draft's expiry, under lock. If the first file arrives after the first save, the next save does this. Keep server-only file associations and minimal safe display metadata. Support inline files by staging them privately first or block enabling unsupported configurations at publish.
2. Update cleanup and removal together. Cleanup already follows the session's dates, so a saved draft's files stay until the draft expires. Removing an attachment on a later save releases it only after that save commits. Failed saves leave the previous set intact.
3. On restore show file names and sizes after verification. Issue a fresh upload token for the same session, so files added later join the saved ones. Tokens keep their 24-hour life. Today a token copies the session record's expiry, so separate the two or a token would last 30 days. Reuse the existing limits and finalize checks across retained and new files. No public download links. Preserve any restrictions on viewing a guest file.
4. The upload session records the version it started on. When a draft reopens on a newer version, move the session and its files to it under lock after rechecking the live question, file types and limits. Files whose question is gone or no longer accepts them are dropped with that answer, and released only after the next successful save.
5. At submission finalize the session's files exactly once through FinalUploadFinalizeService. Expiry cleanup must skip finalized or otherwise referenced files. Test save versus cleanup and submit versus cleanup under concurrent requests.

### Submit and retention

Coordinate FinalGuestController, FinalSubmitController and [FinalSubmitService.runFreeform](../../force-app/main/default/classes/FinalSubmitService.cls). Stop pending autosaves, lock the draft, check revision and current authorization, and validate the latest on-screen answers. Save the Freeform submission key on the draft at first save and reuse it on every return, so one response has one key across devices. Duplicate protection is the existing saved-submission lookup by that key, plus the upload session's own record when there are files. FinalSubmitReceipt does not cover Freeforms or files, so do not rely on it. Preserve the existing form-scoped replay and cap handling. The draft never reserves a submission slot.

Commit submission, answer rows, file finalization and draft retirement together. Only actual persisted submissions retire a draft. On rollback keep the draft and files resumable. On success revoke grants, clear private data and reject late autosaves. A lost response must replay only a minimal acknowledgement to the authorized retry through that submission-key lookup, never reopen the draft or repeat mapping jobs. Document lock ordering and test concurrent submit, save and cleanup.

Schedule bounded, retryable cleanup using a private batch. Enforce expiry before the job runs. Remove abandoned grants, unclaimed file links and draft data, respecting Salesforce deletion and recycle-bin behavior. Document actual retention, job setup, alerting on backlog, delivery failures and storage usage using counts only. Disable new saves independently during incidents. Keep existing verified resumes available where safe. Never remove cleanup while drafts remain.

## 5. Build order and exit checks

**Signed-in users ship first (owner, 2026-12-14).** Release A needs no email, link or code. Until Release B, guests never see the save action and the server refuses guest saves.

| Step | Deliverable | Evidence before advancing |
| --- | --- | --- |
| **Release A: signed-in** | | |
| A0. Feasibility | Dev-org spikes for files kept past the 24-hour upload session, reopening on a republished form with files, and realistic maximum payload | Measured limits and documented supported combinations. |
| A1. Storage | Metadata, private service, locks, permissions, cleanup and feature flag default off | Apex tests for partial saves, access separation, retry, expiry, purge and rollback. No guest object permissions. |
| A2. Journey | Viewer state, navigation, private chooser, restore, autosave and submit | Jest plus Lightning browser run from page 3 through reload and final submit. Separate user cannot see it. |
| A3. Integration | One upload session per draft, reopening after a republish, lookup names, defaults, calculations, limits and submission-key replay | Race tests, second-device restore and saved-record inspection. Unsupported combinations explicitly gated. |
| A4. Release | Studio settings, translations, preview simulation, retention job, docs and rollout | Regression suites, deploy validation and the signed-in checks below. Pilot Freeforms only after sign-off. |
| **Release B: guests** | | |
| B0. Feasibility | The four email alert checks, site link routing and real email clients | Received link and code on a second device. Alerts or Apex sends chosen on evidence. |
| B1. Journey | Delivery, correction, resend, Send code, verified editing and exit | Real inbox and signed-out browser tests. Check actual receipt independently of send acknowledgement. |
| B2. Release | Admin sender setup and test send, per-form email cap, guest lookup names and files, translations and docs | Regression suites, deploy validation and every check below. Pilot public Freeforms only after sign-off. |

### Acceptance checklist

- [ ] Existing disabled forms and other form types retain their exact navigation and submit behavior. Preview writes zero rows and sends zero emails.
- [ ] Guest saves page 3 with required answers missing and no email question. One draft, no code on save, one link, no submission or mapping. Confirm the expiry and correction affordance at phone width.
- [ ] With a prefilled address, correct a typo immediately. Old link, outstanding code and earlier active writer no longer work. Confirm the new inbox receives the replacement. Check answers, files and the optional form-answer correction independently.
- [ ] Try Cancel, Continue, Done, resend, failed sends and overlapping requests. The latest valid address wins. Losing the original session ends correction access. Never leave an inaccessible draft labelled as successfully emailed.
- [ ] Open in a private browser. Verify no answers or filenames before verification. Opening the link alone sends nothing. **Send code** reaches only the saved address. Test expired, wrong, reused and superseded codes, retry limits, successful resume and another return requiring a new code.
- [ ] Signed-in user returns to one and multiple drafts. A second user sees none. Guest and signed-in paths never merge by email.
- [ ] Restore repeated entries, explicit blanks, translated labels, hidden pages, calculated values, uploads older than 24 hours and changed lookup access. Test offline edits, stale tabs, failed autosave, oversized answers and navigation during save.
- [ ] Save, republish with a reworded, deleted, new and retyped question and a removed choice, then resume. Verify matching answers and files return, the rest are dropped, and the change message shows. Republish while the page is open and confirm the last save survives.
- [ ] Keep a verified page open past two hours and save. Refresh and confirm a new code is required.
- [ ] Open a personalized link as a guest and signed in. No save action, the server refuses a save, and submit works as before.
- [ ] Upload a file, save, return and add a second file. Both submit together. Choose a lookup record, save and return: its name shows, and a record that no longer qualifies is cleared.
- [ ] Reach the per-form daily email cap and the org's alert allowance. Saving still works, the message is honest, and no email is reported as sent.
- [ ] Close, disable guest access, and hit the response cap. Verify the live version and mapping targets on the actual submitted record.
- [ ] Simulate double submit, lost acknowledgement, late autosave, failed file finalization and delayed cleanup. Expect one submission, one set of answers, one set of files and one mapping execution. Failed submission leaves the draft usable.
- [ ] Verify expired drafts are immediately inaccessible and later purged, including orphan files. Check that finalized files survive and that no raw keys or codes appear in stored payloads or logs.
- [ ] Run scoped and full LWC Jest suites, affected Apex suites and org deployment validation. Record versions, results and skipped cases. Exercise real guest and Lightning journeys on desktop and phone, including keyboard-only use and long translations.

**Outside this release:** reminder campaigns, public email-only draft discovery, anonymous or browser-only storage, admin editing of unfinished responses, finishing a draft on an old version and survey scoring.
