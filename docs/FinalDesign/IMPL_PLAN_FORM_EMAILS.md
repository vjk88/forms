# Form emails: team alert + "Email me a copy" (design v7, built 2026-12-22)

## As built (differs from the design below)
- **An event starts the sending Flow, not the row.** Salesforce refuses an email alert that a site
  guest triggers, because the guest can't read the row ("invalid cross reference id"; proven on the
  public site). Apex saves the row, then publishes `Form_Email_Ready__e`. The Flow
  `Form_Emails_Send` runs as the default workflow user and sends the alert, a second or two later.
  Salesforce only allows "run as" on event-started Flows; a scheduled path still ran as the guest.
- A second Flow, `Form_Recipient_Clean_Up`, deletes a sent row five minutes after it was created.
- **The Flow sends everything** (owner 2026-12-22). Users and Contacts get an alert; a plain address
  gets the Flow's own Send Email. Just before that, the Apex action `FinalEmailSendAction` checks the
  95% line and fills in our template, because Send Email refuses a template when there is no User,
  Contact or Lead ("Recipient ID is required when using templates"; tested).
- The 10-minute check (`FinalEmailWorker`) sends nothing. It hands held copies back to the Flow when
  there is room, and clears old rows.
- An email still Pending after 30 minutes becomes Failed (never re-sent). Forms Home shows how many
  emails failed in the last day, with the latest reason.
- Answers and addresses are blanked before a row is deleted: the Recycle Bin keeps rows 15 days.
- If the matched Contact is locked or gone, the response is saved without the Contact.
- Guest copies to a plain address go out without a verified sender address, at least in the dev org.

## Why
Every paid competitor ships submission emails as a switch on the form (FormAssembly auto-responder,
Formstack for Salesforce alerts, Titan after-submit actions, Jotform/Microsoft Forms receipts). Only
native Salesforce Surveys leaves it to a hand-built Flow, and that is our answer today. A buyer asks
"does the respondent get a confirmation?" in the first demo. Email is a checkbox, not a
differentiator: build the small version, and keep it Salesforce-native so admins can extend it.

## Principles (owner)
1. **Prefer Salesforce email alerts.** Use a User or Contact alert only when its email matches the
   chosen destination. Direct Apex sends to that same destination use the 95% rule below.
2. **Our emails are defaults.** Admins can build their own alerts and Flows per form or per use case
   on top of the same records.
3. **Email never blocks a submit**, and each email has one route: Users and Contacts by email alert,
   a plain address by Apex email. No backup route.
4. **Match the Contact once at submit** for Forms, Surveys and Freeforms. The match identifies the
   respondent. The admin's delivery setting chooses the mailbox. Mapping never decides either.

## What people see
**Studio → Settings → Emails** (per form, new section in `finalStudioSettingsPanel`, DESIGN_SYSTEM.md
tokens and patterns, new hand-drawn section icon in `finalStudioIcon`):
- **Tell my team:** a picker of Salesforce **users only** (groups: possible later, see Open).
- **Respondent copy** starts off. Turning on "Offer 'Email me a copy of my responses'" reveals:
  - **Email question.** Pick any email question outside a repeating section, including a bound
    email field on a regular Form. Auto-select the only eligible question on first setup. Save
    the question ID. This answer also supplies the email for Contact matching when needed.
  - **Send the copy to** (one choice per form):
    - **Email answer first** (default). Use the answer when present, otherwise the signed-in
      person's Salesforce email.
    - **Salesforce email first.** Use the signed-in User's email, or for a guest the Contact
      email from their verified personal link. If neither is available, use the selected answer.
  - **Send it with our default email.** Turning this off still creates the recipient row with
    the chosen destination and rendered answers. Only the admin's automation sends the copy.

**Org settings page** (`finalSettings`, where the Google address search is set up): a new **Emails**
section with **"Tell these people when emails are held by the daily limit"**, a picker of Salesforce
users saved on `Final_Settings__c`. It is one list for the whole org.

**Forms Home → Needs attention:** one row while copies are waiting, "12 response copies are waiting to
be sent. The org is close to its daily email limit." It clears once they've gone out.

**Studio and Publish warnings.** While copies are enabled, show applicable warnings beside
the setting and in the Publish review. Keep the form publishable.
- Multiple eligible questions with no selection, or a saved selection that was deleted, changed
  type or moved into a repeat: "Choose an email question. Until then only signed-in people can
  request a copy." Never silently switch a saved selection to another question.
- No eligible question: "Only signed-in people can request a copy. Add an email question outside
  a repeating section to offer copies to guests."
- If the selected question can be hidden, explain that guests can request a copy only when
  they see and answer it.
- For Salesforce email first, warn that the copy can go to a different address than the one
  entered. With no Contact link configured, explain that guests use the answer.
- When a Survey or Freeform has a Contact mapping step, show one note: "We match the respondent
  when they submit. A Contact found or created later by mapping won't change the match or
  receive another copy." This is a Studio check only. Sending never reads mapping steps.

**On the form:** "Email me a copy of my responses" checkbox above Submit.
- Signed-in people always see the box when copies are on. Guests need a visible, answered email
  question, including on personal links. Clearing or hiding it clears the guest's opt-in.
- Explain the destination beside the checkbox before submit. Show the answer when it is used,
  "your Salesforce email" for the User, or "the email on file for this link, if available, otherwise
  the email you entered" for guests on personal links with Salesforce email first. Never reveal a
  stored Contact address or lookup result. Translate the checkbox and destination text.
- If the respondent changes the chosen address or its source after ticking the box, clear the
  selection so they can confirm the new destination.

**Example.** Priya opens a personal Contact link sent to her work address and enters her
personal address in the selected question. Email answer first sends the copy to her personal
address. Salesforce email first uses her Contact's work address. Both submissions identify
the same Contact, even if a later mapping step creates a different Contact.

## Data model
**`Form_Recipient__c`**: one row per person per submission. Short-lived.

| Field | Holds |
|---|---|
| Type__c | `Team` or `Copy` |
| Recipient_User__c | Lookup(User) for a team alert or a copy routed to the signed-in User |
| Recipient_Contact__c | Lookup(Contact) only for a copy routed to the matched Contact |
| Recipient_Email__c | Email answer from the selected question, if present, for admin Flows and tracing |
| Destination_Email__c | Resolved destination for this send, including custom sends |
| Form__c | Lookup(Form__c) |
| Related_Record_Id__c | Text(18): what the submit created (any object, so text, not a lookup) |
| Language__c | Respondent's language |
| Subject__c | Rendered email subject |
| Body__c, Body_2__c, Body_3__c | Consecutive parts of one email body, each a long text field of up to 131,072 characters |
| Use_Default__c | Checkbox: copy of the form's "Send it with our default email" (Team rows: always true) |
| Status__c | Pending / Waiting (held by the 95% rule, sent later) / Sent / Skipped / Failed |
| Detail__c | Why skipped or failed (lookup error, allowance, send rejected…) |

**Answer text.** Built at submit from the published questions and the server-checked answers already
in memory, never by querying the saved response (a regular Form has no response record holding its
questions). One shared Q&A text builder makes it for every form type: form order, labels in the
respondent's language, hidden and blank questions left out, repeats listed entry by entry, uploads
as file names. [Sealed responses](IMPL_PLAN_SEALED_RESPONSES.md), an optional per-form feature, use
the same builder. Neither feature needs the other, and either can ship first. When both are on, the
text is built once and reused.

**Long responses.** Split the full answer text using the same pattern as `FinalSpecStore`, keeping
each emoji's surrogate pair together and leaving unused fields blank. Both alert templates and
the Apex send join the parts in order in one email, with no added text between parts. Start
with three fields as in `FinalSpecStore`. In Step 0, verify the largest supported response
and add more fields if needed. Never send a partial copy.

**"Failed" means Salesforce refused the send** (allowance used up, invalid address, Deliverability
off), never inbox delivery: we can't see bounces or receipt for these addresses.

**Response stamping:** set `Respondent_Contact__c` on `Form_Response__c` (Survey) and
`Form_Submission__c` (Freeform) during submission. This lookup is independent of the alert
recipient. A regular Form uses the match for routing without adding a field to the customer's record.

## Shipped automation (all visible in Setup / Flow Builder)
- **Two email alerts on Form_Recipient__c, two templates:**
  - `Team_Alert`: recipient = Related User (Recipient_User__c). Template: "New response to
    {form}", answers, **Open record** button (link built from Related_Record_Id__c).
  - `Respondent_Copy`: Related User and Related Contact, with exactly one lookup populated for
    an alert. Template: "Your responses to {form}", answers, no internal link. Direct sends use
    the same subject and body.
  - Sender: a verified organization-wide address. Admins may add fixed extra recipients in Setup
    (they get every form's emails).
- **One record-triggered Flow on every Form_Recipient__c create**, with no entry filter.
  - Immediate path: a Decision checks `Use_Default__c` and `Status__c = Pending`. For eligible
    Team rows with a User, fire `Team_Alert`. For eligible Copy rows with exactly one matching
    lookup, fire `Respondent_Copy`. A direct Apex copy has both lookups blank and skips both
    alerts. Custom rows skip all packaged sending, including Apex.
  - Scheduled path, **5 minutes after create**: re-read the row by Id. Delete it if its current
    status is Sent, including direct Apex and custom sends. A missing row needs no work.
  - The sender records its outcome. An admin Flow marks a custom send Sent when accepted.
    Daily cleanup catches late Sent rows older than five minutes and expires Failed, Skipped
    and still-Pending rows after seven days. Cleanup never sends an email.
- **One job every 10 minutes sends the Waiting copies late.**
  - Oldest first, only while the org is under 95%, then it stops until the next run. It locks each
    row and rechecks it is still Waiting, so nobody gets two copies. It sends the saved subject and
    body to the saved address.
  - Only copies held by the limit are sent late. Failed rows are never re-sent. A copy still waiting
    after seven days becomes Failed with the reason, then follows the normal cleanup.
  - Salesforce's scheduler has no "every 10 minutes" option, so each run books the next one. That
    uses one scheduled-job slot. Publishing a form with copies on starts the job if it isn't running.
- **Limit notice:** a third alert and template, `Limit_Notice`, sent to the users chosen in org
  settings. It goes by email alert, so it works while Apex email is held. At most once a day, when
  the first copy of that day is held. Says how many are waiting and that they'll go out by
  themselves.
- **Admins extending it:** copy our Flow, or build their own on Form_Recipient__c filtered by form
  (different alert, extra conditions, per-use-case recipients). No changes on our side.

## What happens on submit
Use the same resolver inside the three new-save paths in `FinalSubmitService.run`. Skip Preview,
record-page edits, refused saves and replays. Read settings from the published version. The client
supplies opt-in and answers only. Keep team IDs and lookup results out of the guest spec.

1. **Match the Contact at submit.** For forms configured for respondent copies, resolve once
   independently of the checkbox. For Surveys and Freeforms, stamp the match on insert, respecting
   the existing anonymous setting. An unticked box never creates a Copy row. First match wins:
   1. The Contact identified by the server-verified personal link (`c__rt` via
      `FinalLinkService.LinkSubmit.verifiedRecordId()`). Ignore non-Contact targets for matching.
      Never accept a raw URL or payload ID. Existing link validity checks still apply.
   2. The signed-in User's [linked Contact](https://help.salesforce.com/s/articleView?id=000386163&language=en_US&type=1)
      (`User.ContactId` when available). Check the actual
      running user, since signed-in site members also submit through `FinalGuestController`.
      A User without a linked Contact is still eligible for a User alert.
   3. The oldest Contact with the selected email answer, ordered by CreatedDate then Id.
      Use only the published question's visible, valid, nonblank answer. If no match, leave the
      lookup blank. Never guess from a different email question or assume a regular Form's new
      target record represents the respondent.

   If a lookup fails, record the reason on the Copy row when present and continue with the
   available destination. A Freeform uses its submission Id immediately. Mapping can be absent,
   succeed, fail or retry. It never supplies or changes the match, sends a copy or delays an alert.

2. **Choose one destination** for a requested copy using the admin's preference above. Store it
   in `Destination_Email__c` before inserting the recipient row. Preserve the typed address separately.
   Compare trimmed addresses case-insensitively. If the destination matches the signed-in User's
   email, set only `Recipient_User__c`. Otherwise, if it matches the resolved Contact's email,
   set only `Recipient_Contact__c`. Otherwise leave both blank for a direct send. A mismatch
   never redirects the copy to a different mailbox to qualify for an alert.

3. **Send after a successful save.** Create a Team row per picked active user and a Copy row only
   for an eligible opt-in. An un-emailable team member is skipped with a reason and the rest
   still go. Use the published default-send setting for the copy. If off, the admin's Flow owns
   delivery. If on, the Flow handles alerts and Apex handles an address without a matching lookup.

4. **95% rule, no backup route.** A failed alert is recorded as Failed and is not re-sent through
   Apex. Before every direct send, including a signed-in respondent's different
   email answer, check `OrgLimits` SingleEmail. At 95% used or higher, save the row as Waiting
   and let the 10-minute job send it. The last 5% stays for the customer's own emails.
   Otherwise record Sent on acceptance or Failed with the reason on rejection. No per-form cap.
   Keep the bot checks and submit rate limit. No delivery failure should undo the save.

## Non-goals (v1)
- Outside addresses as team recipients; public groups (later: expand members at send time).
- Answer-based conditional emails, email chains, an email designer (admins use their own Flow).
- Admin-picked templates in Studio. Attachments (file names only).
- Emails on record-page edits.

## V2
- Email the Contact a mapping step creates (Survey/Freeform) by alert instead of using an Apex email.
  It means waiting for the mapping job, so it is parked (owner, 2026-12-22). In v1 that person's copy
  goes by Apex email to the address, at submit.

## Anti-goals
- A submit that fails or slows down because of email.
- A public form able to drain the org's daily Apex email allowance (95% rule).
- Using up the customer's 5,000/day Apex email limit in normal operation.

## Step 0: check before building (shared with Save & Resume B0)
On the real guest site, prove:
1. A guest submit can create a Form_Recipient__c row and our Flow fires the alert to a Contact.
2. Direct Apex sends from the org-wide address work for a guest and for a signed-in User whose
   chosen answer differs from their Salesforce email.
3. Measure DailyWorkflowEmails and SingleEmail separately for a Related User alert, a Related
   Contact alert and a direct send. If an alert consumes SingleEmail too, apply the 95% guard to
   that route before sending.
4. The 5-minute scheduled delete covers every route and doesn't cancel a queued email. Check
   an Apex send marked Sent after insert and a custom send with Use_Default__c off.
5. Both alerts and the Apex send produce one complete email in Gmail and Outlook. Check a short
   answer list and one spanning all three fields, including the last answer and both joins.
6. A customer can set their own From address on a packaged alert.
7. The 10-minute job starts on publish, keeps booking its next run (also after a run that errors),
   and a copy left Waiting is sent by it.

If 2 fails, log the failure and keep the chosen destination. Never substitute a different mailbox.
If 1 fails, test firing the alert directly from Apex. If 4 fails, move cleanup to a scheduled job
covering the same rows.

## Done means
- Dev org, real inboxes: guest copy (matched Contact and unmatched), signed-in copy, team alert with
  a working Open record link, in the respondent's language, for Form, Survey and Freeform.
- For each form type, test both delivery settings with matching and differing addresses. Verify
  the actual inbox, exactly one copy, the independent Contact match and unchanged typed address.
  Include an internal User, a signed-in member on the public site and a guest with a personal link.
- Verify the Contact order with conflicting sources, a non-Contact link, a User without a linked
  Contact, duplicate matching emails and no match. An anonymous response keeps its Contact blank.
  For Surveys and Freeforms, check the stamp before mapping, then with no steps, success, failure
  and retry. Include a Contact created by mapping when there was no match at submit. The stamp
  stays blank in that case and no additional email goes out.
- Sent rows are removed on the five-minute check across all routes. Verify late custom sends,
  Failed, Skipped and stale Pending rows reach daily cleanup. A forced failure records its reason.
- Unticked box = no copy. Preview and record-page edits = nothing. Apex allowance ≥95% used =
  submit fine, plain-address copy Waiting, one notice that day. Once under 95%, the job sends each
  waiting copy exactly once, including when two runs overlap. "Send it with our default email" off = row
  created, nothing sent by us.
- A Contact lookup that throws still permits delivery to the available address within allowance.
- Check bodies just below, at and above each field boundary, including an emoji across a split.
  An oversized body leaves the saved response intact and sends no partial copy.
- Apex tests cover the above cases, inactive team members and an alert failure recorded as Failed
  with no Apex send. Jest covers the Studio options, publish warnings, stale question
  selection, translated destination hints and clearing opt-in when the address changes or hides.

## Open
- Public groups in the team picker (expand members at send time; adds ~30 min).

## Left to the builder
Other field lengths, exact Publish warning wording, template styling within the
design system.

## Estimate
~2.5 hours of my time, mostly step 0 on the guest site, deploys and inbox testing.
