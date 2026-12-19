# Formwork: a fourth Studio direction

> **Adopted 2026-11-01** with four changes (32/8 controls, neutral grey surround, two-tone editing mark, no numbered groups). The binding rules now live in [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) and the reference mock is [studio-formwork-system-mock.html](./studio-formwork-system-mock.html). This file is kept as the original proposal.

**Status:** Interactive proposal, 2026-11-01. No final LWC implementation changed.

[Open the interactive mock](./studio-formwork-mock.html) · [Original three directions](./studio-directions-mock.html)

## The idea

Make Studio feel like a connected authoring workspace. The original three options primarily vary control density, radius, and grouping. Formwork adds a consistent hierarchy across the whole editing task: where you are, what is selected, what you can change, and what the respondent will see.

The editor stays quiet and recognizable across Build, Design, Mapping, and dialogs. The sample form carries its own editorial identity. The branded form is a specimen, not a proposal to change respondent styles.

## Distinctive choices

| Choice | Purpose |
| --- | --- |
| Teal selection edge shared by rail and structure, paired with the preview's editing boundary | Connects the selected item across the workspace without filling every surface with accent color |
| Aligned pane headers and contextual inspector title | Establishes a consistent starting point and makes it clear which question is being edited |
| Numbered settings groups with restrained separators | Makes a long inspector scannable without putting every group in another card |
| A quiet, row-based structure list | Gives selected content more emphasis than unselected content; avoids a wall of equally prominent boxes |
| Underlined Build/Design navigation | Separates changing workspace modes from choosing a field value or executing Publish |
| Repeated controls across inspector, Design, and Mapping | Makes configuration screens feel like parts of one application |
| Mapping's answer-to-field direction is explicit | Gives a technical screen a clear reading order while keeping the record sequence visible |

## Proposed scale

- Studio body 13px; help and rail labels 12px; incidental metadata 11px; ordinary headings 14–16px.
- 34px minimum single-line controls, 7px control corners, 12px dialog corners. These are a deliberate fourth option, not values already approved in DESIGN_SYSTEM.md.
- One system font for Studio. The sample form uses a serif heading to demonstrate the boundary.
- Strong input boundaries; softer separators for layout. Teal is used for actions, selection, and focus.
- White editing surfaces, a faint green-gray workspace, flat resting panes, and depth only for dialogs.

## What to try

1. Select another field in Structure, or focus a form-preview input. The inspector and selection follow.
2. Change a label, help text, placeholder, or required state. The preview updates; entering an invalid maximum length shows inline feedback.
3. Type a preview answer, switch to Design, and return to Build. The answer survives.
4. Change the theme, brand name, font pairing, colors, or input corners in Design. Studio chrome stays stable.
5. Open Mapping from the rail or the concept navigation. Explore the same controls in a dialog.
6. Open Control system for default, focus, invalid, disabled, busy, empty, and failure examples.
7. Use the phone preview or Expand preview. At narrow authoring widths, the Editor/Preview switch demonstrates a separate responsive proposal.

## Boundaries and tradeoffs

This is standalone HTML with local sample data, not LWC. Exact base-component styling still needs a feasibility pass on VF and LEX. It makes no server requests and cannot publish or modify Salesforce data.

The simplified structure presentation, mode navigation treatment, and narrow editor/preview switch are design proposals beyond a token migration. Existing drag/drop, field-placement rules, keyboard contracts, and preview fidelity must be retained or explicitly redesigned before implementation. Mapping, conditions, publishing, and completion illustrate the interface; they do not implement those engines.

The sample deliberately focuses on one page and one Contact mapping. Complex multi-column sections, repeaters, multiple mapping actions, dirty-dialog cancellation, and complete form submission are not implemented here.

## Verification

Rendered in local headless Edge. Checked linked label editing, preview-answer preservation, Build/Design navigation, Mapping open/close, and the control sheet. Checked page-level horizontal containment at 1280px, 768px, and 390px. Corrected a grid minimum-size issue that initially pushed pane footers outside the workspace. This is prototype verification, not org or full accessibility validation.
