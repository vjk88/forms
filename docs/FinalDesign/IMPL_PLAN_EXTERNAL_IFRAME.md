# External website iframe implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the complete public form, the current question and the final message visible in an external website, with one page to scroll.

**Architecture:** Give the existing guest host a dedicated, content-sized Experience Cloud page. The form reports its height and requests that the website show a new step. The website alone sizes the iframe and scrolls the outside page.

**Tech Stack:** Salesforce LWR, Lightning Web Components, ResizeObserver, postMessage, plain HTML and JavaScript, LWC Jest and Playwright.

**Spec:** [Guest delivery §A2–A3](specs/GUEST_PREFILL_LOOKUP_SPEC.md#a3-iframe-embed-bridge), [guest setup §6](GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe), [runtime rules](RUNTIME_NOTES.md), [public switch decision](IMPL_PLAN_FLOW_AND_PUBLIC.md) and [live iframe QA](qa/external-iframe-2026-12-14/README.md).

**Status** — Proposed, 15 December 2026. Code baseline `ac422cfc`. No runtime, site configuration or publication changes in this plan-writing pass.

## Global Constraints

- Keep a single `finalFormViewer`. Only `finalGuestHost` knows about the guest site and parent window. No changes to Apex, guest permissions, public eligibility, answer storage, published versions or Studio's public-link setting.
- Preserve the full-height public page, Lightning, Studio preview, the script-free 800 px iframe and personal links. Preserve form ID, language, prefill, invitation and tracking parameters. Never republish a form just to change its embed.
- Keep communication one-way from child to parent, with one numeric value per message. The new scroll request below is a proposed extension to the current height-only specification. No answers, tokens, field identities, URLs or completion details cross that boundary.
- Keep the existing per-site framing allow-list guidance. TestSite returned `frame-ancestors *`. Do not copy that setting into customer setup or widen access as part of this work.

## Review Focus

1. A form closed before first render must explain why the visitor cannot proceed, even if the loading and closed states have the same size.
2. A short step after a long one must shrink and show its first question, including two equal-height screens on one authored page.
3. A failed Next must keep the error in view. Typing, validation, file uploads and delayed images must never trigger an unsolicited jump to the top.
4. A hidden, reconnected or replaced iframe must resume at the right height without replaying a previous navigation. Two forms from one site must operate independently.
5. A fixed frame, a direct link and the Studio preview must retain their current layout, including wide split and docked rail behavior.

---

## Decision and visitor experience

**Use one dedicated page per site for automatic sizing.** For example, Riverside keeps `/form` for links and fixed iframes and adds `/embed` for automatic sizing. The administrator places the same **Final Guest Form Host** on the new page once. Every public form can use it. No new per-form setting.

| Situation | What should happen |
| --- | --- |
| No new site setup or the CMS strips scripts | The site owner can use the existing 800 px scrolling iframe and a visible **Open form in a new tab** link. The normal URL remains usable. |
| A visitor misses Years of experience | Next reveals the error in context. The visitor types 4. The page adjusts to the changing message without dragging them away. |
| The visitor presses Next again | The next step starts with the weekend availability question in view, even if the last step was twice as tall. Back restores the values. |
| A visitor changes two VIP tickets to one | The total changes from $264 to $132. The conditional contact field disappears and the space closes. Returning to two brings the field back. |
| Submission succeeds or the form has closed | The confirmation or closed message is readable on arrival. A subsequent visitor starts with the size of their own form. |

**Tradeoff.** A dedicated page costs an admin one additional page and existing auto-height customers one snippet replacement. The strongest alternative is to detect every iframe on the existing page. Fixed and automatic snippets both use the same URL today, and the child receives no instructions from the parent. The existing site also surrounds the form with its own layout. A single switch for all iframes would change fixed frames and still leave site-dependent spacing. Keep the fixed option as the immediate workaround and rollback.

**Compatibility.** Leave the ordinary host's existing height message available for legacy listeners. Suppress the loading collapse as described in Task 2. A legacy listener cannot reposition the website or account for arbitrary site decorations. Document that it needs the new page **and** listener for the full fix. Do not silently change the public URL in Final Settings.

### What the evidence changes

| Observed in the [56 recorded runs](qa/external-iframe-2026-12-14/measurements.csv) | Engineering consequence |
| --- | --- |
| All 38 auto-height runs reached 1 px. The guest loading state used 40% of the height the parent just applied. | Keep the initial frame stable until there is content or an error to measure. |
| The root began 51 px below the document top and TestSite added 51 px below it. Only 26 of 44 px of Submit and 5 of 24 px of the closed message fit. | Verify a bare layout on a **published** site. Never add 102 px to every form. |
| The tabbed form grew from 1,459 to 2,314 px and stayed there on return. The page frame and some layouts size themselves from the viewport. | Remove viewport-dependent minimums and inner scrolling in content-sized mode only. |
| After validation the parent remained 624 px down. The next step rendered successfully above the visible area. | Make navigation an explicit signal independent of resize. A height change is neither necessary nor sufficient. |

**Source comparisons.** [Typeform's widget](https://github.com/Typeform/embed/blob/main/packages/embed/src/factories/create-widget/create-widget.ts) applies height at the parent. Its [event handlers](https://github.com/Typeform/embed/blob/main/packages/embed/src/utils/create-iframe/get-form-event-handler.ts) distinguish a screen change from a height change and scope events to an embed. Adopt those separations with a small copyable listener and browser window identity. Omit the SDK, form metadata, analytics and inbound commands. Salesforce documents [component-owned DOM](https://developer.salesforce.com/docs/platform/lwc/guide/create-dom.html) and [cross-origin iframe messaging](https://developer.salesforce.com/docs/platform/lightning-components-security/guide/lws-iframes.html). Each layout measures its own panel.

## Implementation sequence

All LWC paths below are relative to [force-app/main/default/lwc](../../force-app/main/default/lwc). Each bundle name denotes its matching files. Run shell commands from the repository root. Keep the original run and its screenshots immutable.

### Task 1 — Turn the failures into a browser check and prove page geometry

**Create** `scripts/qa/iframe-check.cjs`, `scripts/qa/iframe-check.md` and `scripts/qa/fixtures/iframe-parent.html`. Use the existing Playwright dependency. The fixture is the external website. It cannot read the iframe DOM. The test runner can measure both documents separately.

- [ ] Create a read-only runner with `--direct`, `--embed`, `--browsers`, `--out`, `--parent-only` and `--self-test`. Take complete HTTPS page addresses, preserving site path prefixes. Use the QA IDs in the report only on TestSite. Allow an explicit `--fixtures <json>` map keyed by the report’s form keys for another org. Keep all submissions and file selection out of the default run.
- [ ] Implement assertions for height history, true scroll range, first visible question, closed text, button bounds, retained values and parent scroll. Record screenshots and the same per-state measurements as the baseline. Include a sticky host header, a footer after the iframe, two same-origin forms and an initially hidden container. Start with the exact two current guide snippets on a separate loopback origin and an HTTPS parent fixture.
- [ ] Prove the detector rejects a deliberately clipped control, a 1 px collapse, a stale tall frame and a step above the viewport. `node scripts/qa/iframe-check.cjs --self-test` must exit 0 only when all four negative controls fail their individual checks. Live exit codes are 0 for pass, 1 for assertion failure and 2 for a missing prerequisite.
- [ ] Capture a red run against the original page using the commands below. Confirm the three failures visually. An unavailable form, an untrusted parent or a failed network request cannot count as a reproduction.

```powershell
$direct = 'https://rev-5e-dev-ed.develop.my.site.com/form'
$embed = 'https://rev-5e-dev-ed.develop.my.site.com/embed'
node scripts/qa/iframe-check.cjs --direct $direct --embed $direct --browsers chromium --out scratch/iframe-before
```

- [ ] During authorized site QA, create an isolated LWR page with a single guest host, no surrounding header, footer, section minimum, component margins, spacers or padding on any breakpoint. Keep `/form` unchanged. Measure the published page with the **fixed** test parent and long content before relying on it. The guest root must start at document Y = 0 ±1 px and its bottom must match the document end ±1 px when overflowing. Repeat with a short closed form and a deliberately short test viewport.
- [ ] If Builder spacing survives, isolate only that route with a minimal [theme layout](https://developer.salesforce.com/docs/platform/lwc/guide/targets-lightning-community-theme-layout.html) and [page layout](https://developer.salesforce.com/docs/platform/lwc/guide/targets-lightning-community-page-layout.html) as needed. Use `finalEmbedTheme` with a default slot and `finalEmbedLayout` with a named content slot, each with matching `.html`, `.js` and `.js-meta.xml`. Repeat the measurement. If the site still adds uncontrolled space, keep it on fixed height and report the actual obstruction. Never scrape or rewrite Salesforce wrapper DOM.
- [ ] Commit the repeatable checks and any required layout bundles separately from application behavior. Record the verified page setup in the QA instructions.

### Task 2 — Measure content without changing standalone layouts

**Modify** `finalGuestHost` (JS, HTML, CSS and metadata), `finalFormViewer` (JS and HTML), `finalPageFrame` (JS and CSS), `finalNavSplitHero` (JS and CSS) and `finalNavRail` (JS). Test in `finalGuestHost/__tests__/finalGuestHost.test.js`, `finalPageFrame/__tests__/embedded.test.js`, `finalNavSplitHero/__tests__/finalNavSplitHero.test.js`, `finalNavRail/__tests__/stickyDefault.test.js` and new `finalFormViewer/__tests__/contentSized.test.js`.

**Interface.** Expose an optional Boolean `autoHeightEmbed` on [the guest component's existing Builder target](https://developer.salesforce.com/docs/platform/lwc/guide/targets-lightning-community-default.html), labelled **Auto-height website embed**, default false. Activate only on an opted-in page in an iframe. Pass a generic Boolean `contentSized` through the viewer to the frame. The existing `embedded` tri-state belongs to Lightning and preview. Keep its meaning and defaults.

- [ ] Add red tests for the mode combinations and the observer lifecycle. Use the existing mock observer to deliver the loading sequence, equal-size error transition, repeated sizes, shrink, hidden-to-visible transition and reconnect. Assert the observable outputs, including these examples.

```js
expect(postedHeightsDuringGuestLoad).toEqual([])
expect(heightsForReadyThenRepeatedThenSmaller).toEqual([1459, 2314, 1459])
expect(heightsAfterReconnectingAtSameSize).toEqual([1459])
expect(closedMessages).toEqual([{ type: 'finalforms:height', height: 88 }])
expect(directPage.classList.contains('page--content-sized')).toBe(false)
```

- [ ] Run the focused tests below before the change. Confirm assertions fail for the current viewport dependency or missing behavior. Keep the guest and preview regression tests green.

```powershell
$focus = 'finalGuestHost|finalFormViewer|finalPageFrame|finalNav(Stepper|Tabs|Rail|SplitHero|OneAtATime|Accordion)|finalPreviewStage'
node node_modules/@salesforce/sfdx-lwc-jest/bin/sfdx-lwc-jest -- --roots=force-app/main/default/lwc --runInBand --testPathPattern="$focus"
```

- [ ] In the host, keep the observed `.guest-root` mounted and make it contain its children’s margins in content-sized mode. Give loading and unavailable states intrinsic spacing independent of `vh` in that mode. Skip height posts while neither `spec` nor `error` exists, including on the legacy path. Retain the starting iframe height or previous usable height while loading. Always remeasure on the first ready/error render, even if ResizeObserver saw no size change.
- [ ] In `finalPageFrame.pageClass`, add `page--content-sized` only for this mode. Remove the 100vh/100dvh floor, replace 8vh top padding with 32 px in wide cards, keep the narrow 16 px and bleed zero rules, preserve theme, width and type tokens. Disable viewport pinning through the existing `--c-nav-sticky` convention. Verify late fonts, wrapped errors and images can both expand and contract the root.
- [ ] At the dynamic nav's `options` binding, derive a runtime copy of `model.layoutOptions` with an internal `contentSized` value set solely by the viewer. In that mode omit the rail's `dock` and sticky classes. Give carded and bleed split layouts natural height and visible form-column overflow at wide widths, retaining side, ratio and phone stacking. Never mutate the saved layout. Check tall questions in both columns and both pane flows.
- [ ] Coalesce measurement into one animation frame. Send `{ type: 'finalforms:height', height }` using the ceiling of the root's border-box height. Ignore hidden, zero, non-finite and duplicate samples. Do not measure the viewport, the full document's scrollHeight or the tallest prior screen. Reset the cache on a new load, reconnect or return from hidden. Guard queued work with `_loadGen` and connection state, disconnect observers and cancel queued frames on teardown. Preserve ticket and submission lifecycles.
- [ ] Rerun the focused command and the geometry checks on the published, opted-in page when available. Require a stable initial height, complete closed message, growth and shrinkage, and no side effects on the direct page. Commit this scope after the tests pass.

### Task 3 — Bring the new screen into view exactly once

**Modify** `finalFormViewer/finalFormViewer.{js,html}`, `finalGuestHost/finalGuestHost.{js,html}` and the JS in `finalNavStepper`, `finalNavTabs`, `finalNavRail`, `finalNavOneAtATime` and `finalNavSplitHero`. Extend Task 2's host and viewer tests plus `finalNavOneAtATime/__tests__/finalNavOneAtATime.test.js`, `finalNavSplitHero/__tests__/finalNavSplitHero.test.js` and `finalFormViewer/__tests__/delegateSubmit.test.js`.

**Interface.** Each paginating nav supplies `@api getPanelTop(): number | null` measured in guest viewport pixels from its own active `.page-panel` or `.screen-panel`. The viewer emits a non-bubbling `viewreveal` event to its immediate host with numeric `detail.top`. Only the opted-in guest host sends `{ type: 'finalforms:reveal', top }` to the website. This number is the target's distance from the iframe content origin in CSS pixels.

- [ ] Add red tests for Next, Back, tab/rail/step choice, keyboard advance, a same-page screen change, crossing a page in a screen flow, and a delegated confirmation. Include a blocked action, server refusal, error-link click, repeated click on the current tab, accordion toggle, visibility-rule reindex, and reconnect. Run the focused command and confirm the new event expectations fail.

```js
expect(equalHeightNext.reveals).toEqual([96])
expect(crossPageScreenMove.reveals).toHaveLength(1)
expect(blockedNext.reveals).toEqual([])
expect(conditionalFieldChange.reveals).toEqual([])
expect(completion.messages.map(m => m.type)).toEqual(['finalforms:height', 'finalforms:reveal'])
```

- [ ] Gate the viewer's reveal work on `contentSized`. For ordinary paginated layouts schedule a reveal only after `handleNext` or `handleBack` actually moves, or `handlePageChange` accepts a different index. Never infer navigation from a changed index during rendering. Preserve tab roving focus and the existing error targeting in `_requestFocus`, `handleBlockedJump`, `handleAdvanceBlocked` and `_applyServerErrors`.
- [ ] In the two `_go` methods that own screen changes, emit a local `screenchange` only after a successful move, including moves within one page. Listen at the viewer's dynamic nav. Keep `pagechange` for page bookkeeping and existing panel focus. Use only `screenchange` to trigger the reveal on these paths. Treat `completeSubmit()` as a separate successful transition to the rendered `c-final-after-submit`. Keep timers, Continue actions and failed-submit behavior intact.
- [ ] Resolve the latest target after render using the nav's public method or the viewer-owned confirmation host. Cancel stale work on disconnect, form replacement or error targeting. The guest host subtracts the root's viewport top, rounds and clamps the result within the measured root. Flush any changed height before the reveal. A missing target must never send a guessed scroll. Equal-height navigation still sends a reveal. Do not deduplicate separate user moves by coordinate.
- [ ] Rerun the focused command. Verify the standalone viewer never contacts a parent, the browser still focuses the first red field and no new scroll follows an input or ordinary resize. Commit the navigation change and its tests together.

### Task 4 — Ship the website listener and migration instructions

**Modify** `GUEST_SITE_SETUP.md` §6, `specs/GUEST_PREFILL_LOOKUP_SPEC.md` §A3 and Task 1's runner and fixture. Keep a single copyable example in the guide. Execute that exact code in the browser test by extracting a uniquely marked HTML block and substituting only the trusted QA URLs.

- [ ] Test the existing listener first. Show that an equal-height navigation leaves the outer page stranded and that a second form needs an independent listener. Add tests for a sticky header, missing script, invalid geometry, a removed frame, a second frame on the same origin and a large form exceeding 11,700 px.
- [ ] Install one website listener before the marked iframe markup. Resolve the sending frame among mounted embeds by `event.source === frame.contentWindow` and require the exact HTTPS origin of its configured URL. Accept only positive safe integer heights and nonnegative safe integer reveal offsets within the resized frame. Ignore unrelated messages. Drop queued work for detached frames and remove the listener on teardown. Two copies of the snippet must neither register twice nor reuse a global ID.
- [ ] Give the iframe a real `src`, descriptive title, zero border, 100% width and 800 px initial height in HTML. Keep scrolling allowed and a normal direct link outside the iframe. Leave this functional if the observer or script is missing. On a height message, set only that frame's height. Never scroll solely on resize. Apply growth and shrinkage without an animated height transition. Keep fallback scrolling available if the CMS caps the frame.
- [ ] On a reveal, apply pending height first, then compute the target from the **current** iframe bounding rectangle plus the reported offset. Allow a configurable sticky-header inset, default 0, plus 16 px breathing room. If the target already sits in the visible upper third, leave it alone. Otherwise move the document just enough to align it below the inset, respecting page ends. Preserve keyboard focus, avoid smooth-scroll races and ignore stale requests after removal. Support ordinary document scrolling first. Document custom scroll containers as a separate integration.
- [ ] Update the guide with both working snippets, page setup checks, migration and rollback. A customer keeps the ordinary link for fixed mode. For auto mode they use the configured embed page, preserve the existing query string, and replace the listener as a unit. The new listener must work with unchanged height messages. Never infer a customer's site path by appending `/embed` to their public URL.
- [ ] Run `node scripts/qa/iframe-check.cjs --self-test` and `node scripts/qa/iframe-check.cjs --parent-only` against local child fixtures with both forms mounted. Confirm no cross-resize or cross-scroll, no load-time jump and usable fallback when scripts are removed. Commit the tested guide, contract and fixture together.

### Task 5 — Verify the delivered site and make the release decision

**Create** `docs/FinalDesign/qa/external-iframe-retest/README.md` and fresh screenshots and measurements in that directory. Keep dated run subfolders. Record the branch, SHA, tested URLs without private query data, engine versions, setup, skipped checks and failures.

- [ ] Run the focused tests, the complete LWC suite, ESLint on changed JS, Prettier checks on changed supported source files and `git diff --check`. Scope Jest to the real LWC root. Unscoped discovery in this checkout included a second copy of the same suites under `.tmp`. Require a clean result or record and isolate a pre-existing failure against the baseline. Compare the final listener with the linked Typeform source and explain any remaining gap.
- [ ] With deployment and publication authorized, validate and deploy only the changed bundles to `revclouddev`. Enable **Auto-height website embed** on the isolated page only. Publish TestSite, wait for the publication job to finish and verify the new behavior in a fresh signed-out session. A metadata deploy or Builder preview does not establish the public result.
- [ ] Repeat the [original matrix](qa/external-iframe-2026-12-14/measurements.csv) on the new page with the new listener for automatic cases, and on the original page for fixed and direct controls. Repeat the legacy snippet separately. Compare **like for like** at 1280 × 900 and 390 × 844, including the additional 320 px touch case. Keep the earlier 38 automatic, 12 fixed and six direct runs identifiable. Read-only coverage and completed submissions must be counted separately.

```powershell
node node_modules/@salesforce/sfdx-lwc-jest/bin/sfdx-lwc-jest -- --roots=force-app/main/default/lwc --runInBand
node scripts/qa/iframe-check.cjs --direct $direct --embed $embed --browsers chromium,firefox,webkit --out scratch/iframe-after
```

| Release check | Pass condition |
| --- | --- |
| Geometry | Starting height holds through guest loading. After assets settle, auto height matches the measured root within 1 CSS px, the child has at most 1 px vertical overflow and neither document scrolls sideways. No resize loop. All 44 px of tested buttons and the full closed line fit inside the frame. |
| Dynamic content | Ratings → About you returns to its previous height within 1 px with unchanged answers and width. VIP quantity 2 → 1 contracts the frame. Confirmation, errors, new uploads, late images, hidden → visible and width changes settle to current content. |
| Navigation | Correct errors then advance, and also advance on the first try by touch and keyboard. After Next, Back or Continue the target panel and first question in the reference case are visible below the website header without further scrolling. An equal-height step also works. Validation keeps its own focus. A fresh visitor is never scrolled on arrival. |
| Layouts | Exercise Stepper, Tabs, Scroll, Accordion, Rail, One at a time, and both Split Hero variants. Add fixtures for missing layouts. Include repeated sections, a large banner and a tall form with a native upload dialog. Confirm usable keyboard focus, dialog controls and preserved answers. |
| Compatibility | Check the public link, fixed frame, old snippet, preview and Lightning. Preserve direct-page fill, preview dimensions, rail docking and split scrolling outside the new mode. Check an unavailable form, a language parameter and a test invitation. |
| Saved data | Repeat the six deliberate QA writes in the [original report](qa/external-iframe-2026-12-14/README.md) with new unique markers. Verify four completed guest surveys, one freeform with all five values and $264 total, and one QA Contact with exactly one linked file of matching size. Confirm no duplicate writes, no parent redirect and an in-frame confirmation. Repeat Chromium's cookie restriction and document its scope. |

- [ ] Capture before/after screenshots of Submit, closed state, the next question, tall-to-short transitions and confirmation. Verify one independent HTTPS staging website and real iOS Safari and Android Chrome when available. Report any missing device or CMS explicitly. Windows WebKit and an intercepted HTTPS parent are separate evidence.
- [ ] Commit the evidence with a pass/fail table. Keep fixed height as the recommended option anywhere sizing or navigation still fails. Roll back an affected website by replacing its automatic snippet with the 800 px fixed snippet pointing at the original public page. No form edits, data rollback or access changes are needed.

**Outside this fix.** The old Guest Live Proof blank-name error and the retired application’s consent placeholder also occurred on direct links. Track them separately. Studio embed generation, customer-site publication and changing access policy are outside this implementation.
