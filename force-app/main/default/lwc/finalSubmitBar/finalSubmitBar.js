import { LightningElement, api } from 'lwc';
import { t } from 'c/finalTranslate';
import { focusTarget } from 'c/finalViewDestination';
import { revealStatus } from 'c/finalSubmitFeedback';

/**
 * finalSubmitBar — THE one button implementation (catalog §1) for the paginated
 * layouts that host it (scroll/stepper/tabs/rail/splitHero). oneAtATime owns its
 * own action row (ownsAdvance) and does NOT host this bar.
 *
 * `submitting` and `blockedMessage` are DATA, engine-set (UIUX review #3):
 * submitting disables everything + spins the primary; blockedMessage renders in a
 * persistent aria-live="polite" row.
 *
 * Button arrangement (LAYOUT_REFINEMENTS_SPEC §3): Back + the primary sit in ONE
 * row; `arrangement` places the pair — together-left / together-right / split.
 * Back is a quiet text link so it always reads as secondary to the filled primary
 * and stays identical wherever it appears.
 */

const ARRANGE_CLASS = {
    'together-left': 'arr-start',
    'together-right': 'arr-end',
    split: 'arr-split',
    // owner QA 2026-07-07 (FormStudio port): buttons share the full row width;
    // Back gains a boxed outline so a stretched text link doesn't float oddly
    stretch: 'arr-stretch'
};

export default class FinalSubmitBar extends LightningElement {
    /** Spec `submit` block: { label, nextLabel, backLabel }.
     *  (`placement: 'sticky'` deleted 2026-07-18 — sweep DELETE ruling.) */
    @api config;
    /** Which buttons this nav context shows. Scroll = submit only (the default). */
    @api showBack = false;
    @api showNext = false;
    @api showSubmit = false;
    /** Engine-set while a submit is in flight. */
    @api submitting = false;
    /** Engine-set once a submit has taken a while ("Still sending..."). */
    @api slow = false;
    /** Engine-set while Next/Submit is blocked by invalid fields; '' when clear. */
    @api blockedMessage = '';
    /** The questions that need fixing: `{ key, text }` each, already capped
     *  by the engine, and the "and N more" line after them ('' for none).
     *  Each bullet fires `blockedjump` ({ key }) for the engine to act on. */
    @api blockedItems = [];
    @api blockedMore = '';
    /** Disables the submit button without entering the submitting spinner state. */
    @api disabled = false;
    /** Resolved by the viewer: submit.buttonArrangement ?? layout default. */
    @api arrangement = 'split';
    /** The "Email me a copy" box: { checked, hint }, or null for none. */
    @api emailCopy;

    get showEmailCopy() {
        return Boolean(this.showSubmit && this.emailCopy);
    }

    handleEmailCopy(event) {
        this.dispatchEvent(
            new CustomEvent('emailcopychange', { detail: event.detail })
        );
    }

    // Restore keyboard focus lost when the in-flight button was disabled.
    // If locked, the persistent live row is the only useful destination.
    @api
    revealBlocked(contentSized) {
        if (!this.blockedMessage?.trim()) return null;
        const { bar, submit, message, feedback } = this.refs;
        const canRetry = submit && !submit.disabled;
        const target = canRetry ? submit : message;
        if (this.template.activeElement !== target) focusTarget(target);
        // A refusal can push the focused button below a fully visible message.
        // Reveal them together, leaving a locked response on its message alone.
        if (canRetry) return revealStatus(bar, contentSized, 'nearest');
        return revealStatus(feedback, contentSized);
    }

    get cfg() {
        return this.config || {};
    }

    get rootClass() {
        const arr = ARRANGE_CLASS[this.arrangement] || ARRANGE_CLASS.split;
        return `bar ${arr}`;
    }

    get submitLabel() {
        return this.cfg.label || t('Final_Run_Submit');
    }

    get nextLabel() {
        return this.cfg.nextLabel || t('Final_Run_Next');
    }

    get backLabel() {
        return this.cfg.backLabel || t('Final_Run_Back');
    }

    /** "Still sending…" for screen readers, only while a send is slow. */
    get slowAnnouncement() {
        return this.submitting && this.slow ? t('Final_Run_StillSending') : '';
    }

    get submittingText() {
        return this.slow
            ? t('Final_Run_StillSending')
            : t('Final_Run_Submitting');
    }

    get primaryClass() {
        return this.submitting ? 'btn primary busy' : 'btn primary';
    }

    get isSubmitDisabled() {
        return this.submitting || this.disabled;
    }

    get hasBlockedItems() {
        return Array.isArray(this.blockedItems) && this.blockedItems.length > 0;
    }

    handleBlockedJump(event) {
        this.dispatchEvent(
            new CustomEvent('blockedjump', {
                detail: { key: event.currentTarget.dataset.key }
            })
        );
    }

    handleBack() {
        this.dispatchEvent(new CustomEvent('back'));
    }

    handleNext() {
        this.dispatchEvent(new CustomEvent('next'));
    }

    handleSubmit() {
        this.dispatchEvent(new CustomEvent('submit'));
    }
}
