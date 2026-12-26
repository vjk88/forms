# Design system (Formwork): read this before you build or change any UI

**Who this is for:** every agent and developer touching a `final*` LWC's template or CSS.
**Status:** v2, **adopted 2026-11-01**. The owner picked the **Formwork** direction with four changes
(32/8 controls, neutral grey around the preview, a two-tone editing mark, no numbered groups).
Later rulings the same day: the preview editing mark and the narrow Editor/Preview switch are **parked**
([DEFERRED.md](./DEFERRED.md) 48, 49) and the row-based structure list is dropped; options that
look different are shown as **picture tiles** wherever possible; the Appearance picker, the new-form
steps, the page switcher and the always-visible remove (×) **stay as they are** and are only restyled.
Everything below is binding, and every Studio screen follows it (the move-over plan is done and archived:
[archive/IMPL_PLAN_STUDIO_DESIGN_SCALE.md](./archive/IMPL_PLAN_STUDIO_DESIGN_SCALE.md)).
**See it:** [mocks/studio-formwork-system-mock.html](./mocks/studio-formwork-system-mock.html) shows every
rule on every Studio screen (Build, Design, Mapping, library, new form, settings, publish, narrow width)
plus a sheet of every control in every state. Its CSS uses the real token names below.
**Scope:** `final*` components only. Legacy (non-`final`) components are out of scope.
**Supersedes:** v1 of this file (it baked in an unpicked direction), `archive/DESIGN_SYSTEM_ASSESSMENT_AND_DIRECTION.md`
and `mocks/STUDIO_FORMWORK_DIRECTION.md` (the proposal this adopts).

---

## 0. The rules on one page

1. **Two systems, one wall.** Forms people fill in use `--c-*` theme tokens. The Studio uses
   `--c-studio-*`. A component reads one family, never both (§1).
2. **Every look means one thing** (§2). Tabs mean "where you are", a segmented control means "pick a
   value", solid teal means "do the main thing". Never borrow a look for a different job.
3. **Every screen is built the same way** (§3): top bar → rail → pane header → groups → rows.
4. **Never type a raw value** for font size, weight, color, radius, shadow, z-index, transition or font
   family in Studio CSS. Use a token (§4). Spacing comes from the scale, chosen by relationship.
5. **Use a pattern before you invent one** (§5). If the one you need is missing, add it here in the
   same PR, then build it.
6. **The form is the colorful thing.** Studio chrome stays neutral grey and white. Teal marks only the
   main action, the current selection and focus.
7. **13px is normal Studio text; nothing is smaller than 11px. Sentence case everywhere**, never
   `text-transform: uppercase`.
8. **Every interactive thing has all its states** (§6), and loading, empty and failed never look alike.
9. **Say what really happened** (§7): Saved, Applied, Published and Live are different words.
10. **Show, don't list.** When options differ in how something looks, show a small picture of each
    (picture tiles, 5.24) instead of a dropdown.
11. **Restyle, never redesign, what's already built.** Existing features keep their controls, control
    types, options, labels, menus, flows and behavior (§5.0). The meaning map (§2) decides **new** controls;
    it is never a reason to swap an existing one. Only the plan's approved-changes list and the component swap
    ([IMPL_PLAN_STUDIO_COMPONENT_SWAP.md](./archive/IMPL_PLAN_STUDIO_COMPONENT_SWAP.md)) may go further.
12. **Salesforce components first** (owner 2026-11-01). Buttons, icon buttons, text, number, search,
    checkbox and toggle inputs, dropdowns, sliders and text areas are `lightning-*` base
    components, styled only through their `--slds-c-*` hooks. Button groups are always our `finalButtonGroup`
    and picture tiles our `finalPictureChoice`. Hand-build a control only for what's on the swap plan's
    Keep list (cards and tiles, list rows, drag and drop, custom search lists, specimens, the top bar,
    color pickers with live recolor, the rule date & time box, grouped font dropdowns, the SOQL box, dashed add places).
13. **Done means deployed and looked at** on `/apex/FinalStudio` and the LEX tab, with a respondent
    theme switched to prove the wall held (§10).

## 1. Two systems, one wall

| | Respondent (published forms, the preview) | Studio (the builder and admin screens) |
|---|---|---|
| Tokens | `--c-*` (about 70), made only by `finalThemeEngine`, applied only at `finalPageFrame` | `--c-studio-*`, declared only in `finalStudioStyles.css` |
| Who decides the look | The form's theme | This document |
| Type sizes | `--c-fs-*` roles in `finalPageFrame.css` | `--c-studio-fs-*` roles (§4.2) |
| Full contract | [ARCHITECTURE_LAYOUTS_THEMES.md](./ARCHITECTURE_LAYOUTS_THEMES.md) §3 | This document |
| Guard test | `finalPageFrame/__tests__/typeScale.test.js` | `finalStudioStyles/__tests__/studioScale.test.js` (§10) |
| Components | `finalPageFrame`, `finalFormViewer`, `finalFormHeader`, `finalSubmitBar`, `finalLayoutZones`, `finalSectionRenderer`, `finalElementRenderer`, `finalAfterSubmit`, `finalGuestHost`, `finalLookup`, `finalAddressSearch`, `finalFileUpload`, `finalFormHighlight`, `finalNav*` | Everything else under `final*` |

**How the wall holds** (verified in-org 2026-09-06, archive/STUDIO_COLOR_CONSISTENCY.md): the name sets don't overlap,
and `finalPageFrame`'s wrapper resets `color` and `font-family` to theme tokens.

- A respondent component never imports `c/finalStudioStyles` or reads `--c-studio-*`.
- A Studio component never reads `--c-*` theme tokens, except inside a specimen (§8).
- The preview is the real respondent renderer. Never restyle it from Studio CSS.
- A new themeable form property follows ARCHITECTURE §6, never this document.

## 2. The meaning map (the heart of the system)

Each visual treatment means exactly one thing, everywhere. Someone who learns a look once can read
every screen.

| Treatment | Means | Rule |
|---|---|---|
| **Underlined tab** | Where you are | Use when choosing it **replaces what's below** with a different set of controls or content: new screens only; no built control uses it today. |
| **Picture tiles** | Pick a look | Use when the options **differ in how something looks** (appearance, button position, layout, progress style, tab style, density). A small drawing of each option plus a short name; a tick on the chosen one. Today's Appearance picker is the reference. |
| **Segmented control** (joined buttons, chosen one solid teal) | Pick a value | Use when choosing it **changes a value** and the content stays the same kind: preview device, Simple / Advanced design. 2–4 short options; more → a select. |
| **Solid teal button** (alone) | Do the main thing | At most **one per area** (top bar, dialog footer, page header). Everything else is secondary or quiet. |
| **Teal edge inside the item** | Selected | Rows get a 3px leading bar plus an accent-surface fill; cards get a 1px inset teal ring plus a check badge. Never shown by bold text alone. |
| **Ring outside the item** | Keyboard focus | 2px `focus` outline, 2px outside (−2px inside a scrolling bar such as tabs). Shows on top of selection; the two never replace each other. |
| **Strong grey edge** (`border-strong`) | You can type or choose here | Every input, select, textarea and secondary button. 3:1 against white. |
| **Soft line** (`border`) | Layout separator | Between panes, under headers, after group titles. Never around a control. |
| **Faint line** (`border-subtle`) | Rows inside one list | Table rows, column lanes. |
| **Dashed outline** | A place to add or drop | "Add a section", "Add a record", upload targets, drop gaps. |
| **Shadow** | Visual depth | `shadow-1` separates a panel from its workspace. Menus use `shadow-2` and dialogs use `shadow-3`. |
| **Neutral grey surround** (`workspace`) | Behind the form | People judge their form's colors against it, so it is never tinted. |

**Existing controls keep their type** (owner 2026-11-01). The top bar's Build/Design switch stays a
joined pair with the current mode filled teal; it's the one solid-teal control that isn't an action.
Simple / Advanced design stays a pressed-button pair, the library's Show filter stays a select, and the
settings drawer keeps one section at a time. For a **new** control, when the case is unclear, ask: "does the content below get replaced?" Yes → tab. No → is there a look worth
drawing? Yes → picture tiles. No → segmented (2–4 short options) or a select (more, or text only).
Settings that are only strengths (Subtle / Medium / Strong) stay segmented.

## 3. Hierarchy: every screen is built the same way

```
Top bar (56px)      back · form name · [version ▾] · [Build|Design] · save status ··· undo redo · settings ▾ · [Actions ▾] · [Publish]
                    (today's top bar, unchanged except styling)
Rail (72px)         icon + 12px label per tool; selected = leading teal bar
Pane header (56px)  Title (14 strong) / optional meta line (12 weak) ········ [icon actions]
  Sub-bar (44px)    optional, for pane-level switches (e.g. Simple | Advanced design)
  Body (16px pad)   Group title (13 strong) ───────── hairline ──── [quiet action]
                      Label (13) / control (32px) / help or error (12)   ← 4px apart
                      next row                                           ← 16px apart
                    next group                                           ← 24px apart
```

- **Every pane header is 56px**, the same as the top bar, so the lines under all panes line up.
- **The inspector header stays as it is today** (the question's label as the title), restyled only.
- **Tools pane works as today:** picking a question swaps the field list (with its rail) for the
  question's inspector; "‹ Fields" goes back.
- **Group titles are plain words with a hairline**, never numbered: groups aren't steps.
- **Dialogs follow the same order:** header (16px title + meta + close), optional tab bar, body
  (24px padding), footer (help on the left, buttons on the right, primary last).
- **Pages** (library) use a 20px title with the page's one primary action on the right.

## 4. Foundations: Studio tokens

All values live in `force-app/main/default/lwc/finalStudioStyles/finalStudioStyles.css`. Every Studio
stylesheet with native controls starts with `@import 'c/finalStudioStyles';`. Wrappers with no native
controls (for example `finalFieldPicker` around `finalTypeahead`) don't need it. Sizes are px.

### 4.1 Color (these exist today; add one only with a reason written here)

| Job | Tokens |
|---|---|
| Surfaces | `--c-studio-surface` #fff (panes, dialogs), `-surface-subtle` #f7f9fa (rail, structure, table headers, dialog footers), `-workspace` #eef2f3 (behind the preview and around the app), `-hover` #e9eff1 |
| Text | `--c-studio-text` #172733, `-text-weak` #516372 (help, meta; passes 4.5:1 on every Studio surface) |
| Lines | `-border-strong` #74838d = control edge; `-border` #d9e2e6 = layout separator; `-border-subtle` #e5ebee = rows in a list (§2) |
| Accent | `-accent` #087568, `-accent-hover`, `-accent-text` #095e56, `-accent-surface` #e3f5ef (selected fill), `-on-accent` |
| Authoring icons | `-info-text` #315a98 on `-info-surface` #eaf1ff, `-violet-text` #6844ac on `-violet-surface` #f1ecff, `-accent-text` on `-accent-surface`. The folded mark uses `-mark-fold` #92ead1. |
| Focus | `-focus`, `-focus-halo` |
| Feedback | `-error`, `-error-text`, `-error-surface`, `-error-border`; `-warning-text/-surface/-border`; `-success-text/-surface`; `-info-text/-surface` |
| Overlay | `-overlay` (modal scrim) |
| Structure | `-canvas*` tokens retire in the Build slice: the structure list uses the normal tokens above |

Pick a color by meaning, never by matching a hex.

### 4.2 Type (owner rulings: 13px base, sentence case)

| Token | Size | Role |
|---|---|---|
| `--c-studio-fs-caption` | 11px | Badges, counts. The floor. |
| `--c-studio-fs-small` | 12px | Help, meta lines, rail labels, table headers. Never an input value or a primary label. |
| `--c-studio-fs-body` | 13px | **Default.** Labels, input values, buttons, rows, menus, group titles (strong). |
| `--c-studio-fs-subhead` | 14px | Pane titles |
| `--c-studio-fs-title` | 16px | Dialog and drawer titles, empty-state headings in large areas |
| `--c-studio-fs-display` | 20px | Page titles (library, full-window creation) |

- **Weights:** `--c-studio-fw-regular` 400, `--c-studio-fw-strong` 600. Buttons and tabs are always
  strong, so selecting one never changes its width.
- **Line height:** `--c-studio-lh-tight` 1.25 (titles, one-line controls), `--c-studio-lh-body` 1.45.
- **Fonts:** `--c-studio-font` (system stack) and `--c-studio-font-mono` (API names, SOQL).
- Pick by role, never by nearest number. If navigation doesn't fit at 12px, fix the layout.

### 4.3 Space: 4px grid, chosen by relationship

`--c-studio-space-1` … `-8` = **2, 4, 8, 12, 16, 24, 32, 48** px. `--c-studio-space-lg` (24) stays as
an alias. 2 is for optical fixes and tight insets only.

| Relationship | Space |
|---|---|
| Label to its control; control to its help or error; title to its meta line | 4 |
| Icon to its label; buttons side by side; related inline controls | 8 |
| Group title to its first row | 12 |
| Between settings rows; pane padding; gaps between cards | 16 |
| Between groups; dialog padding; library page padding | 24 |
| Page gutters, empty-state breathing room | 32–48 |

### 4.4 Size, shape, depth, layers, motion

| Token | Value | Use |
|---|---|---|
| `--c-studio-control-h` | 32px | Every input, select, button, segmented track, selectable row. A minimum, never a clipping box. 44px on coarse pointers. |
| `--c-studio-bar-h` | 56px | Top bar and every pane header |
| `--c-studio-radius-sm` | 4px | Badges, small swatches, thumbnail art |
| `--c-studio-radius-md` | 8px | Controls, buttons, rows, cards, menus. Inside a padded track: `calc(md − gap)` |
| `--c-studio-radius-lg` | 12px | Dialogs, drawers, the app frame |
| `--c-studio-radius-pill` | 999px | Toggles, round markers. Never buttons. |
| `--c-studio-shadow-1` | `0 1px 2px rgb(23 39 51 / 5%), 0 4px 14px rgb(23 39 51 / 4%)` | Panels, library and creation cards |
| `--c-studio-shadow-2` | `0 10px 24px rgb(15 23 42 / 12%)` | Menus, popovers, dropdowns |
| `--c-studio-selected-ring` / `--c-studio-selected-bar` | `0 0 0 1px` accent / `inset 3px 0 0` accent | Selected: the ring around a card, the leading bar on a row or rail tab (§2) |
| `--c-studio-shadow-3` | `0 20px 48px rgb(0 0 0 / 28%)` | Dialogs, drawers (the old `--c-studio-dialog-shadow` alias is gone) |
| `--c-studio-z-raised` / `-dropdown` / `-menu` / `-drawer` / `-action-dialog` / `-backdrop` / `-modal` / `-popover` | 2 / 20 / 30 / 1000 / 1100 / 9000 / 9001 / 9500 | Today's numbers, named. Check the real stacking context before trusting one. |
| `--c-studio-duration` / `--c-studio-ease` | 150ms / `ease` | State changes only (hover, toggle knob, width). Never focus or errors. |
| `--c-studio-drop-before` / `-drop-after` / `-drop-target` | 2px accent line above / below; 1px accent ring + 8% accent tint | Drag and drop: where an item will land, and the box it lands in. |
| `--c-studio-ring-focus` / `-ring-error` | `0 0 0 1px` focus / error | A hand-built field's edge when focused or wrong (5.3), beside its edge color. |
| `--c-studio-z-behind` | -1 | Decoration painted behind its own box (the preview stage's hatching). |
| `--c-studio-duration-long` | 1600ms | A tint that fades after a jump (the setting a Design search lands on). Nothing else. |
| `--c-studio-swatch-edge` / `--c-studio-swatch-ring` | `inset 0 0 0 1px rgb(15 23 42 / 22%)` / `0 0 0 2px` surface, `0 0 0 4px` accent | Color chips (5.27): a see-through edge that shows on any color, and the chosen chip's ring. |

Every component that animates honors `prefers-reduced-motion: reduce` (instant). The bundle carries
one shared rule; shadow DOM means it only reaches components that import the bundle.

## 5. Patterns: one recipe each

### 5.0 Kept as they are (restyle only)

These already work the way the owner wants. Migration changes their tokens (type, color, lines, corners)
and ALL CAPS text, never their controls, options, layout, flow or behavior. **Anything built that isn't in
this table follows the same rule.**

| Surface | Stays | May change |
|---|---|---|
| **Top bar** (`finalFormStudio` `st-bar`) | Everything: back, form name, version dropdown or chip, the Build/Design joined switch (current mode filled teal), save status text and Retry save, undo/redo, settings icon menu, Actions dropdown (Clone, Export, Import, Delete form), Publish with its labels, progress and error lines | Font sizes (11.5/12.5 → 12/13), weight 700 → 600, radius, borders, heights |
| **Tools pane** (`finalFieldPalette` ↔ `finalPropertyPanel`) | The swap between field list and inspector, "‹ Fields" back, the rail inside the field list, every inspector setting | Rail labels 9.5 → 12px; restyle only |
| **Preview stage toolbar** | Desktop / Tablet / Mobile, phone widths, zoom, expand | Drawn with the segmented recipe |
| **Design panel** | Simple / Advanced design pressed pair, every setting and its values | Restyle; picture tiles for settings with a look (approved, 5.24) |
| **Settings drawer** | Opened from the settings menu, one section at a time | Restyle |
| **Forms library** | Columns, Show select, text, actions | Restyle |
| **Mapping and dialogs** | Layout, steps, pickers, focus and close behavior | Restyle |
| **Appearance picker** (`finalPropertyPanel` `pp-looks`, PR 422) | Every tile, the wide default tile, grid, radiogroup keys, what each tile writes | Colors, type sizes, corner radius; it becomes the shared picture-tiles recipe (5.24) |
| **New form flow** (`finalCreationGallery`) | The steps and how each moves on: kind → layout (or template) → theme → details → Create form; cards that advance on click; the live preview on the last step | Wording (sentence case, no em dashes or arrows in labels) and restyled cards, headers, Back and Close |
| **Page switcher** (`finalBuilderCanvas` page chips) | One page shown at a time; drag a question onto a page; remove a page; add a page; the only page can't be removed | Restyled chips and × (color, size, hover) |
| **Remove (×)** on pages, sections and questions | Always visible, one click, no confirm, Undo restores, focus moves per the keyboard spec | Drawn as a quiet 24px icon button: weak grey, turns error red on hover |
| **Drag and drop, placement rules, keyboard paths** | Exactly as today ([BUILDER_KEYBOARD_SPEC.md](./specs/BUILDER_KEYBOARD_SPEC.md)) | Nothing |


Shared styling lives in the bundle as classes plus base-component hooks. Add a new LWC only when
markup **and** behavior repeat. New components stay in the `final*` family.

| # | Pattern | Contract | Used by |
|---|---|---|---|
| 5.1 | **Button** | 32px, 12px side padding, radius-md, strong 13px. **Primary**: solid accent, one per area. **Secondary**: surface + `border-strong`. **Quiet**: no edge, `accent-text`, accent-surface on hover. **Destructive**: secondary with error text and edge; solid error only inside a confirm. Icon 16px, 8px gap. Busy: spinner + label kept + that button disabled. `lightning-button` gets the same look through `--slds-c-button-*` hooks. | All |
| 5.2 | **Icon button** | 32×32 (44 on touch), no edge, weak icon, hover surface. Always an `aria-label`. | Top bar, pane headers, dialogs |
| 5.3 | **Control** | Input, select, textarea, combobox: 32px, 12px padding, `border-strong`, radius-md, body text. Invalid: error edge + error surface + message below. Disabled: subtle surface, readable text. `lightning-input` / `-combobox` / `-textarea` via `--slds-c-input-*` hooks (their native 32px already matches). | Everywhere |
| 5.4 | **Settings row** | Label above control, 4px; help or error below, 4px; rows 16px apart. A binary setting is a **toggle row**: label left, switch right. | Inspector, Design, settings drawer, theme creator |
| 5.5 | **Group** | Title (13 strong) + hairline to the right edge + optional quiet action at the end. 12px to the first row, 24px between groups. **No numbers, no boxes.** | Inspector, Design, drawers |
| 5.6 | **Tabs** | Underline 2px accent on the selected tab, `accent-text`; others weak; all strong weight. `role=tablist`, one tab stop, arrow keys move. | New screens |
| 5.7 | **Segmented (button group)** | **Always `finalButtonGroup`** (owner 2026-11-01): never hand-made, never `lightning-radio-group` buttons. **Joined buttons in one box, the chosen one filled solid teal** with white text (owner 2026-11-02: the look of the Build/Design switch and the preview toolbar). `stretch` fills the row (inspector rows). Fires `change` with `detail.value`; Tab moves between buttons. `aria-pressed`, 2–4 options, fits on one line. An option that isn't built yet is a **disabled segment plus a help line naming it** ("Table and Tiles are coming soon."), never a hidden or silently ignored choice. Tiles is the one left today ("Tiles is coming soon."). | Preview device, phone width, zoom, Simple / Advanced design |
| 5.8 | **Toggle** | 32×18 switch, accent when on. Label is the setting's name; no "On/Off" text unless the label is ambiguous. | Settings |
| 5.9 | **Rail** | `finalStudioRail` only. 72px wide, 20px icon over a 12px label, never smaller. Selected: accent surface + 3px leading bar, `aria-current`. | Build, Design |
| 5.10 | **Selectable row** | 32px row, icon + label, radius-md. Selected = accent surface + 3px leading bar + accent icon. | Palette, structure, mapping records, menus |
| 5.11 | **Selectable card** | Surface, `border`, radius-md; hover → `border-strong`; selected = accent edge + 1px inset accent ring + check badge top-right. Art inside is a specimen (§8). | Themes, layouts, templates, "What are you creating?" |
| 5.12 | **Add place** | Dashed `border-strong`, accent-text label with a plus. Hand-built (a `lightning-button` can't be dashed), so it is on the Keep list. Drop targets use the same outline while dragging. | Structure, mapping, uploads |
| 5.13 | **Structure pane** | Today's structure pane, restyled only (§5.0): dashed question cards with their grey bar, page chips, section headers, always-visible ×, drag and drop. Reads the shared Studio tokens (the private `--c-studio-canvas*` set is retired); section titles in sentence case. Its dashed cards are a kept exception to "dashed = add or drop". | Build |
| 5.14 | **Preview stage** | Pane header with title, device segmented, expand icon. Body on `workspace` grey, 24px padding, form sheet centered. "Test answers stay in the preview." The body is the preview's **one scroll box**, both directions, filling the pane under the toolbar (at most one screen tall where the page scrolls instead, with no space under it): the form's sticky strips pin right under the toolbar, as they pin at the top of the screen on the live site. Never put another scroll box (`overflow` other than `visible`/`clip`) between the form and that box, or nothing sticks (DEFERRED 74). | Build, Design |
| 5.16 | **Picker** | `finalTypeahead` is the one searchable select. Visible label; keyboard-active option looks different from the chosen one; loading, empty and error states; Escape closes the list before the dialog. | Object, field, font pickers, mapping |
| 5.17 | **Dialog / drawer** | For **new** dialogs (existing ones keep their behavior, §5.0). `finalStudioDialog` is the one shell (§3 order). Initial focus on the first field (or primary button), focus kept inside, returned to the trigger on close, Escape closes, busy state, dirty dismiss confirmed **inline** ("Discard your changes?"). Never `lightning/confirm` (it hangs in the VF Studio). Variants: standard 560, wide 1000, full window, drawer 420 from the right. **One short question or notice:** `finalStudioActionDialog` with `action="ask"`; focus lands on the safe button. Use it when leaving a field can also close the panel the field is in. | Every overlay, including creation |
| 5.18 | **Menu** | Surface, `border`, radius-md, `shadow-2`, 32px items, `role=menu`. | Settings menu, Actions |
| 5.19 | **Feedback** | **Field error**: under the control, keeps the typed value, says how to fix it. **Notice**: success (no edge), warning and failure (with edge), with an action when there is one. **Page error**: top of the area, with Retry. Toast only for things that happened off-screen. Applies to new messages; existing messages keep their wording. | All |
| 5.20 | **Loading / empty / failed** | Loading: spinner + "Loading Contact fields…" + skeleton lines. Empty: heading + one line + the action that fills it ("No conditions yet / Add a condition"). Failed: what went wrong + Retry. Three different messages, always. | Every list and panel that loads |
| 5.21 | **Data table** | Header: subtle surface, 12px strong weak text, sentence case. Rows: body, `border-subtle` between. Technical names in mono 12px weak under the friendly name. Row actions right-aligned, quiet. Long text wraps, never clips; the table scrolls sideways inside its own frame. | Library, mapping, submission reader |
| 5.22 | **Badge** | 20px tall, 4px corners, 11px. Neutral (workspace grey), on (accent surface + accent text), warning (warning surface + text: "Not finished") or success (success surface + text: "Ready"), the last two for a thing's status only (owner 2026-11-02). Sentence case ("Added", "2 columns", "Live: version 2"). | Palette, structure, library |
| 5.24 | **Picture tiles** | Shared component `finalPictureChoice` (extracted from the Appearance picker, no visual change). `role=radiogroup`, one tab stop, arrow keys move. Each tile: drawing (64×32, weak lines, accent for the part that changes) over a 13px strong name; optional 12px description; selected = accent edge + accent surface + tick badge. Grid of 2 (inspector), 3 (short sets) or auto-fill cards (large pickers like layouts and themes). Wide tiles (drawing beside a name and a description) sit side by side when each gets 240px; they also carry choices about **what something does** when a drawing explains it, like Mapping's Always create / Find or create and Use it / Update it (owner 2026-11-02). Falls back to a select above about 6 options or when an option has no look to draw (Corner rounding's 8 shapes are the exception: 4 to a row). **Design's tiles** are drawn from data (`c/finalDesignArt`: a 56×36 drawing per option; grey parts take the tile's ink, accent marks stay accent) and sit 2, 3 or 4 to a row by how many options there are. **Eight** is the new-form layout picker: one row when its `pc-row` container is 760px or wider, else 4 to a row (owner 2026-11-14). Strengths (Subtle / Medium / Strong) stay a segmented switch (`finalButtonGroup`), never pictures. | Appearance, Design dropdowns with a look (5.24 list), layouts, themes |
| 5.25 | **Plain summary** | One sentence that says what the selected thing will do, written from its current settings and rewritten as they change ("Looks for an Account that matches… If not, it creates a new one."). Box: `surface-subtle` fill, `border-subtle` edge, radius-md, 12px 16px padding, 16px weak lines icon, body text with a strong lead-in ("In plain words:"). First thing in the pane body, 24px above the first group. Neutral only: it describes, never warns (warnings are notices, 5.19). | Mapping record |
| 5.26 | **How it works** | `finalHowItWorks`: an info icon right after a dialog's title (the dialog's `heading-end` slot). Hover, keyboard focus or a click opens a small floating panel (surface, `border`, radius-md, `shadow-2`, 22rem) with up to 3 steps: 40px drawing (weak lines, accent for the part that matters) + 13px strong title over a 12px weak line. Moving away, Tab out or Escape closes it; Escape never closes the dialog. Never a strip that can be dismissed for good (owner 2026-11-04). Only for screens whose idea isn't obvious; never a substitute for clear labels. | Mapping, Autofill rule |
| 5.27 | **Color with presets** | `finalColorControl` with `presets`: label, then one grid of 28px color chips (36px targets), 8 to a row; the chosen one gets a 2px surface gap and a 2px accent ring. A preset too pale for this theme (under 3:1 on the card) stays in the grid, faded to 35% with no slash; a click or focus says why (owner 2026-11-04). Then the color box and its hex together, and how readable it is as a badge in plain words ("✓ Button labels: easy to read", "…: hard to read"); the contrast numbers are on hover, never on the badge. | Accent (Simple, Brand) |
| 5.28 | **Change status** | One line under a pane's mode switch: a neutral badge with the count ("1 change"), weak 12px words for where they are ("from the theme · 1 in Advanced design"), and the action at the end ("Reset all"). Replaces counters in tinted boxes and banners. | Design |
| 5.29 | **Group title** | A collapsible group inside a pane: chevron, 13px strong name, a hairline filling the rest of the row, and the group's own quiet "Reset" at the far end when it differs (its full name for screen readers). A titled section that doesn't collapse uses the same name + hairline. | Design (Advanced groups, Theme and layout, Accent color) |
| 5.30 | **Technical name** | An object's or field's API name, shown quietly under its friendly name: mono (`--c-studio-font-mono`), 12px (`fs-small`), `text-weak`, one line with an ellipsis in lists (wraps in the inspector). The friendly name always leads: copy and headings say the object's **label** ("This Job Application", "Show Case records where"), never its API name; the API name appears only as this quiet second line (DEFERRED 62, owner 2026-11-15). Same rule as the data table's technical names (5.21). | Build fields list, related-list picker (`Child.LinkField`), related-list inspector's Child records |
| 5.31 | **Translation editor** | The Translate screen (`finalTranslatePane`, refreshed 2026-12-16): the translation list (55%) beside a live preview of the current draft (45%; the preview hides when the screen is narrower than 820px). **Head:** "English → French ▾", where the language name is a button that opens the Languages panel (360px, max; default language listed first and static, one selectable card per language with its count, a thin progress bar and "N missing · N changed in <default language>", then Add a language, the "Show a language menu on the form" toggle and Remove; Esc or a click outside closes it). Beside it a primary **Next missing** button (then **Next to check**, then a disabled **All done**) that opens, scrolls to and focuses the next text. Under it a progress bar with "N / N translated" (`role=progressbar`). **Tools:** All / Needs work / Done as pressed-state tabs with counts, and a search icon that opens a search field (Esc closes and clears it). **List:** one collapsible group per header, page, section, question or button set: a 28px tone badge with the group's line icon, its name, its type ("Question", "Matrix", "Choice", "Section"), then "done/total" with a dot (a check when complete) and a chevron. Each row is two columns (39 / 61): the English text with its kind under it, then the translation field (a native text input; `lightning-textarea` over 80 characters; `lightning-input-rich-text` for formatted text). Status shows on the field itself: Missing and Check fill the field with the warning surface and an amber dot or warning icon, Done shows a check; the status word stays for screen readers. A changed default-language text adds "<Default language> changed since this was translated" and a quiet "Still correct". The optional shared labels sit behind one disclosure at the end ("Optional. These labels use Salesforce defaults and don't count toward completion."). **Preview:** a "Live preview" bar with Restart and a Fit / Phone pair; it shows the form in the language being edited, with the respondent's language menu hidden; selecting a question there jumps to its translation. Removing a language asks inline (5.17). Typing commits on blur or after a 500 ms pause, never per keystroke. | Translate |

| 5.32 | **Settings page** | The org-wide Final Settings tab (`finalSettings`): no page title of its own (the Lightning page header already says "Final Settings"), a one-line weak subtitle, then a `border` frame holding `finalStudioRail` (one entry per settings area) beside a pane with the 56px pane header. Body: groups (5.5, titles are `h4`), numbered setup steps as an `ol` with real markers (SLDS removes them) whose bold UI names come from data runs, never inline template markup (the LWC compiler drops the space beside it). Actions: the test action secondary, Save primary and last. Notices (5.19) carry an icon (`utility:success` / `error` / `info`); a field's own problem goes on the field, never the notice; a read-only view uses the info tokens. | Final Settings (Address search) |
| 5.33 | **Narrow Editor / Preview** | Under 700px of **workspace** (the Studio's own box, measured with a ResizeObserver; never the window), Build and Design show one half at a time behind a 44px tab bar under the top bar: Tabs (5.6) "Editor | Preview", `aria-label` "Editor or preview", Left/Right/Home/End move and select, default Editor, the choice survives Build/Design switches. Editor = the rail as a **horizontal strip** (`finalStudioRail` `orientation="horizontal"`: same tabs in a row, scrolls sideways, selected = 3px bottom bar instead of the leading bar) over the tools / structure (Build) or the design pane. Preview = the preview stage full width, with no Expand control (the tab does that job). The hidden half stays mounted (`display: none`, never `lwc:if`) so test answers, the selection and unapplied edits survive; clicking a question in the preview keeps you on Preview and puts a small accent dot (plus a polite "<question> selected. Open Editor to change it.") on the Editor tab until you open it. The tab bar is sticky (the preview toolbar docks under it, each tab remembers its scroll), Publish sits at the end of the top bar's first row, "Collapse tools" is hidden and ignored, and a horizontal rail that overflows fades at its trailing edge. 700px and up is the layout it always was. Translate and read-only history are untouched. | Build, Design |
| 5.34 | **Record status panel** | `finalMappingStatus`: a `lightning-card` on a record page (icon `standard:record_update`, title "Record updates", a bare refresh icon in its actions slot) that says what background work did to this record. Top row: a status badge (5.22: success for Done, warning for Failed, neutral for everything else), then weak 12px "Last run <date> · N attempts". One body line in plain words under it. Failed adds a failure notice (5.19) led by a strong "Why it stopped" over the stored message (wraps, never clips). The one primary button ("Retry mapping") shows only when the server says this person may press it, with weak help beside it ("Fix the cause first, then run the steps again."); without the permission a weak line says who to ask instead. What the work touched is a list (5.21 rows: "Step N · Object" weak on the left, the record name as a link on the right). Loading, failed-to-load and loaded are three different looks (5.20). Studio tokens only. | Freeform submission and survey response record pages |
| 5.35 | **Formula editor** | The Edit formula dialog (`finalFormulaEditor` in `finalStudioDialog` size large, Apply / Cancel, the unapplied-changes guard; mock: mocks/formula-editor-mock.html). Two columns (a 17rem aside on the right; one column under 48em). Left: a bar of two `lightning-button-menu`s (Insert question, listing "Label · Kind · Name" so the author sees which name it inserts; Insert operator), the formula in a native mono `slds-textarea` (native so inserts land at the cursor), then Check syntax (secondary) with its status line beside it (`role=status`: weak "Not checked yet.", success "✓ No syntax errors", error text for a problem, naming operators as typed: "operator '+'", never the engine's ADD()), then a "Try it" group (5.5): one control per question the formula reads (number, date, tick box, dropdown, choices or text, starting from the preview's answers); another calculated answer it reads is replaced by the questions behind it, and shows its own worked-out value read-only (label, then the value in a control-height box on `surface-subtle` with a `border` edge); then the result in the plain-summary box (5.25), value strong, `#Error!` in error text with the reason under it. Aside: "Functions" title, a category dropdown, a `role=listbox` function list (selectable rows 5.10, roving tabindex, Up/Down/Home/End, Enter or double-click inserts), "Insert selected function", then the selected function's syntax (mono) and one-line description. Footer start: weak "Salesforce checks this formula again when the form is submitted." The inspector shows the formula read-only (mono on `surface-subtle`) with "Edit formula", the quick check line, and the preview's result in a plain-summary box. | Build (calculated answers) |
| 5.36 | **Forms Home cards** | Three separate App Builder cards for a Lightning App/Home page (`finalHomeHeader`, `finalNeedsAttention`, `finalHomeFormsList`), each a white card with the Studio border and large radius, stacked 12px apart; chrome stays grey and white, teal only on the main action, the chosen tab and focus. **Header:** greeting as the page's h1, then the date and, when a Needs attention card is on the page, "N things need you" (heard over the `FormsHome__c` message channel; alone, just the date). "Find a form" is an ARIA combobox (`finalFormFinder`: 250ms debounce, 2+ letters, first match already highlighted so Enter picks it, Up/Down wrap, Escape closes only the list); its popup wears the menu look (5.18) and is up to 28rem wide so long names read in full. **Needs attention:** live forms only. A row is a severity tile (error = red, warning = amber; always an icon plus a hidden "Problem:/Warning:" word, never colour alone), the form name, a success Live badge (5.22), one plain-words reason and ONE secondary button whose aria-label names the form (and says "opens in a new tab" when it does). One setting that affects many forms is ONE row ("Autofill E2E and 35 other public forms"), never a wall of identical rows. Over the row limit: "Showing 5 of 39." with "Show all 39" / "Show fewer". Empty: success icon, "Nothing needs you", one line (5.20). **Your forms:** tabs (5.6) "My drafts" (with its count, read as "My drafts, 78") and "Recently edited" over a data table (5.21) with FIXED columns (min 940px, scrolls sideways) so the tabs line up; rows match the Forms tab: the kind's hand-drawn icon tile (form blue, survey violet, freeform teal), the kind chip, and a status pill in the Forms tab's version colours ("Draft" and "Live + draft" sand, "Live" green); "Showing 8 of 78. View all forms for the rest." under the table when rows are left out; a quiet refresh that fails keeps the list on screen. A name opens Studio in a new tab, as does a click anywhere on the row. **Latest responses** is not a component of ours: it is the standard Salesforce Dashboard component (`desktopDashboards:embeddedDashboard`, dashboard `Latest_Responses`, height 640) placed between Needs attention and Your forms. **Page title:** Lightning's own title bar (tab name + icon) is hidden on this page only (`FormsHomeStyles` static resource, loaded by the header; scoped to a page that contains the header, so other tabs keep theirs), because the greeting is the title. | Forms Home page |
| 5.37 | **People picker** | `finalUserPicker`: choose several Salesforce users. A `finalTypeahead` box that searches as you type and empties after each pick, then the chosen people as rows in one hairline box (name, email under it, a bare × named "Remove <name>"). Someone who can no longer get email stays listed with the reason in the error colour until removed. At the limit the box is disabled and says so. | Form settings › Emails, org Settings › Emails |
| 5.38 | **Ordered outcomes** | Design › Finish: picking one of several setups, checked from the top. Three panes side by side, never one narrow strip. **List** (`finalOutcomeList`, 250–284px, under the Simple / Advanced switch and search): a title, one weak line saying how it is read, and rows (5.10) with a 24px round number (accent fill when picked), a strong name, weak 12px lines for the conditions in words and where it leads, and what still needs fixing in the error color. The fallback ("Everyone else") is always last, with a dashed "–"; then the add place (5.12). **Editor** (`finalOutcomeEditor`, 430–640px, full height): the picked name as its title with bare up, down and trash can at the end (not ×, which reads as "close this pane"), each named for its row; then its name, "Use when" with the conditions edited in place (`finalRuleEditor compact`: one line each; All / Any appears with the second condition, numbers with custom logic) and "Then": picture cards (5.11) for the kind of ending, its texts, and one bordered card per option with its switch at the end and its settings under it. **Preview:** the picked ending under a notice strip (5.19) that names it, with "Back to the form". Opening Finish picks the first outcome and shows its ending. Under 1180px of workspace the editor follows the list in one column; under 700px see 5.33. Picking a row brings the editor back to its top (or up into view in one column) and leaves the focus on the row. Conditions save as they are typed, so a half-done one is named on its row, marked in place once the row is picked again, and refused by Publish; one that was only just added is named in weak text, not as an error. | Design › Finish |
| 5.39 | **Insert answer** | `finalAnswerTextEditor`: the platform rich text box, one help line about backup words, then an **Insert answer** `lightning-button-menu` | Texts that can show an answer (DEFERRED #80). The author sees plain `{First name\|there}`, never chips. Picking inserts at the cursor and gives focus back to the text. Names are the respondent labels; a repeated one gets "(2)". Never rewrite the box while the author types in it. A one-line text (the thank-you title) uses `plain`: the same menu, no help line, because the message box under it explains the bar for both. A second group holds fields of the record in the link: "Choose a field…" opens **Insert a field** (`finalStudioDialog` size small), and each field a text shows gets a "Show to people who aren’t signed in" tick under the box. |
| 5.40 | **Move without dragging** | Two controls, one per level (owner picked variant A 2026-12-24; [sketch](./mocks/accessibility-move-mock.html)). **Structure:** the selected page, section, block or question shows one small **Move…** button before its ×, and nothing else; the only page has none. It opens `finalStudioDialog` size small, titled Move “Name”, with only the lists that item needs: Page, Section, Position. They start at the current spot and offer only places it may go (**Before “Phone”** or **At end**; a repeated name gets “(2)”; a page with no fitting section offers “A new section”). **Move** makes one change, so one Undo puts it back. Then focus is on the moved item and a status line says where it went. Cancel, Escape or the same spot change nothing and go back to the button. A place that disappeared meanwhile: say so and stay open. Nowhere to go: one sentence instead of lists. Lists are native `select`s, because `lightning-combobox` is cut off at a small dialog’s edge. **Answer options:** a bare `lightning-button-menu` (⇅) beside the ×, named “Move North”, with Move up and Move down; a move that can’t be made is off. Focus stays on the menu of the option that moved. × stays visible and one click in both; dragging and the arrow keys stay. In a narrow card the button goes under the name. 44px on touch. | Structure, option lists |

**Where picture tiles replace dropdowns** (Design registry `type: 'select'` settings with a visible look):
image fit, corner rounding, mesh, texture, density, pane side, pane width, progress indicator (stepper and
brand pane), small-screen progress, tab style, tab alignment, rail side, button position. Stay as selects or
segmented: intensities (Subtle / Medium / Strong), glass blur, max content width, step access, flow.

**Chosen answers (2026-11-28, DEFERRED 44):** a respondent's chosen or active state paints the readable accent, never raw `--c-accent`: fills with words read the `--c-accent-fill` / `--c-on-accent-fill` pair, lines and dots read `--c-accent-mark` (ARCHITECTURE §3.2). A step still to come is a ring and a reached one a filled dot, the same rule as idle stars. Guard: `finalThemeEngine/__tests__/selectedStateContrast.test.js`.

**Starting value and link tracking (2026-12-01, DEFERRED 56):** the inspector's "Starting value" group (`finalStartingValue`, right after Rules; mock: `mocks/link-prefill-mock.html`) and Settings › Access & invitations › "Where people came from" use no new pattern: a group (5.5), settings rows (5.4) with a toggle (5.8), `finalButtonGroup` for None / Today / A date and the Not ticked / Ticked and Yes / No defaults (5.7), the link tag as a mono technical name with its fixed `q-` in front (5.30), a neutral badge for "Signed in only" (5.22), the plain-summary look for the "fills by field name" fact and the example link (5.25), a warning notice for read-only questions a link can fill (5.19), and `finalFieldPicker` rows for the tracking fields (5.16).

**Survey question polish (2026-12-02, DEFERRED 25):** respondent side only, respondent tokens only. Ranking drags by its `⠿` grip (the only part with `touch-action: none`, so a swipe elsewhere still scrolls); where the item will land is a 2px `--c-accent-mark` line in the gap, and the dragged row dims to 50%. A polite live region says "Beach moved to 2 of 5" after a drag or an arrow press; the arrows are `--c-control-h` square. A chip that turns bold when chosen reserves its bold width with a hidden zero-height copy of its words (`.chip-text::after`, empty alternative text), so nothing moves. Matrix column headings are sticky at the top of the scroll area on the surface they sit on (`--c-sec-fill` over the card colour, made opaque where the browser can). They pin at `top: var(--c-pin-top, 0px)`: a pinned step, tab or top-bar rail strip hands its own height down as `--c-pin-top` (`c/finalStuck` `observePinTop`), so the headings sit under the strip, never behind it. **Any new sticky element inside the content must use `--c-pin-top` too.** Studio: a picture option's row stacks its Label box over an optional "Describe the picture" box (settings row 5.4, label hidden).

**Section style: Plain (2026-12-24, DEFERRED 61):** respondent side only, in Continuous scroll, Wizard steps, Tabbed pages, Side rail and Accordion panels. Nothing is painted around a section, so nothing is inset for it: the header, the page navigation and the questions share one left edge. The viewer decides once (`plainSections.js`, from the three `--c-section-*` tokens) and hands `flat` to the layout, its sections and the header. A thin line (1px, `--c-text` at 18%) parts stacked sections, by the rules in `finalPlainLines`: never before the first or after the last, never beside an authored Divider or Spacer, never between loose questions in a row. A header or a section with a fill, border or photo of its own keeps its padding; so do sections placed side by side. A control moved to the edge reaches 6px past it, so its focus ring clears the words. Fill opacity on top of Plain is still Plain. A folded section keeps no gap under its title, and a loose question hidden by a rule takes no room. Every other Section style draws exactly as before.

**New forms start Plain (2026-12-25, DEFERRED 61):** the layout block of a new form says `sectionDefault: 'plain'`, whichever way it is made (New form, a starter, the AI action). It is how the form starts, not a change: the Design panel shows "Default (Plain)", counts no change, and a theme switch or Reset keeps it. A picked Section style, a fill or a border still wins, and a loose question's own Block style (Card, Boxed) keeps its box. A form without the key draws Card and its panel says "Default (Card)"; a copy or an import looks like its source.

**File uploads (2026-11-25):** `finalFileUpload` is a respondent control using native `lightning-file-upload`, a text attachment list, verified/pending status, Retry, and named Remove actions. It reads only respondent tokens. The embedded `finalUploadSettings` section reuses Studio settings fields/actions and Studio tokens; guest defaults are separate from signed-in restrictions.

### Authoring identity and navigation (2026-12-16)

The Forms library, creation flow, Studio, dialogs, Settings and Answers share the
`finalStudioStyles` tokens. The folded F identifies the workspace. Use
`finalStudioIcon` as decoration beside visible text. The surrounding control owns
the accessible name. Forms use blue document icons, surveys use violet response
icons and freeforms use teal pencil icons. Keep the type in text as well.

- `fw-identity` pairs the mark with page context. `fw-title` aligns an icon and its
  heading. `fw-panel` groups controls on the workspace background.
- Build, Design and Translate keep their labeled mode switch. In compact layouts
  the text stays visible when the icons drop away. `fw-live` identifies the preview.
  The preview and the published experience keep the form's own theme.
- Name and object search narrow the active Current or Archived list. Type counts
  reflect that search. Selecting a type narrows the list further. Clear filters
  retains the current lifecycle view. A full 200-item response shows the limit.
### Icons (owner 2026-12-17)

**Studio icons are our own line drawings, in `finalStudioIcon`. Read this before you add or change one.**

- **Where they come from:** hand-drawn in `finalStudioIcon.js` (`DRAWINGS`), nowhere else. No icon library, no Salesforce fallback: a name without a drawing shows **nothing**, and `finalStudioIcon/__tests__` fails the build first.
- **How to draw one:** a 24×24 grid, one `path` of lines (no fills), keep 2px clear at the edges. The component strokes it 1.8 wide with round ends and corners, in the current colour. Compare it beside its neighbours on the icon sheet before you ship it.
- **One meaning, one drawing.** Every question type in "Add a question" has its own icon (the test checks). Never point a new name at an existing drawing to save time; `ALIASES` is only for true synonyms (`apps` = `build`). Draw a new one.
- **Name by meaning**, not by look or by a Salesforce name: `yes_no`, `opinion_scale`, `attachment`. Callers pass the plain name (`icon: 'yes_no'`), never `utility:`.
- **Tones** (`tone=`): `blue` forms and plain fields, `violet` surveys and survey questions, `teal` freeforms and general inputs (also the default), `sand` warnings, `muted` neutral. Name a tone by its colour.
- **Decoration only:** `aria-hidden`, beside visible text. The button or heading carries the name.
- **Salesforce icons stay on Salesforce controls:** `lightning-button-icon`, menus, pickers, and status icons with a variant (`utility:error`, `utility:warning`) keep Salesforce's own icons.
- **Section-header icons (respondent forms):** 300 of our own drawings, same drawing rules. The drawings are in `finalSectionIcon/drawings.js` (`DRAWINGS`, key to path), which every form loads, so nothing else goes in there. Their names, topics and search words are in `finalSectionIconNames`, which only the Studio loads. The form draws them in the theme accent, sized in em so they grow with the section title (`--c-section-icon-size`, default 1.15em). The saved value is the plain key (`credit_card`): never rename or remove one, published forms use it. A name the set doesn't know (an old `utility:*` pick) draws nothing.
  - **Adding one:** a row in each file, under the same topic. The tests check that both sides match and that keys, labels and drawings are all different. Look at it at 20px beside its neighbours first.
  - **The picker** groups icons by topic in one scroll box, names the chosen one beside "Header icon", and searches word by word ("Emergency contact" works; whole words come first; plurals are fine). The search clears when another section is opened. It is one Tab stop: arrow keys, Home and End move inside.
- **No customer icons** (owner 2026-12-23, DEFERRED #82): we don't take uploads or icon packs, because other people's icons can't be kept to one size and style. If a customer needs a picture we don't have, draw it.
  Below 860px the same items and actions wrap into cards.

The search and filter controls follow the coordinated query and view state in
[Polaris IndexFilters](https://github.com/Shopify/polaris-react/blob/main/polaris-react/src/components/IndexFilters/IndexFilters.tsx).
The narrow layout follows the condensed presentation in
[Polaris IndexTable](https://github.com/Shopify/polaris-react/blob/main/polaris-react/src/components/IndexTable/IndexTable.tsx).
Forms uses one responsive table and keeps filters local to the loaded records.
Saved views and server-wide search remain outside this change.

### Build preview testing

In editable Build, group **Fill sample answers** and **Explain hidden questions** in a second row under the device controls. Let the row wrap at narrow widths. Announce the fill result quietly and keep the button available for newly revealed questions. The switch starts off and remembers only its boolean value in this tab.

Use a short, muted explanation in place of a hidden question. Put page, section, repeat-entry and skipped-screen reasons outside the page sequence. These lines have no inputs, focus stops, progress, validation or mapping details. Keep Studio controls outside the respondent theme.

### Structure notes

Use the respondent label and required marker with the type aligned right. A faint input outline is decorative. Keep Calculated and Not shown on the form tags. Under the question, use short, keyboard-accessible links for destinations, visibility and checks. Show three at first. The +N button names the remaining notes for screen readers. Preserve grid spans, the move shortcuts and the current selection ring.

Describe the applied configuration, including search-only uses and create-only fields. A note targets the exact field, filter, Visibility dialog or Checks control. A storage-only note explains where answers stay and offers Mapping. Keep all of this in Structure.

### Logic across pages

Use two independent disclosure buttons. Each count comes from the same list as the rows. One Visibility entry represents one owner, and Answer checks counts questions with extra checks. Keep Add and Test actions outside the collapsed lists. Show the page number with each owner in form order.

For Add, use a labelled question picker with Continue and Cancel. Jump to the correct page and scroll the card into view before opening the editor. On return, restore the expanded groups and keyboard focus to the original row or Add button. Test your rules explicitly enables hidden explanations and fills only eligible blanks.

### Nosy in Studio

Place the folded page icon and Nosy beside Publish. In Build, Design and Translate, a 300–360px panel docks to the right when the workspace is at least 1280px wide, and the work beside it gets smaller. Tools stays independent. Below that width, use the existing tab strip with Nosy after Editor and Preview; Translate has no Preview tab, because its preview is in its own pane. Under 1760px, Design › Finish uses one column while Nosy is docked. Keep the preview mounted. Nosy never changes the mode by opening or closing: it stays open across the modes and after a reload, and closing it puts focus back on its button. Only an action that needs Build goes there, such as **Edit this rule**, or trying an answer. Read-only history hides Nosy. Only the open preference and Explain hidden questions are remembered for this tab.

Guide me suits the mode: Choose a look in Design, Translate your form in Translate, and in Build it follows the selected question. A guide the person picked stays until they click Guide me, select a question or close Nosy. All guides searches the same eleven topics. A selected Display text or Callout opens the guide for text. Steps name controls exactly as Studio labels them, so renaming a control means updating its step in `finalNosyGuides`. Steps start in the guide’s own mode (`home`, Build unless it says otherwise); from another mode the first step begins “At the top, click Build.” Each guide has one teal action, named for what it opens, and no second link to the same place. The accent card says whether its question is the one selected or an example. Keep steps short and the close action separate. What three steps can’t hold goes in a plain **Good to know** list under the card, one function per bullet. In that card, show the actual controlling answer and distinguish Hidden, Visible and unavailable context. Choice buttons change one preview input immediately. Text boxes are local until **Try in preview**. Move focus into Preview on narrow screens and announce the result. Briefly outline only the requested target, without movement for reduced motion.

## 6. States

| State | Look and behavior |
|---|---|
| Hover | Quiet surface change (`hover`, or `border-strong` on cards). Nothing moves or resizes. |
| Focus | Always visible on every surface, including selected, warning and error ones (§2). |
| Selected | Leading bar or inset ring + accent surface. Looks different from focus. |
| Disabled | Can't be used; label stays readable; say why when it isn't obvious. |
| Invalid | Error edge + error surface + message under the control that says how to fix it. Typed value kept. |
| Busy | Disable the pending action and show its status. Keep unrelated controls available. During respondent submission, lock the answers and navigation until the submitted answers are accepted or returned for correction. During a Studio publish or connected-object write, also lock editor actions that could change the same draft or its field mappings. A locked area that stays on screen fades (Studio: the editing area at the disabled look, opacity 0.6, during a connected-object write) so it doesn't look clickable. Keep keyboard focus inside the active surface. |
| Loading / empty / failed | Three different messages and actions (5.20). |

## 7. Words

- **Sentence case** for every label, heading, button, tab, badge and menu item, in templates and JS.
- **Persistence words:** _Saved_ (draft stored), _Applied_ (dialog edits copied into the draft),
  _Published_ (a version made for respondents), _Live_ (people can reach it, as in "Live: version 3").
  Use them in new copy; never a generic "Success". Existing status text stays as it is.
- **Buttons say the outcome:** "Apply mapping", "Publish", "Create form", "Discard changes". A finished
  action is named with the same verb ("Publish" → "Published").
- **Errors say how to fix it:** "Pick a date after Nov 3, 2026", not "Invalid date". No apologies.
- **Empty states invite the next step:** "No conditions yet. This question is shown to everyone."
- Plain words over jargon; explain a technical term the first time it appears.

## 8. Specimens and other deliberate exceptions

Listed by selector, never by whole file, so the chrome around them still follows the rules.

| Exception | Where | Rule |
|---|---|---|
| Miniature form art | Thumbnails inside `finalThemeCard`, `finalLayoutCard` | Reads respondent `--c-*` on purpose. Frame, name, focus and selection follow Studio rules. |
| Font samples | Sample text in `finalFontPicker` | Uses the font it shows; caption and frame are Studio. |
| The preview | The form inside `finalPreviewStage` | Respondent system. The stage header and grey surround are Studio. |
| Submission reader answers | `finalSubmissionReader` | May use a larger reading size for answers; chrome is Studio. |
| Salesforce object icons | `finalObjectIcon` | Shows the object's own Salesforce icon and color (`getObjectInfo` `themeInfo`), or its first letter on that color when it has no tab. The color is the object's identity, so it never stands alone: a name always sits beside it (owner 2026-11-02). |

Adding an exception = one row here + a comment on the selector naming this section + the selector rule in the guard's `SPECIMENS` map (`studioScale.test.js`), which skips exactly those selectors and nothing around them.

## 9. Accessibility floor

- Text 4.5:1; control edges, large text and focus indicators 3:1, measured against the real background.
- Every action reachable by keyboard; tablists and lists use one tab stop + arrows; dialogs trap and
  return focus.
- Coarse pointers: 44px targets.
- 200% zoom and long names (form names, question labels, API names) never hide an action.
- Reduced motion honored everywhere.
- State never rides on color alone: selection has a bar or check, errors have text and an icon.
- **A group of buttons says everything in its name** (several-answer chips, cards and pictures, instant uploads): label, required, instructions, error. NVDA skips a group's description when Tab lands on a button (heard 2026-12-24).
- **One star per required question.** It sits on the question's label. Salesforce adds its own beside a tick box or switch, so those are not told "required"; their hidden label says it. When the question's label is hidden, Salesforce's star is the only one and stays.
- **No page leaves on a timer.** A thank-you page stays until its button is pressed; Toast & go opens the next page at once. Neither gives people a time limit (WCAG 2.2.1).
- **After a blocked click, one error speaks:** the question you land on, or one you change afterwards. Every other message shows without `role="alert"` (`errorsRole` in `finalElementRenderer`).
- **Focus on a new page goes to its name, never to the box around its questions.** A screen reader reads out all of whatever takes focus. `finalPageFocus` has the pair: `.page-focus-name` (hidden, takes focus) followed by `.page-body` (shows the ring).

## 10. Enforcement and done

**Guard** (built in the foundations PR): `finalStudioStyles/__tests__/studioScale.test.js` scans every
`final*` stylesheet not on the respondent list and fails on: a raw font size, weight, color, radius,
shadow, z-index, font family or transition time; `text-transform: uppercase`; a `var(--c-studio-*)` the
bundle doesn't define; a self-referencing variable; a respondent token read outside a §8 selector;
bundle values that don't match §4. There is no allowlist (emptied and removed 2026-11-11): every Studio
stylesheet passes every rule. Art that draws the respondent form is a §8 specimen, skipped by selector in
the guard's `SPECIMENS` map.

**Before you merge any UI change:**
1. Full Jest suite green.
2. Deploy to `revclouddev`; look at it on `/apex/FinalStudio` **and** the LEX tab, wide and under 700px.
3. Check every state you touched (§6) and the keyboard path.
4. Switch the respondent theme in Design: the form repaints, the Studio doesn't.
5. If you added a pattern or exception, this file changed in the same PR.

## 11. Platform gotchas that bite UI work here

- **LEX leaks global CSS** for generic class names (`.stage`, `.left`). Prefix chrome classes (`st-`, `pp-`, `fp-`).
- **Parent CSS can't reach a child LWC's insides.** Use its `--slds-c-*` hooks or a custom property it reads.
- **`lightning/confirm` never settles in the VF Studio.** Use the inline confirm in `finalStudioDialog`.
- **`container-type: inline-size` on a flex or grid item collapses it.** Give it `width: 100%`.
- **`lightning-formatted-rich-text` overrides `overflow-wrap` on its host.** Set `anywhere` on the host.
- **Long words wrap (2026-12-24, respondent side).** The page frame sets `overflow-wrap: break-word` once and the whole form inherits it; it never changes a width, so do not repeat it. Words that share a flex row with an icon or button need `anywhere` on their own box, but only where the row can spare the room: a short row breaks ordinary words ("Suppor/t"). There, cap the box (`max-width`) or let the buttons wrap below, as ranking rows and Yes/No do. The platform radio and checkbox groups need `word-break: break-word` on the host.
- **Synthetic shadow retargets events.** Preview clicks are announced by `finalSectionRenderer`'s composed
  `elementclick`; a way back down would need a new `@api` (DEFERRED 48).
- **The public site serves a published snapshot.** A deploy doesn't reach guests until it's republished.

## 12. Where truth lives

| Subject | Authority |
|---|---|
| Studio look, patterns, states, words | **This file** (+ the mock for how it looks) |
| Respondent layouts, themes, token contract | [ARCHITECTURE_LAYOUTS_THEMES.md](./ARCHITECTURE_LAYOUTS_THEMES.md) |
| Respondent type sizes | [specs/RESPONDENT_TYPE_SCALE_RECOMMENDATIONS.md](./specs/RESPONDENT_TYPE_SCALE_RECOMMENDATIONS.md) + its guard |
| Where features live | [specs/FORM_STUDIO_IA.md](./specs/FORM_STUDIO_IA.md), [specs/DESIGN_PANEL_ORGANIZATION.md](./specs/DESIGN_PANEL_ORGANIZATION.md) |
| Keyboard | [specs/BUILDER_KEYBOARD_SPEC.md](./specs/BUILDER_KEYBOARD_SPEC.md) |
| What's built / deployed | The `final*` source; dated QA evidence in [qa/](./qa/) |
| Delivery steps | `IMPL_PLAN_*.md`, archived once shipped |

A feature plan never invents a button, panel or dialog treatment. It names a pattern from §5, or adds
the missing one here first.

## Change log

- **2026-12-25 v2.46.** §9: one star per required question; a tick box or switch no longer shows a second one.
- **2026-12-25 v2.45.** New forms start with Section style: Plain; existing forms are unchanged.
- **2026-12-25 v2.44.** Nosy opens beside Design and Translate instead of jumping to Build, stays open across the modes and after a reload, and suits its guide to the mode.
- **2026-12-24 v2.43.** Long words wrap everywhere on the respondent side; a ranking row moves its arrows under a word that does not fit beside them.
- **2026-12-24 v2.42.** Section style: Plain, edge cases: Fill opacity no longer switches it off, and folded sections and hidden loose questions leave no empty space.
- **2026-12-24 v2.41.** Section style: Plain is finished (respondent side): one left edge, no empty padding, a thin line between stacked sections.
- **2026-12-24 v2.40.** §9: no page leaves on a timer.
- **2026-12-24 v2.39.** §9: after a blocked click, one error speaks.
- **2026-12-24 v2.38.** §9: focus on a new page goes to its name, never to the box around its questions.
- **2026-12-24 v2.37.** §9: a group of buttons carries "required", its instructions and its error in its name.
- **2026-12-24 v2.36.** New pattern 5.40 (Move without dragging): Move… on the selected item in Structure, and a Move menu on each answer option. Dragging is no longer the only way to another section or page.
- **2026-12-24 v2.35.** Nosy gains two guides, Show an answer in your text and Show record details in your text, and the **Good to know** list under a guide’s card.
- **2026-12-24 v2.34.** 5.39 gains the record's fields and their guest ticks; `finalStudioDialog` gains size small (35rem) for a short form.
- **2026-12-23 v2.33.** New pattern 5.39 (Insert answer) for answers inside text, in Display text, Callout and the thank-you title and message. The delete notice also names texts that show the deleted answer, and the Translation editor shows answers by name.
- **2026-12-23 v2.32.** Section-header icons go from 46 to 300, all hand-drawn, grouped by topic in the picker. Names and search words moved to `finalSectionIconNames` so forms load only the drawings. Customer icon uploads are ruled out.
- **2026-12-23 v2.31.** 5.38 rewritten: Design › Finish is a list, a roomy editor and the live result side by side (owner picked it from `mocks/finish-workspace-mock.html`, view A), replacing the single narrow column. The rule editor gains `compact`.
- **2026-12-23 v2.30.** 5.17 gains the short question dialog (`finalStudioActionDialog`, `action="ask"`). First use: "Change link name?", which was inline in the settings drawer and was lost when the drawer closed.
- **2026-12-22 v2.29.** New pattern 5.37 (People picker), from the form emails work. Respondent side: "Email me a copy of my responses" (`finalEmailCopy`) sits directly above the submit row, only once there is an address to send to, with where it goes written under it.
- **2026-12-18 v2.28.** New pattern 5.36 (Forms Home cards), restyled to the Studio refresh and without the List View card the owner compared it against: the greeting header with Find a form, the Needs attention card and the Your forms list, as three separate App Builder components.
- **2026-12-16 v2.27.** Studio visual refresh (owner approved the look 2026-12-17). Palette retuned (§4 table): deeper text and accent, cooler workspace; every pair still passes (text-weak 5.4:1 or better on every Studio surface, border-strong 3.4:1, white on accent 5.6:1), and `studioScale.test.js` now checks the icon and badge pairs. Panels, library and creation cards take `shadow-1`; the old "panes and cards sit flat" rule is retired. New `finalStudioIcon` (line icons, the folded-F mark, tone badges: blue for forms, violet for surveys, teal for freeforms) and the "Authoring identity and navigation" section. Forms library: type tabs with counts, name or object search, cards below 860px. Pattern 5.31 rewritten as the Translation editor (language panel, Next missing, folding groups, live preview), replacing the old grid. The system mock uses the new values. New "Icons" rules (owner 2026-12-17): Studio icons are hand-drawn only, the Salesforce fallback is gone, every question type has its own icon, tones are named by colour (`ink` → `blue`, `jade` → `teal`).
- **2026-12-14 v2.26.** Calculated answers (#78). New pattern 5.35 (Formula editor). The inspector's calculated-answer groups use only existing patterns: Result type dropdown, Decimal places and Blank answers as `finalButtonGroup` (5.7), Show on the form and Count in score reports as toggles (5.8), Name in formulas as a plain text box under the label (also on Survey and Freeform questions a formula can read). Deleting a question that calculated answers read stays one click with Undo (§5.0); a warning notice (5.19) above the outline then names them ("“Total” reads “Qty”. It shows #Error! and Publish waits until you fix it or undo.") with Undo and Dismiss. The canvas tags a calculated answer with a neutral "Calculated" badge (5.22) and a helper with "Not shown on the form". Respondent side: a shown calculated answer is the theme's read-only field (label, help, value as strong answer text in an `aria-live="polite"` `aria-atomic="true"` line that starts with the label, visually hidden, so it's read out as "Your total: $396.00"; a Checkbox result reads Yes or No (`Final_Run_Yes`/`No`); `#Error!` in the error colour). Undo or Dismiss on the warning notice puts focus back on the outline (the restored row, or the selected one), and only the notice's words carry `role=status`. On a Form (it saves nothing, so it isn't a question there) Calculated is a palette **block** that lands inside a section like Empty space, never in a gap or a repeating group; Insert question names a field question by its field API name ("Amount · Currency · Amount"); a formula that names one of the object's fields that isn't on the form says, in Check syntax and Try it, "Add Quantity to the form first. It can be hidden."; and Name in formulas refuses any of the object's field names ("Description is a field on this form’s object. Choose another name.").
- **2026-12-08 v2.25.** Busy (§6) covers whole-area locks: a respondent submission locks the answers and navigation until the server answers; a Studio publish or connected-object write locks editor actions on the same draft, and while a connected object saves the Studio editing area fades to the disabled look (opacity 0.6) because it ignores clicks. The Settings drawer stays usable.
- **2026-12-04 v2.24.** New pattern 5.34 (Record status panel): the "Record updates" card on Freeform submission and survey response pages, with the mapping status, why a run failed, Retry mapping and the records the steps touched (DEFERRED 50, PR B).
- **2026-12-02 v2.23.** Respondent side (DEFERRED 25): ranking grip drag with a drop line and a spoken move, chosen chips keep their width when they go bold, sticky matrix headings. Studio: an optional "Describe the picture" box under each picture option's label.
- **2026-11-20 v2.22.** Respondent side: the language chip (`c/finalLanguageMenu`, translations PR 4). A native `<select>` dressed as a pill: globe, the language's own name ("Français"), a caret; 32px tall, `--c-field-bg` / `--c-field-border` / `--c-text`, focus ring `--c-focus-ring`, role size `--c-fs-button`. Right-aligned in its own row above the form header (in flow, so it never covers a title, progress bar or stepper); on Split it sits at the top of the FORM column, never over the picture. Shown only with 2+ languages and the author's "Show a language menu on the form" on.
- **2026-11-20 v2.21.** New pattern 5.31 (Translation grid) for the Translate screen, the third mode next to Build and Design in the top bar (same joined pair, current mode solid teal). "Preview in <language>" is a secondary button beside Publish while a language is open.
- **2026-11-13 v2.20.** Respondent side: a related list's row delete (`c/finalRowDelete`): a bin, then an inline alertdialog in the row ("Delete this Case? This can't be undone after you save." with Delete outlined in the error colour and Cancel focused), then "Will be deleted when you save" + Undo with the name struck through. Studio: the group inspector's "Allow delete" switch row.
- **2026-11-13 v2.19.** The conditions editor's "Compare with" column offers "This {object}" (a related list's Show conditions only), with a field picker "Search {object} fields", beside "A fixed value" and "Current user".
- **2026-11-14 v2.19.** New form: layout and theme are picked on one page (IMPL_PLAN_CREATION_LAYOUT_THEME). The 8 layouts are picture tiles (5.24, Eight to a row, drawn by `layoutArt` in `c/finalDesignArt`) over the theme gallery, whose "Preview in" row hides there (`hide-layout-switch`) and stays in the Studio picker. Details shows Layout and Theme as matching chips with Change.
- **2026-11-13 v2.18.** A repeating group's inspector gains "Fill on new records" (P2.6): one line per fill in the Autofill-rules line look ("**Case Origin** = Web" over "Fixed value"), × to remove, a dashed "+ Add a field to fill" (off when nothing is left to fill), and a small LightningModal to set one (field, Fixed value / From {object} segments, a value box that follows the field's type). The add settings below it get an "Adding" heading.
- **2026-11-13 v2.17.** Respondent side: a related section (repeating group or related list) draws flat (owner 2026-11-13). It has no section box (no fill, border, shadow or padding), and its entries are rows split by a thin line instead of one bordered box each. A per-section surface still wins (`finalSectionRenderer` `.sec-related`).
- **2026-11-13 v2.16.** The repeating group's Display style enables Table (related lists, Part 2 slice 1); only Tiles stays "coming soon". The group inspector gains "On a record page" Show conditions (the lookup filter's summary and dialog, conditions only), a Read only toggle and a Link to record toggle (5.8).
- **2026-11-13 v2.15.** 5.7: an option that isn't built yet is a disabled segment plus a help line naming it (the repeating group's Display style: "Table and Tiles are coming soon."). The relationship picker gets a "Search objects" box with its empty state (5.20) and Escape order (5.16).
- **2026-11-12 v2.14.** The last two `lightning/confirm` calls are gone: Reset all (Design) and turning on Public guest access (settings drawer) ask inline (5.17): `role=alertdialog` under the trigger, focus on Cancel, Escape or Cancel returns focus. No Studio screen uses `lightning/confirm` now. The access row's toggle no longer gets cut off at the drawer edge.
- **2026-11-11 v2.13.** Locked (plan step 6): the guard has no allowlist, so a raw value or ALL CAPS anywhere in Studio CSS fails the build; `studioScaleAllowlist.json` is deleted. The move-over plan and the component swap plan are archived. All six steps are done.
- **2026-11-11 v2.12.** The screens around the Studio moved onto the system (plan step 5): forms library (data table 5.21, kind badge 5.22, Salesforce buttons and Show filter), New form (Close and Back are Salesforce buttons, How to start and Preview width are `finalButtonGroup`, the name, object and layout boxes are Salesforce controls, kind and template cards follow 5.11; no em dashes or arrows in its labels), the Studio dialogs, settings drawer, Publish (now on the Studio teal), conditions, rule, validation, Autofill and record-link panels. New tokens: `drop-before`, `drop-after`, `drop-target`, `ring-focus`, `ring-error`, `z-behind`. The `dialog-shadow` alias and the last dead `var(--c-studio-x, #hex)` fallbacks are gone. The guard's allowlist is empty. Salesforce icon buttons and button menus take the Studio focus ring and text colors too (the Actions menu and dialog Close were Salesforce blue), and sliders take the accent (VF reads `--slds-c-slider-thumb-color-foreground`).
- **2026-11-11 v2.11.** Design screen moved onto the system (plan step 4): the Design pane, theme dialog, brand inputs, gradient, image, font and color controls, galleries and cards. Hand-built buttons, dropdowns, toggles, sliders and text boxes became Salesforce ones; Simple / Advanced design, Solid / Gradient, Start from and Preview in became `finalButtonGroup`; Salesforce controls in a settings row take their label above (5.4). Theme and layout cards follow 5.11 (no lift on hover). New tokens: `duration-long`, `swatch-edge`, `swatch-ring`. The guard skips the §8 specimens by selector. Kept hand-built: the logo color swatches (color chips with a role, not a button group), color pickers, presets, font selects (groups), Design search, after-submit tiles.
- **2026-11-04 v2.10.** Owner OK on the Design pane mock: one change status line (5.28), Theme and layout as compact pictures of the form's own theme and layout, Accent as a clean 8-to-a-row grid with plain readability words (5.27), Design dropdowns with a look as drawn tiles (5.24), group titles with a hairline and their own Reset (5.29). Too-pale accent presets stay, faded, without the slash (owner ruling).
- **2026-11-04 v2.9.** Owner: How it works (5.26) is an info icon by the dialog title, not a strip that hides for good. The Autofill rule's plain summary (5.25) is one short line in the footer.
- **2026-11-02 v2.8.** Owner, for the Mapping redesign: object icons wear their Salesforce color (8); wide picture tiles also carry what-it-does choices (5.24); badges gain warning and success for status (5.22); "Add a record" stays a dashed add place (5.12).
- **2026-11-02 v2.7.** Owner: two new patterns from the Mapping mock: plain summary (5.25) and how it works strip (5.26).
- **2026-11-02 v2.6.** Owner: button groups are joined with the chosen one solid teal (5.7). A lone solid teal button is the main action; teal inside a joined group is the chosen value.
- **2026-11-01 v2.5.** Owner: swap hand-built controls to Salesforce components first, then restyle
  ([IMPL_PLAN_STUDIO_COMPONENT_SWAP.md](./archive/IMPL_PLAN_STUDIO_COMPONENT_SWAP.md)). Rule 12: Salesforce components
  first; every button group uses `finalButtonGroup`.
- **2026-11-01 v2.4.** Owner: the inspector header keeps today's contents (no type mark, no meta line).
- **2026-11-01 v2.3.** Owner: editing mark and narrow Editor/Preview switch parked (DEFERRED 48, 49);
  row-based structure list dropped, the structure pane gets a styling-only pass (5.13). Patterns 5.15 and
  5.23 and the §8 editing-mark exception removed.
- **2026-11-01 v2.2.** Owner: **styling only for everything already built.** The top bar, tools-pane swap,
  preview toolbar, Simple/Advanced design, settings drawer, library and dialogs keep their controls and
  behavior (§5.0). The meaning map governs new controls only.
- **2026-11-01 v2.1.** Owner: subtle editing mark with no label; picture tiles wherever options look
  different (new 5.24, Appearance picker is the reference); §5.0 lists surfaces kept as they are (Appearance
  picker, new-form steps, page switcher, always-visible ×).
- **2026-11-01 v2.** Adopted Formwork with the owner's four changes; added the meaning map, hierarchy,
  structure list, editing mark and narrow workspace patterns. Spacing scale dropped 6px and gained 48px.
- **2026-11-01 v1.** First merge of the scale plan and the design-system assessment (withdrawn: it
  prejudged the direction).
