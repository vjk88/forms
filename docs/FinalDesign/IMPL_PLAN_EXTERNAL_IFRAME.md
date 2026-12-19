# External website iframe implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal.** Let visitors complete a public form on another website, see the next question or message and use a single page scrollbar in automatic mode.

**Architecture.** One viewer chooses the destination of a visitor's action. The website that mounts an automatic iframe owns page scrolling. Direct links and fixed frames retain local scrolling. Elapsed time and height changes never transfer ownership.

**Tech stack.** Salesforce LWR, Lightning Web Components, ResizeObserver, postMessage, HTML, JavaScript, LWC Jest and Playwright.

**Spec.** [Guest delivery §A2–A3](specs/GUEST_PREFILL_LOOKUP_SPEC.md#a3-iframe-embed-bridge), [guest setup §6](GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe), [runtime rules](RUNTIME_NOTES.md), [public switch decision](IMPL_PLAN_FLOW_AND_PUBLIC.md) and [live iframe QA](qa/external-iframe-2026-12-14/README.md).

**Status.** Releases 1A, 1B and 1C are on TestSite in `revclouddev`. The [Release 1 QA report](qa/external-iframe-retest/README.md) lists the remaining acceptance checks. Keep the automatic snippet on TestSite until Release 2 passes.

## Release order and elapsed time

| Release | Deliverable | Elapsed time from start to merge | Human engineering effort | Hands-on owner time |
| --- | --- | ---: | ---: | ---: |
| [0](IMPL_PLAN_UPLOAD_ERROR_VISIBILITY.md) | Shared upload error visibility fix | 20–40 min | 1–2 h | 0–5 min |
| [1](#release-1-automatic-sizing-and-successful-navigation) | [Site geometry](#1a-browser-checks-and-site-layout), [sizing and lists](#1b-content-sizing-and-inline-results), [navigation and listener](#1c-successful-navigation-and-the-website-listener) | 2–4 h | 14–23 h | 15–30 min |
| [2](#release-2-validation-focus) | Field and group validation, error links and keyboard focus | 1½–3 h | 6–10 h | 10–15 min |
| [3](#release-3-submission-messages) | Submission outcomes without a field | 45–90 min | 2–4 h | 5–10 min |
| [Final verification](#general-availability-checks) | Combined site matrix and release decision after the last merge | 1–2 h after merge | 4–8 h | 15–30 min |
| **Four releases and verification** | **Total** | **About 6–11 h** | **27–47 h** | **45–90 min** |

These are provisional estimates for continuous AI-assisted work with prompt review and working org and staging access. Releases 0–3 take about 5–9 hours through the last merge. Each release clock starts when work begins and ends at its GitHub merge, including implementation, tests, review, fixes, validation and release-specific deployment checks. Record actual start and merge timestamps and any waiting time in each PR, then recalibrate the remaining estimates. The final combined verification has its own clock. Human effort and hands-on owner time are separate comparisons.

**Release 0 ships first.** Use the [standalone viewer fix and regression plan](IMPL_PLAN_UPLOAD_ERROR_VISIBILITY.md). It corrects stale upload messages on ordinary forms independently of embedding. The remaining releases start from that corrected baseline and preserve normal viewer behavior.

**Delivery rule.** Branch each release from the previous accepted baseline. Each gets its own commits, draft PR, tests, validation, deployment verification and rollback. Merging a release does not authorize a customer rollout.

| Release | Allowed use |
| --- | --- |
| 0 | Independent shared viewer fix |
| 1 | **TestSite only. No automatic embeds on customer sites.** Local test fixtures remain available for engineering checks. |
| 2 | Controlled customer pilot only after Release 2 ships and validation focus passes its published-site checks |
| 3 | General availability only after the combined release checks pass |

Continue recommending the fixed snippet outside approved pilots until general availability.

## Global constraints

- Keep a single `finalFormViewer`. Only `finalGuestHost` knows about the guest site and parent window. No changes to Apex, guest permissions, public eligibility, answer storage, published versions or Studio's public-link setting.
- Preserve the full-height public page, Lightning, Studio preview, the script-free 800 px iframe and personal links. Preserve form ID, language, prefill, invitation and tracking parameters. Never republish a form just to change its embed.
- Keep communication one-way from child to parent, with one numeric value per message. The new scroll request below is a proposed extension to the current height-only specification. No answers, tokens, field identities, URLs or completion details cross that boundary.
- Keep the existing per-site framing allow-list guidance. TestSite returned `frame-ancestors *`. Do not copy that setting into customer setup or widen access as part of this work.
- Preserve submission keys, ticket refresh, confirmation-only retries, locks, answers, timers and redirects. Only a confirmed save shows success.
- Share validation and target selection across environments. Limit mode differences to focus delivery and which document moves. Testing requires no extra Studio control.
- `finalforms:height` describes size. `finalforms:scrollto` requests a destination. Keep `_reveal` and `revealKeys` for displaying validation errors.

## Visitor experience and scroll ownership

**Use one dedicated page per site for automatic sizing.** For example, Riverside keeps `/form` for links and fixed iframes and adds `/embed` for automatic sizing. The administrator places the same **Final Guest Form Host** on the new page once. Every public form can use it. No new per-form setting.

| Website setup | What the visitor gets | Who moves the page |
| --- | --- | --- |
| Direct link, Lightning or Studio preview | Current form experience | Existing host and viewer |
| Fixed snippet for a CMS that limits height or scripts | Real 800 px scrolling iframe on the ordinary page and a direct link | Form inside the iframe |
| Automatic snippet on an unrestricted website | The script installs the listener first, then mounts the iframe on the opted-in page | Website for automatic navigation |
| CMS removes the automatic snippet's script | The ordinary **Open form in a new tab** link still works. No automatic iframe is created. | Visitor opens the direct page |

Never wait a frame or 150 ms to decide that the website is missing. A delayed listener can still apply the height after the child has scrolled. A CMS that unexpectedly caps a running automatic iframe is unsupported for automatic sizing. Keep the live frame, its answers, manual scrolling and the direct link intact. Discard unusable offsets, never reload or switch URLs mid-attempt, and advise the administrator to use the fixed snippet for future visits.

| Visitor action | Expected result | First delivered |
| --- | --- | --- |
| Correct a rejected email, attach a file and submit while it is being checked | The current upload message replaces the previous refusal. The visitor can retry. | 0 |
| Move to a shorter step or another screen of equal height | The weekend availability question starts in view. Back restores the answers. | 1 |
| Change two VIP tickets to one | The total changes from $264 to $132. The conditional contact field and extra space disappear without a navigation request. | 1 |
| Search for an address or record at the bottom | Results expand below the input. Following controls move down temporarily and return on close. | 1 |
| Submit successfully or arrive at a closed form | The confirmation is readable. Initial closed text never scrolls the website. | 1 |
| Miss Years of experience, then type 4 | Next brings the invalid control into view once. Editing clears the error without another jump. | 2 |
| Choose the second error link inside a collapsed group | The right entry opens and receives focus. | 2 |
| Lose the connection on Submit | The existing explanation comes into view. A confirmed retry shows one confirmation. | 3 |

**Tradeoff.** A dedicated page costs an admin one additional page and existing auto-height customers one snippet replacement. An explicit URL parameter on the existing page could distinguish automatic from fixed embeds. It would still inherit site headers and spacing, including the 51 px above and below the form measured on TestSite. Prove the dedicated route's geometry in Release 1A. Keep the fixed option as the immediate workaround and rollback.

**Compatibility.** Leave the ordinary host's existing height message available for legacy listeners. Suppress the loading collapse as described in Release 1B. A legacy listener cannot reposition the website or account for arbitrary site decorations. Document that it needs the new page **and** listener for the full fix. Do not silently change the public URL in Final Settings.

### What the evidence changes

| Observed in the [56 recorded runs](qa/external-iframe-2026-12-14/measurements.csv) | Engineering consequence |
| --- | --- |
| All 38 auto-height runs reached 1 px. The guest loading state used 40% of the height the parent just applied. | Keep the initial frame stable until there is content or an error to measure. |
| The root began 51 px below the document top and TestSite added 51 px below it. Only 26 of 44 px of Submit and 5 of 24 px of the closed message fit. | Verify a bare layout on a **published** site. Never add 102 px to every form. |
| The tabbed form grew from 1,459 to 2,314 px and stayed there on return. The page frame and some layouts size themselves from the viewport. | Remove viewport-dependent minimums and inner scrolling in content-sized mode only. |
| After validation the parent remained 624 px down. The next step rendered successfully above the visible area. | Make navigation an explicit signal independent of resize. A height change is neither necessary nor sufficient. |

**Source comparisons.** [Typeform's widget](https://github.com/Typeform/embed/blob/main/packages/embed/src/factories/create-widget/create-widget.ts) applies height at the parent. Its [event handlers](https://github.com/Typeform/embed/blob/main/packages/embed/src/utils/create-iframe/get-form-event-handler.ts) distinguish a screen change from a height change and scope events to an embed. Adopt those separations with a small copyable listener and browser window identity. Omit the SDK, form metadata, analytics and inbound commands. Salesforce documents [component-owned DOM](https://developer.salesforce.com/docs/platform/lwc/guide/create-dom.html) and [cross-origin iframe messaging](https://developer.salesforce.com/docs/platform/lightning-components-security/guide/lws-iframes.html). Each layout measures its own panel.

**Additional evidence.** In an isolated Chrome fixture a 90 ms parent delay caused a one-frame fallback to scroll internally before the resize. A 150 ms wait still failed with a 320 ms parent delay. A 220 px root in an 800 px viewport also reported an 800 px document height. Reproduce these as local controls. They explain the ownership and measurement choices and are separate from published-site QA.

## Checks for each release

All LWC paths below are relative to [force-app/main/default/lwc](../../force-app/main/default/lwc). Each bundle name denotes its matching files. Run shell commands from the repository root. Keep the original run and its screenshots immutable.

- [ ] Start each release with its failing tests. Run the focused command before and after changes, then the full LWC suite, ESLint on changed JS, Prettier checks on supported changed source and `git diff --check`. Scope Jest to the real LWC root to exclude stale suites under `.tmp`. Isolate any existing failures against the previous baseline.
- [ ] For Releases 1–3 add a shared test-only mount helper in `finalFormViewer/__tests__/contentSized.test.js`. Exercise the same fixtures with `contentSized` false and true via `describe.each([false, true])`. Use real renderers and navs in integration cases. Extend the scenarios release by release. Keep guest-host tests for actual opt-in and parent messages.
- [ ] Validate the changed metadata against `revclouddev` with a check-only deploy, then deploy it. Publish TestSite as needed, wait for publication and verify a fresh signed-out session. Report the local commits, validation, deployment, publication and live checks. Ask the owner before pushing or changing a PR and before merging. Use Sol for approved PR and merge work. Record scope, exclusions and rollback in the PR.

```powershell
$focus = 'finalGuestHost|finalFormViewer|finalPageFrame|finalNav(Stepper|Tabs|Rail|SplitHero|OneAtATime|Accordion|Scroll)|finalAfterSubmit|finalSubmitBar|finalLayoutZones|finalSectionRenderer|finalElementRenderer|finalLookup|finalAddressSearch|finalPreviewStage'
node node_modules/@salesforce/sfdx-lwc-jest/bin/sfdx-lwc-jest -- --roots=force-app/main/default/lwc --runInBand --testPathPattern="$focus"
node node_modules/@salesforce/sfdx-lwc-jest/bin/sfdx-lwc-jest -- --roots=force-app/main/default/lwc --runInBand
git diff --check
```

## Release 1. Automatic sizing and successful navigation

**PR** `codex/iframe-sizing-navigation`. Deliver 1A–1C together. This release addresses the three original failures. Retain existing validation targeting, focus and error scrolling until Release 2, including the current renderer glide. Do not send an extra website scroll for a failed move, error link or refused submission in Release 1.

### 1A. Browser checks and site layout

**Create** `scripts/qa/iframe-check.cjs`, `scripts/qa/iframe-check.md` and `scripts/qa/fixtures/iframe-parent.html`. Use the existing Playwright dependency. The fixture is the external website. It cannot read the iframe DOM. The test runner can measure both documents separately.

- [x] Create a read-only runner with `--direct`, `--embed`, `--browsers`, `--out`, `--parent-only` and `--self-test`. Take complete HTTPS page addresses, preserving site path prefixes. Use the QA IDs in the report only on TestSite. Allow an explicit `--fixtures <json>` map keyed by the report’s form keys for another org. Keep all submissions and file selection out of the default run.
- [x] Record height history, scroll ranges and positions in both documents, the focused control, first question, closed text, button and open list bounds, retained answers and screenshots. Trace scrolling from the initiating action through layout settling so a second jump cannot hide behind a correct final screenshot. Include a sticky host header, footer, two same-origin forms and an initially hidden container. Freeze both pre-change guide snippets in the fixture for the original and legacy controls. Exercise them on a separate loopback origin and an HTTPS parent fixture.
- [x] Prove the detector rejects a deliberately clipped control, a 1 px collapse, a stale tall frame and a step above the viewport. `node scripts/qa/iframe-check.cjs --self-test` must exit 0 only when all four negative controls fail their individual checks. Live exit codes are 0 for pass, 1 for assertion failure and 2 for a missing prerequisite.
- [x] Capture a red run against the original page using the commands below. Confirm the three failures visually. An unavailable form, an untrusted parent or a failed network request cannot count as a reproduction.

```powershell
$direct = 'https://rev-5e-dev-ed.develop.my.site.com/form'
$embed = 'https://rev-5e-dev-ed.develop.my.site.com/embed'
# Reproduce the baseline with both arguments pointing at the ordinary page.
node scripts/qa/iframe-check.cjs --direct $direct --embed $direct --browsers chromium --out scratch/iframe-before
```

- [x] During authorized site QA, create an isolated LWR page with a single guest host, no surrounding header, footer, section minimum, component margins, spacers or padding on any breakpoint. Keep `/form` unchanged. Measure the published page with the **fixed** test parent and long content before relying on it. The guest root must start at document Y = 0 ±1 px and its bottom must match the document end ±1 px when overflowing. Repeat with a short closed form and a deliberately short test viewport.
- [x] If Builder spacing survives, isolate only that route with a minimal [theme layout](https://developer.salesforce.com/docs/platform/lwc/guide/targets-lightning-community-theme-layout.html) and [page layout](https://developer.salesforce.com/docs/platform/lwc/guide/targets-lightning-community-page-layout.html) as needed. Use `finalEmbedTheme` with a default slot and `finalEmbedLayout` with a named content slot, each with matching `.html`, `.js` and `.js-meta.xml`. Repeat the measurement. If the site still adds uncontrolled space, keep it on fixed height and report the actual obstruction. Never scrape or rewrite Salesforce wrapper DOM.
- [x] Commit the repeatable checks and any required layout bundles separately from application behavior. Record the verified page setup in the QA instructions.

### 1B. Content sizing and inline results

**Deployed to TestSite.** The Builder switch defaults to off. Only the `/embed` view has **Auto-height website embed** enabled. The [published site checks](../../scripts/qa/iframe-check.md#release-1b-on-testsite) cover loading, sizing, date entry and dropdowns. Lookup and address results used simulated data in local browsers. Live search coverage remains open.

**Modify** `finalGuestHost` (JS, HTML, CSS and metadata), `finalFormViewer` (JS and HTML), `finalPageFrame` (JS and CSS), `finalNavSplitHero` (JS and CSS) and `finalNavRail` (JS). For respondent lists, include `finalElementRenderer` (HTML and JS), `finalLookup` and `finalAddressSearch` (HTML, JS and CSS). The Studio pickers `finalTypeahead` and `finalRelationshipPicker` are outside this change.

**Tests** — Extend `finalGuestHost/__tests__/finalGuestHost.test.js`, `finalPageFrame/__tests__/embedded.test.js`, `finalNavSplitHero/__tests__/finalNavSplitHero.test.js`, `finalNavRail/__tests__/stickyDefault.test.js`, `finalLookup/__tests__/finalLookup.test.js` and `finalAddressSearch/__tests__/finalAddressSearch.test.js`. Add `finalFormViewer/__tests__/contentSized.test.js`.

**Interface.** Expose an optional Boolean `autoHeightEmbed` on [the guest component's existing Builder target](https://developer.salesforce.com/docs/platform/lwc/guide/targets-lightning-community-default.html), labelled **Auto-height website embed**, default false. Activate only on an opted-in page inside an iframe with `ResizeObserver` available. Pass a generic Boolean `contentSized` through the viewer to the frame. The existing `embedded` tri-state belongs to Lightning and preview. Keep its meaning and defaults.

- [x] Add red tests for the mode combinations and the observer lifecycle. Use the existing mock observer to deliver the loading sequence, equal-size error transition, repeated sizes, shrink, hidden-to-visible transition and reconnect. Assert the observable outputs, including these examples.

```js
expect(postedHeightsDuringGuestLoad).toEqual([])
expect(heightsForReadyThenGrowThenShrink).toEqual([1459, 2314, 1459])
expect(heightsForRepeatedSameSize).toEqual([1459])
expect(heightsAfterReconnectingAtSameSize).toEqual([1459])
expect(closedMessages).toEqual([{ type: 'finalforms:height', height: 88 }])
expect(directPage.classList.contains('page--content-sized')).toBe(false)
```

- [x] Run the focused tests. Confirm the new expectations fail before changing the host. Keep the existing defensive guard for missing `ResizeObserver`. One unit test should verify no exception or parent scroll and a usable ordinary layout. No separate unsupported-browser matrix.

- [x] Keep the observed `.guest-root` mounted and contain its children’s margins in content-sized mode. Use intrinsic spacing independent of `vh` for loading and unavailable states. Keep the initial or previous frame height through both the guest request and the viewer's asynchronous layout import, including on the legacy path. Measure on a host error or when `viewerready` signals the first rendered form or viewer error, even if the spinner had exactly the same height.
- [ ] In `finalPageFrame.pageClass`, add `page--content-sized` only for this mode. Remove the 100vh/100dvh floor, replace 8vh top padding with 32 px in wide cards, keep the narrow 16 px and bleed zero rules, preserve theme, width and type tokens. Disable viewport pinning through the existing `--c-nav-sticky` convention. Verify late fonts, wrapped errors and images can both expand and contract the root.
- [ ] At the dynamic nav's `options` binding, derive a runtime copy of `model.layoutOptions` with an internal `contentSized` value set solely by the viewer. In that mode omit the rail's `dock` and sticky classes. Give carded and bleed split layouts natural height and visible form-column overflow at wide widths, retaining side, ratio and phone stacking. Never mutate the saved layout. Check tall questions in both columns and both pane flows.
- [x] Coalesce measurement into one animation frame. Send `{ type: 'finalforms:height', height }` using the ceiling of the root's border-box height. Ignore hidden, zero, non-finite and duplicate samples. Do not measure the viewport, the full document's scrollHeight or the tallest prior screen. Reset the cache on a new load, reconnect or return from hidden. Guard queued work with `_loadGen` and connection state, disconnect observers and cancel queued frames on teardown. Preserve ticket and submission lifecycles.

#### Respondent lists

- [ ] Test both lists at the end of a very short form, at mid-page and in a repeat entry. Cover async result changes, keyboard selection, touch, Escape, blur, conditional removal and width changes. Verify the standard page and preview retain existing placement.
- [ ] Test a lookup beside a text field in two columns, address search in a three-column row and lookup opposite an image in both Split Hero variants. Compare before, open, results loaded and closed. Exercise both sides of the section's 640 px and Split Hero's 540 px container breakpoints. The row may temporarily grow. The adjacent input must keep its top alignment and value, the image must retain its proportions, and focus must stay with the active control. With unchanged answers at the same width, Escape restores the prior layout and height within 1 px. No residual gap, clipping, horizontal overflow or navigation request.
- [x] Pass only the stable `contentSized` Boolean through ordinary and repeat question models and `finalElementRenderer` to `finalLookup` and `finalAddressSearch`. No root coordinates, reactive bounds or per-question geometry. Keep runtime flags out of the saved spec, answers and submission payload.
- [x] In this mode place `.fl-listbox` and the entire `.fas-pop` in normal flow immediately below the input for the full opening. Preserve the bounded scrollable list and keyboard semantics. Let the root observer report natural growth and shrinkage. Closing or unmounting leaves no spacer. Opening, typing, arrowing and closing send no navigation request.
- [ ] Keep the active option visible by adjusting only the list's own scroll position in this mode. Test the last option on a narrow phone. Test Lightning date pickers and comboboxes separately in real browsers using their public controls. A clipped or unusable control fails the automatic embed check for that configuration. Normal website scrolling may still be needed on a phone.
- [ ] Rerun the focused command and verify stable loading, readable closed text, growth and shrinkage, usable inline results and unchanged direct rendering. Commit sizing and list tests with their implementations.

### 1C. Successful navigation and the website listener

**On TestSite.** The local `finalViewDestination` helper shares focus and measurement across the navigation components and confirmation. The [setup guide](GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe) is the single source for the current snippets. Keep the draft open pending the [acceptance checks](qa/external-iframe-retest/README.md).

**Modify** JS and templates for `finalFormViewer`, `finalGuestHost`, `finalAfterSubmit`, `finalNavStepper`, `finalNavTabs`, `finalNavRail`, `finalNavOneAtATime` and `finalNavSplitHero`. Extend 1A's fixture and runner, [guest setup §6](GUEST_SITE_SETUP.md#6-embedding-in-an-external-website-iframe) and [guest delivery §A3](specs/GUEST_PREFILL_LOOKUP_SPEC.md#a3-iframe-embed-bridge).

**Tests.** Extend 1B's paired viewer and host tests plus `finalFormViewer/__tests__/delegateSubmit.test.js`, `finalAfterSubmit/__tests__/finalAfterSubmit.test.js`, `finalNavTabs/__tests__/screenReader.test.js`, `finalNavOneAtATime/__tests__/finalNavOneAtATime.test.js` and `finalNavSplitHero/__tests__/finalNavSplitHero.test.js`.

**Interface.** The viewer chooses one destination per action in `contentSized` mode. Its owner measures it after render. The viewer sends a non-bubbling `viewscroll` with numeric `detail.top` in guest viewport pixels to its immediate host. Only the opted-in guest host posts `{ type: 'finalforms:scrollto', top }` to the website. Here `top` is the distance in CSS pixels from the guest root's start. Release 1A proves that start coincides with the iframe document origin. Request numbers, target identities, outcomes and messages stay inside the form.

- [x] Write failing tests for accepted Next, Back, direct page choice, same-page and cross-page moves, confirmation and rapid actions. Assert no parent navigation on initial load, a blocked action, a repeated active tab, an Accordion toggle, rule reindex, ordinary resize, reconnect or editing. Preserve local error handling for the pilot.

```js
expect(equalHeightNext.scrolls).toEqual([96])
expect(crossPageScreenMove.scrolls).toHaveLength(1)
expect(completionAfterShrink.messages.map(m => m.type)).toEqual(['finalforms:height', 'finalforms:scrollto'])
expect(accordionToggle.scrolls).toEqual([])
expect(conditionalFieldChange.scrolls).toEqual([])
expect(pilotBlockedNext.scrolls).toEqual([])
expect(pilotAdvanceThenBlocked.pendingPanelFocusCalls).toBe(0)
expect(pilotAdvanceThenBlocked.scrolls).toEqual([])
```

- [x] In the viewer, keep one pending action with a sequence number. A new action, including a blocked attempt, invalidates pending **focus and scroll** together. In content-sized mode replace the independent animation-frame focus calls in `finalNavOneAtATime`, `finalNavSplitHero` and `finalNavTabs` with viewer-coordinated focus. Check the sequence and current destination before focusing and again before sending.
- [x] Test advancing and immediately triggering validation on the destination before the first frame runs. Release 1 must cancel the stale panel focus and website request, leaving the existing local error handling in control. If the current step shows the error inline without moving focus, preserve that behavior. Release 2 adds automatic field focus.
- [x] Schedule only when `handleNext` or `handleBack` moves, or `handlePageChange` accepts a different index from Stepper, Tabs or Rail. Split Hero's Pages flow uses the ordinary buttons. Accordion and Scroll never request movement just because the index changed.
- [x] Paginating layouts add two new public methods, `@api focusDestination(kind)` and `@api getPanelTop(kind): number | null` in guest viewport pixels. For `kind = 'panel'`, focus the rendered `.page-panel` or `.screen-panel` with `tabindex="-1"` and `preventScroll`. Tab must reach the first available control. For direct tab activation use `kind = 'tab'`, preserve roving focus, reveal the selected tab horizontally within its strip and measure from the tab strip so the focused tab stays on screen. Cover arrows, Home and End in a narrow frame.
- [x] In the two `_go` methods that own screen changes (`finalNavOneAtATime`, `finalNavSplitHero`), emit a local `screenchange` only after a successful move. Listen at the viewer's dynamic nav. Keep `pagechange` for bookkeeping on these paths. A same-page move and a cross-page move each produce one request. A blocked move produces no panel request.
- [x] On `completeSubmit()`, add and call the new public method `finalAfterSubmit.focusStatus()` after render to focus its screen or toast status with `tabindex="-1"` and `preventScroll`. Measure the confirmation host. Verify the next Tab reaches Continue when it is the first action. Preserve existing timers, Continue behavior and redirects. Drop a pending request if its destination disappears.
- [x] Resolve the current rendered target once after focus. Cancel obsolete measurements on a newer action, hidden or removed target, form replacement or disconnect. The host subtracts the root's viewport top from the target's viewport top in the same layout pass to obtain a document-relative offset, rounds it and clamps it within the measured root. Flush a changed height before the offset. Equal-height actions still send an offset. Never guess a missing position or suppress separate user actions because their coordinates repeat.

#### Automatic and fixed snippets

- [x] Keep one marked, copyable block for each mode in the guide. Extract the exact blocks into the browser fixture, substituting only trusted QA URLs. The CMS supplies full ordinary and embed URLs, retaining path prefixes and the existing query string. Never infer the embed URL by appending a path. Leave the ordinary direct link visible outside the frame in both snippets.
- [x] The fixed block contains a real 800 px scrolling iframe on the ordinary page and needs no parent script. The automatic block starts with the ordinary anchor and an empty mount point. Its script installs the listener **before** creating the iframe, registers the frame and expected origin, then loads the configured embed URL once. Set a descriptive title, width 100%, zero padding and border, 800 px initial height and allow manual scrolling. Never load the ordinary iframe first and replace it. A stripped script leaves one usable link and no automatic iframe.
- [x] Share one listener across mounted instances. Resolve the sending frame among mounted embeds by `event.source === frame.contentWindow` and require the exact HTTPS origin of its configured URL. Accept only positive safe integer heights and nonnegative safe integer offsets below that frame's latest reported height. Ignore unrelated messages. Keep height and pending work per element. Drop work on removal or replacement and unregister on teardown. Two snippets on one page must neither register twice nor reuse a global ID.
- [x] Apply changed height without animation. Height alone never triggers navigation. Hold a scroll request only while this listener applies the pending height for the same frame. Once applied, compare actual `clientHeight` with the requested height. Discard the offset if the frame is detached, hidden, unmeasured or constrained by more than 1 px. Never replay a discarded offset on a later resize. Neither a timeout nor temporary overflow may trigger an inner scroll by the form.
- [x] For a matching frame, compute the target from the **current** iframe bounding rectangle plus the reported offset. Allow a configurable sticky-header inset, default 0, plus 16 px breathing room. If the target is already on screen (below the inset and at least 120 px above the bottom edge), leave it alone. Otherwise align below the inset, respecting page ends. Preserve keyboard focus, avoid smooth-scroll races and discard stale work. Support ordinary document scrolling first. Document custom scroll containers separately.
- [x] In the local fixture grow the frame from 800 to 2,000 px, targeting Y = 1,250 px. Delay applying the parent height by 0, 90 and 320 ms. Let the scroll arrive while that listener update is pending. Expect zero inner scroll throughout and one outer alignment after applying height. If a CSS cap prevents that height, expect no alignment, even after removing the cap, until a new action requests it. Repeat for shrink and equal height, a sticky header, two same-origin frames, removal before delivery and a form at least five desktop screens tall. Check invalid coordinates are ignored.
- [x] Strip the automatic script and open the link. Separately verify the fixed snippet from mid-scroll with keyboard Next, Back and blocked Submit. Force a 480 px CSS cap on the automatic fixture. Expect no erroneous website jump, reload or loss of answers. The cap fails automatic compatibility. Check the fixed replacement on a fresh visit. Never silently downgrade an active attempt.
- [ ] Run `node scripts/qa/iframe-check.cjs --self-test` and `node scripts/qa/iframe-check.cjs --parent-only`. Check both snippets, migration from the legacy listener and rollback. Commit the navigation, listener and documentation in this PR.

#### Release 1 acceptance and rollback

**TestSite only.** On a blocked move the existing local validation path cannot reliably reveal an offscreen error on the external website. Some step flows show only inline errors. Do not install or promote the automatic snippet on customer sites until Release 2 has shipped and passed its acceptance checks.

- [ ] Validate and deploy the scoped bundles when authorized. Enable **Auto-height website embed** only on the verified isolated page, publish TestSite and check a fresh signed-out session. Run the read-only browser matrix below. Gate this pilot on loading, geometry, dynamic content, successful navigation, lists, script behavior, fixed and ordinary controls. Include correcting a blocked Next then advancing successfully. Record the remaining validation and message limitations.
- [ ] If automatic embedding fails on one website, move future visits to the fixed snippet and ordinary URL. Disable the new page setting if needed. If a shared or legacy path regresses, restore the prior site configuration before removing a Builder property in use, redeploy the affected bundles from the accepted Release 0 baseline, republish TestSite and verify direct, fixed and legacy paths. Preserve the Release 0 fix. Do not republish individual forms or touch submitted answers.

## Release 2. Validation focus

**PR** `codex/iframe-validation-focus`, based on Release 1. Extend the same delivery interface to blocked actions and field-level refusals. Keep the listener, public URLs, validation rules and message-only behavior unchanged.

**Modify** the JS and templates of `finalFormViewer`, `finalElementRenderer`, `finalSectionRenderer`, `finalLayoutZones` and all seven navs (1C's five plus `finalNavAccordion` and `finalNavScroll`). Include `finalLookup` JS. Extend the paired viewer tests, the host tests and `__tests__/blockedMessage.test.js` and `__tests__/delegateSubmit.test.js` in `finalFormViewer`. Add focused checks in `finalElementRenderer/__tests__/focusRequest.test.js`, `finalSectionRenderer/__tests__/repeats.test.js`, `finalLookup/__tests__/focus.test.js` and `finalNavAccordion/__tests__/openPanels.test.js`.

- [ ] Update the pilot tests for blocked fields in automatic mode. Require a single focus delivery and offset for the chosen field or group, including after a rapid advance then denial. Retain the assertion of zero stale panel focus calls. Run the same scenarios in ordinary mode, preserving existing local behavior and zero parent requests. An ordinary step flow keeps inline feedback with no new focus when the invalid question is already on screen. Cover earlier invalid sections, error links, repeated groups, uploads, keyboard and touch.

```js
expect(sameScreenBlocked.scrolls).toEqual([firstRedFieldTop])
expect(secondEntryLink.scrolls).toEqual([secondEntryFieldTop])
expect(closedAccordionMinimum.scrolls).toEqual([addButtonTop])
expect(advanceThenBlocked.focusedAfterFrame).toBe(invalidControl)
expect(advanceThenBlocked.scrolls).toEqual([firstRedFieldTop])
expect(mappedRefusal.scrolls).toEqual([firstRedFieldTop])
expect(requiredUploadWithoutFocusApi.focused).toBe(labelledQuestion)
expect(ordinaryBlockedNext.parentMessages).toEqual([])
expect(automaticBlockedNext.rendererGlides).toBe(0)
```

- [ ] Retain a single target resolver in `_requestFocus()` for `handleNext`, `handleAdvanceBlocked`, client-side `handleSubmit` and `_applyServerErrors`. Use the existing validation order, group logic and entry key. For `handleBlockedJump` use the exact `_focusTarget` it sets. A selected link wins over first-error selection. Associate the request number `n` with the pending viewer action from 1C.
- [ ] Separate destination selection from the current-screen delivery rule. In One at a Time and Split Hero's One at a Time flow the ordinary viewer keeps its existing inline treatment when the error is already on that screen. Automatic mode must still deliver the selected target, since the same screen can extend beyond the website viewport. Do not duplicate validation or change ordinary focus order.
- [ ] In `finalNavAccordion._openForFocus()` also recognize the targeted section's `screenFocusRequest` in this mode. A repeated entry or `focusAdd` may have no element-level request until the panel mounts. Open that panel once per number, honor `allowMultiple` and let the renderer report the destination. Never open every section carrying `unfoldRequest`. Test a closed panel with an error in entry two, a missing minimum needing Add and a later manual close that stays closed.
- [ ] Carry the mode through ordinary and repeat question models and group `focusAdd`. In `finalElementRenderer._takeFocusRequest()` and `finalSectionRenderer._placeRepeatFocus()`, focus the chosen control or group fallback once. After expansion and focus, measure the question, Add button or heading. Use a focusable labelled heading when Add is unavailable. Ignore ordinary repeat Add and Remove focus requests (`rep:…`) for validation routing.
- [ ] Report `formtargetready` with `{ n, top }` in viewport pixels via plain, non-bubbling, non-composed events like the existing `valuechange` path. Handle and re-emit at each boundary from element → section → layout zones → active nav → viewer, including repeat cards, tables and both Split Hero branches. Follow the [navigation contract in §2](COMPONENT_CATALOG.md). Accept only the active request once. Never derive a field position from a panel or treat `_requestFocus()` as a render promise.
- [ ] In this mode skip the renderers' explicit `glide()` and heading `scrollIntoView()` for coordinated requests. Use `focus({ preventScroll: true })` on native controls, panel focus and roving tabs. Forward the option through `finalLookup.focus(options)` to its input or Clear button. For Lightning controls with only public `focus()`, focus once before measuring and verify actual browser movement. Preserve existing focus and glide behavior elsewhere.
- [ ] When no focusable control is exposed (including a required staged file upload), focus the question wrapper with `tabindex="-1"`, an accessible name and the error description. Use the same fallback for a base control if its focus causes two jumps in browser testing. Choose that route before focusing, so one action never focuses both. Test the wrapper and the next Tab into the first available control without opening the picker.

#### Release 2 acceptance and rollback

- [ ] Trace a blocked move and a mapped server refusal in real automatic iframes. Each gets one effective destination with no panel jump. Check a visitor can correct an answer without another scroll. Re-run the 1C delayed parent cases for fields, plus standalone, fixed, Lightning and preview controls.
- [ ] Record the paired tests and published TestSite results. Only after these checks pass and Release 2 ships may a controlled customer pilot begin. If focus regresses, return any affected pilot to the fixed snippet before reverting Release 2. This restores Release 1's TestSite-only behavior.

## Release 3. Submission messages

**PR** `codex/iframe-submit-messages`, based on Release 2. Cover final outcomes without a field. Release 0 already fixed the display of upload errors. This release only coordinates their visibility.

**Modify** `finalFormViewer` and `finalSubmitBar` JS and templates. Extend `finalFormViewer/__tests__/{contentSized,blockedMessage,delegateSubmit,stagedUploads}.test.js`, `finalSubmitBar/__tests__/finalSubmitBar.test.js` and `finalGuestHost/__tests__/finalGuestHost.test.js`. Reuse 1C's protocol and the existing host decision. No new payloads, error wording or retry transitions.

- [ ] Mock a network failure, empty or unmapped refusal, upload pending or unavailable, closure or republication, and a locked already-sent result. Exercise both ordinary and step layouts in paired modes. Test a mapped refusal followed by correction and an upload still being checked. Use the actual Release 0 regression fixture. Assert on the rendered status, focus, retained answers, current lock and number of sends.

```js
expect(networkFailure.scrolls).toEqual([bannerTop])
expect(correctedThenUploadPending.scrolls).toEqual([newUploadMessageTop])
expect(unmappedRefusal.scrolls).toEqual([submitMessageTop])
expect(lockedFailure.scrolls).toEqual([statusTop])
expect(retryInProgress.scrolls).toEqual([])
expect(initialClosed.scrolls).toEqual([])
expect(confirmedRetry.scrolls).toEqual([confirmationTop])
```

- [ ] At the end of a user-initiated Submit, route message-only `failSubmit()`, empty or unmapped `_applyServerErrors()` and pre-send upload refusals through the same destination selection. Do not scroll merely because a message getter changes.
- [ ] In a step flow, give the viewer's `topBanner` container its own `lwc:ref="submitBanner"`. Focus that status with `tabindex="-1"` and `preventScroll`, then measure it once. Edit and Autofill errors share the same CSS class. Test with another alert present and verify only the submit banner is targeted.
- [ ] In ordinary layouts, add two new public methods on the slotted bar. `finalSubmitBar.focusBlocked()` focuses its own nonempty `.blocked` row with `tabindex="-1"` and `preventScroll` when the Submit button is locked or removed. Otherwise retain focus on the active button. After focus settles, call `finalSubmitBar.getBlockedTop(): number | null` once for the row's guest viewport position. A missing or empty row returns null and produces no request. Verify the locked state with keyboard navigation.
- [ ] Resolve one destination per user action. A field or group from Release 2 takes precedence over its summary. Use the current message only when no actionable field is available. Preserve live-region announcements and avoid double focus. A background retry or initial already-sent state sends nothing. Reuse 1C's confirmation path for a confirmed save.
- [ ] Assert that a failure preserves values and existing retry or lock behavior. A failed attempt never shows confirmation. A transparent ticket refresh produces no scroll. A later confirmed retry shows one confirmation with no duplicate write. Leave submission keys, payloads, ticket handling and server decisions untouched.

#### Release 3 acceptance and rollback

- [ ] From the bottom of a tall form verify a multiline failure is readable, including after a delayed resize. Confirm no stale field jump and no confirmation on refusal. Retry a transient failure and see a single confirmation. Verify lock and confirmation-only cases with existing mocked transport tests.
- [ ] Record the published-site checks separately from mocked cases. Revert only this release if message positioning regresses. The shared upload message fix, sizing, successful navigation and field handling remain in place.

## General availability checks

**Create** `docs/FinalDesign/qa/external-iframe-retest/README.md` and fresh screenshots and measurements in that directory. Keep dated run subfolders. Record the branch, SHA, tested URLs without private query data, engine versions, setup, skipped checks and failures.

- [ ] Run the common checks for each release. For Release 1 use the matrix for read-only pilot checks. Reuse the same harness to test Release 2 field focus and Release 3 status visibility as they land. General availability requires the combined result on the final build. Compare the final listener with the linked Typeform source and explain remaining differences.
- [ ] Repeat the [original matrix](qa/external-iframe-2026-12-14/measurements.csv) on the new page with the new listener for automatic cases, and on the original page for fixed and direct controls. Repeat the legacy snippet separately. Compare **like for like** at 1280 × 900 and 390 × 844, including the additional 320 px touch case. Keep the earlier 38 automatic, 12 fixed and six direct runs identifiable. Read-only coverage and completed submissions must be counted separately.

```powershell
$direct = 'https://rev-5e-dev-ed.develop.my.site.com/form'
$embed = 'https://rev-5e-dev-ed.develop.my.site.com/embed'
node scripts/qa/iframe-check.cjs --direct $direct --embed $embed --browsers chromium,firefox,webkit --out scratch/iframe-after
```

| Release check | Pass condition |
| --- | --- |
| Geometry | Starting height holds through guest loading. After assets settle, auto height matches the measured root within 1 CSS px, the child has at most 1 px vertical overflow and neither document scrolls sideways. No resize loop. All 44 px of tested buttons and the full closed line fit inside the frame. |
| Dynamic content | Ratings → About you returns to its previous height within 1 px with unchanged answers and width. VIP quantity 2 → 1 contracts the frame. Confirmation, errors, new uploads, late images, hidden → visible and width changes settle to current content. |
| Navigation | After correcting errors and on first-try touch and keyboard advances, verify Next, Back and Continue show the reference panel and first question below the website header. Include equal heights. Trace one destination per action and no second jump. No initial, edit, resize or ordinary Accordion scroll. |
| Focus and validation | Block Next and Submit on current and offscreen questions in both step flows. Cover a Lightning field, lookup, link to entry two inside a closed Accordion, Add and heading fallback. Check rapid advance then immediate denial, keyboard tabs and confirmation. The intended control or labelled fallback remains visible and focused. Verify the next Tab, one announcement per error and no duplicate movement. |
| Submission outcomes | In separate mocked cases exercise a field refusal, network loss, unmapped error, closed or republished form, upload refusal and locked response. Correct an earlier refusal and resubmit with a pending upload. The new message must appear in both layout families. Check focus, retained answers and retry or lock state. Confirmed success alone shows the final message. Keep failure simulation separate from the six writes. |
| Layouts | Exercise Stepper, Tabs, Scroll, Accordion, Rail, One at a Time and both Split Hero variants. Include repeated sections, a large banner and a tall form with a native upload dialog. Verify dialog controls, focus and retained answers. Add fixtures for missing layouts. |
| Respondent lists | Test lookup and address search last and side by side in the 1B layouts, including Split Hero. Check keyboard and touch through the last option and across breakpoints. No neighbouring input shift, distorted image, lost focus or leftover gap after close. Include Lightning date picker and combobox fixtures. |
| Script behavior | The automatic script installs the listener before mounting. Without the script only the ordinary link remains. The fixed snippet independently supports keyboard navigation and errors from a nonzero inner scroll position. A capped automatic frame never passes as supported. |
| Timing | With an unrestricted automatic embed and parent delays of 0, 90 and 320 ms, a growing step, invalid field or message causes no inner jump. The website applies the matching height first and moves at most once to the correct destination. |
| Compatibility | Check the public link, fixed frame, old snippet, preview and Lightning. Preserve direct-page fill, preview dimensions, rail docking and split scrolling outside the new mode. Check an unavailable form, a language parameter and a test invitation. |
| Saved data | During authorized final QA, repeat the six deliberate writes in the [original report](qa/external-iframe-2026-12-14/README.md) with new unique markers. Verify four completed guest surveys, one freeform with all five values and $264 total, and one QA Contact with exactly one linked file of matching size. Confirm no duplicate writes, no parent redirect and an in-frame confirmation. Repeat Chromium's cookie restriction and document its scope. |

- [ ] Capture before/after screenshots of Submit, closed state, the next question, tall-to-short transitions and confirmation. Verify one independent HTTPS staging website and real iOS Safari and Android Chrome when available. Report any missing device or CMS explicitly. Windows WebKit and an intercepted HTTPS parent are separate evidence.
- [ ] Commit the evidence with a pass/fail table. Keep fixed height as the recommended option anywhere sizing or navigation still fails. Roll back an affected website by replacing its automatic snippet with the 800 px fixed snippet pointing at the original public page. No form edits, data rollback or access changes are needed.

**Outside this fix.** The old Guest Live Proof blank-name error and the retired application’s consent placeholder also occurred on direct links. Track them separately. Studio embed generation, customer-site publication and changing access policy are outside this implementation.
