# AI actions: build forms from Claude Code or Codex (REST actions + Forms skill)

> **Status: design APPROVED; re-scoped 2026-12-06 from Hosted MCP to REST actions + a Forms skill.**
> Written 2026-12-06 from the owner conversation. (File name kept for link stability.)
> Companions: [FORM_SPEC_SCHEMA.md](../FORM_SPEC_SCHEMA.md) (the JSON every action edits) ·
> [FREEFORM_F2_MAPPING_SPEC.md](./FREEFORM_F2_MAPPING_SPEC.md) (mapping steps) ·
> [IMPL_PLAN_F2_AUTOFILL.md](./IMPL_PLAN_F2_AUTOFILL.md) (Autofill rules).

## 1 · What this is, and why

An **admin or developer who already uses Claude Code or Codex** (AI coding agents that run in a
terminal) says things like *"make Email required on the Vendor Intake form in my sandbox"* or *"make
a 10-question onboarding survey and translate it into French."* The agent does it in their org and
returns a Studio link; the result is a real **draft** they review and publish in the Studio.

- Our package ships **ten actions**: Apex classes with one `global @InvocableMethod` each
  (Salesforce's "callable action" tag). Salesforce automatically exposes each one as a **REST
  endpoint**: `POST /services/data/v66.0/actions/custom/apex/<ns>__<Class>` with
  `{ "inputs": [ { … } ] }`.
- We ship **one downloadable Forms skill** (`SKILL.md`, the same file works in Claude Code and
  Codex). It teaches the agent which action to call, what JSON to send, how to read results and how
  to recover from errors.
- The agent calls the actions with **`sf api request rest --target-org <alias>`**, using the
  person's existing Salesforce CLI login. Salesforce handles authentication; our Apex enforces
  permissions and validates every draft.
- The same actions can later serve Flow, Agentforce and Salesforce Hosted MCP (chat apps like
  Claude Desktop / ChatGPT) without changing them. Hosted MCP is **not in v1** (§2).

**Why:** building a form today means many clicks across the Studio's panels. Describing it in a
sentence is faster, and the people who set up Salesforce increasingly work with AI agents. This is
the AI story for the AppExchange listing (SHIP = managed 2GP package with Surveys), with **no
setup** beyond installing the skill: no External Client App, no MCP server, no Flex Credits.

## 2 · Goals, non-goals, anti-goals

**Goals (v1)**
- Ship the ten actions plus a **Forms skill** that works in both **Claude Code and Codex**.
- Create a **Form, Survey or Freeform** from the agent.
- Change **every authoring layer** in a draft: pages, sections, questions; show/hide rules,
  validation, Autofill rules; theme, layout, header, submit and after-submit settings, availability
  settings stored in the spec; **mapping steps** (Freeforms and Surveys).
- **Question types in v1 = the simple set** (owner 2026-12-06): text, long text, number, currency,
  percent, date, date-time, email, phone, URL, picklist / choices (single and multi), checkbox,
  rating / NPS / scale, and field-bound versions of these on Forms; content blocks (rich text,
  divider, spacer, callout, consent).
- Let the AI read a form's full JSON by default (§7), list forms, describe an object's fields,
  and consult the change guide. It can also request an outline or the texts to translate.
- **Translations** (owner 2026-12-06): add and remove languages and have the AI **translate the
  whole form** or only what's missing or out of date. The agent (Claude Code / Codex) does the translating itself; our
  actions list what needs translating and save what comes back (§6, §7). No translation service, no
  extra cost or setup.
- Hand the admin a Studio link for review. Studio runs the publish checks when the admin clicks Publish.
- Every change runs **as the admin**, with their permissions, through the same checks as the Studio.

**Non-goals (v1)**
- **Publishing.** The AI never publishes; it answers with a Studio link and the admin clicks Publish.
- **The Public switch** (`Form__c.Is_Public__c`). It takes effect immediately on a live form, so it
  stays Studio-only.
- Deleting or archiving whole forms; restoring versions; editing published versions in place.
- Responses/submissions (reading answers, analytics), invitations and personal links.
- Custom theme *creation* (picking an existing built-in or custom theme is in).
- Changing a form's **default language** (*my call*): it changes what every translation is measured
  against, so it stays Studio-only.
- **Complex question types** (owner 2026-12-06): lookup, address, file upload, signature, matrix,
  and repeating groups (repeat sections / related records). The engine refuses them **by name** with
  "add that one in the Studio". A later slice adds them, each with its own parity tests.
- **Images are instruction-only** (owner 2026-12-06; no server-side image check). The skill and
  the action descriptions say, for all edits including translations: “Leave existing images and
  logos exactly as they are, including images embedded in text. If the admin asks to add, change or
  remove an image, direct them to Studio.” Edits patch only the fields they change, so image and
  logo objects are untouched unless the agent rewrites rich text.
- **Salesforce Hosted MCP and chat apps** (Claude Desktop, claude.ai, ChatGPT) (owner 2026-12-06):
  later, on the same actions. No External Client App, MCP server or Flex Credits in v1.
- **People without the Salesforce CLI.** v1 is for Claude Code / Codex users, who already have it.
- Theme overrides beyond a short safe list (§6, *my call*).
- The Studio noticing AI edits on its own (owner 2026-12-06: the existing Reload prompt is enough, §9).
- AI **inside** the Studio (a chat box in our own UI). Separate project.
- Our own MCP server or any server we host.
- A new Apex REST API (`@RestResource`): the invocable actions' built-in REST endpoints are the API.

**Anti-goals (a failure even if it "works")**
- An AI edit that saves a draft the **Studio can't open, or opens differently** from what the AI
  reported. The Studio is the reference for what a valid draft is.
- An AI edit that **quietly overwrites** the admin's open Studio tab, or the reverse.
- An action that **changes what live respondents see** or which records get created.
- A `global` signature we later need to break. In a managed package, a `global` method or input
  can never be removed or changed once released.
- Error messages only a developer could act on. The AI (and through it the admin) must be told which
  change failed, why, and what would fix it.

## 3 · Constraints

- **`global` is permanent.** Each action class, its `global` request/response classes and their
  `@InvocableVariable`s can never be removed or retyped after release. New variables may be added.
  So the surface is small and stable; growth happens inside a versioned **change vocabulary** (§6)
  carried as JSON, not as new global inputs.
- **One `@InvocableMethod` per Apex class**, so one class per action.
- **`sf api request rest` is a Beta CLI command** (Salesforce Beta Services Terms). The skill names
  the minimum Salesforce CLI version it was tested with, and the install notes say it relies on a
  Beta command. Login, tokens and org selection stay inside the CLI; the skill never reads or prints
  an access token.
- **JSON goes in files, not on the command line.** The skill writes each request body to a temp file
  and sends it with `--body "@<file>"` (quote the entire `@path` for PowerShell), and saves
  each response to a file before reading it: Claude Code cuts long shell output at ~30k characters,
  and Describe form returns the full JSON with no size guard (§7).
- **Namespace.** After packaging the endpoint becomes `<ns>__FinalAi…`. The skill **discovers** the
  action names in the org (`GET /services/data/v66.0/actions/custom/apex`, pick the `FinalAi*`
  entries) instead of hard-coding them, so one skill works unpackaged and packaged.
- **Skill vs package versions.** The skill learns the change vocabulary at run time from **Change
  guide** (action 3) instead of carrying its own copy, so an older skill keeps working against a
  newer package. The skill states the package version it was written for.
- **The org runs API v66.0**; the skill pins `v66.0` in its paths.
- **Not packaged yet.** `sfdx-project.json` has no namespace and no package exists (DEFERRED 51).
  `global` only becomes permanent once a managed package version is released. *My call:* build and
  test unpackaged now; before the first managed version, a **freeze review** checks every `global`
  class, method and `@InvocableVariable` against this spec. Until then, inputs may still change.
- **The theme catalog and engine are JavaScript only** (`finalThemeCatalog`, `finalThemeEngine`).
  Apex has no list of valid theme keys. *My call:* the build generates the list of allowed keys from
  the JS catalog into an Apex-readable table (with a jest test that fails if the two drift), and the
  AI is limited to that list plus a short override list (§6).
- **The translation rules are JavaScript only too** (`c/finalTranslate`: `TEXT_KEYS`, `listTexts`,
  `textFingerprint`, `translationStatus`, `setTranslation`, `addLanguage`, `removeLanguage`,
  `pruneTranslations`). Apex has only the closed-message lookup (`FinalSpecLanguage`). The engine
  ports them to Apex and a parity test pins the port (§10). A new author-text property already
  needs a `TEXT_KEYS` row (inventory test); the parity test makes the Apex side fail too.
- **Drafts are one JSON blob** on `Form_Version__c`, split across three long-text fields by
  `FinalSpecStore`, with a size cap shared with save and publish. Every action reads and writes
  through `FinalSpecStore`.
- **The Studio's authoring logic lives in JavaScript** (`finalFormStudio.js`: id minting,
  `required` → validation entry, defaults per element type, survey `render` blocks). The actions
  run in Apex, so this is a **second authoring implementation**. It must reuse the Apex pieces that
  already exist (`FinalFormCreateController` question builders, `FinalSpecTransferValidator`,
  `FinalSpecDescribeValidator`, `FinalPublishWarnings`, `FinalMappingValidator`,
  `FinalAutofillValidator`) and be pinned by parity tests (§10).
- **Two editors at once.** The Studio's autosave carries a stamp and is refused with `STALE_REFUSAL`
  when the stored draft changed (PR 512). Actions use the same stamp, in both directions.
- **Security:** `with sharing`, `WITH USER_MODE` / `AccessLevel.USER_MODE` everywhere (project
  Salesforce rules); actions are granted through the existing **`Form_Builder_Admin`** permission set.
- **Archived forms refuse edits** (`refuseIfArchived`), same as the Studio.
- Governor limits: one action call = one transaction; a change list is capped (builder picks the
  number, e.g. 50 changes) so describe calls and JSON size stay inside limits.

## 4 · Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **D** | **Packaged global invocable actions, called over REST by a Forms skill (`sf api request rest`)** | No servers, no Salesforce-side setup, no Flex Credits; login stays in the person's Salesforce CLI; our Apex enforces permissions. One `SKILL.md` serves Claude Code and Codex. Form data goes to the person's AI agent (Anthropic / OpenAI), never through a server of ours. Reaches only CLI users in v1; relies on a Beta CLI command. | **Chosen by owner (2026-12-06)** |
| A | Salesforce Hosted MCP + the same invocable actions | Reaches chat apps (Claude Desktop, ChatGPT). Costs per-org setup (External Client App, server), possible Flex Credits, and a server config that packages can't ship. | First choice, then **moved to later** (owner 2026-12-06): same actions, added on top |
| B | Our own cloud MCP server calling an Apex REST API | One-URL setup, full control of tool text. We run infrastructure, hold OAuth tokens for every org, a second security review, customer data passes through us. | Rejected |
| C | Local MCP server (npm, uses the `sf` login) | Needs Node + Salesforce CLI, and an MCP server to maintain. D gets the same reach with a plain skill file. | Rejected |

The package exposes **ten actions**. The five edit actions each accept a list of named changes.

## 5 · The actions

The **skill** is the agent's main guide (§5.1). Each action's label and `@InvocableMethod`
`description` still say, briefly, when to use it, what to call first and what comes back, because the
same actions appear in Flow, Agentforce and (later) Hosted MCP. Class names are proposals
(`FinalAi*`).

| # | Action (label) | Class | Input | Output |
|---|---|---|---|---|
| 1 | **Find forms** | `FinalAiFindForms` | text to search (name), kind (form/survey/freeform, optional), limit | rows: id, name, kind, status, has a draft, last changed, Studio link |
| 2 | **Describe form** | `FinalAiDescribeForm` | form id, which (draft, or live if no draft), optional `detail` (full / outline / translations) and `language` | full form JSON by default or requested detail (§7), `stamp`, kind, object, status, Studio link |
| 3 | **Change guide** | `FinalAiChangeGuide` | kind (optional), layer (optional) | the change vocabulary (§6) with one example each, plus the choices (themes, layouts, element types, operators) |
| 4 | **Describe object fields** | `FinalAiDescribeObject` | object API name (or text to find an object) | fields the admin can use: API name, label, type, required, picklist values, reference target |
| 5 | **Create form** | `FinalAiCreateForm` | kind, name, object (required target for a Form, optional connected object for a Survey, omitted for a Freeform), layout, theme, starter template key (optional), description | form id, draft `stamp`, outline, Studio link |
| 6 | **Change questions & pages** | `FinalAiEditStructure` | form id, `stamp`, changes JSON | result (§8) |
| 7 | **Change rules & autofill** | `FinalAiEditRules` | form id, `stamp`, changes JSON | result (§8) |
| 8 | **Change look & settings** | `FinalAiEditLook` | form id, `stamp`, changes JSON | result (§8) |
| 9 | **Change mapping steps** | `FinalAiEditMapping` | form id, `stamp`, changes JSON | result (§8). Freeforms and Surveys (surveys use mapping steps since PR 520; Map to field is retired). Refused on Forms. |
| 10 | **Change translations** | `FinalAiEditTranslations` | form id, `stamp`, changes JSON | result (§8). All three kinds. The skill and its description carry the language instructions in §6. |

- Actions 6 to 10 share one engine (`FinalAiChangeEngine`, not global); the split by layer exists so
  the AI reads five focused tool descriptions instead of one huge one. Each refuses changes that
  belong to another layer, naming the right action.
- **Create = the Studio's create, exactly** (owner 2026-12-06). For each kind it calls the same
  Apex the Studio's New flow calls (`FinalFormCreateController` `createForm` /
  `createSurveyFromTemplate` / `createFreeformFromTemplate`, or a shared method extracted from
  them). Create returns a Draft form with a Draft v1. Edits to that new form update v1 in place
  until the first Publish. A Freeform that needs linked-record context gets it from its link Autofill rule.
- The Create form tool description tells the AI how to recover if it loses the reply. Before trying
  Create again, use Find forms with the requested name and kind. Use Describe form to verify a likely
  draft and continue with it when the details match. If several drafts fit, show their Studio links
  and ask which to use. If none matches, ask the admin before creating another form.
- The first edit of a **published** form creates its draft exactly as the Studio's first autosave
  does (`writeDraft` path, max version + 1). Live respondents never see it until the admin publishes.
- **Studio link**: the URL the Studio opens a form with (`c__formId`), so the AI can hand the admin a
  click-through.

### 5.1 · The Forms skill

One `SKILL.md` (plus small example files) that works unchanged in Claude Code and Codex.

- **Where it lives:** `skills/salesforce-forms/` in this repo (*my call*). Shipped as a zip on a
  GitHub release and linked from the AppExchange listing and the setup notes. A Claude Code plugin
  marketplace entry can come later.
- **What it teaches, in order:**
  1. **Pick and confirm the org.** Use the alias the person names (or the CLI default) and state the
     alias and org before the first edit. Drafts only, but sandboxes and production look alike in a
     terminal.
  2. **Discover the actions** (`GET …/actions/custom/apex`, the `FinalAi*` entries, any namespace).
  3. **Learn the changes** from Change guide (action 3) for the layer it needs.
  4. **Read** with Find forms / Describe form, saving responses to files; keep the `stamp`.
  5. **Edit** with the right Change action: request body written to a temp file, sent with
     `sf api request rest <path> --method POST --body "@<file>" --target-org <alias>`.
  6. **Read the result:** `ok:false` → fix the named change and retry; stale stamp → Describe again,
     review what changed, reapply; access refusal → tell the person, don't retry.
  7. **Finish** with the Studio link and a short summary; never claim the form is live.
- **Rules it states:** drafts only, never publish; never touch `Is_Public__c`; the image instruction
  (§2); the translation instructions (§6); the lost-reply recovery for Create (§5); one form at a
  time, always with the latest stamp; never print or store tokens.
- **Example:** *"Make Email required on the Vendor Intake form in my sandbox"* → Find forms
  `"Vendor Intake"` → Describe form (save, note `stamp`, find Email's `el_` id) → Change questions &
  pages `[{ "op": "updateQuestion", "target": "el_…", "required": true }]` → Studio link.
- **Install notes** (inside the skill folder, `README.md`): copy the folder to the client's skills
  location, minimum Salesforce CLI version, that `sf api request rest` is Beta, the
  `Form_Builder_Admin` permission set, and that form JSON is sent to the person's AI provider.

## 6 · The change vocabulary

Each change is `{ "op": "<name>", ...fields }`. A list runs in order and is **all-or-nothing**.
Targets are named by **id** (`pg_…`, `sec_…`, `el_…` from Describe form) or, for convenience, by
exact **label** when that label is unique in the form; an ambiguous label is refused with the
matching ids. New ops are added over time; **an op is never renamed or repurposed** (same
append-only rule as the spec). The change guide (action 3) is generated from the same table the
engine uses, so it can't drift.

**Questions & pages (action 6)**
- `addPage`, `renamePage`, `movePage`, `removePage`
- `addSection`, `updateSection` (title, description, style, columns, collapsible),
  `moveSection`, `removeSection`
- `addQuestion` (type, label, binding field for forms, required, help, placeholder, default, width,
  choices / scale for surveys, type-specific config), `updateQuestion`, `moveQuestion`,
  `removeQuestion`
- `addContent`, `updateContent` and `removeContent` support rich text, divider, spacer, callout
  and consent. Image changes follow the image instruction in §2.
- **Translated forms** (*my call*): changing a label, help text, choice or other translated text
  keeps the existing translations untouched and returns a warning naming each language whose text
  for that item is now out of date (*"French and Spanish for 'Email' are out of date — use Change
  translations"*). The Studio's Translate screen flags the same items through the fingerprints. A
  removed item's translations are pruned exactly as the Studio prunes them (`pruneTranslations`).
- Question `type` must be in the v1 simple set (§2). Any other type, and any repeat settings on a
  section, is refused by name: *"lookup questions aren't available from the agent yet — add it in the
  Studio"*. Existing complex questions can still be **moved, renamed or removed**, and their
  label/help/required changed; their type-specific config can't.
- Ids are minted server-side with the Studio's format (`pg_`/`sec_`/`el_` + random); `required`
  compiles to a validation entry exactly as the Studio does.

**Rules & autofill (action 7)**
- `setVisibility` (page, section or question; the §7 rule shape: show/hide, all/any/custom,
  rule rows), `clearVisibility`
- `addValidation`, `removeValidation` (required, pattern/preset, range, compare to another question)
- `addAutofillRule`, `updateAutofillRule`, `removeAutofillRule` (the Autofill rule shape)

**Look & settings (action 8)**
- `setTheme`: a **gallery look** key (the 9 families / 26 looks; hidden catalog themes are refused)
  or an existing custom theme id, plus overrides from a **short safe list only** (*my call*): accent
  colour, density, corner radius. Fonts, full palettes and gradients stay Studio-only in v1.
- `setLayout`
  (type + options), `setHeader` (title, description, arrangement, brand name, highlight),
  `setSubmit` (labels, alignment, placement), `setAfterSubmit` (completion),
  `setAvailability` (open/close dates, response cap, closed message), `setSpamProtection`
- Not here: `Is_Public__c` (Studio-only, §2).

**Mapping steps (action 9, Freeforms and Surveys)**
- `addMappingStep`, `updateMappingStep`, `moveMappingStep`, `removeMappingStep` in the F2 spec shape
  (`create` / `findOrCreate`, `recordRef`, `match.onMatch` reuse|update, field assignments,
  conditions). Step order is execution order.
- **Only the operations the app runs today** (*my call*, 2026-12-06): `FinalMappingValidator` accepts
  `create` and `findOrCreate` only. A standalone "update a record" step is refused by name; it would
  be a new runtime feature for every form, scoped separately if ever wanted. Never turn an
  update-only request into a step that could create a record.

**Translations (action 10, all kinds)** — the spec's `languages` / `translations` /
`translationSources` blocks ([FORM_SPEC_SCHEMA §10](../FORM_SPEC_SCHEMA.md)), edited the way the
Studio's Translate screen edits them (`c/finalTranslate`).
- **Skill instruction:** “When the requested language is the form’s default language, edit the
  original label or text. For any other language, edit that language’s translation.”
- For “add French and translate the whole form,” check which languages the form offers. Add
  French if needed, then read `detail: "translations"` for French. Translate the listed form
  texts and save them with `setTranslations`, using the latest draft stamp for each batch.
  Check the French entries for missing or out-of-date text before handing the admin the Studio link.
- `addLanguage` (Salesforce-style code; `fr-CA` is read as `fr_CA`), `removeLanguage` (removes its
  entries from `translations` and `translationSources`, like the Studio), `setLanguageOptions`
  (language switcher on/off).
- `setTranslations`: one language + a batch of `key → text`. Each saved text also stores the
  **fingerprint** of the current default-language text in `translationSources`, exactly as the
  Studio does, so the Translate screen shows it as up to date. A blank text clears that key.
- `clearTranslations`: one language + keys (or all keys).
- Refused, by key: a key the form doesn't have (only keys `listTexts` produces for this form are
  accepted), a language that isn't added yet, or a repeat label that drops its `{index}` token.
- Never translated (same as the Studio): choice values, ids, URLs, record data, Salesforce picklist
  labels.

## 7 · What the AI reads (Describe form)

Describe form returns the full stored form JSON by default, together with the stamp used by
the edit actions in §6. It also accepts two optional views.

**No size guard or paging** (owner 2026-12-06). The full JSON is always returned, whatever its size.
With the skill this is safe: the agent saves every response to a file and reads the file, so the
terminal's output limit (~30k characters in Claude Code) never cuts the JSON. If Hosted MCP is added
later, its clients cap tool results (Claude Code ~25k tokens; chat apps undocumented) and this
decision should be revisited then.

- `detail: "translations"` (optional `language`; all added languages when blank): every translatable
  text of the form with its key, the default-language text, the current translation, and a status
  per language: **missing**, **up to date**, or **default text changed since translated** (the
  Studio's `translationStatus` rule). This is what the AI translates from.
- `detail: "outline"` returns one line per page/section/question
  with its id, type, label, binding, required, and a plain-language summary of its rules
  (*"shown only when Q3 = Yes"*), then Autofill rules, mapping steps, theme, layout and settings.

## 8 · Results and errors

Every edit action returns:
- `ok` (true/false), the new `stamp`, a one-line **summary of what changed** per op, **warnings**
  (non-blocking, e.g. a publish warning the change introduced), and the Studio link.
- On refusal, nothing is saved, and the result names the **index of the failed change**, the
  reason in plain words, and a fix hint (*"change 3: 'Phone' is on 2 pages; use el_ab12cd34 or
  el_ef56gh78"*). Known refusals: stale stamp (*"the draft changed since you read it — call Describe
  form again"*), archived form, no permission/field access, unknown op or field, invalid value,
  wrong layer, list too long, spec too large.
- Refusals are returned as `ok:false` results, not thrown exceptions, so the AI always sees the
  message in the REST response's `outputValues` (the builder confirms what an uncaught exception
  looks like through `sf api request rest`, documents it in the skill, and keeps exceptions for true
  faults only).

## 9 · Two editors at once

- Actions 6 to 10 **require** the `stamp` from Describe form / Create form / the last edit, and refuse
  when the stored draft no longer matches (same check as `saveDraftChecked`).
- The admin can leave Studio open. If the AI changes the draft, Studio's next stale save shows
  the existing Reload prompt (PR 512). Clicking Reload opens the latest draft and discards
  unsaved edits in that tab.
- Studio passes the stamp returned by its final checked save to Publish. While holding the form
  lock, Apex compares that stamp with the stored draft immediately before promotion. A mismatch
  leaves the draft and live version intact and shows the same Reload prompt.
- **This is new Studio + Apex work.** Today `publishSpec(formId, specJson)` publishes the Studio's
  in-memory JSON with no stamp check, so an AI edit made after the Studio's last save would be
  silently replaced by Publish. *My call:* add a checked variant beside it (the way
  `saveDraftChecked` sits beside `saveDraft`) so a Studio tab still running older code keeps working,
  and switch the Studio to it. It ships in the first slice that lets the AI write, before any AI edit
  can reach an org.

## 10 · Testing and verification

- **Apex unit tests** per action and per op, incl. refusals, permission/FLS denial (`System.runAs`
  with and without `Form_Builder_Admin`), archived forms, stale stamps, size cap.
- For each kind, assert that AI Create writes the **same form and version records** (fields and
  status values) as the Studio's create given the same inputs, that Find reports it, that the Studio
  opens it, and that respondents can't reach it until the admin publishes.
  Cover a Survey created with a connected object and a Freeform created without one.
- Exercise an AI edit between Studio's final save and Publish. Verify that Publish refuses the
  older stamp, the AI draft survives, the live version stays intact, and Studio offers Reload.
- **Parity tests.** Check publishable examples produced by the edit actions against the Apex
  publish validators and load their saved drafts through Studio's normal Jest load path.
- **Existing-form regression test.** Start with a published Studio-authored survey containing
  Spanish translations, a file-upload question and a header logo. Keep its published JSON as the
  baseline. Call the real edit action with the current stamp to change only the theme to Forest Mist.
  Read the saved draft back. Compare its parsed JSON with the baseline after accounting for the
  requested theme change and Studio's normal authoring conversion (such as removing frozen
  `resolved` tokens). Check that the published version ID and stored JSON still match the baseline.
  Use one expected draft for both tests: Apex compares the actual saved draft with it, and
  Studio's Jest test loads it through the usual form-open path. Assert the theme selection, logo,
  upload configuration and translations survive loading. In the live check, open the draft in Studio
  and the published survey as a respondent before manual Publish to verify both appearances.
- **Translation parity.** For a set of fixture forms (all simple types, content blocks, rules with
  messages, choices, a repeat section from the Studio, rich text), Jest runs `listTexts`,
  `textFingerprint` and `translationStatus` and writes the results; Apex runs its ports on the same
  fixtures and must match exactly (keys, order, fingerprints, statuses). A draft translated by the
  AI then loads in the Studio's Translate screen with every saved text shown as up to date and the
  viewer shows it with `?lang=`.
- **Translate a whole form** in the live check: start with an English-only survey and ask
  “add French and Spanish and translate the whole survey.” Open both languages after manual
  Publish with `?lang=fr` and `?lang=es`. Then request an English label change and verify the
  original label changes and Studio flags its translations as out of date. Request a French
  wording change and verify only the French translation changes.
- In the live skill check, ask the agent to change a header title and verify the existing logo
  stays intact. Then ask it to replace the logo and verify it directs the admin to Studio.
- **Live check on revclouddev, in both Claude Code and Codex:** install the skill from its zip
  exactly as the install notes say, then run a scripted conversation per kind (form, survey,
  freeform): create → edit each applicable layer → open in the Studio and verify (Studio host, per
  the verify-on-Studio rule) → publish by hand → submit a test response. Include a stale-stamp retry,
  an access refusal (user without `Form_Builder_Admin`), a form large enough to exceed 30k
  characters of JSON, and a Windows PowerShell run (the `--body "@request.json"` path).
- **Skill install notes** verified by following them from scratch on a clean machine profile, and
  the action-discovery step verified against a namespaced package before the first managed release.

## 11 · Left to the builder

- Exact Apex class names and the change-list cap.
- How labels resolve when an AI names a question by label (exact match, case-insensitive), as long as
  ambiguity is refused.
- Packaging details: namespace in the REST path, permission-set entries for the new classes.
- Order of delivery (suggested: REST + skill proof; then read actions + create + structure **with the
  checked Publish (§9)**; then translations, rules/autofill, look, mapping; the skill grows with each
  slice), with each slice its own PR.
- **Separate prerequisite, not in this project:** respondents can open a Draft by its version id
  (`FinalSpecController.getSpecEnvelope` version-id branch has no status check). Fixed in its own PR
  before AI Create ships.
