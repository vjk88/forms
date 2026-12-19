# Layout cleanliness: audit and recommendations

**Status:** DRAFT for owner review, 2026-10-09. Nothing here is built or approved. Every "proposed" picture and number below comes from a browser-only preview (a few style rules injected into the page in a headless browser). No product code, form, theme or org setting changed.

**Why this exists:** after One at a time was rebuilt to match `design-explorations/01-conversational-survey.html` (merged 2026-10-09), the open question was whether the other layouts have the same problems: boxes inside boxes, ragged left edges, cramped phones.

**Short answer:** yes, the same three problems are in every other layout. One shared change fixes most of it.

---

## 1. How this was checked

| Item | What was used |
|---|---|
| Your mocks | 01 conversational (done), 02 split, 03 wizard, 04 glass event (already ported as the Neon Nights theme), 05 back-office record edit (no matching layout, not covered). Measured with the same yardstick as ours. |
| Our layouts | The dev org's "The Gazette" form (3 pages, 5 sections), shown in each layout by switching the layout **inside the browser only** (nothing saved). Split hero uses the real "RV F5 Ivory Split" form. |
| Sizes | 1280px wide (desktop) and 390px wide (phone), in the Salesforce viewer tab. |
| Preview of the proposal | The rules in section 4 injected as a style sheet into the same pages, then measured and photographed again. |

Measures, in plain words:

| Measure | Meaning |
|---|---|
| Boxes | Painted surfaces (a fill, border or shadow) between the first field and the page. The page card counts. |
| Left-edge spread | How far apart, in px, the left edges of the header text, step or tab names, section titles, labels, fields, left-aligned buttons and any painted section box are. 0 = one clean edge. |
| Text column on a phone | Width of a field divided by the width of the form on a 390px phone. |

The pictures are in the chat and in the session folder (`typo/shots12`, `typo/shots13`): `compare-wizard.png`, `compare-split.png`, `compare-scroll-accordion.png`, `compare-tabs-rail.png`.

---

## 2. The standard the mocks follow

| # | Rule | What your mocks do | What our layouts do today |
|---|---|---|---|
| 1 | **One box.** At most one painted box around the fields (the page card), or none. Sections inside are separated by a thin line and space. | 01 and 02: none. 03 and 04: one sheet or card. 05: a card per section but no outer card, so still one level. | Two boxes (page card plus a tinted box around every section). Three in Split hero. |
| 2 | **One left edge.** Title, step names, section titles, labels, fields and buttons start at the same x. | 03: heading, labels, fields and Back button all at 347. 02: all at 748. | Spread of 24px on desktop and 21 to 29px on a phone. |
| 3 | **The header joins the content.** No separate padded block; the header text starts on the same edge as the fields. | 01, 02, 03: yes. | The header keeps 24px of its own padding, so its text sits 24px to the right of the fields and 24px of margin stack under it. |
| 4 | **Steady gaps.** Label to field 6 to 8, field to field 20 to 24, section to section 32 to 40 with a thin line, fields to buttons 32 to 38. | 01 measured: 8 / 24 / 32 / 38. | Sections 16px apart inside their boxes, buttons 24px below. |
| 5 | **A phone gets most of its width.** | Text column 80 to 84% of the screen. | 58 to 70%. |

---

## 3. Scorecard (measured, today to proposed)

### Desktop (1280px)

| Layout | Boxes | Left-edge spread (px) | Space above the first line of text (px) |
|---|---|---|---|
| Continuous scroll | 2 to 1 | 24 to 0 | 129 to 105 |
| Wizard steps | 2 to 1 | 24 to 0 | 129 to 105 |
| Tabbed pages | 2 to 1 | 24 to 0 | 129 to 105 |
| Side rail | 2 to 1 | two columns by design (rail and form) | 129 to 105 |
| Accordion panels | 2 to 1 | 29 to 0 | 129 to 105 |
| Scroll with two sections side by side | 2 to 1 | 376 to 0 | 129 to 105 |
| Split hero, all fields together (form half) | 2 to 0 | two halves by design | 32 to 32 |
| Split hero, one section at a time (form half) | 2 to 0 | two halves by design | 32 to 32 |
| One at a time (regular form, already rebuilt) | 0 | strip at the page edge, column centred, like mock 01 | 24 |

### Phone (390px)

| Layout | Boxes | Left-edge spread (px) | Text column |
|---|---|---|---|
| Continuous scroll | 2 to 1 | 21 to 0 | 70% to 83% |
| Wizard steps | 2 to 1 | 21 to 0 | 70% to 83% |
| Tabbed pages | 2 to 1 | 21 to 0 | 70% to 83% |
| Side rail | 2 to 1 | 21 to 0 | 70% to 83% |
| Accordion panels | 2 to 1 | 29 to 0 | 65% to 83% |
| Split hero | 2 to 0 | 21 to 0 | 58% to 90% |
| One at a time (already rebuilt) | 0 | 0 | 88% |
| Your mocks 01 / 02 / 03 | 0 / 0 / 1 | 0 | 84% / 80% / 80% (03 itself overflows a 390px phone) |

---

## 4. Findings and proposed change, per layout

"Proposed" is the same set of five rules in every layout (section 5 lists them as shared changes).

### 4.1 Continuous scroll

| Finding | Evidence | Proposed change |
|---|---|---|
| A box inside a box | 2 boxes; section box at x 278, its text at 298, header text at 301 | Sections open by default (S1). |
| The headings read upside down | The page name ("About you") is gray and the section name under it ("Contact") is black, at the same 20px | Page names get the same ink as section titles (S3). |
| Two kinds of lines | A fading gradient line under page names; the proposal adds flat thin lines between sections | Use one kind of line (flat, thin) for both. |
| Dead air above the title | 129px before the first text; 24px of it is the header's own padding | Header joins the content (S2): 105px. The page's own top breathing space (8% of the window, an earlier owner ruling) stays. |
| Submit sits on the right | By design (the layout's default arrangement) | Keep. Its right edge will now line up with the fields' right edge. |

### 4.2 Wizard steps

| Finding | Evidence | Proposed change |
|---|---|---|
| Box inside a box | 2 boxes; left edges: button 277, section box 278, steps 285, text 298, header text 301 | S1 and S2: everything at 277. |
| Phone text column | 70% (234 of 334px) | 83% (278px) |
| Phone steps are unlabeled dots | Three dots, no names | Optional: show the current step's name beside the dots. Not part of S1 to S3. |
| Your mock 03 differs structurally | Vertical step rail plus a live summary card | Not proposed. Our Side rail layout is the closest, and the summary card is a separate feature. |

### 4.3 Tabbed pages

| Finding | Evidence | Proposed change |
|---|---|---|
| Box inside a box | 2 boxes; tab names start at 289 (12px tab padding), section box 278, header text 301 | S1 and S2. |
| First tab's text is not on the edge | 12px of padding on every tab | First tab starts on the edge. The strip's edge fade must then apply only when the tabs actually scroll (in the preview the first letter was clipped, which shows the fade needs that fix). |

### 4.4 Side rail

| Finding | Evidence | Proposed change |
|---|---|---|
| Box inside a box | 2 boxes; rail 277, header text 301, form column 245px further right | S1 and S2. The form column keeps its own edge (it is a second column). |
| On a phone the rail becomes numbered circles with no names | "1 2 3" | Optional: show the current page's name beside the circles. |

### 4.5 Accordion panels

| Finding | Evidence | Proposed change |
|---|---|---|
| The open panel has its own edge | Rows at 277 (thin lines), open panel's box at 285 (8px inset), header text 301 | S1 and S2: rows, panel contents, header and button on one edge. The thin row lines stay as they are (this layout is already the closest to the mocks). |

### 4.6 Split hero (all fields together)

| Finding | Evidence | Proposed change |
|---|---|---|
| Three layers in the form half | The page, a floating card (32px padding), a tinted section box (20px padding). Text 78px inside the card edge | The form sits straight on its half in a centred 460px column, like mock 02 (S4). |
| Phone text column | 58% | 90% |
| Your mock's brand half is a dark green panel with a frame, a checklist and a quote; ours is plain text on the page colour | This is the form's theme and pane settings, not the layout | Not covered here. |

### 4.7 Split hero (one section at a time)

| Finding | Evidence | Proposed change |
|---|---|---|
| Same three layers | As 4.6 | As 4.6. |
| "Continue" sits on the right, while "Next" in the all-fields flow sits on the left | Inconsistent button placement inside the same layout | Use One at a time's placement (left, with the keyboard hint beside the button). |

### 4.8 One at a time (rebuilt 2026-10-09), checked on a regular form

| Finding | Evidence | Proposed change |
|---|---|---|
| Clean on a regular multi-field form too | 0 boxes; on a phone strip, title, section name, fields and button all at x 20 | None. |
| Text now sits straight on the page background | A theme with a photo, mesh or gradient behind it would make text hard to read | Automatic card when something busy is behind the form (S5). |
| The thank-you screen is still a card | Not touched | Decide together with S5. |

---

## 5. Shared changes (what fixes most)

| # | Change | Fixes | Files it touches (estimate) | Size and risk |
|---|---|---|---|---|
| S1 | **Sections open by default** in Scroll, Wizard, Tabs, Side rail, Accordion: no tinted box and no inner padding. A thin line and space separate sections that are stacked, and a thin vertical line separates sections placed side by side. An authored section style, an authored padding and a deliberately chosen global Section style still win (the same rule One at a time already uses). | Rule 1, 4, and most of rule 2 | finalFormViewer (decides per layout), finalNavOneAtATime pattern reused, finalSectionRenderer or finalLayoutZones (the lines), tests | **Changes the look of every existing form** that left sections at the default. Picking Section style: Card brings the box back. |
| S2 | **One left edge:** the header gets the "flush" treatment One at a time already has (no padding of its own), and the step strip, tab strip, rail and accordion rows start on the content edge instead of 8 to 12px in. | Rule 2, 3 | finalFormHeader, finalNavStepper, finalNavTabs, finalNavRail, finalNavAccordion (CSS) | Small. Tabs need the edge-fade fix. |
| S3 | **Heading order:** page names in Scroll use the same ink as section titles, and one kind of line. | Scroll's upside-down headings | finalNavScroll (CSS) | Small. |
| S4 | **Split hero form straight on its half** in a centred 460px column, no floating card. "Immersive full-bleed" keeps its meaning (the split owns the screen). | Rule 1 in Split hero | finalNavSplitHero, finalPageFrame (a small tweak) | Medium. |
| S5 | **A card only when something busy is behind the form** (a photo, mesh or gradient page background): applies to One at a time and Split hero. On a flat background the form sits open. | The risk I flagged when One at a time was rebuilt | finalFormViewer or the engine (decide "busy"), the two layouts | Small to medium. Needs a clear rule for "busy". |

Not proposed: changing the centered Card Deck stage that "One question per page" screens still use in Wizard, Tabs, Side rail and Split hero (only their box goes, with S1).

---

## 6. Decisions needed from you

| # | Question | My recommendation |
|---|---|---|
| 1 | Should sections lose their tinted box by default in every layout, the way One at a time did? Existing forms change look; "Section style: Card" brings the box back. | **Yes.** It is the largest single cause of the clutter. |
| 2 | Split hero: form straight on the page half, like your mock 02? | **Yes.** |
| 3 | Add the automatic card for busy backgrounds (S5)? | **Yes.** It also closes the trade-off I left in One at a time. |
| 4 | Build in two parts: (A) S1 to S3 for Scroll, Wizard, Tabs, Side rail, Accordion; (B) S4 and S5 for Split hero and One at a time? | **Yes, A first.** Each gets measured against the mocks before it is called done. |

---

## 7. Not covered, and risks

- **Forms with several sections on one page lose their grouping boxes.** The preview shows the thin line plus space still reads as separate groups, but I have not tried a form with long section titles, repeaters, or ten sections.
- **Two-column page arrangements** (sections side by side) needed their own rule (a vertical line); the preview handled two columns only, not three or "bento".
- **Dark themes and the Neon Nights theme** were not previewed with the proposal.
- **The public site** was not checked for these layouts.
- **Your mock 05** (back-office record edit: left-aligned labels, side meta card, related-list table) has no matching layout, and is not part of this.
- **Phone details** (labels for the dots and the rail circles) are optional extras.
- The measurements were made on one form in the dev org and one real Split hero form, not on every form.
