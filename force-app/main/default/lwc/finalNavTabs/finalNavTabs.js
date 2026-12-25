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
 * finalNavTabs — tabbed-pages nav primitive (catalog §2).
 *
 * Free navigation by design: every tab is always reachable, so `pageValidity`
 * is accepted (contract) but renders no gating. Dispatches `pagechange`;
 * Next/Back/Submit come from the slotted submitBar.
 *
 * A11y: real tablist/tab/tabpanel roles with a roving tabindex — Left/Right
 * arrows move AND activate (automatic activation), Home/End jump. Every tab
 * points at the one panel (aria-controls) and the panel is named by the
 * active tab (aria-labelledby), so a screen reader says which page it is in.
 */

const STYLES = new Set(['underline', 'pills', 'enclosed']);

const ALIGN_CLASS = {
    left: 'align-left',
    center: 'align-center',
    fullWidth: 'align-full'
};

function tabIdFor(page, index) {
    return `tab-${page.id || `pg_${index}`}`;
}

export default class FinalNavTabs extends LightningElement {
    @api pages = [];
    @api currentPageIndex = 0;
    @api pageValidity = [];
    /** Spec layout.options. PRODUCT-SET: tabAlignment, tabStyle.
     *  (showTabIcons deleted 2026-07-18 — sweep DELETE ruling.) */
    @api options;

    @api
    focusDestination(kind) {
        if (kind !== 'tab')
            return focusTarget(this.template.querySelector('.page-focus-name'));
        const tab = this.template.querySelector('[aria-selected="true"]');
        const strip = this.template.querySelector('.tab-list');
        if (!strip || !focusTarget(tab)) return false;
        const bounds = strip.getBoundingClientRect();
        const selected = tab.getBoundingClientRect();
        if (selected.left < bounds.left)
            strip.scrollLeft += selected.left - bounds.left;
        else if (selected.right > bounds.right)
            strip.scrollLeft += selected.right - bounds.right;
        return true;
    }

    @api
    showStart() {
        showStart(this.template.querySelector('.stuck-sentinel'));
    }

    @api
    getPanelTop(kind) {
        return targetTop(
            this.template.querySelector(
                kind === 'tab' ? '.tab-strip' : '.page-panel'
            )
        );
    }

    /** True only while the strip is pinned — the ONLY time it paints a surface. */
    stuck = false;

    /** Section style: Plain only: tabs are scrolled out of sight on that side. */
    moreStart = false;
    moreEnd = false;

    _disconnectStuck = null;
    _disconnectPinTop = null;
    _fadeObserver = null;

    renderedCallback() {
        this.measureFade();
        if (!this._fadeObserver && typeof ResizeObserver !== 'undefined') {
            this._fadeObserver = new ResizeObserver(() => this.measureFade());
            this._fadeObserver.observe(
                this.template.querySelector('.tab-list')
            );
        }
        if (this._disconnectPinTop === null) {
            // matrix headings pin below this strip, never under it
            this._disconnectPinTop = observePinTop(
                this.template.querySelector('.tab-strip'),
                this.template.querySelector('.content'),
                this.template.host
            );
        }
        if (this._disconnectStuck === null) {
            this._disconnectStuck = observeStuck(
                this.template.querySelector('.stuck-sentinel'),
                this.template.querySelector('.tab-strip'),
                (stuck) => {
                    this.stuck = stuck;
                }
            );
        }
    }

    disconnectedCallback() {
        if (this._fadeObserver) {
            this._fadeObserver.disconnect();
            this._fadeObserver = null;
        }
        if (this._disconnectPinTop) {
            this._disconnectPinTop();
            this._disconnectPinTop = null;
        }
        if (this._disconnectStuck) {
            this._disconnectStuck();
            this._disconnectStuck = null;
        }
    }

    /** The first tab of a Plain form sits on the questions' edge, where the
     *  usual fade would wash out its first letter. So there the fade shows only
     *  on a side that really has more tabs. */
    measureFade() {
        const list = this.template.querySelector('.tab-list');
        if (!this.opts.flat || !list) {
            return;
        }
        const scrolled = Math.abs(list.scrollLeft);
        this.moreStart = scrolled > 1;
        this.moreEnd = list.scrollWidth - list.clientWidth - scrolled > 1;
    }

    get stripClass() {
        const stuck = this.stuck ? ' is-stuck' : '';
        const flat = this.opts.flat ? ` edge-flat strip-${this.tabStyle}` : '';
        const start = flat && this.moreStart ? ' more-start' : '';
        const end = flat && this.moreEnd ? ' more-end' : '';
        return `tab-strip${stuck}${flat}${start}${end}`;
    }

    get opts() {
        return this.options || {};
    }

    get tabStyle() {
        return STYLES.has(this.opts.tabStyle)
            ? this.opts.tabStyle
            : 'underline';
    }

    get navLabel() {
        return t('Final_Run_FormPages');
    }

    get listClass() {
        const align = ALIGN_CLASS[this.opts.tabAlignment] || ALIGN_CLASS.left;
        return `tab-list style-${this.tabStyle} ${align}`;
    }

    get tabList() {
        const current = this.currentPageIndex || 0;
        return (this.pages || []).map((page, index) => {
            const active = index === current;
            return {
                key: page.id || `pg_${index}`,
                tabId: tabIdFor(page, index),
                label: page.name || t('Final_Run_StepN', index + 1),
                index,
                cls: active ? 'tab active' : 'tab',
                selected: active ? 'true' : 'false',
                tabindex: active ? '0' : '-1'
            };
        });
    }

    get activeTabId() {
        const index = this.currentPageIndex || 0;
        const page = (this.pages || [])[index];
        return page ? tabIdFor(page, index) : null;
    }

    /** One-item list so the keyed template remounts (and animates) per tab. */
    /** Focus lands on the page after Next, so it says which page it is. */
    get panelLabel() {
        const index = this.currentPageIndex || 0;
        return (
            (this.pages || [])[index]?.name || t('Final_Run_StepN', index + 1)
        );
    }

    get currentPageList() {
        const page = (this.pages || [])[this.currentPageIndex || 0];
        return page
            ? [{ ...page, key: page.id || `pg_${this.currentPageIndex}` }]
            : [];
    }

    handleTabClick(event) {
        this._activate(Number(event.currentTarget.dataset.index));
    }

    handleKeydown(event) {
        const count = (this.pages || []).length;
        if (!count) {
            return;
        }
        const current = this.currentPageIndex || 0;
        let target = null;
        if (event.key === 'ArrowRight') {
            target = (current + 1) % count;
        } else if (event.key === 'ArrowLeft') {
            target = (current - 1 + count) % count;
        } else if (event.key === 'Home') {
            target = 0;
        } else if (event.key === 'End') {
            target = count - 1;
        }
        if (target !== null) {
            event.preventDefault();
            this._activate(target, true);
        }
    }

    _activate(index, focus) {
        if (index === this.currentPageIndex) {
            return;
        }
        this.dispatchEvent(
            new CustomEvent('pagechange', { detail: { index } })
        );
        if (focus && !this.opts.contentSized) {
            // Roving tabindex: move focus with activation once the host updates.
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            requestAnimationFrame(() => {
                const tab = this.template.querySelector(
                    `[data-index="${index}"]`
                );
                if (tab) {
                    tab.focus();
                }
            });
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
