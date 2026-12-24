import { LightningElement, api } from 'lwc';
import { focusTarget } from 'c/finalViewDestination';
import { questionText, t } from 'c/finalTranslate';

/**
 * finalAfterSubmit — the post-submit render (owner FormBuilder port, 2026-07-09).
 *
 * Two variants off `spec.afterSubmit.mode`:
 * - screen: thank-you card — rich-text message, optional action button. It
 *   never moves on by itself (WCAG 2.2.1: no time limit to read it).
 * - toast:  success bar + "Taking you to the next page…" line, no screen;
 *   the viewer opens that page at once.
 *
 * The viewer resolves destinations and runs navigation. The same screen
 * renders the configured controls in Design preview.
 */

function defaultMessage() {
    const text = t('Final_Run_ThankYou')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    return `<p>${text}</p>`;
}

export default class FinalAfterSubmit extends LightningElement {
    @api config;
    /** This form's own translations of the built-in lines, by label name. */
    @api labels;
    @api buttonAvailable;
    @api redirectAvailable;
    /** Bleed layouts dropped the panel surface — paint our own card. */
    @api bleed = false;

    @api
    focusStatus() {
        return focusTarget(this.template.querySelector('[role="status"]'));
    }

    get cfg() {
        return this.config || {};
    }

    get isToast() {
        return this.cfg.mode === 'toast';
    }

    get message() {
        return this.cfg.message || defaultMessage();
    }

    get title() {
        return this.cfg.title || '';
    }

    get showButton() {
        // default ON (FormBuilder parity) — explicit false hides
        return (
            this.buttonAvailable !== false && this.cfg.actionButton !== false
        );
    }

    get buttonLabel() {
        return this.cfg.buttonLabel || t('Final_Run_Continue');
    }

    get showNextPage() {
        return this.redirectAvailable === true;
    }

    get toastText() {
        return questionText(this.labels, 'Final_Run_Success');
    }

    get toastRedirectLine() {
        return questionText(this.labels, 'Final_Run_Redirecting');
    }

    get wrapClass() {
        return this.bleed ? 'wrap wrap--card' : 'wrap';
    }

    handleContinue() {
        // The viewer handles the navigation intent.
        this.dispatchEvent(
            new CustomEvent('continue', {
                detail: {
                    goesTo: this.cfg.buttonGoesTo || 'record',
                    url: this.cfg.buttonUrl || null
                }
            })
        );
    }
}
