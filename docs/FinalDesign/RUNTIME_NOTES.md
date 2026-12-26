# Runtime & Security Notes

> Implementation constraints for the runtime / Apex layer of the rebuild — the "how it must be built"
> rules that don't belong in the component catalog. Component attributes live in
> [COMPONENT_CATALOG.md](./COMPONENT_CATALOG.md). Authored 2026-07-03.

## One renderer, two hosts — why `finalGuestHost` exists

**Law: `finalFormViewer` contains no guest code, and never will.**

There is exactly one component that renders a form — `finalFormViewer` — used on
record pages, app pages, the Studio preview and the public site alike.
`finalGuestHost` renders nothing. It is the **only** thing that touches the
`FinalGuestController` family: it fetches the guest-projected spec, feeds it to
`finalFormViewer` through the `spec` API, and owns the submit via `delegateSubmit`.
Handed a spec that way, the viewer issues **no Apex calls of its own**.

The reason is containment. A guest gets a projected spec (field and object names
stripped), a single permitted Apex class, and a system-mode insert bounded by the
published spec; an authenticated user gets the full spec and `as user` DML. Teaching
one component both postures would put every guest rule inside the component that
also runs inside Salesforce, where a mistake is publicly exposed. A wrapper keeps
the blast radius at one file that only guests ever load.

**Consequence to remember:** `finalFormViewer` placed directly on a public page
shows **"The form could not be loaded"** — it asks through `FinalSpecController`,
which a guest cannot answer. That is a misplacement, not a bug. Seen on this org's
site Home page 2026-09-11.

Plain-language version, with the placement rule and a diagram, lives in
[GUEST_SITE_SETUP.md](./GUEST_SITE_SETUP.md) §3a — send anyone confused there.

## Native base components — normalise their values where they enter our code

`lightning-input-field` returns a lookup's selection as an **array** in `event.detail.value`
(`["001…"]`), per the official component reference, even though multi-select lookups are not
supported. Native values are normalised at the single point they enter our code —
`finalElementRenderer.handleNativeFieldChange` — so the answers map, Autofill and submit only ever
see a plain record Id.

**The standard lookup loads on demand (2026-12-25).** `lightning-input-field` brings a rich text
editor and a data table with it, about 380 KB compressed. It lives alone in `finalStandardLookup`, which
`finalElementRenderer` fetches with `import()` only when a question shows it. Public forms and surveys
never do. Writing either tag straight into another `final*` template puts the download back on
every public form; `finalStandardLookup/__tests__/onDemand.test.js` fails if someone does.

**Why this is law (2026-09-13):** passing the array through made Autofill's record read wait
forever — an array is not a record Id, so LDS `getRecord` never resolves — and the form sat on
"Finishing Autofill…" until its 10-second timeout while filling nothing. Submit would also have
written an array into the lookup field. Every Jest test passed, because the `lightning-input-field`
stub hands back whatever the test sets.

**Rules:** before wiring a base component's event or value, read its official reference for the
exact `event.detail` shape; normalise at the boundary; and write the test fixture in the documented
shape, not the one you assumed.

## Submission retries

The viewer generates one random submission key on the first send and keeps it through retries,
including a timeout or an empty reply. A fresh form session gets a new key. Reloading the page
starts over, so retry on the open page to avoid submitting twice.

- An unchanged retry returns the committed result without another write, file link, mapping job or
  response-cap slot. A changed retry shows an error and preserves the original submission. For
  example, if a $100 expense was saved but its confirmation was lost, retrying $150 cannot confirm
  that edit. A new expense with its own key can legitimately be another $100.
- If an author republishes a Freeform, a retry carrying the original version and answers can
  still confirm the existing submission, even if an optional file question was left empty.
  A new guest submission against the old version shows “This form changed. Reload it
  before submitting.” This also applies when the viewer opens an optional upload
  session on Submit or already has a session from the old version. The page keeps
  the unsent answers visible until the respondent reloads.
- Reconnecting a cached viewer can replace its upload session while keeping its submission key.
  For a Form or Survey the server can find the consumed upload by form, caller, host and submission
  key. It checks before applying current upload rules and again under the form lock. An unchanged
  retry reuses the original file links. A different selection requires a new submission.
- If the original save spent a guest ticket or filled the last slot, opening a replacement upload
  session can fail. The viewer can then send the same key and answers with `meta.confirmOnly`.
  Both controllers stop after checking the stored result. A miss shows an error and cannot write
  anything. An initial submit still requires a working upload session when staged uploads are on.
- The server compares version, answers, repeat rows and deletions, record and link context, and
  selected file references or inline file names and content digests. For calculated answers it
  compares the question IDs, sorted because order has no effect. The server computes their
  values and ignores browser estimates. Language, timestamps and
  refreshed bot tickets do not identify a different response. A pre-upgrade Freeform or consumed
  upload without a hash reports that the original was saved and a match cannot be verified.
- Freeforms and native uploads use their existing submission and upload rows. Other browser
  attempts use `Form_Submit_Receipt__c`. The comparison hash commits with the write. Guest
  confirmations never include a Salesforce record ID. A signed-in save requires a returned
  record ID before the viewer completes the upload session or redirects.

The separate attempt key and payload comparison follow the approach in
[AWS Powertools' idempotency implementation](https://github.com/aws-powertools/powertools-lambda-python/blob/develop/aws_lambda_powertools/utilities/idempotency/persistence/base.py#L220-L246).
Final Forms uses Salesforce transactions and the existing row locks for concurrent submissions.

## Native file uploads — `settings.uploads.transport = stagedV1`

Forms use native Salesforce Files uploads wherever the org has them switched on; authors have no
switch (owner 2026-12-24). `FinalUploadPolicy.followOrg` writes the transport when Studio opens a
form; `forPublish` does it again on publish, except that a form with no file question stays unmarked.
Submitting with nothing attached needs no upload session, so it works where uploads aren't set up. The browser sends bytes through
`lightning-file-upload`, without a record ID. Apex receives metadata and receipt references, not
Base64. A form already live keeps the inline path (879 KB in all, signed-in people only) until it is
published again. Orgs with uploads switched off stay on the inline path, and Publish warns when a
public form there asks for files.

- **Nothing is saved until a file arrives** (PR 495, `specs/IMPL_PLAN_UPLOAD_RECORDS_ON_ARRIVAL.md`).
  The session and each file question's tag are signed tokens (`FinalUploadToken`: HMAC bound to the
  caller's user Id); page loads and Upload Files write no records.
- The first accepted file creates the one private `Form_Upload__c` for the visit; every later file
  adds an entry to its `Files_JSON__c` under a random server-made key.
- `FinalUploadGuard` checks the tag and every limit on arrival, clears the marker and stamps the
  attempt key. The viewer trusts server status, never `uploadfinished` (it also fires after a
  refused or cancelled upload).
- Final submission validates the files named by key, creates business records, inserts
  `ContentDocumentLink` rows (guests `AllUsers`), and consumes the attempt in one transaction.
  A retry with the same submission key and matching content returns the saved result. With no file
  ever uploaded there is no attempt and none is created.
- Guests initially get 10 MiB per file, 5 files and 25 MiB total per attempt, plus 20 lifetime
  file entries. Administrators can change these defaults. Signed-in users have no application
  default size/count/total limits; explicit published restrictions still apply.
- There is no usage object or shared storage cap. Salesforce enforces org storage limits.
  The JSON manifest has a technical 64,000-character budget.
- Sessions, tags and attempts last 24 hours (`FinalUploadService.ATTEMPT_HOURS`; the page is told
  the length and renews a finished session that holds no files). Removal/abandonment permits cleanup of
  unconsumed, unshared files; consumed or independently shared files are retained.
- Guests get no direct access to the attempt object or internal form records. Narrow
  system-context helpers enforce the public gates.

**Setup checklist (each one is required):**
1. App setting: uploads switched on (`Final_Settings__c.Uploads_Enabled__c`).
2. Salesforce Files → General Settings: **Allow site guest users to upload files**, and **Use the
   File Upload Lightning web component for LWR sites**.
3. Guests only: enroll the site guest user in `Final_Upload_Policy__mdt` (Guest_User_Id__c,
   Admission_Enabled__c).
4. Guests only, the step most often missed: Experience Workspaces → Administration → Preferences
   → **Allow guest users to access public APIs**, then click **Save**. Without it the native
   uploader gets a 401 ("This feature is not currently enabled for this user") before any of our
   code runs.
5. Schedule hourly cleanup once (Developer Console → Execute Anonymous):
   `System.schedule('Final upload cleanup', '0 0 * * * ?', new FinalUploadCleanupScheduler());`
6. Republish the site after changing it.
- Studio previews simulate selection; Lightning Out does not persist native uploads. Signature
  generation remains on its existing path; this change adds no new signature transport.

See `specs/IMPL_PLAN_GUEST_FILE_UPLOAD.md` for the contract and
`qa/GUEST_UPLOAD_IMPLEMENTATION_2026-11-25.md` for QA evidence and limitations.

## Guest spam & bot protection (catalog review round 3)

A published guest form with no protection is a spam magnet. Layered defense, cheapest first —
surfaced as `formViewer`'s **Spam Protection** attribute:

- **Honeypot field** (visually hidden input humans never fill; bots do) — **default ON for guest
  forms**, zero user friction.
- **Server-side rate limiting** in the submit Apex (per-session/IP counters). Never client-side
  throttling only — the guest submit endpoint is the elevated-context surface, so the server is the
  only place a limit is real.
- **CAPTCHA** (optional, org-configured) for high-abuse forms.
- `formViewer`'s **Response Cap** and **Open/Close Window** also shrink the abuse surface — enforce
  both **server-side at submit**, not just in render (a closed form must reject a replayed POST).

## Guest drafts — `draftManager` security **[v2 — feature deferred (DEFERRED.md #2); rules bind when it's built]**

Save & Resume for guests means guest-created records holding PII, readable later by an
unauthenticated visitor. Rules:

- **Resume key = cryptographically unguessable token** (crypto-random, 128-bit+). Never a record Id,
  never sequential, never derived from user data.
- Guest read-back is **token-gated to exactly ONE draft**: the Apex takes the token, returns the
  matching draft or nothing. No list/query surface for guests, ever.
- **Expiry purge is mandatory** — scheduled cleanup deletes drafts past `Draft Expiry`. A draft
  store that only grows is a PII liability.
- **Emailed resume links:** send only to an address collected _inside this draft's form data_, and
  rate-limit sends — otherwise the org becomes an open email relay.

## Guest spec delivery & overflow — `Form_Version__c.Spec_JSON__c` (delta review B)

Since Guest users do not have access to standard file sharing or search in Experience Cloud, they cannot query `ContentVersion` records directly. This creates a roadblock when form configurations overflow the 131k character limit and store their specs as attachments.

- Guest spec retrieval runs strictly through the guest Apex controller (`without sharing`).
- **Overflow Interception:** If `Form_Version__c.Spec_JSON__c` contains `{"overflow": true}`, the Apex controller must query the related `ContentVersion`'s `VersionData` blob in system context and return the full parsed spec JSON string to the client.
- **What the endpoint serves = the runtime PROJECTION, never the full spec** (schema §8 / UIUX
  review #21): element `binding`s stripped, `render` display metadata compiled in at publish. The
  full spec (with bindings) stays server-side on the version record for answer mapping. This
  applies to the overflow path too — the overflow ContentVersion stores both artifacts or the
  controller extracts the projection; the client never receives field names.

## Validation timing — engine-owned UX rules (UIUX review #3)

The presentation contract lives in catalog §2; the engine-side rules bind here:

- **"Reward early, punish late":** a field first validates on **blur after being touched**; once it
  has erred, it re-validates on **every input** until valid. Never validate while typing a fresh
  field.
- Next/Submit with invalid fields: block, validate the full current page, set `pageValidity`, focus
  - scroll the first invalid field (respect reduced motion). No toasts, ever.
- **Submit dispatch sets the Submitting state** (buttons disabled, spinner) and clears on
  resolve/reject — the double-submit guard is structural, not a debounce.

## Submit payload caps (UIUX review #23)

The ~4.3 MB base64 file cap is per-file; the **submit payload as a whole needs a server-side size
check** too. v1 keeps the multiplier structurally impossible: file elements can't sit inside
repeatable sections (schema §4.1 law), so max payload ≈ answers + repeats + (file count × cap).

## Update mode — `saveMode: "update"` (UIUX review #26)

- v1: **internal audience only.** The update target resolves per `form.updateTarget` (schema §3) —
  source record or URL param — under the user's own CRUD/FLS/sharing (`WITH USER_MODE`).
- **Guest + update is out of v1 entirely.** If it ever ships it uses a signed/opaque token in the
  same class as draft resume keys and prefill tokens — a guessable record Id in a guest URL would
  be write access to arbitrary records.

## Guest prefill — `prefill.source: "sourceRecord"` (schema review B)

Guests cannot use LDS / UI-API (`getRecord`) on Experience sites, so record-based prefill needs the
server. And the sharper risk: a **raw record Id in a guest URL is a data-exposure oracle** —
Salesforce Ids are not secrets; anyone can substitute a different Id and read whatever the form
prefills. Rules:

- Guest prefill runs ONLY through the guest Apex controller (same guarded `without sharing` family
  as spec-fetch / submit).
- **The field allow-list is server-derived from the published spec** — the controller returns values
  only for fields the spec's autofill rules / bindings actually reference. Never accept a
  client-supplied field list. (Same posture as the old build's allow-listed `FormViewerGuest`.)
- The guest URL parameter is a **signed/opaque prefill token** minted when the link is generated
  (email send, flow, campaign) — NOT a raw record Id. The server resolves token → record + allowed
  fields. Raw-Id prefill is acceptable only for authenticated internal users.
- Internal users keep the platform path (LDS / UI-API enforces FLS + sharing natively — don't
  rebuild that).

## External embeds — `formMap` / `formVideo` on Experience Cloud

- External providers (Google Maps, Leaflet tile servers, YouTube, Vimeo) require **CSP Trusted
  Sites** on the Experience Cloud site — a subscriber-org admin step. Document it per provider, and
  **detect + degrade gracefully** (placeholder with a hint, not a broken grey box) when CSP blocks
  the load.
- **Default map provider = native `lightning-map`** — no API key, no CSP setup. "Salesforce Maps"
  the paid SKU is never required.
- **Prefer iframe embeds over provider JS SDKs** (e.g. `youtube-nocookie.com` iframe) — LWS blocks
  many SDK patterns; iframes are the LWS-safe path.

## Autofill blocks the form while it fills (owner 2026-09-27)

While any Autofill request is out (a lookup pick, a personal link loading, the signed-in person's
values), `finalFormViewer` covers the form surface (`.viewer-busy`, "Filling in details…") and a
host-level guard cancels `keydown`, `beforeinput` and `paste`. Focus is deliberately NOT moved:
`inert` would throw it to the page body, and the viewer cannot reach inside the layout's shadow DOM
to put it back, so the person resumes from the lookup they just used. The 10-second timeout still
releases the form with "Could not fill these details…". This replaces the original "keep editing
available" rule (archive/IMPL_PLAN_AUTOFILL_RULES.md §6). Visibility rules need no wait: they are
re-evaluated synchronously the moment the filled values land.

## Autofill matches choice values only, never labels (owner 2026-09-27)

`fitValue` (c/finalAutofillFit) picks a choice option only when the source value equals the
option's stored **value** exactly (case-sensitive, untrimmed). Labels are never compared: matching
both let one option's label steal another option's value. The authoring side makes values real:
a new option's value starts as its label (on creation only), both are required, values are
unique per question (exact), and publish refuses a question that breaks those rules
(`FinalPublishWarnings.choiceOptionProblems`). Do not reintroduce label matching.
