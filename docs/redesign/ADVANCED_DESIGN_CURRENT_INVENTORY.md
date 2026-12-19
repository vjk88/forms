# Advanced Design — inventory and organization plan

Current-inventory snapshot: 2026-10-17. Organization proposal: 2026-10-18. The baseline was verified against the local implementation, not a live org.

## Proposed organization — 2026-10-18

**Recommendation: eight clearly named categories within Advanced Design, with layout-specific settings grouped under the active layout.** Build retains its tools, Structure pane, properties, and preview. Design retains Simple / Advanced design.

This proposal moves all **99 existing registered controls exactly once**. It does not introduce new style settings. The current implementation inventory remains below for comparison. The reusable theme editor stays a separate dialog.

### Proposed sections

| Section | Controls | Purpose |
| --- | ---: | --- |
| Theme & typography | 5 | Establish the overall font and base colors. |
| Header & branding | 14 | Keep the logo, header content, and header styling together. |
| Page background | 13 | Everything behind the form, including images and visual effects. |
| Form container | 9 | The width, density, and appearance of the form panel itself. |
| Fields & sections | 14 | Form-wide styling for inputs, labels, and sections. |
| Layout & navigation | 24 | All controls specific to the active layout, kept together. |
| Buttons | 7 | Find navigation-button labels, arrangement, and colors in one place. |
| After submit | 13 | Organize completion controls by the path the author chooses. |

### How the panel would work

- A persistent category list replaces the long stack of nested sections. Selecting a category shows its controls in one adjacent scrolling settings panel.
- Expand the selected category’s relevant controls by default. Use a disclosure only where a feature reveals dependent controls, such as an image, mesh, or redirect.
- Keep the category list compact so the respondent preview remains useful. On narrower screens, use a category selector above the settings instead of adding another fixed-width column.
- Keep Theme and Layout selectors easy to reach above the category list. Layout selection also opens Layout & navigation. Edit theme remains an explicit separate action.
- Layout & navigation shows the active layout’s settings, plus survey paging when applicable. The hierarchy below lists every layout for completeness; they would not all appear at once.
- Preserve the existing conditions and saved values. Changing layout changes the visible controls, not the meaning of each control.
- Add a settings search. A result shows its full location, opens the category, and highlights the setting. If the result is unavailable for the active layout, explain the requirement without silently changing the layout.
- Remember the selected category and scroll position. Keep existing customization indicators and Reset to theme / Reset all actions.

### Typography and color shortcuts

Use a small Design-only toolbar for access to existing settings:

- **Font pairing:** direct access to the existing form-wide font selector.
- **Colors:** opens a focused panel grouped by scope: Base colors, Header, Page, Form, Fields, Sections, Buttons. These are shortcuts to the same values in the categories, with clear names such as “Header text” or “Input border.” Solid/gradient fill controls keep their complete fill editor.
- **Find setting:** opens the settings search.

The first version does not need movable windows or customizable pinning. Add pinning later if actual use shows people repeatedly need a particular set of controls together. Independent label font-size/weight controls would be new capabilities and are not part of this reorganization. Rich-text content continues to use its existing formatting toolbar.

### Complete proposed hierarchy

Names are plain-language labels. Where a label is clarified below, it still represents the same existing setting. Each main-panel control appears once.

- **Theme & typography**
  - **Typography**
    - Font pairing
  - **Base colors**
    - Accent
    - Text on accent
    - Text
    - Muted text
- **Header & branding**
  - **Content & logo**
    - Logo
    - Title
    - Description
    - Brand name
    - Highlight message
    - Highlight position
  - **Visibility & arrangement**
    - Show / hide header
    - Header arrangement
  - **Background & banner**
    - Header fill
    - Header fill opacity
    - Banner image
    - Banner image opacity
  - **Text colors**
    - Header text
    - Subtitle color
- **Page background**
  - **Fill & image**
    - Page fill
    - Page fill opacity
    - Page image
    - Image fit
    - Image darkening (currently “Scrim”)
    - Image opacity
  - **Embedded page corners**
    - Corner rounding (embedded)
  - **Mesh**
    - Mesh
    - Blob colors
    - Mesh intensity
    - Float animation
  - **Texture**
    - Texture
    - Texture intensity
- **Form container**
  - **Size & spacing**
    - Max content width
    - Density
  - **Fill**
    - Form fill
    - Form fill opacity
  - **Edges & depth**
    - Form corner rounding
    - Border weight
    - Border color
    - Shadow
    - Glass blur
- **Fields & sections**
  - **Inputs**
    - Input style
    - Input fill
    - Input border
  - **Field states**
    - Error color
    - Required marker color
  - **Labels**
    - Label position
    - Label color
    - Label style
  - **Sections**
    - Section headers
    - Section style
    - Section fill
    - Section fill opacity
    - Section border
    - Section border color
- **Layout & navigation**
  - **Survey paging — paginated survey layouts**
    - One question per page
  - **Scroll**
    - Page dividers
  - **Stepper**
    - Progress indicator
    - Small screens
    - Step access
    - “Step 2 of 5” text
  - **Split Hero**
    - Immersive full-bleed
    - Pane side
    - Pane width
    - Flow
    - Progress (brand pane)
  - **Side Nav**
    - Navigation side
    - Rail width
    - Rail shows
    - Step access
    - Small screens
  - **One at a Time**
    - Immersive full-bleed
    - Advance with
    - Progress bar
  - **Tabbed**
    - Tab style
    - Tab alignment
  - **Accordion**
    - Arrow side
    - Open several at once
    - First section starts open
- **Buttons**
  - **Labels**
    - Submit label
    - Next label
    - Back label
    - Continue button label
  - **Arrangement**
    - Button arrangement
  - **Colors**
    - Button fill
    - Button label color
- **After submit**
  - **Choose what happens**
    - After submit: Completion screen / Toast & go
  - **Completion screen — message**
    - Confirmation title
    - Thank-you message
  - **Completion screen — action button**
    - Action button
    - Button label
    - Goes to
    - Button URL
  - **Completion screen — automatic redirect**
    - Auto-redirect
    - Redirect to
    - Redirect URL
    - Redirect delay (seconds)
  - **Toast & go**
    - Toast destination
    - Toast destination URL

### What changes from today

- Global font and base colors move out of Brand & header into Theme & typography.
- Page & form splits into Page background and Form container.
- Layout-specific size controls, progress controls, and page behavior come together in Layout & navigation. Split Hero settings no longer require visiting three separate groups.
- Buttons get their own category instead of sharing a section with every layout’s navigation controls.
- After submit groups each completion path together. Completion-screen and Toast & go settings are presented as branches of the selected mode.
- The existing Fields & sections scope stays intact; field-level content and behavior remain in Build.

### Delivery sequence

1. Reorganize the existing controls, preserving their values, conditions, reset behavior, and preview updates. Add persistent category navigation.
2. Add settings search and the Font pairing / Colors shortcuts using the same underlying controls.
3. Evaluate pinning only after the first two changes have been used.

Acceptance checks: all 99 controls accounted for; all existing layout/form-type conditions preserved; switching categories does not change values; color/font shortcuts and their category controls stay synchronized; reset still restores theme defaults; Build and Structure continue to work as before.

---

## Current implementation inventory

The following is the 2026-10-17 baseline, retained for comparison with the proposal above.

## Using this file

- The hierarchy follows the existing Advanced Design presentation order.
- Keep each stable ID with its setting when moving or renaming items.
- Conditional settings are included even when hidden in a particular form. All listed conditions must match. Hidden settings retain their saved values.
- Counts are registered controls, excluding dropdown choices, nested gradient/color/image controls, editor toolbar buttons, and separate dialogs.
- Build tools, the Structure pane, field-specific properties, and proposed pinned controls are outside this inventory.

## Counts

| Section | Groups | Controls |
| --- | ---: | ---: |
| Brand & header | 4 | 19 |
| Page & form | 4 | 28 |
| Fields & sections | 3 | 14 |
| Navigation & buttons | 3 | 25 |
| After submit | 2 | 13 |
| **Total** | **16** | **99** |

## Above the five sections

- **Simple / Advanced design** — changes the editing lens; switching preserves values.
- **Theme**
  - Current theme name.
  - **Change…** → built-in themes and available org custom themes.
  - Theme gallery filters and “Preview in” layout selector (preview only, separate from the actual Layout setting).
  - Switching with customizations offers **Keep my customizations**, **Use theme as-is**, and **Cancel**.
  - **Edit theme…** → the separate editor listed in Appendix A.
- **Layout → Change…**
  - Continuous flow
    - Scroll
  - Paginated / Nav-driven
    - Stepper
    - Split Hero
    - Split Hero · Conversational
    - Side Nav
    - One at a Time
  - Tabbed & Accordion
    - Tabbed
    - Accordion
- **Customization count / Reset all** — shown when customizations exist.
- **Reset to theme** — shown within groups containing theme overrides.
- Customized indicators on controls/groups; these are status indicators, not additional settings.

## 1. Brand & header

### 1.1. Content & logo (6)

- **Logo** — Image upload. ID: `logo`.
  - Upload image…; Replace and Remove when an image exists; image preview.
- **Title** — Rich text. ID: `title`.
  - Expandable rich-text editor with summary preview and a standard Salesforce formatting toolbar. No custom format list is specified by this component.
- **Description** — Rich text. ID: `description`.
  - Expandable rich-text editor with summary preview and a standard Salesforce formatting toolbar. No custom format list is specified by this component.
- **Brand name** — Rich text. ID: `brandName`.
  - Expandable rich-text editor with summary preview and a standard Salesforce formatting toolbar. No custom format list is specified by this component.
- **Highlight message** — Text. ID: `highlight`.
  - Input hint: Optional announcement line.
- **Highlight position** — Select. ID: `highlightPlacement`.
  - Choices: Pane bottom · Above title.
  - Visible when: Layout: Split Hero; Highlight message is not empty.

### 1.2. Colors (4)

- **Accent** — Color picker. ID: `accent`.
  - Purpose: Your brand color. Buttons, the glow when you click into a field, active steps and progress bars all use it unless you override them.
- **Text on accent** — Color picker. ID: `onAccent`.
  - Purpose: Text on accent-colored highlights and progress indicators. Button labels have their own color under Navigation & buttons.
- **Text** — Color picker. ID: `text`.
  - Purpose: The main text color — answers people type, section titles, most words on the form. Other text colors copy it unless you set them.
- **Muted text** — Color picker. ID: `textWeak`.
  - Purpose: Color of the secondary text — example text inside empty inputs, section descriptions, “Step 2 of 5”, inactive tabs and steps, Back buttons.

### 1.3. Typography (1)

- **Font pairing** — Select. ID: `typography`.
  - Choices: System · Editorial (serif display) · Mono · Geometric · Humanist.
  - Also includes org-configured custom fonts, displayed as “family · custom”; the live list depends on the org.

### 1.4. Header appearance (8)

- **Header** — Select. ID: `headerStyle`.
  - Choices: Shown · Hidden.
  - Visible when: Not layout: Split Hero.
  - Purpose: Hidden removes the whole header band from the form.
- **Arrangement** — Select. ID: `headerArrangement`.
  - Choices: Stacked · Logo beside text · Inline (one row) · Centered · Text only.
  - Visible when: Not layout: Split Hero.
- **Fill** — Solid / gradient fill. ID: `headerBg`.
  - Mode: Solid / Gradient.
  - Solid: color picker and displayed color value.
  - Gradient: preset swatches; Type = Linear / Radial; Angle = 0–360° (Linear only); Start color; End color.
- **Fill opacity** — Slider. ID: `headerBgOpacity`.
  - Range: 0–100.
- **Banner image** — Image upload. ID: `bannerImage`.
  - Upload image…; Replace and Remove when an image exists; image preview.
- **Image opacity** — Slider. ID: `bannerOpacity`.
  - Range: 0–100.
  - Visible when: Banner image is nonempty.
  - Purpose: Lower fades the banner into the header fill color.
- **Header text** — Color picker. ID: `headerText`.
  - Purpose: Color of the title and brand name in the header (and Split Hero’s left pane). Empty = same as Text.
- **Subtitle color** — Color picker. ID: `headerTextWeak`.
  - Purpose: Color of the subtitle line in the header. Empty = same as Muted text.

## 2. Page & form

### 2.1. Size & spacing (8)

- **Max content width** — Select. ID: `maxWidth`.
  - Choices: Layout default · Narrow · Medium · Wide · Full.
  - Purpose: Layout default lets each layout pick its own comfortable width.
- **Density** — Select. ID: `density`.
  - Choices: Comfortable · Compact.
- **Immersive full-bleed** — On / off. ID: `fullBleed`.
  - Visible when: Layout: Split Hero.
  - Purpose: On: the split owns the whole screen and the form floats as a card. Off: a regular carded pane inside the page.
- **Immersive full-bleed** — On / off. ID: `oaatBleed`.
  - Visible when: Layout: One at a Time.
  - Purpose: On: the question sits straight on the page, like a conversation. Off: sections advance inside a card.
- **Pane side** — Select. ID: `paneSide`.
  - Choices: Left · Right.
  - Visible when: Layout: Split Hero.
  - Purpose: Which side the brand pane sits on. The form takes the other side.
- **Pane width** — Select. ID: `paneRatio`.
  - Choices: Half · One-third.
  - Visible when: Layout: Split Hero.
  - Purpose: Half = pane and form split evenly. One-third = smaller pane, more room for the form.
- **Side** — Select. ID: `railSide`.
  - Choices: Left · Right.
  - Visible when: Layout: Side Nav.
- **Rail width** — Select. ID: `railWidth`.
  - Choices: Narrow · Standard · Wide.
  - Visible when: Layout: Side Nav.

### 2.2. Page background (7)

- **Fill** — Solid / gradient fill. ID: `pageBg`.
  - Mode: Solid / Gradient.
  - Solid: color picker and displayed color value.
  - Gradient: preset swatches; Type = Linear / Radial; Angle = 0–360° (Linear only); Start color; End color.
- **Fill opacity** — Slider. ID: `pageBgOpacity`.
  - Range: 0–100.
- **Image** — Image upload. ID: `pageImage`.
  - Upload image…; Replace and Remove when an image exists; image preview.
- **Image fit** — Select. ID: `pageFit`.
  - Choices: Cover · Contain · Tile.
  - Visible when: Page background image is set.
- **Scrim** — Slider. ID: `pageScrim`.
  - Range: 0–80.
  - Visible when: Page background image is set.
  - Purpose: A dark veil over the background image — raise it to keep content readable on busy photos.
- **Image opacity** — Slider. ID: `pageImageOpacity`.
  - Range: 0–100.
  - Visible when: Page background image is set.
  - Purpose: Lower fades the image into the page fill color rather than making it see-through.
- **Corner rounding (embedded)** — Select. ID: `pageRadius`.
  - Choices: Square · Crisp · Soft · Rounded · Round · Extra round · Curvy · Pill.
  - Purpose: Rounds the whole scene where the form renders inside Salesforce; full-page and public hosts stay square.

### 2.3. Form appearance (7)

- **Fill** — Solid / gradient fill. ID: `contentBg`.
  - Mode: Solid / Gradient.
  - Solid: color picker and displayed color value.
  - Gradient: preset swatches; Type = Linear / Radial; Angle = 0–360° (Linear only); Start color; End color.
- **Fill opacity** — Slider. ID: `contentBgOpacity`.
  - Range: 0–100.
  - Purpose: Below 100 the panel goes see-through — pair with Glass blur for the frosted look.
- **Corner rounding** — Select. ID: `radius`.
  - Choices: Sharp · Crisp · Soft · Rounded · Round · Extra round · Curvy · Pill.
- **Border weight** — Select. ID: `border`.
  - Choices: Hairline · Bold · None.
- **Border color** — Color picker. ID: `borderColor`.
  - Visible when: Border weight is not None.
- **Shadow** — Select. ID: `shadow`.
  - Choices: None · Soft · Medium · Floating · Hard offset · Deep (dark pages).
- **Glass blur** — Select. ID: `glass`.
  - Choices: Off · Subtle · Standard · Deep.

### 2.4. Background effects (6)

- **Mesh** — Select. ID: `mesh`.
  - Choices: None · Aurora · Dusk · Neon · Custom colors.
- **Blob colors** — Per-blob colors. ID: `meshColors`.
  - Blob 1, Blob 2, … color pickers; the number of rows follows the active preset/custom mesh.
  - Visible when: Mesh is enabled.
- **Mesh intensity** — Select. ID: `meshIntensity`.
  - Choices: Subtle · Medium · Strong.
  - Visible when: Mesh is enabled.
- **Float animation** — On / off. ID: `meshAnimate`.
  - Visible when: Mesh is enabled.
- **Texture** — Select. ID: `texture`.
  - Choices: None · Dots · Grid · Grain.
- **Texture intensity** — Select. ID: `textureIntensity`.
  - Choices: Subtle · Medium · Strong.
  - Visible when: Texture is enabled.

## 3. Fields & sections

### 3.1. Fields (5)

- **Input style** — Select. ID: `inputStyle`.
  - Choices: Standard outline · Boutique underline · Flat filled.
- **Input fill** — Color picker. ID: `fieldBg`.
  - Purpose: Paints the inside of every input box. Empty = the Input style decides (underline stays transparent).
- **Input border** — Color picker. ID: `fieldBorderColor`.
- **Error color** — Color picker. ID: `error`.
- **Required marker** — Color picker. ID: `required`.

### 3.2. Labels (3)

- **Label position** — Select. ID: `labelPosition`.
  - Choices: Top · Left.
  - Visible when: Not form type: survey.
- **Label color** — Color picker. ID: `labelColor`.
  - Purpose: Color of the small captions above inputs (like FIRST NAME). Empty = the Label style decides.
- **Label style** — Select. ID: `labelStyle`.
  - Choices: Default · Uppercase mono · Uppercase small · Muted small.

### 3.3. Sections (6)

- **Section headers** — Select. ID: `sectionHeaders`.
  - Choices: Show · Hide.
  - Purpose: Hides the title row on every section. Want to hide just one? Leave that section’s title empty in Build.
- **Section style** — Select. ID: `sectionStyle`.
  - Choices: Default (Card) · Plain · Card · Boxed · Outline · Subtle.
  - Purpose: Default lets each section keep its own style; picking one forces it on every section.
- **Fill** — Color picker. ID: `sectionBg`.
  - Purpose: Tints every section, replacing the fill its style would use.
- **Fill opacity** — Slider. ID: `sectionBgOpacity`.
  - Range: 0–100.
- **Border** — Select. ID: `sectionBorder`.
  - Choices: Style default · Hidden.
- **Border color** — Color picker. ID: `sectionBorderColor`.
  - Visible when: Border = Style default.

## 4. Navigation & buttons

### 4.1. Buttons (7)

- **Submit label** — Text. ID: `submitLabel`.
- **Next label** — Text. ID: `nextLabel`.
  - Visible when: Paginated layout; Shared Next/Back navigation (excludes One at a Time and conversational Split Hero).
  - Input hint: Next.
- **Back label** — Text. ID: `backLabel`.
  - Visible when: Paginated layout.
  - Input hint: Back.
- **Continue button label** — Text. ID: `advanceLabel`.
  - Visible when: One at a Time, or Split Hero with Flow = One section at a time.
  - Input hint: Continue.
- **Arrangement** — Select. ID: `buttonArrangement`.
  - Choices: Layout default · Together · left · Together · right · Split · Stretch.
  - Purpose: How Back / Next / Submit line up. Layout default = each layout’s own arrangement.
- **Button fill** — Color picker. ID: `submitBg`.
  - Purpose: Empty = buttons wear the Accent color.
- **Button label color** — Color picker. ID: `submitText`.
  - Purpose: Empty = auto-picks a readable dark or light for the button fill.

### 4.2. Progress & navigation (12)

- **Progress indicator** — Select. ID: `stepperMode`.
  - Choices: Numbered steps · Dots · Progress bar.
  - Visible when: Layout: Stepper.
- **Small screens** — Select. ID: `stepperNarrow`.
  - Choices: Dots · Progress bar.
  - Visible when: Layout: Stepper.
  - Purpose: What the steps collapse into when they don’t fit — small screens, or many long step names.
- **Step access** — Select. ID: `stepperNavigation`.
  - Choices: Unlock in order · Jump to any step.
  - Visible when: Layout: Stepper.
- **“Step 2 of 5” text** — On / off. ID: `stepperCount`.
  - Visible when: Layout: Stepper.
- **Style** — Select. ID: `tabStyle`.
  - Choices: Underline · Pills · Enclosed.
  - Visible when: Layout: Tabbed.
- **Alignment** — Select. ID: `tabAlignment`.
  - Choices: Left · Centered · Stretch across.
  - Visible when: Layout: Tabbed.
- **Rail shows** — Select. ID: `railContent`.
  - Choices: Page links · Links + progress.
  - Visible when: Layout: Side Nav.
- **Step access** — Select. ID: `railNavigation`.
  - Choices: Jump to any page · Unlock in order.
  - Visible when: Layout: Side Nav.
- **Small screens** — Select. ID: `railNarrow`.
  - Choices: Chips across the top · Collapse into a menu.
  - Visible when: Layout: Side Nav.
- **Progress bar** — On / off. ID: `oaatProgress`.
  - Visible when: Layout: One at a Time.
- **Progress (brand pane)** — Select. ID: `heroProgress`.
  - Choices: Step dots · Progress bar · None.
  - Visible when: Layout: Split Hero.
- **Arrow side** — Select. ID: `iconPosition`.
  - Choices: Left · Right.
  - Visible when: Layout: Accordion.
  - Purpose: Which side of the section title the open/close arrow sits on.

### 4.3. Page behavior (6)

- **One question per page** — On / off. ID: `onePerScreen`.
  - Visible when: Paginated layout; Form type: survey.
  - Purpose: Shows each question on its own screen when someone fills this out. Your sections in Build stay exactly as they are.
- **Flow** — Select. ID: `paneFlow`.
  - Choices: All fields together · One section at a time.
  - Visible when: Layout: Split Hero.
- **Advance with** — Select. ID: `advanceTrigger`.
  - Choices: Button click · Button or Return key.
  - Visible when: Layout: One at a Time.
- **Page dividers** — On / off. ID: `showDividers`.
  - Visible when: Layout: Scroll.
- **Open several at once** — On / off. ID: `allowMultiple`.
  - Visible when: Layout: Accordion.
  - Purpose: Off = opening a section closes the previous one.
- **First section starts open** — On / off. ID: `firstPanelOpen`.
  - Visible when: Layout: Accordion.
  - Purpose: Off = every section starts closed.

## 5. After submit

### 5.1. Confirmation (7)

- **After submit** — Choice tiles. ID: `asMode`.
  - Choices: Completion screen · Toast & go.
- **Confirmation title** — Text. ID: `asTitle`.
  - Visible when: After submit = Completion screen.
  - Input hint: Optional title.
- **Thank-you message** — Rich text. ID: `asMessage`.
  - Expandable rich-text editor with summary preview and a standard Salesforce formatting toolbar. No custom format list is specified by this component.
  - Visible when: After submit = Completion screen.
  - Input hint: Thank you! Your response has been recorded..
- **Action button** — On / off. ID: `asActionButton`.
  - Visible when: After submit = Completion screen.
- **Button label** — Text. ID: `asButtonLabel`.
  - Visible when: After submit = Completion screen; Action button = On.
  - Input hint: Continue.
- **Goes to** — Select. ID: `asButtonGoesTo`.
  - Choices: The new / updated record · Custom URL.
  - Visible when: After submit = Completion screen; Action button = On.
- **Button URL** — Text. ID: `asButtonUrl`.
  - Visible when: After submit = Completion screen; Action button = On; Goes to = Custom URL.
  - Input hint: https://….

### 5.2. Redirect (6)

- **Auto-redirect** — On / off. ID: `asAutoRedirect`.
  - Visible when: After submit = Completion screen.
- **Redirect to** — Select. ID: `asRedirectTo`.
  - Choices: The new / updated record · Custom URL.
  - Visible when: After submit = Completion screen; Auto-redirect = On.
- **Redirect URL** — Text. ID: `asRedirectUrl`.
  - Visible when: After submit = Completion screen; Auto-redirect = On; Redirect to = Custom URL.
  - Input hint: https://….
- **Redirect delay (seconds)** — Number. ID: `asRedirectDelay`.
  - Range: 0–60.
  - Visible when: After submit = Completion screen; Auto-redirect = On.
- **Go to** — Select. ID: `asToastGoTo`.
  - Choices: The new / updated record · Custom URL.
  - Visible when: After submit = Toast & go.
- **URL** — Text. ID: `asToastUrl`.
  - Visible when: After submit = Toast & go; Go to = Custom URL.
  - Input hint: https://….

## Appendix A. Separate “Edit theme…” dialog

This dialog edits a reusable theme definition. It is reachable from Advanced Design, but its fields are not additional entries in the five sections above. Labels below match the dialog, including differences from the main panel.

- **Theme identity**
  - Theme name.
  - Start from — built-in base theme; shown when creating a theme.
- **Colors**
  - Accent — color picker. ID: `themeEditor.accent`.
  - Button text — color picker. ID: `themeEditor.onAccent`.
  - Text — color picker. ID: `themeEditor.text`.
  - Muted text — color picker. ID: `themeEditor.textWeak`.
  - Page fill — color picker. ID: `themeEditor.pageBg`.
  - Panel fill — color picker. ID: `themeEditor.contentBg`.
  - Header fill — color picker. ID: `themeEditor.headerBg`.
  - Focus color — color picker. ID: `themeEditor.focus`.
  - Error color — color picker. ID: `themeEditor.error`.
  - Required marker — color picker. ID: `themeEditor.required`.
- **Shape & type**
  - Font pairing. ID: `themeEditor.typography`.
    - Choices: System · Editorial (serif display) · Mono · Geometric · Humanist.
  - Corner rounding. ID: `themeEditor.radius`.
    - Choices: Sharp · Crisp · Soft · Rounded · Round · Extra round · Curvy · Pill.
  - Border weight. ID: `themeEditor.border`.
    - Choices: Hairline · Bold.
  - Density. ID: `themeEditor.density`.
    - Choices: Comfortable · Compact.
  - Shadow. ID: `themeEditor.shadow`.
    - Choices: None · Soft · Medium · Floating · Hard offset.
  - Texture. ID: `themeEditor.texture`.
    - Choices: None · Dots · Grid.
  - Mesh. ID: `themeEditor.mesh`.
    - Choices: None · Aurora · Dusk.
  - Glass blur — on / off. ID: `themeEditor.glass`.
- **Actions**
  - Save as new.
  - Save — when editing an existing custom theme.
  - Create theme — when creating a theme.
  - Cancel / Close.

## Appendix B. Notes for regrouping

- Font pairing is the standalone typography control in the main panel. The earlier mockup’s dedicated label font-size and font-weight controls are **not current registered controls**. Rich-text content has its own formatting toolbar.
- Required marker is a color setting here; making a field required belongs to Build.
- Main-panel “Text on accent” and theme-editor “Button text” refer to the accent-text palette property. Navigation button label color has a separate main-panel control.
- Repeated labels (Fill, Image opacity, Small screens, URL) can represent different settings. Keep the stable IDs with them.
- Controls with different visibility gates can share a stored value; they are counted as separate UI controls.
- Conditional layout behavior should stay with its controls when reorganizing.
- None of the proposed toolbar or pinning features are included as existing features.

## Sources

- [finalDesignRegistry.js](../../force-app/main/default/lwc/finalDesignRegistry/finalDesignRegistry.js)
- [finalDesignPanel.js](../../force-app/main/default/lwc/finalDesignPanel/finalDesignPanel.js)
- [finalGalleryPicker.js](../../force-app/main/default/lwc/finalGalleryPicker/finalGalleryPicker.js)
- [finalThemeGallery.js](../../force-app/main/default/lwc/finalThemeGallery/finalThemeGallery.js)
- [finalGradientControl.js](../../force-app/main/default/lwc/finalGradientControl/finalGradientControl.js)
- [finalColorControl.js](../../force-app/main/default/lwc/finalColorControl/finalColorControl.js)
- [finalImageUploader.js](../../force-app/main/default/lwc/finalImageUploader/finalImageUploader.js)
- [finalThemeEditor.js](../../force-app/main/default/lwc/finalThemeEditor/finalThemeEditor.js)
- [finalLayoutRegistry.js](../../force-app/main/default/lwc/finalLayoutRegistry/finalLayoutRegistry.js)
- [finalDesignPanel.html](../../force-app/main/default/lwc/finalDesignPanel/finalDesignPanel.html)
- [finalGradientControl.html](../../force-app/main/default/lwc/finalGradientControl/finalGradientControl.html)
- [finalImageUploader.html](../../force-app/main/default/lwc/finalImageUploader/finalImageUploader.html)
- [finalThemeEditor.html](../../force-app/main/default/lwc/finalThemeEditor/finalThemeEditor.html)
