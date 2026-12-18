# Calculated answers (#78): formula questions

> **Status: BUILT 2026-12-14, all six §17 steps merged (PRs 548, 549, 550, 551, then the docs
> PR).** Checked on the dev org in the Studio, on the Lightning tab and on the guest site (§20).
> Two places where the build differs from this spec are listed in §20. Written 2026-12-13 and reviewed
> twice by an independent agent (round 1: "not ready", 3 blockers; round 2: "ready after small
> fixes"); every finding is folded in (§19). Owner rulings are in §2 and my own calls in §3. The evidence comes from the 2026-12-13 spike
> (`qa/formulon-spike-2026-12-13/`, local evidence, not in git), the patched formula library
> (now [lwc/finalFormulon](../../../force-app/main/default/lwc/finalFormulon/finalFormulon.js); search for
> `FORMS PATCH`) and about 230 probes run
> on the dev org as anonymous Apex (nothing saved). The editor's look follows
> [mocks/formula-editor-mock.html](../mocks/formula-editor-mock.html).
>
> Companions: [DEFERRED.md #78](../DEFERRED.md) (the history) ·
> [FORM_SPEC_SCHEMA.md](../FORM_SPEC_SCHEMA.md) · [FREEFORM_F2_MAPPING_SPEC.md](./FREEFORM_F2_MAPPING_SPEC.md) ·
> [SURVEY_OBJECT_SPEC.md](./SURVEY_OBJECT_SPEC.md) · [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md).

## 1. What it is

A **calculated answer** is a question that nobody types into. Its value comes from a formula over
other answers, and it updates while the respondent types. Some examples:

| Result type | Example formula | Shows |
| ----------- | --------------- | ----- |
| Currency | `Quantity * CASE(Ticket_Type, "VIP", 250, "Standard", 120, 0)` | $500.00 |
| Number | `Q1 + Q2 + Q3` | 11 |
| Percent | `Correct / 10` | 70% |
| Text | `IF(Score >= 7, "Pass", "Fail")` | Pass |
| Checkbox | `AND(Age >= 18, Agrees_To_Terms)` | Yes |
| Date | `Start_Date + 30` | 12 Jan 2027 |

**Same language as Salesforce formula fields** (owner, 2026-12-13): same syntax, operators and
function names, and the same treatment of blank answers. An admin who can write a formula field
can write one of these without learning anything new.

It works on all three form types, but it does different jobs on each:

| | Forms | Freeform and Surveys |
| --- | --- | --- |
| Formula reads | the form's field questions, by **field API name** | the form's questions, by their **formula name** (§6) |
| Value is saved | **no**, display only (admins use a Flow to save it) | **yes**, as an answer row, worked out again on the server |
| Mapping steps | n/a | can send it to a Salesforce field like any answer |
| Survey score reports | n/a | Number, Currency and Percent results can be a Score (§10.4) |

## 2. Decision ledger: owner rulings

| # | Ruling | Date |
| --- | --- | --- |
| R1 | Use Salesforce formula syntax for every result type, in an editor modelled on Salesforce's (Insert field, Insert operator, a function list, Check syntax). | 2026-12-13 |
| R2 | Build it on Forms too, display only: nothing is saved, and a Flow saves the value if an admin wants it on the record. | 2026-12-13 |
| R3 | Show/hide rules (and #79's outcomes) can read a calculated answer. One loop check covers formulas and rules together. | 2026-12-13 |
| R4 | On Surveys, a Number, Currency or Percent result can join the score reports, with a lowest/highest setting. | 2026-12-13 |
| R5 | Don't wait for #66. The server can't yet tell that an answer belongs to a question that should have been hidden. Record that here (§12) and close it with #66. | 2026-12-13 |
| R6 | No recipes and no points on choice options. Admins write `CASE()` and `IF(CONTAINS())`. | 2026-12-13 |
| R7 | **Leave out the functions that can crash the server** (§7.3), but keep `VALUE` and `DATE` with limits. `DATE` takes **typed-in numbers only**. | 2026-12-13 |
| R8 | **Six result types:** Checkbox, Currency, Date, Number, Percent, Text. No Date/Time and no Time. | 2026-12-13 |
| R9 | **A "Show on the form" switch, on by default.** When it is off, the value is still worked out, saved and mapped, but the respondent never sees it. | 2026-12-13 |
| R10 | Putting answers inside text ("Your total is $525", "Thanks, Sam!") is **its own item, later**, built once for every kind of question. It is not part of #78. | 2026-12-13 |
| R11 | Engines: the browser uses the patched **formulon** library (an open-source copy of the Salesforce formula language in JavaScript; MIT licence). The server uses Salesforce's own **`FormulaEval`** (Apex's built-in formula runner). Other options were tried and rejected (DEFERRED #78). | 2026-12-13 |
| R12 | **Don't package it yet.** Build and test #78 in the dev org without a namespace. Gate 0 #2 (the namespace proof) waits for packaging, with the named fallback ready (§15). | 2026-12-14 |

## 3. Calls I own (and why)

| # | Call | Why |
| --- | --- | --- |
| C1 | **Choice questions act like Salesforce picklists.** Single choice works like a picklist: `ISPICKVAL`, `CASE` and `TEXT` work, and the blank test is `ISBLANK(TEXT(x))`. `=`, `ISBLANK`, `CONTAINS`, `LEN` and `&` are refused, exactly as `FormulaEval` refuses them on `StageName` (gate 0 #5, measured; formulon refuses the same ones). Multi-select works like a multi-select picklist: `INCLUDES`, plus `ISBLANK`, which Salesforce documents for multi-select fields. formulon is patched to allow that `ISBLANK`, and to make `INCLUDES` on a blank selection false. As in Salesforce, the value `ISPICKVAL` and `INCLUDES` test is **typed-in text** (`"VIP"`), and an `INCLUDES` value can't contain `;` (build step 1). This is the same on all three types. | R1: an admin's existing habits must work. On Freeform and Surveys the server swaps them for exact text tests (§10.2), so the respondent sees no difference. It also fixes the false match where `CONTAINS(Add_ons, "Lunch")` matched "Lunchbox". |
| C2 | **The formula is stored with question ids and shown with names.** | A rename never breaks a formula (FORM_SPEC_SCHEMA §6). |
| C3 | **The saved value is always the server's.** The browser's number is only for display. | Anyone can edit what a browser sends. |
| C4 | **`TODAY()` is allowed. The browser works it out in the server's time zone, and the server's date is the one saved.** The spec envelope carries the running user's time zone; for guests that is the site guest user's. | The server's `TODAY()` uses the running user's time zone. The dev org runs on America/Los_Angeles, so a respondent in India would otherwise see a different date about 13 hours a day (review S7). |
| C5 | **A question hidden by a rule counts as blank** in formulas, and a calculated answer hidden by a rule is not saved. | This matches #269: a hidden answer never leaves the browser. |
| C6 | **A formula that reads another calculated answer gets its unrounded value.** Decimal places change only the value that is shown and saved. Show/hide rules see the rounded, shown value (§9.2). | This is our own rule, tested in §14. It appears to match Salesforce, which seems to work out a referenced formula field in full: a CPQ Known Issue implies it, but no Salesforce page says so directly. |
| C7 | **Currency = the org's corporate currency, stamped at publish** into `render.currencyCode`. Single-currency orgs use `UserInfo.getDefaultCurrency()`; multi-currency orgs read the `CurrencyType` marked `IsCorporate`. That query is built at run time (`Database.query`), and only when `UserInfo.isMultiCurrencyOrganization()` is true. A fixed query on `CurrencyType` doesn't compile in single-currency orgs such as the dev org. **This is new work: nothing stamps a currency code today** (review S4). | One currency per form. Showing each record's own currency on Forms in multi-currency orgs is out of scope (§16). |
| C8 | **Percent works like Salesforce.** Formulas use decimals (0.1 means 10%), and a percent question or field reads as its decimal. The saved number is the percent itself (10), which is how Salesforce stores a Percent field, so mapping to a Percent field needs no conversion. | Salesforce does exactly this. |
| C9 | **Blank answers: "Count as zero" (the default) or "Leave blank".** This is Salesforce's Blank Field Handling setting, passed to `FormulaEval`'s `treatNumericNullAsZero`. It applies to number answers only. | It's Salesforce's own setting. The default is my choice: a total fills in while people are still answering, instead of staying empty until every box has a number. (Which option Salesforce selects by default is unverified.) |
| C10 | **A Checkbox result is never blank.** Blank becomes unchecked (false). | A Salesforce checkbox formula shows unchecked for blank. |
| C11 | **An error doesn't block submitting.** The respondent sees "—", the Studio preview shows why, and the answer is saved with no value plus an error mark (§10.3). | Salesforce saves a record whose formula shows `#Error!`. One bad sum should never cost a respondent their submission. |
| C12 | **No calculated answers inside Repeating Groups, and formulas can't read questions inside one.** | Which entry would the formula read? Same rule as show/hide rules (FORM_SPEC_SCHEMA §7). Freeform and Surveys have no Repeating Groups. |
| C13 | **Limits:** 50 calculated answers per form. Each formula can read up to 50 number, 50 text, 50 yes/no and 50 date answers. Formulas can be up to 3,900 characters, counted on the server's version (§10.2). | 3,900 is `FormulaEval`'s limit. The other limits set how many fixed slots the server needs (§10.2). In a managed package, slots can be added later but never removed, so start small. |
| C14 | **These can't be read by a formula in v1:** Date/Time, Address, File, Signature, Matrix, Ranking, and anything inside a Repeating Group. | Date/Time brings back the time zone problems R8 avoided. The rest aren't one value. |

## 4. Spec shape

A new element type, `formula`, with no binding on any form type:

```jsonc
{
  "id": "el_q7c2m9xa",
  "type": "formula",
  "binding": null,
  "label": "Order total",
  "help": null,
  "formulaName": "Order_Total",   // §6; also on every other question of a Freeform/Survey
  "width": 1,
  "visibility": null,             // show/hide rule; not allowed while showOnForm is false
  "config": {
    "resultType": "currency",     // checkbox | currency | date | number | percent | text
    "decimals": 2,                // 0–4; number, currency and percent only (storage keeps 4)
    "blanks": "zero",             // "zero" | "blank"; C9
    "formula": "{!el_m4t8s6vb} * CASE({!el_p2x8k1qd}, \"VIP\", 250, 0)",   // C2
    "showOnForm": true            // R9
  },
  "analytics": { "role": "score", "scaleMin": 0, "scaleMax": 500 },  // Surveys only, §10.4
  "render": {                     // COMPILED AT PUBLISH and sent to browsers
    "formula": "el_m4t8s6vb * CASE(el_p2x8k1qd, \"VIP\", 250, 0)",
    "reads": { "el_m4t8s6vb": "number", "el_p2x8k1qd": "picklist" },
    "currencyCode": "USD"
  },
  "compiled": {                   // COMPILED BY APEX AT PUBLISH, server only; removed when served (§11)
    "formula": "n1 * CASE(t1, \"VIP\", 250, 0)",
    "slots": { "n1": "el_m4t8s6vb", "t1": "el_p2x8k1qd" },
    "returnType": "DECIMAL",
    "valueSlots": [],             // slots read by VALUE(), checked before the formula runs (§7.4)
    "order": 3                    // position in the calculation order (§9.1)
  }
}
```

- `{!el_…}` marks a reference to a question. It never appears inside a quoted string. The Studio
  turns names into ids when saving, ignoring anything in quotes, and turns them back when showing
  the formula.
- `formulaName` is part of the spec, not a display label, so it is never translated.
- No `required`, `validation`, `placeholder`, `defaultValue`, `readOnly` or `inputStyle`: a
  calculated answer is read-only by nature.
- Once built, FORM_SPEC_SCHEMA §4 gets the new `type` row and the `formulaName` key.

## 5. Result types

| Result | `FormulaEval` return type | Shown as | Saved in (Freeform/Surveys) | `Answer_Type__c` (Freeform only) | Mappable to |
| --- | --- | --- | --- | --- | --- |
| Checkbox | BOOLEAN | Yes / No (`Final_Run_Yes`/`No`) | `Boolean_Value__c` | Boolean | Checkbox |
| Currency | DECIMAL | the corporate currency (C7), `decimals` places | `Numeric_Value__c` | Number | Number, Currency, Percent |
| Date | DATE | respondent's locale | `Date_Value__c` | Date | Date |
| Number | DECIMAL | `decimals` places, locale grouping | `Numeric_Value__c` | Number | Number, Currency, Percent |
| Percent | DECIMAL | value × 100 with `%` | `Numeric_Value__c` (C8: 10 means 10%) | Number | Number, Currency, Percent |
| Text | STRING | plain text, never HTML | `Text_Value__c` | Text | Text, Text Area |

Two places need a `formula` branch keyed on `resultType`:

- **Freeform:** `FinalSubmitService.answerTypeOf`. From there the existing mapping table
  `FinalMappingRules.COMPATIBLE` already gives the mapping column, so the table needs no change.
- **Surveys:** `valueKind` / `writeUntypedValue` in the same class. `Form_Response_Answer__c` has no
  `Answer_Type__c`, and the Survey path picks the value field from the element, so without this
  branch a Date result would be saved as text (review S3).

**Rounding order:** Percent multiplies by 100 first, then rounds. Decimal places are capped at 4
because `Numeric_Value__c` keeps 4.

**Out-of-range results become errors** (C11), in both engines:

- **Numbers:** 14 digits before the decimal point at most, because `Numeric_Value__c` is (18,4).
- **Dates:** 1 Jan 1700 to 31 Dec 4000, the range Salesforce allows.
- **Text:** silently cut to **1,300 characters**. Salesforce cuts text formula results there
  (measured: `LPAD(Name, 5000, "x")` and a 5,001-character join both return exactly 1,300), so the
  browser cuts at 1,300 too.

## 6. Names

- **Freeform and Surveys:** every question gets a `formulaName`.
  - When the question is created, the name is made from its label: "Ticket type" becomes
    `Ticket_Type`.
  - It can be edited in the inspector, under the label, as "Name in formulas".
  - Rules: letters, digits and underscores; starts with a letter; no double underscore; doesn't
    end with an underscore; at most 40 characters.
  - It must be unique in the form, ignoring upper/lower case, and can't be a function name,
    `TRUE`, `FALSE` or `NULL`.
- **Forms:** a field question's name is its **field API name** (`Amount`, `Ticket_Type__c`). A
  calculated block has a `formulaName`, which can't match a field on the object. Formulas can read
  only fields that are questions on this form. Reading any other field is refused in plain words:
  "Add Phone to the form first. It can be hidden."
- Renaming a question changes nothing that is stored (C2). Formulas show the new name the next
  time they are opened.
- Deleting a question that a formula reads: the delete happens at once (the Studio's one-click
  delete with Undo), then a warning above the outline names the formulas it broke, with Undo and
  Dismiss (built 2026-12-14; see §20). Those formulas fail Check syntax and block Publish until
  fixed.
- **Copy form, Export, Import and the package service give every element a fresh id**
  (`FinalSpecTransferService.prepareClone`, `freshIdByOld`). They also accept only element types
  on an allow-list (`FinalSpecTransferValidator.ELEMENT_TYPES`), which today would refuse any form
  with a calculated answer as "Unsupported element type" (review B1). So that path:
  - adds `formula` to the allow-list
  - rewrites every `{!el_…}` in `config.formula` through `freshIdByOld`, exactly as it remaps rule
    sources
  - drops `render` and `compiled`, which publish rebuilds
- The live Studio has no copy for a single element or section. If one is added later, it must
  remap formulas the same way and give a copied question a fresh name (`Name_2`).

## 7. The formula language

### 7.1 Operators

`+ - * / ( )`, `&` (join text), `= == != <>`, `< <= > >=`, `&& || !`, and unary minus
(`-Amount`; it binds tighter than everything, so `-Qty^2` would be 4 in Salesforce, but `^` is
out). **`/* comments */` are allowed.** `FormulaEval` accepts them (gate 0 #5, measured), but
formulon reports a syntax error. So the compiler removes comments outside quoted text before
either engine sees them, while the stored formula keeps them. `"a /* b */"` stays text.

**Backslashes in quoted text** work as `FormulaEval` reads them (measured in build step 1, and
not what the Salesforce docs list): `\\` gives one backslash and `\"` gives a quote. `\'`,
`\n`, `\r` and `\t` stay exactly as typed, two characters each, so `LEN("a\nb")` is 4. Any
other escape (`\b`, `\f`, `\u`, `\q`) is a syntax error. The browser hands quoted text to
formulon already read this way, because formulon can't read escapes itself.

### 7.2 Allowed functions

| Category | Functions |
| --- | --- |
| Logical | `AND`, `OR`, `NOT`, `IF`, `CASE`, `ISBLANK`, `ISNULL`, `BLANKVALUE`, `NULLVALUE`, `ISNUMBER`, `ISPICKVAL`, `INCLUDES` |
| Math | `ABS`, `CEILING`, `FLOOR`, `MCEILING`, `MFLOOR`, `MAX`, `MIN`, `MOD`, `ROUND` |
| Text | `BEGINS`, `CONTAINS`, `FIND`, `LEFT`, `RIGHT`, `MID`, `LEN`, `LOWER`, `UPPER`, `TRIM`, `LPAD`, `RPAD`, `SUBSTITUTE`, `TEXT`, `REGEX` (limited, §7.4), `VALUE` (limited, §7.4) |
| Date | `TODAY`, `DATE` (limited, §7.4), `DATEVALUE`, `DAY`, `MONTH`, `YEAR`, `WEEKDAY`, `ADDMONTHS` |

Each allowed function must have cases in the shared test file (§14), including blank, negative,
huge and 2,147,483,648 (2^31) arguments. **A function that crashes `FormulaEval` on any input in
gate 0 either gets a server guard (§7.4) or leaves this list.**

### 7.3 Refused functions (the Studio says why, in plain words)

| Refused | Reason given in the Studio |
| --- | --- |
| `SQRT`, `LN`, `LOG`, `EXP`, `^` | "Can stop the submission for some numbers (for example SQRT of a negative). Use `Qty * Qty` for squares." (R7) |
| `NOW`, `DATETIMEVALUE`, `TIMEVALUE`, `TIMENOW`, `HOUR`, `MINUTE`, `SECOND`, `MILLISECOND` | "Times aren't supported yet." (R8) |
| `HYPERLINK`, `IMAGE`, `BR` | "Forms show formula results as plain text." |
| `CURRENCYRATE`, `GEOLOCATION`, `DISTANCE`, `GETSESSIONID`, `CASESAFEID` and any other name | "`NAME` isn't available in form formulas." |

### 7.4 Server guards (each one measured on the dev org)

`FormulaEval` has crashes that `try/catch` can't stop. They end the whole submit with
`System.UnexpectedException` (DEFERRED #78; memory: reference-formulaeval-crashes). The rules
below make sure the server never hands it an input that crashes. The browser follows the same
rules, so both show the same result.

| Crash measured | Guard |
| --- | --- |
| `SQRT(-1)`, `LN(0)`, `LOG(-1)`, `2^0.5`, `10^400` | The functions are refused (§7.3). |
| `VALUE("abc")`, `VALUE(" 12")`, `VALUE("1,000")` | `VALUE` only directly on one question: `VALUE(Rating)`, or `VALUE(TEXT(Choice))` for a single choice. Before the formula runs, the server tests that answer with the `ISNUMBER` pattern and checks that, once read as a number, its absolute value is below 10^14. If it fails, the result is an error and `FormulaEval` is never called. |
| `DATE(2027, 2, 30)`, `DATE(2027, 13, 1)` | `DATE` takes three **typed-in** numbers that make a real date. The Studio checks this on save and the server checks it on publish (R7). |
| `LEFT/RIGHT/MID(Name, 2147483648)`: positions wrap at 2^31 (2,147,483,648 crashes; 4,294,967,296 gives ""). **Also, from gate 0:** a blank coming out of `MAX`/`MIN` into a whole-number argument crashes `LEFT`, `MID`, `LPAD` and `ADDMONTHS`, and `FIND` crashes on a blank start even directly. | In the server's version, every call with a whole-number argument is wrapped. That covers the count or position of `LEFT`, `RIGHT`, `MID`, `LPAD`, `RPAD` and `FIND`, the months of `ADDMONTHS`, and the digits of `ROUND` (build step 1: `ROUND(x, 2147483648)` wraps to 0, while ±1,000,000 digits answer at once). The wrapped form is `IF(ISBLANK(x), <blank>, f(…, MAX(-1000000, MIN(1000000, x)), …))`, where `<blank>` is `""` for text and `NULL` for numbers and dates; several such arguments use `OR(ISBLANK(a), ISBLANK(b))`. `IF` skips the call when an argument is blank, so a blank argument gives a blank result, which is what Salesforce returns for `LEFT(t, blank)`. Any value up to a million behaves exactly as before. Measured: blank gives blank, 2 gives "ab", and `FIND` with a blank start gives blank. The browser follows the same rule, `FIND` included. The wrapping repeats `x`, so deeply nested positions can push a formula past 3,900 characters; Check syntax then says so. |
| **Deep nesting:** 600 nested brackets crash (gate 0; 400 brackets and 300 nested calls are fine). | Formulas may nest at most **100 levels**, counting brackets and function calls on the compiled version. This is checked on the text before `build()` is ever called, both in Check syntax and at publish. |
| **Any huge input:** a number answer of `1e400` crashes even `Amount * 2` and `TEXT(Amount)` (review B2, confirmed; `1e100` and `1e-400` are fine) | **Every input is checked before any slot is filled.** Number answers must be plain numbers (the `ISNUMBER` pattern), and once read as a number their absolute value must be below 10^14. Counting digits is not enough: `1e400` passes the pattern, and sent as a JSON number it reads in as a Decimal of precision 1 (second review). `FinalAnswerValidator` also refuses any number answer of 10^14 or more with a field message. `Numeric_Value__c` (18,4) can't hold such a number, and the failed save would roll back the whole submit; this fixes plain Number questions today too. Dates must fall between 1700 and 4000. Yes/no must be true or false. Text is capped at 32,768 characters. An input that fails makes every formula reading it an error, and `FormulaEval` is never called with it. The browser applies the same checks. |
| **`REGEX` patterns:** a bad typed-in pattern, `REGEX(Name, "(")`, crashes inside `build()`. A pattern taken from an answer crashes during the calculation (review B3, both confirmed). | The second argument of `REGEX` must be **typed-in text** (the same rule as `DATE`). The pattern is first **un-escaped** the way the formula reads it, since formula text `"\\"` is one backslash. Apex then tests it with `Pattern.compile` inside `try/catch`, before `build()` is ever called, both in Check syntax and at publish. Compiling the raw text isn't enough: `REGEX(Name, "\\")` crashes `build()`, yet Apex compiles the two-character raw text happily (second review). That check is measured: `(` and `[a-` throw a catchable `StringException`. Backtracking isn't the danger: `(a+)+$` on 26 a's took 2 ms. |
| Divide by zero (catchable: `FormulaEvaluationException`) | Caught; the result is an error. |
| Bad `DATEVALUE` text (catchable: `HandledException`) | Caught; the result is an error. |

Not crashes (measured, so no guard needed): very large decimals (`(10^14)^5`), `MOD(10^14, 0.0001)`,
`TEXT(10^14)`, `LPAD` to 10 million (cut to 1,300), negative positions (blank), and
`ADDMONTHS`/date + days far into the future (§5 turns these into errors). The gate 0 sweep adds
more:
- `ROUND` to ±2^31 digits
- a 401-digit typed-in number
- `SUBSTITUTE` and `&` on 32,768-character text (cut to 1,300)
- 300 nested `IF`s and 700 additions
- dates 1700 to 4000 through every date function
- `DATEVALUE` of bad text: a catchable `HandledException`
- a runaway `REGEX` such as `(a+)+$` on 32,767 a's: a **catchable** "Regular expression runtime
  exceeded"

An earlier probe that seemed to crash on big numbers had set its test values as Apex `Long`, not
`Decimal`. Real answers are always `Decimal`, but even a `Decimal` crashes at `1e400`, which is why
every input is checked first.

## 8. Blank answers and errors

These are Salesforce's rules, measured on the dev org, and the patched formulon matches them on
247 of 257 cases (DEFERRED #78):

- A blank **number or date** makes the result blank, even in comparisons and `MAX(1, blank, 3)`.
  With "Count as zero" (C9), a blank number becomes 0 first.
- Blank **text** counts as "". `LEN` gives 0 and `CONTAINS(x, blank)` is true, but
  `UPPER(blank)`, `LEFT(blank, 2)` and `TEXT(blank)` stay blank.
- A blank **yes/no** counts as false inside `IF`, `AND` and `OR`, but `NOT(blank)` is blank.
- `IF`, `AND` and `OR` skip the arguments they don't need. `CASE` and `BLANKVALUE` work out all of
  their arguments.
- **What shows:** a blank result shows "—". An error also shows "—" to respondents, with the
  screen-reader text "Can't be calculated" (new label `Final_Run_CalcError`). The Studio preview
  adds the reason under it ("Division by zero", "VALUE needs a number"). Answer readers show
  `#Error!`.

## 9. Runtime (the browser)

### 9.1 Working it out

- At load, the viewer builds one **dependency order**: a calculated answer comes after everything
  it reads. Publish has already refused loops (§11), so the order always exists.
- When any answer changes, the calculated answers that depend on it are worked out again in that
  order, about 150 ms after typing pauses. They also run once on load, including on record-page
  edit (Forms).
- **Next and Submit finish any waiting recalculation first** (review S10). Rules can read
  calculated answers (R3), so a page must never be checked against an out-of-date value.
- Calculated values live in their **own map**, never in `this.answers` (review S5). Autofill, link
  prefill and the Forms payload therefore never see them.
- `TODAY()` uses the server's time zone, which comes with the spec envelope (C4).
- Values fed to formulon:
  - number questions as decimals, percent questions divided by 100 (C8)
  - choices as picklist or multi-select picklist values (C1)
  - yes/no as true/false
  - dates as dates
  - Forms lookups as the record id (text)
  - a question hidden by a rule as blank (C5)
  - another calculated answer as its unrounded result (C6). If that answer is in error, the
    formula reading it is in error too, as `#Error!` carries on in Salesforce (build step 1).
- Each result is checked against §5's ranges, rounded to `decimals` (half away from zero, like
  Salesforce), and formatted for display.

### 9.2 On the page

- **Shown** (`showOnForm` true): it looks like the theme's read-only field (label, help, value). No
  new visual pattern; build it to DESIGN_SYSTEM.md. The value sits in an `aria-live="polite"`
  region and is announced once per typing pause, not on every keystroke.
- **Not shown** (`showOnForm` false): it is never on the page, never gets a screen in "one
  question per screen", and is never counted in progress. In the Studio canvas it carries a "Not
  shown on the form" tag.
- **One question per screen** (Surveys): a shown calculated answer gets its own screen, like a
  short summary ("Your total: $500"), unless its section is set to Keep together.
- It's never in validation, the "Fix N fields" list, Autofill targets or link prefill (`q-` tags
  ignore it). Save & Resume doesn't exist yet (DEFERRED #2). When it does, drafts keep the inputs
  only, and calculated values are worked out again on resume.
- **Show/hide rules reading a calculated answer** see it as its result type: number for Number,
  Currency and Percent (as the percent itself, 10 for 10%), text, yes/no or date. They see the
  rounded, shown value, so "Total equals 10" matches what the respondent sees. A calculated answer
  in error reads as blank.

### 9.3 What is sent

- **Forms:** nothing. The value is display only (R2), and the payload never carries it.
- **Freeform and Surveys:** the payload carries the calculated-values map under a new top-level
  key, `calculated`, next to `answers`: `"calculated": { "el_q7c2m9xa": 500 }`. FORM_SPEC_SCHEMA
  §8 gets the key once it's built. An element id in that map tells the server **the question was
  in play**; the server ignores the value itself (C3).
  - **A helper is never hidden by any rule.** It has no rule of its own, and rules on its section or
    page don't hide it either (review S6). It is always worked out and always sent. Its inputs
    follow C5, so a question hidden by a rule still reads as blank.
  - `_hiddenAnswerKeys` (#269) works out hidden answers as "every element minus those the rules
    show", so it must leave helpers out. Otherwise every helper would be dropped.

## 10. Server (Freeform and Surveys)

### 10.1 Order inside submit

1. Validate answers (`FinalAnswerValidator`, unchanged).
2. **Work out calculated answers.** Take every `formula` element in the published snapshot whose
   id is a key in the payload's `calculated` map (§9.3). Go in `compiled.order`. For each one, fill the slots, run the guards (§7.4),
   call `FormulaEval`, check the range (§5), round, and keep the unrounded value for formulas that
   read it later.
3. Save answer rows, with calculated rows saved like any other.
4. Mapping steps run afterwards in the queued job (`FinalMappingJob`), as today. They read
   calculated rows like any answer rows.

### 10.2 The slots class (how answers reach `FormulaEval` safely)

- A `global` Apex class `FinalFormulaSlots` with fixed members: `n1…n50` (Decimal), `t1…t50`
  (String), `b1…b50` (Boolean) and `d1…d50` (Date).
- At publish, each formula is compiled to slot names (`compiled.formula`).
- At submit, the server fills a fresh instance from the answers and calls
  `Formula.builder().withType(FinalFormulaSlots.class)…build().evaluate(slots)`.
- **Answers are never pasted into formula text**, so a respondent can't inject formula code, and
  long answers can't push a formula past 3,900 characters.
- Choice answers go into text slots: their value, and multi-select values joined with `;`. To keep
  C1's picklist behaviour, the compiled formula rewrites:
  - `ISPICKVAL(x, "VIP")` becomes `(x = "VIP")`
  - `INCLUDES(x, "Lunch")` becomes `CONTAINS(";" & x & ";", ";Lunch;")`, an exact match: blank
    gives false, and "Lunchbox" no longer matches.
  - `TEXT(x)` becomes `x`. `FormulaEval` refuses `TEXT()` on text (measured: "Expected Number,
    Date, Date/Time, Picklist, received Text"; review S1).
- A multi-select whose option values contain `;` can't be read by a formula. Publish says so
  (review N8).
- Empty text goes in as `null` (`FormulaEval` treats an empty Apex string as not blank).
- Date results come back as midnight-GMT Datetimes; the server converts them with `.dateGmt()`.
- Checkbox blank becomes false (C10).
- Percent: the result × 100 is saved (C8).

### 10.3 What is saved

- One answer row per calculated answer that was sent, with `Element_Key__c`, `Label_Snapshot__c`
  and the value in its field (§5). Freeform rows also carry `Answer_Type__c`; Survey rows have no
  such field.
- **An error** is saved as a row with no value and `Value_JSON__c = {"error":"<reason>"}`. Readers
  show `#Error!`, and mapping steps treat it as blank.
- A blank result is saved the same way any blank answer is today.

### 10.4 Survey scores (R4)

A Number, Currency or Percent result can take the Score role. Its inspector asks for **Lowest**
and **Highest**, because a formula has no built-in range.

- For a Percent result, Lowest and Highest are in percent (0 to 100).
- Highest must be more than Lowest. That's a publish blocker, because `applyAnalytics` quietly
  skips the score otherwise (review N4).
- `Normalized_Score__c` then uses the same 0–100 calculation as rating questions
  (`applyAnalytics`).

Topics work as they do on any question.
Sentiment is not offered.

## 11. Studio

- **Palette:** "Calculated" goes in the Questions list on Surveys and in the Questions group on
  Freeform. On Forms it goes in the Blocks tab (it has no field).
- **Inspector:** Label · Help · Name in formulas · Result type (6) · Decimal places (0–4) · Blank
  answers (Count as zero / Leave blank; number results) · the formula, with an **Edit formula**
  button · Show on the form · Rules (only while shown) · Analytics (Surveys, number results).
- **Editor** (per the mock):
  - a formula box with names
  - Insert question: lists the form's readable questions with their kind
  - Insert operator
  - a function list by category with each function's syntax and a one-line description; only
    §7.2's functions are listed
  - **Check syntax**
- **Check syntax** has three parts, in this order:
  1. The checks from §7.3 and §7.4 run first: refused functions, the `DATE`/`VALUE`/`REGEX`
     limits, and the `REGEX` pattern tested with Apex's `Pattern.compile`.
  2. formulon, in the browser, catches types and names straight away. It also gives picklist
     errors for choice questions, as Salesforce does.
  3. Apex runs `FormulaEval`'s `build()` with the compiled formula and the right return type, and
     shows Salesforce's own message. On Forms, `build()` runs against the form's object, with
     other calculated blocks stood in by a value of their type.
  `build()` is never handed anything that step 1 hasn't passed, because a bad pattern crashes it
  (review B3).
- **Publish blockers**, each named in the publish dialog:
  - a formula that fails Check syntax
  - a refused function
  - a reference to a deleted or unreadable question
  - a loop
  - `DATE` with anything but typed-in numbers
  - `VALUE` on anything but one question
  - `REGEX` with a pattern that isn't typed in, or that doesn't compile
  - nesting deeper than 100 levels (§7.4)
  - a multi-select read by a formula whose option values contain `;`
  - a duplicate name
  - a compiled formula over 3,900 characters
  - a formula reading more than C13's limits
  - more than 50 calculated answers
  - a Score with no Lowest/Highest, or with Highest not above Lowest
- **Loops:** one graph covers formulas and show/hide rules **on questions, sections and pages**
  (R3, review S6). A formula reading another formula, or a rule reading a formula, each add an
  edge; so does a section or page rule, which links to every **shown** formula placed under it.
  Helpers are left out, because those rules never hide them (§9.3). Any cycle is
  refused. For example: Total is shown only if Total > 100, or Bonus is hidden by Total while Total
  reads Bonus.
- **Apex compiles, not the browser** (review S2). `publishSpec` (`FinalSpecController`) receives
  the whole spec from the browser and is the gate. On `formula` elements it ignores any `render` or
  `compiled` block the browser sends and rebuilds both from `config.formula`. Other elements'
  `render` is left alone. It also reruns the allowed-functions list,
  every §7.4 check and every limit.
- **`compiled` is removed in both serve paths:** `FinalGuestController.projectForGuest` (guests)
  and `FinalRuntimeController.getSpecEnvelope` (signed-in viewers). The Studio still sees it.

## 12. Security and permissions

- Only Studio users can write formulas. The Check syntax Apex method checks the same Studio
  permission as saving a form.
- Browser values are never trusted (C3). Text results are always shown as text, never as HTML.
- **Known gap (R5):** the server doesn't evaluate show/hide rules (#66). A crafted response can
  send an answer to a question that should have been hidden, so a calculated answer can include a
  combination the real form never allows. It can also leave out a calculated answer, which is then
  not saved. This is small, because a guest can already lie in any visible question and can't set
  the result itself. #66 closes it.
- **Known risk:** an input nobody has found yet that crashes `FormulaEval` would lose that one
  submission. The strict input checks (§7.4) limit what can reach it. Gate 0 tests every allowed
  function with extreme inputs, and checks for crashes inside `build()` too (§15). §7.4 grows if
  anything new turns up.
- **Apex CPU-limit errors (running out of processing time) can't be caught either.** C13's caps
  bound the work. Gate 0 measures the worst case.

## 13. Translations

- Label and help get translation keys like any question.
- Formula text and the Text results it produces (for example "Pass") are not translated in v1.
- Numbers, currency, percent and dates are formatted in the respondent's locale. Saved values
  don't depend on locale.
- New runtime label: `Final_Run_CalcError` ("Can't be calculated").

## 14. Acceptance tests

1. **One shared case file**, run two ways: in jest against the packaged formulon, and in an Apex
   test (written from the same file by a generator) against `FormulaEval`. Both must agree on
   every case except the listed 16-digit ones. It holds:
   - the 257 cases from 2026-12-13
   - §7.4's guards and input checks
   - the 1,300 cut
   - §5's ranges
   - picklist behaviour, including the `TEXT(choice)` rewrite (C1)
   - both blank settings (C9)
   - percent (C8)
   - `REGEX` cases, because formulon uses JavaScript's regex rules and Salesforce uses Java's
     (review N6); any pattern feature where they differ is refused by Check syntax
   - every allowed function with extreme arguments
2. **Studio:**
   - each §7.3 function is refused with its message
   - `DATE(Year, 1, 1)`, `VALUE(LEFT(Code, 2))` and `REGEX(Name, Pattern_Question)` are refused
   - `REGEX(Name, "(")` and `REGEX(Name, "\\")` get a plain message, not a system error
   - a rename keeps the formula working
   - a delete lists the formulas it breaks
   - a loop through a question, section or page rule is refused at save and at publish
   - a forged `compiled` block sent to `publishSpec` is ignored
3. **Server:**
   - a submit with a forged calculated value saves the server's value
   - `VALUE("abc")` saves an error row, and the submit succeeds
   - a `1e400` number answer, sent as text or as a JSON number, is refused with a field message,
     and nothing crashes
   - `LEFT(Name, 3000000000)` doesn't crash
   - a question hidden by a rule is read as blank, and a calculated answer hidden by a rule is not
     saved
   - a helper is saved, even when its section is hidden
   - `TODAY()` saves the server's date, and the browser showed the same date
   - a Survey Date result lands in `Date_Value__c`
4. **Copy and transfer:** Copy form, Export, then Import of a form with calculated answers works,
   and every formula reads the copy's fresh ids.
5. **Mapping:** Currency result to a Currency field, Percent to a Percent field (10 means 10%),
   Date to Date, Checkbox to Checkbox, Text to Text. An error row writes nothing.
6. **Survey:** Score with Lowest 0 / Highest 500 and a result of 250 saves `Normalized_Score__c`
   50.
7. **Runtime:**
   - the value updates as answers change
   - Next straight after typing uses the new value
   - "one question per screen" has no empty screen for a helper
   - a Forms payload carries no calculated value
   - Autofill and link prefill never touch calculated values
8. **Guest:** a guest submit on the public site saves a calculated answer (that is gate 0, made
   permanent).
9. **Deployed and verified on the Studio host** (`/apex/FinalStudio`) and on the guest site, with
   before/after pictures.

## 15. Build gate 0: prove these before building

These are throwaway proofs on the dev org. If one fails, the build stops and the owner gets a
choice.

**Results, 2026-12-13.** Every throwaway piece was deleted afterwards.

| # | Result |
| --- | --- |
| 1 | **Pass.** A throwaway Apex REST endpoint on `TestSite`, called logged out as the real Guest user (time zone GMT): a global slots class gave `750`, "Yes VIP", Jan 31 + 1 month = Feb 28, and a catchable divide-by-zero, in 4 ms. `TODAY()` returned 14 Dec while it was 13 Dec in Chicago, which confirms C4's time zone rule. |
| 2 | **Waits for packaging (R12).** No Dev Hub is connected and no namespace is registered. The owner ruled on 2026-12-14 not to package yet. Prove it as the first step of packaging, and use the named fallback if it fails. |
| 3 | **Pass.** 50 formulas of 3,877 to 3,886 characters (numbers, text, and a 273-option `CASE`) were built and evaluated in **97 ms** of processing time, against a 10,000 ms limit. |
| 4 | **Pass (build step 1, 2026-12-14).** A throwaway page ran all 526 shared cases through the deployed `c/finalFormulaEngine` on each host: Lightning Experience 526/526 in 68 ms; the Studio host (Visualforce + Lightning Out) 526/526 in 125 ms; the guest site, logged out, 526/526 in 94 ms. No console errors. The throwaway page, Visualforce page, Lightning Out app and site page were deleted and the site republished. |
| 5 | **Pass, with two spec changes.** formulon refuses exactly what `FormulaEval` refuses on a picklist, including `ISBLANK`, so C1 is corrected. Salesforce accepts `/* comments */` but formulon doesn't, so the compiler strips them (§7.1). "Count as zero" works on the slots class. |
| 6 | **561 cases: 521 fine, 24 catchable errors, 16 crashes.** 15 crashes were a blank through `MAX`/`MIN` into a position argument, and 1 was 1,900 nested brackets. Both are now guarded (§7.4), with the guard measured. |

1. `FormulaEval` runs inside a **guest** submit on the public site.
2. **Namespace, now rather than at packaging** (review S8). The Apex docs say a formula is built
   and evaluated in the context of the current namespace, and that fields must be fully qualified.
   `sfdx-project.json` has no namespace yet. In a scratch org with the package namespace, prove:
   - `withType(FinalFormulaSlots.class)` works
   - Forms Check syntax can `build()` against a customer's own object and fields
   If no namespaced org can be had, stop and tell the owner.

   **Named fallback:** a package custom object holding `n1__c…` fields, used only in memory and
   never saved.
3. **Time:** 50 formulas of 3,900 characters, each `build()` + `evaluate()`, inside one submit,
   with the CPU time (processor time) measured.
4. The patched formulon **ES-module build** loads in Lightning (LEX and the Studio host) and on the
   guest site.
5. formulon's picklist checks match Salesforce (`=` on a picklist refused, `ISPICKVAL` required),
   and so does `/* comments */` support.
6. **Crash sweep** (review S9) on `FormulaEval`:
   - every §7.2 function with blank, negative, huge, 2^31 and `1e400`-sized arguments
   - formulas that crash inside `build()` itself
   - text blow-up: `SUBSTITUTE` and `LPAD` over 32,768-character inputs

   Anything new that crashes gets a guard, or the function leaves the list.

**Build step 1 (engine), 2026-12-14:**
- 526 shared cases run through both engines: the browser engine in jest, and `FinalFormulaService` with `FormulaEval` on the dev org. 431 run on both: 430 give the same answer (313 values, 40 errors, 77 blanks), and 1 is the known 16-digit case (`TEXT(1 / 3)`). The other 95 are refused by the server's Check syntax, so they never reach a respondent; the browser refuses or errors on 17 of them on its own.
- formulon fixes, each matched to a measured Salesforce answer:
  - `REGEX` must match the whole text, as Java does (`"abc|x"` no longer matches "abcz"), and a blank text is matched as "" (`REGEX(blank, "a*")` is true).
  - `DATEVALUE` reads only `yyyy-m-d` and refuses impossible dates; it used to roll 30 Feb over to 2 March.
  - Quoted text follows the backslash rule in §7.1.
- formulon's `FIND` counted from the start position, not from the start of the text, and read a start of 0 or less as "not found". It is now patched to match Salesforce: `FIND("b", "abcabc", 3)` = 5 and `FIND("b", "abcabc", 0)` = 2.
- The browser clamps whole-number arguments to ±1,000,000, exactly as the server's guard does.
- The number pattern for `VALUE` (`+5`, `.5`, `5.`, `1e3`, `-.5`) was checked against Salesforce's own `VALUE` and `ISNUMBER`. All agree and none crash.

## 16. Out of scope (v1)

- Date/Time and Time results, and reading Date/Time questions (R8)
- answers inside text (R10, its own item)
- points on choices (R6)
- saving on Forms (R2)
- calculated answers in Repeating Groups and totals over rows (C12)
- translating Text results
- reading fields of related records (`Account.Name`) on Forms
- each record's own currency in multi-currency orgs (C7)
- page branching (owner: not wanted)
- the refused functions (§7.3)

## 17. Build shape

Each step is its own branch and PR (squash-merged), deployed with exact `--metadata`, and verified
on the Studio host.

1. **Engine:**
   - formulon (patched) and decimal.js as two LWC modules, with their MIT notices
   - the shared case file and the jest test
   - `FinalFormulaSlots`, `FinalFormulaService` (compile, input checks, guards, run) and the
     generated Apex test
   - `formula` added to the transfer allow-list, with the id remap (§6)
2. **Studio:** element type, palette, names, inspector, editor (per the mock), Check syntax,
   publish checks and loop check.
3. **Runtime:** dependency order, live values, display, helpers, one question per screen, payload
   and the #269 fix.
4. **Server:** submit calculation, saving (both the typed and untyped paths), error rows, mapping,
   Survey score, the currency stamp (C7) and the time zone in the spec envelope (C4).
5. **Forms:** display-only path, field names, Check syntax against the object.
6. **Docs:** FORM_SPEC_SCHEMA, the DEFERRED row closed, and the owner's click-by-click test sheet.

## 18. Glossary

- **`FormulaEval`**: Salesforce's built-in Apex tool for running a formula on the server.
- **formulon**: an open-source JavaScript copy of the Salesforce formula language. We ship a copy
  patched to match Salesforce's blank rules.
- **Slot**: a fixed, numbered place (`n1`, `t1`…) that the server puts an answer in so the formula
  can read it, without pasting the answer into the formula text.
- **Helper**: a calculated answer with "Show on the form" off.
- **Dependency order**: work out each calculated answer after everything it reads.
- **Compiled**: rewritten at publish into the form the browser or the server runs.

## 19. Review log

**2026-12-13, independent agent review. Verdict: not ready.** I re-ran the blockers' probes and the
key code claims myself before changing anything. Every one reproduced.

| Finding | Fixed in |
| --- | --- |
| B1: Copy form, Export and Import give fresh ids and refuse unknown element types | §6, §14.4, §17 |
| B2: a `1e400` number answer crashes `FormulaEval` | §7.4 (strict input checks), §14.3 |
| B3: a bad `REGEX` pattern crashes `build()`, and a pattern from an answer crashes the calculation | §7.4, §11, §14.2 |
| S1: `TEXT()` refuses a text slot | §10.2 rewrite |
| S2: the browser sends the spec to publish | §11: Apex compiles and rechecks |
| S3: Survey rows are untyped | §5, §10.3 |
| S4: nothing stamps a currency code | C7, §17 |
| S5: drafts don't exist; calculated values need their own map | §9.1, §9.2 |
| S6: helpers inside hidden sections or pages; section and page rules in the loop check | §9.3, §11 |
| S7: `TODAY()` time zone gap is up to 13 hours | C4 |
| S8: the namespace must be proven now | §15.2 |
| S9: crash sweep must include `build()`, `1e400` inputs and text blow-up | §15.6, §7.4 (32,768 cap) |
| S10: finish recalculating before Next and Submit | §9.1 |
| N1 to N10: wrong copy claim, mapping is a queued job, rounding order, score units, what rules see, regex flavour, where `compiled` is stripped, `;` in options, C9 default unverified, C6 evidence | §6, §10.1, §5, §10.4, §9.2, §14.1, §11, §10.2, C9, C6 |

**2026-12-13, second review of the fixes. Verdict: ready after small fixes, no blockers.**

| Finding | Fixed in |
| --- | --- |
| `1e400` passes a digit-count check (a JSON `1e400` is a Decimal of precision 1) | §7.4: check the absolute value, below 10^14 |
| A `1e400` answer can't save into `Numeric_Value__c` (18,4), so the submit rolls back | §7.4: `FinalAnswerValidator` refuses it; §14.3 reworded |
| `REGEX(Name, "\\")` crashes `build()` while Apex compiles the raw text | §7.4: un-escape first; §14.2 |
| A fixed `CurrencyType` query doesn't compile in single-currency orgs | C7: query built at run time |
| Nits: `Name_2` copy claim, `render` kept on other elements, payload key named `calculated`, loop edges skip helpers, an error reads as blank in rules | §6, §11, §9.3, §10.1, §9.2 |

## 20. As built (2026-12-14)

| Step | PR | What landed |
| --- | --- | --- |
| 1 Engine | 548 | formulon (patched) + decimal.js modules, 526 shared cases on jest and Apex, `FinalFormulaSlots`, `FinalFormulaService`, copy/import id remap |
| 2 Studio + 3 Runtime | 549 | the element, palette, inspector, Edit formula dialog (per the mock), Check syntax, publish checks, loop check; live values, helpers, payload `calculated`, the #269 fix; `c/finalFormulaRuntime` shared by the viewer and Try it |
| 4 Server | 550 | submit works every calculated answer out with `FormulaEval` from the published formula; error rows (`Value_JSON__c = {"error": reason}`); typed rows; mapping reads an error as blank; the submission reader shows the formatted value |
| 5 Forms | 551 | Calculated is a Blocks item on Forms (inside a section only); field questions are read by their field API name; "Add Quantity to the form first. It can be hidden."; a calculated answer can't take a field's name |
| 6 Docs | this PR | FORM_SPEC_SCHEMA §4 and §8, DEFERRED #78 closed, the test sheet [qa/CALCULATED_ANSWERS_TEST_SHEET_2026-12-14.md](../qa/CALCULATED_ANSWERS_TEST_SHEET_2026-12-14.md) |

**Different from this spec (both on purpose):**

- **§6, deleting a question a formula reads:** no confirmation before the delete. The Studio's
  delete is one click with Undo everywhere (DESIGN_SYSTEM §5.0), so the warning comes after the
  delete, names the broken formulas, and offers Undo.
- **§11, Check syntax on Forms:** it checks with the slots, as on Surveys and Freeform, not by
  `build()` against the form's object. A Form's formula can only read the fields that are
  questions on the form, and each one gets a slot of its field's kind, so the type rules come out
  the same without a second compile path. A name that is a field of the object but not on the
  form is caught before the server is asked ("Add Quantity to the form first. It can be hidden.").

**Checked on the dev org:**

- Studio host: preview values, Try it following one calculated answer back to its questions,
  operator wording in errors, the removal warning with focus on Undo/Dismiss, the Forms palette,
  names and messages, and Publish of a Form with a calculated answer (no warnings).
- Lightning tab: Freeform submit FS-00003870 saved Ticket price 120 and Your total 396, worked out
  by the server; a Form submit saved the Opportunity (Amount 1000, Probability 25, nothing for the
  calculated answer), and the form showed $250.00, the same as Salesforce's own Expected Revenue.
- Guest site (logged out, after a site publish): 2 × VIP showed $264.00; FS-00004016, saved by the
  site guest user, holds Ticket price 120 and Your total 264.

**Left for later:** typing a letter to jump in the function list (DEFERRED #81).
