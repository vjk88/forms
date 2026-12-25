# Form Spec Schema — the JSON everything consumes

> **Status: approved design for the rebuild.** The single serialized shape parsed by the builder
> preview, the published runtime, and the draft/answer pipeline. Companions:
> [ARCHITECTURE_LAYOUTS_THEMES.md](./ARCHITECTURE_LAYOUTS_THEMES.md) (layers, token contract) ·
> [COMPONENT_CATALOG.md](./COMPONENT_CATALOG.md) (who owns each attribute) ·
> [RUNTIME_NOTES.md](./RUNTIME_NOTES.md). Authored 2026-07-03.

## 0 · The two rules that prevent drift

1. **One serializer, one parser.** The builder's live preview and the published guest runtime parse
   the SAME spec shape through the SAME code path. The old build's "gallery looks finished, live
   form looks half-baked" disease was exactly this rule not existing.
2. **Compile on publish.** The builder edits the L1 data-model records; **Publish compiles records →
   one immutable spec JSON** (this schema) stored on a version record. The runtime fetches ONE blob —
   no N-query guest loads, no live drift when builder data changes, and the resolve-at-publish token
   snapshot (§5) rides in the same artifact. Draft preview assembles the same shape in memory via the
   same serializer.

## 1 · Lifecycles

| Artifact                                | Contains                              | Mutability                                       |
| --------------------------------------- | ------------------------------------- | ------------------------------------------------ |
| **Draft spec** (in-memory, builder)     | Everything below EXCEPT `resolved`    | Rebuilt on every edit                            |
| **Published snapshot** (version record) | Everything below INCLUDING `resolved` | **Immutable** — re-publish creates a new version |

Version records are never edited in place. "Fix the live form" = edit records → publish again.

## 2 · Versioning & forward compatibility

- `specVersion` (integer) at the root. Bumped ONLY for breaking shape changes.
- **Parsers ignore unknown keys** — additive evolution needs no version bump.
- The runtime carries a tiny **upgrade chain** (`v1→v2→…`) applied at load; published snapshots are
  never migrated in storage.
- Same append-only spirit as the token contract: never rename or repurpose an existing key.

## 3 · Top-level shape (annotated)

```jsonc
{
  "specVersion": 1,

  "form": {
    "id": "a0X…", // form record Id
    "name": "Contact Us",
    "type": "form", // "form" (object-bound) | "survey" (answer-store)
    "targetObject": "Case", // forms only; null for surveys
    "saveMode": "create", // "create" | "update"
    "updateTarget": null // ONLY when saveMode="update": { "source": "sourceRecord"|"urlParam", "param": "recordId" }
    // v1 posture: update mode is INTERNAL-audience only — guest+update is
    // deferred until RUNTIME_NOTES specs a token-gated pattern (never a raw
    // record Id in a URL). (UIUX review #26)
  },

  "settings": {
    "availability": {
      "status": "active", // "active" | "closed"
      "opensAt": null, // ISO datetime or null
      "closesAt": null,
      "responseCap": null, // integer or null
      "closedMessage": "This form is no longer accepting responses."
    },
    "spamProtection": "honeypot", // "none" | "honeypot" | "captcha"
    "prefill": {
      "source": "urlParams", // "urlParams" | "sourceRecord" | "none"
      "autofillRules": [] // form-level prefill rules (catalog §4 formViewer)
    },
    "linkRecord": {
      // OPTIONAL: only when a text shows a field of the record in the link (#80).
      // Taken out of the guest's copy of the spec.
      "objectApiName": "Contact",
      "guestFields": ["FirstName"] // fields people who aren't signed in may see
    },
    "draft": {
      // v2 — Save & Resume DEFERRED (DEFERRED.md #2); always enabled:false in v1
      "enabled": false,
      "storage": "record", // "record" | "local"
      "expiryDays": 30,
      "delivery": "link" // "email" | "link"
    },
    "completion": {
      // After Submit (owner FormBuilder port, screenshots 2026-07-09;
      // rendered by c/finalAfterSubmit — display in P2, EXECUTION in P3)
      "mode": "screen", // "screen" (thank-you page) | "toast" (success toast + go)
      "message": "<p>Thanks!</p>", // rich text (screen); default thank-you when absent
      // toast ALWAYS opens its page, at once; a screen never leaves by itself.
      // (autoRedirect and redirectDelay were removed 2026-12-24 and are ignored.)
      "redirectTo": "record", // toast: "record" (the new/updated record) | "url"
      "redirectUrl": null, // when redirectTo="url"
      "actionButton": true, // screen: the Continue button
      "buttonLabel": "Continue",
      "buttonGoesTo": "record", // "record" | "url"
      "buttonUrl": null,
      "showSummary": false, // v2 (deferred — response summary on the screen)
      "allowAnother": false, // v2 (deferred — "submit another response")
      "outcomes": [
        // optional: other endings chosen by the answers (rules below)
        {
          "id": "out_k3x9a2mq", // "out_" + 8 random characters; survives rename and reorder
          "name": "Unhappy", // the author's own label, never shown to respondents
          "when": {
            // a §7 rule without `action`; answers only
            "logic": "all",
            "customLogic": null,
            "rules": [{ "source": "el_nps", "operator": "lessThan", "value": "7" }]
          },
          "mode": "screen",
          "title": "Sorry, we'll be in touch"
          // …any other `completion` field above; nothing is inherited from it
        }
      ]
    }
  },

  "layout": {
    "type": "stepper", // layoutRegistry key (ARCH §2.2) — scroll|stepper|tabs|accordion|rail|splitHero|oneAtATime
    "options": {
      // THIS primitive's presentation options (catalog §2) — shape varies by type
      "placement": "top",
      "mode": "numbered",
      "navigation": "gated",
      "showStepCount": true
    },
    "zonesDefault": {
      // layoutZones defaults; pages may override
      "arrangement": "single", // "single" | "twoCol" | "grid" | "bento"
      "gap": "md",
      "collapse": "standard", // "early" | "standard" | "late" — CONTAINER-width constants in the
      // engine; raw px never crosses the wire (UIUX review #12)
      "collapseOrder": "source"
    },
    "maxWidth": "medium", // narrow|medium|wide|full — structural, so it lives here.
    "sectionDefault": "plain", // how a section with no "style" of its own draws until a Section style
    // is picked in Design. Every new form has it (owner 2026-12-25). ABSENT = "card": forms made
    // before it rely on that, so never add it to an existing form. Clone, import and a layout
    // switch carry it as it is. theme.overrides.sectionStyle still beats it.
    // NO "density" key (UIUX review #22): density is a THEME property
    // (ARCH §4.1); form-level density = theme.overrides.density — the one
    // cascade, never a second plumbing path. Rule of thumb: in the ARCH
    // §4.1 theme shape → override via theme.overrides; not in it → layout.
  },

  "theme": {
    "source": "builtin", // "builtin" | "custom"
    "name": "editorialIvory", // builtin catalog key OR custom-theme record Id (two value domains —
    // "source" disambiguates). If a custom theme record is deleted
    // post-publish: guests are safe via `resolved`; the BUILDER falls back
    // to the base theme + a warning (UIUX review nit)
    "overrides": {
      // SPARSE theme-property deltas (ARCH §4.3) — same shape as a theme
      "palette": { "accent": "#0d9488" },
      "radius": "round"
    }
  },

  "resolved": {
    // PUBLISHED SNAPSHOT ONLY — never present in drafts
    "tokens": {
      "--c-accent": "#0d9488",
      "--c-radius": "14px" /* … full contract */
    },
    "engineVersion": 1, // themeEngine version that produced it
    "resolvedAt": "2026-07-03T10:00:00Z"
  },

  "header": {
    "style": "standard", // standard|minimal|none — "hero" RETIRED (owner 2026-07-05):
    // hero features live EXCLUSIVELY in splitHero's brand pane
    // (its config rides layout.options; catalog §2)
    "arrangement": "stacked", // stacked|logoBeside|textOnly|inline|centered
    "title": "Contact Us",
    "description": "We reply within a day.",
    "logo": { "url": "…", "versionId": "068…" },
    "brandName": "Acme Outdoors", // no logo → typeset wordmark in --c-font-display; logo wins when both set
    "bgImage": { "url": "…", "versionId": "068…" },
    // painted at the BOTTOM of the header surface (was "banner"). The color
    // veil above it is --c-header-bg — theme cascade (palette.headerBg +
    // headerBgOpacity composed to rgba by the engine), NOT keys here.
    // Kills the two-owners-for-one-opacity bug (UIUX review #28).
    "highlight": {
      "text": "Closes Friday!",
      "variant": "badge",
      "icon": null,
      "dismissible": false
    }
  },

  "submit": {
    "label": "Submit",
    "alignment": "right", // left|center|right|stretch
    "placement": "sticky", // inline|sticky
    "nextLabel": "Next",
    "backLabel": "Back",
    // NO "showProgress" key (UIUX review #5): progress is nav chrome and
    // the chosen primitive owns it — one indicator, never doubled.
    "saveDraft": { "show": false, "label": "Save & finish later" }
  },

  "pages": [
    /* §4 */
  ]
}
```

## 4 · Pages → sections → elements

```jsonc
{
  "id": "pg_k3f9x2mq", // stable id (§6)
  "name": "Your details",
  "visibility": null, // rule object (§7) or null = always
  "zones": { "arrangement": "twoCol" }, // sparse override of layout.zonesDefault

  "sections": [
    {
      "id": "sec_p8d2w7rt",
      "title": "Contact",
      "description": null,
      "icon": null,
      "style": "card", // plain|card|boxed. New forms leave it out, so layout.sectionDefault decides
      "surface": {
        // explicit values — WIN over the preset (the cascade, ARCH §4.3)
        "bg": null,
        "border": null,
        "shadow": null,
        "padding": "md"
      },
      "columns": 2, // 1|2|3|4 (4 added 2026-07-10 — the FormStudio port, BUILDER_SURFACES §3)
      "showHeader": true, // false hides title/icon/description at render (BUILDER_SURFACES §3)
      "collapsible": false,
      "defaultCollapsed": false,
      "visibility": null,
      "repeat": null, // §4.1 — or { "childObject":"Contact", "relationshipField":"AccountId", "min":1, "max":5 /* §4.1 limits */, "style":"stacked", "addLabel":"Add", "removeLabel":"Remove", "entryLabel":"Contact {index}" }
      // repeat.style: "stacked" | "table" | "tileModal" (mirrors catalog §3)
      "block": false, // authoring marker: a STANDALONE content block between sections is a
      // wrapper section carrying one content element (the legacy formStudio
      // serialization invariant, CANVAS_RULES §3/§6). block:true sections hold
      // nothing droppable, reorder like sections, render chromeless (style
      // "plain", no title). Runtime treats them as ordinary sections.

      "elements": [
        {
          "id": "el_m4t8s6vb",
          "type": "field", // WIDGET-REGISTRY KEY (catalog §1 note) — see table below
          "binding": { "object": "Case", "field": "SuppliedEmail" }, // null for surveys + content types
          "label": "Email",
          "labelPosition": "top", // top|left|hidden
          "labelStyle": "default", // default|uppercase|muted
          "help": null,
          "placeholder": "you@example.com",
          "required": true, // AUTHORING SUGAR ONLY (UIUX review #24): the serializer compiles it
          // into a validation entry at save/publish; the runtime evaluates
          // validation entries ONLY — one evaluator, one truth
          "readOnly": false, // no "disabled" key (UIUX review #16) — read-only covers the real cases
          "defaultValue": null, // static value or { "fromSource": "Contact.Email" } — element-level
          // defaultValue WINS over form-level settings.prefill (UIUX review nit)
          "width": 1, // columns to span within the section grid
          "inputStyle": null, // null = theme default; outline|filled|underline
          "validation": [
            // §7 validation entries
            {
              "type": "pattern",
              "pattern": "^\\S+@\\S+$",
              "message": "Enter a valid email"
            }
          ],
          "visibility": null,
          "config": {}, // TYPE-SPECIFIC bag — see below
          "render": null // COMPILED AT PUBLISH (UIUX review #21): display metadata from field
          // describe — { "inputType", "options": [], "maxLength", "scale",
          // "precision", "currencyCode", … }. Surveys: written directly by the
          // builder (the schema hook for the question-type inventory). Snapshot
          // honesty like the label/token snapshots — re-publish refreshes
          // describe drift (picklist changes etc.). Display-only; server still
          // enforces CRUD/FLS at submit.
        }
      ]
    }
  ]
}
```

**Element `type` = widget-registry key** (exact string). v1 registry:

| `type`                                      | Widget (catalog)                                                               | `config` carries                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `field`                                     | native input via `elementRenderer`                                             | picklist options (surveys), scale/format hints                   |
| `lookup`                                    | `formLookup` §3                                                                | displayFields, filters, dependentOn, allowCreate, recentlyViewed |
| `file`                                      | `fileUpload` §3                                                                | allowedTypes, maxSize, maxFiles, multiple, linkToRecord          |
| `signature`                                 | `formSignature` §3                                                             | V2 (DEFERRED #54): placeholder, required only                     |
| `map`                                       | `formMap` §3 — **v2, deferred** (key reserved)                                 | provider, addressBinding, zoom, allowPinDrop                     |
| `video`                                     | `formVideo` §3                                                                 | source, urlOrId, autoplay, loop, muted                           |
| `hero`                                      | — **RETIRED** (owner 2026-07-05; hero = splitHero's brand pane, catalog §2)    | key reserved — ignore-unknown makes a future body-hero additive  |
| `image` / `richText` / `divider` / `spacer` | content blocks                                                                 | src + versionId + alt + size / html / — / size                   |
| `callout` / `consent` / `emptySpace`        | content blocks (BUILDER_SURFACES §1 — the FormStudio roster, added 2026-07-10) | variant + html / html (required = validation sugar) / —          |
| `formula`                                   | calculated answer, read-only value (#78, CALCULATED_ANSWERS_SPEC)              | resultType, decimals, blanks, formula, showOnForm                |

**`formula` (calculated answers, #78; full shape in [CALCULATED_ANSWERS_SPEC §4](./specs/CALCULATED_ANSWERS_SPEC.md)).**
`binding: null` on every form type. `config.formula` reads other questions as `{!el_…}` ids, never
names; `config.resultType` is checkbox | currency | date | number | percent | text. No `required`,
`validation`, `placeholder`, `defaultValue`, `readOnly` or `inputStyle`. Surveys may add
`analytics: { "role": "score", "scaleMin", "scaleMax" }`. Publish compiles `render`
(`{ formula, reads, currencyCode }`, sent to browsers) and `compiled` (`{ formula, slots,
returnType, valueSlots, order }`, server only: `FinalFormulaSpec.forBrowser` strips it from every
spec a browser is given). It can't sit in a repeatable section. On Forms it is a content block in
the palette and saves nothing.

**`formulaName`** (any element; added with #78): the name a formula reads the question by,
`[A-Za-z][A-Za-z0-9_]*`, at most 40 characters, unique ignoring case, never a function name, never
translated. Every calculated answer has one; on Surveys and Freeform so does every question a
formula can read. On Forms a field question has none: it is read by `binding.field`, and a
calculated answer may not take the name of any field on the form's object.

Content types (`image`…`emptySpace`) have `binding: null` always. Unknown `type` at runtime renders
a placeholder ("unsupported element"), never crashes the form — same ignore-unknown discipline as §2.

**`field` config additions (BUILDER_SURFACES §2):** `renderAs` (Default | Dropdown | Radio_Buttons |
Checkbox_Group | Custom_MultiSelect | Toggle | Slider), `options` (custom `{label, value}` rows —
custom choices for text fields, or overriding describe options), `slider` (`{min, max, step}`).
`width` (§4 root) = the element's column SPAN inside its section grid; `divider`/`spacer` always
span every column. Validation entries may carry a `preset` key (`email`/`phone`/`url`/`length` +
`minLen`/`maxLen`) — pure editor round-trip sugar; the runtime only ever reads the §7 shape.

### 4.1 Repeatable sections (repeaters)

Repeat lives at **section level only** (owner decision) — a repeating group IS a section; a
"chromeless" repeater is a repeatable section with `Plain` style (the builder's palette sells it as
a first-class **Repeating Group** item, catalog §5).

- **Defined once, instantiated at runtime.** The spec carries the section + its elements ONE time;
  entries are runtime instances and never appear as extra spec nodes.
- **Header info** (title / description) = the section's own fields. **Presentation** (style,
  add/remove labels, entry label) = the `repeat` block. **Binding** = `repeat.childObject` +
  `repeat.relationshipField` — compiled from the section record's `Parent_SObject_API__c` /
  `Relationship_Name__c` (DATA_MODEL_DELTA §1: those fields already exist).
- **Elements inside bind to the CHILD object's fields** (`binding.object` = the child) — they're
  ordinary elements otherwise.
- **Rules scope per entry:** visibility/validation referencing elements inside a repeatable section
  evaluate against the _same entry's_ values — entry 2's "show if X = Yes" reads entry 2's X.
- **No nesting, ever (v1 law):** a repeater cannot contain a repeater — grandchild records are
  deferred multi-object territory.
- **No file elements inside repeatable sections (v1 law — UIUX review #23):** the builder blocks
  the drop. A flat `files` array keyed by `elementId` can't attach entry 1's file vs entry 2's to
  the right child record — and ~4.3 MB base64 × N entries is a heap bomb. The files entry shape
  reserves `entryIndex` (ignore-unknown = additive) for when this is genuinely wanted.
- **Entries and their checks** ([IMPL_PLAN_RELATED_RECORDS](./IMPL_PLAN_RELATED_RECORDS.md) Part 1).
  An entry is **started** once a question it shows has an answer (`false` counts; blank text, an empty
  list or map doesn't). Started entries get every check a normal question gets; untouched entries are
  never checked and never saved. A question a rule hides in one entry sends nothing for that entry.
- **Limits.** `min`: a whole number 0–50, blank = 1; 0 starts the group empty with only its Add
  button. `max`: blank or 0 = up to 50, else a whole number 1–50. `min` never exceeds the effective
  maximum. One absolute cap of **50 entries per group**, checked by the server on the raw list
  (blanks included). Publish and both import paths refuse limits outside these bounds
  (`FinalPublishWarnings.repeatLimitProblems`); an older published spec with an unmeetable limit does
  not open, and a positive `max` above 50 runs as 50 without rewriting the spec.
- **Where the minimum is enforced.** The browser always. The server only for a group whose section
  and page carry **no** visibility rule (the server runs no rules, and a rule-hidden group is left
  out of the payload on purpose).
- **Row budget.** At most 2,000 rows from groups per submission: related records on a Form; answer
  rows **plus their topic links** on a Survey (counted before insert, rolled back with the response).
- **On a record page** (a form that edits a record) a group is a **related list** of that record's
  existing children (IMPL_PLAN_RELATED_RECORDS Part 2): `repeat.show` = `{ filter }` (the lookup filter
  shape, compiled by `FinalLookupService`; a row's `value` may be `$record.<path>`, a field of the record
  the form edits, and a blank one matches nothing), `repeat.readOnly` (look-only; never shown on a form that
  creates a record), `repeat.link` (`false` turns off "Open {Case}"), `repeat.style` `table` draws a table
  that falls back to cards when too narrow. Slice 1 is read-only everywhere on a record page.
- **Delete on a record page** (slice 3): `repeat.allowDelete: true` offers delete on rows the person may
  delete; marked rows travel as `repeatDeletes: { sectionId: [recordId] }` and are deleted by the Save. A
  refusal about one carries `FieldError.recordId`.
- **Fill on new records** (P2.6): `repeat.fill` = `[{ "field": "Origin", "value": "Web" } |
  { "field": "SuppliedEmail", "from": "Email", "fromLabel": "Email" }]`. Set by the save on **every new
  row** of the group (never on existing rows), after the person's answers, on any form that creates
  related records. `value` is a fixed value of the field's type; `from` is a field of the form's object,
  read after the main record is written (as the signed-in person; a guest gets only fields this
  submission wrote). `fromLabel` is display-only. Publish refuses an unknown field, the link field, a
  field that is also a question in the group, a field filled twice, a fixed lookup, a value that doesn't
  fit, or a `from` field of another kind (`FinalRepeatFill`).
- **Refused related records** come back as `FieldError` with `sectionId` and a zero-based
  `entryIndex` counted in the list **as sent**, blanks included. Guests still get one flat refusal.

### After-submit outcomes (DEFERRED 79)

`settings.completion.outcomes` lists the endings that depend on the answers. No list, or no match, means
`settings.completion` itself, so a form without outcomes behaves as it always did.

- **First match wins**, top to bottom. Each outcome is a whole ending in the same shape as `completion`
  (screen or toast, texts, button, redirect); a field it leaves out takes that field's default, not the
  fallback ending's value.
- **Picked once, in the browser**, from the answers being sent (`pickOutcome` in `c/finalOutcomes`, run through
  `finalExpressionEngine`). A question a rule hides counts as unanswered, as it is saved. A calculated answer
  can be a source; one set to treat blanks as zero reads 0 when its questions are unanswered.
- **Sources** are ids of questions with one answer per form: fields, Yes/No, image choice, calculated answers
  and the score questions (NPS, rating, opinion scale, emoji scale, Likert). Not ranking, matrix, files, a
  question in a repeating section, `record:` or `user:`.
- An outcome with no conditions, or one that reads a missing question, **never matches**.
- **Publish refuses** those, and a redirect or button address in use that is neither `http(s)://…` nor a
  `/path` (`FinalOutcomes.problems`; the Studio shows the same reasons on the row).
- **Everything reaches the browser**, guests included, before anything is submitted: no codes or secrets in an
  outcome's text or links. The Studio says so under the list.
- Clone and import rewrite the ids in `when`. AI actions keep outcomes and refuse to remove a question one
  reads, but can't create or edit outcomes yet.

### Answers and record fields inside text (DEFERRED 80)

Display text and Callout `config.html`, and the thank-you `title` and `message` (outcomes too), can hold
placeholders. Nothing else is scanned: no labels, consent text, emails or redirect links.

| Stored | Shows |
| --- | --- |
| `{!el_x}` | the answer to question `el_x`, in the reader's words (choice label, date and money format) |
| `{!$link.FirstName}`, `{!$link.Account.Name}` | a field of the record, one hop at most |
| `{!el_x\|there}` | the same, or the backup words when there is nothing to show |

- **Plain text always.** Values are escaped (`c/finalAnswerWords`); a text with a value in it is not
  auto-linked. The author sees names, `{First name|there}`; `c/finalTextAnswers` converts both ways.
- **An answer is blank** when it is empty, its question is hidden, deleted or in a repeating section, or its
  formula can't be worked out.
- **The record** is the one in a signed link (`c__rt`), the one a survey is about, or the one a Form is
  editing (only if it is the same object). Its object: the survey's own; else the link Autofill rule's; else
  `settings.linkRecord.objectApiName`.
- **Signed-in people** get what they can read (`FinalRecordText.forSignedIn`, USER_MODE), ticked or not.
- **Guests** get `guestFields` only, and only through a signed link. Their copy of the spec holds codes
  (`{!$link.f1}`) in place of every field name, translations included, and values come back under the same
  codes. A plain record id in the address gives nothing. Signed-in people on the public site count as guests here.
- **Links:** whoever makes one must be able to read every ticked field in use. Publishing a changed set of ticked
  fields in use ends the links made before it.
- **Publish warns, never blocks,** about a text that reads a missing question or field.

## 5 · The `resolved` block (resolve-at-publish)

Written by the **publish action only** (ARCH §4.2): it runs `themeEngine.resolveTokens(theme,
overrides)` at publish time and embeds the full token map.

- Guest/live runtime applies `resolved.tokens` directly — **never loads `themeCatalog`, never runs
  the engine**. Recipes stay off the public site; guest bundle stays small.
- `engineVersion` recorded so a future engine change can't silently re-style old published forms.
- Builder preview ignores `resolved` and runs the engine live (that's the point of client-side
  resolution — instant Design-mode feedback).
- **Dark mode: none in v1** — published forms render as designed (ARCH §4.4). If visitor-adaptive
  dark ever ships, it arrives as an appended `resolved.darkTokens` map — additive, no `specVersion`
  bump, still no guest engine.

## 6 · ID rules (load-bearing — drafts, answers, rules all key on these)

- Prefixed, crypto-random, client-generated at creation: `pg_` / `sec_` / `el_` + 8+ random chars.
- **Ids survive rename and move within a form. ANY duplication — element, section, page, or whole
  form — mints fresh ids for every copy** (answers/rules/drafts belong to the original). Two
  sentences, zero ambiguity (UIUX review #25).
- Everything references ids, never labels or positions: visibility rules (§7), draft payloads (§8),
  survey answers (§8), future translation keys.
- Renaming a question therefore never orphans its answers, rules, or drafts.

## 7 · Rule format (visibility + validation)

**Visibility** — declarative, Lightning-record-page pattern (owner decision: never raw expressions
in the spec). Evaluated by `expressionEngine` client-side:

```jsonc
{
  "action": "show", // "show" | "hide"
  "logic": "all", // "all" (AND) | "any" (OR) | "custom"
  "customLogic": null, // "1 AND (2 OR 3)" — rule indexes, only when logic="custom"
  "rules": [{ "source": "el_m4t8s6vb", "operator": "equals", "value": "Yes" }]
}
```

- `source` is an **element id** (works identically for bound forms and unbound surveys).
- Operators v1: `equals` · `notEquals` · `contains` · `greaterThan` · `lessThan` · `isBlank` ·
  `isNotBlank`. Append-only enum.
- **Typing/coercion (define in `expressionEngine`'s spec before it builds — UIUX review nit):**
  `greaterThan`/`lessThan` compare numerically when both sides parse as numbers, as dates when the
  source element is a date type; otherwise the rule is a build-time spec error — never silent
  string comparison.
- **Repeater scoping (UIUX review #27):** elements inside a repeatable section are NOT valid
  `source`s outside that section — build-time spec error, never a runtime guess (which entry would
  it read?). Inside the section, rules read the same entry (§4.1).

**Validation** — array on the element; each entry:

```jsonc
{
  "type": "range",
  "min": 18,
  "max": 120,
  "message": "Must be 18–120",
  "when": null
}
```

`type`: `required` | `pattern` | `range` | `custom` (declarative comparison against another
element, e.g. Email == ConfirmEmail via `{ "compareTo": "el_x", "operator": "equals" }`).
`when` = optional visibility-style rule gating when the validation applies. Same `expressionEngine`
evaluates both — one evaluator, build + runtime (catalog §5 note).

## 8 · Answer & draft payloads (what leaves the form)

**Submission payload** (client → submit Apex):

```jsonc
{
  "formVersionId": "a0Y…", // the published snapshot responded to
  "answers": { "el_m4t8s6vb": "jo@x.com", "el_q2…": ["A", "C"] }, // keyed by element id
  "repeats": {
    // repeatable sections (§4.1) — array of entry maps per section id
    "sec_p8d2w7rt": [
      { "el_ph1": "555-0100", "el_ty1": "Mobile" },
      { "el_ph1": "555-0199", "el_ty1": "Work" }
    ]
  },
  "files": [{ "elementId": "el_f…", "name": "…", "base64": "…" }], // shape reserves "entryIndex" (§4.1 — unused in v1: file elements can't sit in repeatable sections)
  "calculated": { "el_q7c2m9xa": 500 }, // #78, Freeform + Surveys only: the calculated answers in play (see below)
  "meta": { "startedAt": "…", "submittedAt": "…", "language": "en_US" }
}
```

- **Forms:** server maps `answers` → record fields via the snapshot's bindings (server-side mapping —
  the client never names Salesforce fields; RUNTIME_NOTES elevated-context rules apply).

> **The served spec is a RUNTIME PROJECTION (UIUX review #21 — finishes the compile-on-publish
> thought).** Publish stores TWO artifacts on the version record: the **full spec** (with
> `binding` — server-side truth for answer mapping) and a **projection** with `binding` STRIPPED
> from every element and `render` compiled in (like `resolved.tokens`: stored at publish, not
> projected per serve — deterministic and cacheable). The runtime — guest AND internal viewer AND
> builder preview — parses ONLY the projection shape, keeping the one-parser rule honest: answers
> key by element id, so no client ever needs a field name, and §8's "client never names Salesforce
> fields" promise stops contradicting §4. Preview builds the same projection in memory via the same
> serializer (builder has describe access live).

- **`calculated` (#78):** Freeform and Survey payloads list every calculated answer that was in
  play (not hidden by a rule; helpers always). The server reads **only the keys**: it works each
  one out again with `FormulaEval` from the published `compiled` formula and the submitted
  answers, in `compiled.order`, and saves that. The browser's values, and any `answers` entry for a
  formula, are ignored. A result that is an error is saved as a row with no value and
  `Value_JSON__c = {"error": reason}`; mapping reads it as blank. Forms send no `calculated` key:
  on a Form the value is display only.
- **Forms + `repeats`:** each entry inserts ONE child record (`repeat.relationshipField` = the new
  parent's Id) **inside the same submit savepoint** — parent + all entries are atomic (the old
  build's `FormSubmitController` already proved this path).
- **Surveys:** each answer becomes an answer-store row: `elementId` + **label snapshot** (question
  text at submit time) + value. The label snapshot keeps analytics honest after questions are
  reworded. Repeated answers additionally carry `Entry_Index__c` — without it, two entries'
  answers to the same question are indistinguishable.

**Native upload variant:** `settings.uploads.transport = "stagedV1"` means upload-on-selection. The
server writes it to match the org's upload switch (`FinalUploadPolicy.followOrg`); authors don't. The payload omits `files` and file answers and sends:

```json
{
  "fileRefs": [{ "elementId": "el_f", "slotToken": "opaque-file-capability" }],
  "meta": { "submissionKey": "stable-retry-key", "uploadSessionToken": "opaque-attempt-capability" }
}
```

These fields are runtime-only: never store capabilities in specs, URLs, browser storage or drafts.
The existing answer/repeats fields remain unchanged. Optional empty native uploads still create an
attempt for idempotent submission. File configuration supports `accept` (extensions or supported
MIME aliases), `multiple`, `maxSizeBytes`, and `maxFiles`. Missing `accept` accepts any type; missing
`multiple` allows multiple files in native mode. Published upload settings can apply explicit
`maxFiles` and `maxTotalBytes`; guest defaults are resolved separately. Signed-in respondents have
no default application limits. See the upload implementation plan.

**Draft payload** = the same answer shape + `resumeToken`, minus files and upload capabilities.
Resuming = fetch draft by token (RUNTIME_NOTES guardrails) → hydrate answers by element id. Native
upload attempts stay in memory and are not restored from drafts.

**Asset URLs (UIUX review nit):** published snapshots embed image URLs (`logo.url`, header
`bgImage`, page image). Publish must snapshot **stable public URLs** (the config-image-storage
hardening list) — otherwise re-publish becomes the fix for every rotated file link.

## 9 · What this feeds

- **DATA_MODEL_DELTA.md** — the published-version record (spec blob + status), custom-theme record,
  draft record (token + payload + expiry), survey answer-store rows.
- **BUILD_PHASES.md** — P0 walking skeleton parses exactly this schema with one page / one section /
  `field` elements only; every later phase adds blocks without reshaping them.

## 10 · Translations (languages + translations)

Author text can be translated **inside the spec** (no extra records). Both blocks are optional; a spec
with no `languages` block behaves exactly as before. Parsers that don't know them ignore them (§2), the
Studio keeps them untouched on every save, and Publish copies them into the frozen snapshot as written.

```jsonc
"languages": { "default": "en_US", "available": ["en_US", "fr"], "showSwitcher": true },
"translations": { "fr": { "el:el_m4t8s6vb.label": "Votre nom", "el:el_q1.opt:yes": "Oui" } }
```

- Language codes are Salesforce style (`fr`, `fr_CA`, `en_US`); `fr-CA` is read as `fr_CA`.
- **Which language shows** (`pickLanguage` in `c/finalTranslate`, limited to `available`): the link's
  `?lang=` / `c__lang` → the signed-in user's language (never a guest's, that is the site guest user's)
  → each browser language in order → `languages.default`. A code matches exactly, else by its base
  language (`fr_CA` → `fr`), else an offered regional variant of that base (`fr` → `fr_CA`).
- **Swap** (`localizeSpec`): the viewer swaps text once, before rendering, from `translations[lang]`, then the
  base language table. A missing or blank key keeps the default text. The spec the author owns is never
  changed, and answers are untouched (choices are stored by `value`).
- The viewer sends the chosen code as `meta.lang`. Surveys record the validated language in
  `Form_Response__c.Language__c` and Freeforms in `Form_Submission__c.Language__c`. Record-bound
  Forms write directly to the target record and have no separate response row.
- **Reading results.** Question and option labels use the default wording of the version submitted.
  The Freeform reader shows the recorded language separately (for example, **Completed in French**).
  A missing or unreadable language hides that detail. Implicit matrix and Yes/No labels use the
  published default language's Salesforce translations where available, with English as the fallback.
  Each selection keeps its stored value or score. Written answers appear verbatim. This works for
  existing submissions without rewriting data.
- Server side, only `settings.availability.closedMessage` is translated (`closed.message`,
  `FinalSpecLanguage` via `FinalGuestController.getGuestRuntimeSpecForLangs`). Other server messages
  stay in the default language for now.

**Button labels.** Translate lists Submit, Next, Back, Continue and the thank-you button on every
Form, Survey and Freeform, including older versions with no saved button labels. Repeating sections
also list Add and Remove. Search for `buttons` to find them together. The two Continue buttons have
independent keys. Changing layouts keeps the translations and does not enable any hidden actions.

Studio and Apex AI edits must recognize the same keys and required placeholders, including controls
with no saved caption. After changing the defaults, run `node scripts/qa/generate-ai-mcp-fixtures.cjs`
and check the generated Apex inventory and shared test data with the same command plus `--check`.
An unrelated edit must preserve those translations and their source fingerprints.

The source for each row is the configured label or the built-in English text. It stays stable when
previewing another language. An explicit translation wins, followed by custom source wording.
Standard labels (including the literal `Submit` saved on older forms) fall back to Salesforce
Translation Workbench and then the built-in text. Only the viewer copy needs missing parent objects
such as `submit` or `layout.options`. Opening Translate requires no migration.

This follows [SurveyJS's localizable navigation captions](https://github.com/surveyjs/survey-library/blob/master/packages/survey-core/src/survey.ts#L3042-L3064),
where each action has a default string. Here Salesforce supplies org defaults and the existing
`translations` table holds per-form overrides.

**Toast lines.** "Success! Your submission was recorded." and "Taking you to the next page…" are translated
once per form and used by every after-submit outcome. Translate lists them under **After submit** when the
form, or one of its outcomes, uses Toast & go; otherwise they wait under **Advanced · System labels** and don't count as missing.

**Question labels.** Translate derives the English defaults from the current questions in every
Form, Survey and Freeform, including existing versions. Search for a question such as `Service` to
find its column captions. A matrix without stored points keeps its four columns (Disagree, Neutral,
Agree and Strongly agree, values 1–4). Likert uses five points. A saved scale keeps its own points,
order and values. Translating a single heading fills the remaining defaults on the viewer copy only.

Translate opens on **All** so authors see every button, including translated actions such as
Retry, Clear selection and Move up. Yes/No, Other, address fields, placeholders, emoji answer names
and custom validation messages appear with their questions. The language cards, progress bars and
All, Needs work and Done counts cover this main list only.

**Advanced · System labels** starts collapsed. It holds optional overrides for upload status,
search results, built-in validation, accessibility announcements and automatic row names.
An empty override uses the Salesforce translation when available, then the built-in label.
Search opens Advanced when only system labels match. The disclosure follows the
[W3C disclosure button example](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-faq/).
The LWC renders optional rows on expansion and preserves edits on collapse.

The main and Advanced lists use the same keys and storage across new and existing versions.
Opening or closing Advanced changes no saved text. Keep placeholders such as `{0}` and `{index}`
in translated messages. Translate flags missing placeholders and the viewer uses the next
available fallback. Salesforce supplies text inside native controls and schema-backed picklist choices.

This follows the per-question defaults used for [Yes/No in SurveyJS](https://github.com/surveyjs/survey-library/blob/master/packages/survey-core/src/question_boolean.ts#L160-L187)
and [built-in choices such as Other](https://github.com/surveyjs/survey-library/blob/master/packages/survey-core/src/question_baseselect.ts#L621-L627).
Here a shared control such as Move up needs just one translation across all ranking questions.

**`translationSources`** (optional, written by the Translate screen):
`{ "<lang>": { "<key>": "<fingerprint>" } }`. The fingerprint is `textFingerprint(default text)` at the time
the translation was saved: FNV-1a, 32 bit, 8 hex characters, over the text with whitespace collapsed and
trimmed. `translations` values stay plain strings, so the runtime and `localizeSpec` ignore this block. The
Studio compares it with the current English to show "English changed since this was translated"; a
translation with no stored fingerprint counts as changed. Removing a language, or pruning keys for deleted
texts, removes the matching entries in both blocks.

```jsonc
"translationSources": { "fr": { "el:el_m4t8s6vb.label": "9e3a07c1" } }
```

**Validation rule ids.** Every `elements[].validation[]` entry carries an `id` (`vr_` + 8 base36
characters), minted by the Studio when the rule is created. Message keys use that id, so reordering or
deleting rules never moves a translation onto another message. On load the Studio gives id-less rules an
id and renames `el:<id>.msg:<index>` keys (in `translations` and `translationSources`); the next autosave
saves it. Published specs from before this change keep working: a rule with no `id` is keyed by its position.

**Keys.** `listTexts` in `c/finalTranslate` combines `TEXT_KEYS` with the defaults in `questionDefaults.js` for both the editor and the viewer. Pages,
sections and elements use their `id`; a page with no `id` is keyed by its index (`page:0.name`). Choice,
point and row keys use the stored `value`, never the label.

| Key                                                                                  | Spec path                                                                              |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `header.title` / `.description` / `.brandName` / `.highlight`                        | `header.title` / `description` / `brandName` / `highlight.text` (rich text: whole string) |
| `pane.title` / `.subtitle` / `.brandName` / `.highlight`                             | `layout.options.paneTitle` / `paneSubtitle` / `paneBrandName` / `paneHighlight.text`   |
| `page:<id>.name`                                                                     | `pages[].name`                                                                         |
| `sec:<id>.title` / `.description`                                                    | `sections[].title` / `description`                                                     |
| `sec:<id>.addLabel` / `.removeLabel` / `.entryLabel`                                 | `sections[].repeat.*` (keep the `{index}` token as written)                            |
| `el:<id>.label` / `.help` / `.description` / `.placeholder`                          | `elements[].label` / `help` / `description` / `placeholder`                            |
| `el:<id>.leftLabel` / `.rightLabel` / `.yesLabel` / `.noLabel`                       | `elements[].config.*`                                                                  |
| `el:<id>.valuePrefix` / `.valueSuffix` / `.html` / `.alt`                            | `elements[].config.*` (`html` = richText, callout, consent)                            |
| `el:<id>.opt:<value>` / `.optdesc:<value>`                                           | `config.options[].label` / `description`                                               |
| `el:<id>.optalt:<value>`                                                             | `config.options[].alt`                                                                  |
| `el:<id>.point:<value>` / `.row:<value>`                                             | `config.points[].label` (likert, matrix columns) / `config.rows[].label` (matrix)      |
| `el:<id>.ui:<name>`                                                                  | Per-question built-in label, applied to the viewer copy of `config.questionLabels`       |
| `question:<name>`                                                                    | Shared label applied to matching questions or repeating sections in the viewer           |
| `el:<id>.msg:<ruleId>`                                                               | `validation[].message` of the rule with that `id` (`msg:<index>` for a rule with no id) |
| `submit.label` / `.nextLabel` / `.backLabel`, `layout.advanceLabel`                  | `submit.*`, `layout.options.advanceLabel`                                              |
| `done.title` / `.message` / `.buttonLabel`                                           | `settings.completion.title` / `message` / `buttonLabel`                                |
| `done.success` / `.redirecting`                                                      | Built-in ending lines, one set per form; applied to the viewer copy of `settings.completion.questionLabels` |
| `outcome:<id>.title` / `.message` / `.buttonLabel`                                   | The same texts of the after-submit outcome with that `id`                              |
| `closed.message`                                                                     | `settings.availability.closedMessage`                                                  |

Never translated: choice/point/row values, ids, URLs, icons, emoji, `config.accept`, `schemaOptions`
(Salesforce picklist labels come from the platform) and record data. A new author-text property must get a
row in `TEXT_KEYS`; the inventory test in `finalTranslate.test.js` fails until it does.
