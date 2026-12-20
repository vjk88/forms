# IMPL_PLAN: readable public links (`…/forms/service-feedback`)

**Approved and implemented 2026-12-20. Verified in revclouddev.**
Written for the agent who builds it: everything below was traced in the code on 2026-12-20 (file + line). Re-check line numbers before editing; they drift.
Later, separate plan: the Studio **Share** panel (local design reference `mocks/publish-dir-b-share-panel.html`) will show these links. Not in this plan.

---

## 1. What people get

- A public form's link becomes `<public form page>/service-feedback` instead of `<public form page>?c__formId=a05hk0000040IHLAA2`.
- `<public form page>` is the **Public form page** address saved in Forms Settings (`Final_Settings__c.Public_Form_Page__c`, read by `FinalSettingsController.publicPage()`), e.g. `https://acme.my.site.com/nosypoc/forms` or `https://forms.acme.com/forms`. The site part (`nosypoc`, a custom domain) is the customer's; **we only ever append**, never build it.
- The name starts from the form title and the author can edit it in Studio.
- **Existing ID-based links keep working**: `?c__formId=…`, `?formId=…`, personal links `?c__formId=…&c__rt=…`, survey email links.

## 2. Rulings (owner, 2026-12-19/20)

1. **One name per form** (`Form__c`), shared by all its versions. Never per version.
2. **Unique across ALL forms** (Draft, Published, Archived). The database enforces it (unique field), so a clash shows while typing, not at publish.
3. **Starts from the title.** A new form gets its name from its title (`Service feedback` → `service-feedback`; taken → `service-feedback-2`).
4. **Until the form is first published, the name follows the title** unless the author edited the name by hand. (Forms are often created as "Untitled Freeform" and renamed later; without this they'd keep `untitled-freeform`.) *Owner confirmed 2026-12-20.*
5. **Rename any time.** If the form has ever been published (`Form__c.Published_Date__c != null`), Studio warns before saving: *"Links you've already shared with service-feedback will stop working."* No memory of old names (owner: not worth it now).
6. **Archived form's name can be taken over.** Typing a name held by an **Archived** form shows: *"service-feedback belongs to Service feedback (archived). Take it over? Links already sent will open this form."* Yes = clear it from the archived form, give it to this one, one transaction. A name held by a Draft or Published form is simply taken: "That name is already used by <title>."
7. **Link shape `/forms/<name>`** on the configured site, with **`/forms?f=<name>`** available for clients that require HTTP 200. Old `c__formId` always still works and wins if both are present.

## 3. Step 0: prove the link shape (spike, ~20 min, nothing merged)

Verified 2026-12-20: `https://rev-5e-dev-ed.develop.my.site.com/nosypoc/forms/service-feedback` returns **"Invalid Page", HTTP 404**. LWR custom pages have fixed addresses. Try in revclouddev, in this order, and write the result into this section:

| # | Try | Pass if |
|---|---|---|
| a | Experience Builder › forms page › Page properties: can the URL take a parameter (`/forms/:name`)? (Expected: no, LWR custom pages don't; confirm in 5 min, don't fight it.) | `/forms/x` opens the forms page and `CurrentPageReference` carries the name |
| b | Put `finalGuestHost` on the site's **Error / Invalid Page**; it reads `window.location.pathname`, and loads the form if the path is `<forms page path>/<name>` | form renders for a guest in a private window. **Record the HTTP status**: if it's still 404, link previews (Slack, Teams, email) may show "Error" |
| c | Neither clean | use `?f=<name>`: works on the existing page, no site change |

Outcome rules: (a) passes → path shape. (b) is the only path option → **stop and ask the owner** "works but answers 404 to link previews, or `?f=`?". Otherwise → `?f=`.
The server supplies the suffix to Studio and builds full invitation URLs with `FinalLinkName.publicPath` (§5). Keep `query` in its original ID-based form for existing Flow clients.

### Live proof and dependencies

A signed-out browser opened two distinct public forms at `/nosypoc/forms/<name>` with HTTP 404. The regular page returned 200 for `?f=<name>` and the existing ID query. A malformed name refused access, and a missing URL outside the allowed prefix still displayed Invalid Page. Installation instructions are in [Guest site setup](./GUEST_SITE_SETUP.md#4a-readable-form-links-on-a-fixed-lwr-page). Guided setup must configure this separate Error view and preserve unrelated error handling on existing sites before enabling path links.

The small trigger delegates to a handler following the [Salesforce Apex Recipes example](https://github.com/trailheadapps/apex-recipes/blob/main/force-app/main/default/triggers/AccountTrigger.trigger). This project already uses direct handler calls, so there is no dependency on the example framework. The guest host observes [CurrentPageReference state](https://developer.salesforce.com/docs/platform/lwc/guide/use-navigate-add-params-url.html) and also reads the original address when the Error view omits the URL parameters.

### Routing decision, 2026-12-20

Anonymous GETs to `/nosypoc/forms/service-feedback` and `/site44/service-feedback` returned 404. The corresponding base pages and `?f=service-feedback` returned 200. Salesforce rejected `forms/:name` on the actual LWR route in validation-only job `0Afhk0000030MejCAE` (remove suffixes or prefixes). The owner chose path links even when preview services see 404, provided a signed-out visitor can actually use the form.

For an LWR site with a fixed page, put the existing guest host on the Error view with its allowed public page path, no default ID. Only one name below that exact path may select a form. Preserve Invalid Page for unrelated paths. An explicit ID still wins. A missing, invalid or retired name must never open the default form, even temporarily. Clear the previous viewer before asynchronous resolution and discard late responses after navigation. Test with a form *different* from the default and with a token. Keep the org's saved URL unchanged. The owner authorized publishing TestSite only after checking for unrelated pending edits.

## 4. Data

- **New field `Form__c.Link_Name__c`**: Text(80), **Unique, case-insensitive**, label "Link name", help text "The end of the form's public link. Lowercase letters, numbers and hyphens."
- **Internal checkbox `Form__c.Link_Name_Manual__c`** defaults to false. Only the trigger maintains this flag. A manual `survey-42` is indistinguishable from an automatically numbered name by inspection. Preserve it when the draft title changes. Never expose the flag on the editing surface.
- **Validation rule `Form__c.Link_Name_Format`**: blank allowed, otherwise `NOT(REGEX(Link_Name__c, "^[a-z][a-z0-9]*(-[a-z0-9]+)*$"))` → error on field: "Use lowercase letters, numbers and single hyphens, starting with a letter."
- **Permission set `Form_Builder_Admin`**: Link_Name__c Read + Edit. No other permset (guests resolve through the system-mode gate, like every other guest read). Do NOT touch `Z_Form_Builder_Admin` (legacy).
- **Existing forms**: the upgrade script locks only missing names in batches of 200 and leaves existing addresses untouched. The trigger assigns draft and published forms. The script handles pre-existing archived rows explicitly. Run before allowing takeovers. Save the script as `scripts/apex/backfill-link-names.apex`.

## 5. Apex

### `FinalLinkName` (new, `with sharing`) + `FinalLinkNameTest`
- `String slugify(String title)`: lowercase → every run of characters outside `a-z0-9` becomes one `-` → trim leading/trailing `-` → empty becomes `form` → starts with a digit gets `form-` in front → cut to 70 chars (room for `-NN`) and trim a trailing `-`. Apex has no accent folding: `Café` → `caf`. Acceptable; don't add a library.
- `Boolean isAuto(String linkName, String title)`: true if `linkName == slugify(title)` or `linkName` matches `slugify(title) + '-' + digits`. Used for ruling 4.
- `void assign(List<Form__c> forms)`: for each form with a blank name, `base = slugify(Name)`. **One** query for all bases: `SELECT Link_Name__c FROM Form__c WHERE Link_Name__c IN :bases OR Link_Name__c LIKE …` (build a LIKE per base, `base-%`), plus an in-memory `Set<String>` of names handed out in THIS batch, so 200 forms titled "Survey" get `survey`, `survey-2` … `survey-200`. System-mode query (names must be unique across forms the user can't see) with `@SuppressWarnings('PMD.ApexCRUDViolation')` and a comment saying why.
- `String publicPath(String publicPage, Form__c f)`: returns `publicPage + '/' + name` (path shape) or `publicPage + '?f=' + name` (fallback), and `publicPage + '?c__formId=' + f.Id` when the form has no name. `String appendToken(String url, String token)` adds `c__rt` with `?` or `&` as needed. **The only place links are shaped.**

### New `FormTrigger` (before insert, before update) + `FormTriggerHandler`
`FormTrigger` handles Studio, `FinalFormCreateController`, `FinalFormActionsService` (AI actions), `FinalSpecController` and API writes. `FormVersionTrigger` continues to handle versions.
- Before insert: blank `Link_Name__c` → `FinalLinkName.assign`.
- Before update:
  - **Archived takeover fix.** When the holder is Archived and its populated name is explicitly cleared, leave it blank. Never run automatic assignment for this release. Lock and recheck the owner and its status, clear the name and assign it in a single transaction. Roll back both writes on failure. Never disable the whole trigger.
  - Other blank names (backfill, or a restored form whose name was taken over) → `assign`.
  - `Name` changed AND `Published_Date__c == null` AND `Link_Name_Manual__c == false` AND `isAuto(old.Link_Name__c, old.Name)` → set name blank, then `assign` (ruling 4).
- Bulk-safe: one `assign` call per trigger run.

### `FinalStudioController`
- Load payload (the map at ~line 120-142 that already returns `publicPage`, `isPublic`, `isPublished`): add `'linkName' => forms[0].Link_Name__c`, `'everPublished' => forms[0].Published_Date__c != null`. Add both fields to that SELECT.
- New `@AuraEnabled public static Map<String, Object> saveLinkName(Id formId, String name, Boolean takeOver)`:
  - Trim + lowercase `name`; refuse format failures with the validation message (check before DML, same regex).
  - Lock the target and matching holder together in user mode. The unique index covers invisible forms and competing writes. Give a generic conflict for inaccessible names so no title leaks. Holder Draft/Published → return `{ ok:false, conflict:{ title, status } }`. Holder Archived and `takeOver != true` → same shape (the LWC asks). Holder Archived and `takeOver == true` → in one Savepoint: clear the holder's name (`update as user`), set this form's (`update as user`).
  - Return `{ ok:true, linkName, linkSuffix }`. Use `WITH USER_MODE` for Studio reads and `as user` for writes.
- Personal link (~line 651, `String query = '?c__formId=' + formId + '&c__rt=' + token;`): query the form's `Link_Name__c` and build with `FinalLinkName.publicPath` + `appendToken`. Keep returning `token`, `query` and `url`. **Check every reader of `query`** (grep `'query'` / `.query` in final* LWCs and Apex) before changing what it holds; if a reader glues `query` to something itself, keep `query` as-is and only change `url`.

### `FinalSurveyLinkInvocable` (~line 290-310, survey email links)
Add `Link_Name__c` to the `formsById` SELECT (~line 90). Build `result.url` through `publicPath` + `appendToken`. Same caution about `result.query` as above.

### `FinalGuestController`
- New `@AuraEnabled public static Id resolveLinkName(String name)` (**not** `cacheable`: a renamed name must stop working at once, not after the browser cache expires).
  - Blank/too long/bad format → `throw refuse(UNAVAILABLE)`.
  - System-mode `SELECT Id FROM Form__c WHERE Link_Name__c = :name LIMIT 1` (same PMD suppression + comment style as `gate()`), then **run the existing `gate(id)`** (~line 802: Published + Is_Public__c). Unknown name, private, Draft and Archived all give the **identical** refusal, so nobody can probe which names exist.
  - Return the Id. Everything after (spec, ticket, submit, personal-link token checks) keeps using the Id exactly as today. Tokens are minted per form Id, so personal links are unaffected.

### Not touched
`FinalStudioController.studioUrl` and `finalStudioLink` (Studio's own signed-in `c__formId` links); the LEX / record-page hosts; `FinalLinkService` token logic; legacy `Form*Controller` classes; `NosyPocSetup` (not in this repo).

## 6. LWC

### `finalGuestHost`
- `@wire(CurrentPageReference)` (~line 124-131) sets `_urlFormId` from `formId`/`c__formId`. Add: if there's no `_urlFormId`, read the name: path shape → last path segment after the forms page (only if Step 0 (a) or (b) passed); fallback → `this._pageState.f`. Call `resolveLinkName`, then continue the existing load with the returned Id (feed it where `effectiveFormId` ~line 401 reads `_urlFormId`). A refusal shows the existing "unavailable" message.
- **Must fix:** `_linkCarriesValues()` (~line 411) treats every unknown URL key as a question to prefill, so `?f=` would wrongly trigger the members-only link plan and hold Submit. Add `'f'` to its `own` set (`['formid', 'rt', 'lang', 'f']`). Jest-cover it.
- Update the header comment (~line 55) and the `formId` property description in `finalGuestHost.js-meta.xml` to mention the name.

### `finalFormStudio`
- Store `linkName` and `everPublished` from the load payload (next to `this.publicPage = out.publicPage`, ~line 479).
- `publicUrl` (~line 222-226): build from `linkName` the same way as `FinalLinkName.publicPath` (shape constant in one place; fallback to `?c__formId=` when `linkName` is blank). The share bar (`finalFormStudio.html` ~line 323-345: "Copy public link", "Open live form", address box) needs no markup change.
- Pass `linkName` / `everPublished` down to the settings panel; on its save event call `saveLinkName` and update `linkName`.

### `finalStudioSettingsPanel` (Settings › Access & invitations, `isAccess` block ~line 105)
- New row directly under **Public guest access**: label **Link name**, a native `lightning-input` with the fixed prefix shown before it as read-only text (`…/forms/` or `…/forms?f=`), help "Letters, numbers and hyphens. Must be unique."
- Live format check while typing (same regex, same message). Save on blur/Enter, not every keystroke.
- `everPublished` → before saving a changed name, inline **alertdialog** (reuse the existing `confirmingPublic` / `sp-public-ask` pattern right below it; **not** `lightning/confirm`, which hangs in VF Studio): "Links you've already shared with <old> will stop working." Buttons: **Change link** / **Keep old name**.
- `conflict.status == 'Archived'` → same alertdialog pattern: "<name> belongs to <title> (archived). Take it over? Links already sent will open this form." **Take it over** / **Cancel**. Draft/Published conflict → inline field error "That name is already used by <title>."
- Styling per `docs/FinalDesign/DESIGN_SYSTEM.md` §0 tokens; no new icons.

## 7. Tests

- **`FinalLinkNameTest`** (new): slugify (`Service feedback`, `  --Hi!!  `, `!!!` → `form`, `2026 survey` → `form-2026-survey`, 100-char title, `Café`), `isAuto`, bulk insert of 200 same-title forms → 200 distinct names, trigger: title change before publish follows, after publish doesn't, hand-edited name doesn't follow, blank name on update gets filled.
- **`FinalStudioControllerTest`**: save OK; bad format refused; clash with Published → conflict; Archived without takeOver → conflict; with takeOver → moved and holder blank, restore assigns a fresh unique name, unsuccessful transfer preserves both names; load payload carries `linkName` + `everPublished`; personal link `url` uses the name.
- **`FinalGuestControllerTest`**: resolve published+public → Id; unknown, private, Draft, Archived → identical refusal; bad format → refusal.
- **`FinalGuestLinkTest`** / survey invocable test: urls carry the name and still carry `c__rt`.
- **Jest** (existing `__tests__` folders): `finalGuestHost` (name → resolve → load; `c__formId` wins over name; refusal shows unavailable even with a configured default; unrelated paths stay invalid; late resolution cannot replace a newer navigation; `?f=` doesn't trigger the link plan); `finalFormStudio` (`publicUrl` from name, `c__formId` fallback); `finalStudioSettingsPanel` (format error, rename warning only when `everPublished`, take-over dialog, Draft/Published clash error).

## 8. Ship (owner's rules; follow exactly)

- Own branch → commit → push → PR → merge → pull main, once tests pass. Stage only your files.
- Deploy **only the changed components** with `--metadata Type:Name` (CustomField, ValidationRule, ApexClass ×N, ApexTrigger, PermissionSet, LightningComponentBundle ×3), never folders. Apex tests via `sf apex run test` on the touched classes.
- Run the backfill script in revclouddev. Then **publish the site that holds the Public form page** with `sf community publish --name <NETWORK name>` (the network name, not the bundle name: e.g. `TestSite` works, its bundle `TestSite1` is rejected; find the Nosy POC network name before running). The LWR site serves a published snapshot, so a deploy alone never reaches guests. Dev-org deploys, test records and site publish are pre-authorized.
- "Done" = deployed AND seen working in revclouddev:
  1. Old link `…/nosypoc/forms?c__formId=a05hk0000040IHLAA2` still opens Nosy POC – Service feedback (private window).
  2. New link (Studio › Copy public link) opens the same form in a private window.
  3. A personal link made in Studio (Access & invitations) opens and fills.
  4. Rename a published form → warning → new link works, old name shows "unavailable".
  5. Archive form A, type A's name on form B → take-over dialog → link opens B.
  6. Rename an unpublished "Untitled Freeform" → its link name follows the title.
  7. Check the Link name row on the Studio preview (`/apex/FinalStudio`) and at phone width.
- PR body: what changed + click-by-click test steps using on-screen labels.

## 9. Size (agent time)

Step 0 ~20 min · data + `FinalLinkName` + trigger + tests ~40 min · guest resolve + host + link builders + tests ~40 min · Studio Link name row + dialogs + tests ~40 min · deploy, backfill, site publish, org checks ~20 min. One PR. Each site receives only its own Error view as a separate scoped deployment.

## 10. Verified results in revclouddev

- Scoped application deployment `0Afhk0000030NyzCAE` installed 17 metadata components. Validation `0Afhk0000030NsXCAU` and separate Apex run `707hk00000VkCvG` both passed 115 tests. The 140 pre-existing forms received 140 distinct names. The saved base remained `/form`.
- Only the Error view was deployed on each site. Nosy POC `0Afhk0000030O8fCAE` uses `/nosypoc/forms`, site345 `0Afhk0000030OILCA2` uses `/site44`, and TestSite `0Afhk0000030OOnCAM` uses `/form`. The 75 TestSite files matched the prior snapshot before rollout. Do not deploy these org-specific views to a different customer site.
- Studio's Copy public link opened the service feedback sample. An invitation created in Studio filled the synthetic name. The published rename warning, previous-name refusal, archived-owner confirmation, transferred address and automatic draft retitling were verified with disposable records. The Link name field fit at 390 px.
- Guest checks covered the readable path, legacy ID address, ID precedence, unknown and private addresses, query fallback, and unrelated missing pages. The chosen path keeps Salesforce’s HTTP 404 status. This is intentional and affects link previews.

## 11. Follow-up: short-links switch (owner 2026-12-20)

Review found path links were handed out on every site, but they only work where the Error page is set up. Fix:
- `Final_Settings__c.Short_Links_Ready__c` (**Short links are set up**, Final Settings › Public form links), off by default, saved by `FinalSettingsController.saveShortLinks` (Manage form settings permission).
- `FinalLinkName.publicPath` uses `/<name>` only when it's on, otherwise `?f=<name>`. Studio's Link name prefix follows it; while it's off, Studio's share bar says *"Want shorter links like …/forms/name? Ask your Salesforce admin to set up short links in Form Settings."*
- A hand-typed name with capitals (`/form/Guest-Live-Proof`) now resolves (lowercased in `finalGuestHost` and `resolveLinkName`).
- revclouddev: ticked (its Error pages are set up). TestSite republished for the capitals fix; Nosy POC and site345 still serve the old guest host until their next publish.

## 12. Owner decision

Use readable paths even with HTTP 404 previews if the human visitor can open the form. Retain the query fallback if the site cannot render a usable path.
