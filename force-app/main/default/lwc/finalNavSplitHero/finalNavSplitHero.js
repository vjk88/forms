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
import { bannerLayerStyle } from 'c/finalThemeEngine';
import { watchTextFade } from 'c/finalTextFade';
import { t } from 'c/finalTranslate';

/**
 * finalNavSplitHero — brand pane + form pane (catalog §2).
 *
 * The brand pane IS the product's hero (owner 2026-07-05): full-pane imagery
 * with a composed color veil, logo-else-wordmark, RICH-TEXT title/subtitle and
 * a highlight — each block placed Top / Center / Bottom. When this layout is
 * chosen the pane replaces formHeader entirely (registry row: ownsHeader).
 *
 * Pane Flow = Pages rides the viewer's Next/Back/Submit; Pane Flow =
 * One at a Time runs the form pane on the SAME finalStepFlow engine as
 * navOneAtATime — one engine, presentation per primitive.
 */

const ZONES = ['top', 'center', 'bottom'];

// Own Back/Continue row (One-at-a-Time pane flow): the shared arrangement
// vocabulary, mirrored from navOneAtATime so the setting means the same
// thing on both (audit fix 2026-07-11: this row used to ignore it).
const ARRANGE_CLASS = {
    'together-left': 'arr-start',
    'together-right': 'arr-end',
    split: 'arr-split'
};

export default class FinalNavSplitHero extends LightningElement {
    /** The viewer holds the form while Autofill fills it: Enter stays put. */
    @api locked = false;

    @api currentPageIndex = 0;
    @api pageValidity = [];
    /**
     * Spec layout.options.
     * PRODUCT-SET (Design panel / viewer write these): fullBleed, paneFlow,
     * progressStyle, navigation, side, ratio (Pane side / Pane width — sweep
     * BUILD slice 2, 2026-07-18) — plus the keys the viewer maps from the
     * form header: paneTitle, paneSubtitle, paneBrandName, paneLogo,
     * paneHighlight, paneImage (header IS the pane editor, finalFormViewer
     * ownsHeader; paneImage ← header.bgImage since sweep slice 3).
     * IGNORED since 2026-11-15 (the carded card owns the screen, nothing
     * scrolls past the pane): sticky.
     * DELETED 2026-07-18 (sweep rulings): blockPlacement, paneBg,
     * paneBgOpacity.
     */
    @api options;

    @api
    focusDestination() {
        return focusTarget(
            this.template.querySelector('.screen-panel, .page-panel')
        );
    }

    @api
    showStart() {
        showStart(this.template.querySelector('.page-start'));
    }

    @api
    getPanelTop() {
        return targetTop(
            this.template.querySelector('.screen-panel, .page-panel')
        );
    }
    @api backLabel;

    get backButtonLabel() {
        return this.backLabel || t('Final_Run_Back');
    }

    get advanceLabel() {
        return this.opts.advanceLabel || t('Final_Run_Continue');
    }
    /** Minimal form-side lockup {title, description} — engine-passed; rendered in bleed mode only. */
    @api lockup;
    /** Viewer-resolved action-row arrangement (LAYOUT_REFINEMENTS §3). */
    @api arrangement;
    /** Viewer-computed bleed (capability + fullBleed). The ONE owner of the
     *  decision — the options fallback below only covers direct mounts. */
    @api bleed;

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

    get oneAtATime() {
        return this.opts.paneFlow === 'oneAtATime';
    }

    // ---- shell ----

    /**
     * Immersive full-bleed (default ON): pane and form own the whole canvas;
     * the form renders as a floating content card. `fullBleed: false` restores
     * the carded-pane-inside-panel render exactly. The viewer's `bleed` prop
     * wins when passed (one owner); reading options directly is only the
     * direct-mount fallback (tests, bare embeds).
     */
    get bleedOn() {
        return this.bleed === undefined || this.bleed === null
            ? this.opts.fullBleed !== false
            : Boolean(this.bleed);
    }

    get layoutClass() {
        const side = this.opts.side === 'right' ? 'side-right' : 'side-left';
        const ratio =
            this.opts.ratio === 'third' ? 'ratio-third' : 'ratio-half';
        // Carded split owns the screen like Immersive (owner 2026-11-15):
        // the card is as tall as the screen inside the page margin, the pane
        // runs its full height (steps at its foot) and only the questions
        // column scrolls. Replaces the sticky pane of 2026-07-11, whose
        // steps floated mid-column beside a long form.
        const mode = this.bleedOn ? ' mode-bleed' : ' mode-card';
        const sizing = this.opts.contentSized ? ' content-sized' : '';
        return `layout ${side} ${ratio}${mode}${sizing}`;
    }

    /** Split is this layout's registry default — unknown values land there. */
    get controlsClass() {
        return `controls ${ARRANGE_CLASS[this.arrangement] || ARRANGE_CLASS.split}`;
    }

    get formCardClass() {
        return this.bleedOn ? 'form-card' : 'form-plain';
    }

    get showLockup() {
        return Boolean(
            this.bleedOn &&
            this.lockup &&
            (this.lockup.title || this.lockup.description)
        );
    }

    /**
     * The THEME dresses the pane: its header surface + header ink. A mapped
     * banner image (viewer: header.bgImage → paneImage) paints on its own
     * layer over that fill with real opacity — the same bannerLayerStyle as
     * finalFormHeader, so the banner behaves identically on both hosts. (The
     * paneBg/paneBgOpacity legacy veil was deleted 2026-07-18 — sweep slice 3
     * option (a); the --c-header-bg image veil was replaced 2026-10-18.)
     * A mapped banner REPLACES the theme's header photo, as in finalFormHeader.
     */
    get paneStyle() {
        const photo = this.paneBannerStyle
            ? 'none'
            : 'var(--c-header-bg-image, none)';
        // The pane paints the header's surface, so its text reads the
        // header's readable colours and text plate for where it sits: over a
        // form's banner, over the page (immersive full-bleed), else in the
        // card (IMPL_PLAN_TEXT_CONTRAST, header). Every value falls back to
        // today's, so an old form is unchanged.
        let s = '';
        if (this.paneBannerStyle) {
            s = '-banner';
        } else if (this.bleedOn) {
            s = '-page';
        }
        const hdr = (name, base, fallback) =>
            ` --hdr-${name}: var(--c-header-${base}${s}, ${fallback});`;
        return (
            'background-color: var(--c-header-bg);' +
            ` background-image: ${photo},` +
            ' var(--c-header-bg-gradient, none);' +
            ' background-position: var(--c-header-bg-position, center);' +
            ' background-size: cover;' +
            hdr('text', 'text', 'var(--c-header-text)') +
            hdr('text-weak', 'text-weak', 'var(--c-header-text-weak)') +
            hdr('plate', 'plate', 'transparent') +
            ' color: var(--hdr-text);'
        );
    }

    /**
     * The phone strip (narrow Split) shows the brand, the title and the
     * progress. A pane with none of them would be an empty band: `pane--bare`
     * hides it there (CSS). The desktop pane is unaffected.
     */
    get paneClass() {
        const hasWords = Boolean(
            this.logoUrl ||
            this.opts.paneBrandName ||
            this.opts.paneTitle ||
            this.showProgressSteps ||
            this.showProgressBar
        );
        return hasWords ? 'pane' : 'pane pane--bare';
    }

    /** The brand row; marked empty when there is no logo or name, so the
     *  phone strip doesn't space around an empty box. */
    get brandClass() {
        return this.logoUrl || this.showWordmark
            ? 'brand'
            : 'brand brand--empty';
    }

    /**
     * The header text fade (IMPL_PLAN_HEADER_FADE): the viewer decides from
     * the tokens whether this pane's surface gets a plate (paneFadeEligible,
     * same scope as paneStyle) and maps the author's switch every time
     * (paneTextFade). The wash is fitted to the pane's words by
     * c/finalTextFade.
     */
    get showPaneFade() {
        return Boolean(
            this.opts.paneFadeEligible && this.opts.paneTextFade !== false
        );
    }

    _fadeWatch = null;

    renderedCallback() {
        if (!this.showPaneFade) {
            // switched off (or no plate): nothing to fit, stop watching
            this.disconnectedCallback();
            return;
        }
        if (!this._fadeWatch) {
            this._fadeWatch = watchTextFade({
                surface: () => this.template.querySelector('.pane'),
                layer: () => this.template.querySelector('.pane-fade'),
                blocks: () => this._fadeBlocks()
            });
        }
        this._fadeWatch.measure();
    }

    disconnectedCallback() {
        if (this._fadeWatch) {
            this._fadeWatch.disconnect();
            this._fadeWatch = null;
        }
    }

    /** What the wash protects in the pane: brand name, title, subtitle and
     *  progress text by their glyphs, a badge or inline highlight by its
     *  box (a banner bar paints its own fill). Hidden blocks measure empty. */
    _fadeBlocks() {
        const pane = this.template.querySelector('.pane');
        if (!pane) {
            return [];
        }
        const text = [
            '.brand-wordmark',
            '.pane-title',
            '.pane-subtitle',
            '.progress-text'
        ].flatMap((s) =>
            [...pane.querySelectorAll(s)].map((el) => ({ el, text: true }))
        );
        const highlights = [
            ...pane.querySelectorAll('.pane-hl:not(.pane-hl--bar)')
        ].map((el) => ({ el, text: false }));
        return [...text, ...highlights];
    }

    get paneBannerStyle() {
        return bannerLayerStyle(this.opts.paneImage);
    }

    // ---- brand + hero blocks ----

    get logoUrl() {
        return (this.opts.paneLogo && this.opts.paneLogo.url) || null;
    }

    get showWordmark() {
        return !this.logoUrl && Boolean(this.opts.paneBrandName);
    }

    /** Brand name is rich text; alt text must be plain. */
    get logoAlt() {
        const plain = String(this.opts.paneBrandName || '')
            .replace(/<[^>]+>/g, '')
            .trim();
        return plain || t('Final_Run_Logo');
    }

    /** header.highlight.placement (owner 2026-07-12): 'aboveTitle' = kicker
     *  position; anything else = bottom stack (highlight → divider → progress). */
    get highlightAboveTitle() {
        const hl = this.opts.paneHighlight;
        return Boolean(hl && hl.placement === 'aboveTitle');
    }

    /** Blocks grouped into their Top/Center/Bottom zones (owner model).
     *  Defaults centered (owner 2026-07-12): brand pins top, progress pins
     *  bottom, the pitch floats in the middle — the mockup arrangement. */
    get zoneList() {
        const aboveTitle = this.highlightAboveTitle;
        const placement = {
            title: 'center',
            subtitle: 'center',
            highlight: aboveTitle ? 'center' : 'bottom'
        };
        const hlBlock = {
            kind: 'highlight',
            highlight: this.opts.paneHighlight
        };
        const textBlocks = [
            { kind: 'title', html: this.opts.paneTitle },
            { kind: 'subtitle', html: this.opts.paneSubtitle }
        ];
        // Within-zone order follows array order: the kicker precedes the title.
        const blocks = aboveTitle
            ? [hlBlock, ...textBlocks]
            : [...textBlocks, hlBlock];
        return ZONES.map((zone) => {
            const list = blocks
                .filter((b) => placement[b.kind] === zone)
                .filter((b) => {
                    return b.kind === 'highlight'
                        ? b.highlight && b.highlight.text
                        : b.html;
                })
                .map((b) => ({
                    ...b,
                    key: b.kind,
                    isTitle: b.kind === 'title',
                    isSubtitle: b.kind === 'subtitle',
                    isHighlight: b.kind === 'highlight',
                    // a banner bar paints its own fill: the text fade
                    // leaves it out and lets it span its zone
                    hlCls:
                        b.kind === 'highlight' &&
                        b.highlight &&
                        b.highlight.variant === 'banner'
                            ? 'pane-hl pane-hl--bar'
                            : 'pane-hl'
                }));
            // an empty zone keeps its place on desktop (the middle one centres
            // the title) but takes no room in the phone strip
            return {
                zone,
                cls: `zone zone-${zone}${list.length ? '' : ' zone--empty'}`,
                blocks: list
            };
        });
    }

    /** Hairline between a bottom-placed highlight and the progress footer. */
    get showPaneDivider() {
        const hl = this.opts.paneHighlight;
        return Boolean(hl && hl.text) && !this.highlightAboveTitle;
    }

    // ---- progress (renders in the brand pane) ----

    get stepCount() {
        return this.oneAtATime
            ? this._screens.length
            : (this._pages || []).length;
    }

    get stepNumber() {
        return (
            (this.oneAtATime ? this.screenIndex : this.currentPageIndex || 0) +
            1
        );
    }

    get showProgressSteps() {
        const style = this.opts.progressStyle || 'default';
        return style === 'default' && this.stepCount > 1;
    }

    get showProgressBar() {
        return this.opts.progressStyle === 'horizontal' && this.stepCount > 1;
    }

    get progressDots() {
        const active = this.stepNumber - 1;
        return Array.from({ length: this.stepCount }, (_, i) => ({
            key: `dot_${i}`,
            cls: i === active ? 'dot active' : i < active ? 'dot done' : 'dot'
        }));
    }

    get progressText() {
        return t('Final_Run_StepOf', this.stepNumber, this.stepCount);
    }

    get progressFillStyle() {
        return `transform: scaleX(${this.stepCount ? this.stepNumber / this.stepCount : 0})`;
    }

    /** Focus lands on the page after Next, so it says which page it is. */
    get panelLabel() {
        const index = this.currentPageIndex || 0;
        return (
            (this._pages || [])[index]?.name || t('Final_Run_StepN', index + 1)
        );
    }

    // ---- form pane: Pages flow ----

    get currentPageList() {
        const page = (this._pages || [])[this.currentPageIndex || 0];
        return page
            ? [{ ...page, key: page.id || `pg_${this.currentPageIndex}` }]
            : [];
    }

    // ---- form pane: One-at-a-Time flow (shared finalStepFlow engine) ----

    @api
    setPanesInert(on) {
        this.refs.pane.toggleAttribute('inert', on);
        this.refs.formCard.toggleAttribute('inert', on);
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

    get currentSections() {
        const screen = this._screens[this.screenIndex];
        return screen ? [screen.section] : [];
    }

    get currentZones() {
        const screen = this._screens[this.screenIndex];
        return screen ? screen.zones : undefined;
    }

    get onLastScreen() {
        return isLastScreen(this.screenIndex, this._screens);
    }

    get showActionsSlot() {
        return !this.oneAtATime || this.onLastScreen;
    }

    get showBackLink() {
        return this.oneAtATime && this.screenIndex > 0;
    }

    get showAdvance() {
        return this.oneAtATime && !this.onLastScreen;
    }

    get keyboardAdvanceOn() {
        return this.oneAtATime && !isTouchOnly();
    }

    get keyboardHelperText() {
        if (!this.keyboardAdvanceOn) {
            return null;
        }
        return this.multilineFocus
            ? t('Final_Run_PressCtrlEnter')
            : t('Final_Run_PressReturn');
    }

    get paneProgressFraction() {
        return progressFraction(this.screenIndex, this._screens);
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

    handleAdvance() {
        this._go(this.screenIndex + 1);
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
        // F8 advance-denial (same rule as oneAtATime): forward page-crossing
        // needs the current page valid; the viewer reveals the failures.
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
            const panel = this.template.querySelector('.screen-panel');
            if (panel) {
                panel.focus();
            }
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
