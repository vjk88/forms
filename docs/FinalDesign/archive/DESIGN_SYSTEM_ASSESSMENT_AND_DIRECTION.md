# Final app design system: assessment and proposed direction

> **Archived 2026-11-01.** Folded into [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md). Links below are relative to the old location.

**Date:** 2026-11-01  
**Status:** Assessment complete; design direction proposed, not an approved implementation contract.  
**Scope:** Only `final*` Lightning Web Components. Legacy components are excluded from findings, recommendations, and migration scope.  
**Question:** “Do we have a unified design system for this app? It feels disorganized.”

## 1. Answer

**We have a substantial design system for respondent forms and a partial design system for the authoring app. We do not yet have a complete, consistently applied system across the final authoring experience.**

The respondent side has a layout/theme separation, a shared renderer, semantic theme tokens, a centralized type scale, and enforcement tests. The Studio has a shared color foundation and several useful shared components, but typography, control dimensions, panel composition, dialog presentation, and status language are still decided independently in many places.

This explains why the app can use the same teal accent and still feel assembled from different products. A shared palette does not establish how a settings row, toolbar, picker, card, or dialog should look and behave.

The proposed response is to finish the authoring design system around the existing architecture: define a small set of reusable visual and interaction patterns, prove them together in representative final components, then migrate other surfaces. Keep the published form's visual identity independent.

## 2. What this assessment actually reviewed

This is a **source and documentation review**, with saved screenshots as supporting historical evidence. It is not a fresh live-org audit, deployment check, or accessibility certification.

- Inventoried all **61 CSS files under `lwc/final*`** in the local working tree. Scanned imports, font-size declarations, and border-radius declarations with comments removed. This was a declaration inventory, not a computed-style measurement.
- **31 stylesheets import `c/finalStudioStyles`.** Import coverage alone is not a quality score: respondent files should not import it, and some children intentionally inherit tokens.
- Read representative CSS and targeted HTML/JavaScript for the shell, palette, inspector, Design panel, rail, preview stage, library, creation gallery, theme creator, mapping screens, dialogs, settings, and reusable controls. Read the runtime type-scale guard and inspected frame/header/viewer styling boundaries.
- Read core FinalDesign architecture and relevant sections of the catalog, schema, runtime notes, phase plan, pending work, Studio IA, builder surfaces, keyboard contract, Design organization, preview-session contract, mapping spec, and recent design plans. Used existing QA reports to identify historical issues requiring revalidation.
- Inspected saved Build and Advanced Design screenshots from September 29. They predate the current rail and theme-creator source and are not evidence of today's complete UI.

No application code, stored forms, themes, or org configuration changed. Tests were not run for this documentation work. Existing QA results cited below belong to their original reviews.

### Evidence labels

| Label | Meaning |
| --- | --- |
| Source | Present in the local final LWC source reviewed on this date; does not establish deployment |
| Documented | A contract, decision, or implementation report in FinalDesign |
| Historical QA | Previously observed in an org; current behavior needs rechecking |
| Proposed | A recommendation in this document; not an existing owner ruling |

## 3. Existing foundations worth keeping

| Foundation | Evidence | Design consequence |
| --- | --- | --- |
| One respondent renderer | [Runtime notes](./RUNTIME_NOTES.md), `finalFormViewer` | Studio previews and published forms must continue using the same rendering system |
| Layout owns structure; theme owns appearance | [Architecture](./ARCHITECTURE_LAYOUTS_THEMES.md) | Do not solve Studio coherence by modifying respondent theme recipes |
| Respondent type roles | [Respondent type spec](./specs/RESPONDENT_TYPE_SCALE_RECOMMENDATIONS.md), [frame CSS](../../force-app/main/default/lwc/finalPageFrame/finalPageFrame.css), [guard](../../force-app/main/default/lwc/finalPageFrame/__tests__/typeScale.test.js) | Preserve the existing respondent scale and intentional layout differences |
| Studio color and focus foundation | [Shared styles](../../force-app/main/default/lwc/finalStudioStyles/finalStudioStyles.css), [pending work §9.5](./PENDING_WORK.md) | Extend this bundle rather than inventing another global palette |
| Shared navigation rail | [Rail](../../force-app/main/default/lwc/finalStudioRail/finalStudioRail.html), Build and Design templates | One real component already controls an important repeated pattern |
| Unified theme creator | [Theme editor](../../force-app/main/default/lwc/finalThemeEditor/finalThemeEditor.js), Studio integration | Improve its controls and layout; do not propose merging two dialogs again |
| Reusable dialog and picker machinery | `finalStudioDialog`, `finalTypeahead`, `finalFieldPicker`, `finalObjectPicker` | Build on existing keyboard, discard, busy, and selection behavior |
| Registry-driven Design controls | `finalDesignRegistry`, `finalDesignPanel` | Preserve one setting identity and write path across Simple, Advanced, search, and Colors |
| Preview session and save-aware navigation | [Preview contract](./specs/PREVIEW_SESSION_SPEC.md), [UX results](./qa/studio-ux-results.md) | Cosmetic changes must preserve answers, selection, and pending-save handling |

These foundations make an incremental design-system pass practical. A new renderer or wholesale component rewrite would add risk without addressing the central inconsistency.

## 4. Current structure: resolve the documentation drift first

Several documents describe different generations of the final app. This affects design decisions even when every implementation follows a document faithfully.

| Topic | Documentation | Local source baseline |
| --- | --- | --- |
| Design navigation | [Original IA](./specs/FORM_STUDIO_IA.md) specifies nine areas; [September organization](./specs/DESIGN_PANEL_ORGANIZATION.md) replaces them with five expandable sections; [rail plan](./IMPL_PLAN_DESIGN_RAIL.md) still says “not built” | `finalDesignPanel` already renders `finalStudioRail`; Advanced contains Theme, the five section tabs, and Colors; Simple has three tabs |
| Theme creation | [Creator plan](./IMPL_PLAN_THEME_CREATOR.md) says “plan, not built” | `finalThemeEditor` already contains brand inputs, a preview, and unified start modes; Studio opens it for brand creation |
| Data navigation | [F2 mapping spec](./specs/FREEFORM_F2_MAPPING_SPEC.md) describes a top-level Data mode | `finalFormStudio.html` has Build and Design mode buttons. `finalFieldPalette` has a Mapping entry; the editor opens inside `finalStudioDialog` |
| Builder keyboard behavior | [Keyboard spec](./specs/BUILDER_KEYBOARD_SPEC.md) first says the custom context menu was removed, but later retains prose describing it | Treat the dated removal ruling as the intended contract; verify source and live behavior before changing keyboard interactions |

**For this proposal, “mapping and data configuration” names the feature area; it does not imply a third top-level mode.** This corrects the assumption in the earlier review of the scale plan. Moving Mapping into a new mode would be a separate IA decision.

Use source to establish what is implemented, dated owner decisions to establish intent, and fresh org checks to establish what is deployed. Do not treat a stale status header as proof that a component still needs building.

## 5. Concrete findings in final LWCs

### 5.1 Typography varies within and between the main editing surfaces

**Source.** The [property panel](../../force-app/main/default/lwc/finalPropertyPanel/finalPropertyPanel.css) sets its base to 12.5px, labels to 12px, help/errors to 11.5px, and its title to 14px/700. The [Design panel](../../force-app/main/default/lwc/finalDesignPanel/finalDesignPanel.css) starts at 13px and has additional 11.5px and 12.5px rules. The [shared rail](../../force-app/main/default/lwc/finalStudioRail/finalStudioRail.css) uses 9.5px labels.

The library heading is 16px while the creation gallery heading is 1.5rem. Different heading roles can legitimately differ, but there is no shared role contract explaining these choices. The inventory confirms the drift identified by the scale plan; its exact historical declaration totals were not independently reproduced here.

**Consequence:** moving between panels changes the reading rhythm, while important navigation can be smaller than incidental information.

**Direction:** map actual text roles to shared styles. Do not preserve a small size simply because the nearest scale step happens to be small.

### 5.2 Controls have independently invented geometry

**Source examples:**

| Control | Current declaration |
| --- | --- |
| Library lifecycle filter | `min-height: 30px`, radius 6px, text 12px |
| Shared typeahead input | height 2rem, radius 0.25rem, text 0.8125rem |
| Property-panel select | padding 7px 10px, radius 6px, text 12.5px |
| Theme-creator select | padding 6px 8px, radius 6px, inherited text |
| Preview segmented buttons | padding 4px 12px, radius owned by an 8px group, text 12px |
| Creation entry tabs | minimum height 36px, radius 9px, text 0.875rem |

These are source values, not measured rendered heights. Sources: `finalFormsLibrary`, `finalTypeahead`, `finalPropertyPanel`, `finalThemeEditor`, `finalPreviewStage`, and `finalCreationGallery` CSS.

**Consequence:** adjacent controls can have different baselines, densities, and emphasis even when their colors match.

**Direction:** define control recipes that combine type, height, padding, radius, icon spacing, and states. Tokens alone leave too many arbitrary combinations.

### 5.3 Mapping and shared pickers use a different visual foundation

**Source.** [Mapping editor](../../force-app/main/default/lwc/finalMappingEditor/finalMappingEditor.css) and [mapping action](../../force-app/main/default/lwc/finalMappingAction/finalMappingAction.css) hardcode Salesforce blue, selected blue fills, and neutral grays. They do not import Studio styles. The mapping grid has fixed 17rem and 20rem side columns; the action table uses `table-layout: fixed`.

[Typeahead](../../force-app/main/default/lwc/finalTypeahead/finalTypeahead.css) uses its own `--ta-*` aliases to platform hooks. Several aliases reference themselves in their fallback, for example:

```css
--ta-border: var(--slds-g-color-border-2, var(--ta-border));
```

That is a cyclic custom-property declaration, not a safe default. CSS dependency analysis includes fallback references. Replace cycles with an explicit owned default and validate actual focus, error, border, and active-option rendering. This is a source-confirmed declaration defect; its deployed visual effect has not been reproduced in this review. [CSS custom-property cycle rules](https://www.w3.org/TR/css-variables-1/#cycles)

**Direction:** align the authoring picker and mapping surfaces with Studio semantics, and give long labels and narrow widths a designed layout. Preserve documented platform differences where controls cannot be styled identically through supported APIs.

### 5.4 Dialogs share some colors but lack a complete common contract

**Source.** [Studio dialog](../../force-app/main/default/lwc/finalStudioDialog/finalStudioDialog.css) and [action dialog](../../force-app/main/default/lwc/finalStudioActionDialog/finalStudioActionDialog.css) differ in header/body spacing, heading treatment, and layers. [Conditions](../../force-app/main/default/lwc/finalConditionsModal/finalConditionsModal.html) uses Lightning modal components. [Creation](../../force-app/main/default/lwc/finalFormsLibrary/finalFormsLibrary.html) has a separate overlay shell with a 14px radius and its own shadow.

The library's open/close handlers toggle `showGallery`; the inspected path does not provide the focus lifecycle present in `finalStudioDialog`. The September QA report observed keyboard escape from creation. That historical failure needs a fresh check; the current source still gives a concrete reason to investigate it.

**Direction:** one visual and interaction contract, with documented shell variants. Retain the custom dialog's justified full-window and dirty-dismiss behavior. Do not replace it with a platform modal solely for visual uniformity.

### 5.5 Preview artwork and authoring chrome need finer boundaries

**Source.** [Theme card](../../force-app/main/default/lwc/finalThemeCard/finalThemeCard.css) and [layout card](../../force-app/main/default/lwc/finalLayoutCard/finalLayoutCard.css) contain both respondent-like artwork and Studio chrome. The theme card's Studio name uses 0.85rem, description 0.72rem, and outer frame 14px corners.

Excluding those entire files from the Studio scale leaves real authoring text and selection styling outside the system. Conversely, standardizing miniature question labels as if they were authoring labels would damage previews.

**Direction:** classify selectors by responsibility. Apply Studio rules to frames, names, descriptions, controls, focus, and selection. Exempt miniature form artwork. Treat font samples in `finalFontPicker` as another deliberate specimen surface; their font family must demonstrate the selected font.

### 5.6 Hierarchy and state language are part of coherence

**Source.** The [settings template](../../force-app/main/default/lwc/finalStudioSettingsPanel/finalStudioSettingsPanel.html) presents “Accept responses” with Open/Closed and a save cue, while access settings have their own save path. The [schema](./FORM_SPEC_SCHEMA.md) distinguishes editable drafts from published snapshots. The prior QA review documented confusion about when availability changes become live.

**Direction:** make draft saving, applying dialog edits, saving an org theme, publishing a form, and updating live access visibly distinct operations. A consistent green/teal appearance cannot substitute for accurate status language.

The [library](../../force-app/main/default/lwc/finalFormsLibrary/finalFormsLibrary.html) currently exposes lifecycle filtering and refresh but no search or pagination UI. That is a discoverability feature gap, not something a font migration will repair. Track it separately from visual normalization.

### 5.7 A shared bundle does not yet guarantee shared behavior

**Source.** The bundle provides native focus selectors, placeholder colors, accent-color, and Lightning button hooks. It does not yet establish a universal authoring type or control-dimension contract. Missing imports are not all equivalent: `finalFontPicker` intentionally inherits Studio variables, while field/object pickers delegate their visible UI to `finalTypeahead`.

Parent stylesheet selectors do not style the internals of a child LWC. Base controls need supported hooks and host-specific verification. Importing the bundle into a wrapper that renders no native input is not itself proof that a child input receives a focus rule. [Salesforce CSS scoping](https://developer.salesforce.com/docs/platform/lwc/guide/create-components-css)

Also, reduced-motion support is uneven rather than entirely absent: `finalColorControl` already gates its swatch transition behind `prefers-reduced-motion: no-preference`. Preserve correct existing behavior while establishing a consistent policy.

## 6. The proposed design direction

**A compact, calm Salesforce authoring workspace with a clear visual hierarchy.** The form being designed carries the expressive branding; the surrounding tools provide a stable environment.

Use the current light Studio palette and teal accent as the starting point. The aim is recognizable relationships between screens, not maximum visual uniformity.

| Principle | Concrete rule |
| --- | --- |
| Quiet structure | Workspace background separates major panes. Ordinary settings groups use spacing and headings; add a border only when it identifies a real object, control, or meaningful boundary |
| Deliberate emphasis | Solid accent emphasizes primary actions and the established mode switch. Local navigation uses a light selected surface. Do not turn every active setting into another primary button |
| Stable reading rhythm | Equivalent labels, controls, help, and errors use the same roles and alignment |
| Progressive disclosure | Show the active task area. Keep existing rich-text summaries and Simple/Advanced semantics; avoid adding another layer of nested disclosure |
| Familiar controls | Keep native/base controls where they work. Standardize their surrounding layout and supported styling before considering replacements |
| Honest state | State whether a change is local, saved to the draft, saved as a shared theme, or live |
| Preserved context | Changing presentation must not discard a test answer, selected field, or unapplied edit |

Intentional exceptions remain: the blueprint stays schematic; the library stays a scannable table; the submission reader can use a more generous reading layout; gallery artwork can be expressive. They should share authoring controls and status grammar without sharing an identical composition.

## 7. Foundation proposals

These are starting values for the reference implementation, not newly attributed owner decisions. Keep the scale plan's recorded owner choices: 13px normal Studio text, sentence case, and Studio colors for data configuration.

### Typography

| Role | Proposed nominal size | Treatment / use |
| --- | --- | --- |
| Caption | 11px | Short counts and incidental metadata only |
| Secondary | 12px | Help, secondary lines, rail labels; never the default for inputs or primary labels |
| Body | 13px | Labels, input values, buttons, table rows, menu items; 400 normally |
| Section | 14px | Panel/group heading, 600 |
| Title | 16px | Dialog and major panel title, 600 |
| Page title | 20px | Library and creation heading, 600 |

- One Studio system font stack; a separate monospace role for SOQL and technical identifiers where useful.
- 400 and 600 are the normal weights. Avoid a weight change that makes a selected item shift or wrap.
- Navigation labels must not be reduced to 9.5px to fit a fixed rail. Adjust the rail or permit planned wrapping.
- Start with 1.45 line height for prose and 1.25 for short headings; controls get a complete height/alignment recipe.
- Sentence case in authored UI labels; preserve real acronyms and user-entered names. Removing uppercase CSS alone does not correct title-cased literals such as “Opinion Scale.”
- Prefer relative text units, but verify host root size, inherited styles, and text enlargement. A non-16px host root needs an explicit compatibility decision, not an automatic claim that pixels solve accessibility.

### Spacing and control geometry

Use a small primitive spacing scale, with **semantic roles assigned on top**:

| Relationship | Proposed baseline |
| --- | --- |
| Label to input; input to help/error | 4px |
| Icon to label; related inline controls | 8px |
| Between ordinary settings rows | 12px |
| Panel body padding | 16px |
| Between major sections | 24px |
| Default single-line control | 32px minimum height, 13px text, 8px corners, 12px horizontal padding |
| Gallery/creation control variant | 36px minimum height, otherwise same visual recipe |
| Coarse-pointer interactive target | Aim for at least 44px through target area or layout; visible glyphs need not grow to 44px |

Control heights are minimums, not clipping boxes. Text enlargement and wrapped labels must remain usable. A documented platform-control exception is preferable to unsupported shadow-DOM overrides.

The 2px and 6px steps remain useful for optical alignment and small elements. Do not snap all 849 historical spacing declarations by proximity: assign the correct relationship, then evaluate the result.

### Surfaces, shape, and depth

- Reuse existing Studio surface/text/border/state colors; choose tokens by meaning, not a hex replacement table alone.
- Separate decorative dividers from control boundaries. A subtle panel divider is not automatically an appropriate input border.
- Start with 4px for small tags, 8px for controls and selectable cards, 12px for dialogs. Reserve pill shapes for genuinely compact status/count chips or existing purposeful page navigation.
- Ordinary panels are flat. Floating menus and dialogs receive depth. Resting cards do not need a shadow by default.
- Name existing layer roles, but verify actual stacking contexts. The same z-index number does not guarantee correct stacking after layout changes.
- Keep motion brief and functional; reduced-motion behavior must apply inside each relevant component boundary. Do not animate focus visibility or essential error feedback.

## 8. Component patterns to define once

| Pattern | Contract | Initial final consumers |
| --- | --- | --- |
| Action button | Primary, secondary, quiet, destructive; common sizing, focus, busy, disabled, and icon placement | Studio, library, dialogs, theme editor |
| Settings row | Label, optional help, control, error; text fields usually stacked; short toggles may align beside the label | Property panel, Design, settings, brand inputs |
| Select / searchable picker | Common control geometry; visible label; active vs selected option; keyboard selection; empty/loading/error states | Typeahead, object/field/font pickers, mapping |
| Segmented choice | Consistent selected treatment and keyboard semantics; only for a short set that fits | Studio mode, Simple/Advanced, preview devices, inspector options |
| Navigation rail | Shared spacing and icon size, readable labels, announced selection, customization marker | Existing Studio rail |
| Section header | Heading, optional description and reset action; one separator treatment | Build properties, Design groups, theme creator |
| Selectable card | Neutral frame, clear selected mark, separate focus ring; preview content isolated | Theme/layout cards and creation choices |
| Dialog / drawer | Header/body/footer rhythm; initial focus, containment, restoration, Escape, busy state, dirty-dismiss semantics | Existing dialog shells, creation overlay, settings |
| Feedback | Field error, section warning, page error, loading, empty, success; consistent placement and recovery action | Mapping, publish, library, settings |
| Data row / table | Shared headers, labels, actions, wrapping and technical secondary text | Mapping and library; reader retains reading-oriented answer text |

Do not create ten wrapper LWCs immediately. Use the existing CSS bundle for styling, existing shared components for repeated behavior, and new components only where duplicated markup/behavior justifies them. Any new LWC remains in the `final*` family.

### Required state distinctions

| State | Presentation and behavior |
| --- | --- |
| Hover | Quiet surface change; no movement that disrupts alignment |
| Selected | Persistent marker plus selected surface; distinguish from keyboard focus |
| Focus | Visible on neutral, selected, warning, and error surfaces |
| Disabled / unavailable | Prevent activation as appropriate; keep labels readable and expose a reason when needed |
| Invalid | Inline explanation beside the control; preserve entered data; focus remains visible |
| Busy | State what is happening and prevent duplicate actions without unnecessarily freezing unrelated controls |
| Empty / failed loading | Different messages and actions; a failed request must not resemble a valid empty list |
| Draft saved / applied / published | Wording reflects the real persistence boundary; no generic success label for all three |

## 9. Layout and interaction rules

### Studio and preview

Preserve the current top-level Build/Design model, the shared rail, selection-to-properties behavior, and preview expansion. Align repeated pane headers and toolbar controls, rather than making every workspace contain the same number of columns.

At narrow workspace widths, define a reachable editor/preview switch that preserves selection, test answers, device, and zoom. Determine the breakpoint from available workspace width. Do not silently turn the existing stacked Build layout into a new responsive interaction during a token-only change; prototype and review that change explicitly.

Preview-device width and available editor width are separate dimensions. A 390px respondent preview inside a desktop Studio is not a test of a 390px authoring workspace.

### Mapping

Keep the current Mapping entry and dialog routing in the first pass. Apply the common header, input, button, warning, and row patterns. Validate a long question label and Salesforce field name together. Below the width at which three columns are readable, prototype an active-record detail view with a reachable record list and collapsible answer reference. Preserve the selected record and unapplied draft when switching views.

### Design and theme creation

Use the rail already in source. Keep Colors as a view over the same settings, not another store of values. Retain search-to-control reveal and Simple/Advanced value preservation. Normalize labels, row rhythm, resets, and descriptions across the pane and theme creator. Font and theme samples remain specimens; their surrounding controls remain Studio chrome.

### Library, creation, and reading submissions

Give the library and creation gallery matching page-title and action patterns while retaining gallery-first creation. Make the creation overlay follow the dialog contract. Library search/pagination is a separate functional slice with its own data contract. The submission reader belongs to the administrative system, even though it displays answers; it should not adopt the respondent's branded font or theme.

## 10. Scope boundaries for implementation

| Surface | Apply Studio system? | Boundary |
| --- | --- | --- |
| Library, creation, settings, dialogs, inspector, palette, mapping, rules | Yes | Shared authoring patterns and interaction states |
| Preview toolbar and outer stage | Yes | `finalPreviewStage` controls and frame chrome |
| Actual form inside preview | No | Existing respondent renderer and `--c-*` contract |
| Theme/layout card frame and metadata | Yes | Names, descriptions, controls, focus, selection |
| Theme/layout miniature artwork | No | Demonstrates respondent appearance |
| Font-sample text | Specimen exception | Demonstrates selected font; sample frame/caption/controls follow Studio |
| Submission reader | Yes, with reading variant | Shared admin semantics; allow larger answer text for sustained reading |
| Published forms and guest renderer | Preserve | Regression-check the boundary; no respondent restyling in this program |
| Non-final LWCs | Excluded | No audit findings or migration work |

Use an explicit component/selector classification, not a blanket ban on every literal under `final*`. Layout dimensions, optical corrections, artwork, and platform integration need narrow documented exceptions.

## 11. Delivery sequence

### A. Establish a current baseline and a reference design

Capture current final Library, creation, Build with a selected field, Advanced Design, Mapping, theme creator, settings, and publish dialog on VF Studio and LEX where supported. Record route, form type, viewport, and state. Use disposable fixtures for interactions that change data.

Produce one component reference sheet and representative composed screens: Build inspector, Design pane, and Mapping dialog. Show controls together in default, focus, selected, error, and busy states. This is the visual target the token plan currently lacks.

**Exit:** the proposed design is inspectable as a whole, including long labels and narrow layouts. Token numbers are adjusted to support that target.

### B. Foundations plus one complete vertical slice

Extend `finalStudioStyles` with type and semantic spacing/control roles. Fix broken references and cycles. Pilot the shared field/button/feedback recipes in Mapping and its shared typeahead, with a regression check of every picker consumer affected by those changes.

Bring type, color, geometry, and spacing together in that slice. Do not leave a screen half-normalized through four unrelated CSS-property migrations.

**Exit:** the reference pattern works with native/base controls on both hosts; dropdowns, long labels, focus, errors, and dirty dismiss are usable.

### C. Apply patterns to the main editing loop

Migrate Build palette/properties, shared rail, Design controls, and preview toolbar. Include the control children that inherit styles. Preserve preview-session, save, reset, registry, and selection contracts. Treat a new narrow-workspace switch as an explicit layout change, if pursued.

**Exit:** equivalent editing controls look and behave consistently across Build and Design, without changing form data or respondent presentation.

### D. Complete the surrounding workflows

Migrate library, creation, gallery-card chrome, theme creator, settings, publishing, action dialogs, and submission-reader chrome. Reuse the dialog contract for creation and make draft/live wording explicit. Keep search/pagination and other functional improvements in separately scoped changes.

**Exit:** entering Studio, editing, configuring, publishing, and returning to Forms feel like one supported final application.

### E. Enforce and maintain

Add design-system guard coverage and a maintained reference page/fixture. Reconcile stale status headers and contradictory current specs after verifying implementation and deployment status. Record approved exceptions with a consumer and reason.

The [existing scale plan](./IMPL_PLAN_STUDIO_DESIGN_SCALE.md) remains useful as a migration inventory. Its typography and token work fits into B–D; its whole-file preview exclusions, nearest-value spacing rule, and property-by-property rollout should be revised to match this program. Do not silently treat this proposal as superseding owner-approved contracts.

## 12. Definition of done

### Visual and interaction acceptance

- The reference sheet and real screens agree on control dimensions, label roles, selected/focus treatment, and spacing relationships.
- Compare VF Studio and LEX with the same fixture and available content width. Record supported platform differences instead of claiming universal pixel identity.
- Check desktop and constrained workspaces, including 1280px and 768px, then 390px authoring containment and 200% zoom. All required actions remain reachable; deliberate table scrolling stays inside the table region.
- Verify long form names, question labels, field API names, validation text, empty lists, failed loading, disabled controls, and read-only history.
- Verify creation and dialogs using keyboard only: initial focus, containment, dropdown Escape, dirty-dismiss behavior, and return focus.
- Preserve existing blueprint drag/drop and Alt+arrow behavior. The documented cross-container keyboard limitation remains a separately tracked gap; do not revive rejected action bars or context menus as incidental styling work.
- Check actual text, control-boundary, and focus contrast. Smaller text does not become readable merely because it uses an approved token.
- Change a respondent theme and confirm Studio styling stays stable. Confirm form font, colors, layout, and input values remain governed by the respondent system.
- Check authored font samples and gallery miniatures separately from normal Studio text.

### Engineering acceptance

- Check declared token names and token dependencies, including undefined references, inappropriate token families, and cycles. Do not ignore all `var(...)` expressions.
- Include shorthand properties and relevant inline styles in the audit. An arbitrary local variable is not automatically a design token.
- Use CSS-aware parsing for a broad guard rather than expanding a fragile regular expression into a stylesheet parser.
- Register new authoring stylesheets automatically or fail for unclassified final UI files, so a frozen 40-file list cannot silently miss future components.
- Keep migration exceptions specific. A per-file count alone can hide one new violation offset by deleting another.
- Respect intentional inherited-token children; prove a component gets the required styles instead of enforcing imports as an end in themselves.
- Test changed behavior where meaningful: dialog focus/dirty state, control semantics, registry consistency, preview/session preservation. Run the appropriate existing LWC suites and required repository checks.
- Record fresh browser evidence for affected surfaces. Passing Jest or declaration counts is not visual acceptance.

## 13. Documentation ownership

After visual direction is agreed, establish one maintained Studio design-system specification and a reference implementation. This assessment is its input, not another competing permanent authority.

| Subject | Maintained authority |
| --- | --- |
| Respondent layout/theme boundary | `ARCHITECTURE_LAYOUTS_THEMES.md` and runtime contracts |
| Respondent typography | Respondent type specification plus code/guard |
| Studio visual roles, patterns, exceptions | Proposed `specs/STUDIO_DESIGN_SYSTEM.md` plus reference fixture |
| Navigation and feature placement | Updated Studio IA, reflecting current approved decisions |
| Actual implementation | Final LWC source |
| Deployment and visual acceptance | Dated QA evidence with route, viewport, and fixture |
| Temporary delivery details | Implementation plans; archive or update after verified completion |

Do not use a new feature plan to invent another button, panel, or dialog treatment. It should name an existing pattern, or explicitly explain the missing pattern and add it to the shared specification.

## 14. Source map for follow-up work

All component references below are in `force-app/main/default/lwc/` and begin with `final`.

| Area | Source examined | Supporting documents |
| --- | --- | --- |
| Foundation and runtime boundary | `finalStudioStyles`, `finalPageFrame`, `finalFormHeader`, `finalFormViewer`, type-scale test | Architecture, runtime notes, respondent type spec |
| Main shell and preview | `finalFormStudio`, `finalPreviewStage` | Studio IA, preview-session spec, UX results |
| Build | `finalFieldPalette`, `finalPropertyPanel`, `finalBuilderCanvas`, `finalStudioRail` | Builder surfaces and keyboard spec |
| Design and theme creation | `finalDesignPanel`, `finalDesignRegistry`, `finalThemeEditor`, `finalBrandInputs`, `finalFontPicker`, `finalColorControl`, `finalGradientControl` | Design organization, rail/creator/font plans |
| Library and creation | `finalFormsLibrary`, `finalCreationGallery`, `finalThemeGallery`, `finalThemeCard`, `finalLayoutCard` | Studio IA, theme-family plan, historical UX follow-up |
| Mapping and controls | `finalMappingEditor`, `finalMappingAction`, `finalTypeahead`, `finalFieldPicker`, `finalObjectPicker`, `finalSubmissionReader` | F2 mapping spec and pending work |
| Dialogs and settings | `finalStudioDialog`, `finalStudioActionDialog`, `finalConditionsModal`, `finalStudioSettingsPanel` | Schema lifecycle, historical UX follow-up |

The stylesheet inventory also covered the remaining final CSS files. Detailed review depth varied by component; uninspected behavior and live rendering are not implied by inclusion in the inventory.

**Recommended next implementation deliverable:** a reference sheet using the existing final controls plus three composed views—Build inspector, Design pane, and Mapping dialog—before an app-wide CSS migration. The deliverable from this review is the assessment and proposed contract above; no redesign has been implemented.
