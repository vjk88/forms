import { LightningElement, api, track } from 'lwc';
import {
    focusTarget,
    showStart,
    targetTop,
    relayFormTarget
} from 'c/finalViewDestination';
import {
    buildScreens,
    clampIndex,
    stableScreenIndex,
    requestedScreenIndex,
    isLastScreen,
    progressFraction,
    shouldAdvanceOnKey,
    fromElementRenderer,
    isMultilineTarget,
    isTouchOnly
} from 'c/finalStepFlow';
import { t } from 'c/finalTranslate';

/**
 * finalNavOneAtATime — conversational nav primitive (catalog §2).
 *
 * One SECTION per screen on the shared finalStepFlow engine. Being `ownsAdvance`,
 * this primitive owns its WHOLE action row (Back + Continue), and — the bounded
 * extension of that exception — the terminal Submit too: on the last screen the
 * primary button dispatches a `submit` intent to the viewer instead of advancing.
 * That keeps Back + primary in ONE row that never jumps between screens
 * (LAYOUT_REFINEMENTS_SPEC §3); the shared submitBar serves the other layouts.
 *
 * Immersive `bleed` (default ON, registry): page chrome (a full-width progress
 * hairline + counter) over a floating, centred question card. `bleed=false`
 * restores the carded render inside the pageFrame panel.
 *
 * Signature distance (owner): advance label defaults to "Continue"; keyboard
 * advance uses plain muted helper text ("or press Return"), never a key-chip.
 */

const ARRANGE_CLASS = {
    'together-left': 'arr-start',
    'together-right': 'arr-end',
    split: 'arr-split'
};

// One at a time: the screen IS the section. Unless the author picked a global
// Section style (the viewer then sends openSections: false) the section drops
// its default box AND its padding, so the progress, the text, the answers and
// the buttons share ONE left edge (the column on the open page, the panel
// inset inside a card). An authored style other than the default card (plain,
// boxed) and an authored padding still win. Cached per source section so the
// child's `sections` input keeps a stable identity between renders.
const OPEN_SECTIONS = new WeakMap();

function openSection(section) {
    let open = OPEN_SECTIONS.get(section);
    if (!open) {
        open = {
            ...section,
            style:
                !section.style || section.style === 'card'
                    ? 'plain'
                    : section.style,
            surface: { padding: 'none', ...(section.surface || {}) }
        };
        OPEN_SECTIONS.set(section, open);
    }
    return open;
}

export default class FinalNavOneAtATime extends LightningElement {
    /** The viewer holds the form while Autofill fills it: Enter stays put. */
    @api locked = false;

    @api currentPageIndex = 0;
    @api pageValidity = [];
    /** Spec layout.options: { advanceTrigger, advanceLabel, showProgressBar },
     *  plus the viewer-derived openSections (boolean). */
    @api options;

    @api
    focusDestination() {
        return focusTarget(this.template.querySelector('.page-focus-name'));
    }

    @api
    getPanelTop() {
        return targetTop(this.template.querySelector('.screen-panel'));
    }
    /** Immersive full-bleed (viewer: layout.bleed && fullBleed !== false). */
    @api bleed = false;
    /** A filled header band sits right above (viewer: headerBand, "fill" or
     *  "banner"; "" for none): the progress line becomes its bottom edge
     *  (DEFERRED #16). */
    @api headerBand = '';
    /** Resolved action-row arrangement (viewer: submit ?? layout default). */
    @api arrangement = 'together-left';
    /** Terminal Submit label (viewer: submit.label). */
    @api submitLabel;
    @api submitDisabled = false;
    /** The "Email me a copy" box: { checked, hint }, or null for none. */
    @api emailCopy;

    get showEmailCopy() {
        return Boolean(this.onLastScreen && this.emailCopy);
    }

    handleEmailCopy(event) {
        this.dispatchEvent(
            new CustomEvent('emailcopychange', { detail: event.detail })
        );
    }

    @api backLabel;

    get backButtonLabel() {
        return this.backLabel || t('Final_Run_Back');
    }

    @track screenIndex = 0;
    @track multilineFocus = false;

    _screens = [];
    _lastScreenFocusRequest;
    _pages = [];

    @api
    get pages() {
        return this._pages;
    }
    set pages(value) {
        const current = this._screens && this._screens[this.screenIndex];
        this._pages = value || [];
        this._screens = buildScreens(this._pages);
        const target = requestedScreenIndex(
            this._screens,
            this._lastScreenFocusRequest
        );
        if (target >= 0) {
            this._lastScreenFocusRequest =
                this._screens[target].section.screenFocusRequest;
            this.screenIndex = target;
            return;
        }
        // Re-passing pages (visibility rules re-filter) must not move the
        // user — the SAME screen is found again by key (an earlier screen
        // hiding renumbers the list); clamp only if it vanished.
        this.screenIndex = stableScreenIndex(
            current,
            this.screenIndex,
            this._screens
        );
    }

    get opts() {
        return this.options || {};
    }

    @api
    get currentSectionId() {
        return this._screens[this.screenIndex]?.section.id;
    }

    /** Focus lands on the screen after Continue, so it says which one it is. */
    get screenLabel() {
        const screen = this._screens[this.screenIndex];
        return (
            screen?.section.title ||
            screen?.pageName ||
            t('Final_Run_StepN', this.screenIndex + 1)
        );
    }

    get currentScreenList() {
        const screen = this._screens[this.screenIndex];
        return screen ? [screen] : [];
    }

    /** The section drops its box (the viewer decides: true unless the author
     *  picked a global Section style). */
    get openSections() {
        return this.opts.openSections === true;
    }

    get currentSections() {
        const screen = this._screens[this.screenIndex];
        if (!screen) {
            return [];
        }
        return [
            this.openSections ? openSection(screen.section) : screen.section
        ];
    }

    get currentZones() {
        const screen = this._screens[this.screenIndex];
        return screen ? screen.zones : undefined;
    }

    get onLastScreen() {
        return isLastScreen(this.screenIndex, this._screens);
    }

    get showBackLink() {
        return this.screenIndex > 0;
    }

    get advanceLabel() {
        return this.opts.advanceLabel || t('Final_Run_Continue');
    }

    /** Continue while stepping; the Submit label on the final screen. */
    get primaryLabel() {
        return this.onLastScreen
            ? this.submitLabel || t('Final_Run_Submit')
            : this.advanceLabel;
    }

    get primaryDisabled() {
        return this.onLastScreen && this.submitDisabled;
    }

    get layoutClass() {
        if (!this.bleed) {
            return 'oaat mode-panel';
        }
        if (!this.headerBand) {
            return 'oaat mode-bleed';
        }
        return this.headerBand === 'banner'
            ? 'oaat mode-bleed has-band band-banner'
            : 'oaat mode-bleed has-band';
    }

    /** The question column on the open page (Immersive on); no wrapper
     *  surface otherwise — the page frame's panel is the card. */
    get bodyClass() {
        return this.bleed ? 'oaat-body oaat-column' : 'oaat-body';
    }

    get actionRowClass() {
        return `action-row ${ARRANGE_CLASS[this.arrangement] || ARRANGE_CLASS['together-left']}`;
    }

    get showProgress() {
        return this.opts.showProgressBar !== false;
    }

    get showTopChrome() {
        return this.bleed && this.showProgress;
    }

    get showInlineProgress() {
        return !this.bleed && this.showProgress;
    }

    get progressFillStyle() {
        return `transform: scaleX(${progressFraction(this.screenIndex, this._screens)})`;
    }

    get progressText() {
        return t(
            'Final_Run_PageOf',
            this.screenIndex + 1,
            this._screens.length
        );
    }

    get counterText() {
        return `${this.screenIndex + 1} / ${this._screens.length}`;
    }

    get keyboardAdvanceOn() {
        return this.opts.advanceTrigger === 'keyboard' && !isTouchOnly();
    }

    /** Plain muted words in our own voice — never a key-chip. */
    get keyboardHelperText() {
        if (!this.keyboardAdvanceOn) {
            return null;
        }
        return this.multilineFocus
            ? t('Final_Run_PressCtrlEnter')
            : t('Final_Run_PressReturn');
    }

    get showHelperRow() {
        return Boolean(this.keyboardHelperText) && !this.onLastScreen;
    }

    handleKeydown(event) {
        if (this.locked) {
            return; // Autofill is filling the form
        }
        if (!this.keyboardAdvanceOn || this.onLastScreen) {
            return;
        }
        const path = event.composedPath ? event.composedPath() : [];
        // keys born inside the element renderer arrive here retargeted to
        // its host (LWS) — the renderer resolves them in-scope and re-emits
        // `advancekey`; acting on the raw event too would double-fire where
        // the boundary is transparent (native shadow, jsdom)
        if (fromElementRenderer(path)) {
            return;
        }
        const origin = path[0] || event.target;
        if (shouldAdvanceOnKey(event, origin)) {
            event.preventDefault();
            this._go(this.screenIndex + 1);
        }
    }

    /** The element renderer's in-scope verdict: a single-line control took
     *  Enter (or a multiline took Ctrl/Cmd+Enter) — advance. */
    handleAdvanceKey(event) {
        event.stopPropagation();
        if (this.locked) {
            return;
        }
        if (!this.keyboardAdvanceOn || this.onLastScreen) {
            return;
        }
        this._go(this.screenIndex + 1);
    }

    handleFocusIn(event) {
        const path = event.composedPath ? event.composedPath() : [];
        if (fromElementRenderer(path)) {
            return; // advancefocus carries the renderer's multiline verdict
        }
        this.multilineFocus = isMultilineTarget(path[0] || event.target);
    }

    handleAdvanceFocus(event) {
        event.stopPropagation();
        this.multilineFocus = Boolean(event.detail && event.detail.multiline);
    }

    handlePrimary() {
        if (this.primaryDisabled) return;
        if (this.onLastScreen) {
            this.dispatchEvent(new CustomEvent('submit'));
        } else {
            this._go(this.screenIndex + 1);
        }
    }

    handleBack() {
        this._go(this.screenIndex - 1);
    }

    _go(rawIndex) {
        if (this.locked) return;
        const index = clampIndex(rawIndex, this._screens);
        if (index === this.screenIndex) {
            return;
        }
        const fromPage = this._screens[this.screenIndex].pageIndex;
        const toPage = this._screens[index].pageIndex;
        // F8 advance-denial: crossing FORWARD off an invalid page is
        // refused; the viewer reveals that page's failures. Moves within
        // the page and going back stay free.
        if (
            toPage > fromPage &&
            this.pageValidity &&
            this.pageValidity[fromPage] === false
        ) {
            this.dispatchEvent(
                new CustomEvent('advanceblocked', {
                    detail: { pageIndex: fromPage }
                })
            );
            return;
        }
        this.screenIndex = index;
        if (toPage !== fromPage) {
            this.dispatchEvent(
                new CustomEvent('pagechange', { detail: { index: toPage } })
            );
        }
        // Focus lands on the new screen (contract: focus moves on advance).
        if (this.opts.contentSized) {
            this.dispatchEvent(new CustomEvent('screenchange'));
            return;
        }
        const screenKey = this._screens[index].key;
        const correction = this._lastScreenFocusRequest;
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        requestAnimationFrame(() => {
            // A blocked action can also claim focus on this same screen.
            if (
                !this.isConnected ||
                correction !== this._lastScreenFocusRequest ||
                this.locked ||
                this._screens[this.screenIndex]?.key !== screenKey
            )
                return;
            const name = this.template.querySelector('.page-focus-name');
            focusTarget(name);
            showStart(name);
        });
    }

    /** Re-emit the answer intent across this shadow boundary (catalog rule:
     *  plain non-composed events — every hop re-dispatches deliberately). */
    handleTargetReady(event) {
        relayFormTarget(this, event.detail);
    }

    handleValueChange(event) {
        this.dispatchEvent(
            new CustomEvent('valuechange', { detail: event.detail })
        );
    }
}
