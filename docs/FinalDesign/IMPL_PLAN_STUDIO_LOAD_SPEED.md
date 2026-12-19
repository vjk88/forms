# Implementation plan: make the Studio open faster

Status: **PLAN, not built** (2026-12-18). Measured on revclouddev with the branch from PR 555 deployed.

## The problem, measured

Clicking "Open in Studio" on Event Registration, in a headless browser:

| | First open (fresh cache) | Repeat open |
|---|---|---|
| Click → builder ready | **5.1 s** | 1.9 s |
| Page framework start (new tab) | 1.9 s | 0.13 s |
| Server calls (loadStudio, listVersions, listFonts, listCustomThemes) | 90–150 ms each | 65–90 ms each |
| JavaScript downloaded (uncompressed) | 13.7 MB in 22 files | same, from cache |

The server is fine. The time goes on **downloading and starting code**.

- **The Studio's own package** (`auraCmpDef … c:finalFormStudio`) is 2.7 MB (≈700 KB compressed).
  - About 1 MB of that is ours: 93 `final*` components.
  - About 1.5 MB is Salesforce base components (colour picker, rich text, radio group…), pulled in by our panels.
- **The preview layout package** (`c:finalNavScroll`, loaded through `finalLayoutRegistry`'s `import()`) is another 2.2 MB (≈550 KB compressed), and it loads on every open because the preview draws it at once. 104 of its 211 pieces were **already downloaded** with the Studio package.
- **Every deploy invalidates the browser cache.** Developers almost always get the first-open time. Customers get it after each upgrade.

### Why it is this big
In LWC, every `<c-…>` written in a template is bundled up front, **even inside `lwc:if`**. `finalFormStudio.html` writes out every panel and dialog it can ever show, so every one of them, plus everything they use, downloads before the first paint.

Static estimate of the source sizes (`final*` js+html+css, including comments): moving the panels below out of the first load takes the Studio's own code from **91 bundles / 2.8 MB to 44 bundles / 1.4 MB**. The Salesforce components that only those panels use (colour picker, image uploader, record picker…) go with them.

## What we change

### Slice 0: a repeatable measurement (do first)
- Commit the timing script as `scripts/perf/studio-load.cjs`.
  - It uses Playwright with a frontdoor sign-in.
  - It opens the Studio twice (first open and repeat).
  - It prints the time from click to ready, the server calls, the bytes per file, and how many modules appear in both the Studio and layout packages.
- Record the baseline numbers in this file. Every later slice re-runs the script and writes down its result.

### Slice 1: load the panels only when they are shown
Replace each static `<c-final-…>` below with `<lwc:component lwc:is={…Ctor}>` and a constructor that loads on first need. `finalFormStudio` gets the `lightning__dynamicComponent` capability, as `finalFormViewer` and `finalLayoutRegistry` already have, and that already works inside the Studio host because the preview uses it.

| Panel / dialog | When it loads |
|---|---|
| `finalPropertyPanel` | Right after first paint, in the background, because almost every Build session selects something |
| `finalDesignPanel` | When Design opens (at once if the Studio reopens in Design) |
| `finalTranslatePane` | When Translate opens (same rule) |
| `finalStudioSettingsPanel` | When the Settings drawer opens |
| `finalStudioActionDialog` | When an action (clone/export/import/archive/delete) is picked |
| `finalThemeEditor` | When the theme editor opens |
| `finalFormulaEditor` | When a formula is edited |
| `finalAutofillRuleEditor`, `finalMappingEditor`, `finalHowItWorks` | When their dialog opens |
| `finalRelationshipPicker` | When the picker opens |

JS imports moved to `await import()` at the point of use:
- `finalPublishDialog` (only on Publish);
- `resolveSpecForPublish` from `finalThemeCatalog` (only on Publish).

**One shared loader** in `finalFormStudio`: `_panel(name)`.
- It caches a promise per panel, so loading happens once.
- It re-resolves when the component reconnects. This is the same realm trap `finalFormViewer._refreshNavCtor` documents: a cached constructor from an old realm leaves a blank panel.
- While a panel loads, its area shows the existing loading style (the "Loading…" text already in the version picker, no new pattern).
- If a load fails, the area says "Couldn't load this panel. Reload the page." with a Reload button. No blank area.

Rules:
- Events and properties passed to each panel stay exactly the same. Only the way it is created changes.
- **Restyle never redesign**: nothing looks different once loaded.

### Slice 2: stop the duplicate preview-layout download
Check this first, then pick a fix:
1. Find out why Salesforce's `import()` package for `finalNavScroll` re-ships 104 modules the page already has.
   - Is it every layout, or only the first one loaded?
   - Does it shrink once Slice 1 has made the Studio package smaller? Some of the overlap may be the Salesforce components the panels pulled in.
2. Options, in order of preference:
   - a. **Start the download earlier.** Kick off `getLayout(type).load()` as soon as `loadStudio` returns the layout, not when the viewer mounts, so it runs alongside the rest instead of after it. No duplication fix, but no waiting either.
   - b. **Bundle the most common layout (scroll) statically inside the Studio only.** The viewer keeps loading layouts lazily for respondents.
   - c. **Accept it** if neither helps measurably.
3. The chosen option goes into this plan with numbers before it is built.

### Not in scope
- Salesforce's own page framework start (~1.9 s on a first open in a new tab).
- Opening the Studio in the same tab instead of a new one: the Studio lives on the VF host on purpose (STUDIO_IA).
- Server calls: they are fast.
- The respondent (guest) form: a separate measurement if wanted.

## Guard rails
- New jest guard `finalFormStudio/__tests__/lazyPanels.test.js`. It fails if `finalFormStudio.html` writes any panel from the Slice 1 table as a static `<c-final-…>` tag, so nobody silently undoes this.
- Existing `finalFormStudio` tests that look for a panel in the DOM must wait for it to load (flush promises). jest already resolves `import('c/…')` for the viewer's layouts, so the same mocks apply.
- DESIGN_SYSTEM.md gets one rule: "Panels and dialogs that are not on screen when the Studio opens are loaded on demand. Use the shared loader, never a static tag."

## Done when
- Re-run `scripts/perf/studio-load.cjs`: the Studio package and the first-open time both drop measurably against the Slice 0 baseline. If Slice 1 saves less than ~1 s on a first open, stop and report before Slice 2.
- Every panel still opens and works in the live Studio on the VF host:
  - Build select → properties;
  - Design, Translate and Settings;
  - each action;
  - theme editor, formula, Autofill and mapping dialogs;
  - Publish.
- Also check: reopening the Studio in Design or Translate mode shows that panel, and a tab-away and tab-back has no blank panel.
- Full LWC jest is green apart from the known `textContrastCss` failure that is also on main.
- Deploy exact components only, then republish TestSite.

## Risks
- **The realm-reconnect blank panel** (see above). It is covered by the shared loader re-resolving on reconnect, and tested by a tab-away/back in the live check.
- **A brief "Loading…" the first time** a dialog opens on a slow connection. This is intended: a slower first click on a rarely used dialog in exchange for a faster open every time.
- **Studio tests that assume panels exist synchronously** need small updates. That is expected churn, not a behaviour change.
