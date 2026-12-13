---
name: final-respondent-review-checks
description: Checks for any final* respondent render change (headings, type sizes, rules that rely on the nav showing page names) - where desktop Editorial Ivory screenshots hide real defects
metadata:
  type: project
---

Learned in the 2026-10-16 pre-merge review of PR 388 (lone section title hidden when the nav names the page) and PR 389 (Scroll page/section heading hierarchy). Live stack = final* (finalFormViewer -> finalNav* -> finalLayoutZones -> finalSectionRenderer); older memories about formDesigner/formPlayer/c/shell* are OLD BUILD.

1. **"The navigation already names the page" is false on phones.** Form <=540px wide: Side rail default "Chips across the top" shows numbers only; Wizard steps collapse to dots or a bar (both "Small screens" choices); Wizard "Dots"/"Progress bar" modes never show names at any width; many long steps also collapse to dots on desktop. Tabs and Accordion keep names (tabs do not scroll the active tab into view after Next). Proof: the 390px picture pics6/nav-targets.png in the main session scratchpad.
   **How to apply:** any rule that hides content because the nav "already says it" must be checked in the Studio Mobile preview (390/360/320).

2. **Type ladder** (finalPageFrame.css `--c-fs-*`, standard set): form title 28 (phones 20; "inline" header arrangement 20 on desktop too), section 20 (phones 18), question label 16 at every width, help 14. **30 of 32 themes use one font for headings and labels** (only Editorial Ivory has a serif heading font; Neon Nights has 14px caps labels).
   **Why:** the owner's evidence screenshots are usually Editorial Ivory, which hides size collisions.
   **How to apply:** a heading at 16px is a question label in almost every theme; check one system-font theme and phone width before approving any heading size.

3. **Rules keyed on VISIBLE (rule-evaluated) sections re-run on every answer**, so anything they show/hide above the field being answered makes the page jump. Prefer the authored structure.

4. **Inspector toggles read `x !== false`** (property panel Header shows "Header shown" when unset). A renderer rule that treats "unset" as automatic makes that toggle lie and leaves an off-then-on double click as the only override. Flag it whenever a rule keys on an unset property.

5. **Respondent heading map** (checked 2026-10-31, DEFERRED 39 review): finalFormHeader title h1; finalNavScroll page divider h2 + section h3 (the only layout with a full h1>h2>h3 ladder); finalNavAccordion panel trigger wrapped in h3.head, sections h4 via `heading-level="4"` (finalLayoutZones -> finalSectionRenderer); Tabs, Side rail, Wizard steps, One at a time and Split hero (h1 lockup) put section h3 straight under h1 (h2 skipped, pre-existing). Studio canvas section titles are not headings. No final* CSS targets h3/h4 by tag; `.sec-title` sets margin/font/size/weight/colour.
   **How to apply:** any new layout that labels pages should use h2 for the page level (Scroll's convention), not invent another level; check heading changes against this map.

6. **Split hero pane (finalNavSplitHero) quirks** (2026-10-31 phone-strip review): `.brand` div and all three `.zone-*` divs ALWAYS render (zone-top is always empty: blockPlacement was deleted 2026-07-18, placement is hard-coded), so any `gap` on `.pane` adds phantom gaps. Split + "One section at a time" uses size set 'section' (phone section title 20px), so `--c-fs-hero-compact` (18.4px) inverts title vs section; `--c-fs-title-compact`/`--c-fs-title` = 20px phones. finalFormHeader shows description + highlight on phones; Split hides both (owner ruling 2026-10-31) = cross-layout content gap. Viewer's hasLockup has an owner rule "a banner alone still earns the band" (2026-07-18).
   **How to apply:** for any pane change, check empty-element gaps, the size-set of the pane flow, and content parity with finalFormHeader on phones.

7. **Programmatic focus into a question** (2026-10-31 blocked-message review): `c-final-lookup`'s `@api focus()` only targets `.fl-input`, which does not exist while a record is held (pill + `.fl-clear` instead), so any "focus the lookup" path silently fails for stale/held lookups. Calling `.focus()` on a custom-element host without its own focus() does nothing. Also: the viewer mounts layouts via `lwc:is={navCtor}`, so a layout instance SURVIVES Design option changes in the Studio preview; any state a layout used to re-seed in its `pages` setter must now be re-seeded on `options` changes too.
   **How to apply:** for any focus/jump feature, check each widget's focus() against its selected/held state; for any layout state kept across `pages` updates, check the Studio toggles still take effect live.
