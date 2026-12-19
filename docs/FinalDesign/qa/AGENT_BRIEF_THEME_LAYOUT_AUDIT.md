# Agent brief v2: Theme × Layout screenshot collection

> **Who this is for:** one autonomous agent working in this repo with the `sf` CLI, Playwright
> (Chromium) and Node.
> **Your job:** build long test forms through the app's own UI, then **capture, measure and file**
> how every theme × layout combination renders them. That's all.
> **Not your job:** deciding what looks similar, good, bad or broken. Someone else analyzes your
> output. Your output must contain **no opinions, verdicts, rankings, findings or recommendations**.
>
> **Already ran v1 of this brief?** Do §9 (switchover) first, then continue from where it sends you.

---

## 0 · Hard rules (breaking one = stop and report)

1. **No application-code, metadata or Git changes.** Do not edit anything under `force-app/`,
   `scripts/` or `docs/` except your output folder (§6). Your scripts, fixtures and temporary files
   live only inside that folder. Read-only Git inspection is allowed. No branches, commits, PRs or
   metadata deploys. The one site publish in §2 is explicitly authorized.
2. **Org = `revclouddev` only** (`rev-5e-dev-ed.develop.my.salesforce.com`). Pass
   `--target-org revclouddev` on every org-scoped `sf` command; never rely on the default org. Use
   `sf.cmd` where PowerShell needs it.
3. **Never press Submit.** That includes the final Continue in One at a Time / Split Hero, an Enter
   key that would submit, and any auto-advance on the last question. No response records get created.
   You may type synthetic answers (§5.3) to move between pages, but never finish a form.
4. **Names.** Every grid form is named `UXA · <Type> · <LayoutCard> · <ThemeName>`, e.g.
   `UXA · Freeform · Side Nav · Dracula Dark`. Masters are named as in §3. Only modify forms this run
   created **and** recorded in `run.json` / `grid.csv`; the `UXA · ` prefix alone is not proof of
   ownership. Forms stay in the org when you finish.
5. **One signed-in browser session at a time.** A new Salesforce login logs out the previous one.
   Studio work runs in one sequential chain. Only public-site work (no login) may run in parallel.
6. **Login links are secrets.** Mint the frontdoor URL in the same command that uses it, from the
   project folder: `sf org open --url-only --json --target-org revclouddev --path "/apex/FinalStudio?c__formId=<id>"`.
   Parse from the first `{` to the last `}` (the CLI may print an update warning first). Never print,
   log or save the URL, cookies, headers or browser storage state. Catch route-handler errors without
   logging raw requests. If any output ever contains a secret, stop, redact it, and report the
   exposure without repeating it.
7. **Defaults stay defaults.** On grid forms change only **theme** and **layout**. Do not touch
   density, fonts, colors, page margin, immersive toggles or any other Design option.
8. **No judgment words in any output file.** Do not write "issue", "bug", "broken", "problem",
   "similar", "same as", "better", "worse", "ugly", "clean", "should", "recommend" or scores of any
   kind. Notes are facts only: *"Dropdown did not open after 3 attempts"*, *"Clone took 41 s"*.
   If something looks wrong, your only duty is to make sure it is captured clearly.
9. **Status line to the owner about every 5 minutes or every 10 forms**, whichever comes first, and at
   every phase boundary: done (with counts), next, blockers. Never go quiet for more than ~10 minutes;
   announce long browser runs before they start.
10. **Stop and ask** if the same Studio action fails 3 times in a row, a form type or master cannot be
    built, free disk space drops under 2 GB, or anything asks you to accept terms, change org settings
    or enter credentials.
11. **Publishing and every other state change go through the Studio UI only.** Never write
    `Form__c`, `Form_Version__c`, `ContentVersion`, `ContentDistribution` or any other record directly
    (no anonymous Apex, no `sf data` writes, no Aura calls you craft yourself). The one exception is
    the master content already written through `FinalStudioController.saveDraft`; any further master
    edit uses the Studio. In particular, never set `Is_Active__c`, `Status__c` or
    `Allowed_Adapters__c` yourself: the Studio's **Publish** button is the only way to publish,
    because it also stores the theme snapshot (`resolved.tokens`) that the app requires. If the UI
    route fails 3 times, stop and ask (rule 10); never route around it.

---

## 1 · What gets built

**Layout cards (8)**, named as the Studio's "Pick a layout" gallery shows them:

| Card                        | Slug (folders)              | Registry `layout.type`               |
| --------------------------- | --------------------------- | ------------------------------------ |
| Scroll                      | `scroll`                    | `scroll`                             |
| Stepper                     | `stepper`                   | `stepper`                            |
| Split Hero                  | `split-hero`                | `splitHero`                          |
| Split Hero · Conversational | `split-hero-conversational` | `splitHero` + `paneFlow: oneAtATime` |
| Side Nav                    | `side-nav`                  | `rail`                               |
| One at a Time               | `one-at-a-time`             | `oneAtATime`                         |
| Tabbed                      | `tabbed`                    | `tabs`                               |
| Accordion                   | `accordion`                 | `accordion`                          |

**Themes (32)** and each theme's **home layout card** (from the catalog's `layout` family):

| Home layout                | Themes (display name · key)                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scroll** (24, `classic`) | Editorial Ivory `editorialIvory` · Nordic Minimalist `nordic` · Neo-Brutalism `neoBrutalism` · Dracula Dark `dracula` · Warm Terracotta `terracotta` · Forest Moss `forest` · Steel Slate `slate` · Tokyo Midnight `tokyo` · Sandstone & Copper `sandstone` · Retro Terminal `terminal` · Lavender Mist `lavender` · Steel Side-Nav `execNav` · Tech Startup Nav `startupNav` · Sunset Dunes `sunsetDunes` · Forest Mist `forestMist` · Marble Luxury `marbleLuxury` · Carbon Matrix `carbonMatrix` · Ocean Breeze `oceanBreeze` · Cosmic Vortex `cosmicVortex` · Desert Oasis `desertOasis` · Vintage Paper `vintagePaper` · Northern Lights `auroraBorealis` · Silk Luxury `silkLuxury` · Neon Nights `neonNights` |
| **Stepper** (3, `stepped`) | Neo-Mint Stepper `mintStepper` · Amber Terminal Stepper `retroStepper` · Nordic Snow Stepper `snowStepper`                                                                                                                                                                                                                                                                                                                                             |
| **Split Hero** (5, `split`) | Marble Split-Hero `marbleSplit` · Cyber Midnight Split-Hero `cyberSplit` · Terracotta Split-Hero `claySplit` · Botanical Split-Hero `botanicalSplit` · Bioluminescent Split `auraSplit`                                                                                                                                                                                                                                                              |

Re-read `force-app/main/default/lwc/finalThemeCatalog/finalThemeCatalog.js` and
`finalLayoutRegistry/finalLayoutRegistry.js` at setup. If they no longer match these tables, **the code
wins**; record the difference in `run.json` and adjust the grid.

**The grid (256 combinations + 3 masters).** Owner ruling 2026-10-18: Tabbed and Accordion are out of
scope for Freeform (Survey and Object never use them; their home layouts are Scroll, Stepper and
Split Hero). Since the §4.4 owner ruling, only the pilots and the first
3 Grid A rows are real forms; every other combination is rendered from a master by an in-browser
swap and creates nothing in the org.

| Grid  | Form type     | Combinations                                  | Forms   |
| ----- | ------------- | --------------------------------------------- | ------- |
| **A** | Freeform      | all 32 themes × 6 layout cards (all except Tabbed and Accordion) | **192** |
| **B** | Survey        | all 32 themes × each theme's home layout only | **32**  |
| **C** | Object form   | all 32 themes × each theme's home layout only | **32**  |

Build order: pilot (§4) → Grid A **one layout card at a time** (all 32 themes on Scroll, then all 32
on Stepper, …) → Grid B → Grid C. Capture each form right after building it.

If the Studio does not offer a layout card for a form type (missing, greyed out or refused), record
`NOT_OFFERED` with a screenshot and skip that combination. Do not force it.

---

## 2 · Setup (no forms yet)

1. Create the output folder `docs/FinalDesign/qa/theme-layout-audit-<YYYY-MM-DD>/` (layout in §6). Check free disk space; expect several GB of PNGs. Stop if under 5 GB
   at the start.
2. Write `run.json`: brief version `2`, UTC start time, local run date (America/Chicago), tool versions
   (node, playwright, sf), catalog counts, initial `git status --short`, and free disk space. If Git
   is unavailable, save a file-hash manifest of the repo outside the output folder instead. Never
   change Git configuration.
3. **Response-record baseline.** The objects a response could land in are `Form_Response__c`,
   `Form_Response_Answer__c`, `Form_Submission__c`, `Form_Submission_Answer__c` and `Contact` (the
   Object master's target). Save the exact queries in `run.json`. Each query must be **scoped to this
   run's form IDs** (through the object's form or form-version relationship) and to records created
   after the start time. For `Contact`, which has no form link, use `CreatedDate >= start` and
   `CreatedById = <your user>`. Re-run them after the pilot and after every 20 forms. Any new record =
   stop and report; never delete records to make a check pass.
4. Describe `Contact` at runtime
   (`sf sobject describe --sobject Contact --target-org revclouddev --json`) and save the output as
   `contact-fields.json`. Only fields with `createable: true` may go on the Object master.
5. Publish the guest site once so the public site serves the current code:
   `sf community publish --name TestSite --target-org revclouddev` (the Network name, not `TestSite1`).
   This is pre-authorized. Then confirm an existing public form renders at
   `https://rev-5e-dev-ed.develop.my.site.com/form?formId=<id>` (no `/vforcesite`, no `/s/`). If it
   doesn't render, that is a setup blocker: stop and report.
6. Generate the image fixtures (§3.4) and the synthetic answers file (§5.3).

---

## 3 · The masters (built BY HAND in the Studio)

Build each master through the creation gallery and the Studio UI, the way a customer would. While
building, log every Studio event to `studio-log.csv`
(`time, master, step, whatHappened, durationSec, screenshot`): facts only, no severity, no suggestions.
**The log is text.** Take a log screenshot only when a step fails (for debugging); never screenshot
routine steps like publish dialogs, menus or confirmations. The only screenshots that matter are the
§5 captures of themes and layouts. Debug or test pictures go in `_debug/`, never in `shots/`.

Every master has **5 pages** with real page names and real section titles (never "Section", never
empty sections). Labels, choices and help text are copied **exactly** from the tables below, so every
clone shows identical content. Freeze each master after the pilot; if anything must change later,
bump `contentRevision` in `run.json` and recapture everything affected.

### 3.1 `UXA · Freeform · MASTER`: 40 questions + 7 blocks

| Row | Page · section                      | Palette item                       | Label (exact)                                                                                                         | Options / config                                                                            | Req | Help text                                                                                                                                                                                                                                  |
| --- | ----------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1  | 1 About you · Introduction          | Display text                       | Heading "Tell us about yourself" + one paragraph of 2 sentences                                                      |                                                                                             |     |                                                                                                                                                                                                                                            |
| F01 | 1 About you · Basics                | Short text                         | First name                                                                                                            |                                                                                             | ✔   |                                                                                                                                                                                                                                            |
| F02 | 1 · Basics                          | Short text                         | What name would you like us to use when we contact you about this application, including any preferred nickname?     |                                                                                             |     | Optional. Leave blank to use your first name.                                                                                                                                                                                              |
| F03 | 1 · Basics                          | Email                              | Work email                                                                                                            |                                                                                             | ✔   | We only use this to send your confirmation.                                                                                                                                                                                                |
| F04 | 1 · Basics                          | Phone                              | Mobile phone                                                                                                          |                                                                                             |     |                                                                                                                                                                                                                                            |
| F05 | 1 · Basics                          | Link                               | Portfolio or website                                                                                                  |                                                                                             |     |                                                                                                                                                                                                                                            |
| F06 | 1 · Experience                      | Number                             | Years of experience                                                                                                   |                                                                                             | ✔   |                                                                                                                                                                                                                                            |
| F07 | 1 · Experience                      | Number, **Display as: Slider**     | How many hours a week can you commit?                                                                                 | min 0, max 40, step 5                                                                       |     |                                                                                                                                                                                                                                            |
| F08 | 1 · Experience                      | Date                               | Earliest start date                                                                                                   |                                                                                             | ✔   |                                                                                                                                                                                                                                            |
| F09 | 1 · Experience                      | Long text                          | Short bio                                                                                                             |                                                                                             |     | Tell us where you have worked, what you enjoyed most, and what you are hoping to learn next. A few sentences is plenty; you can paste from your CV if that is easier. We read every answer ourselves, so there is no need for keywords. |
| F10 | 2 Preferences · Contact             | Dropdown                           | Preferred contact method                                                                                              | Email · Phone · Text message                                                                | ✔   |                                                                                                                                                                                                                                            |
| F11 | 2 · Contact                         | Dropdown                           | Country                                                                                                               | 25 options (§3.5 list A)                                                                    |     |                                                                                                                                                                                                                                            |
| F12 | 2 · Role                            | Single choice                      | Employment type                                                                                                       | Full-time · Part-time · Contract                                                            | ✔   |                                                                                                                                                                                                                                            |
| F13 | 2 · Role                            | Single choice                      | Which statement best describes how you like to work?                                                                  | 8 options (§3.5 list B, long labels)                                                        |     |                                                                                                                                                                                                                                            |
| F14 | 2 · Role                            | Multiple choice                    | Which days work for you?                                                                                              | Monday · Tuesday · Wednesday · Thursday                                                     | ✔   |                                                                                                                                                                                                                                            |
| F15 | 2 · Role                            | Multiple choice                    | Skills                                                                                                                | 12 options (§3.5 list C)                                                                    |     | Pick all that apply.                                                                                                                                                                                                                       |
| F16 | 2 · Eligibility                     | Yes / No                           | Do you need visa sponsorship?                                                                                         |                                                                                             | ✔   |                                                                                                                                                                                                                                            |
| F17 | 2 · Eligibility                     | **Toggle** (see note below table)  | Subscribe to occasional updates                                                                                       |                                                                                             |     |                                                                                                                                                                                                                                            |
| F18 | 2 · Eligibility                     | Record lookup                      | Who referred you?                                                                                                     | object: Contact                                                                             |     |                                                                                                                                                                                                                                            |
| F19 | 3 Ratings · Overall                 | NPS                                | How likely are you to recommend us to a friend?                                                                       | default labels                                                                              | ✔   |                                                                                                                                                                                                                                            |
| F20 | 3 · Overall                         | Rating                             | Rate the application process so far                                                                                   | 5, stars                                                                                    |     |                                                                                                                                                                                                                                            |
| F21 | 3 · Overall                         | Rating                             | Rate our careers website                                                                                              | 10, hearts (or the 2nd icon offered)                                                        |     |                                                                                                                                                                                                                                            |
| F22 | 3 · Overall                         | Opinion Scale                      | How clear was the job description?                                                                                    | 1–5                                                                                         |     |                                                                                                                                                                                                                                            |
| F23 | 3 · Overall                         | Opinion Scale                      | How well does this role match your goals?                                                                             | 1–10                                                                                        | ✔   |                                                                                                                                                                                                                                            |
| F24 | 3 · Feelings                        | Emoji Scale                        | How do you feel about starting a new role?                                                                            | default                                                                                     |     |                                                                                                                                                                                                                                            |
| F25 | 3 · Feelings                        | Likert                             | The application was easy to complete.                                                                                 | default                                                                                     |     |                                                                                                                                                                                                                                            |
| F26 | 3 · Feelings                        | Likert                             | I understood every question on this form without needing to look anything up or ask anyone for help along the way.   | default                                                                                     |     |                                                                                                                                                                                                                                            |
| F27 | 3 · Feelings                        | Image Choice (single)              | Which office would you prefer?                                                                                        | 3 images (§3.4: img-1…img-3)                                                                |     |                                                                                                                                                                                                                                            |
| B2  | 4 Priorities · Before you rank      | Callout                            | "Drag items into your preferred order. There are no wrong answers."                                                 |                                                                                             |     |                                                                                                                                                                                                                                            |
| F28 | 4 · Ranking                         | Ranking                            | Rank these benefits                                                                                                   | Salary · Flexibility · Team · Learning                                                      |     |                                                                                                                                                                                                                                            |
| F29 | 4 · Ranking                         | Ranking                            | Rank what matters most when choosing an employer                                                                      | 8 options (§3.5 list D, long labels)                                                        |     |                                                                                                                                                                                                                                            |
| F30 | 4 · Statements                      | Matrix                             | How much do you agree with the following?                                                                             | 3 rows (§3.5 list E1), default scale                                                        | ✔   |                                                                                                                                                                                                                                            |
| F31 | 4 · Statements                      | Matrix                             | Rate each part of the hiring process                                                                                  | 7 rows (§3.5 list E2, long statements), default scale                                       |     |                                                                                                                                                                                                                                            |
| F32 | 4 · Statements                      | Image Choice (**multiple**)        | Which perks interest you?                                                                                             | 6 images (§3.4: img-1…img-6)                                                                |     |                                                                                                                                                                                                                                            |
| B3  | 5 Wrap-up · Before you go           | Divider                            |                                                                                                                       |                                                                                             |     |                                                                                                                                                                                                                                            |
| B4  | 5 · Before you go                   | Image                              | fixture `banner.png`                                                                                                  |                                                                                             |     |                                                                                                                                                                                                                                            |
| F33 | 5 Wrap-up · Final details           | Long text                          | Is there anything else you would like us to know?                                                                     |                                                                                             | ✔   |                                                                                                                                                                                                                                            |
| F34 | 5 · Final details                   | Short text                         | Referral code                                                                                                         |                                                                                             |     |                                                                                                                                                                                                                                            |
| F35 | 5 · Final details                   | Date                               | Date of birth                                                                                                         |                                                                                             |     |                                                                                                                                                                                                                                            |
| F36 | 5 · Final details                   | Dropdown                           | How did you hear about us?                                                                                            | Search · Social media · Friend · Event · Other                                              |     |                                                                                                                                                                                                                                            |
| F37 | 5 · Final details                   | Single choice                      | Preferred language                                                                                                    | English · Spanish                                                                           |     |                                                                                                                                                                                                                                            |
| F38 | 5 · Final details                   | Multiple choice                    | Topics you would like to hear about                                                                                   | Events · Openings · Culture                                                                 |     |                                                                                                                                                                                                                                            |
| F39 | 5 · Final details                   | Email                              | Alternate email                                                                                                       |                                                                                             |     |                                                                                                                                                                                                                                            |
| F40 | 5 · Final details                   | Short text                         | Anything we should know about accessibility needs?                                                                    |                                                                                             |     | We use this only to set up your interview. It is never shared with the hiring team.                                                                                                                                                       |
| B5  | 5 · Final details                   | Spacer                             |                                                                                                                       |                                                                                             |     |                                                                                                                                                                                                                                            |
| B6  | 5 · Attachments                     | File Upload                        | Upload your CV                                                                                                        |                                                                                             |     |                                                                                                                                                                                                                                            |
| B7  | 5 · Attachments                     | Consent                            | Text: "I confirm the information above is accurate."                                                                  |                                                                                             | ✔   |                                                                                                                                                                                                                                            |

**F17 Toggle:** the app only draws a toggle on a **checkbox-type** question set to "Display as: Toggle"
(a Yes / No widget ignores it). Look in the Studio for a question type that can be a single checkbox
and offers Toggle. If none exists for this form type, record F17 as `NOT_AVAILABLE` and leave it out.

**Every config must be one the Studio itself can produce.** Whether you build through the UI or any
other route, a setting is valid only if you've seen it offered in the Studio's inspector for that
question type. Record the route you used in `studio-log.csv`.

**Row IDs are global and fixed:** F01–F40, S01–S08, B1–B7 and O01… exactly as the tables number
them. Never renumber per page, and never reuse an ID for a different question. The same row ID must
mean the same question in every form, because `metrics.jsonl` relies on it.

If a palette item or a "Display as" option (F07 Slider, F17 Toggle) is not offered, try the
question's inspector first (look for "Display as"). If it really isn't offered, record `NOT_AVAILABLE`
in `coverage.csv` with a screenshot, leave the row out, and keep the row ID unused. Never substitute
a different type under the same row ID.

### 3.2 `UXA · Survey · MASTER`: same rows, Survey palette only

Survey's palette offers fewer items (no Email, Phone, Link, Date, Dropdown, Single/Multiple choice,
Record lookup). Build the Survey master from the §3.1 table: **include every row whose palette item
the Survey palette offers, with identical label, config and help text**, and record each skipped row
as `NOT_AVAILABLE` in `coverage.csv`. Then add these extra rows on the pages shown, so the form stays
long:

| Row | Page · section            | Palette item  | Label (exact)                                | Config                  | Req |
| --- | ------------------------- | ------------- | -------------------------------------------- | ----------------------- | --- |
| S01 | 1 About you · Basics      | Short text    | Preferred contact method                     |                         | ✔   |
| S02 | 1 · Basics                | Short text    | Country                                      |                         |     |
| S03 | 2 Preferences · Role      | Yes / No      | Are you open to working on weekends?         | labels "Yes, happily" / "No, weekdays only" | ✔   |
| S04 | 2 · Role                  | Opinion Scale | How flexible are your working hours?         | 1–7                     |     |
| S05 | 3 Ratings · Overall       | Rating        | Rate our communication so far                | 5, thumbs (or the 3rd icon offered) |     |
| S06 | 4 Priorities · Ranking    | Ranking       | Rank these interview formats                 | 5 options (§3.5 list F) |     |
| S07 | 4 · Statements            | Matrix        | How confident are you in each skill?         | 4 rows (§3.5 list E3)   |     |
| S08 | 5 Wrap-up · Final details | Number        | Expected notice period (weeks)               |                         |     |

Every page must still contain at least one required question. If a page ends up with none, mark its
first question required and record that in `coverage.csv`.

### 3.3 `UXA · Object · MASTER · Contact`: up to 40 Contact fields

Object form bound to **Contact**. Use only fields from `contact-fields.json` with `createable: true`.
Lay them out in this order, skipping types the object doesn't have and recording each skip. Number the
fields O01, O02, … in exactly this order; those are their row IDs:

| Page · section                    | Fields (in this order; use what exists)                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1 Identity · Name                 | Salutation (picklist) · FirstName · LastName · Title · Department · Birthdate (date)                                        |
| 1 · Organization                  | AccountId (lookup) · ReportsToId (lookup) · AssistantName                                                                   |
| 2 Contact details · Phones        | Phone · MobilePhone · HomePhone · OtherPhone · AssistantPhone · Fax                                                         |
| 2 · Online                        | Email · any createable url-type field                                                                                       |
| 3 Address · Mailing               | MailingStreet (textarea) · MailingCity · MailingState · MailingPostalCode · MailingCountry                                  |
| 3 · Other                         | OtherStreet · OtherCity · OtherState · OtherPostalCode · OtherCountry                                                       |
| 4 Preferences · Marketing         | LeadSource (picklist) · every createable multi-select picklist · HasOptedOutOfEmail · DoNotCall · HasOptedOutOfFax (checkboxes) |
| 5 Notes · Details                 | Description (long textarea) · every remaining createable custom field (number, currency, percent, datetime, picklist first)  |

Mark **LastName, Birthdate, Email, Phone, MailingCity, LeadSource and Description** required (if the
Studio allows marking a field required), so every page has at least one. If the Studio allows help
text on object fields, use: Email = F03's help text; Phone = "We'll only call about this
application."; Description = F09's help text. Never use a field that the runtime describe doesn't
return.

### 3.4 Image fixtures

Generate PNGs inside `fixtures/` with Node (no downloads): `img-1.png` … `img-6.png`, each 600×400,
a solid mid-tone color with a large centered label ("Office A", "Office B", "Office C", "Gym",
"Lunch", "Travel"), and `banner.png` 1200×300 with the text "UXA test banner". Upload them through
the Studio's own file picker (Playwright `setInputFiles`). If image upload isn't possible, record
`NOT_AVAILABLE` and leave those rows out.

### 3.5 Option lists (copy exactly)

- **A (25 countries):** Argentina, Australia, Austria, Belgium, Brazil, Canada, Chile, Denmark, Egypt, Finland, France, Germany, India, Ireland, Italy, Japan, Kenya, Mexico, Netherlands, New Zealand, Norway, Poland, Spain, United Kingdom, United States
- **B (8 long):** "I do my best work alone with long stretches of focus time" · "I like a mix of quiet work and regular check-ins with my team" · "I prefer pairing with someone for most of the day" · "I enjoy leading small groups and coordinating work" · "I like clear instructions and a well-defined process" · "I prefer figuring things out on my own and asking when stuck" · "I work best with flexible hours and asynchronous communication" · "I have no strong preference and adapt to the team"
- **C (12 skills):** Writing, Research, Design, Data analysis, Project management, Customer support, Sales, Marketing, Coding, Testing, Training, Event planning
- **D (8 long):** "Opportunities to learn new skills on the job" · "A manager who gives regular, honest feedback" · "Flexible hours and the option to work remotely" · "A competitive salary and clear pay bands" · "A team I enjoy spending time with" · "Meaningful work that helps real people" · "A clear path to promotion within two years" · "Good health and family benefits"
- **E1 (3 rows):** "The role sounds interesting" · "The pay is fair" · "The location works for me"
- **E2 (7 long rows):** "The job posting explained the responsibilities clearly" · "It was easy to find out how to apply" · "The form asked only for information that seemed relevant" · "I knew how long the process would take" · "I felt the company respected my time" · "Updates arrived when I expected them" · "I would apply here again"
- **E3 (4 rows):** Writing · Data analysis · Coding · Presenting
- **F (5):** Phone call · Video call · In person · Take-home task · Group session

After building each master: **Publish**, turn public access on (Settings → public toggle), and
record its ID and content revision in `run.json`. Confirm the publish by re-querying the org, not by
a screenshot of the dialog: `Form__c.Status__c = 'Published'`, and the newest `Form_Version__c` with
`Is_Active__c = true` has a `Spec_JSON__c` containing your change (theme/layout/rows). The app never
fills `Published_Date__c`, so don't wait for it.

---

## 4 · Pilot, then the grid

### 4.1 Pilot (3 forms, all part of the grid)

1. `UXA · Freeform · Tabbed · Dracula Dark`
2. `UXA · Survey · Stepper · Neo-Mint Stepper`
3. `UXA · Object · Split Hero · Marble Split-Hero`

For each: clone, set theme/layout, publish, make public, run the full capture (§5) on both hosts and
both widths, write manifest and metrics rows, build one contact sheet, re-run the response-record
check. Record safe page-navigation routes per layout in `run.json` (especially One at a Time,
Split Hero · Conversational and any auto-advance). Continue automatically when all of that works;
otherwise apply the stop rule. Keep the pilot forms; don't rebuild them.

### 4.2 Clone procedure (every grid form, through the Studio UI)

1. Open the master: `/apex/FinalStudio?c__formId=<masterId>`.
2. **Actions ▾ → Clone form →** "New form name" = the §0.4 name → confirm. Record the new ID in
   `grid.csv` **immediately**.
3. **Design → Layout "Change…"** (one-character ellipsis; match `/^Change/`) **→ "Pick a layout"** →
   click the card. A click applies it and closes the modal.
4. **Design → Theme "Change…"** → pick the theme by display name.
5. Change nothing else. **Publish.** Turn public access on. Verify publish by query (as at the end of §3).
6. Update `grid.csv`.

### 4.3 Checkpoint and resume

- `grid.csv`: one row per planned form —
  `grid,type,layoutCard,layoutSlug,themeKey,themeName,formId,contentRevision,status,lastCompletedStep,notes`.
  Status: `PLANNED`, `IN_PROGRESS`, `COMPLETE`, `NOT_OFFERED`, `BLOCKED`, `FAILED`, `OUT_OF_SCOPE`
  (the 64 Freeform Tabbed/Accordion rows; the existing Tabbed pilot keeps its captures).
- Save after every creation, publish and finished capture set. Never infer completion from a file
  existing; `manifest.csv` is the record.
- On restart: read `run.json`, `grid.csv` and `manifest.csv`, open recorded IDs and resume the missing
  step. If a clone timed out before its ID was recorded, look for it in the forms list (name +
  created time after the run start) before retrying. If ownership is unclear, ask; never adopt or
  edit a form you can't prove this run created.
- Interrupted work stays `IN_PROGRESS` / `BLOCKED`. Write the exact next action into `run.json`.

### 4.4 Fast path (owner ruling 2026-10-18): this REPLACES §4.2 for every remaining grid row

Stop cloning. **No new forms are created from here on.** Every remaining combination is rendered from
the 3 masters by swapping the theme and layout **inside the browser, before the page draws**. Nothing
is saved.

**Base forms (read-only):** Freeform `a05hk000002935ZAAQ`, Survey `a05hk000002932LAAQ`, Object
`a05hk00000295grAAA`. Open them exactly like any grid form on both hosts (§5.1).

**The swap.** With Playwright `page.route`, intercept every response whose body contains the form spec
(a JSON string or object containing `"specVersion"`; on the Studio it rides `/aura` responses, on the
public site find the request the same way and record its URL pattern in `run.json`). In the spec:

1. Set `theme` to `{ "source": "builtin", "name": "<themeKey>" }` (keep any other keys of `theme`
   only if they are empty overrides).
2. Set `layout.type` to the card's registry type (§1 table) and `layout.options` to exactly what the
   Studio writes when that card is picked. Take these from code (the creation gallery /
   Studio layout handlers), not from guesses, and record each card's options in `run.json` once. The
   Conversational card is `splitHero` + `paneFlow: "oneAtATime"`.
3. **Replace the publish snapshot.** A published spec carries `resolved.tokens`, and the app prefers
   it over `theme.name`, so a theme swap alone changes nothing. Rebuild it exactly as Publish
   does (`resolveSpecForPublish` in `finalThemeCatalog.js`): compute
   `resolveTokens(getBuiltinTheme(themeKey), null)` with a fresh copy of the current
   `finalThemeEngine.js` / `finalThemeCatalog.js` in your harness (record their hashes), and set
   `resolved = { tokens, engineVersion: ENGINE_VERSION, resolvedAt: <now> }`. On the Studio host,
   the Studio drops `resolved` and resolves live; just swap `theme` and `layout`.
4. Re-serialize it in the same form you found it (string inside JSON stays a string) and fulfil.

**Write guard (Studio host).** Abort every request whose decoded body names a write method
(`save…`, `publish…`, `delete…`, `clone…`, `archive…`; Aura sends the name under `"method"`, not
`"methodName"`). Log the aborted names. After each batch of 20 combos, query the 3 masters'
`Form_Version__c` (count + newest `LastModifiedDate`). Any change = stop and report.

**Prove the swap is faithful before using it.** Six combinations already exist as real published
forms: the 3 pilots and Grid A forms 1–3 (Scroll × Editorial Ivory / Nordic Minimalist /
Neo-Brutalism). Render each of those 6 combos **via the swap on the matching master**, capture `first`
and `page-1` on the public site at both widths, and compare with the real form's captures (same
size, pixel-diff percentage, plus the label font size/color and page background from
`metrics.jsonl`). Record the results in `run.json` under `swapParity`. If any pair differs beyond
anti-aliasing noise (more than 0.5% of pixels, or any metric differs), **stop and report with
both images**. Don't adjust the swap until it matches.

**Every swapped capture is self-checked:** after the page draws, read the page background and accent
from the rendered form and the layout's navigation element (tabs, step bar, side rail, accordion
panels, …), and compare them with the expected theme tokens and card. Record `swapCheck` (`PASS` /
`FAIL` + values) on every `manifest.csv` row. A `FAIL` capture is recorded and re-tried once, never
silently kept.

**No close-ups.** The page shots are the record. Just make sure every row's `bbox` in
`metrics.jsonl` is in the coordinates of its full-page screenshot (§5.4).

**Parallelism.** The public site needs no login: run up to **4 public workers** at once. The Studio
stays one signed-in session, one chain (§0.5). Settle once per page (fonts, images, 2.5 s), not once
per capture.

**Bookkeeping.** In `grid.csv`, swapped rows keep the base master's ID in `formId` and get
`notes = swap`. The 3 real Grid A forms stay as they are (`notes = real`), and so do the 3 pilots.
Their captures stand.

---

## 5 · Capture (every grid form)

### 5.1 Hosts and widths

| Host               | How                                                                     | Widths                                                       |
| ------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| **Studio preview** | `/apex/FinalStudio?c__formId=<id>`, preview device toggle               | **Desktop** and **Mobile** (record the actual preview width) |
| **Public site**    | `https://rev-5e-dev-ed.develop.my.site.com/form?formId=<id>`            | viewport **1280×900** and **390×844**                        |

For Studio shots, crop to the preview frame (no Studio chrome, no empty white area) and record the
real content width. The Studio preview scrolls inside its own box, so a normal screenshot cuts a long
page off. For every Studio page shot (`page-<n>`, `full`), scroll the preview box from top to bottom and either
stitch the screenfuls into one image or save them as `page-<n>-part<k>` (k = 1, 2, …). Either way,
the whole page must be covered. The simplest reliable route: make the browser window tall enough
that the preview box shows the whole page without scrolling, then take an element screenshot of the
preview frame alone. Check every Studio image before moving on: Mobile must actually be selected
(the image is ~360–390 px wide, not ~974), and the image must contain no toolbar and no large blank
area.
Same browser, zoom (100%) and device scale factor (1) for every capture. Before each capture, wait
for: the form visible, `document.fonts.ready`, all images loaded, then 2.5 s. Use bounded
network-idle waits (background requests may never stop). Don't pause or alter animations; just
record the capture time.

### 5.2 What to capture

**A. Page views (both hosts, both widths). Owner ruling 2026-10-18: these 3–4 shots only.**

| State      | What                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| `first`    | the first screen exactly as a respondent lands on it (viewport only)                                    |
| `page-3`   | Freeform and Survey: a **full-page** screenshot of page 3 (Ratings & scales)                            |
| `page-5`   | Freeform and Survey: a **full-page** screenshot of page 5 (Wrap-up: the mixed field page)               |
| `page-1`   | Object form only (instead of 3 and 5): full-page screenshot of page 1 (Identity)                        |
| `page-2`   | Object form only: full-page screenshot of page 2 (Contact details)                                      |
| `error-p1` | layouts that block Next only: press Next/Continue on page 1 with nothing filled, capture, then continue |

- **Scroll** has no separate pages: take `first` plus **one** full-page shot named `full`, nothing else.
- **No `end` shot**, and no shots of pages 1, 2 and 4 (Freeform/Survey) or 3–5 (Object). You still
  move through those pages to reach the ones you capture (§5.3); you just don't photograph them.
- Layouts that show **one question per screen** (One at a Time, Split Hero · Conversational): capture
  each screen of the 2 chosen pages on the public site (`page-<n>-q<k>`), and only the first 3
  screens of each chosen page on the Studio.
- Per host per width that is at most 4 shots (`first`, 2 pages, `error-p1`), and 2 on Scroll.
- Captures already taken for the pilots and Grid A forms 1–3 stay as they are; don't delete extra
  shots, and don't retake them.

**No close-ups of any kind.** No field close-ups and no interaction close-ups (focus, dropdown
open, selected, slider, rating, typing). The 2 page shots per combination are the record, and each
field's position is in `metrics.jsonl`. The page views above are the only screenshots.

### 5.3 Moving between pages without submitting

Keep fixed synthetic answers in `fixtures/answers.json` (e.g. first name "Test", email
"uxa.test@example.com", dates 2026-11-02, the first option of every choice) and fill **only
required** questions, only when a layout won't advance without them. Use the same answers on every
form. Before the first move on each layout during the pilot, confirm which control is Next and which
is Submit; record the safe route in `run.json`. If you can't reach a page without risking a submit,
mark the remaining states `BLOCKED` with the reason.

### 5.4 Raw measurements (facts only)

During each page-view pass (both hosts, both widths), write one JSON line per visible row to
`metrics.jsonl`, plus one line per page. **No thresholds, no pass/fail, no scores.** If a value
can't be read, write `null` and a `reason`.

Per row: `formId, grid, type, layoutSlug, themeKey, host, width, actualContentWidth, page, rowId,
kind, labelText length, bbox {x,y,w,h}` (in the pixel coordinates of that page's full-page
screenshot, plus `shot`: that screenshot's path), `labelLines` (how many lines the label wraps to), `label
{fontFamily, fontSize, fontWeight, lineHeight, color}`, `input {fontSize, color, backgroundColor,
borderColor, borderWidth, borderRadius, height}`, `bgBehindLabel` (the pixel color sampled from the
screenshot just outside the label text, plus the computed background chain), `targets` (w×h of
every clickable part: option, star, scale button, toggle), `optionsPerRow` (for choice/scale rows).

Per page: `scrollWidth, clientWidth, formColumnWidth, pageHeight, captureTime`.

Use Playwright **locators** (they pass into components); `document.querySelector` doesn't. Closed
or unreachable internals → `null` + reason.

---

## 6 · Filing and the index

```
theme-layout-audit-<date>/
  run.json  grid.csv  manifest.csv  metrics.jsonl  coverage.csv  studio-log.csv  contact-fields.json
  index.html
  fixtures/        images + answers.json
  scripts/         every script you wrote
  shots/
    pages/<type>/<layoutSlug>/<themeKey>/<host>-<width>-<state>.png
    studio-log/<n>-<slug>.png
  sheets/
    by-layout/<type>__<layoutSlug>__<host>-<width>.jpg     every theme's `first`, labeled
    by-theme/<themeKey>__<host>-<width>.jpg                Freeform: all 8 layouts' `first`, labeled
```

- Each image is stored **once**; nothing is duplicated between folders.
- `manifest.csv` lists every image: `path, grid, type, layoutCard, layoutSlug, themeKey, themeName,
  host, requestedWidth, actualContentWidth, state, page, formId, contentRevision, swapCheck,
  capturedAt, status, reason`. Status: `CAPTURED`, `NOT_APPLICABLE`, `BLOCKED`, `FAILED`. Every
  expected capture gets a row, even if it's not `CAPTURED`.
- Contact sheets: JPEG quality 90, about 1600 px wide, every tile labeled with theme name + layout
  card + host + width. Labels only, no commentary.
- `index.html`: one offline file (no external scripts, fonts or services) that reads the manifest
  and lets you filter by type, layout, theme, host, width and page, with lazy-loaded
  thumbnails linking to the full image. It shows labels only. No summaries, notes or highlights.

---

## 7 · Hand-off

When the grid is done (or you stop), post to the owner:

1. the folder path
2. counts: forms built / `NOT_OFFERED` / `FAILED`; captures `CAPTURED` / `NOT_APPLICABLE` / `BLOCKED` / `FAILED`
3. the response-record check result (with the queries used)
4. anything from the brief you couldn't follow, and why

Nothing else. No impressions, no highlights.

---

## 8 · Done means

- [ ] 3 masters built to §3, published, public, frozen; skipped rows recorded in `coverage.csv`
- [ ] 256 in-scope grid rows reconciled (64 Tabbed/Accordion rows marked `OUT_OF_SCOPE`): each `COMPLETE`, `NOT_OFFERED` (with screenshot) or `FAILED`/`BLOCKED` (with reason)
- [ ] Every expected capture has a `manifest.csv` row; page views on both hosts × both widths
- [ ] `metrics.jsonl` has row and page lines for every captured page view (or `null` + reason)
- [ ] Contact sheets and `index.html` built and opening offline
- [ ] Response-record check shows zero new records for this run (or is recorded as blocked, with why)
- [ ] `git status` matches the baseline apart from the output folder
- [ ] No output file contains a judgment word from §0.8

---

## 9 · Switchover from v1 (only if you already ran v1)

Do these in order. Step 7 rebuilds the masters (§3) and runs the pilot (§4.1).

**Where v1 stopped** (checked against the org on 2026-10-17, 21:23 local). `run.json` says
`status: PILOT_FORMS_CONFIGURED` but its `nextAction` is stale; this list is the truth:

| Form ID              | Name                                            | State in the org                                                    |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------------------- |
| `a05hk000002932LAAQ` | UXA · Survey · MASTER                           | Published · v3 active · 3 pages, 14 items · layout One at a Time    |
| `a05hk000002935ZAAQ` | UXA · Freeform · MASTER                         | Published · v3 active · 3 pages, 16 items · Scroll                  |
| `a05hk00000293APAAY` | UXA · Object · MASTER (Job_Application__c)      | Published · v3 active · 3 pages, 6 items · Scroll                   |
| `a05hk00000293aDAAQ` | UXA · Survey · Stepper · Neo-Mint Stepper       | v1 pilot clone of the short Survey master · Published               |
| `a05hk00000293gfAAA` | UXA · Freeform · Scroll · Nordic Minimalist     | v1 pilot clone of the short Freeform master · Published             |
| `a05hk00000293iHAAQ` | UXA · Object · Split Hero · Marble Split-Hero   | v1 pilot clone of the Job_Application__c master · Published         |

No response records were created (checked across all 6 objects). No `matrix.csv` or
`captures.csv` exists yet. The pilot was not captured beyond 3 Studio screenshots.

1. **Retire the 3 v1 pilot clones and the Job_Application__c master.** They were built from short
   v1 content, so none of them can be reused, and two of their names collide with v2 grid names. For
   each of `a05hk00000293aDAAQ`, `a05hk00000293gfAAA`, `a05hk00000293iHAAQ` and
   `a05hk00000293APAAY`: rename it in the Studio to `UXA v1 retired · <its current name without
   "UXA · ">`. Change nothing else and don't publish. List all 4 IDs under `retiredForms` in `run.json`.
   Do not delete or archive them; the owner cleans up.
2. **Set aside the v1 analysis. Don't delete it.** Move `theme-distance.csv`,
   `calc_theme_distances.mjs`, `build_token_harness.js` and the `harness/` folder into
   `_v1-superseded/`. Move your v1 scripts into `scripts/`. Analysis is no longer your job.
3. **`run.json`:** set brief version `2`, `contentRevision: 1`, replace `status`/`nextAction` with
   the v2 step you're on, replace the response-record queries
   with the scoped ones from §2 step 3 (adding `Form_Submission_Answer__c` and `Contact`), and record
   free disk space.
4. **`coverage.csv`:** delete the guessed rows for `Description__c` and `Status__c` (fields that were
   never in the describe), and re-check Slider and Toggle via the inspector's "Display as" before
   marking them `NOT_AVAILABLE`.
5. **v1 screenshots:** keep them. Move them to `shots/studio-log/` and list them in `studio-log.csv`.
   `studio_survey_published.png` shows the publish *confirmation dialog*; describe it that way.
6. **Run §2 steps 4–6** (Contact describe, site publish check, fixtures) before touching any master.
7. **Masters:**
   - `UXA · Survey · MASTER` (`a05hk000002932LAAQ`): extend it to §3.2 (3 → 5 pages). Remove the
     empty "General Information" section, rename the "Section" sections, fill the empty Display text
     and Consent blocks, and make labels/options match the tables exactly. Publish again.
   - `UXA · Freeform · MASTER` (`a05hk000002935ZAAQ`): extend it to §3.1 (3 → 5 pages, 16 → 47
     items), with labels/options matching the table exactly. Publish again.
   - Create the new `UXA · Object · MASTER · Contact` per §3.3 (the Job_Application__c master was
     retired in step 1).
   - Then run the pilot (§4.1) with the v2 pilot combos. Clone fresh; never reuse a retired form.

After step 7 you are in the normal flow: continue the grid at §4.2.
