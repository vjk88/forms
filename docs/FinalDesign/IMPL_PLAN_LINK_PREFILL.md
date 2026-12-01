# IMPL_PLAN: fill from a link, and an author default value (DEFERRED 56)

**Status: AWAITING OWNER REVIEW (revision 6: q- tags). Plan and mock updated. Slice 1 (engine + viewer + server reads, PR 497) and slice 2 (UTM fields, submit writes, projection, publish checks) built and deployed 2026-12-01; slice 3 (Studio: Starting value group + Where people came from) built, deployed, UI-reviewed 2026-12-01.**
Mock: [mocks/link-prefill-mock.html](./mocks/link-prefill-mock.html) (direction approved 2026-11-30).
DEFERRED row: [DEFERRED.md](./DEFERRED.md) item 56.

## 1. What people get

- An author can give a question a **default value**: it's filled in when the form opens.
- A **link can fill questions**. What a link may fill depends only on **whether the person is signed in**, never on which page they're on:
  - **Signed-in person** (inside Salesforce, or logged into the Experience Cloud site): every Form field fills from its field API name (`?Name__c=` / `?c__Name__c=`), lookups fill by record Id, and tagged questions fill by tag.
  - **Guest:** only questions whose **Prefill from link** switch is on, by tag. Never lookups.
- Links that carry `utm_source`, `utm_medium` or `utm_campaign` are **saved with the response**.

## 2. Rulings (owner, 2026-11-30)

1. **Signed-in or not decides it**, never the host. A member logged into the public site gets the same link prefill as someone inside Salesforce.
2. **Signed-in people, Forms:** fields fill by field API name automatically. Matching ignores case. Inside Salesforce the parameter needs `c__` (the platform drops other parameters).
3. **Tags:** Survey and Freeform questions, and the questions of a **public Form** (for its guests), fill by a per-question switch and tag. Tags work for everyone, everywhere. Guests never see field API names, because the guest spec hides the schema.
4. **Every tag starts with `q-`** (e.g. `q-k7q2`; inside Salesforce `?c__q-k7q2=`). A Salesforce field API name can never contain a hyphen, so a tag can **never** clash with a field name: no comparison rules needed. A new tag starts as `q-` + a random code that the author can rename. The `q-` is fixed text in Studio, so it can't be removed. Values stay plain, so mail merge works. There's no whole-link encoding.
   - **History:** the first ruling (owner 2026-11-30, round 2 finding 3) was a `_` prefix. Slice 1's live check on the LEX tab (2026-12-01) proved Lightning silently **drops** any `c__` parameter that doesn't continue with a letter or that holds a double underscore, so `?c___k7q2=` never arrived. Kept: `c__t-abc`, `c__t.abc`, `c__T_abc`. Dropped: `c___abc`, `c__7abc`, `c__q__abc`, `c__-abc`. The owner switched to `q-` the same day.
5. **Read only questions fill too**, and the inspector warns that anyone can edit a link.
6. **Lookups** fill from a link for **signed-in people only** (Form by field name, Freeform by tag), and only with a record the person can see. Guests never get lookup prefill. Survey has no lookup question.
7. **File and Address** questions never fill from a link.
8. **Who wins when the form opens:** stored record (edit) → Autofill → link value → default value. **Autofill beats a default.** This flips the dormant engine rule "static defaults win initial link Autofill".
9. **Record page (edit): the stored record wins on open, whatever the policy.** When the page opens, Autofill only fills fields the record left empty. "Always replace" applies only after the person changes the lookup themselves. This **changes shipped behavior**: today `alwaysReplace` overwrites stored values on open (`recordEditLifecycle.test.js` "hydrates before lookup Autofill").
10. **Default value** is offered for text-like, number, date (None / Today / A date), choices including image choice, single and multiple (picked from the question's own options, saved by VALUE, #361), and checkbox/consent/Yes-No questions.
11. **Where people came from:** `utm_source`, `utm_medium` and `utm_campaign`.
    - **Survey and Freeform:** saved automatically on the response record.
    - **Form:** the author picks a field for each, in a **"Where people came from"** group at the end of Settings › Access & invitations.
12. A multiple-choice link picks several options separated by commas (`?q-p3mz=gold,silver`). Unknown option values are ignored.
13. **Link prefill has no "Always replace" option, ever.** A link value is only a starting value: it fills an empty answer when the form opens and never overwrites anything. "Keep what they typed / Always replace it" stays what it is today, a setting on **lookup-driven Autofill rules** only, and this plan adds no policy control anywhere.

## 3. Calls I own

| Call | Decision | Why |
|---|---|---|
| Tag format | `^q-[a-z0-9][a-z0-9_-]{0,27}$` with **no double underscore** anywhere, unique within the form ignoring case. Checked in Studio and at publish. | The `q-` prefix keeps tags apart from field names (rule 4). It also keeps them apart from every parameter the hosts read (`c__rt`, `rt`, `lang`, `formId`, `utm_*`): none of those start with `q-`, so no reserved-name list is needed. No double underscore, because Lightning drops such a parameter (rule 4 history). |
| `c__` prefix | One leading `c__` is stripped before matching, so `?q-team=` and `?c__q-team=` both fill the question tagged `q-team` | Inside Salesforce only `c__` parameters survive |
| Random tag | `q-` + 4 letters/digits, re-rolled until unique, made when the switch is **first** turned on | The tag isn't sent before it's needed |
| Tag and field name on the same question | Both fill the same question. If a link carries both with different values, **the tag wins**. | The author chose the tag on purpose. Tags and field names can never point at two different questions (rule 4). |
| Member plan arrives late | Fill an unanswered, untouched question or replace its untouched author default. Preserve Autofill results, respondent edits (including an explicit clear), and the winning tag value. | The same URL must produce the same answers regardless of when the member plan arrives. |
| Lookups filled from a link | Resolved **after** every other link value is placed, with that answer snapshot, so a dependent lookup filter sees the answers the same link filled | `FinalLookupService.verify(cfg, ids, answers)` reads answers for dependent filters (review 2, comment 5) |
| Calendar dates | `dateOf` in `finalAutofillFit` checks a real calendar date (rejects `2026-02-30`, accepts `2028-02-29`) | A shape-only check let impossible dates beat a valid default. Fixing it in the shared helper also protects Autofill (review 2, comment 7). |
| Switch off | Keeps the tag (`enabled: false`) | Switching back on revives the same links |
| Repeating sections | Not link-fillable, and no default. The inspector hides the whole Starting value group for a question inside one. | `seedStaticDefaults` already skips them |
| Form lookup fields | No tag switch, and publish rejects `linkPrefill` on one | Guests never fill lookups, and signed-in people already fill them by field name, so a tag would do nothing |
| Record edit (`existingRecordId`) | Link values ignored. Defaults are seeded, then **lose their marker** for every field the record supplies (§6). | Rule 9; review 1 |
| A value that doesn't fit | Dropped silently | A bad link can't break the form. Server validation (FinalAnswerValidator) still runs on submit. |
| Value length | Capped at 1,000 characters before parsing | Stops a giant URL value |
| Hidden-by-rule questions | Filled like any other. Submit excludes hidden answers (#269). | No new rule |
| Form tracking field picker | Text fields (`STRING`) on the Form's object that the author can create, that no question already uses, and that **the other two tracking rows haven't picked**. Publish rejects duplicate targets too, so imported specs are covered. | A utm value is free text, a bound field would compete with the answer, and two rows on one field would silently lose one value (review 2, comment 6) |
| Tracking value length | The **server** cuts each value to the target field's real length (describe `getLength()`) before writing: Form fields, and the 255-character fields on response records | A `Text(40)` field can't fail the whole insert. This also covers submits that skip the viewer (review 4). |
| Form tracking on edit | Written on **create only** | Editing never overwrites where a record first came from |
| Copy on the example line | Copies the parameter text, e.g. `q-k7q2=` | A full link builder is out of scope |

## 4. Spec changes ([FORM_SPEC_SCHEMA.md](./FORM_SPEC_SCHEMA.md))

| Key | Where | Shape | Writer | Readers |
|---|---|---|---|---|
| `defaultValue` (exists, line 230) | element | string, number, **boolean**, **array of option values** (multiple choice), `'YYYY-MM-DD'`, or `{ "today": true }` | Inspector Starting value | `seedStaticDefaults` (viewer) |
| `linkPrefill` (new) | element | `{ "enabled": true, "tag": "q-k7q2" }` | Inspector switch + tag | Viewer link reader, Studio tag check, publish check, guest projection |
| `settings.linkTracking` (new, Form only) | settings | `{ "source": "Web_Source__c", "medium": null, "campaign": null }` | Access & invitations group | `FinalSubmitService` (Form create); removed from the guest spec |

The schema's `defaultValue` note ("defaultValue WINS over form-level prefill") is replaced with rules 8 and 9.

## 5. Viewer (`c/finalFormViewer`)

1. **Read the link once per load.** `wiredPageRef` already gets `ref.state`. Keep it as `_urlParams` (keys lower-cased, one `c__` stripped).
2. **The link plan: what a link may fill, keyed by lower-cased parameter.** `{ param: elementId }` has two layers:
   - **Tags** (everyone): from `linkPrefill.enabled` elements in the spec the viewer holds. In the guest spec, lookup tags are already removed (§8).
   - **Signed-in layer** (field names and lookup tags): only when the person is signed in (`!isGuest`, from `@salesforce/user/isGuest`).
     - **Full spec** (inside Salesforce): built locally from `binding.field` and the lookup tags.
     - **Projected spec** (logged-in site member): the projected spec has neither, so `finalGuestHost` fetches the new members-only **`FinalAutofillController.getLinkPlan(formId, versionId)`**. This is the same pattern as today's `getLookupPlan` for site members (`finalGuestHost.js` ~259) and passes the result to the viewer as `link-plan`. The endpoint's `gateNotGuest()` refuses guests whatever the browser claims.
     - Apply a late plan using the current answer’s source (§3). Keep the request tied to the current viewer session, form, and version. Discard replies from a previous load.
   - Repeat sections, File, Address and Display elements are never in a plan.
   - When a tag and a field name in the same link target the same question, the tag's value is used (§3).
3. **New pure module `linkPrefill.js`** (no DOM, no Apex):
   - **`linkDescriptors(spec)`** reads input type, `renderAs`, and option values from each eligible element. Handle `consent`, `yesNo`, reference inputs, and both single- and multiple-selection `imageChoice` using the renderer’s selection mode. Run the same descriptor logic on full and projected specs.
   - **`linkValues(plan, params, descriptors)`** returns `{ elementId: value }`. It parses by kind itself and **never routes checkbox, Yes/No or multiple choice through `fitValue`** (review 1, comment 3):
     - **Checkbox, consent and Yes/No:** `true/yes/1` → `true`, `false/no/0` → `false` (real booleans). Anything else is dropped. Yes/No stores a boolean like a checkbox (traced 2026-11-30: `finalElementRenderer.js` ~1721, "yesNo hydration: el.value is a BOOLEAN").
     - **Multiple choice, including multi-select image choice:** split on commas, keep only exact option **values**, de-duplicate, **return an array**. An empty result is dropped.
     - **Single choice (including single-select image choice), number, date, text:** `finalAutofillFit.fitValue` (value match only, #361). `DOES_NOT_FIT` is dropped. Dates go through the calendar-checked `dateOf` (§3).
     - **Lookup:** a well-formed 15/18-character Id, then resolved (step 6).
   - Tests run on a **real published spec and its guest projection**, never on hand-made descriptors.
   - `resolveDefault(el)` turns `{ today: true }` into the local `YYYY-MM-DD`. `seedStaticDefaults` calls it.
   - **Reading a default:** if the element has its own `defaultValue` key, that is final, **even when it's `null`**. Only when the key is absent does the viewer fall back to the legacy `config.defaultValue`. This replaces today's `el.defaultValue ?? el.config?.defaultValue` (`autofillEngine.js` ~132), which let a cleared default revive an older one.
4. **Seeding:** merge defaults and valid link values, giving the link precedence. Record the source of each value actually applied in **`session.startingSource[elementId] = 'default' | 'link'`**, next to `staticDefaults`. Clear both markers when Autofill takes ownership, a record supplies the field, or the person edits or clears it. They must survive `reconcileAutofillSession` (the Studio preview's in-place spec reapply, `finalFormViewer.js` ~1416) and a restored session (`createAutofillSession`'s `restoredSession`), with tests for both.
5. **Edit mode (line ~2125):** defaults are seeded as today, link values are not. When the record loads, every field it supplies is **removed from `staticDefaults`**, so a stored value is never treated as a starting value (review 1).
6. **Link-filled lookups (signed-in only):**
   - **Native Form lookup:** resolve the published binding on the server and describe its reference targets, including polymorphic targets. Verify record type and visibility in USER_MODE. Native fields can have no `lookupConfig`. Salesforce enforces its field-level lookup filters through its native field and save validation. Show any filter rejection on the lookup and allow correction before retry.
   - **Order:** every non-lookup link value is placed first. Lookups are resolved after that, with the resulting answer snapshot, so a dependent filter sees the answers the same link filled (review 2, comment 5).
   - **Configured search:** `FinalLookupController.resolveLinked(formId, versionId, elementId, recordId, answersJson)` refuses guests, loads the published element, and calls `FinalLookupService.verify` with its lookup configuration and controlling answers. Return the search `Row` for a qualifying record. Use its label for the custom control, including on a signed-in site where projection removed the native binding.
   - For a signed-in member viewing a projected native Form lookup, resolve its original binding server-side and return the same Id and display label. Keep native filters under platform enforcement on save. Test the displayed label and a filter-rejected save on this host.
   - **Shared lookup config (fixes a bug that exists today).** On the site, the guest spec strips the binding, so a plain bound Form lookup draws as our own search box (`finalElementRenderer.js` ~488-492). That box's `search` calls `publishedConfig`, which reads only `lookupConfig` and throws "This form is not available." when there isn't one (`FinalLookupController.cls` ~327-330). So a signed-in member can't search a plain bound lookup on the site today. One new server helper, **`FinalLookupController.configFor(spec, elementId)`**, returns `lookupConfig` when present, otherwise a minimal config built from the published binding: the bound field's reference target, its name field shown, no extra filter. Both `search` and `resolveLinked` use it. Guests are still refused unless `allowGuest`, as today. Salesforce's own lookup filters stay enforced at save.
   - Start a pending request before fetching the member plan or resolving a linked lookup. Hold submission through resolution and the resulting Autofill run under the existing 10-second timeout. On failure or timeout release the guard, leave the answer editable, and discard late replies. Before applying a result check the session, lookup edit revision, and controlling-answer snapshot. Invalidate stale work on navigation or change of selection/filter. Only an accepted selection starts `onSourceChanged`.
7. **utm capture:** read once, with or without `c__`, and sent as `meta.utm = { source, medium, campaign }`, only when present. The server applies the real length limits (§8).

## 6. Autofill engine (`autofillEngine.js`)

1. **Rule 8, Autofill beats a default:**
   - Remove the "static defaults win initial link Autofill" skip (~354-360).
   - Under `preserveEdits`, Autofill may replace an untouched author default or link value. Transfer ownership to the Autofill rule as part of applying the answer. A late member plan must respect that ownership, including when the resulting value equals the old default.
2. **Rule 9, the stored record wins on open, for EVERY Autofill source** (review 3, comment 1). On a record page, three sources can fill when the page opens, each through its own server call, in any order:
   - the lookup run that record **hydration** sets off (`_executeLookupRulesFromAnswers`)
   - the **signed-in person** (`_loadUserValues`, called from edit setup ~710 and after a rules upgrade ~2051)
   - a **personal link** (`_loadLinkContext` ~1760, when the record page URL carries `?c__rt=`)

   Stamp requests from these sources in edit mode **`opening: true`**. Hold early results until the current record has hydrated, then apply the same decision regardless of arrival order.
   - A supplied, nonempty record value wins, including `false` and `0`. A null or empty stored destination is eligible for opening Autofill under either policy.
   - Recheck session identity, request currency, and respondent edits before applying a held result. Drop held results on a record switch or failed hydration. Never let an earlier record’s result populate the next record.
   - A **later source change made by the person** (a new lookup pick) isn't an opening request and follows the rule's policy as today.
   - Requests outside edit mode are never stamped, so new forms behave as before (apart from rule 8).
3. **Tests (all engine-level, plus the viewer lifecycle):**
   - **Review 1's case:** three different values, default `Default title`, stored `Stored title`, Autofill `Autofilled`:
     - On open: `Stored title` under `preserveEdits` **and** `alwaysReplace`.
     - Then the person picks another lookup record: `preserveEdits` → `Stored title`; `alwaysReplace` → `Autofilled`.
     - Stored Title empty on open: `Autofilled` under both.
   - Exercise early and late results for independent user and personal-link requests, and the hydration-triggered lookup after the record loads. Cover stored null with and without a default, nonempty text, `false`, and `0` under both policies. Assert identical submitted answers across applicable arrival orders.
   - Then a deliberate lookup change by the person: `alwaysReplace` overwrites and `preserveEdits` keeps, as today.
   - **Update** today's "hydrates before lookup Autofill" test to the new `alwaysReplace` expectation (it currently expects the overwrite).
   - Flip the "static default precedence" test.
   - Matrix: both policies × {default, link value} × {personal link, lookup pick, signed-in person}. A typed edit still blocks Autofill under `preserveEdits`.
   - Both spec shapes: internal, and the projected guest spec (mappings with no `from`).

## 7. Studio

### 7.1 Inspector (`c/finalPropertyPanel`): new group "Starting value" right after Rules

| Question | Default value control | Prefill from link |
|---|---|---|
| Text-like (short/long text, email, phone, URL, survey text) | `lightning-input` / `lightning-textarea` | switch + tag |
| Number | `lightning-input type=number` | switch + tag |
| Date | `finalButtonGroup` None / Today / A date, plus `lightning-input type=date` for "A date" | switch + tag |
| Dropdown / single choice, including single-select image choice | `lightning-combobox` over the question's options (label shown, value saved) | switch + tag |
| Multiple choice, including multi-select image choice | `lightning-checkbox-group` over the options (saves an array) | switch + tag |
| Checkbox / consent | `finalButtonGroup` Not ticked / Ticked (saves a boolean) | switch + tag |
| Yes/No | `finalButtonGroup` None / Yes / No | switch + tag |
| Freeform record lookup | none | switch + tag + "Signed in only" badge (5.22 neutral) |
| Form lookup field | none | no switch (field name only, signed-in) |
| File, Address, Display, or any question inside a repeating section | the group isn't shown | — |

- **Form question:** the fact box "Signed-in people's links fill this by its field name: `?c__Field__c=`" is always shown. The switch + tag rows appear only on a **public** Form (they're for guests). The example line names both forms of the link.
- **Tag row:** the fixed `q-` shown in front of a `lightning-input` in mono (5.30), plus the "New random tag" icon button (5.2). The author types only the part after `q-`. It shows an inline error for a bad format or a duplicate, and keeps what was typed (5.19).
- **Read-only notice:** show the warning whenever a read-only question can fill by an enabled tag or by automatic signed-in field-name matching. This includes private Forms, where the inspector has no switch.
- **Writes:** use the existing `propchange` intent. Read older `config.defaultValue` when the top-level property is absent. When an author changes or clears a default, update the element atomically: remove the legacy key and set or remove the top-level key. Preserve explicit `false` and `0` when saving.
- **Choice option removed or renamed:** a default whose value no longer exists shows "This default isn't one of the options any more". The publish check catches it too.

### 7.2 Settings › Access & invitations (`c/finalStudioSettingsPanel`): "Where people came from"

- A new group at the **end** of the access section.
- **Form:** three `finalFieldPicker` rows (Source, Medium, Campaign), each with "Don't save". They list the §3 picker fields, minus the fields the other two rows already picked. The panel emits intent only: `linktrackingchange` → the Studio writes `settings.linkTracking`.
- **Survey and Freeform:** the fact box "Saved on every response automatically".
- DESIGN_SYSTEM: no new pattern. I'll add one line under 5.0 noting the group.

### 7.3 Publish checks

- **Blocking, Studio and server** (`FinalPublishWarnings`, called from `FinalSpecController` like `choiceOptionProblems`):
  - a duplicate tag
  - a tag that breaks the format (missing `q-` prefix, bad characters, a double underscore, too long)
  - `linkPrefill` on a File, Address, repeat-section or Form lookup question
  - a choice default that isn't an option value
- **Blocking, server** (`FinalPublishWarnings.linkProblems`, as built in slice 2; the plan first named `FinalSpecDescribeValidator`, but one method now feeds both the publish dialog and the publish gate): reject missing, non-STRING, calculated, or non-createable tracking targets. Also reject a field bound by a question or used in two tracking rows. Publish runs it on every spec, so imported specs are covered.

## 8. Server

| File | Change |
|---|---|
| `FinalGuestController.projectForGuest` | Remove `settings.linkTracking`. Remove `linkPrefill` from lookup elements. Other tags stay. |
| `FinalAutofillController.getLinkPlan` (new) | `gateNotGuest()`, then from the **published** version: `{ lower-cased field API name → elementId }` for bound Form elements outside repeat sections, plus `{ tag → elementId }` for lookup tags. Field names go only to signed-in callers, the same rule as `getLookupPlan`. |
| `FinalLookupController.resolveLinked` (new) | §5.6. Resolve the published element on the server. Use binding describe and USER_MODE for native lookups, and published configuration plus `answersJson` for configured search. Return a verified Id and label. |
| `FinalLookupController.configFor` (new) + `search` | §5.6 shared lookup config: `search` and `resolveLinked` both read config through it, so a plain bound Form lookup can be searched by a signed-in site member |
| `FinalSubmitService` survey path (~1324) | `UTM_Source__c`, `UTM_Medium__c` and `UTM_Campaign__c` from `meta.utm`, cut to the field length, the same way `Language__c` is set |
| `FinalSubmitService` freeform path (~1524) | The same on `Form_Submission__c` |
| `FinalSubmitService` Form create (~464) | Before `buildRecord`, add the published spec's `linkTracking` fields to `parentBindings` when they aren't bound by a question, each **cut to that field's `getLength()`**. Create only. The internal posture keeps `stripForCreate` (FLS); the guest posture keeps the spec as the allow-list. |
| New fields | `UTM_Source__c`, `UTM_Medium__c` and `UTM_Campaign__c` (Text 255) on `Form_Response__c` and `Form_Submission__c` |

**Permission sets: each copies its existing `Language__c` flags exactly (review 6).** Checked 2026-11-30:

| Permission set | Object | `Language__c` today | New UTM fields |
|---|---|---|---|
| `Form_Builder_Admin` | `Form_Response__c` | read + edit | read + edit |
| `Form_Builder_Admin` | `Form_Submission__c` | read + edit | read + edit |
| `Freeform_Submission_Admin` | `Form_Submission__c` | read only | read only |
| `Freeform_Submission_Reader` | `Form_Submission__c` | read only | read only |

## 9. Orphan ledger (writer → reader)

| Setting | Writer | Reader(s) | Proven by |
|---|---|---|---|
| `defaultValue` (each type) | Inspector | `seedStaticDefaults` → answers → submit payload | jest per type, incl. the **submitted payload** for an unticked box (`false`) and two selected options (an array) |
| `{ today: true }` | Inspector Date "Today" | `resolveDefault` | jest (local date, not UTC) |
| `linkPrefill.enabled/tag` | Inspector | link plan, publish checks, guest projection | jest + Apex + guest-site check |
| Field-name match | none (automatic) | local link plan (full spec) / `getLinkPlan` (site member) | jest + Apex (`getLinkPlan` refuses a guest) + LEX check + logged-in site member check |
| `settings.linkTracking.*` | Access & invitations group | `FinalSubmitService` Form create; stripped for guests | Apex (internal + guest + long value into `Text(40)`) + org check |
| `meta.utm` | Viewer | `FinalSubmitService` (3 paths) | Apex per path, incl. an over-long campaign value that still saves |

## 10. Build order (one branch each, merged in order)

1. **Engine + viewer:**
   - `linkPrefill.js`
   - answer ownership during seeding, record hydration, Autofill, and manual edits
   - rules 8 and 9 in the engine
   - utm in `meta`
   - lookup resolve, `resolveLinked`, the shared `configFor` (and `search` moved onto it), `getLinkPlan`, and the `finalGuestHost` `link-plan` fetch

   No Studio UI yet: tested by writing `defaultValue`/`linkPrefill` into a test form's spec.
2. **Server:** UTM fields and permission sets, the submit paths with length cuts, guest projection, publish checks.
3. **Studio:** the inspector Starting value group, the Access & invitations group, and the DESIGN_SYSTEM line.

## 11. Verification (done = deployed and looked at)

- **jest:**
  - `linkPrefill.js`: every type, `c__` and case, `?q-team=` and `?c__q-team=` both fill `q-team`, a tag and a field name for the same question (the tag wins), a late member plan with and without an edit during the wait, `2026-02-30` keeps the default and `2028-02-29` fills, a lookup whose dependent filter matches and one that doesn't, bad values, the 1,000 cap, the multiple-choice array, real booleans
  - the engine matrix and the review 1 case (§6)
  - submit while the member plan or lookup is pending, including timeout, changed selection, and changed controlling answer. Inspect the actual payload. Cover default → Autofill → late member plan, an unticked box, and single/multiple image choices.
  - inspector: controls per type, duplicate/invalid tags, fixed `q-`, a refused double underscore, read-only warnings for private and public Forms, no switch on a Form lookup, no Starting value group inside a repeating section, and opening, clearing, saving, and reopening a legacy `config.defaultValue`.
  - viewer: a top-level `defaultValue: null` beside a legacy `config.defaultValue` seeds nothing. `startingSource` survives a Studio preview reapply and a restored session.
- **Apex:**
  - utm on all three paths, cut to the field length; a long campaign value into a `Text(40)` field still saves
  - Form create writes the tracking field, edit doesn't
  - a guest Form writes through the allow-list
  - projection strips `linkTracking` and lookup tags
  - `getLinkPlan` refuses a guest
  - `configFor`: an element with `lookupConfig` returns it unchanged; a plain bound lookup returns its target-object config; `search` on a plain bound lookup now returns rows for a signed-in caller and still nothing for a guest without `allowGuest`
  - publish checks reject each invalid case, including a text formula tracking field supplied by an imported spec.
- **Org, `/apex/FinalStudio` and the LEX tab:**
  - set defaults of each kind, plus a tag
  - open the LEX form with `?c__<tag>=…&c__Name__c=…`
  - resolve visible and inaccessible records in Freeform and in a bound native Form lookup with no `lookupConfig`. Verify that a platform filter rejection allows correction.
  - a record page with a default, a stored value and an `alwaysReplace` rule: the stored value stays on open
- **Guest site (after `sf community publish`, pre-authorized; grep the served bundle first):**
  - a tagged link fills the question
  - a field-name parameter and a lookup tag do nothing
  - utm lands on `Form_Response__c`
- **Logged-in site member:** repeat the field-name and lookup-tag checks on the public page. Also search a plain bound Form lookup by typing (the `configFor` fix) and pick a different record than the link filled. For a bound native lookup without `lookupConfig`, verify the projected control displays the resolved label, saves a valid Id, and surfaces a platform filter rejection. This requires a member login on the dev org’s site.
- **Screenshots:** before/after of the inspector and Access & invitations, with a respondent theme switched (DESIGN_SYSTEM §10).
- `uiux-flow-reviewer` before merging slice 3.

## 12. Risks

- **Behavior change (rules 8 and 9):** forms with Autofill rules plus defaults, and record pages with `alwaysReplace` rules, behave differently. Before slice 1 merges, query the dev org's active versions for `"defaultValue"` and for `alwaysReplace` rules on forms used in edit mode, and list what changes.
- **LEX state:** some LEX navigations may not carry `c__` parameters (aloha wrap). Verified per host in slice 1, not assumed.
- **Renaming a tag** breaks links already sent. The tag row's help text says so.
