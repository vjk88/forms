import { LightningElement, api } from 'lwc';
import {
    focusTarget,
    showStart,
    targetTop,
    relayFormTarget
} from 'c/finalViewDestination';
import { observeStuck, observePinTop } from 'c/finalStuck';
import { t } from 'c/finalTranslate';

/**
 * finalNavStepper — wizard-steps nav primitive (catalog §2).
 *
 * Dumb by contract: renders the step control + the CURRENT page only, dispatches
 * `pagechange` intent on step clicks, and hosts the shared submitBar in its
 * actions slot (slotted from the engine's template, so button events never
 * cross this shadow boundary). Owns THE one progress indicator (checklist #3).
 *
 * Gating renders from `pageValidity` (engine-computed truth, never computed
 * here): in gated mode a step is reachable up to and including the first
 * not-yet-valid page; free mode reaches everything.
 */

const MODES = new Set(['numbered', 'dots', 'progressBar']);

/* Fit ladder (IMPL_PLAN_PROGRESS_WAYFINDING §3): per-step space the numbered
   list needs. Labeled = marker + gap + a usable label; compact = marker only,
   plus one active label alongside. Tuned against live renders. */
const MIN_LABELED_STEP = 120;
const MIN_COMPACT_STEP = 44;
const ACTIVE_LABEL_ROOM = 140;

/**
 * 'full' = every step labeled; 'compact' = numbers + active label only;
 * 'collapse' = the Small-screens treatment (dots/bar) at ANY width — the
 * numbered list simply doesn't fit. Exported for direct unit testing.
 */
export function computeFitTier(width, stepCount) {
    if (!width || !stepCount) {
        return 'full';
    }
    if (stepCount * MIN_LABELED_STEP <= width) {
        return 'full';
    }
    if (stepCount * MIN_COMPACT_STEP + ACTIVE_LABEL_ROOM <= width) {
        return 'compact';
    }
    return 'collapse';
}

/** A section the viewer marked as repeating its step's name, marked no more. */
function withTitleShown(section) {
    return section.titleRepeatsPage
        ? { ...section, titleRepeatsPage: false }
        : section;
}

export default class FinalNavStepper extends LightningElement {
    @api pages = [];
    @api currentPageIndex = 0;
    @api pageValidity = [];
    /** Spec layout.options: { mode, navigation, showStepCount, narrowMode } */
    @api options;

    @api
    focusDestination() {
        return focusTarget(this.template.querySelector('.page-focus-name'));
    }

    @api
    showStart() {
        showStart(this.template.querySelector('.stuck-sentinel'));
    }

    @api
    getPanelTop() {
        return targetTop(this.template.querySelector('.page-panel'));
    }

    /** True only while the strip is pinned — the ONLY time it paints a surface. */
    stuck = false;
    /** Measured fit tier: 'full' | 'compact' | 'collapse' (ladder above). */
    fitTier = 'full';

    _disconnectStuck = null;
    _disconnectPinTop = null;
    _resizeObserver = null;

    renderedCallback() {
        if (this._disconnectStuck === null) {
            this._disconnectStuck = observeStuck(
                this.template.querySelector('.stuck-sentinel'),
                this.template.querySelector('.steps'),
                (stuck) => {
                    this.stuck = stuck;
                }
            );
        }
        if (this._resizeObserver === null) {
            const strip = this.template.querySelector('.steps');
            if (strip && typeof ResizeObserver !== 'undefined') {
                this._resizeObserver = new ResizeObserver(([entry]) => {
                    this.fitTier = computeFitTier(
                        entry.contentRect.width,
                        (this.pages || []).length
                    );
                });
                this._resizeObserver.observe(strip);
            }
        }
        if (this._disconnectPinTop === null) {
            // matrix headings pin below this strip, never under it
            this._disconnectPinTop = observePinTop(
                this.template.querySelector('.steps'),
                this.template.querySelector('.content'),
                this.template.host
            );
        }
    }

    disconnectedCallback() {
        if (this._disconnectPinTop) {
            this._disconnectPinTop();
            this._disconnectPinTop = null;
        }
        if (this._disconnectStuck) {
            this._disconnectStuck();
            this._disconnectStuck = null;
        }
        if (this._resizeObserver) {
            this._resizeObserver.disconnect();
            this._resizeObserver = null;
        }
    }

    get opts() {
        return this.options || {};
    }

    get mode() {
        return MODES.has(this.opts.mode) ? this.opts.mode : 'numbered';
    }

    get isProgressBar() {
        return this.mode === 'progressBar';
    }

    /**
     * Two nested divs on purpose: `.stepper` is the size container, `.layout`
     * carries the queried classes — a container query can never style its own
     * container, so they must live on a descendant. The strip always sits on
     * top (owner 2026-07-11: left-rail placement removed).
     */
    get layoutClass() {
        return 'layout';
    }

    get stepsClass() {
        // Narrow collapse (container query flips it): dots by default, a
        // progress bar on request. The wide mode is untouched either way.
        const narrow =
            this.opts.narrowMode === 'progressBar'
                ? 'narrow-bar'
                : 'narrow-dots';
        // fit-* = measured ladder (fit beats width); is-stuck = paint-when-pinned
        const fit = this.fitTier === 'full' ? '' : ` fit-${this.fitTier}`;
        const stuck = this.stuck ? ' is-stuck' : '';
        // Section style: Plain — the strip starts on the questions' edge
        const flat = this.opts.flat ? ' edge-flat' : '';
        return `steps mode-${this.mode} ${narrow}${fit}${stuck}${flat}`;
    }

    /** The bar markup also mounts when it's only the NARROW collapse target —
     *  CSS shows exactly one of list/bar per container width. */
    get showBar() {
        return this.isProgressBar || this.opts.narrowMode === 'progressBar';
    }

    get showList() {
        return !this.isProgressBar;
    }

    /** Index of the first page the last validation run left invalid. */
    get firstBlocked() {
        const validity = this.pageValidity || [];
        for (let i = 0; i < (this.pages || []).length; i++) {
            if (!validity[i]) {
                return i;
            }
        }
        return (this.pages || []).length;
    }

    get stepList() {
        const current = this.currentPageIndex || 0;
        const gated = this.opts.navigation !== 'free';
        const reachable = this.firstBlocked;
        return (this.pages || []).map((page, index) => {
            const active = index === current;
            const done = index < current;
            const locked = gated && index > reachable;
            let cls = 'step-btn';
            if (active) cls += ' active';
            if (done) cls += ' done';
            return {
                // item-level active: the compact fit tier grows the active
                // item so its (only visible) label isn't crushed to a letter
                itemCls: active ? 'step-item item-active' : 'step-item',
                key: page.id || `pg_${index}`,
                label: page.name || t('Final_Run_StepN', index + 1),
                number: index + 1,
                index,
                cls,
                disabled: locked,
                ariaCurrent: active ? 'step' : null
            };
        });
    }

    get navLabel() {
        return t('Final_Run_FormSteps');
    }

    get progressLabel() {
        return t('Final_Run_FormProgress');
    }

    /** Read out with the bar whether or not the author shows the count. */
    get progressValueText() {
        const count = (this.pages || []).length;
        return count
            ? t('Final_Run_StepOf', (this.currentPageIndex || 0) + 1, count)
            : null;
    }

    get stepCountText() {
        return this.opts.showStepCount ? this.progressValueText : null;
    }

    get progressPercent() {
        const count = (this.pages || []).length;
        return count
            ? Math.round((((this.currentPageIndex || 0) + 1) / count) * 100)
            : 0;
    }

    get progressFillStyle() {
        // scaleX, not width — compositor-only animation (design hook: layout-transition)
        return `transform: scaleX(${this.progressPercent / 100})`;
    }

    /** Focus lands on the page after Next, so it says which page it is. */
    get panelLabel() {
        const index = this.currentPageIndex || 0;
        return (
            (this.pages || [])[index]?.name || t('Final_Run_StepN', index + 1)
        );
    }

    /** One-item list so the keyed template remounts (and animates) per step. */
    get currentPageList() {
        const page = (this.pages || [])[this.currentPageIndex || 0];
        if (!page) {
            return [];
        }
        // The viewer tucks away a lone section title that repeats the step's
        // name, "while wide" (titleRepeatsPage: 'wide'); the stylesheet gives it
        // back once the strip drops its labels at 540px. The measured ladder
        // can drop them at ANY width (a wizard of ten steps or more collapses to
        // dots in a 560px form), where no step shows its name and the title is
        // the page's only one: give it back here too.
        const namesGone = this.fitTier === 'collapse';
        return [
            {
                ...page,
                key: page.id || `pg_${this.currentPageIndex}`,
                sections:
                    namesGone && page.sections
                        ? page.sections.map(withTitleShown)
                        : page.sections
            }
        ];
    }

    handleStepClick(event) {
        const index = Number(event.currentTarget.dataset.index);
        if (index !== this.currentPageIndex) {
            this.dispatchEvent(
                new CustomEvent('pagechange', { detail: { index } })
            );
        }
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
